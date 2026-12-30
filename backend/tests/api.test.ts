import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { GET as legacyHealth } from "../../frontend/app/api/trpc/configuration/route";
import type { AccountRole } from "../../shared/account";
import { pool } from "../adapters/db";
import { repositories } from "../adapters/repositories";
import { csrfFor, hash } from "../adapters/security";
import { deliverDeletions, handle, runtime, transaction } from "../composition";
import { demoAccounts } from "../modules/campus/domain/demo-accounts";
import { seedDemo } from "../modules/demo/application/demo";
import { cleanup } from "../modules/operations/application/retention";

const database = process.env.DATABASE_URL;
const enabled = Boolean(
  database && new URL(database).pathname.endsWith("_test"),
);
if (process.env.CI)
  assert.ok(
    enabled,
    "CI requires DATABASE_URL with a database name ending in _test",
  );
const mailDir = enabled
  ? await mkdtemp(join(tmpdir(), "moit-test-mail-"))
  : undefined;
process.env.AUTH_SECRET =
  "integration-secret-longer-than-thirty-two-characters";
const origin = "http://localhost:3000";
process.env.APP_ORIGIN = origin;
if (mailDir) process.env.TEST_MAIL_DIR = mailDir;
process.env.DELETION_DELIVERY_URL = "http://127.0.0.1:1/deletions";
process.env.DELETION_DELIVERY_TOKEN = "synthetic-test-token";
const school = randomUUID(),
  term = randomUUID(),
  place = randomUUID();
const users = Array.from({ length: 7 }, (_, i) => ({
  id: randomUUID(),
  raw: `test-session-${i}`,
  school_id: school,
}));
const today = new Date().toISOString().slice(0, 10),
  weekday = new Date(`${today}T00:00:00Z`).getUTCDay() || 7,
  slot = weekday * 100 + 1,
  other = weekday * 100 + 2;
async function request(
  method: "GET" | "POST",
  path: string,
  user: { raw: string } = users[0],
  input?: unknown,
  headers: Record<string, string> = {},
) {
  const url = new URL(
    path.replaceAll(".", "/"),
    "http://localhost:3000/api/orpc/",
  );
  const mutation = method === "POST";
  if (!mutation && input !== undefined)
    url.searchParams.set("data", JSON.stringify({ json: input }));
  const response = await handle(
    new Request(url, {
      method,
      headers: {
        cookie: `moit_session=${user.raw}`,
        origin,
        "x-csrf-token": csrfFor(user.raw),
        "content-type": "application/json",
        ...headers,
      },
      body: mutation ? JSON.stringify({ json: input }) : undefined,
    }),
  );
  const { json } = await response.json();
  const error = response.ok ? undefined : json;
  assert.equal(response.headers.get("cache-control"), "no-store");
  if (error) {
    assert.ok(error.data.requestId);
    assert.equal(error.data.httpStatus, response.status);
    assert.equal(error.data.stack, undefined);
    assert.doesNotMatch(JSON.stringify(error), /school.example|test-session-/);
  }
  return {
    status: response.status,
    body: response.ok ? json : undefined,
    error: error?.data,
    headers: response.headers,
  };
}
const mutate = request.bind(null, "POST");
const read = request.bind(null, "GET");
async function query(
  path: string,
  input?: unknown,
  user: { raw: string } = users[0],
  status = 200,
) {
  const response = await read(path, user, input);
  assert.equal(response.status, status, JSON.stringify(response.error));
  if (status !== 200) return response.error.appCode;
  return response.body;
}

async function create(user = users[0], capacity = 3, topic = "test") {
  const r = await mutate("meetings.create", user, {
    termId: term,
    placeId: place,
    topic,
    type: "study",
    capacity,
    ...(capacity === 2 ? { twoPersonAcknowledged: true } : {}),
  });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.data.id as string;
}
async function availability(user: (typeof users)[number], slots: number[]) {
  const r = await mutate("availability.save", user, { termId: term, slots });
  assert.equal(r.status, 200, JSON.stringify(r.body));
}
async function createHosted(
  staff: (typeof users)[number],
  meeting: { title: string; studentEmails: string[] },
) {
  const project = await mutate("projects.create", staff, {
    title: "Synthetic project",
    activityType: "mentoring",
  });
  const response = await mutate("projects.createMeetings", staff, {
    projectId: project.body.id,
    meetings: [meeting],
  });
  if (response.status === 200) response.body = response.body.meetings[0];
  return response;
}
async function legacyHosted(
  staff: (typeof users)[number],
  meeting: { title: string; studentEmails: string[] },
) {
  const id = randomUUID();
  await pool.query(
    "INSERT INTO hosted_meetings(id,host_id,term_id,title,capacity,expires_at,require_activity,require_expenses) VALUES($1,$2,$3,$4,$5,now()+interval '90 days',true,true)",
    [id, staff.id, term, meeting.title, meeting.studentEmails.length],
  );
  await pool.query(
    `INSERT INTO hosted_members(meeting_id,user_id,member_no)
    SELECT $1,u.id,e.member_no FROM unnest($2::text[]) WITH ORDINALITY e(email,member_no) JOIN users u USING(email)`,
    [id, meeting.studentEmails],
  );
  return read("hostedMeetings.detail", staff, { meetingId: id });
}
async function fixture() {
  await pool.query("TRUNCATE schools CASCADE");
  await pool.query("TRUNCATE auth_limits,deletion_outbox");
  await pool.query(
    "INSERT INTO schools(id,name,timezone,departments,entry_years) VALUES($1,'Synthetic school','UTC',ARRAY['test'],ARRAY[2026])",
    [school],
  );
  await pool.query(
    "INSERT INTO school_domains(domain,school_id) VALUES('school.example',$1)",
    [school],
  );
  await pool.query(
    "INSERT INTO terms(id,school_id,name,starts_on,ends_on) VALUES($1,$2,'Synthetic term',current_date-1,current_date+60)",
    [term, school],
  );
  await pool.query(
    "INSERT INTO term_slots(term_id,slot_code,starts_at,ends_at) VALUES($1,$2,'10:00','11:00'),($1,$3,'11:00','12:00')",
    [term, slot, other],
  );
  await pool.query(
    "INSERT INTO places(id,school_id,name) VALUES($1,$2,'Synthetic public place')",
    [place, school],
  );
  await pool.query(
    `INSERT INTO app_settings(id,school_id,current_term_id,registration_open,service_ends_on,privacy_version,privacy_notice,launch_verified_at)
    VALUES(1,$1,$2,true,current_date+90,'test-v1',$3,now())`,
    [
      school,
      term,
      JSON.stringify(
        Object.fromEntries(
          [
            "operatorContact",
            "responsibleContact",
            "processors",
            "mailRoute",
            "deletionInstructions",
            "cookies",
            "items",
            "purposes",
            "retention",
          ].map((k) => [k, "synthetic only"]),
        ),
      ),
    ],
  );
  for (const [i, u] of users.entries()) {
    await pool.query(
      "INSERT INTO users(id,school_id,email,privacy_version,privacy_acknowledged_at) VALUES($1,$2,$3,'test-v1',now())",
      [u.id, school, `user${i}@school.example`],
    );
    await pool.query(
      "INSERT INTO sessions(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '7 days')",
      [u.id, hash(u.raw)],
    );
    await pool.query(
      "INSERT INTO availability(user_id,term_id,slots) VALUES($1,$2,$3)",
      [u.id, term, [slot]],
    );
  }
}
test("실제 PostgreSQL oRPC 계약·동시성·삭제", {
  skip: !enabled,
}, async (t) => {
  assert.ok(mailDir);
  try {
    await t.test(
      "삭제가 연쇄되는 외래 키는 모두 인덱스로 찾을 수 있다",
      async () => {
        const { rows } = await pool.query(
          `SELECT c.conrelid::regclass::text AS source,c.conname FROM pg_constraint c
      WHERE c.contype='f' AND c.confdeltype='c' AND c.connamespace='public'::regnamespace
      AND NOT EXISTS(SELECT 1 FROM pg_index i WHERE i.indrelid=c.conrelid AND i.indpred IS NULL AND i.indkey[0]=c.conkey[1])
      ORDER BY source,c.conname`,
        );
        assert.deepEqual(rows, []);
      },
    );
    await fixture();
    await t.test(
      "oRPC는 공개 설정·본인 계정·역할 제한·서명된 커서를 검증한다",
      async () => {
        const student = users[0],
          staff = users[5];
        await pool.query("UPDATE users SET role='institution' WHERE id=$1", [
          staff.id,
        ]);
        const guest = { ...student, raw: "" };
        const config = await query("configuration", undefined, guest);
        const health = await legacyHealth(
          new Request(`${origin}/api/trpc/configuration`),
        );
        assert.equal(health.status, 200);
        assert.deepEqual(await health.json(), { json: config });
        assert.equal(config.school.id, school);
        assert.equal(config.term.id, term);
        assert.equal(config.places[0].id, place);
        assert.equal(
          await query("me", undefined, guest, 401),
          "UNAUTHENTICATED",
        );
        for (const actor of [student, staff]) {
          const me = await query("me", undefined, actor);
          assert.equal(me.id, actor.id);
          assert.equal(me.role, actor === staff ? "institution" : "student");
        }
        assert.equal(
          await query(
            "availability.byTerm",
            { termId: randomUUID() },
            student,
            404,
          ),
          "NOT_FOUND",
        );
        assert.equal(
          await query(
            "availability.byTerm",
            { termId: "invalid" },
            student,
            400,
          ),
          "INVALID_INPUT",
        );
        assert.equal(
          await query("availability.history", undefined, staff, 403),
          "FORBIDDEN",
        );
        assert.equal(
          await query("availability.byTerm", { termId: term }, staff, 403),
          "FORBIDDEN",
        );
        assert.equal(await query("meetings.list", {}, staff, 403), "FORBIDDEN");
        for (const invalid of [
          { limit: 0 },
          { limit: 51 },
          { type: "unknown" },
          { membership: "unknown" },
          { membership: "" },
          { topic: "test" },
          { overlapOnly: true },
          { userId: staff.id },
          { cursor: "bad" },
        ]) {
          assert.equal(
            await query("meetings.list", invalid, student, 400),
            "INVALID_INPUT",
          );
        }
        const ids = [await create(users[1]), await create(users[2])];
        const filter = { type: "study", membership: "unjoined", limit: 1 };
        const first = await query("meetings.list", filter);
        const cursor = first.nextCursor;
        assert.ok(cursor);
        const second = await query("meetings.list", { ...filter, cursor });
        assert.equal(second.nextCursor, null);
        assert.deepEqual(
          [...first.data, ...second.data].map((m) => m.id).sort(),
          ids.sort(),
        );
        const hosted = await createHosted(staff, {
          title: "Hosted",
          studentEmails: ["user0@school.example", "user1@school.example"],
        });
        assert.equal(hosted.status, 200);
        const { projectId } = (await query("hostedMeetings.list", {}, staff))
          .data[0];
        assert.ok(projectId);
        const project = await query(
          "hostedMeetings.list",
          { projectId },
          staff,
        );
        assert.equal(project.data[0].id, hosted.body.id);
        assert.equal(
          await query("hostedMeetings.list", { projectId }, student, 403),
          "FORBIDDEN",
        );
      },
    );
    await fixture();
    await t.test(
      "모임 상세는 권한에 맞는 동작과 조율 버전을 제공한다",
      async () => {
        const id = await create();
        const host = await read("meetings.detail", users[0], {
            meetingId: id,
          }),
          visitor = await read("meetings.detail", users[1], {
            meetingId: id,
          });
        assert.ok(host.body.etag);
        assert.equal(visitor.body.etag, host.body.etag);
        assert.equal(host.body.data.isMember, true);
        assert.equal(visitor.body.data.hostId === users[1].id, false);
        assert.equal(
          (
            await mutate(
              "meetings.join",
              users[1],
              { meetingId: id },
              { "x-csrf-token": "invalid" },
            )
          ).status,
          403,
        );
        assert.equal(visitor.body.data.isMember, false);
        assert.equal(
          (await mutate("meetings.join", users[1], { meetingId: id })).status,
          200,
        );
        const current = await read("meetings.detail", users[0], {
          meetingId: id,
        });
        assert.equal(
          (
            await mutate("meetings.confirm", users[0], {
              meetingId: id,
              date: today,
              slot,

              expectedVersion: current.body.etag,
            })
          ).status,
          200,
        );
        assert.equal(
          (await read("meetings.detail", users[0], { meetingId: id })).body.data
            .state,
          "confirmed",
        );
        assert.equal(
          (await mutate("meetings.close", users[0], { meetingId: id })).status,
          200,
        );
      },
    );
    await t.test(
      "데모는 현재 기능의 예시를 채우고 재실행 시 수정 내용과 제출 자료를 보존한다",
      async () => {
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          await client.query("TRUNCATE schools CASCADE");
          const db = repositories(client, { ...runtime, demoEnabled: true });
          await seedDemo(db);
          const counts = async () =>
            (
              await client.query(`SELECT
          (SELECT count(*)::integer FROM meetings) AS meetings,
          (SELECT count(*)::integer FROM comments) AS comments,
          (SELECT count(*)::integer FROM hosted_projects) AS projects,
          (SELECT count(*)::integer FROM hosted_meetings) AS hosted,
          (SELECT count(*)::integer FROM hosted_notices) AS notices,
          (SELECT count(*)::integer FROM activity_documents) AS documents`)
            ).rows[0];
          const before = await counts();
          assert.deepEqual(before, {
            meetings: 7,
            comments: 6,
            projects: 5,
            hosted: 6,
            notices: 11,
            documents: 5,
          });
          assert.equal(
            (
              await client.query(
                "SELECT count(*)::integer AS n FROM term_slots",
              )
            ).rows[0].n,
            70,
          );
          assert.equal(
            (
              await client.query(
                "SELECT count(*)::integer AS n FROM meetings WHERE state='confirmed' AND confirmation_source='intersection'",
              )
            ).rows[0].n,
            1,
          );
          assert.equal(
            (
              await client.query(
                "SELECT count(*)::integer AS n FROM meetings WHERE type='reflection'",
              )
            ).rows[0].n,
            1,
          );
          const proposal = (
            await client.query(`SELECT m.state,p.status,count(a.user_id)::integer AS acceptances
          FROM meetings m JOIN proposals p ON p.meeting_id=m.id
          LEFT JOIN proposal_acceptances a ON a.proposal_id=p.id GROUP BY m.state,p.status`)
          ).rows;
          assert.deepEqual(proposal, [
            { state: "proposing", status: "pending", acceptances: 1 },
          ]);
          const documents = (
            await client.query(
              "SELECT activity_submitted,expenses_submitted,expenses FROM activity_documents",
            )
          ).rows;
          assert.equal(
            documents.filter(
              (d) => d.activity_submitted && d.expenses_submitted,
            ).length,
            3,
          );
          assert.equal(
            documents.filter(
              (d) => d.expenses_submitted && d.expenses.length === 0,
            ).length,
            2,
          );
          assert.equal(
            documents.filter(
              (d) => d.activity_submitted && !d.expenses_submitted,
            ).length,
            2,
          );
          assert.equal(
            documents
              .flatMap((d) => d.expenses)
              .reduce((sum, e) => sum + e.amount, 0),
            3000,
          );
          const staff = (await db.auth.findUserByEmail([demoAccounts[0].email]))
            .rows[0];
          const student = (
            await db.auth.findUserByEmail([demoAccounts[1].email])
          ).rows[0];
          await client.query(
            "UPDATE availability SET slots='{}' WHERE user_id=$1",
            [student.id],
          );
          await client.query("UPDATE comments SET body='실습 중 수정한 내용'");
          const { id: tipId } = (
            await client.query(
              "UPDATE places SET name='TIP' WHERE name='기술혁신파크(TIP)' RETURNING id",
            )
          ).rows[0];
          await client.query(
            "UPDATE term_slots SET starts_at='17:30',ends_at='18:20' WHERE slot_code=109",
          );
          await client.query(
            "DELETE FROM term_slots WHERE slot_code%100 IN (13,14)",
          );
          await seedDemo(db);
          assert.deepEqual(await counts(), before);
          assert.deepEqual(
            (
              await client.query("SELECT id,name FROM places WHERE id=$1", [
                tipId,
              ])
            ).rows,
            [{ id: tipId, name: "기술혁신파크(TIP)" }],
          );
          assert.deepEqual(
            (
              await client.query(
                "SELECT slot_code,starts_at,ends_at FROM term_slots WHERE slot_code IN (109,514) ORDER BY slot_code",
              )
            ).rows,
            [
              { slot_code: 109, starts_at: "17:25:00", ends_at: "18:15:00" },
              { slot_code: 514, starts_at: "21:40:00", ends_at: "22:30:00" },
            ],
          );
          assert.deepEqual(
            (
              await client.query(
                "SELECT slots FROM availability WHERE user_id=$1",
                [student.id],
              )
            ).rows[0].slots,
            [],
          );
          assert.ok(
            (await client.query("SELECT body FROM comments")).rows.every(
              (c) => c.body === "실습 중 수정한 내용",
            ),
          );
          assert.equal(staff.role, "institution");
          assert.equal(student.role, "student");
          await client.query(
            "UPDATE terms SET starts_on=current_date-90,ends_on=current_date-31",
          );
          await client.query(
            "UPDATE app_settings SET service_ends_on=current_date-1",
          );
          await seedDemo(db);
          assert.deepEqual(await counts(), before);
          const current = (await db.configuration.getSettings()).rows[0];
          assert.ok(
            current.ends_on > current.today &&
              current.service_ends_on > current.today,
          );
        } finally {
          await client.query("ROLLBACK");
          client.release();
        }
      },
    );
    await t.test(
      "이전 회고 자료를 작성자·참여 번호·작성 시각과 함께 코멘트로 이전한다",
      async () => {
        const id = await create();
        await mutate("meetings.join", users[1], { meetingId: id });
        const db = await pool.connect();
        try {
          await db.query("BEGIN");
          await db.query(
            await readFile(
              new URL(
                "../db/migrations/008_meeting_reflections.sql",
                import.meta.url,
              ),
              "utf8",
            ),
          );
          const value = "가".repeat(1000),
            createdAt = "2026-10-01T01:02:03.000Z";
          for (const u of [users[0], users[1]])
            await db.query(
              `INSERT INTO meeting_reflections(meeting_id,user_id,activity_date,activity_slot,done,learned,next_step,created_at)
          VALUES($1,$2,$3,$4,$5,'배움','다음',$6)`,
              [id, u.id, today, slot, value, createdAt],
            );
          await db.query(
            await readFile(
              new URL(
                "../db/migrations/011_reflections_to_comments.sql",
                import.meta.url,
              ),
              "utf8",
            ),
          );
          const rows = (
            await db.query("SELECT * FROM comments WHERE meeting_id=$1", [id])
          ).rows;
          assert.equal(rows.length, 6);
          for (const [index, u] of [users[0], users[1]].entries()) {
            const own = rows.filter((r) => r.author_id === u.id);
            assert.deepEqual(
              own.map((r) => r.body).sort(),
              [value, "배움", "다음"].sort(),
            );
            assert.ok(
              own.every(
                (r) =>
                  r.author_member_no === index + 1 &&
                  r.created_at.toISOString() === createdAt,
              ),
            );
          }
          assert.equal(
            (
              await db.query(
                "SELECT to_regclass('meeting_reflections') AS relation",
              )
            ).rows[0].relation,
            null,
          );
        } finally {
          await db.query("ROLLBACK");
          db.release();
        }
      },
    );
    await t.test(
      "모임별 시간 제거 마이그레이션은 학기 교집합을 재검증하고 전원 동의를 보존한다",
      async () => {
        const db = await pool.connect();
        try {
          await db.query("BEGIN");
          await db.query(
            "CREATE TABLE meeting_overrides (meeting_id uuid,user_id uuid,slots smallint[])",
          );
          const cases = [
            {
              state: "confirmed",
              source: "intersection",
              confirmedSlot: slot,
              expected: "confirmed",
            },
            {
              state: "confirmed",
              source: "intersection",
              confirmedSlot: other,
              expected: "undecided",
            },
            {
              state: "confirmed",
              source: "proposal",
              confirmedSlot: other,
              expected: "confirmed",
            },
            {
              state: "proposing",
              source: null,
              confirmedSlot: null,
              expected: "undecided",
            },
          ];
          const ids: string[] = [];
          for (const c of cases) {
            const id = randomUUID();
            ids.push(id);
            await db.query(
              `INSERT INTO meetings(id,host_id,term_id,topic,type,place_id,state,confirmation_source,confirmed_date,confirmed_slot,expires_at)
            VALUES($1,$2,$3,'Migration fixture','study',$4,$5,$6,$7,$8,now()+interval '5 days')`,
              [
                id,
                users[0].id,
                term,
                place,
                c.state,
                c.source,
                c.confirmedSlot ? today : null,
                c.confirmedSlot,
              ],
            );
            for (const [i, user] of [users[0], users[1]].entries())
              await db.query(
                "INSERT INTO meeting_members(meeting_id,user_id,member_no) VALUES($1,$2,$3)",
                [id, user.id, i + 1],
              );
            await db.query("INSERT INTO meeting_overrides VALUES($1,$2,$3)", [
              id,
              users[1].id,
              [other],
            ]);
            if (c.state === "proposing")
              await db.query(
                "INSERT INTO proposals(meeting_id,proposed_date,proposed_slot) VALUES($1,$2,$3)",
                [id, today, other],
              );
          }
          const before = (
            await db.query(
              "SELECT id,expires_at FROM meetings WHERE id=ANY($1)",
              [ids],
            )
          ).rows;
          await db.query(
            await readFile(
              new URL(
                "../db/migrations/010_remove_meeting_overrides.sql",
                import.meta.url,
              ),
              "utf8",
            ),
          );
          for (const [i, id] of ids.entries()) {
            const m = (
              await db.query("SELECT * FROM meetings WHERE id=$1", [id])
            ).rows[0];
            assert.equal(m.state, cases[i].expected);
            assert.equal(Number(m.version), 2);
            assert.equal(
              m.confirmed_slot,
              cases[i].expected === "confirmed" ? cases[i].confirmedSlot : null,
            );
            assert.equal(
              m.confirmation_source,
              cases[i].expected === "confirmed" ? cases[i].source : null,
            );
            assert.equal(
              m.expires_at.toISOString(),
              before.find((row) => row.id === id).expires_at.toISOString(),
            );
          }
          assert.equal(
            (
              await db.query(
                "SELECT status FROM proposals WHERE meeting_id=$1",
                [ids[3]],
              )
            ).rows[0].status,
            "cancelled",
          );
          assert.equal(
            (
              await db.query(
                "SELECT to_regclass('meeting_overrides') AS relation",
              )
            ).rows[0].relation,
            null,
          );
        } finally {
          await db.query("ROLLBACK");
          db.release();
        }
      },
    );
    await t.test(
      "학기 시간 조회·최초 저장·동일값 재저장은 등록 상태와 수정 시각을 보존",
      async () => {
        const user = users[6];
        await pool.query(
          "DELETE FROM availability WHERE user_id=$1 AND term_id=$2",
          [user.id, term],
        );
        assert.deepEqual(
          await query("availability.byTerm", { termId: term }, user),
          {
            termId: term,
            registered: false,
            slots: [],
            updatedAt: null,
          },
        );
        const saved = await mutate("availability.save", user, {
          termId: term,
          slots: [],
        });
        assert.equal(saved.status, 200);
        assert.deepEqual(saved.body, {
          termId: term,
          registered: true,
          slots: [],
          updatedAt: saved.body.updatedAt,
        });
        assert.ok(saved.body.updatedAt);
        assert.deepEqual(
          await query("availability.byTerm", { termId: term }, user),
          saved.body,
        );
        assert.deepEqual(
          (
            await mutate("availability.save", user, {
              termId: term,
              slots: [],
            })
          ).body,
          saved.body,
        );
        const updated = await mutate("availability.save", user, {
          termId: term,
          slots: [slot],
        });
        assert.equal(updated.status, 200);
        assert.deepEqual(updated.body.slots, [slot]);
        assert.deepEqual(
          await query("availability.byTerm", { termId: term }, user),
          updated.body,
        );
      },
    );
    await t.test(
      "계정 유형은 운영자 감사 후 지정·세션 폐기하고 담당자의 학생 API 접근을 차단",
      async () => {
        const target = users[5];
        let auditOk = false;
        const events: Record<string, unknown>[] = [];
        const receiver = createServer((req, res) => {
          let body = "";
          req.on("data", (chunk) => {
            body += chunk;
          });
          req.on("end", () => {
            events.push(JSON.parse(body));
            res.writeHead(auditOk ? 204 : 503);
            res.end();
          });
        });
        await new Promise<void>((resolve) =>
          receiver.listen(0, "127.0.0.1", resolve),
        );
        const address = receiver.address();
        assert.ok(address && typeof address !== "string");
        const env = {
          ...process.env,
          OPERATOR_ID: "synthetic-operator",
          AUDIT_DELIVERY_URL: `http://127.0.0.1:${address.port}`,
          AUDIT_DELIVERY_TOKEN: "synthetic-audit",
        };
        const run = (role: string) =>
          promisify(execFile)(
            process.execPath,
            [
              "--conditions=react-server",
              "--import",
              "tsx",
              "backend/scripts/account-role.ts",
              target.id,
              role,
              "synthetic role review",
            ],
            { env },
          );
        try {
          assert.equal(
            (await mutate("account.update", target, { role: "institution" }))
              .status,
            400,
          );
          const pending = randomUUID();
          await pool.query(
            "INSERT INTO otp_challenges(id,school_id,email,code_hmac,expires_at) SELECT $1,school_id,email,'synthetic',now()+interval '10 minutes' FROM users WHERE id=$2",
            [pending, target.id],
          );
          const hasPendingOtp = async () =>
            (
              await pool.query("SELECT 1 FROM otp_challenges WHERE id=$1", [
                pending,
              ])
            ).rowCount === 1;
          await assert.rejects(run("institution"));
          assert.ok(await hasPendingOtp());
          assert.equal((await query("me", undefined, target)).role, "student");
          auditOk = true;
          await run("institution");
          assert.equal(await hasPendingOtp(), false);
          assert.equal(
            await query("me", undefined, target, 401),
            "UNAUTHENTICATED",
          );
          await pool.query(
            "INSERT INTO sessions(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '7 days')",
            [target.id, hash(target.raw)],
          );
          assert.equal(
            (await query("me", undefined, target)).role,
            "institution",
          );
          await query("meetings.list", {}, target, 403);
          await query("availability.history", undefined, target, 403);
          for (const path of [
            "meetings.create",
            "account.update",
            "safety.report",
            "safety.blocks",
          ]) {
            assert.equal(
              (
                await (path === "safety.blocks" ? read : mutate)(
                  path,
                  target,
                  {},
                )
              ).status,
              403,
            );
          }
          assert.equal(events.at(-1)?.action, "account.role.institution");
          assert.equal(
            JSON.stringify(events).includes("@school.example"),
            false,
          );
          await run("student");
          assert.equal(
            await query("me", undefined, target, 401),
            "UNAUTHENTICATED",
          );
          await pool.query(
            "INSERT INTO sessions(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '7 days')",
            [target.id, hash(target.raw)],
          );
          assert.equal((await query("me", undefined, target)).role, "student");
        } finally {
          await new Promise<void>((resolve) => receiver.close(() => resolve()));
        }
      },
    );
    await t.test(
      "프로젝트별 일괄 생성·전체 롤백·담당자 격리·만료·탈퇴",
      async () => {
        async function staffAccount() {
          const u = { id: randomUUID(), raw: randomUUID(), school_id: school };
          await pool.query(
            "INSERT INTO users(id,school_id,email,role,privacy_version,privacy_acknowledged_at) VALUES($1,$2,$3,'institution','test-v1',now())",
            [u.id, school, `${u.id}@school.example`],
          );
          await pool.query(
            "INSERT INTO sessions(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '7 days')",
            [u.id, hash(u.raw)],
          );
          return u;
        }
        const staff = await staffAccount(),
          otherStaff = await staffAccount();
        const meeting = {
          title: "첫 모임",
          studentEmails: ["user0@school.example", "user1@school.example"],
        };
        assert.equal(
          (
            await mutate("projects.create", users[0], {
              title: "프로젝트",
            })
          ).status,
          403,
        );
        assert.equal((await read("projects.list", users[0], {})).status, 403);
        assert.equal(
          (
            await mutate(
              "projects.create",
              staff,
              { title: "프로젝트" },
              { "x-csrf-token": "bad" },
            )
          ).status,
          403,
        );
        const created = await mutate("projects.create", staff, {
          title: "프로젝트",
          activityType: "plogging",
        });
        assert.equal(created.status, 200, JSON.stringify(created.body));
        const project = created.body,
          id = project.id;
        assert.ok(id);
        assert.deepEqual(
          (await read("projects.detail", staff, { projectId: id })).body,
          (await read("projects.list", staff, {})).body.data[0],
        );
        assert.equal(
          (await read("projects.detail", users[0], { projectId: id })).status,
          403,
        );
        assert.equal(
          (await read("projects.detail", otherStaff, { projectId: id })).status,
          404,
        );
        assert.equal(project.meetingCount, 0);
        assert.equal(project.activityType, "plogging");
        assert.deepEqual(
          (await read("projects.list", otherStaff, {})).body.data,
          [],
        );
        assert.equal(
          (
            await mutate("projects.createMeetings", otherStaff, {
              projectId: id,
              meetings: [meeting],
            })
          ).status,
          404,
        );
        assert.equal(
          (
            await mutate("projects.createMeetings", users[0], {
              projectId: id,
              meetings: [meeting],
            })
          ).status,
          403,
        );
        assert.equal(
          (
            await mutate(
              "projects.createMeetings",
              staff,
              { projectId: id, meetings: [meeting] },
              { "x-csrf-token": "bad" },
            )
          ).status,
          403,
        );
        for (const studentEmails of [
          ["user0@school.example", "missing@school.example"],
          ["user0@school.example", `${staff.id}@school.example`],
        ]) {
          const failed = await mutate("projects.createMeetings", staff, {
            projectId: id,

            meetings: [meeting, { ...meeting, studentEmails }],
          });
          assert.equal(failed.status, 422);
          assert.equal(failed.error.row, 2);
          assert.deepEqual(Object.keys(failed.error).sort(), [
            "appCode",
            "code",
            "httpStatus",
            "requestId",
            "row",
          ]);
          assert.equal(
            (
              await pool.query(
                "SELECT 1 FROM hosted_meetings WHERE project_id=$1",
                [id],
              )
            ).rowCount,
            0,
          );
        }
        const invalidBatch = await mutate("projects.createMeetings", staff, {
          projectId: id,

          meetings: [meeting, { ...meeting, studentEmails: ["invalid"] }],
        });
        assert.equal(invalidBatch.status, 400);
        assert.equal(invalidBatch.error.row, 2);
        const batch = await mutate("projects.createMeetings", staff, {
          projectId: id,

          meetings: [
            meeting,
            {
              ...meeting,
              title: "둘째 모임",
              studentEmails: ["user3@school.example", "user2@school.example"],
            },
          ],
        });
        assert.equal(batch.status, 200, JSON.stringify(batch.body));
        assert.equal(batch.body.createdCount, 2);
        const ids = batch.body.meetings.map((m: { id: string }) => m.id);
        assert.equal(new Set(ids).size, 2);
        for (const id of ids) {
          assert.equal(
            (await read("hostedMeetings.detail", staff, { meetingId: id }))
              .status,
            200,
          );
        }
        assert.deepEqual(
          batch.body.meetings[1].members.map(
            (m: { userId: string; memberNo: number }) => [m.userId, m.memberNo],
          ),
          [
            [users[3].id, 1],
            [users[2].id, 2],
          ],
        );
        assert.ok(
          batch.body.meetings.every(
            (m: { projectId: string; projectTitle: string; date: null }) =>
              m.projectId === id &&
              m.projectTitle === "프로젝트" &&
              m.date === null,
          ),
        );
        const listed = await query(
          "hostedMeetings.list",
          { projectId: id },
          staff,
        );
        assert.equal(listed.data.length, 2);
        assert.equal(
          (await read("projects.list", staff, {})).body.data[0].meetingCount,
          2,
        );
        await query("hostedMeetings.list", { projectId: id }, otherStaff, 404);
        assert.equal(
          (
            await read("hostedMeetings.detail", users[0], {
              meetingId: ids[1],
            })
          ).status,
          404,
        );
        const studentDetail = await read("hostedMeetings.detail", users[0], {
          meetingId: ids[0],
        });
        assert.equal(studentDetail.body.data.activityType, "plogging");
        assert.ok(
          listed.data.every(
            (m: { activityType: string }) => m.activityType === "plogging",
          ),
        );
        assert.equal(studentDetail.body.data.projectTitle, "프로젝트");
        assert.equal(JSON.stringify(listed).includes("@school.example"), false);
        const rename = { title: "수정한 프로젝트", previousTitle: "프로젝트" };
        for (const [user, status] of [
          [users[0], 403],
          [otherStaff, 404],
        ] as const)
          assert.equal(
            (
              await mutate("projects.rename", user, {
                projectId: id,
                ...rename,
              })
            ).status,
            status,
          );
        assert.equal(
          (
            await mutate(
              "projects.rename",
              staff,
              { projectId: id, ...rename },
              {
                "x-csrf-token": "bad",
              },
            )
          ).status,
          403,
        );
        assert.equal(
          (
            await mutate("projects.rename", staff, {
              projectId: id,
              ...rename,
              title: " ",
            })
          ).status,
          400,
        );
        assert.equal(
          (
            await mutate("projects.rename", staff, {
              projectId: id,
              ...rename,
            })
          ).status,
          200,
        );
        assert.equal(
          (
            await mutate("projects.rename", staff, {
              projectId: id,
              ...rename,
            })
          ).status,
          412,
        );
        assert.equal(
          (
            await read("hostedMeetings.detail", users[0], {
              meetingId: ids[0],
            })
          ).body.data.projectTitle,
          rename.title,
        );
        await pool.query(
          "UPDATE hosted_projects SET expires_at=now()+interval '1 day' WHERE id=$1",
          [id],
        );
        const capped = await mutate("projects.createMeetings", staff, {
          projectId: id,
          meetings: [meeting],
        });
        assert.equal(capped.status, 200);
        const projectExpiry = (
          await pool.query(
            "SELECT expires_at FROM hosted_projects WHERE id=$1",
            [id],
          )
        ).rows[0].expires_at.toISOString();
        const cappedMeeting = capped.body.meetings[0];
        assert.equal(cappedMeeting.expiresAt, projectExpiry);
        const scheduled = await mutate("hostedMeetings.schedule", users[0], {
          meetingId: cappedMeeting.id,
          date: today,
          slot,
          placeId: place,
          expectedVersion: cappedMeeting.etag,
        });
        assert.equal(scheduled.status, 200);
        assert.equal(scheduled.body.expiresAt, projectExpiry);
        const second = await mutate("projects.create", staff, {
          title: "다른 프로젝트",
        });

        const full = await mutate("projects.createMeetings", staff, {
          projectId: second.body.id,

          meetings: Array(20).fill({ ...meeting, title: "한".repeat(100) }),
        });
        assert.equal(full.status, 200);
        assert.equal(full.body.createdCount, 20);
        const page = await query(
          "hostedMeetings.list",
          { projectId: id, limit: 1 },
          staff,
        );
        assert.ok(page.nextCursor);
        const nextPage = await query(
          "hostedMeetings.list",
          { projectId: id, limit: 1, cursor: page.nextCursor },
          staff,
        );
        assert.equal(nextPage.data.length, 1);
        const projectsPage = await read("projects.list", staff, {
          limit: 1,
        });
        assert.ok(projectsPage.body.nextCursor);
        assert.equal(
          (
            await read("projects.list", staff, {
              limit: 1,
              cursor: projectsPage.body.nextCursor,
            })
          ).body.data.length,
          1,
        );
        await pool.query(
          "UPDATE hosted_projects SET expires_at=now()-interval '1 second' WHERE id=$1",
          [id],
        );
        assert.equal(
          (
            await mutate("projects.createMeetings", staff, {
              projectId: id,
              meetings: [meeting],
            })
          ).status,
          404,
        );
        assert.equal(
          (
            await read("hostedMeetings.detail", users[0], {
              meetingId: ids[0],
            })
          ).status,
          404,
        );
        assert.equal(
          (await query("hostedMeetings.list", {}, staff)).data.some(
            (m: { projectId: string }) => m.projectId === id,
          ),
          false,
        );
        assert.equal(
          (await read("projects.list", staff, {})).body.data.length,
          1,
        );
        assert.equal(
          (await read("projects.detail", staff, { projectId: id })).status,
          404,
        );
        assert.equal(
          (
            await mutate("projects.rename", staff, {
              projectId: id,
              title: "만료 후 수정",
              previousTitle: rename.title,
            })
          ).status,
          404,
        );
        await transaction(cleanup);
        assert.equal(
          (
            await pool.query(
              "SELECT 1 FROM hosted_meetings WHERE project_id=$1",
              [id],
            )
          ).rowCount,
          0,
        );
        assert.equal(
          (await pool.query("SELECT 1 FROM hosted_projects WHERE id=$1", [id]))
            .rowCount,
          0,
        );
        assert.equal(
          (
            await pool.query(
              "SELECT 1 FROM deletion_outbox WHERE entity_id=$1",
              [id],
            )
          ).rowCount,
          1,
        );
        await mutate("account.delete", staff);
        assert.equal(
          (
            await pool.query("SELECT 1 FROM hosted_projects WHERE host_id=$1", [
              staff.id,
            ])
          ).rowCount,
          0,
        );
        assert.equal(
          (
            await pool.query("SELECT 1 FROM hosted_meetings WHERE host_id=$1", [
              staff.id,
            ])
          ).rowCount,
          0,
        );
        assert.equal(
          (
            await pool.query(
              "SELECT 1 FROM deletion_outbox WHERE entity_id=$1",
              [second.body.id],
            )
          ).rowCount,
          1,
        );
        await mutate("account.delete", otherStaff);
      },
    );
    await t.test(
      "프로젝트에서 공지를 묶어 작성·수정하고 모임 조회·충돌·제출 설정 순서를 보존한다",
      async () => {
        const staff = {
          id: randomUUID(),
          raw: randomUUID(),
          school_id: school,
        };
        await pool.query(
          "INSERT INTO users(id,school_id,email,role,privacy_version,privacy_acknowledged_at) VALUES($1,$2,$3,'institution','test-v1',now())",
          [staff.id, school, `${staff.id}@school.example`],
        );
        await pool.query(
          "INSERT INTO sessions(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '7 days')",
          [staff.id, hash(staff.raw)],
        );
        const project = (
          await mutate("projects.create", staff, {
            title: "공지 프로젝트",
            activityType: "general",
          })
        ).body;
        const otherProject = (
          await mutate("projects.create", staff, {
            title: "다른 프로젝트",
            activityType: "general",
          })
        ).body;
        const meetings = [
          {
            title: "첫 모임",
            studentEmails: ["user0@school.example", "user1@school.example"],
          },
          {
            title: "둘째 모임",
            studentEmails: ["user0@school.example", "user1@school.example"],
          },
        ];
        const batch = await mutate("projects.createMeetings", staff, {
          projectId: project.id,
          meetings,
        });
        assert.equal(batch.status, 200);
        const ids = batch.body.meetings.map((m: { id: string }) => m.id);

        const notice = {
          title: "공통 공지",
          body: "공통 본문",
          documentRequirements: { activity: true, expenses: false },
        };
        assert.equal(
          (
            await mutate("projects.publish", users[0], {
              projectId: project.id,
              ...notice,
            })
          ).status,
          403,
        );
        assert.equal(
          (
            await mutate("projects.publish", staff, {
              projectId: otherProject.id,
              ...notice,
            })
          ).status,
          409,
        );
        assert.equal(
          (
            await mutate(
              "projects.publish",
              staff,
              { projectId: project.id, ...notice },
              {
                "x-csrf-token": "bad",
              },
            )
          ).status,
          403,
        );
        const published = await mutate("projects.publish", staff, {
          projectId: project.id,
          ...notice,
        });
        assert.equal(published.status, 200);
        const list = await read("projects.notices", staff, {
          projectId: project.id,
        });
        assert.equal(list.status, 200, JSON.stringify(list.body));
        assert.equal(list.body.data.length, 1);
        const n = list.body.data[0];
        assert.equal(Object.keys(n.meetings).length, 2);
        assert.equal(published.body.publicationId, n.id);
        assert.equal(
          (
            await read("projects.notice", staff, {
              projectId: project.id,
              noticeId: published.body.publicationId,
            })
          ).body.title,
          notice.title,
        );
        assert.equal(n.etag, `"${n.id}-v${n.version}"`);
        assert.deepEqual(n.submissionSummary, { total: 4, completed: 0 });
        assert.equal(
          (
            await mutate("projects.publish", staff, {
              projectId: project.id,
              ...notice,
              meetingIds: [ids[0]],
            })
          ).status,
          400,
        );
        const update = {
          title: "수정 제목",
          body: "수정 본문",
          documentRequirements: notice.documentRequirements,
          version: n.version,
        };
        assert.equal(
          (
            await mutate("projects.updateNotice", users[0], {
              projectId: project.id,
              noticeId: n.id,
              ...update,
            })
          ).status,
          403,
        );
        assert.equal(
          (
            await mutate("projects.updateNotice", staff, {
              projectId: otherProject.id,
              noticeId: n.id,
              ...update,
            })
          ).status,
          404,
        );
        assert.equal(
          (
            await mutate("projects.updateNotice", staff, {
              projectId: project.id,
              noticeId: n.id,
              ...update,
            })
          ).status,
          200,
        );
        assert.equal(
          (
            await mutate("projects.updateNotice", staff, {
              projectId: project.id,
              noticeId: n.id,
              ...update,
            })
          ).status,
          412,
        );
        for (const id of ids) {
          const rows = (
            await read("hostedMeetings.notices", users[0], { meetingId: id })
          ).body.data;
          assert.equal(rows[0].title, "수정 제목");
          assert.equal(rows[0].body, "수정 본문");
        }

        assert.equal(
          (
            await mutate("hostedMeetings.publish", staff, {
              meetingIds: [ids[0]],
              title: "모임 공지",
              body: "이 모임만",
            })
          ).status,
          200,
        );
        assert.equal(
          (
            await mutate("hostedMeetings.publish", users[0], {
              meetingIds: [ids[0]],
              title: "학생 공지",
              body: "거부",
            })
          ).status,
          403,
        );
        assert.equal(
          (
            await mutate("hostedMeetings.publish", staff, {
              meetingIds: [ids[0]],
              title: "변조",
              body: "거부",
              meetingId: ids[1],
            })
          ).status,
          400,
        );
        assert.ok(
          !(
            await read("hostedMeetings.notices", staff, {
              meetingId: ids[1],
            })
          ).body.data.some((n: { title: string }) => n.title === "모임 공지"),
        );
        const localNotice = (
          await read("projects.notices", staff, { projectId: project.id })
        ).body.data.find((n: { title: string }) => n.title === "모임 공지");
        await mutate("projects.deleteNotice", staff, {
          projectId: project.id,
          noticeId: localNotice.id,
          expectedVersion: localNotice.etag,
        });
        const first = await read("hostedMeetings.detail", users[0], {
          meetingId: ids[0],
        });
        assert.equal(
          (
            await mutate("hostedMeetings.schedule", users[0], {
              meetingId: ids[0],
              date: today,
              slot,
              placeId: place,
              expectedVersion: first.body.data.etag,
            })
          ).status,
          200,
        );
        assert.equal(
          (
            await mutate("hostedMeetings.submit", users[0], {
              meetingId: ids[0],
              content: "활동",
              outcome: "성과",
            })
          ).status,
          200,
        );
        assert.deepEqual(
          (await read("projects.notices", staff, { projectId: project.id }))
            .body.data[0].submissionSummary,
          { total: 4, completed: 1 },
        );
        const newer = {
          ...notice,
          title: "나중 제출 설정",
          documentRequirements: { activity: false, expenses: true },
        };
        assert.equal(
          (
            await mutate("projects.publish", staff, {
              projectId: project.id,
              ...newer,
            })
          ).status,
          200,
        );
        const next = (
          await read("projects.notices", staff, { projectId: project.id })
        ).body.data[0];
        assert.notEqual(next.id, n.id);
        assert.equal(
          (
            await mutate("projects.updateNotice", staff, {
              projectId: project.id,
              noticeId: n.id,

              ...update,
              version: 2,
              documentRequirements: { activity: true, expenses: true },
            })
          ).status,
          200,
        );
        assert.deepEqual(
          (
            await read("hostedMeetings.detail", users[0], {
              meetingId: ids[0],
            })
          ).body.data.documentRequirements,
          newer.documentRequirements,
        );
        assert.equal(
          (
            await mutate("projects.updateNotice", staff, {
              projectId: project.id,
              noticeId: next.id,
              ...update,
              version: next.version,
              documentRequirements: null,
            })
          ).status,
          200,
        );
        assert.deepEqual(
          (
            await read("hostedMeetings.detail", users[0], {
              meetingId: ids[0],
            })
          ).body.data.documentRequirements,
          { activity: true, expenses: true },
        );
        assert.equal(
          (
            await read("hostedMeetings.download", staff, {
              meetingId: ids[0],
              userId: users[0].id,
              kind: "activity",
            })
          ).status,
          200,
        );
        const page = await read("projects.notices", staff, {
          limit: 1,
          projectId: project.id,
        });
        assert.ok(page.body.nextCursor);
        assert.equal(
          (
            await read("projects.notices", staff, {
              limit: 1,
              cursor: page.body.nextCursor,
              projectId: project.id,
            })
          ).body.data.length,
          1,
        );
        const removal = { expectedVersion: `"${n.id}-v3"` };
        assert.equal(
          (
            await mutate("projects.deleteNotice", users[0], {
              projectId: project.id,
              noticeId: n.id,
              ...removal,
            })
          ).status,
          403,
        );
        assert.equal(
          (
            await mutate("projects.deleteNotice", staff, {
              projectId: otherProject.id,
              noticeId: n.id,
              ...removal,
            })
          ).status,
          404,
        );
        assert.equal(
          (
            await mutate(
              "projects.deleteNotice",
              staff,
              { projectId: project.id, noticeId: n.id },
              {
                ...removal,
                "x-csrf-token": "bad",
              },
            )
          ).status,
          403,
        );
        assert.equal(
          (
            await mutate("projects.deleteNotice", staff, {
              projectId: project.id,
              noticeId: n.id,
            })
          ).status,
          428,
        );
        assert.equal(
          (
            await mutate("projects.deleteNotice", staff, {
              projectId: project.id,
              noticeId: n.id,
              expectedVersion: "invalid",
            })
          ).status,
          412,
        );
        assert.equal(
          (
            await mutate("projects.deleteNotice", staff, {
              projectId: project.id,
              noticeId: n.id,

              expectedVersion: `"${n.id}-v2"`,
            })
          ).status,
          412,
        );
        assert.equal(
          (await read("projects.notices", staff, { projectId: project.id }))
            .body.data.length,
          2,
        );
        // Deleting the latest settings restores the previous notice's requirements.
        assert.equal(
          (
            await mutate("projects.publish", staff, {
              projectId: project.id,
              ...newer,
            })
          ).status,
          200,
        );
        const last = (
          await read("projects.notices", staff, { projectId: project.id })
        ).body.data[0];
        assert.equal(
          (
            await mutate("projects.deleteNotice", staff, {
              projectId: project.id,
              noticeId: last.id,
              expectedVersion: last.etag,
            })
          ).status,
          200,
        );
        assert.deepEqual(
          (
            await read("hostedMeetings.detail", users[0], {
              meetingId: ids[0],
            })
          ).body.data.documentRequirements,
          { activity: true, expenses: true },
        );
        const deletedRows = (
          await pool.query(
            "SELECT id FROM hosted_notices WHERE publication_id=$1",
            [n.id],
          )
        ).rows;
        assert.equal(
          (
            await mutate("projects.deleteNotice", staff, {
              projectId: project.id,
              noticeId: n.id,
              ...removal,
            })
          ).status,
          200,
        );
        assert.equal(
          (
            await mutate("projects.deleteNotice", staff, {
              projectId: project.id,
              noticeId: n.id,
              ...removal,
            })
          ).status,
          404,
        );
        assert.equal(
          (
            await pool.query(
              "SELECT 1 FROM deletion_outbox WHERE entity_id=ANY($1::uuid[])",
              [deletedRows.map((r) => r.id)],
            )
          ).rowCount,
          2,
        );
        for (const id of ids) {
          assert.equal(
            (
              await read("hostedMeetings.notices", users[0], {
                meetingId: id,
              })
            ).body.data.some((row: { id: string }) =>
              deletedRows.some((n) => n.id === row.id),
            ),
            false,
          );
          assert.deepEqual(
            (
              await read("hostedMeetings.detail", users[0], {
                meetingId: id,
              })
            ).body.data.documentRequirements,
            { activity: false, expenses: false },
          );
        }
        assert.equal(
          (
            await read("hostedMeetings.download", staff, {
              meetingId: ids[0],
              userId: users[0].id,
              kind: "activity",
            })
          ).status,
          200,
        );
        assert.equal(
          (
            await read("projects.notices", users[0], {
              projectId: project.id,
            })
          ).status,
          403,
        );
        await pool.query(
          "UPDATE hosted_projects SET expires_at=now()-interval '1 second' WHERE id=$1",
          [project.id],
        );
        assert.equal(
          (await read("projects.notices", staff, { projectId: project.id }))
            .status,
          404,
        );
        assert.equal(
          (
            await mutate("projects.updateNotice", staff, {
              projectId: project.id,
              noticeId: n.id,
              ...update,
              version: 3,
            })
          ).status,
          404,
        );
        await mutate("account.delete", staff);
      },
    );
    await t.test(
      "활동 템플릿 기본 공지와 선택적 제출 요구·서류별 완료·비활성 자료 보존",
      async () => {
        const staff = {
          id: randomUUID(),
          raw: randomUUID(),
          school_id: school,
        };
        await pool.query(
          "INSERT INTO users(id,school_id,email,role,privacy_version,privacy_acknowledged_at) VALUES($1,$2,$3,'institution','test-v1',now())",
          [staff.id, school, `${staff.id}@school.example`],
        );
        await pool.query(
          "INSERT INTO sessions(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '7 days')",
          [staff.id, hash(staff.raw)],
        );
        const values = {
          title: "활동",
          studentEmails: ["user0@school.example", "user1@school.example"],
        };
        for (const activityType of [
          "general",
          "plogging",
          "mentoring",
          "learning",
        ]) {
          const project = await mutate("projects.create", staff, {
            title: "템플릿 활동",
            activityType,
          });
          const batch = await mutate("projects.createMeetings", staff, {
            projectId: project.body.id,
            meetings: [values],
          });
          assert.equal(batch.status, 200, JSON.stringify(batch.body));
          const meeting = batch.body.meetings[0],
            id = meeting.id;
          const defaults = {
            activity: activityType !== "general",
            expenses: ["mentoring", "learning"].includes(activityType),
          };
          assert.deepEqual(meeting.documentRequirements, defaults);
          const notices = (
            await read("hostedMeetings.notices", users[0], { meetingId: id })
          ).body.data;
          assert.equal(notices.length, activityType === "general" ? 0 : 1);
          if (notices.length)
            assert.deepEqual(notices[0].documentRequirements, defaults);
          const scheduled = await mutate("hostedMeetings.schedule", users[0], {
            meetingId: id,
            date: today,
            slot,
            placeId: place,
            expectedVersion: meeting.etag,
          });
          assert.equal(scheduled.status, 200);
          const report = { content: "활동 내용", outcome: "활동 성과" };
          const first = await mutate("hostedMeetings.submit", users[0], {
            meetingId: id,
            ...report,
          });
          assert.equal(first.status, activityType === "general" ? 409 : 200);
          const requirements = { activity: false, expenses: true };
          const notice = {
            meetingIds: [id],
            title: "사용 내역 제출",
            body: "지출이 없으면 빈 목록으로 제출하세요.",
            documentRequirements: requirements,
          };
          assert.equal(
            (await mutate("hostedMeetings.publish", users[0], notice)).status,
            403,
          );
          assert.equal(
            (await mutate("hostedMeetings.publish", staff, notice)).status,
            200,
          );
          assert.deepEqual(
            (
              await read("hostedMeetings.detail", users[0], {
                meetingId: id,
              })
            ).body.data.documentRequirements,
            requirements,
          );
          assert.equal(
            (
              await mutate("hostedMeetings.submit", users[0], {
                meetingId: id,
                ...report,
                ...(first.status === 200
                  ? { expectedVersion: first.body.myDocuments.etag }
                  : {}),
              })
            ).status,
            409,
          );
          const before = (
            await query("hostedMeetings.list", {}, staff)
          ).data.find((m: { id: string }) => m.id === id);
          assert.equal(before.submittedCount, 0);
          const second = await mutate("hostedMeetings.submit", users[0], {
            meetingId: id,
            expenses: [],
            ...(first.status === 200
              ? { expectedVersion: first.body.myDocuments.etag }
              : {}),
          });
          assert.equal(second.status, 200, JSON.stringify(second.body));
          assert.equal(
            second.body.myDocuments.activitySubmitted,
            activityType !== "general",
          );
          assert.equal(second.body.myDocuments.expensesSubmitted, true);
          assert.equal(
            second.body.myDocuments.content,
            activityType === "general" ? "" : report.content,
          );
          assert.equal(
            (
              await read("hostedMeetings.download", staff, {
                meetingId: id,
                userId: users[0].id,
                kind: "activity",
              })
            ).status,
            activityType === "general" ? 404 : 200,
          );
          assert.equal(
            (
              await read("hostedMeetings.download", users[1], {
                meetingId: id,
                userId: users[0].id,
                kind: "expenses",
              })
            ).status,
            403,
          );
          assert.equal(
            (await query("hostedMeetings.list", {}, staff)).data.find(
              (m: { id: string }) => m.id === id,
            ).submittedCount,
            1,
          );
          assert.equal(
            (
              await mutate("hostedMeetings.publish", staff, {
                ...notice,
                documentRequirements: { activity: false, expenses: false },
              })
            ).status,
            200,
          );
          assert.equal(
            (
              await mutate("hostedMeetings.submit", users[0], {
                meetingId: id,
                expenses: [],
                expectedVersion: second.body.myDocuments.etag,
              })
            ).status,
            409,
          );
          assert.equal(
            (
              await read("hostedMeetings.download", staff, {
                meetingId: id,
                userId: users[0].id,
                kind: "expenses",
              })
            ).status,
            200,
          );
          assert.equal(
            (
              await read("hostedMeetings.detail", users[0], {
                meetingId: id,
              })
            ).body.data.myDocuments.expensesSubmitted,
            true,
          );
          assert.equal(
            (
              await read("hostedMeetings.detail", users[0], {
                meetingId: id,
              })
            ).body.data.canSubmit,
            false,
          );
          assert.equal(
            (await query("hostedMeetings.list", {}, staff)).data.find(
              (m: { id: string }) => m.id === id,
            ).submittedCount,
            0,
          );
          assert.equal(
            (
              await mutate("hostedMeetings.publish", staff, {
                meetingIds: [id],
                title: "일반 공지",
                body: "설정 유지",
              })
            ).status,
            200,
          );
          assert.deepEqual(
            (
              await read("hostedMeetings.detail", users[0], {
                meetingId: id,
              })
            ).body.data.documentRequirements,
            { activity: false, expenses: false },
          );
        }
        assert.equal((await mutate("account.delete", staff)).status, 200);
      },
    );
    await t.test(
      "담당자 집계: 진행 단계·미제출 학생 수·조회 순서·권한·만료",
      async () => {
        const [staff, otherStaff] = await Promise.all(
          [0, 1].map(async () => {
            const u = {
              id: randomUUID(),
              raw: randomUUID(),
              school_id: school,
            };
            await pool.query(
              "INSERT INTO users(id,school_id,email,role,privacy_version,privacy_acknowledged_at) VALUES($1,$2,$3,'institution','test-v1',now())",
              [u.id, school, `${u.id}@school.example`],
            );
            await pool.query(
              "INSERT INTO sessions(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '7 days')",
              [u.id, hash(u.raw)],
            );
            return u;
          }),
        );
        const studentEmails = ["user0@school.example", "user1@school.example"];
        async function project(
          activityType: string,
          titles: string[],
          title = activityType,
        ) {
          const created = await mutate("projects.create", staff, {
            title,
            activityType,
          });
          const batch = await mutate("projects.createMeetings", staff, {
            projectId: created.body.id,
            meetings: titles.map((title) => ({ title, studentEmails })),
          });
          assert.equal(batch.status, 200, JSON.stringify(batch.error));
          return {
            id: created.body.id as string,
            ids: batch.body.meetings.map((m: { id: string }) => m.id) as [
              string,
              ...string[],
            ],
          };
        }
        const plogging = await project("plogging", ["가", "나", "다", "라"]),
          general = await project("general", ["마"]);
        const [first, second, third] = plogging.ids;
        // 활동일은 학교 시간대의 오늘을 기준으로 옮긴다.
        const moveTo = (id: string, days: number) =>
          pool.query(
            "UPDATE hosted_meetings SET activity_date=(now() AT TIME ZONE 'UTC')::date+$2::integer,slot=$3,place_id=$4 WHERE id=$1",
            [id, days, slot, place],
          );
        const submit = async (user: (typeof users)[number], id: string) => {
          const response = await mutate("hostedMeetings.submit", user, {
            meetingId: id,
            content: "활동",
            outcome: "성과",
          });
          assert.equal(response.status, 200, JSON.stringify(response.error));
        };
        const overview = async () =>
          (await read("hostedMeetings.overview", staff)).body;
        const titles = (meetings: { title: string }[]) =>
          meetings.map((m) => m.title);

        assert.equal(
          (await read("hostedMeetings.overview", users[0])).status,
          403,
        );
        assert.deepEqual(
          (await read("hostedMeetings.overview", otherStaff)).body,
          {
            missingCount: 0,
            stages: { waiting: 0, unscheduled: 0, upcoming: 0, done: 0 },
            waiting: [],
            unscheduled: [],
            upcoming: [],
          },
        );
        const before = await overview();
        assert.equal(before.missingCount, 0);
        assert.equal(before.stages.unscheduled, 5);
        // 먼저 등록한 모임부터, 함께 등록한 모임은 이름순으로 보여 준다.
        assert.deepEqual(titles(before.unscheduled), [
          "가",
          "나",
          "다",
          "라",
          "마",
        ]);

        await moveTo(first, -2);
        const scheduleReminder = await mutate("hostedMeetings.publish", staff, {
          stage: "unscheduled",
          meetingIds: [...plogging.ids, ...general.ids],
          title: "일정 안내",
          body: "일정을 정해 주세요.",
        });
        assert.equal(scheduleReminder.status, 409);
        await moveTo(second, -5);
        await moveTo(third, 0);
        // 요구 서류가 없는 모임은 활동일이 지나면 완료다.
        await moveTo(general.ids[0], -1);
        await submit(users[0], second);
        const current = await overview();
        const waiting = await query(
          "hostedMeetings.list",
          { stage: "waiting", limit: 1 },
          staff,
        );
        const nextWaiting = await query(
          "hostedMeetings.list",
          { stage: "waiting", limit: 1, cursor: waiting.nextCursor },
          staff,
        );
        assert.deepEqual(titles([...waiting.data, ...nextWaiting.data]), [
          "나",
          "가",
        ]);
        assert.deepEqual(current.stages, {
          waiting: 2,
          unscheduled: 1,
          upcoming: 1,
          done: 1,
        });
        assert.equal(current.missingCount, 3);
        assert.deepEqual(titles(current.waiting), ["나", "가"]);
        assert.equal(current.waiting[0].submittedCount, 1);
        assert.equal(current.waiting[0].stage, "waiting");
        assert.deepEqual(titles(current.unscheduled), ["라"]);
        assert.deepEqual(titles(current.upcoming), ["다"]);

        const { expiresAt, ...summary } = (
          await read("projects.detail", staff, { projectId: plogging.id })
        ).body;
        assert.ok(new Date(expiresAt) > new Date());
        assert.deepEqual(summary, {
          id: plogging.id,
          title: "plogging",
          activityType: "plogging",
          meetingCount: 4,
          memberCount: 8,
          missingCount: 3,
          stages: { waiting: 2, unscheduled: 1, upcoming: 1, done: 0 },
        });

        // 전원이 내면 활동일 당일이라도 완료로 바뀐다.
        await submit(users[1], second);
        await submit(users[0], third);
        await submit(users[1], third);
        const reminder = {
          stage: "waiting",
          meetingIds: [first, second],
          title: "제출 안내",
          body: "서류를 제출해 주세요.",
        };
        assert.equal(
          (await mutate("hostedMeetings.publish", staff, reminder)).status,
          409,
        );
        assert.equal(
          (
            await pool.query(
              "SELECT id FROM hosted_notices WHERE meeting_id=$1 AND title=$2",
              [first, reminder.title],
            )
          ).rowCount,
          0,
        );
        assert.equal(
          (
            await mutate("hostedMeetings.publish", staff, {
              ...reminder,
              meetingIds: [first],
            })
          ).status,
          200,
        );
        const after = await overview();
        assert.deepEqual(after.stages, {
          waiting: 1,
          unscheduled: 1,
          upcoming: 0,
          done: 3,
        });
        assert.equal(after.missingCount, 2);
        assert.deepEqual(
          titles(
            (await query("hostedMeetings.list", { stage: "waiting" }, staff))
              .data,
          ),
          ["가"],
        );
        // 단계로 걸러도 커서 페이지가 이어진다.
        const page = await query(
          "hostedMeetings.list",
          { stage: "done", limit: 2 },
          staff,
        );
        const rest = await query(
          "hostedMeetings.list",
          { stage: "done", limit: 2, cursor: page.nextCursor },
          staff,
        );
        assert.deepEqual([...titles(page.data), ...titles(rest.data)].sort(), [
          "나",
          "다",
          "마",
        ]);
        assert.equal(rest.nextCursor, null);
        await query("hostedMeetings.list", { stage: "waiting" }, users[0], 403);
        await query("hostedMeetings.list", { stage: "unknown" }, staff, 400);

        await pool.query(
          "UPDATE hosted_projects SET expires_at=now()-interval '1 second' WHERE id=$1",
          [plogging.id],
        );
        const expired = await overview();
        assert.equal(expired.missingCount, 0);
        assert.deepEqual(expired.stages, {
          waiting: 0,
          unscheduled: 0,
          upcoming: 0,
          done: 1,
        });
        const numbered = Array.from({ length: 60 }, (_, i) => `${i + 1}조`);
        const numberedProject = await project(
          "general",
          numbered.slice(0, 20),
          "번호순",
        );
        for (const start of [20, 40]) {
          const batch = await mutate("projects.createMeetings", staff, {
            projectId: numberedProject.id,
            meetings: numbered
              .slice(start, start + 20)
              .map((title) => ({ title, studentEmails })),
          });
          assert.equal(batch.status, 200, JSON.stringify(batch.error));
        }
        const filters = { projectId: numberedProject.id, limit: 50 };
        const firstPage = await query("hostedMeetings.list", filters, staff);
        assert.ok(firstPage.nextCursor);
        const lastPage = await query(
          "hostedMeetings.list",
          { ...filters, cursor: firstPage.nextCursor },
          staff,
        );
        assert.deepEqual(titles(firstPage.data), numbered.slice(0, 50));
        assert.deepEqual(titles(lastPage.data), numbered.slice(50));
        assert.equal(lastPage.nextCursor, null);
        const home = await overview();
        assert.deepEqual(
          titles(
            home.unscheduled.filter(
              (m: { projectId: string }) => m.projectId === numberedProject.id,
            ),
          ),
          numbered,
        );
        for (const user of [staff, otherStaff])
          assert.equal((await mutate("account.delete", user)).status, 200);
      },
    );
    await t.test(
      "대학 주관 모임: 학생 배정·일정 권한/경합·여러 모임 공지·서류·만료/탈퇴 삭제",
      async () => {
        async function account(role: AccountRole) {
          const u = { id: randomUUID(), raw: randomUUID(), school_id: school };
          await pool.query(
            "INSERT INTO users(id,school_id,email,role,privacy_version,privacy_acknowledged_at) VALUES($1,$2,$3,$4,'test-v1',now())",
            [u.id, school, `${u.id}@school.example`, role],
          );
          await pool.query(
            "INSERT INTO sessions(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '7 days')",
            [u.id, hash(u.raw)],
          );
          return u;
        }
        const staff = await account("institution"),
          otherStaff = await account("institution"),
          student = await account("student");
        const values = {
          title: "주관 모임",
          studentEmails: [
            `${student.id}@school.example`,
            "user1@school.example",
          ],
        };
        const schedule = { date: today, slot, placeId: place };
        assert.equal(
          (await mutate("hostedMeetings.create", staff, values)).status,
          404,
        );
        const created = await legacyHosted(staff, values);
        assert.equal(created.status, 200, JSON.stringify(created.body));
        const id = created.body.data.id;
        assert.equal(created.body.data.memberCount, 2);
        assert.deepEqual(
          created.body.data.members.map(
            (m: { userId: string; memberNo: number }) => [m.userId, m.memberNo],
          ),
          [
            [student.id, 1],
            [users[1].id, 2],
          ],
        );
        assert.equal(created.body.data.canSchedule, false);
        assert.equal(
          (await read("hostedMeetings.detail", student, { meetingId: id })).body
            .data.canSchedule,
          true,
        );
        assert.equal(created.body.data.date, null);
        assert.equal(created.body.data.canSubmit, false);
        assert.equal(
          (
            await mutate("hostedMeetings.submit", student, {
              meetingId: id,
              content: "내용",
              outcome: "성과",
              expenses: [],
            })
          ).status,
          422,
        );
        const summary = {
          id,
          documentRequirements: { activity: true, expenses: true },
          title: values.title,
          date: null,
          slot: null,
          place: null,
          capacity: 2,
          memberCount: 2,
          isMember: false,
        };
        assert.deepEqual((await query("hostedMeetings.list", {}, staff)).data, [
          { ...summary, submittedCount: 0, stage: "unscheduled" },
        ]);
        assert.deepEqual(
          (await query("hostedMeetings.list", {}, student)).data,
          [{ ...summary, isMember: true, documentsSubmitted: false }],
        );
        assert.equal(
          (
            await read("hostedMeetings.detail", otherStaff, {
              meetingId: id,
            })
          ).status,
          404,
        );
        assert.deepEqual(
          (await query("hostedMeetings.list", {}, otherStaff)).data,
          [],
        );
        assert.deepEqual(
          (await query("hostedMeetings.list", {}, users[4])).data,
          [],
        );
        assert.equal(
          (await read("hostedMeetings.detail", users[4], { meetingId: id }))
            .status,
          404,
        );
        assert.equal(
          (
            await mutate("hostedMeetings.schedule", staff, {
              meetingId: id,
              ...schedule,
              expectedVersion: created.body.data.etag,
            })
          ).status,
          403,
        );
        assert.equal(
          (
            await mutate("hostedMeetings.schedule", users[4], {
              meetingId: id,
              ...schedule,
              expectedVersion: created.body.data.etag,
            })
          ).status,
          404,
        );
        assert.equal(
          (
            await mutate("hostedMeetings.schedule", student, {
              meetingId: id,
              ...schedule,
            })
          ).status,
          428,
        );
        const assigned = await read("hostedMeetings.detail", student, {
          meetingId: id,
        });
        assert.equal(assigned.body.data.isMember, true);
        assert.equal(assigned.body.data.canSchedule, true);
        const race = await Promise.all(
          [student, users[1]].map((u) =>
            mutate("hostedMeetings.schedule", u, {
              meetingId: id,
              ...schedule,
              expectedVersion: created.body.data.etag,
            }),
          ),
        );
        assert.deepEqual(race.map((r) => r.status).sort(), [200, 412]);
        const success = race.find((r) => r.status === 200);
        assert.ok(success);
        const scheduled = success.body;
        assert.equal(scheduled.date, today);
        Object.assign(summary, {
          date: today,
          slot,
          place: "Synthetic public place",
        });
        const peer = users[1];
        const documents = {
          content: "=SUM(1,2)\n활동 내용",
          outcome: "성과",
          expenses: [{ date: today, description: "재료, 인쇄", amount: 12000 }],
        };
        assert.equal(
          (
            await mutate("hostedMeetings.submit", users[4], {
              meetingId: id,
              ...documents,
            })
          ).status,
          404,
        );
        assert.equal(
          (
            await mutate("hostedMeetings.submit", staff, {
              meetingId: id,
              ...documents,
            })
          ).status,
          403,
        );
        assert.equal(
          (
            await mutate(
              "hostedMeetings.submit",
              student,
              { meetingId: id, ...documents },
              {
                "x-csrf-token": "bad",
              },
            )
          ).status,
          403,
        );
        const incomplete = await mutate("hostedMeetings.submit", student, {
          meetingId: id,
          content: documents.content,
          expenses: [],
        });
        assert.equal(incomplete.status, 400);
        assert.equal(incomplete.error.appCode, "INVALID_INPUT");
        const submitted = await mutate("hostedMeetings.submit", student, {
          meetingId: id,
          ...documents,
        });
        assert.equal(submitted.status, 200, JSON.stringify(submitted.body));
        const etag = submitted.body.myDocuments.etag;
        assert.equal(
          (
            await mutate("hostedMeetings.schedule", peer, {
              meetingId: id,
              ...schedule,
              expectedVersion: scheduled.etag,
            })
          ).status,
          409,
        );
        assert.equal(
          (await read("hostedMeetings.detail", peer, { meetingId: id })).body
            .data.myDocuments,
          null,
        );
        assert.equal(
          (await read("hostedMeetings.detail", peer, { meetingId: id })).body
            .data.canSchedule,
          false,
        );
        assert.equal(
          (await read("hostedMeetings.detail", peer, { meetingId: id })).body
            .data.members,
          undefined,
        );
        assert.equal(
          (
            await mutate("hostedMeetings.submit", student, {
              meetingId: id,
              ...documents,
            })
          ).status,
          428,
        );
        const updated = await mutate("hostedMeetings.submit", student, {
          meetingId: id,
          ...documents,
          outcome: "수정 성과",
          expectedVersion: etag,
        });
        assert.equal(updated.status, 200);
        assert.equal(
          (
            await mutate("hostedMeetings.submit", student, {
              meetingId: id,
              ...documents,
              expectedVersion: etag,
            })
          ).status,
          412,
        );
        const detail = await read("hostedMeetings.detail", staff, {
          meetingId: id,
        });
        assert.equal(
          detail.body.data.members.filter(
            (m: { documents: unknown }) => m.documents,
          ).length,
          1,
        );
        assert.equal(
          detail.body.data.members[0].documents.outcome,
          "수정 성과",
        );
        assert.equal(
          JSON.stringify(detail.body).includes("@school.example"),
          false,
        );
        assert.deepEqual((await query("hostedMeetings.list", {}, staff)).data, [
          {
            ...summary,
            memberCount: 2,
            submittedCount: 1,
            stage: "upcoming",
          },
        ]);
        assert.deepEqual(
          (await query("hostedMeetings.list", {}, student)).data,
          [
            {
              ...summary,
              memberCount: 2,
              isMember: true,
              documentsSubmitted: true,
            },
          ],
        );
        // 다른 참여자가 제출한 서류를 본인이 제출한 것으로 표시하지 않는다.
        assert.equal(
          (await query("hostedMeetings.list", {}, peer)).data[0]
            .documentsSubmitted,
          false,
        );
        for (const kind of ["activity", "expenses"]) {
          const file = await read("hostedMeetings.download", staff, {
            meetingId: id,
            userId: student.id,
            kind: kind,
          });
          assert.equal(file.status, 200);
          assert.equal(typeof file.body, "string");
          assert.equal(file.headers.get("cache-control"), "no-store");
          assert.equal(
            (
              await read("hostedMeetings.download", student, {
                meetingId: id,
                userId: student.id,
                kind: kind,
              })
            ).status,
            200,
          );
          assert.equal(
            (
              await read("hostedMeetings.download", peer, {
                meetingId: id,
                userId: student.id,
                kind: kind,
              })
            ).status,
            403,
          );
          assert.equal(
            (
              await read("hostedMeetings.download", otherStaff, {
                meetingId: id,
                userId: student.id,
                kind: kind,
              })
            ).status,
            404,
          );
          assert.equal(
            (
              await read(
                "hostedMeetings.download",
                { ...staff, raw: "no-session" },
                { meetingId: id, userId: student.id, kind: kind },
              )
            ).status,
            401,
          );
          assert.ok(
            file.body.includes(kind === "activity" ? "'=SUM(1,2)" : "12000"),
          );
        }
        const oversized = {
          ...documents,
          expenses: Array.from({ length: 20 }, () => ({
            date: today,
            description: "한".repeat(120),
            amount: 1,
          })),
          content: "한".repeat(5000),
          outcome: "한".repeat(2000),
        };
        assert.equal(
          (
            await mutate("hostedMeetings.submit", student, {
              meetingId: id,
              ...oversized,
              expectedVersion: updated.body.myDocuments.etag,
            })
          ).status,
          200,
        );
        const future = new Date(`${today}T00:00:00Z`);
        future.setUTCDate(future.getUTCDate() + 7);
        const futureDate = future.toISOString().slice(0, 10);
        const futureMeeting = await createHosted(staff, values);
        assert.equal(futureMeeting.status, 200);
        const futureId = futureMeeting.body.id;
        assert.equal(
          (
            await mutate("hostedMeetings.schedule", student, {
              meetingId: futureId,
              ...schedule,
              date: futureDate,
              expectedVersion: futureMeeting.body.etag,
            })
          ).status,
          200,
        );
        const notice = {
          meetingIds: [id, futureId],
          title: "안내",
          body: "활동 보고서를 제출해주세요.",
        };
        assert.equal(
          (await mutate("hostedMeetings.publish", student, notice)).status,
          403,
        );
        const otherMeeting = await createHosted(otherStaff, values);
        assert.equal(
          (
            await mutate("hostedMeetings.publish", staff, {
              ...notice,
              meetingIds: [id, otherMeeting.body.id],
            })
          ).status,
          404,
        );
        assert.equal(
          (await read("hostedMeetings.notices", student, { meetingId: id }))
            .body.data.length,
          0,
        );
        const published = await mutate("hostedMeetings.publish", staff, notice);
        assert.equal(published.status, 200);
        assert.equal(published.body.publishedCount, 2);
        const primaryNotice = published.body.notices[0];
        assert.equal(primaryNotice.meetingId, id);
        assert.equal(
          (
            await read("hostedMeetings.notice", student, {
              meetingId: primaryNotice.meetingId,
              noticeId: primaryNotice.id,
            })
          ).body.title,
          notice.title,
        );
        assert.equal(
          (
            await read("hostedMeetings.notice", otherStaff, {
              meetingId: primaryNotice.meetingId,
              noticeId: primaryNotice.id,
            })
          ).status,
          404,
        );
        for (const target of [id, futureId]) {
          const notices = await read("hostedMeetings.notices", student, {
            meetingId: target,
          });
          assert.equal(notices.status, 200);
          assert.equal(notices.body.data[0].body, notice.body);
          assert.equal(
            (
              await read("hostedMeetings.notices", users[4], {
                meetingId: target,
              })
            ).status,
            404,
          );
          assert.equal(
            (
              await read("hostedMeetings.notices", otherStaff, {
                meetingId: target,
              })
            ).status,
            404,
          );
        }
        assert.equal(
          (
            await mutate("hostedMeetings.publish", staff, {
              meetingIds: Array(100).fill(id),
              title: "안".repeat(100),
              body: "한".repeat(5000),
            })
          ).status,
          200,
        );
        await mutate("hostedMeetings.publish", staff, {
          ...notice,
          meetingIds: [id, id],
        });
        const noticesPage = await read("hostedMeetings.notices", student, {
          limit: 1,
          meetingId: id,
        });
        assert.ok(noticesPage.body.nextCursor);
        assert.equal(
          (
            await read("hostedMeetings.notices", student, {
              limit: 1,
              cursor: noticesPage.body.nextCursor,
              meetingId: id,
            })
          ).body.data.length,
          1,
        );

        assert.equal(
          (
            await mutate("hostedMeetings.submit", student, {
              meetingId: futureId,
              ...documents,
            })
          ).status,
          422,
        );
        assert.equal(
          (
            await mutate("hostedMeetings.submit", peer, {
              meetingId: id,

              ...documents,
              expenses: [{ date: futureDate, description: "미래", amount: 1 }],
            })
          ).status,
          422,
        );
        assert.equal(
          (
            await mutate("hostedMeetings.submit", peer, {
              meetingId: id,
              ...documents,
              expenses: [],
            })
          ).status,
          200,
        );
        const page = await query("hostedMeetings.list", { limit: 1 }, staff);
        assert.equal(page.data.length, 1);
        assert.ok(page.nextCursor);
        const nextPage = await query(
          "hostedMeetings.list",
          { limit: 1, cursor: page.nextCursor },
          staff,
        );
        assert.equal(nextPage.data.length, 1);
        assert.notEqual(nextPage.data[0].id, page.data[0].id);
        const removable = await createHosted(staff, values);
        const removedId = removable.body.id;
        await mutate("hostedMeetings.schedule", student, {
          meetingId: removedId,
          ...schedule,
          expectedVersion: removable.body.etag,
        });
        assert.equal(
          (
            await mutate("hostedMeetings.submit", student, {
              meetingId: removedId,
              ...documents,
            })
          ).status,
          200,
        );
        await mutate("hostedMeetings.publish", staff, {
          ...notice,
          meetingIds: [removedId],
        });
        const projectRemoval = await createHosted(staff, values);
        const childId = projectRemoval.body.id;
        const projectId = (
          await pool.query(
            "SELECT project_id FROM hosted_meetings WHERE id=$1",
            [childId],
          )
        ).rows[0].project_id;

        await mutate("hostedMeetings.schedule", student, {
          meetingId: childId,
          ...schedule,
          expectedVersion: projectRemoval.body.etag,
        });
        assert.equal(
          (
            await mutate("hostedMeetings.submit", student, {
              meetingId: childId,
              ...documents,
            })
          ).status,
          200,
        );
        for (const [actor, status] of [
          [student, 403],
          [otherStaff, 404],
        ] as const)
          assert.equal(
            (await mutate("projects.delete", actor, { projectId: projectId }))
              .status,
            status,
          );
        assert.equal(
          (
            await mutate(
              "projects.delete",
              staff,
              { projectId: projectId },
              {
                "x-csrf-token": "bad",
              },
            )
          ).status,
          403,
        );
        assert.equal(
          (await mutate("projects.delete", staff, { projectId: projectId }))
            .status,
          200,
        );
        for (const table of [
          "hosted_meetings",
          "hosted_members",
          "hosted_notices",
          "activity_documents",
        ]) {
          assert.equal(
            (
              await pool.query(
                `SELECT 1 FROM ${table} WHERE ${table === "hosted_meetings" ? "id" : "meeting_id"}=$1`,
                [childId],
              )
            ).rowCount,
            0,
          );
        }
        assert.equal(
          (
            await pool.query(
              "SELECT 1 FROM deletion_outbox WHERE entity_id=$1",
              [projectId],
            )
          ).rowCount,
          1,
        );
        assert.equal(
          (await read("projects.detail", staff, { projectId: projectId }))
            .status,
          404,
        );
        assert.equal(
          (await mutate("projects.delete", staff, { projectId: projectId }))
            .status,
          404,
        );
        assert.equal(
          (
            await mutate("hostedMeetings.close", staff, {
              meetingId: removedId,
              confirmDeletion: false,
            })
          ).status,
          400,
        );
        assert.equal(
          (
            await mutate("hostedMeetings.close", student, {
              meetingId: removedId,
            })
          ).status,
          403,
        );
        assert.equal(
          (
            await mutate("hostedMeetings.close", otherStaff, {
              meetingId: removedId,
            })
          ).status,
          404,
        );
        assert.equal(
          (
            await mutate(
              "hostedMeetings.close",
              staff,
              { meetingId: removedId },
              {
                "x-csrf-token": "bad",
              },
            )
          ).status,
          403,
        );
        assert.equal(
          (
            await read("hostedMeetings.detail", staff, {
              meetingId: removedId,
            })
          ).status,
          200,
        );
        assert.equal(
          (
            await mutate("hostedMeetings.close", staff, {
              meetingId: removedId,
            })
          ).status,
          200,
        );
        for (const table of [
          "hosted_meetings",
          "hosted_members",
          "hosted_notices",
          "activity_documents",
        ]) {
          assert.equal(
            (
              await pool.query(
                `SELECT 1 FROM ${table} WHERE ${table === "hosted_meetings" ? "id" : "meeting_id"}=$1`,
                [removedId],
              )
            ).rowCount,
            0,
          );
        }
        assert.equal(
          (
            await pool.query(
              "SELECT 1 FROM deletion_outbox WHERE entity_id=$1",
              [removedId],
            )
          ).rowCount,
          1,
        );
        for (const actor of [staff, student]) {
          assert.equal(
            (
              await read("hostedMeetings.detail", actor, {
                meetingId: removedId,
              })
            ).status,
            404,
          );
          assert.equal(
            (
              await read("hostedMeetings.download", actor, {
                meetingId: removedId,
                userId: student.id,
                kind: "activity",
              })
            ).status,
            404,
          );
          assert.equal(
            (await query("hostedMeetings.list", {}, actor)).data.some(
              (m: { id: string }) => m.id === removedId,
            ),
            false,
          );
        }
        assert.equal(
          (
            await mutate("hostedMeetings.close", staff, {
              meetingId: removedId,
            })
          ).status,
          404,
        );
        const membership = (
          await pool.query(
            "SELECT id FROM hosted_members WHERE meeting_id=$1 AND user_id=$2",
            [id, student.id],
          )
        ).rows[0].id;
        assert.equal(
          (await mutate("hostedMeetings.leave", student, { meetingId: id }))
            .status,
          200,
        );
        assert.equal(
          (
            await pool.query(
              "SELECT 1 FROM activity_documents WHERE meeting_id=$1 AND user_id=$2",
              [id, student.id],
            )
          ).rowCount,
          0,
        );
        assert.equal(
          (
            await pool.query(
              "SELECT 1 FROM deletion_outbox WHERE entity_id=$1",
              [membership],
            )
          ).rowCount,
          1,
        );
        assert.equal(
          (await read("hostedMeetings.notices", student, { meetingId: id }))
            .status,
          404,
        );
        assert.equal((await mutate("account.delete", student)).status, 200);
        assert.equal(
          (
            await pool.query(
              "SELECT 1 FROM activity_documents WHERE user_id=$1",
              [student.id],
            )
          ).rowCount,
          0,
        );
        await pool.query(
          "UPDATE hosted_meetings SET expires_at=now()-interval '1 second' WHERE id=$1",
          [id],
        );
        assert.equal(
          (await read("hostedMeetings.detail", staff, { meetingId: id }))
            .status,
          404,
        );
        assert.equal(
          (
            await read("hostedMeetings.download", staff, {
              meetingId: id,
              userId: peer.id,
              kind: "expenses",
            })
          ).status,
          404,
        );
        assert.equal(
          (await read("hostedMeetings.notices", staff, { meetingId: id }))
            .status,
          404,
        );
        assert.equal(
          (
            await mutate("hostedMeetings.publish", staff, {
              meetingIds: [futureId, id],
              title: "만료",
              body: "공지",
            })
          ).status,
          404,
        );
        await transaction(cleanup);
        assert.equal(
          (
            await pool.query(
              "SELECT 1 FROM hosted_notices WHERE meeting_id=$1",
              [id],
            )
          ).rowCount,
          0,
        );
        assert.equal(
          (
            await pool.query(
              "SELECT 1 FROM activity_documents WHERE meeting_id=$1",
              [id],
            )
          ).rowCount,
          0,
        );
        assert.equal(
          (
            await pool.query(
              "SELECT 1 FROM deletion_outbox WHERE entity_id=$1",
              [id],
            )
          ).rowCount,
          1,
        );
        await mutate("account.delete", staff);
        assert.equal(
          (
            await pool.query("SELECT 1 FROM hosted_meetings WHERE host_id=$1", [
              staff.id,
            ])
          ).rowCount,
          0,
        );
        assert.equal(
          (
            await pool.query(
              "SELECT 1 FROM hosted_members WHERE meeting_id=$1",
              [futureId],
            )
          ).rowCount,
          0,
        );
        await mutate("account.delete", otherStaff);
      },
    );
    await t.test(
      "CSRF·미정의 필드·학교·프로필 공개 범위·고지·가입 차단",
      async () => {
        assert.equal(
          (
            await mutate(
              "meetings.create",
              users[0],
              {},
              { "x-csrf-token": "wrong" },
            )
          ).status,
          403,
        );
        assert.equal(
          (await mutate("account.update", users[0], { email: "fake" })).status,
          400,
        );
        assert.equal(
          (
            await mutate("account.update", users[0], {
              displayName: "private name",
            })
          ).status,
          400,
        );
        const updated = await mutate("account.update", users[0], {
          optionalProfileConsent: true,
          displayName: "private name",
          department: "test",
          entryYear: 2026,
          interests: ["SQL"],
        });
        assert.equal(updated.status, 200);
        assert.deepEqual(updated.body, await query("me", undefined, users[0]));
        const partial = await mutate("account.update", users[0], {
          displayName: "renamed",
        });
        assert.deepEqual(partial.body, {
          ...updated.body,
          displayName: "renamed",
        });
        const nullable = await mutate("account.update", users[0], {
          department: null,
          entryYear: null,
          interests: null,
        });
        assert.deepEqual(nullable.body, {
          ...partial.body,
          department: null,
          entryYear: null,
          interests: [],
        });
        const cleared = await mutate("account.update", users[0], {
          optionalProfileConsent: false,
        });
        assert.deepEqual(cleared.body, await query("me", undefined, users[0]));
        assert.equal(cleared.body.optionalProfileConsent, false);
        assert.equal(cleared.body.displayName, null);
        assert.deepEqual(cleared.body.interests, []);
        await mutate("account.update", users[0], {
          optionalProfileConsent: true,
          displayName: "private name",
          department: "test",
          entryYear: 2026,
          interests: ["SQL"],
        });
        const id = await create();
        const r = await read("meetings.detail", users[1], { meetingId: id });
        assert.equal(r.status, 200);
        assert.equal(r.body.data.intersectionSlots, undefined);
        assert.equal(r.body.data.proposal, undefined);
        assert.deepEqual(Object.keys(r.body.data.members[0].profile).sort(), [
          "department",
          "entryYear",
          "interests",
        ]);
        assert.equal(JSON.stringify(r.body).includes("private name"), false);
        assert.equal(JSON.stringify(r.body).includes("@school.example"), false);
        const alien = randomUUID();
        await pool.query(
          "INSERT INTO schools(id,name,timezone) VALUES($1,'Other synthetic school','UTC')",
          [alien],
        );
        await pool.query("UPDATE users SET school_id=$2 WHERE id=$1", [
          users[6].id,
          alien,
        ]);
        assert.equal(
          (await read("meetings.detail", users[6], { meetingId: id })).status,
          404,
        );
        await pool.query("UPDATE users SET school_id=$2 WHERE id=$1", [
          users[6].id,
          school,
        ]);
        await pool.query("UPDATE app_settings SET launch_verified_at=NULL");
        assert.equal(
          (
            await mutate("auth.issueOtp", users[0], {
              email: "new@school.example",
            })
          ).status,
          503,
        );
        await pool.query("UPDATE app_settings SET launch_verified_at=now()");
      },
    );
    await t.test(
      "학기 시간 목록·본인/학교 격리·만료 제외·불러온 시간 저장",
      async () => {
        const recent = randomUUID(),
          expired = randomUUID(),
          alien = randomUUID(),
          alienTerm = randomUUID();
        await pool.query(
          "INSERT INTO schools(id,name,timezone) VALUES($1,'Other synthetic school','UTC')",
          [alien],
        );
        await pool.query(
          `INSERT INTO terms(id,school_id,name,starts_on,ends_on) VALUES
        ($1,$4,'Recent synthetic term',current_date-60,current_date-1),
        ($2,$4,'Expired synthetic term',current_date-90,current_date-31),
        ($3,$5,'Other school term',current_date-60,current_date-1)`,
          [recent, expired, alienTerm, school, alien],
        );
        await pool.query(
          "INSERT INTO term_slots(term_id,slot_code,starts_at,ends_at) VALUES($1,$2,'10:00','11:00')",
          [recent, slot],
        );
        for (const id of [recent, expired, alienTerm])
          await pool.query(
            "INSERT INTO availability(user_id,term_id,slots) VALUES($1,$2,$3)",
            [users[0].id, id, [slot]],
          );
        await pool.query(
          "INSERT INTO availability(user_id,term_id,slots) VALUES($1,$2,$3)",
          [users[1].id, recent, []],
        );
        const sourceTerm = (
          await pool.query("SELECT starts_on,ends_on FROM terms WHERE id=$1", [
            recent,
          ])
        ).rows[0];
        const history = await query("availability.history");
        assert.deepEqual(
          history.map((t: { termId: string }) => t.termId),
          [term, recent],
        );
        assert.deepEqual(history[1], {
          termId: recent,
          name: "Recent synthetic term",
          startsOn: sourceTerm.starts_on,
          endsOn: sourceTerm.ends_on,
          slots: [slot],
          termSlots: [{ slot, startsAt: "10:00:00", endsAt: "11:00:00" }],
        });
        assert.deepEqual(
          (await query("availability.history", undefined, users[1])).find(
            (t: { termId: string }) => t.termId === recent,
          ).slots,
          [],
        );
        await query(
          "availability.history",
          undefined,
          { raw: "missing-session" },
          401,
        );
        await query(
          "availability.history",
          { userId: users[1].id },
          users[0],
          400,
        );
        await availability(users[0], history[1].slots);
        assert.deepEqual(
          (await query("availability.byTerm", { termId: recent })).slots,
          [slot],
        );
        await query("availability.byTerm", { termId: expired }, users[0], 404);
        await pool.query(
          "DELETE FROM availability WHERE term_id=ANY($1::uuid[])",
          [[recent, expired, alienTerm]],
        );
        await pool.query("DELETE FROM term_slots WHERE term_id=$1", [recent]);
        await pool.query("DELETE FROM terms WHERE id=ANY($1::uuid[])", [
          [recent, expired, alienTerm],
        ]);
        await pool.query("DELETE FROM schools WHERE id=$1", [alien]);
      },
    );
    await t.test("학기 전환 후 모임 원래 교시·확정·보관 만료", async () => {
      const id = await create(),
        nextTerm = randomUUID();
      const original = (
        await pool.query("SELECT starts_on,ends_on FROM terms WHERE id=$1", [
          term,
        ])
      ).rows[0];
      await pool.query(
        "INSERT INTO terms(id,school_id,name,starts_on,ends_on) VALUES($1,$2,'Next synthetic term',current_date-1,current_date+60)",
        [nextTerm, school],
      );
      await pool.query(
        "INSERT INTO term_slots(term_id,slot_code,starts_at,ends_at) VALUES($1,$2,'13:00','14:00')",
        [nextTerm, other],
      );
      try {
        await mutate("meetings.join", users[1], { meetingId: id });
        await pool.query("UPDATE app_settings SET current_term_id=$1", [
          nextTerm,
        ]);
        assert.equal((await query("configuration")).term.id, nextTerm);
        let d = await read("meetings.detail", users[0], { meetingId: id });
        assert.deepEqual(d.body.data.term, {
          id: term,
          startsOn: original.starts_on,
          endsOn: original.ends_on,
          slots: [
            { slot, startsAt: "10:00:00", endsAt: "11:00:00" },
            { slot: other, startsAt: "11:00:00", endsAt: "12:00:00" },
          ],
        });
        assert.equal(
          (await read("meetings.detail", users[2], { meetingId: id })).body.data
            .term,
          null,
        );

        d = await read("meetings.detail", users[0], { meetingId: id });
        assert.equal(
          (
            await mutate("meetings.confirm", users[0], {
              meetingId: id,
              date: today,
              slot,
              expectedVersion: d.body.etag,
            })
          ).status,
          200,
        );
        const mine = (await query("meetings.list", {})).data.find(
          (m: { id: string }) => m.id === id,
        );
        const outsider = (await query("meetings.list", {}, users[2])).data.find(
          (m: { id: string }) => m.id === id,
        );
        assert.equal(mine.isMember, true);
        assert.equal(outsider.isMember, false);
        await pool.query(
          "UPDATE terms SET starts_on=current_date-90,ends_on=current_date-31 WHERE id=$1",
          [term],
        );
        assert.equal(
          (await read("meetings.detail", users[0], { meetingId: id })).body.data
            .term,
          null,
        );
        assert.deepEqual(
          (await read("meetings.detail", users[0], { meetingId: id })).body.data
            .intersectionSlots,
          [],
        );
        assert.equal(
          (
            await read("meetings.availability", users[1], {
              meetingId: id,
              slots: [slot],
            })
          ).status,
          404,
        );
      } finally {
        await pool.query(
          "UPDATE terms SET starts_on=$2,ends_on=$3 WHERE id=$1",
          [term, original.starts_on, original.ends_on],
        );
        await pool.query("UPDATE app_settings SET current_term_id=$1", [term]);
        await pool.query("DELETE FROM term_slots WHERE term_id=$1", [nextTerm]);
        await pool.query("DELETE FROM terms WHERE id=$1", [nextTerm]);
      }
    });
    await t.test(
      "마지막 자리 동시 참여·중복·차단 쌍 참여·단조 번호",
      async () => {
        const id = await create(users[0], 2);
        const attempts = await Promise.all([
          mutate("meetings.join", users[1], { meetingId: id }),
          mutate("meetings.join", users[2], { meetingId: id }),
        ]);
        assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 409]);
        const winner = attempts[0].status === 200 ? users[1] : users[2];
        assert.equal(
          (await mutate("meetings.join", winner, { meetingId: id })).status,
          200,
        );
        assert.equal(
          (await read("meetings.detail", users[0], { meetingId: id })).body.data
            .memberCount,
          2,
        );
        assert.equal(
          (await mutate("meetings.leave", winner, { meetingId: id })).status,
          200,
        );
        const again = await mutate("meetings.join", winner, { meetingId: id });
        assert.equal(again.body.memberNo, 3);
        assert.equal(
          (await mutate("meetings.leave", users[0], { meetingId: id })).error
            .appCode,
          "HOST_CANNOT_LEAVE",
        );
        const common = await create(users[3], 4);
        await mutate("meetings.join", users[1], { meetingId: common });
        await mutate("safety.block", users[2], { userId: users[1].id });
        assert.equal(
          (await mutate("meetings.join", users[2], { meetingId: common })).error
            .appCode,
          "MEMBERSHIP_CONFLICT",
        );
        await mutate("safety.unblock", users[2], { userId: users[1].id });
      },
    );
    await t.test(
      "모임별 가능 시간 API 제거·확정 ETag·학기 변경·멱등 version",
      async () => {
        const id = await create();
        await mutate("meetings.join", users[1], { meetingId: id });
        assert.equal(
          (await read("meetings.availability", users[1], { meetingId: id }))
            .status,
          404,
        );
        let d = await read("meetings.detail", users[0], { meetingId: id });
        assert.equal(
          (
            await mutate("meetings.confirm", users[0], {
              meetingId: id,
              date: today,
              slot,
            })
          ).status,
          428,
        );
        for (const expectedVersion of [
          '"stale"',
          "*",
          `"stale", ${d.body.etag}`,
        ]) {
          const conflict = await mutate("meetings.confirm", users[0], {
            meetingId: id,
            date: today,
            slot,
            expectedVersion,
          });
          assert.equal(conflict.status, 412);
          assert.equal(conflict.error.appCode, "VERSION_CONFLICT");
        }
        const confirmed = await mutate("meetings.confirm", users[0], {
          meetingId: id,
          date: today,
          slot,
          expectedVersion: d.body.etag,
        });
        assert.equal(confirmed.body.data.state, "confirmed");
        await availability(users[1], []);
        d = await read("meetings.detail", users[0], { meetingId: id });
        assert.equal(d.body.data.state, "undecided");
        assert.equal(d.body.data.confirmation, null);
        const version = d.body.data.version;
        await availability(users[1], []);
        assert.equal(
          (await read("meetings.detail", users[0], { meetingId: id })).body.data
            .version,
          version,
        );
        await availability(users[1], [slot]);
      },
    );
    await t.test(
      "교집합 없는 제안·명시 전원 수락·신규 참여 차단·취소된 제안",
      async () => {
        await availability(users[2], [other]);
        const id = await create(users[3]);
        await mutate("meetings.join", users[2], { meetingId: id });
        let d = await read("meetings.detail", users[3], { meetingId: id });
        const p = await mutate("meetings.propose", users[3], {
          meetingId: id,
          date: today,
          slot,
          expectedVersion: d.body.etag,
        });
        assert.equal(p.status, 200);
        assert.equal(p.body.data.myAccepted, true);
        assert.deepEqual(p.body.data.acceptedMemberNos, [1]);
        assert.equal(d.body.data.nearIntersection, null);
        assert.equal(
          (
            await read("meetings.proposal", users[2], {
              meetingId: id,
              proposalId: p.body.data.id,
            })
          ).body.id,
          p.body.data.id,
        );
        assert.equal(
          (
            await read("meetings.proposal", users[4], {
              meetingId: id,
              proposalId: p.body.data.id,
            })
          ).status,
          403,
        );
        assert.equal(
          (await mutate("meetings.join", users[4], { meetingId: id })).error
            .appCode,
          "PROPOSAL_IN_PROGRESS",
        );
        const pid = p.body.data.id;
        let accepted = await mutate("meetings.accept", users[3], {
          meetingId: id,
          proposalId: pid,
          expectedVersion: p.body.etag,
        });
        assert.equal(accepted.body.data.state, "proposing");
        accepted = await mutate("meetings.accept", users[2], {
          meetingId: id,
          proposalId: pid,
          expectedVersion: accepted.body.etag,
        });
        assert.equal(accepted.body.data.state, "confirmed");
        assert.deepEqual(
          (await query("availability.byTerm", { termId: term }, users[2]))
            .slots,
          [other],
        );
        await availability(users[2], []);
        assert.deepEqual(
          (await query("availability.byTerm", { termId: term }, users[2]))
            .slots,
          [],
        );
        assert.equal(
          (await read("meetings.detail", users[3], { meetingId: id })).body.data
            .state,
          "confirmed",
        );
        await mutate("meetings.leave", users[2], { meetingId: id });
        const cancel = await create(users[3]);
        await mutate("meetings.join", users[2], { meetingId: cancel });
        d = await read("meetings.detail", users[3], { meetingId: cancel });
        const pending = await mutate("meetings.propose", users[3], {
          meetingId: cancel,
          date: today,
          slot,
          expectedVersion: d.body.etag,
        });
        await availability(users[2], [other]);
        d = await read("meetings.detail", users[3], { meetingId: cancel });
        assert.equal(d.body.data.state, "undecided");
        assert.equal(
          (
            await mutate("meetings.accept", users[2], {
              meetingId: cancel,
              proposalId: pending.body.data.id,
              expectedVersion: d.body.etag,
            })
          ).error.appCode,
          "PROPOSAL_STALE",
        );
        const retry = await mutate("meetings.propose", users[3], {
          meetingId: cancel,
          date: today,
          slot,
          expectedVersion: d.body.etag,
        });
        assert.equal(retry.status, 200);
        await availability(users[2], []);
        d = await read("meetings.detail", users[3], { meetingId: cancel });
        assert.equal(d.body.data.state, "undecided");
        assert.equal(
          (
            await mutate("meetings.accept", users[2], {
              meetingId: cancel,
              proposalId: retry.body.data.id,
              expectedVersion: d.body.etag,
            })
          ).error.appCode,
          "PROPOSAL_STALE",
        );
        await availability(users[2], [slot]);
      },
    );
    await t.test(
      "참여자 거절·확정 취소는 기존 동의를 무효화하고 새 조율을 요구한다",
      async () => {
        await availability(users[2], [other]);
        await availability(users[4], [other]);
        const id = await create(users[3], 3);
        await mutate("meetings.join", users[2], { meetingId: id });
        await mutate("meetings.join", users[4], { meetingId: id });
        const pre = await read("meetings.detail", users[3], {
          meetingId: id,
        });
        assert.deepEqual(pre.body.data.nearIntersection, {
          slots: [other],
          availableCount: 2,
          memberCount: 3,
        });
        const latest = async () => ({
          expectedVersion: (
            await read("meetings.detail", users[3], { meetingId: id })
          ).body.etag,
        });
        const propose = async () => {
          const p = await mutate("meetings.propose", users[3], {
            meetingId: id,
            date: today,
            slot,
            ...(await latest()),
          });
          assert.equal(p.status, 200);
          return p.body.data.id;
        };
        const proposal = await propose();
        await mutate("meetings.accept", users[2], {
          meetingId: id,
          proposalId: proposal,
          ...(await latest()),
        });
        const current = await latest();
        assert.equal(
          (
            await mutate("meetings.reject", users[5], {
              meetingId: id,
              proposalId: proposal,
              ...current,
            })
          ).status,
          403,
        );
        assert.equal(
          (
            await mutate("meetings.reject", users[3], {
              meetingId: id,
              proposalId: proposal,
              ...current,
            })
          ).status,
          403,
        );
        assert.equal(
          (
            await mutate("meetings.reject", users[2], {
              meetingId: id,
              proposalId: proposal,
            })
          ).status,
          428,
        );
        assert.equal(
          (
            await mutate("meetings.reject", users[2], {
              meetingId: id,
              proposalId: proposal,
              expectedVersion: '"stale"',
            })
          ).status,
          412,
        );
        assert.equal(
          (
            await mutate(
              "meetings.reject",
              users[2],
              { meetingId: id, proposalId: proposal },
              {
                "x-csrf-token": "bad",
                ...current,
              },
            )
          ).status,
          403,
        );
        const rejected = await mutate("meetings.reject", users[2], {
          meetingId: id,
          proposalId: proposal,
          ...current,
        });
        assert.equal(rejected.status, 200);
        assert.equal(rejected.body.data.state, "undecided");
        assert.equal(rejected.body.data.proposal, null);
        assert.equal(
          (
            await mutate("meetings.accept", users[2], {
              meetingId: id,
              proposalId: proposal,
              ...(await latest()),
            })
          ).error.appCode,
          "PROPOSAL_STALE",
        );
        const next = await propose();
        assert.deepEqual(
          (await read("meetings.detail", users[3], { meetingId: id })).body.data
            .proposal.acceptedMemberNos,
          [1],
        );
        assert.equal(
          (
            await mutate("meetings.cancelConfirmation", users[3], {
              meetingId: id,
              ...(await latest()),
            })
          ).error.appCode,
          "STATE_CONFLICT",
        );
        for (const user of [users[2], users[4]])
          assert.equal(
            (
              await mutate("meetings.accept", user, {
                meetingId: id,
                proposalId: next,
                ...(await latest()),
              })
            ).status,
            200,
          );
        assert.equal(
          (await read("meetings.detail", users[3], { meetingId: id })).body.data
            .state,
          "confirmed",
        );
        const confirmed = await latest();
        assert.equal(
          (
            await mutate("meetings.cancelConfirmation", users[2], {
              meetingId: id,
              ...confirmed,
            })
          ).status,
          403,
        );
        assert.equal(
          (
            await mutate("meetings.cancelConfirmation", users[3], {
              meetingId: id,
            })
          ).status,
          428,
        );
        assert.equal(
          (
            await mutate("meetings.cancelConfirmation", users[3], {
              meetingId: id,
              ...current,
            })
          ).status,
          412,
        );
        const cancelled = await mutate(
          "meetings.cancelConfirmation",
          users[3],
          { meetingId: id, ...confirmed },
        );
        assert.equal(cancelled.status, 200);
        let d = await read("meetings.detail", users[3], { meetingId: id });
        assert.equal(d.body.data.state, "undecided");
        assert.equal(d.body.data.confirmation, null);
        const unchanged = d.body.etag;
        assert.equal(
          (
            await mutate("meetings.cancelConfirmation", users[3], {
              meetingId: id,
              ...(await latest()),
            })
          ).body.etag,
          unchanged,
        );
        assert.equal(
          (
            await mutate("meetings.accept", users[2], {
              meetingId: id,
              proposalId: next,
              ...(await latest()),
            })
          ).error.appCode,
          "PROPOSAL_STALE",
        );
        const fresh = await propose();
        assert.deepEqual(
          (await read("meetings.detail", users[3], { meetingId: id })).body.data
            .proposal.acceptedMemberNos,
          [1],
        );
        await mutate("meetings.reject", users[2], {
          meetingId: id,
          proposalId: fresh,
          ...(await latest()),
        });
        await availability(users[2], [slot]);
        await availability(users[4], [slot]);
        assert.equal(
          (
            await mutate("meetings.confirm", users[3], {
              meetingId: id,
              date: today,
              slot,
              ...(await latest()),
            })
          ).body.data.state,
          "confirmed",
        );
        assert.equal(
          (
            await mutate("meetings.cancelConfirmation", users[3], {
              meetingId: id,
              ...(await latest()),
            })
          ).status,
          200,
        );
        d = await read("meetings.detail", users[3], { meetingId: id });
        assert.equal(d.body.data.state, "undecided");
        assert.equal(d.body.data.confirmation, null);
      },
    );
    await t.test("개설자 제안 철회·개설자 위임·모임 닫기", async () => {
      await availability(users[2], [other]);
      const id = await create(users[3]);
      await mutate("meetings.join", users[2], { meetingId: id });
      let d = await read("meetings.detail", users[3], { meetingId: id });
      const p = await mutate("meetings.propose", users[3], {
        meetingId: id,
        date: today,
        slot,
        expectedVersion: d.body.etag,
      });
      assert.equal(p.status, 200);
      const pid = p.body.data.id,
        proposal = pid;
      assert.deepEqual(p.body.data.acceptedMemberNos, [1]);
      const latest = { expectedVersion: p.body.etag };
      assert.equal(
        (
          await mutate("meetings.withdraw", users[2], {
            meetingId: id,
            proposalId: proposal,
            ...latest,
          })
        ).status,
        403,
      );
      assert.equal(
        (
          await mutate("meetings.withdraw", users[3], {
            meetingId: id,
            proposalId: proposal,
          })
        ).status,
        428,
      );
      assert.equal(
        (
          await mutate("meetings.withdraw", users[3], {
            meetingId: id,
            proposalId: proposal,
            expectedVersion: d.body.etag,
          })
        ).status,
        412,
      );
      const withdrawn = await mutate("meetings.withdraw", users[3], {
        meetingId: id,
        proposalId: proposal,
        ...latest,
      });
      assert.equal(withdrawn.status, 200);
      d = await read("meetings.detail", users[3], { meetingId: id });
      assert.equal(d.body.data.state, "undecided");
      assert.equal(d.body.data.proposal, null);
      assert.equal(d.body.etag, withdrawn.body.etag);
      assert.equal(
        (await pool.query("SELECT status FROM proposals WHERE id=$1", [pid]))
          .rows[0].status,
        "cancelled",
      );
      assert.equal(
        (
          await mutate("meetings.withdraw", users[3], {
            meetingId: id,
            proposalId: proposal,
            expectedVersion: d.body.etag,
          })
        ).error.appCode,
        "PROPOSAL_STALE",
      );
      assert.equal(
        (await mutate("meetings.join", users[4], { meetingId: id })).status,
        200,
      );
      const current = {
        expectedVersion: (
          await read("meetings.detail", users[3], { meetingId: id })
        ).body.etag,
      };
      assert.equal(
        (
          await mutate("meetings.transferHost", users[2], {
            meetingId: id,
            userId: users[4].id,
            ...current,
          })
        ).status,
        403,
      );
      assert.equal(
        (
          await mutate("meetings.transferHost", users[3], {
            meetingId: id,
            userId: users[2].id,
          })
        ).status,
        428,
      );
      for (const target of [users[3], users[5]])
        assert.equal(
          (
            await mutate("meetings.transferHost", users[3], {
              meetingId: id,
              userId: target.id,
              ...current,
            })
          ).error.appCode,
          "INVALID_MEMBER",
        );
      const moved = await mutate("meetings.transferHost", users[3], {
        meetingId: id,
        userId: users[2].id,
        ...current,
      });
      assert.equal(moved.status, 200);
      assert.equal(moved.body.data.hostId, users[2].id);
      assert.equal(
        moved.body.etag,
        (await read("meetings.detail", users[2], { meetingId: id })).body.etag,
      );
      assert.equal(
        (await mutate("meetings.leave", users[2], { meetingId: id })).error
          .appCode,
        "HOST_CANNOT_LEAVE",
      );
      assert.equal(
        (await mutate("meetings.leave", users[3], { meetingId: id })).status,
        200,
      );
      const comment = await mutate("meetings.addComment", users[4], {
        meetingId: id,
        body: "위임 후 코멘트",
      });
      assert.equal(comment.status, 200);
      const report = await mutate("safety.report", users[4], {
        targetType: "meeting",
        targetId: id,
        reason: "synthetic",
      });
      assert.equal(report.status, 200);

      assert.equal(
        (
          await read("safety.receipt", users[4], {
            reportId: report.body.id,
          })
        ).body.id,
        report.body.id,
      );
      assert.equal(
        (
          await read("safety.receipt", users[3], {
            reportId: report.body.id,
          })
        ).status,
        404,
      );
      assert.equal(
        (await mutate("meetings.close", users[4], { meetingId: id })).status,
        403,
      );
      assert.equal(
        (
          await mutate(
            "meetings.close",
            users[2],
            { meetingId: id },
            {
              "x-csrf-token": "bad",
            },
          )
        ).status,
        403,
      );
      assert.equal(
        (await mutate("meetings.close", users[2], { meetingId: id })).status,
        200,
      );
      assert.equal(
        (await read("meetings.detail", users[4], { meetingId: id })).status,
        404,
      );
      assert.equal(
        (await mutate("meetings.close", users[2], { meetingId: id })).status,
        404,
      );
      const remaining = (
        await pool.query(
          `SELECT (SELECT count(*) FROM meeting_members WHERE meeting_id=$1)::integer AS members,(SELECT count(*) FROM proposals WHERE meeting_id=$1)::integer AS proposals,
        (SELECT count(*) FROM comments WHERE meeting_id=$1)::integer AS comments,
        (SELECT count(*) FROM reports WHERE target_meeting_id=$1)::integer AS reports,(SELECT count(*) FROM deletion_outbox WHERE entity_id=$1)::integer AS outbox`,
          [id],
        )
      ).rows[0];
      assert.deepEqual(remaining, {
        members: 0,
        proposals: 0,
        comments: 0,
        reports: 0,
        outbox: 1,
      });
      await availability(users[2], [slot]);
    });
    await t.test(
      "대안 확정 후 학기 시간 변경 유지·신규 참여 조건·인원 감소·새 동의",
      async () => {
        await availability(users[2], [other]);
        const id = await create(users[3], 4);
        for (const user of [users[2], users[4]])
          assert.equal(
            (await mutate("meetings.join", user, { meetingId: id })).status,
            200,
          );
        let d = await read("meetings.detail", users[3], { meetingId: id });
        const p = await mutate("meetings.propose", users[3], {
          meetingId: id,
          date: today,
          slot,
          expectedVersion: d.body.etag,
        });
        assert.equal(p.status, 200);
        assert.equal(p.body.data.myAccepted, true);
        assert.deepEqual(p.body.data.acceptedMemberNos, [1]);
        assert.deepEqual(d.body.data.nearIntersection, {
          slots: [slot],
          availableCount: 2,
          memberCount: 3,
        });
        for (const user of [users[3], users[2], users[4]]) {
          d = await read("meetings.detail", users[3], { meetingId: id });
          assert.equal(
            (
              await mutate("meetings.accept", user, {
                meetingId: id,
                proposalId: p.body.data.id,
                expectedVersion: d.body.etag,
              })
            ).status,
            200,
          );
        }
        const confirmed = (
          await read("meetings.detail", users[3], { meetingId: id })
        ).body.data;
        assert.deepEqual(confirmed.confirmation, {
          date: today,
          slot,
          source: "proposal",
        });
        async function unchanged() {
          const current = (
            await read("meetings.detail", users[3], { meetingId: id })
          ).body.data;
          assert.equal(current.state, "confirmed");
          assert.deepEqual(current.confirmation, confirmed.confirmation);
          assert.equal(current.expiresAt, confirmed.expiresAt);
          return current;
        }
        await availability(users[3], []);
        await unchanged();
        await availability(users[3], [other]);
        await unchanged();
        await availability(users[3], []);
        const updated = await unchanged();
        assert.ok(updated.version > confirmed.version);
        assert.deepEqual(
          (await query("availability.byTerm", { termId: term }, users[3]))
            .slots,
          [],
        );
        assert.equal(
          (
            await pool.query(
              "SELECT count(*)::int AS n FROM proposal_acceptances WHERE proposal_id=$1",
              [p.body.data.id],
            )
          ).rows[0].n,
          3,
        );
        await availability(users[0], [other]);
        assert.equal(
          (await read("meetings.detail", users[0], { meetingId: id })).body.data
            .canJoin,
          false,
        );
        assert.equal(
          (await mutate("meetings.join", users[0], { meetingId: id })).error
            .appCode,
          "SLOT_NOT_ALLOWED",
        );
        await availability(users[0], [slot]);
        assert.equal(
          (await mutate("meetings.join", users[0], { meetingId: id })).status,
          200,
        );
        assert.equal(
          (
            await pool.query(
              "SELECT 1 FROM proposal_acceptances WHERE proposal_id=$1 AND user_id=$2",
              [p.body.data.id, users[0].id],
            )
          ).rowCount,
          0,
        );
        assert.equal(
          (await mutate("meetings.leave", users[0], { meetingId: id })).status,
          200,
        );
        await unchanged();
        assert.equal(
          (
            await mutate("meetings.removeMember", users[3], {
              meetingId: id,
              userId: users[4].id,
            })
          ).status,
          200,
        );
        await unchanged();
        assert.equal(
          (await mutate("meetings.leave", users[2], { meetingId: id })).status,
          200,
        );
        d = await read("meetings.detail", users[3], { meetingId: id });
        assert.equal(d.body.data.state, "undecided");
        assert.equal(d.body.data.confirmation, null);
        assert.equal(
          (await mutate("meetings.join", users[2], { meetingId: id })).status,
          200,
        );
        d = await read("meetings.detail", users[3], { meetingId: id });
        const fresh = await mutate("meetings.propose", users[3], {
          meetingId: id,
          date: today,
          slot: other,
          expectedVersion: d.body.etag,
        });
        assert.equal(fresh.status, 200);
        assert.notEqual(fresh.body.data.id, p.body.data.id);
        assert.deepEqual(fresh.body.data.acceptedMemberNos, [1]);
        const first = await mutate("meetings.accept", users[3], {
          meetingId: id,
          proposalId: fresh.body.data.id,
          expectedVersion: fresh.body.etag,
        });
        assert.equal(first.body.data.state, "proposing");
        const last = await mutate("meetings.accept", users[2], {
          meetingId: id,
          proposalId: fresh.body.data.id,
          expectedVersion: first.body.etag,
        });
        assert.equal(last.body.data.state, "confirmed");
        assert.deepEqual(
          (await read("meetings.detail", users[3], { meetingId: id })).body.data
            .confirmation,
          { date: today, slot: other, source: "proposal" },
        );
        await availability(users[2], [slot]);
        await availability(users[3], [slot]);
      },
    );
    await t.test(
      "회고 모임은 별도 유형으로 개설·탐색·참여·조회한다",
      async () => {
        const result = await mutate("meetings.create", users[0], {
          termId: term,
          placeId: place,
          topic: "한 주 돌아보기",
          type: "reflection",
          capacity: 3,
        });
        assert.equal(result.status, 200, JSON.stringify(result.body));
        const id = result.body.data.id;
        assert.equal(result.body.data.type, "reflection");
        const found = await query(
          "meetings.list",
          { type: "reflection", membership: "unjoined" },
          users[1],
        );
        assert.ok(found.data.some((m: { id: string }) => m.id === id));
        assert.ok(
          found.data.every((m: { type: string }) => m.type === "reflection"),
        );
        assert.equal(
          (await mutate("meetings.join", users[1], { meetingId: id })).status,
          200,
        );
        assert.equal(
          (await read("meetings.detail", users[1], { meetingId: id })).body.data
            .type,
          "reflection",
        );
        assert.equal(
          (await read("meetings.reflections", users[1], { meetingId: id }))
            .status,
          404,
        );
        assert.equal(
          (
            await read("meetings.reflections", users[1], {
              meetingId: id,
            })
          ).status,
          404,
        );
      },
    );
    await t.test("코멘트 권한·페이지 커서·나가기 후 거부", async () => {
      const id = await create(users[0], 3, "SQL % test");
      await mutate("meetings.join", users[1], { meetingId: id });
      assert.equal(
        (await read("meetings.comments", users[2], { meetingId: id })).status,
        403,
      );
      for (const body of ["<script>text only</script>", "second", "third"]) {
        const created = await mutate("meetings.addComment", users[1], {
          meetingId: id,
          body,
        });
        assert.equal(created.status, 200);
        assert.ok(created.body.id);
        assert.equal(
          (
            await read("meetings.comment", users[1], {
              meetingId: id,
              commentId: created.body.id,
            })
          ).body.body,
          body,
        );
        assert.equal(
          (
            await read("meetings.comment", users[2], {
              meetingId: id,
              commentId: created.body.id,
            })
          ).status,
          403,
        );
      }
      const first = await read("meetings.comments", users[0], {
        limit: 2,
        meetingId: id,
      });
      assert.equal(first.body.data.length, 2);
      assert.ok(first.body.nextCursor);
      const second = await read("meetings.comments", users[0], {
        limit: 2,
        cursor: first.body.nextCursor,
        meetingId: id,
      });
      assert.equal(second.body.data.length, 1);
      await mutate("meetings.leave", users[1], { meetingId: id });
      assert.equal(
        (
          await mutate("meetings.addComment", users[1], {
            meetingId: id,
            body: "late",
          })
        ).status,
        403,
      );
      assert.equal(
        (await read("meetings.comments", users[0], { meetingId: id })).body.data
          .length,
        3,
      );
    });
    await t.test(
      "모임 관리는 개설·참여 모임만 페이지별 조회하고 탈퇴한 모임을 제외한다",
      async () => {
        const own = await create(users[4], 3, "manage-filter");
        const joined = await create(users[0], 3, "manage-filter");
        const other = await create(users[1], 3, "manage-filter");
        await pool.query(
          "UPDATE meetings SET type='lunch' WHERE id=ANY($1::uuid[])",
          [[own, joined, other]],
        );
        assert.equal(
          (await mutate("meetings.join", users[4], { meetingId: joined }))
            .status,
          200,
        );
        const first = await query(
          "meetings.list",
          { type: "lunch", membership: "joined", limit: 1 },
          users[4],
        );
        assert.equal(first.data.length, 1);
        assert.equal(first.pendingCount, 2);
        assert.ok(first.nextCursor);
        const second = await query(
          "meetings.list",
          {
            type: "lunch",
            membership: "joined",
            limit: 1,
            cursor: first.nextCursor,
          },
          users[4],
        );
        assert.deepEqual(
          [...first.data, ...second.data].map((m) => m.id).sort(),
          [own, joined].sort(),
        );
        assert.equal(second.nextCursor, null);
        const discovery = await query(
          "meetings.list",
          { type: "lunch", membership: "unjoined" },
          users[4],
        );
        assert.deepEqual(
          discovery.data.map((m: { id: string }) => m.id),
          [other],
        );
        assert.equal(
          (await mutate("meetings.leave", users[4], { meetingId: joined }))
            .status,
          200,
        );
        const remaining = await query(
          "meetings.list",
          { type: "lunch", membership: "joined" },
          users[4],
        );
        assert.deepEqual(
          remaining.data.map((m: { id: string }) => m.id),
          [own],
        );
        const afterLeave = await query(
          "meetings.list",
          { type: "lunch", membership: "unjoined" },
          users[4],
        );
        assert.deepEqual(
          afterLeave.data.map((m: { id: string }) => m.id).sort(),
          [joined, other].sort(),
        );
      },
    );
    await t.test(
      "탐색은 겹침·최신순으로 페이지화하고 상세와 같은 요약을 반환한다",
      async () => {
        await fixture();
        const viewer = users[6];
        await availability(users[1], [other]);
        await availability(users[2], [slot, other]);
        const ids: string[] = [];
        // 가능 시간: viewer·0·2는 slot, 1·2는 other가 겹친다.
        for (const host of [0, 1, 2, 1, 0, 1, 0])
          ids.push(await create(users[host], ids.length === 5 ? 2 : 3));
        const [open, apart, mixed, fixedApart, proposing, full, blocked] = ids;
        for (const [meetingId, user] of [
          [mixed, users[1]],
          [full, users[2]],
          [blocked, users[3]],
        ] as const)
          assert.equal(
            (await mutate("meetings.join", user, { meetingId })).status,
            200,
          );
        await pool.query(
          "UPDATE meetings SET state='confirmed',confirmed_date=$2,confirmed_slot=$3,confirmation_source='proposal' WHERE id=$1",
          [fixedApart, today, other],
        );
        await pool.query("UPDATE meetings SET state='proposing' WHERE id=$1", [
          proposing,
        ]);
        await pool.query(
          "INSERT INTO blocks(blocker_id,blocked_id) VALUES($1,$2)",
          [users[3].id, viewer.id],
        );
        // 같은 시각에 만든 모임도 id 순서로 빠짐없이 넘긴다.
        await pool.query(
          "UPDATE meetings SET created_at=date_trunc('second',now())-array_position($1::uuid[],id)/3*interval '1 minute' WHERE id=ANY($1)",
          [ids],
        );
        const recent = (
          await pool.query<{ id: string }>(
            "SELECT id FROM meetings ORDER BY created_at DESC,id DESC",
          )
        ).rows.map((r) => r.id);
        const overlapping = [open, proposing, blocked];
        const expected = [
          ...recent.filter((id) => overlapping.includes(id)),
          ...recent.filter((id) => !overlapping.includes(id)),
        ];
        const pages = async (membership: string, limit: number) => {
          const data: { id: string }[] = [];
          let cursor: string | undefined;
          do {
            const page = await query(
              "meetings.list",
              { membership, limit, cursor },
              viewer,
            );
            data.push(...page.data);
            cursor = page.nextCursor ?? undefined;
          } while (cursor);
          return data;
        };
        for (const limit of [1, 2, 3, 20])
          assert.deepEqual(
            (await pages("unjoined", limit)).map((m) => m.id),
            expected,
          );
        assert.deepEqual(
          (await pages("all", 2)).map((m) => m.id),
          recent,
        );
        const matchesDetail = async () => {
          const list = await pages("all", 20);
          for (const summary of list) {
            const { data } = await query(
              "meetings.detail",
              { meetingId: summary.id },
              viewer,
            );
            assert.deepEqual(
              summary,
              Object.fromEntries(
                Object.keys(summary).map((key) => [key, data[key]]),
              ),
            );
          }
          return new Map(
            list.map((m) => [m.id, m as { id: string; canJoin: boolean }]),
          );
        };
        const summaries = await matchesDetail();
        assert.deepEqual(
          ids.filter((id) => {
            const summary = summaries.get(id);
            assert.ok(summary);
            return summary.canJoin;
          }),
          [open, apart, mixed],
        );
        const first = await query(
          "meetings.list",
          { membership: "unjoined", limit: 1 },
          viewer,
        );
        await pool.query("DELETE FROM meetings WHERE id=$1", [expected[0]]);
        const next = await query(
          "meetings.list",
          { membership: "unjoined", limit: 1, cursor: first.nextCursor },
          viewer,
        );
        assert.equal(next.data[0].id, expected[1]);
        await availability(viewer, []);
        const unset = (await pages("unjoined", 2)) as {
          id: string;
          overlapsMyAvailability: boolean;
        }[];
        assert.deepEqual(
          unset.map((m) => m.id),
          recent.filter((id) => id !== expected[0]),
        );
        assert.ok(unset.every((m) => !m.overlapsMyAvailability));
        await matchesDetail();
        await fixture();
      },
    );
    await t.test(
      "모임·차단 목록 페이지는 중복 없이 공개 필드만 반환",
      async () => {
        const ids = [];
        for (let i = 0; i < 3; i++)
          ids.push(await create(users[4], 3, "pagination"));
        await pool.query(
          "UPDATE meetings SET type='coffee' WHERE id=ANY($1::uuid[])",
          [ids],
        );
        const first = await query(
          "meetings.list",
          { type: "coffee", limit: 2 },
          users[4],
        );
        assert.equal(first.data.length, 2);
        assert.ok(first.nextCursor);
        const second = await query(
          "meetings.list",
          { type: "coffee", limit: 2, cursor: first.nextCursor },
          users[4],
        );
        assert.equal(second.nextCursor, null);
        assert.deepEqual(
          [...first.data, ...second.data].map((m) => m.id).sort(),
          ids.sort(),
        );
        for (const user of [users[0], users[1]])
          assert.equal(
            (await mutate("safety.block", users[4], { userId: user.id }))
              .status,
            200,
          );
        const a = await read("safety.blocks", users[4], { limit: 1 });
        assert.equal(a.body.data.length, 1);
        assert.ok(a.body.nextCursor);
        assert.deepEqual(Object.keys(a.body.data[0]).sort(), [
          "createdAt",
          "profile",
          "userId",
        ]);
        const b = await read("safety.blocks", users[4], {
          limit: 1,
          cursor: a.body.nextCursor,
        });
        assert.equal(b.body.nextCursor, null);
        assert.deepEqual(
          [a.body.data[0].userId, b.body.data[0].userId].sort(),
          [users[0].id, users[1].id].sort(),
        );
        for (const user of [users[0], users[1]])
          await mutate("safety.unblock", users[4], { userId: user.id });
      },
    );
    await t.test(
      "서로 다른 3명 신고 제한·반복 1명·기각/만료 해제",
      async () => {
        for (let i = 0; i < 3; i++)
          assert.equal(
            (
              await mutate("safety.report", users[i], {
                targetType: "user",
                targetId: users[4].id,
                reason: "synthetic report",
              })
            ).status,
            200,
          );
        await mutate("safety.report", users[0], {
          targetType: "user",
          targetId: users[4].id,
          reason: "repeat",
        });
        assert.equal(
          (await query("me", undefined, users[4])).creationRestricted,
          true,
        );
        assert.equal(
          (
            await mutate("meetings.create", users[4], {
              termId: term,
              placeId: place,
              topic: "blocked",
              type: "study",
            })
          ).status,
          403,
        );
        await pool.query(
          "UPDATE reports SET status='dismissed' WHERE reporter_id=$1 AND target_user_id=$2",
          [users[2].id, users[4].id],
        );
        assert.equal(
          (await query("me", undefined, users[4])).creationRestricted,
          false,
        );
        await pool.query(
          "UPDATE reports SET expires_at=now()-interval '1 second' WHERE target_user_id=$1",
          [users[4].id],
        );
      },
    );
    await t.test(
      "차단 원자 이탈·양방향 숨김·탈퇴 CASCADE·만료 즉시 숨김",
      async () => {
        const id = await create();
        await mutate("meetings.join", users[5], { meetingId: id });
        assert.equal(
          (await mutate("safety.block", users[0], { userId: users[5].id }))
            .status,
          200,
        );
        assert.equal(
          (await read("meetings.detail", users[5], { meetingId: id })).status,
          404,
        );
        assert.equal(
          (await read("meetings.detail", users[0], { meetingId: id })).body.data
            .memberCount,
          1,
        );
        await mutate("safety.unblock", users[0], { userId: users[5].id });
        const hosted = await create(users[5]);
        await mutate("meetings.join", users[0], { meetingId: hosted });
        await mutate("meetings.join", users[5], { meetingId: id });
        await mutate("meetings.addComment", users[5], {
          meetingId: id,
          body: "delete with account",
        });
        const pendingOtp = randomUUID();
        await pool.query(
          "INSERT INTO otp_challenges(id,school_id,email,code_hmac,expires_at) SELECT $1,school_id,email,'synthetic',now()+interval '10 minutes' FROM users WHERE id=$2",
          [pendingOtp, users[5].id],
        );
        assert.equal((await mutate("account.delete", users[5])).status, 200);
        assert.equal(
          (
            await pool.query("SELECT 1 FROM otp_challenges WHERE id=$1", [
              pendingOtp,
            ])
          ).rowCount,
          0,
        );
        assert.equal(
          await query("me", undefined, users[5], 401),
          "UNAUTHENTICATED",
        );
        assert.equal(
          (await read("meetings.detail", users[0], { meetingId: hosted }))
            .status,
          404,
        );
        assert.equal(
          (await read("meetings.comments", users[0], { meetingId: id })).body
            .data.length,
          0,
        );
        const expired = await create();
        await pool.query(
          "UPDATE meetings SET expires_at=now()-interval '1 second' WHERE id=$1",
          [expired],
        );
        assert.equal(
          (await read("meetings.detail", users[0], { meetingId: expired }))
            .status,
          404,
        );
        await transaction(cleanup);
        assert.equal(
          (await pool.query("SELECT 1 FROM meetings WHERE id=$1", [expired]))
            .rowCount,
          0,
        );
        assert.equal(
          (
            await pool.query(
              "SELECT 1 FROM deletion_outbox WHERE entity_id=$1",
              [expired],
            )
          ).rowCount,
          1,
        );
        assert.ok(
          (
            await pool.query(
              "SELECT 1 FROM deletion_outbox WHERE entity_id=$1",
              [users[5].id],
            )
          ).rowCount,
        );
      },
    );
    await t.test("차단/탈퇴와 참여 경합은 원자 처리", async () => {
      const id = await create(users[3]);
      const results = await Promise.all([
        mutate("meetings.join", users[4], { meetingId: id }),
        mutate("safety.block", users[3], { userId: users[4].id }),
      ]);
      assert.ok([200, 404].includes(results[0].status));
      assert.equal(results[1].status, 200);
      assert.equal(
        (await read("meetings.detail", users[3], { meetingId: id })).body.data
          .memberCount,
        1,
      );
      assert.equal(
        (await read("meetings.detail", users[4], { meetingId: id })).status,
        404,
      );
      await mutate("safety.unblock", users[3], { userId: users[4].id });
      const hosted = await create(users[6]);
      const race = await Promise.all([
        mutate("meetings.join", users[1], { meetingId: hosted }),
        mutate("account.delete", users[6]),
      ]);
      assert.ok([200, 404].includes(race[0].status));
      assert.equal(race[1].status, 200);
      assert.equal(
        (await read("meetings.detail", users[0], { meetingId: hosted })).status,
        404,
      );
    });
    await t.test(
      "OTP 오입력 5회 폐기·동시 검증 1회·주소 제한·사전 인증 CSRF",
      async () => {
        const csrf = await handle(
          new Request("http://localhost:3000/api/orpc/auth/csrf"),
        );
        const csrfBody = (await csrf.json()).json;
        const cookieHeader = csrf.headers.get("set-cookie");
        assert.ok(cookieHeader);
        const preCookie = cookieHeader.split(";")[0];
        function pre(path: string, body: unknown) {
          return mutate(path, { raw: "" }, body, {
            cookie: preCookie,
            "x-csrf-token": csrfBody.csrfToken,
            "x-real-ip": "test-ip",
          });
        }
        const issued = await pre("auth.issueOtp", {
          email: "fresh@school.example",
        });
        assert.equal(issued.status, 200);
        assert.equal(issued.body.demoCode, undefined);
        const id = issued.body.challengeId,
          mail = JSON.parse(
            await readFile(join(mailDir, `${id}.json`), "utf8"),
          );
        const limited = await pre("auth.issueOtp", {
          email: "fresh@school.example",
        });
        assert.equal(limited.status, 429);
        assert.ok(limited.error.retryAfter > 0);
        assert.equal(
          limited.headers.get("retry-after"),
          String(limited.error.retryAfter),
        );
        const body = {
          challengeId: id,
          code: mail.code,
          privacyVersion: "test-v1",
          privacyAcknowledged: true,
        };
        const attempts = await Promise.all([
          pre("auth.login", body),
          pre("auth.login", body),
        ]);
        assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 401]);
        const success = attempts.find((r) => r.status === 200);
        assert.ok(success);
        assert.equal(success.body.user.role, "student");
        await pool.query(
          "INSERT INTO school_domains(domain,school_id) VALUES('former.example',$1)",
          [school],
        );
        const former = await pre("auth.issueOtp", {
          email: "user@former.example",
        });
        assert.equal(former.status, 200);
        const challengeId = former.body.challengeId;
        const { code } = JSON.parse(
          await readFile(join(mailDir, `${challengeId}.json`), "utf8"),
        );
        await pool.query(
          "DELETE FROM school_domains WHERE domain='former.example'",
        );
        const denied = await pre("auth.login", { ...body, challengeId, code });
        assert.equal(denied.status, 401);
        assert.equal(denied.error.appCode, "OTP_DISCARDED");
        assert.equal(
          (
            await pool.query("SELECT 1 FROM otp_challenges WHERE id=$1", [
              challengeId,
            ])
          ).rowCount,
          0,
        );
        const staffId = randomUUID();
        await pool.query(
          "INSERT INTO users(id,school_id,email,role,privacy_version,privacy_acknowledged_at) VALUES($1,$2,'staff@school.example','institution','test-v1',now())",
          [staffId, school],
        );
        const staffOtp = await pre("auth.issueOtp", {
          email: "staff@school.example",
        });
        assert.equal(staffOtp.status, 200);
        const staffMail = JSON.parse(
          await readFile(
            join(mailDir, `${staffOtp.body.challengeId}.json`),
            "utf8",
          ),
        );
        const staffLogin = await pre("auth.login", {
          challengeId: staffOtp.body.challengeId,
          code: staffMail.code,
          privacyVersion: "test-v1",
          privacyAcknowledged: true,
        });
        assert.equal(staffLogin.status, 200);
        assert.equal(staffLogin.body.user.role, "institution");
        assert.equal(staffLogin.headers.getSetCookie().length, 2);
        const raw = staffLogin.headers
          .getSetCookie()[0]
          .split(";")[0]
          .replace(/^moit_session=/, "");
        assert.equal((await query("me", undefined, { raw })).id, staffId);
        const bad = await pre("auth.issueOtp", {
          email: "wrong@school.example",
        });
        const wrongId = bad.body.challengeId,
          wrongMail = JSON.parse(
            await readFile(join(mailDir, `${wrongId}.json`), "utf8"),
          );
        for (let i = 0; i < 5; i++) {
          const failure = await pre("auth.login", {
            challengeId: wrongId,
            code: wrongMail.code === "000000" ? "000001" : "000000",
            privacyVersion: "test-v1",
            privacyAcknowledged: true,
          });
          assert.equal(failure.status, 401);
          assert.equal(
            failure.error.appCode,
            i === 4 ? "OTP_DISCARDED" : "OTP_INVALID",
          );
        }
        assert.equal(
          (
            await pool.query("SELECT 1 FROM otp_challenges WHERE id=$1", [
              wrongId,
            ])
          ).rowCount,
          0,
        );
      },
    );
    await t.test(
      "삭제 목록 500건 단위 전달·실패 후 미전달 재시도·빈 목록 무전송",
      async () => {
        await pool.query("TRUNCATE deletion_outbox");
        await pool.query(
          "INSERT INTO deletion_outbox(entity_id) SELECT gen_random_uuid() FROM generate_series(1,501)",
        );
        const originalFetch = globalThis.fetch,
          batches: { entityId: string; deletedAt: string }[][] = [];
        let fail = true;
        globalThis.fetch = async (url, options) => {
          assert.equal(url, process.env.DELETION_DELIVERY_URL);
          assert.equal(options?.method, "POST");
          assert.equal(
            new Headers(options?.headers).get("authorization"),
            "Bearer synthetic-test-token",
          );
          const records = JSON.parse(options?.body as string) as {
            entityId: string;
            deletedAt: string;
          }[];
          assert.ok(
            records.every(
              (r) => Object.keys(r).sort().join(",") === "deletedAt,entityId",
            ),
          );
          batches.push(records);
          return new Response(null, {
            status: fail && batches.length === 2 ? 503 : 204,
          });
        };
        try {
          assert.equal(await deliverDeletions(), 500);
          await assert.rejects(deliverDeletions(), /DELETION_DELIVERY_FAILED/);
          assert.deepEqual(
            batches.map((b) => b.length),
            [500, 1],
          );
          assert.equal(
            (
              await pool.query(
                "SELECT count(*)::int AS n FROM deletion_outbox WHERE delivered_at IS NULL",
              )
            ).rows[0].n,
            1,
          );
          fail = false;
          assert.equal(await deliverDeletions(), 1);
          assert.deepEqual(batches[2], batches[1]);
          assert.equal(
            new Set(
              batches
                .slice(0, 2)
                .flat()
                .map((r) => r.entityId),
            ).size,
            501,
          );
          assert.equal(
            (
              await pool.query(
                "SELECT count(*)::int AS n FROM deletion_outbox WHERE delivered_at IS NULL",
              )
            ).rows[0].n,
            0,
          );
          assert.equal(await deliverDeletions(), 0);
          assert.equal(batches.length, 3);
        } finally {
          globalThis.fetch = originalFetch;
        }
      },
    );
    await t.test(
      "일일 삭제 CLI는 실제 HTTP 수신부로 501건을 한 실행에 모두 전달",
      async () => {
        await pool.query("TRUNCATE deletion_outbox");
        await pool.query(
          "INSERT INTO deletion_outbox(entity_id) SELECT gen_random_uuid() FROM generate_series(1,501)",
        );
        const batches: unknown[][] = [];
        const receiver = createServer((req, res) => {
          let body = "";
          req.setEncoding("utf8");
          req.on("data", (chunk) => {
            body += chunk;
          });
          req.on("end", () => {
            batches.push(JSON.parse(body));
            res.writeHead(204).end();
          });
        });
        await new Promise<void>((resolve) =>
          receiver.listen(0, "127.0.0.1", resolve),
        );
        try {
          const address = receiver.address();
          assert.ok(address && typeof address !== "string");
          await promisify(execFile)(
            process.execPath,
            [
              "--conditions=react-server",
              "--import",
              "tsx",
              "backend/scripts/retention.ts",
            ],
            {
              env: {
                ...process.env,
                DELETION_DELIVERY_URL: `http://127.0.0.1:${address.port}/deletions`,
              },
              timeout: 10000,
            },
          );
          assert.deepEqual(
            batches.map((b) => b.length),
            [500, 1],
          );
          assert.equal(
            (
              await pool.query(
                "SELECT count(*)::int AS n FROM deletion_outbox WHERE delivered_at IS NULL",
              )
            ).rows[0].n,
            0,
          );
        } finally {
          await new Promise<void>((resolve, reject) =>
            receiver.close((error) => (error ? reject(error) : resolve())),
          );
        }
      },
    );
    await t.test(
      "복원 CLI는 여러 종류·중복·없는 ID를 일괄 삭제하고 계정 후속 처리와 만료 정리를 유지한다",
      async () => {
        await fixture();
        const staff = users[5];
        await pool.query("UPDATE users SET role='institution' WHERE id=$1", [
          staff.id,
        ]);
        const survivor = await create();
        await mutate("meetings.join", users[1], { meetingId: survivor });
        const detail = await read("meetings.detail", users[0], {
          meetingId: survivor,
        });
        assert.equal(
          (
            await mutate("meetings.confirm", users[0], {
              meetingId: survivor,
              date: today,
              slot,
              expectedVersion: detail.body.etag,
            })
          ).status,
          200,
        );
        const autonomous = await create(users[3]),
          expired = await create(users[4]);
        await pool.query(
          "UPDATE meetings SET expires_at=now()-interval '1 hour' WHERE id=$1",
          [expired],
        );
        const project = await mutate("projects.create", staff, {
          title: "Restore project",
        });
        const students = {
          title: "Restore meeting",
          studentEmails: ["user0@school.example", "user1@school.example"],
        };
        const batch = await mutate("projects.createMeetings", staff, {
          projectId: project.body.id,
          meetings: [students],
        });
        assert.equal(batch.status, 200);
        const projectMeeting = batch.body.meetings[0].id;
        const standalone = await legacyHosted(staff, students);
        const direct = await createHosted(staff, students);
        assert.equal(standalone.status, 200);
        assert.equal(direct.status, 200);
        const membership = (
          await pool.query(
            "SELECT id FROM hosted_members WHERE meeting_id=$1 AND user_id=$2",
            [standalone.body.data.id, users[0].id],
          )
        ).rows[0].id;
        const restoredNotice = (
          await pool.query(
            `INSERT INTO hosted_notices(meeting_id,title,body,document_requirements)
        VALUES($1,'삭제된 공지 복원본','본문','{"activity":true,"expenses":false}') RETURNING id`,
            [standalone.body.data.id],
          )
        ).rows[0].id;
        await pool.query(
          "UPDATE hosted_meetings SET require_activity=true WHERE id=$1",
          [standalone.body.data.id],
        );
        const ids = [
          restoredNotice,
          autonomous,
          project.body.id,
          direct.body.id,
          membership,
          users[1].id,
          users[1].id,
          randomUUID(),
        ];
        const file = join(mailDir, "restore-deletions.json");
        await writeFile(
          file,
          JSON.stringify(ids.map((entityId) => ({ entityId }))),
        );
        await promisify(execFile)(
          process.execPath,
          [
            "--conditions=react-server",
            "--import",
            "tsx",
            "backend/scripts/restore-deletions.ts",
            file,
          ],
          { env: process.env, timeout: 10000 },
        );
        assert.equal(
          (await pool.query("SELECT 1 FROM users WHERE id=$1", [users[1].id]))
            .rowCount,
          0,
        );
        assert.equal(
          (
            await pool.query("SELECT 1 FROM sessions WHERE user_id=$1", [
              users[1].id,
            ])
          ).rowCount,
          0,
        );
        assert.equal(
          (
            await pool.query("SELECT 1 FROM meetings WHERE id=ANY($1)", [
              [autonomous, expired],
            ])
          ).rowCount,
          0,
        );
        assert.equal(
          (
            await pool.query("SELECT 1 FROM hosted_projects WHERE id=$1", [
              project.body.id,
            ])
          ).rowCount,
          0,
        );
        assert.equal(
          (
            await pool.query("SELECT 1 FROM hosted_meetings WHERE id=ANY($1)", [
              [projectMeeting, direct.body.id],
            ])
          ).rowCount,
          0,
        );
        assert.equal(
          (
            await pool.query("SELECT 1 FROM hosted_meetings WHERE id=$1", [
              standalone.body.data.id,
            ])
          ).rowCount,
          1,
        );
        assert.equal(
          (
            await pool.query(
              "SELECT 1 FROM hosted_members WHERE meeting_id=$1",
              [standalone.body.data.id],
            )
          ).rowCount,
          0,
        );
        assert.equal(
          (
            await pool.query("SELECT 1 FROM hosted_notices WHERE id=$1", [
              restoredNotice,
            ])
          ).rowCount,
          0,
        );
        assert.deepEqual(
          (
            await pool.query(
              "SELECT require_activity,require_expenses FROM hosted_meetings WHERE id=$1",
              [standalone.body.data.id],
            )
          ).rows[0],
          { require_activity: false, require_expenses: false },
        );
        const remaining = (
          await read("meetings.detail", users[0], { meetingId: survivor })
        ).body.data;
        assert.equal(remaining.memberCount, 1);
        assert.equal(remaining.state, "undecided");
        assert.equal(remaining.confirmation, null);
        const settings = (
          await pool.query(
            "SELECT registration_open,launch_verified_at FROM app_settings",
          )
        ).rows[0];
        assert.equal(settings.registration_open, false);
        assert.equal(settings.launch_verified_at, null);
      },
    );
  } finally {
    try {
      await pool.end();
    } finally {
      await rm(mailDir, { recursive: true, force: true });
    }
  }
});

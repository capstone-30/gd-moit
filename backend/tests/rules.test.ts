import assert from "node:assert/strict";
import test from "node:test";
import { traverseContractProcedures } from "@orpc/server";
import { rpcQueries } from "../../shared/rpc";
import { appRouter, createHandler } from "../adapters/http/orpc";
import { body } from "../adapters/http/procedure";
import {
  meetingCreateSchema,
  profileUpdateSchema,
  slotsSchema,
  textSchema,
} from "../adapters/http/schemas";
import { csrfFor, hash, preauth, validPreauth } from "../adapters/security";
import { handle } from "../composition";
import { cursor, cursorPage, paginate } from "../kernel/pagination";
import { normalizeEmail } from "../modules/identity/application/auth";
import {
  coordinate,
  intersection,
  nearIntersection,
  shouldReset,
} from "../modules/meetings/application/meetings";
import type { DB } from "../transaction";

process.env.AUTH_SECRET =
  "test-secret-that-is-longer-than-thirty-two-characters";
test("교집합·제안 취소·확정 인원과 시간 변경 재검증", () => {
  assert.deepEqual(
    intersection([
      [101, 102],
      [102, 201],
    ]),
    [102],
  );
  assert.deepEqual(intersection([[101], []]), []);
  assert.equal(nearIntersection([[101], [201]]), null);
  assert.equal(
    nearIntersection([
      [101, 102],
      [102, 201],
      [102, 301],
    ]),
    null,
  );
  assert.deepEqual(
    nearIntersection([
      [101, 101, 201],
      [101, 301],
      [201, 301],
    ]),
    { slots: [101, 201, 301], availableCount: 2, memberCount: 3 },
  );
  assert.deepEqual(
    nearIntersection([[101, 201], [101, 301], [101, 401], [501]]),
    { slots: [101], availableCount: 3, memberCount: 4 },
  );
  assert.equal(nearIntersection([[101], [201], [301]]), null);
  for (const checkTime of [false, true]) {
    assert.equal(shouldReset("confirmed", 1, 101, [], checkTime), true);
    assert.equal(shouldReset("undecided", 1, null, [], checkTime), false);
    assert.equal(shouldReset("proposing", 2, null, [], checkTime), true);
    assert.equal(shouldReset("confirmed", 2, 101, [101], checkTime), false);
    assert.equal(shouldReset("confirmed", 2, 101, [], checkTime), checkTime);
    assert.equal(
      shouldReset("confirmed", 2, null, [101], checkTime),
      checkTime,
    );
  }
});
test("개설자가 대안 시간을 제안하면 제안과 동시에 개설자 수락을 기록한다", async () => {
  const accepted: unknown[][] = [];
  const db = {
    configuration: {
      findRetainedTerm: async () => ({
        rows: [
          {
            id: "term",
            starts_on: "2026-10-01",
            ends_on: "2026-12-31",
            today: "2026-10-19",
          },
        ],
        rowCount: 1,
      }),
      listTermSlots: async () => ({
        rows: [{ slot: 101, startsAt: "09:30:00", endsAt: "10:20:00" }],
        rowCount: 1,
      }),
    },
    meetings: {
      findVisibleMeeting: async () => ({
        rows: [
          {
            id: "m1",
            host_id: "host",
            term_id: "term",
            version: 1,
            state: "undecided",
          },
        ],
        rowCount: 1,
      }),
      listMembers: async () => ({
        rows: [
          { user_id: "host", member_no: 1, slots: [101] },
          { user_id: "member", member_no: 2, slots: [201] },
        ],
        rowCount: 2,
      }),
      createProposal: async () => ({
        rows: [
          {
            id: "p1",
            meeting_id: "m1",
            proposed_date: "2026-10-19",
            proposed_slot: 101,
            status: "pending",
          },
        ],
        rowCount: 1,
      }),
      acceptProposal: async (values: unknown[]) => {
        accepted.push(values);
        return { rows: [], rowCount: 1 };
      },
      beginProposal: async () => ({
        rows: [{ id: "m1", version: 2 }],
        rowCount: 1,
      }),
      listAcceptances: async () => ({
        rows: accepted.map(([, userId]) => ({ user_id: userId, member_no: 1 })),
        rowCount: accepted.length,
      }),
    },
  } as unknown as DB;
  const result = await coordinate(
    db,
    { id: "host", school_id: "school" },
    "m1",
    "2026-10-19",
    101,
    '"meeting-m1-v1"',
    true,
  );
  assert.deepEqual(accepted, [["p1", "host"]]);
  assert.equal("myAccepted" in result.data && result.data.myAccepted, true);
  assert.deepEqual(
    "acceptedMemberNos" in result.data ? result.data.acceptedMemberNos : [],
    [1],
  );
  assert.equal(result.etag, '"meeting-m1-v2"');
});
test("입력·이메일 별칭·CSRF·커서", () => {
  assert.equal(
    normalizeEmail("  A+tag@SCHOOL.EXAMPLE  "),
    "A+tag@school.example",
  );
  assert.throws(() => normalizeEmail("x@y.example,attacker@evil.example"));
  assert.deepEqual(slotsSchema.parse([102, 101, 101]), [101, 102]);
  assert.throws(() => textSchema(100).parse("   "));
  const pre = preauth();
  assert.equal(validPreauth(pre), true);
  assert.equal(validPreauth(`${pre}x`), false);
  assert.notEqual(csrfFor("session1"), csrfFor("session2"));
  const c = cursor(
    new Date().toISOString(),
    "00000000-0000-0000-0000-000000000001",
  );
  assert.ok(cursorPage({ cursor: c }).after);

  const ranked = cursor(
    new Date().toISOString(),
    "00000000-0000-0000-0000-000000000001",
    1,
  );
  assert.equal(cursorPage({ cursor: ranked }).after?.rank, 1);
  assert.throws(() =>
    cursorPage({
      cursor: cursor(
        new Date().toISOString(),
        "00000000-0000-0000-0000-000000000001",
        2,
      ),
    }),
  );
});
test("DB가 읽을 수 없는 커서 시각과 ID는 DB 조회 전에 거절한다", () => {
  const at = "2026-10-03T00:00:00.123456Z",
    id = "00000000-0000-0000-0000-000000000001";
  assert.deepEqual(cursorPage({ cursor: cursor(at, id) }).after, { at, id });
  for (const [badAt, badId] of [
    [at, "-".repeat(36)],
    [at, "a".repeat(36)],
    ["2026-02-31T00:00:00.000000Z", id],
    ["2026-01-01T24:00:00.000000Z", id],
    ["0000-01-01T00:00:00.000000Z", id],
    ["2026-01-01T00:00", id],
  ])
    assert.throws(() => cursorPage({ cursor: cursor(badAt, badId) }), {
      status: 400,
      code: "INVALID_INPUT",
    });
});
test("HTTP 오류·본문 크기 제한은 DB 전에 검사", async () => {
  const r = await handle(
    new Request("http://localhost/api/orpc/safety/report", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ reason: "x".repeat(17000) }),
    }),
  );
  assert.equal(r.status, 413);
  for (const path of [
    "hostedMeetings.publish",
    "hostedMeetings.submit",
    "projects.createMeetings",
  ]) {
    const response = await handle(
      new Request(`http://localhost/api/orpc/${path.replaceAll(".", "/")}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "x".repeat(32769),
      }),
    );
    assert.equal(response.status, 413);
  }
  const bad = await handle(
    new Request("http://localhost/api/orpc/auth/csrf", {
      method: "POST",
      headers: { "content-type": "application/json" },
    }),
  );
  assert.equal(bad.status, 405);
  assert.equal(
    (await handle(new Request("http://localhost/api/orpc/unknown"))).status,
    404,
  );
});

test("프로필 입력은 생략·삭제 값을 보존하고 문자열·관심 주제를 정규화한다", () => {
  assert.deepEqual(profileUpdateSchema.parse({}), {});
  const cleared = {
    displayName: null,
    department: null,
    entryYear: null,
    interests: null,
    optionalProfileConsent: false,
  };
  assert.deepEqual(profileUpdateSchema.parse(cleared), cleared);
  assert.deepEqual(
    profileUpdateSchema.parse({
      displayName: "  이름  ",
      department: "  ",
      entryYear: 2026,
      interests: [" SQL ", "SQL", "Web"],
      optionalProfileConsent: true,
    }),
    {
      displayName: "이름",
      department: "",
      entryYear: 2026,
      interests: ["SQL", "Web"],
      optionalProfileConsent: true,
    },
  );
  for (const value of [
    { email: "private@example.com" },
    { displayName: 1 },
    { entryYear: "2026" },
    { interests: "SQL" },
    { interests: [" "] },
    { interests: Array(11).fill("SQL") },
    { optionalProfileConsent: null },
  ]) {
    assert.throws(() => profileUpdateSchema.parse(value));
  }
});

test("모임 개설 입력은 기본 정원과 명시적 2인 동의를 유지한다", () => {
  const value = {
    termId: "00000000-0000-0000-0000-000000000001",
    placeId: "00000000-0000-0000-0000-000000000002",
    topic: " SQL ",
    type: "study",
  };
  assert.deepEqual(meetingCreateSchema.parse(value), {
    ...value,
    topic: "SQL",
    capacity: 3,
    twoPersonAcknowledged: undefined,
  });
  assert.equal(
    meetingCreateSchema.parse({
      ...value,
      capacity: 2,
      twoPersonAcknowledged: true,
    }).twoPersonAcknowledged,
    true,
  );
  // Consent is enforced by the model; the input parser only validates its type.
  assert.equal(
    meetingCreateSchema.parse({
      ...value,
      capacity: 2,
      twoPersonAcknowledged: false,
    }).twoPersonAcknowledged,
    false,
  );
  for (const change of [
    { termId: "invalid" },
    { placeId: "invalid" },
    { topic: " " },
    { type: "other" },
    { capacity: 1 },
    { capacity: 5 },
    { capacity: null },
    { twoPersonAcknowledged: "true" },
    { hostId: "fake" },
  ]) {
    assert.throws(() => meetingCreateSchema.parse({ ...value, ...change }));
  }
});

test("클라이언트의 GET 목록은 서버의 조회 절차와 일치한다", () => {
  const queries = new Set<string>();
  traverseContractProcedures(
    { router: appRouter, path: [] },
    ({ path, contract }) => {
      if (contract["~orpc"].route.method === "GET") queries.add(path.join("."));
    },
  );
  assert.deepEqual(rpcQueries, queries);
});

test("oRPC는 변경 절차의 GET과 일괄 호출을 차단한다", async () => {
  const url = "http://localhost/api/orpc/";
  assert.equal((await handle(new Request(`${url}auth/logout`))).status, 405);
  assert.equal(
    (await handle(new Request(`${url}me,configuration?batch=1`))).status,
    400,
  );
});
test("본문 파서는 빈 입력·JSON·16KiB 경계와 스트림 초과를 구분", async () => {
  const request = (body?: string, contentType = "application/json") =>
    new Request("http://localhost/api/orpc/safety/report", {
      method: "POST",
      headers: { "content-type": contentType },
      ...(body === undefined ? {} : { body }),
    });
  assert.deepEqual(await body(request()), undefined);
  assert.deepEqual(await body(request("")), undefined);
  assert.deepEqual(
    await body(request('{"slots":[101]}', "application/json; charset=utf-8")),
    { slots: [101] },
  );
  const maxBody = JSON.stringify({ body: "x".repeat(16373) });
  assert.equal(Buffer.byteLength(maxBody), 16384);
  assert.equal((await body(request(maxBody))).body.length, 16373);
  await assert.rejects(body(request(`${maxBody} `)), {
    status: 413,
    code: "PAYLOAD_TOO_LARGE",
  });
  await assert.rejects(body(request("{")), {
    status: 400,
    code: "INVALID_INPUT",
  });
  await assert.rejects(body(request("{}", "text/plain")), {
    status: 415,
    code: "UNSUPPORTED_MEDIA_TYPE",
  });
  assert.deepEqual(
    await body(request("{}", "Application/JSON; charset=utf-8")),
    {},
  );
  await assert.rejects(
    body(request(JSON.stringify({ body: "가".repeat(6000) }))),
    { status: 413, code: "PAYLOAD_TOO_LARGE" },
  );
});

test("페이지 변환 후에도 원본 행의 커서 정밀도를 유지하고 초과 행은 변환하지 않는다", () => {
  const p = cursorPage({ limit: 1 });
  const rows = [1, 2].map((n) => ({
    id: `00000000-0000-0000-0000-00000000000${n}`,
    cursor_at: `2026-10-03T00:00:00.00000${n}Z`,
    title: `모임 ${n}`,
  }));
  const mapped: string[] = [];
  const result = paginate(rows, p, (row) => {
    mapped.push(row.id);
    return { title: row.title };
  });
  assert.deepEqual(result.data, [{ title: "모임 1" }]);
  assert.deepEqual(mapped, [rows[0].id]);
  assert.ok(result.nextCursor);
  assert.deepEqual(cursorPage({ cursor: result.nextCursor }).after, {
    at: rows[0].cursor_at,
    id: rows[0].id,
  });
  assert.deepEqual(
    paginate(rows.slice(0, 0), p, (row) => row.id),
    { data: [], nextCursor: null },
  );
  assert.equal(
    paginate(rows.slice(0, 1), p, (row) => row.title).nextCursor,
    null,
  );
});

test("세션이 끝난 쿠키로도 화면과 같은 흐름(CSRF 발급 → 로그아웃)으로 로그아웃하고 쿠키를 지운다", async () => {
  const previousOrigin = process.env.APP_ORIGIN,
    origin = "http://localhost:3000";
  process.env.APP_ORIGIN = origin;
  try {
    const removed: unknown[] = [];
    for (const [raw, session] of [
      ["valid-session", { id: "user", role: "student" }],
      ["ended-session", undefined],
    ] as const) {
      const db = {
        runtime: { demoEnabled: false, security: { hash } },
        auth: {
          findSession: async (values: unknown[]) => ({
            rows: session && values[0] === hash(raw) ? [session] : [],
            rowCount: session ? 1 : 0,
          }),
          removeSession: async (values: unknown[]) => {
            removed.push(values[0]);
            return { rows: [], rowCount: 0 };
          },
        },
      } as unknown as DB;
      const handler = createHandler({
        transaction: async (run) => run(db),
        sendOtp: async () => {},
        deliverDeletions: async () => 0,
      });
      const issued = await handler(
        new Request(`${origin}/api/orpc/auth/csrf`, {
          headers: { cookie: `moit_session=${raw}` },
        }),
      );
      const { csrfToken } = (await issued.json()).json,
        preauthCookie = issued.headers
          .get("set-cookie")
          ?.match(/moit_preauth=[^;]+/)?.[0];
      assert.equal(Boolean(preauthCookie), !session);
      const response = await handler(
        new Request(`${origin}/api/orpc/auth/logout`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            cookie: [`moit_session=${raw}`, preauthCookie]
              .filter(Boolean)
              .join("; "),
            origin,
            "x-csrf-token": csrfToken,
          },
        }),
      );
      assert.equal(response.status, 200, raw);
      assert.match(
        response.headers.get("set-cookie") ?? "",
        /moit_session=; .*Max-Age=0/,
      );
    }
    assert.deepEqual(removed, [hash("valid-session"), hash("ended-session")]);
  } finally {
    if (previousOrigin === undefined) delete process.env.APP_ORIGIN;
    else process.env.APP_ORIGIN = previousOrigin;
  }
});

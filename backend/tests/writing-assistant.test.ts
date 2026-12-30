import assert from "node:assert/strict";
import test from "node:test";
import { createHandler } from "../adapters/http/orpc";
import { createRunyourWriter } from "../adapters/runyour";
import { csrfFor, hash } from "../adapters/security";
import {
  demoAccounts,
  demoPrivacyVersion,
} from "../modules/campus/domain/demo-accounts";
import type { WritingPrompt } from "../modules/meetings/application/writing-assistant";
import type { DB } from "../transaction";

test("합성 참여자만 동의 후 작성 지원을 호출하고 외부로 보낼 필드를 제한한다", async () => {
  const origin = "http://localhost:3000",
    raw = "synthetic-session";
  process.env.APP_ORIGIN = origin;
  process.env.AUTH_SECRET = "synthetic-secret-for-writing-assistant-test";
  const demoStudent = demoAccounts.find(
    (account) => account.role === "student",
  );
  assert.ok(demoStudent);
  const demoEmail: string = demoStudent.email;
  const actor = {
    id: "student",
    school_id: "school",
    role: "student",
    email: demoEmail,
    privacy_version: demoPrivacyVersion,
  };
  const meeting = {
    topic: "종이 다리 만들기",
    type: "reflection",
    place_name: "외부 전송 제외 장소",
  };
  const runtime = { demoEnabled: true, security: { hash } };
  let member = true,
    ready = true,
    inTransaction = false;
  const db = {
    runtime,
    auth: { findSession: async () => ({ rows: [actor] }) },
    meetings: {
      findVisibleMeeting: async () => ({ rows: [meeting] }),
      listMembers: async () => ({
        rows: member ? [{ user_id: actor.id, slots: [101] }] : [],
      }),
    },
  } as unknown as DB;
  const prompts: WritingPrompt[] = [];
  const handler = createHandler({
    transaction: async (run, write) => {
      assert.equal(write, false);
      inTransaction = true;
      try {
        return await run(db);
      } finally {
        inTransaction = false;
      }
    },
    sendOtp: async () => {},
    deliverDeletions: async () => 0,
    writingProvider: {
      ready: () => ready,
      generate: async (prompt) => {
        assert.equal(inTransaction, false);
        prompts.push(prompt);
        return "합성 결과";
      },
    },
  });
  const call = (body: unknown, headers: Record<string, string> = {}) =>
    handler(
      new Request(`${origin}/api/orpc/meetings/writeDraft`, {
        method: "POST",
        headers: {
          cookie: `moit_session=${raw}`,
          origin,
          "x-csrf-token": csrfFor(raw),
          "content-type": "application/json",
          ...headers,
        },
        body: JSON.stringify({
          json: {
            meetingId: "11111111-1111-4111-8111-111111111111",
            request: body,
          },
        }),
      }),
    );
  const questions = { kind: "questions", acknowledged: true };
  const notes = {
    experience: "종이 다리를 만들었다.",
    learning: "접는 방향이 중요했다.",
    nextStep: "접는 횟수를 바꿔 본다.",
  };
  const reflection = { kind: "reflection", acknowledged: true, notes };

  assert.equal((await call(questions, { cookie: "" })).status, 401);
  assert.equal(
    (await call(questions, { "x-csrf-token": "invalid" })).status,
    403,
  );
  assert.equal((await call({ ...questions, acknowledged: false })).status, 400);
  assert.equal(
    (await call({ ...reflection, notes: { ...notes, slots: [101] } })).status,
    400,
  );
  const emailRejected = await call({
    ...reflection,
    notes: { ...notes, experience: "demo@example.test" },
  });
  assert.equal((await emailRejected.json()).json.data.appCode, "WRITING_EMAIL");
  member = false;
  assert.equal((await call(questions)).status, 403);
  member = true;
  runtime.demoEnabled = false;
  assert.equal((await call(questions)).status, 401);
  runtime.demoEnabled = true;
  ready = false;
  assert.equal((await call(questions)).status, 404);
  ready = true;
  actor.email = "student@example.test";
  assert.equal((await call(questions)).status, 404);
  actor.email = demoEmail;
  meeting.type = "study";
  assert.equal((await call(reflection)).status, 422);
  meeting.type = "reflection";
  assert.deepEqual(prompts, []);

  for (const body of [questions, reflection]) {
    const response = await call(body);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual((await response.json()).json, {
      text: "합성 결과",
    });
  }
  assert.deepEqual(prompts, [
    { kind: "questions", topic: meeting.topic, type: "회고" },
    { kind: "reflection", notes },
  ]);
});

test("Runyour 호출은 합성 결과를 읽고 응답 오류와 호출 한도를 안내한다", async () => {
  const prompt = {
    kind: "questions",
    topic: "종이 다리 만들기",
    type: "모각공",
  } as const;
  let time = 0,
    status = 200,
    calls = 0,
    content: unknown = " 어떤 재료를 선택했나요? ";
  const writer = createRunyourWriter(
    () => "synthetic-key",
    async (url, options) => {
      calls++;
      assert.equal(url, "https://api.runyour.ai/v1/chat/completions");
      assert.equal(
        new Headers(options?.headers).get("authorization"),
        "Bearer synthetic-key",
      );
      const body = JSON.parse(String(options?.body));
      assert.equal(body.model, "anthropic/claude-haiku-5-5");
      assert.deepEqual(JSON.parse(body.messages[1].content), {
        topic: prompt.topic,
        type: prompt.type,
      });
      return Response.json({ choices: [{ message: { content } }] }, { status });
    },
    () => time,
  );
  assert.equal(await writer.generate(prompt), "어떤 재료를 선택했나요?");
  status = 429;
  await assert.rejects(writer.generate(prompt), {
    status: 429,
    code: "RATE_LIMITED",
  });
  status = 500;
  await assert.rejects(writer.generate(prompt), {
    status: 503,
    code: "WRITING_UNAVAILABLE",
  });
  status = 200;
  content = null;
  await assert.rejects(writer.generate(prompt), {
    status: 503,
    code: "WRITING_UNAVAILABLE",
  });
  content = "합성 결과";
  for (let i = 0; i < 6; i++) await writer.generate(prompt);
  await assert.rejects(writer.generate(prompt), {
    status: 429,
    code: "RATE_LIMITED",
    retryAfter: 60,
  });
  assert.equal(calls, 10);
  time += 60_000;
  assert.equal(await writer.generate(prompt), "합성 결과");
});

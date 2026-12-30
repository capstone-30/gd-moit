import assert from "node:assert/strict";
import test from "node:test";
import { traverseContractProcedures } from "@orpc/server";
import { appRouter, createHandler } from "../adapters/http/orpc";
import type { DB } from "../transaction";

const origin = "http://localhost:3000";
const reference = (path = "", init?: RequestInit) =>
  new Request(`${origin}/api/reference${path}`, init);

test("Scalar 문서와 OpenAPI 명세는 개발 모드에서 라우터의 절차를 제공한다", async () => {
  Object.assign(process.env, { NODE_ENV: "production" });
  const handle = createHandler({
    transaction: async () => assert.fail("문서 요청은 DB를 사용하지 않는다"),
    sendOtp: async () => assert.fail(),
    deliverDeletions: async () => 0,
  });
  for (const path of ["", "/openapi.json", "/configuration"])
    assert.equal((await handle(reference(path))).status, 404);

  Object.assign(process.env, { NODE_ENV: "development" });
  const docs = await handle(reference());
  assert.equal(docs.status, 200);
  assert.match(docs.headers.get("content-type") ?? "", /^text\/html/);
  assert.match(await docs.text(), /Scalar\.createApiReference/);

  const response = await handle(reference("/openapi.json"));
  assert.equal(response.status, 200);
  const spec = await response.json();
  assert.match(spec.openapi, /^3\.1\./);
  assert.deepEqual(spec.servers, [{ url: "/api/reference" }]);
  traverseContractProcedures(
    { router: appRouter, path: [] },
    ({ path, contract }) => {
      const method = contract["~orpc"].route.method ?? "POST";
      const operation =
        spec.paths[`/${path.join("/")}`]?.[method.toLowerCase()];
      assert.equal(operation?.operationId, path.join("."));
      if (method === "POST")
        assert.ok(
          operation.parameters.some(
            ({ name }: { name: string }) => name === "X-CSRF-Token",
          ),
        );
    },
  );
  assert.equal(
    spec.paths["/auth/issueOtp"].post.requestBody.content["application/json"]
      .schema.properties.email.type,
    "string",
  );
});

test("OpenAPI 호출에 oRPC 인증, CSRF, 입력 검증과 본문 제한을 적용한다", async () => {
  Object.assign(process.env, {
    NODE_ENV: "development",
    AUTH_SECRET: "synthetic-openapi-test-secret-longer-than-32-bytes",
    APP_ORIGIN: origin,
  });
  const db = {
    auth: {
      findSession: async () => ({ rows: [{ role: "student" }] }),
      removeSession: async () => undefined,
    },
    lists: {
      listVisibleMeetings: async (parameters: unknown[]) => {
        assert.equal(parameters.at(-1), 3);
        return { rows: [] };
      },
    },
    runtime: {
      demoEnabled: false,
      security: { hash: (value: string) => value },
    },
  } as unknown as DB;
  const handle = createHandler({
    transaction: (work) => work(db),
    sendOtp: async () => assert.fail(),
    deliverDeletions: async () => 0,
  });
  assert.equal((await handle(reference("/meetings/list?limit=2"))).status, 401);
  const student = { headers: { cookie: "moit_session=test-session" } };
  const meetings = await handle(reference("/meetings/list?limit=2", student));
  assert.equal(meetings.status, 200);
  assert.deepEqual(await meetings.json(), { data: [], nextCursor: null });
  assert.equal(
    (await handle(reference("/meetings/list?limit=51", student))).status,
    400,
  );
  const oversized = await handle(
    reference("/meetings/writeDraft", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "x".repeat(4096) }),
    }),
  );
  assert.equal(oversized.status, 413);

  const csrf = await handle(reference("/auth/csrf"));
  assert.equal(csrf.status, 200);
  const { csrfToken } = await csrf.json();
  const cookie = csrf.headers.get("set-cookie")?.split(";")[0] ?? "";
  assert.equal(
    (
      await handle(
        reference("/auth/logout", {
          method: "POST",
          headers: { origin, cookie },
        }),
      )
    ).status,
    403,
  );
  const logout = await handle(
    reference("/auth/logout", {
      method: "POST",
      headers: { origin, cookie, "X-CSRF-Token": csrfToken },
    }),
  );
  assert.equal(logout.status, 200);
  assert.match(logout.headers.get("set-cookie") ?? "", /^moit_session=;/);
});

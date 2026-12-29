import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { dirname, relative, resolve, sep } from "node:path";
import test from "node:test";
import { parseSync } from "oxc-parser";
import { auditOperator } from "../adapters/audit";
import { sendOtp as sendMail } from "../adapters/mail";
import { sendOtp } from "../modules/identity/api";
import { deliverDeletions } from "../modules/operations/application/delivery";
import { changeAccountRole } from "../modules/operations/application/operations";
import type { DB, Transaction } from "../transaction";

const root = resolve(import.meta.dirname, "../..");

test("운영자 감사 포트는 설정을 검증하고 인증·기록·전달 실패를 보존한다", async () => {
  const keys = [
    "OPERATOR_ID",
    "AUDIT_DELIVERY_URL",
    "AUDIT_DELIVERY_TOKEN",
  ] as const;
  const previous = keys.map((key) => process.env[key]),
    fetch = globalThis.fetch;
  try {
    for (const key of keys) delete process.env[key];
    assert.throws(auditOperator, { code: "AUDIT_UNAVAILABLE" });
    [
      process.env.OPERATOR_ID,
      process.env.AUDIT_DELIVERY_URL,
      process.env.AUDIT_DELIVERY_TOKEN,
    ] = ["operator", "https://audit.example.test/events", "synthetic-token"];
    const audit = auditOperator();
    assert.equal(audit.operatorId, "operator");
    globalThis.fetch = async (url, options) => {
      assert.equal(url, "https://audit.example.test/events");
      assert.deepEqual(options?.headers, {
        "content-type": "application/json",
        authorization: "Bearer synthetic-token",
      });
      assert.ok(options?.signal instanceof AbortSignal);
      const { id, at, ...event } = JSON.parse(String(options?.body));
      assert.match(id, /^[0-9a-f-]{36}$/);
      assert.ok(Number.isFinite(Date.parse(at)));
      assert.deepEqual(event, {
        operatorId: "operator",
        targetId: "user",
        action: "account.role.institution",
        reason: "reason",
      });
      return new Response(null, { status: 204 });
    };
    await audit.record("user", "account.role.institution", "reason");
    globalThis.fetch = async () => new Response(null, { status: 503 });
    await assert.rejects(audit.record("user", "action", "reason"), {
      code: "AUDIT_UNAVAILABLE",
    });
    globalThis.fetch = async () => {
      throw new Error("offline");
    };
    await assert.rejects(audit.record("user", "action", "reason"), /offline/);
  } finally {
    globalThis.fetch = fetch;
    keys.forEach((key, index) => {
      if (previous[index] === undefined) delete process.env[key];
      else process.env[key] = previous[index];
    });
  }
});

async function files(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  return (
    await Promise.all(
      entries.map((entry) =>
        entry.isDirectory()
          ? files(resolve(directory, entry.name))
          : entry.name.endsWith(".ts")
            ? [resolve(directory, entry.name)]
            : [],
      ),
    )
  ).flat();
}

// A dependency must point to an earlier module and use its public API.
const modules: Record<string, { uses: string[]; stores: string[] }> = {
  campus: { uses: [], stores: ["configuration"] },
  identity: { uses: ["campus"], stores: ["auth"] },
  meetings: { uses: ["campus"], stores: ["meetings", "lists", "safety"] },
  hosted: { uses: ["campus"], stores: ["hostedMeetings"] },
  profile: { uses: ["campus", "identity", "meetings"], stores: ["profile"] },
  operations: {
    uses: ["meetings", "profile", "hosted"],
    stores: ["operations", "retention"],
  },
  demo: {
    uses: ["campus", "identity", "meetings", "profile", "hosted"],
    stores: ["demo"],
  },
};

test("모듈은 공개 API와 자신의 저장소만 사용하고 내부 계층에 I/O를 두지 않는다", async () => {
  const order = Object.keys(modules);
  for (const [index, name] of order.entries()) {
    for (const dep of modules[name].uses)
      assert.ok(order.slice(0, index).includes(dep), `${name} -> ${dep}`);
  }
  for (const file of await files(resolve(root, "backend"))) {
    const path = relative(root, file).split(sep).join("/");
    if (path.startsWith("backend/tests/")) continue;
    const [, area, owner, layer] = path.split("/");
    const feature = area === "modules";
    if (feature) assert.ok(Object.hasOwn(modules, owner), path);
    const inner = area === "kernel" || (feature && layer !== "adapters");
    const source = await readFile(file, "utf8");
    const parsed = parseSync(file, source);
    assert.equal(parsed.errors.length, 0, path);
    function allowed(target: string, typeOnly = false) {
      if (target.startsWith("backend/modules/")) {
        const [, , other, ...parts] = target.split("/");
        if (!feature)
          return (
            area !== "kernel" &&
            (parts.join("/") === "api" ||
              (path === "backend/adapters/repositories.ts" &&
                parts.join("/") === "adapters/postgres"))
          );
        if (other !== owner)
          return (
            layer !== "domain" &&
            modules[owner].uses.includes(other) &&
            parts.join("/") === "api"
          );
        if (layer === "domain") return parts[0] === "domain";
        return !inner || parts[0] !== "adapters";
      }
      return (
        (!inner && !feature) ||
        target.startsWith("backend/kernel/") ||
        target.startsWith("shared/") ||
        (typeOnly && target === "backend/transaction")
      );
    }
    function inspect(node: unknown) {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) {
        for (const child of node) inspect(child);
        return;
      }
      const record = node as Record<string, unknown>;
      const type = record.type;
      if (
        type === "ImportDeclaration" ||
        type === "ExportNamedDeclaration" ||
        type === "ExportAllDeclaration"
      ) {
        const mod = record.source as
          | { type?: string; value?: unknown }
          | null
          | undefined;
        if (mod) {
          assert.equal(typeof mod.value, "string");
          const specifier = mod.value as string;
          if (!specifier.startsWith(".")) {
            assert.ok(
              !inner && !specifier.startsWith("@/"),
              `${path}: external dependency ${specifier}`,
            );
            return;
          }
          // 허용 접두어는 '/' 기준이므로 Windows 경로 구분자도 '/'로 맞춘다(macOS·Linux에서는 변화 없음).
          const target = relative(root, resolve(dirname(file), specifier))
            .split(sep)
            .join("/");
          assert.ok(
            allowed(target, record.importKind === "type"),
            `${file}: forbidden dependency ${target}`,
          );
        }
      }
      if (type === "ImportExpression" && (feature || inner)) {
        assert.fail(`${file}: dynamic dependency`);
      }
      if (inner && type === "CallExpression") {
        const callee = record.callee as { start: number; end: number };
        const calleeText = source.slice(callee.start, callee.end);
        assert.ok(
          !/^(fetch|require)$|\.query$/.test(calleeText),
          `${file}: direct I/O`,
        );
      }
      if (
        type === "MemberExpression" &&
        (inner || path.startsWith("backend/adapters/http/"))
      ) {
        const object = record.object as { start: number; end: number };
        const receiver = source.slice(object.start, object.end);
        if (receiver === "db" || receiver === "ctx.db") {
          const prop = record.property as { name?: string };
          assert.ok(
            !record.computed &&
              prop.name &&
              (prop.name === "runtime" ||
                (feature && modules[owner].stores.includes(prop.name))),
            `${path} -> ${source.slice(record.start as number, record.end as number)}`,
          );
        }
        if (inner)
          assert.notEqual(receiver, "process", `${file}: process dependency`);
      }
      if (inner && type === "Literal" && typeof record.value === "string") {
        assert.ok(
          !/\b(SELECT\s+.+\s+FROM|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM)\b/is.test(
            record.value,
          ),
          `${file}: SQL belongs in an adapter`,
        );
      }
      if (inner && type === "TemplateElement") {
        const raw = (record.value as { raw?: string } | undefined)?.raw ?? "";
        assert.ok(
          !/\b(SELECT\s+.+\s+FROM|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM)\b/is.test(
            raw,
          ),
          `${file}: SQL belongs in an adapter`,
        );
      }
      for (const value of Object.values(record)) inspect(value);
    }
    inspect(parsed.program);
  }
});

test("메일 실패는 포트로 전달되며 OTP 폐기 트랜잭션 완료 뒤 오류를 반환한다", async () => {
  const events: string[] = [],
    failure = new Error("mail unavailable");
  const db = {
    auth: {
      removeChallenge: async (values: unknown[]) => {
        assert.deepEqual(values, ["challenge"]);
        events.push("revoke");
        return { rows: [], rowCount: 1 };
      },
    },
  } as unknown as DB;
  const transaction: Transaction = async (work) => {
    events.push("begin");
    const result = await work(db);
    events.push("commit");
    return result;
  };
  await assert.rejects(
    sendOtp(
      transaction,
      async () => {
        events.push("send");
        throw failure;
      },
      { id: "challenge", email: "synthetic@example.org", code: "123456" },
    ),
    (error) => error === failure,
  );
  assert.deepEqual(events, ["send", "begin", "revoke", "commit"]);
  events.length = 0;
  await sendOtp(
    transaction,
    async () => {
      events.push("send");
    },
    { id: "challenge", email: "synthetic@example.org", code: "123456" },
  );
  assert.deepEqual(events, ["send"]);
});

test("메일 서버 오류는 수신 주소 없이 분류 코드만 기록한다", async (t) => {
  const settings = {
    DEMO_LOGIN: undefined,
    TEST_MAIL_DIR: undefined,
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: "1",
    SMTP_FROM: "sender@example.test",
  };
  const previous = Object.keys(settings).map(
    (key) => [key, process.env[key]] as const,
  );
  const apply = (entries: (readonly [string, string | undefined])[]) => {
    for (const [key, value] of entries)
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
  };
  const log = t.mock.method(console, "error", () => {});
  try {
    apply(Object.entries(settings));
    await assert.rejects(
      sendMail({
        id: "challenge",
        code: "123456",
        email: "student@example.test",
      }),
      { status: 503, code: "MAIL_UNAVAILABLE" },
    );
  } finally {
    apply(previous);
  }
  assert.equal(log.mock.callCount(), 1);
  const line = String(log.mock.calls[0].arguments[0]);
  assert.deepEqual(Object.keys(JSON.parse(line)), ["code", "at"]);
  assert.match(JSON.parse(line).code, /^MAIL_UNAVAILABLE_E[A-Z]+$/);
  assert.doesNotMatch(line, /student|123456/);
});

test("삭제 전달 실패는 완료 기록을 남기지 않고 재시도 성공 뒤에만 기록한다", async () => {
  const events: string[] = [];
  let pending = true;
  const db = {
    operations: {
      pendingDeletions: async () => ({
        rows: pending
          ? [
              {
                id: "outbox",
                entity_id: "deleted",
                deleted_at: new Date("2026-01-01Z"),
              },
            ]
          : [],
        rowCount: pending ? 1 : 0,
      }),
      markDelivered: async (values: unknown[]) => {
        assert.deepEqual(values, [["outbox"]]);
        events.push("marked");
        pending = false;
        return { rows: [], rowCount: 1 };
      },
    },
  } as unknown as DB;
  const transaction: Transaction = async (work, write = true) => {
    events.push(write ? "write" : "read");
    return work(db);
  };
  await assert.rejects(
    deliverDeletions(transaction, async () => {
      throw new Error("offline");
    }),
    /offline/,
  );
  assert.deepEqual(events, ["read"]);
  events.length = 0;
  assert.equal(
    await deliverDeletions(transaction, async (records) => {
      assert.deepEqual(records, [
        { entityId: "deleted", deletedAt: "2026-01-01T00:00:00.000Z" },
      ]);
      events.push("delivered");
    }),
    1,
  );
  assert.deepEqual(events, ["read", "delivered", "write", "marked"]);
  assert.equal(
    await deliverDeletions(transaction, async () => {
      assert.fail("empty outbox must not be sent");
    }),
    0,
  );
});

test("역할 변경은 감사 실패 시 계정·세션을 변경하지 않는다", async () => {
  const db = {
    operations: {
      findUser: async () => ({ rows: [{ id: "user" }], rowCount: 1 }),
      changeRole: async () => assert.fail("role changed before audit"),
      revokeSessions: async () => assert.fail("sessions revoked before audit"),
    },
  } as unknown as DB;
  await assert.rejects(
    changeAccountRole(
      db,
      {
        operatorId: "operator",
        record: async () => {
          throw new Error("audit offline");
        },
      },
      "user",
      "institution",
      "reason",
    ),
    /audit offline/,
  );
});

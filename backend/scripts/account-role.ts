import { z } from "zod";
import { auditOperator } from "../adapters/audit";
import { transaction } from "../composition";
import { changeAccountRole } from "../modules/operations/api";
import { run } from "./run";

// 웹 요청에서 계정 유형을 변경하지 않고 지정 운영자·감사 환경만 사용한다.
const [rawUserId, rawRole, rawReason] = process.argv.slice(2);
await run("ACCOUNT_ROLE_FAILED", async () => {
  const userId = z.guid().parse(rawUserId);
  const role = z.enum(["student", "institution"]).parse(rawRole);
  const reason = z.string().max(1000).trim().min(1).parse(rawReason);
  const operator = auditOperator();
  await transaction((db) =>
    changeAccountRole(db, operator, userId, role, reason),
  );
});

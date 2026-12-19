import type { AccountRole } from "../../shared/account";
import { auditOperator } from "../adapters/audit";
import { choice, text, uuid } from "../adapters/http/input";
import { changeAccountRole } from "../application/operations";
import { transaction } from "../composition";
import { run } from "./run";

// 웹 요청에서 계정 유형을 변경하지 않고 지정 운영자·감사 환경만 사용한다.
const [userId, role, reason] = process.argv.slice(2);
await run("ACCOUNT_ROLE_FAILED", async () => {
  uuid(userId);
  choice(role, ["student", "institution"]);
  text(reason, 1000);
  const operator = auditOperator();
  await transaction((db) =>
    changeAccountRole(db, operator, userId, role as AccountRole, reason),
  );
});

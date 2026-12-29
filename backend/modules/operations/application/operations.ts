import type { AccountRole } from "../../../../shared/account";
import { requireThat } from "../../../kernel/errors";
import { refreshDocumentRequirements } from "../../hosted/api";
import { deleteAccount, revokePendingOtp } from "../../profile/api";
import type { DB } from "../../../transaction";
import { cleanup } from "./retention";

export type AccessAudit = {
  operatorId: string;
  record(targetId: string, action: string, reason: string): Promise<void>;
};

export async function changeAccountRole(
  db: DB,
  audit: AccessAudit,
  userId: string,
  role: AccountRole,
  reason: string,
) {
  const user = (await db.operations.findUser([userId])).rows[0];
  requireThat(user, 404, "NOT_FOUND");
  await audit.record(user.id, `account.role.${role}`, reason);
  await db.operations.changeRole([userId, role]);
  await db.operations.revokeSessions([userId]);
  await revokePendingOtp(db, userId);
}
export async function reviewReport(
  db: DB,
  audit: AccessAudit,
  reportId: string,
  status: string,
  reason: string,
) {
  const report = (await db.operations.findReport([reportId])).rows[0];
  requireThat(report, 404, "NOT_FOUND");
  await audit.record(report.id, `report.${status}`, reason);
  await db.operations.reviewReport([
    reportId,
    status,
    audit.operatorId,
    reason,
  ]);
}
export async function restoreDeletions(db: DB, ids: string[]) {
  await db.operations.closeRegistration();
  for (const user of (await db.operations.deletedUsers([ids])).rows)
    await deleteAccount(db, user);
  for (const entity of [
    "meetings",
    "hosted_meetings",
    "hosted_projects",
    "hosted_members",
  ])
    await db.operations.eraseEntities([ids], entity);
  const notices = await db.operations.eraseEntities([ids], "hosted_notices");
  if (notices.rows.length)
    await refreshDocumentRequirements(db, [
      ...new Set(notices.rows.map((n) => n.meeting_id)),
    ]);
  await cleanup(db);
}

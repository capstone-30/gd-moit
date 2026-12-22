import type { Transaction } from "../../../kernel/ports";
import type { DB } from "../../../transaction";
export type SendDeletions = (
  records: { entityId: string; deletedAt: string }[],
) => Promise<void>;
export async function deliverDeletions(
  transaction: Transaction<DB>,
  delivery: SendDeletions,
) {
  const records = await transaction(
    async (db) => (await db.operations.pendingDeletions()).rows,
    false,
  );
  if (!records.length) return 0;
  await delivery(
    records.map((r) => ({
      entityId: r.entity_id,
      deletedAt: r.deleted_at.toISOString(),
    })),
  );
  await transaction((db) =>
    db.operations.markDelivered([records.map((r) => r.id)]),
  );
  return records.length;
}

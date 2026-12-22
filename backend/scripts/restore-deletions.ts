import { readFile } from "node:fs/promises";
import { z } from "zod";
import { transaction } from "../composition";
import { restoreDeletions } from "../modules/operations/api";
import { run } from "./run";

// Input must merge the separate private deletion store and ALL undelivered outbox records.
await run("RESTORE_DELETIONS_FAILED", async () => {
  const records: unknown = JSON.parse(await readFile(process.argv[2], "utf8"));
  if (!Array.isArray(records)) throw new Error("INVALID_DELETION_LIST");
  const ids = records.map((r) => z.guid().parse(r.entityId));
  await transaction((db) => restoreDeletions(db, ids));
});

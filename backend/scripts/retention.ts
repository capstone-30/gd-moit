import { deliverDeletions, transaction } from "../composition";
import { cleanup } from "../modules/operations/api";
import { run } from "./run";

await run("RETENTION_FAILED", async () => {
  await transaction(cleanup);
  while ((await deliverDeletions()) === 500) {}
});

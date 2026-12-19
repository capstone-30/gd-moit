import { cleanup } from "../application/retention";
import { deliverDeletions, transaction } from "../composition";
import { run } from "./run";

await run("RETENTION_FAILED", async () => {
  await transaction(cleanup);
  while ((await deliverDeletions()) === 500) {}
});

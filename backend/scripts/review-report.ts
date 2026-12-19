import { auditOperator } from "../adapters/audit";
import { choice, text, uuid } from "../adapters/http/input";
import { reviewReport } from "../application/operations";
import { transaction } from "../composition";
import { run } from "./run";

// Run only with designated operator credentials; app sessions cannot reach this script.
const [reportId, status, reason] = process.argv.slice(2);
await run("REPORT_REVIEW_FAILED", async () => {
  uuid(reportId);
  choice(status, ["upheld", "dismissed"]);
  text(reason, 1000);
  const operator = auditOperator();
  await transaction((db) =>
    reviewReport(db, operator, reportId, status, reason),
  );
});

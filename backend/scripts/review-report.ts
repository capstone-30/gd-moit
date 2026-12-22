import { z } from "zod";
import { auditOperator } from "../adapters/audit";
import { transaction } from "../composition";
import { reviewReport } from "../modules/operations/api";
import { run } from "./run";

// Run only with designated operator credentials; app sessions cannot reach this script.
const [rawReportId, rawStatus, rawReason] = process.argv.slice(2);
await run("REPORT_REVIEW_FAILED", async () => {
  const reportId = z.guid().parse(rawReportId);
  const status = z.enum(["upheld", "dismissed"]).parse(rawStatus);
  const reason = z.string().max(1000).trim().min(1).parse(rawReason);
  const operator = auditOperator();
  await transaction((db) =>
    reviewReport(db, operator, reportId, status, reason),
  );
});

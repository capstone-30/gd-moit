import "server-only";
import { randomInt, randomUUID } from "node:crypto";
import { transaction as postgresTransaction } from "./adapters/db";
import { sendDeletions } from "./adapters/deletions";
import { createHandler } from "./adapters/http/trpc";
import { sendOtp as sendMail } from "./adapters/mail";
import { repositories } from "./adapters/repositories";
import { createRunyourWriter } from "./adapters/runyour";
import * as security from "./adapters/security";
import { demoEnabled, demoMode } from "./modules/campus/api";
import { sendOtp as deliverOtp, session } from "./modules/identity/api";
import { deliverDeletions as drainDeletions } from "./modules/operations/api";
import type { DB } from "./transaction";

export const runtime = {
  get demoEnabled() {
    return demoEnabled(process.env);
  },
  get deletionDeliveryReady() {
    return Boolean(
      process.env.DELETION_DELIVERY_URL && process.env.DELETION_DELIVERY_TOKEN,
    );
  },
  get mailReady() {
    return Boolean(
      process.env.SMTP_HOST ||
        (process.env.NODE_ENV !== "production" && process.env.TEST_MAIL_DIR),
    );
  },
  security,
  now: () => Date.now(),
  newId: randomUUID,
  otpCode: () => randomInt(0, 1000000).toString().padStart(6, "0"),
};
export function transaction<T>(
  work: (db: DB) => Promise<T>,
  write = true,
): Promise<T> {
  return postgresTransaction(
    (client) => work(repositories(client, runtime)),
    write,
  );
}
export const sendOtp = (challenge: Parameters<typeof sendMail>[0]) =>
  deliverOtp(transaction, sendMail, challenge);
export const deliverDeletions = () =>
  demoMode(process.env) === "staging"
    ? Promise.resolve(0)
    : drainDeletions(transaction, sendDeletions);
const writingProvider = createRunyourWriter(() =>
  demoMode(process.env) === "local" ? process.env.RUNYOUR_API_KEY : undefined,
);
export const handle = createHandler({
  transaction,
  sendOtp,
  deliverDeletions,
  writingProvider,
});
export const currentSession = (raw: string) =>
  transaction((db) => session(db, raw), false);

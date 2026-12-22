import type { Transaction } from "../../../kernel/ports";
import type { DB } from "../../../transaction";
export type Challenge = { id: string; email: string; code: string };
export type SendMail = (challenge: Challenge) => Promise<void>;
export async function sendOtp(
  transaction: Transaction<DB>,
  delivery: SendMail,
  challenge: Challenge,
) {
  try {
    await delivery(challenge);
  } catch (error) {
    await transaction((db) => db.auth.removeChallenge([challenge.id]));
    throw error;
  }
}

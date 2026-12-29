import type { AccountRole } from "../../../../shared/account";
import { ApiError, requireThat } from "../../../kernel/errors";
import {
  demoAccounts,
  demoPrivacyVersion,
  registrationReady,
  settings,
} from "../../campus/api";
import { normalizeEmail } from "../domain/email";
import type { DB } from "../../../transaction";
export type Account = {
  id: string;
  school_id: string;
  role: AccountRole;
  email: string;
  display_name: string | null;
  department: string | null;
  entry_year: number | null;
  interests: string[];
  optional_profile_consented_at: Date | null;
};

export { normalizeEmail } from "../domain/email";
export async function session(db: DB, rawToken: string) {
  if (!rawToken) return null;
  const account = (
    await db.auth.findSession([db.runtime.security.hash(rawToken)])
  ).rows[0];
  if (
    !account ||
    db.runtime.demoEnabled !== (account.privacy_version === demoPrivacyVersion)
  )
    return null;
  return account;
}
async function limit(
  db: DB,
  kind: string,
  key: string,
  max: number,
  gap: number,
) {
  const keyHash = db.runtime.security.hmac(`${kind}:${key}`);
  await db.auth.removeExpiredLimit([kind, keyHash]);
  const r = (await db.auth.lockLimit([kind, keyHash])).rows[0];
  if (r && (r.count >= max || (gap && Number(r.elapsed) < gap)))
    throw new ApiError(
      429,
      "RATE_LIMITED",
      r.count >= max ? Number(r.remaining) : Math.ceil(gap - Number(r.elapsed)),
    );
  await db.auth.recordSend([kind, keyHash]);
}
async function schoolForEmail(db: DB, email: string) {
  const domain = email.slice(email.lastIndexOf("@") + 1);
  return (await db.auth.findSchoolDomain([domain])).rows[0]?.school_id;
}
export async function issueOtp(db: DB, emailInput: string, ip: string) {
  const email = normalizeEmail(emailInput),
    c = await settings(db);
  if (db.runtime.demoEnabled)
    requireThat(
      c?.privacy_version === demoPrivacyVersion &&
        demoAccounts.some((account) => account.email === email),
      400,
      "INVALID_INPUT",
    );
  requireThat(await registrationReady(db, c), 503, "REGISTRATION_UNAVAILABLE");
  requireThat(
    (await schoolForEmail(db, email)) === c.school_id,
    400,
    "INVALID_INPUT",
  );
  await limit(db, "email", email, 5, 60);
  await limit(db, "ip", ip, 20, 0);
  const id = db.runtime.newId(),
    code = db.runtime.otpCode();
  await db.auth.removeChallengesForEmail([email]);
  await db.auth.createChallenge([
    id,
    c.school_id,
    email,
    db.runtime.security.hmac(`otp:${id}:${email}:${code}`),
  ]);
  return { id, code, email };
}
// Failure returns a value so attempts/consumed OTP are committed, never rolled back.
export async function login(
  db: DB,
  input: { challengeId: string; code: string; privacyVersion: string },
) {
  const otp = (await db.auth.lockChallenge([input.challengeId])).rows[0];
  if (!otp) return { error: new ApiError(401, "OTP_DISCARDED") };
  const expired = otp.expires_at.getTime() <= db.runtime.now();
  if (
    expired ||
    !db.runtime.security.equal(
      otp.code_hmac,
      db.runtime.security.hmac(`otp:${otp.id}:${otp.email}:${input.code}`),
    )
  ) {
    if (expired || otp.attempts >= 4) await db.auth.removeChallenge([otp.id]);
    else await db.auth.recordFailedAttempt([otp.id]);
    return {
      error: new ApiError(
        401,
        expired
          ? "OTP_EXPIRED"
          : otp.attempts >= 4
            ? "OTP_DISCARDED"
            : "OTP_INVALID",
      ),
    };
  }
  const c = await settings(db);
  requireThat(
    c && input.privacyVersion === c.privacy_version,
    409,
    "PRIVACY_VERSION_CHANGED",
  );
  if (db.runtime.demoEnabled || c.privacy_version === demoPrivacyVersion) {
    requireThat(
      db.runtime.demoEnabled &&
        c.privacy_version === demoPrivacyVersion &&
        demoAccounts.some((account) => account.email === otp.email),
      503,
      "REGISTRATION_UNAVAILABLE",
    );
  }
  let user = await findUserByEmail(db, otp.email);
  if (
    otp.school_id !== c.school_id ||
    (user && user.school_id !== otp.school_id) ||
    (await schoolForEmail(db, otp.email)) !== otp.school_id
  ) {
    await db.auth.removeChallenge([otp.id]);
    return { error: new ApiError(401, "OTP_DISCARDED") };
  }
  if (!user) {
    requireThat(
      await registrationReady(db, c),
      503,
      "REGISTRATION_UNAVAILABLE",
    );
    user = (
      await db.auth.registerUser([otp.school_id, otp.email, c.privacy_version])
    ).rows[0];
  } else await db.auth.acknowledgePrivacy([user.id, c.privacy_version]);
  await db.auth.removeChallenge([otp.id]);
  const raw = db.runtime.security.token();
  await db.auth.createSession([user.id, db.runtime.security.hash(raw)]);
  return { user, token: raw };
}
export async function logout(db: DB, raw: string) {
  await db.auth.removeSession([db.runtime.security.hash(raw)]);
}

export async function findUserByEmail(db: DB, email: string) {
  return (await db.auth.findUserByEmail([email])).rows[0];
}

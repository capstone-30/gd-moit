import type { PoolClient } from "pg";
export function repositories(client: Pick<PoolClient, "query">) {
  return {
    auth: {
      findSession: (values: unknown[]) =>
        client.query(
          `SELECT u.*,s.id AS session_id FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now()`,
          values,
        ),
      removeExpiredLimit: (values: unknown[]) =>
        client.query(
          "DELETE FROM auth_limits WHERE kind=$1 AND key_hmac=$2 AND expires_at<=now()",
          values,
        ),
      lockLimit: (values: unknown[]) =>
        client.query(
          "SELECT *,extract(epoch FROM now()-last_sent_at) AS elapsed,ceil(extract(epoch FROM expires_at-now())) AS remaining FROM auth_limits WHERE kind=$1 AND key_hmac=$2 FOR UPDATE",
          values,
        ),
      recordSend: (values: unknown[]) =>
        client.query(
          `INSERT INTO auth_limits(kind,key_hmac,count,expires_at,last_sent_at) VALUES($1,$2,1,now()+interval '1 hour',now())
    ON CONFLICT(kind,key_hmac) DO UPDATE SET count=auth_limits.count+1,last_sent_at=now()`,
          values,
        ),
      findSchoolDomain: (values: unknown[]) =>
        client.query(
          "SELECT school_id FROM school_domains WHERE domain=$1",
          values,
        ),
      removeChallengesForEmail: (values: unknown[]) =>
        client.query("DELETE FROM otp_challenges WHERE email=$1", values),
      createChallenge: (values: unknown[]) =>
        client.query(
          `INSERT INTO otp_challenges(id,school_id,email,code_hmac,expires_at) VALUES($1,$2,$3,$4,now()+interval '10 minutes')`,
          values,
        ),
      lockChallenge: (values: unknown[]) =>
        client.query(
          "SELECT * FROM otp_challenges WHERE id=$1 FOR UPDATE",
          values,
        ),
      removeChallenge: (values: unknown[]) =>
        client.query("DELETE FROM otp_challenges WHERE id=$1", values),
      recordFailedAttempt: (values: unknown[]) =>
        client.query(
          "UPDATE otp_challenges SET attempts=attempts+1 WHERE id=$1",
          values,
        ),
      findUserByEmail: (values: unknown[]) =>
        client.query("SELECT * FROM users WHERE email=$1", values),
      registerUser: (values: unknown[]) =>
        client.query(
          `INSERT INTO users(school_id,email,privacy_version,privacy_acknowledged_at) VALUES($1,$2,$3,now()) RETURNING *`,
          values,
        ),
      acknowledgePrivacy: (values: unknown[]) =>
        client.query(
          "UPDATE users SET privacy_version=$2,privacy_acknowledged_at=now() WHERE id=$1",
          values,
        ),
      createSession: (values: unknown[]) =>
        client.query(
          `INSERT INTO sessions(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '7 days')`,
          values,
        ),
      removeSession: (values: unknown[]) =>
        client.query("DELETE FROM sessions WHERE token_hash=$1", values),
    },
  };
}

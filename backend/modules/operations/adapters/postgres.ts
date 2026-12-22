import type { PoolClient } from "pg";

const retentionTables = [
  "meetings",
  "hosted_projects",
  "hosted_meetings",
  "otp_challenges",
  "auth_limits",
  "sessions",
  "reports",
];

export function repositories(client: Pick<PoolClient, "query">) {
  return {
    operations: {
      findUser: (values: unknown[]) =>
        client.query("SELECT id FROM users WHERE id=$1 FOR UPDATE", values),
      changeRole: (values: unknown[]) =>
        client.query("UPDATE users SET role=$2 WHERE id=$1", values),
      revokeSessions: (values: unknown[]) =>
        client.query("DELETE FROM sessions WHERE user_id=$1", values),
      findReport: (values: unknown[]) =>
        client.query(
          "SELECT * FROM reports WHERE id=$1 AND expires_at>now() FOR UPDATE",
          values,
        ),
      reviewReport: (values: unknown[]) =>
        client.query(
          "UPDATE reports SET status=$2,reviewed_at=now(),reviewer_id=$3,review_reason=$4 WHERE id=$1",
          values,
        ),
      closeRegistration: () =>
        client.query(
          "UPDATE app_settings SET registration_open=false,launch_verified_at=NULL",
        ),
      deletedUsers: (values: unknown[]) =>
        client.query(
          "SELECT id,school_id FROM users WHERE id=ANY($1::uuid[]) ORDER BY id",
          values,
        ),
      eraseEntities: async (values: unknown[], entity: string) => {
        if (entity === "hosted_notices")
          return client.query(
            "DELETE FROM hosted_notices WHERE id=ANY($1::uuid[]) RETURNING meeting_id",
            values,
          );
        if (
          ![
            "meetings",
            "hosted_meetings",
            "hosted_projects",
            "hosted_members",
          ].includes(entity)
        )
          throw new Error("INVALID_DELETION_ENTITY");
        return client.query(
          `DELETE FROM ${entity} WHERE id=ANY($1::uuid[])`,
          values,
        );
      },
      pendingDeletions: () =>
        client.query(
          "SELECT id,entity_id,deleted_at FROM deletion_outbox WHERE delivered_at IS NULL ORDER BY deleted_at,id LIMIT 500",
        ),
      markDelivered: (values: unknown[]) =>
        client.query(
          "UPDATE deletion_outbox SET delivered_at=now() WHERE id=ANY($1::uuid[])",
          values,
        ),
    },
    retention: {
      listMeetingsWithExpiredAvailability: () =>
        client.query(`SELECT DISTINCT mm.meeting_id FROM meeting_members mm JOIN meetings m ON m.id=mm.meeting_id
    JOIN terms t ON t.id=m.term_id JOIN schools s ON s.id=t.school_id WHERE now()>=(t.ends_on+30)::timestamp AT TIME ZONE s.timezone`),
      deleteExpiredAvailability: () =>
        client.query(
          `DELETE FROM availability a USING terms t,schools s WHERE a.term_id=t.id AND s.id=t.school_id AND now()>=(t.ends_on+30)::timestamp AT TIME ZONE s.timezone`,
        ),
      deleteExpiredEntities: async (table: string) => {
        if (!retentionTables.includes(table))
          throw new Error("INVALID_RETENTION_ENTITY");
        return client.query(`WITH deleted AS (DELETE FROM ${table} WHERE expires_at<=now() RETURNING id)
      INSERT INTO deletion_outbox(entity_id) SELECT id FROM deleted`);
      },
      deleteExpiredRecords: async (table: string) => {
        if (!retentionTables.includes(table))
          throw new Error("INVALID_RETENTION_ENTITY");
        return client.query(`DELETE FROM ${table} WHERE expires_at<=now()`);
      },
      findEndedService: () =>
        client.query(
          `SELECT a.school_id FROM app_settings a JOIN schools s ON s.id=a.school_id WHERE now() AT TIME ZONE s.timezone>=a.service_ends_on::timestamp`,
        ),
      closeRegistration: () =>
        client.query(
          "UPDATE app_settings SET registration_open=false WHERE id=1",
        ),
      listSchoolUsers: (values: unknown[]) =>
        client.query(
          "SELECT id,school_id FROM users WHERE school_id=$1 ORDER BY id",
          values,
        ),
      deleteDeliveredHistory: () =>
        client.query(
          "DELETE FROM deletion_outbox WHERE delivered_at IS NOT NULL AND deleted_at<now()-interval '8 days'",
        ),
    },
  };
}

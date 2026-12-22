import type { PoolClient } from "pg";
import type { SavedAvailability } from "../../../../shared/contracts";
export function repositories(client: Pick<PoolClient, "query">) {
  return {
    profile: {
      clearOptionalProfile: (values: unknown[]) =>
        client.query(
          "UPDATE users SET display_name=NULL,department=NULL,entry_year=NULL,interests='{}',optional_profile_consented_at=NULL WHERE id=$1 RETURNING *",
          values,
        ),
      findProfileOptions: (values: unknown[]) =>
        client.query(
          "SELECT departments,entry_years FROM schools WHERE id=$1",
          values,
        ),
      saveProfile: (values: unknown[]) =>
        client.query(
          `UPDATE users SET display_name=$2,department=$3,entry_year=$4,interests=$5,optional_profile_consented_at=coalesce(optional_profile_consented_at,now()) WHERE id=$1 RETURNING *`,
          values,
        ),
      listSavedAvailability: (values: unknown[]) =>
        client.query<SavedAvailability>(
          `SELECT t.id AS "termId",t.name,t.starts_on AS "startsOn",t.ends_on AS "endsOn",a.slots,
    (SELECT coalesce(json_agg(json_build_object('slot',ts.slot_code,'startsAt',ts.starts_at,'endsAt',ts.ends_at) ORDER BY ts.slot_code),'[]'::json)
      FROM term_slots ts WHERE ts.term_id=t.id) AS "termSlots"
    FROM availability a JOIN terms t ON t.id=a.term_id JOIN schools s ON s.id=t.school_id
    WHERE a.user_id=$1 AND t.school_id=$2 AND now()<(t.ends_on+30)::timestamp AT TIME ZONE s.timezone
    ORDER BY t.starts_on DESC,t.id`,
          values,
        ),
      findAvailability: (values: unknown[]) =>
        client.query<{ slots: number[]; updated_at: Date }>(
          "SELECT * FROM availability WHERE user_id=$1 AND term_id=$2",
          values,
        ),
      saveAvailability: (values: unknown[]) =>
        client.query(
          `INSERT INTO availability(user_id,term_id,slots) VALUES($1,$2,$3) ON CONFLICT(user_id,term_id) DO UPDATE SET slots=EXCLUDED.slots,updated_at=now() RETURNING updated_at`,
          values,
        ),
      listJoinedMeetingIds: (values: unknown[]) =>
        client.query(
          `SELECT m.id FROM meetings m JOIN meeting_members mm ON mm.meeting_id=m.id WHERE mm.user_id=$1 AND m.term_id=$2 ORDER BY m.id`,
          values,
        ),
      listAffectedMeetings: (values: unknown[]) =>
        client.query(
          "SELECT meeting_id FROM meeting_members WHERE user_id=$1 ORDER BY meeting_id",
          values,
        ),
      recordAccountDeletion: (values: unknown[]) =>
        client.query(
          `INSERT INTO deletion_outbox(entity_id)
    SELECT id FROM meetings WHERE host_id=$1 UNION ALL
    SELECT id FROM hosted_meetings WHERE host_id=$1 UNION ALL
    SELECT id FROM hosted_projects WHERE host_id=$1 UNION ALL SELECT $1::uuid`,
          values,
        ),
      removeAccountChallenges: (values: unknown[]) =>
        client.query(
          "DELETE FROM otp_challenges o USING users u WHERE u.id=$1 AND o.email=u.email",
          values,
        ),
      deleteUser: (values: unknown[]) =>
        client.query("DELETE FROM users WHERE id=$1", values),
    },
  };
}

import type { PoolClient } from "pg";
export function repositories(client: Pick<PoolClient, "query">) {
  return {
    configuration: {
      getSettings: () =>
        client.query(`SELECT a.*, s.name AS school_name,s.timezone,s.departments,s.entry_years,t.starts_on,t.ends_on,
    to_char(now() AT TIME ZONE s.timezone,'YYYY-MM-DD') AS today
    FROM app_settings a JOIN schools s ON s.id=a.school_id JOIN terms t ON t.id=a.current_term_id AND t.school_id=a.school_id WHERE a.id=1`),
      hasRegistrationData: (values: unknown[]) =>
        client.query(
          `SELECT 1 WHERE EXISTS(SELECT 1 FROM term_slots WHERE term_id=$1)
    AND EXISTS(SELECT 1 FROM places WHERE school_id=$2 AND active) AND EXISTS(SELECT 1 FROM school_domains WHERE school_id=$2)`,
          values,
        ),
      listActivePlaces: (values: unknown[]) =>
        client.query(
          "SELECT id,name FROM places WHERE school_id=$1 AND active ORDER BY name,id",
          values,
        ),
      listTermSlots: (values: unknown[]) =>
        client.query(
          'SELECT slot_code AS slot,starts_at AS "startsAt",ends_at AS "endsAt" FROM term_slots WHERE term_id=$1 ORDER BY slot_code',
          values,
        ),
      findActivePlace: (values: unknown[]) =>
        client.query(
          "SELECT 1 FROM places WHERE id=$1 AND school_id=$2 AND active",
          values,
        ),
      findRetainedTerm: (values: unknown[]) =>
        client.query(
          `SELECT t.*,s.timezone,to_char(now() AT TIME ZONE s.timezone,'YYYY-MM-DD') AS today
    FROM terms t JOIN schools s ON s.id=t.school_id WHERE t.id=$1 AND t.school_id=$2 AND now()<(t.ends_on+30)::timestamp AT TIME ZONE s.timezone`,
          values,
        ),
    },
  };
}

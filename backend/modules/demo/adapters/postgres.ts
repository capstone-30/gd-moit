import type { PoolClient } from "pg";
export function repositories(client: Pick<PoolClient, "query">) {
  return {
    demo: {
      getDemoSettings: () =>
        client.query(
          "SELECT privacy_version,school_id FROM app_settings WHERE id=1",
        ),
      hasSchools: () => client.query("SELECT 1 FROM schools LIMIT 1"),
      createDemoSchool: () =>
        client.query(
          "INSERT INTO schools(name,timezone) VALUES('tukorea.ac.kr · 합성 계정 데모','Asia/Seoul') RETURNING id",
        ),
      createDemoDomain: (values: unknown[]) =>
        client.query(
          "INSERT INTO school_domains(domain,school_id) VALUES('tukorea.ac.kr',$1)",
          values,
        ),
      createDemoTerm: (values: unknown[]) =>
        client.query(
          "INSERT INTO terms(school_id,name,starts_on,ends_on) VALUES($1,'합성 데모 학기',current_date-1,current_date+90) RETURNING id",
          values,
        ),
      createDemoSettings: (values: unknown[]) =>
        client.query(
          "INSERT INTO app_settings(id,school_id,current_term_id,service_ends_on,privacy_version,privacy_notice) VALUES(1,$1,$2,current_date+90,$3,$4)",
          values,
        ),
      renameLegacyDemoPlace: (values: unknown[]) =>
        client.query(
          `UPDATE places SET name=$3 WHERE id=(
      SELECT id FROM places WHERE school_id=$1 AND name=ANY($2::text[])
      AND NOT EXISTS(SELECT 1 FROM places WHERE school_id=$1 AND name=$3)
      ORDER BY array_position($2::text[],name),id LIMIT 1)`,
          values,
        ),
      createDemoPlaces: (values: unknown[]) =>
        client.query(
          `INSERT INTO places(school_id,name)
    SELECT $1,name FROM unnest($2::text[]) AS name
    WHERE NOT EXISTS(SELECT 1 FROM places WHERE school_id=$1 AND places.name=name.name)`,
          values,
        ),
      activateDemoPlaces: (values: unknown[]) =>
        client.query(
          "UPDATE places SET active=(name=ANY($2::text[])) WHERE school_id=$1",
          values,
        ),
      upsertDemoSlots: (values: unknown[]) =>
        client.query(
          `INSERT INTO term_slots(term_id,slot_code,starts_at,ends_at)
    SELECT current_term_id,day*100+period,(hours->>0)::time,(hours->>1)::time
    FROM app_settings CROSS JOIN generate_series(1,5) AS day
    CROSS JOIN jsonb_array_elements($1::jsonb) WITH ORDINALITY AS periods(hours,period) WHERE id=1
    ON CONFLICT(term_id,slot_code) DO UPDATE SET starts_at=EXCLUDED.starts_at,ends_at=EXCLUDED.ends_at`,
          values,
        ),
      createDemoUser: (values: unknown[]) =>
        client.query(
          "INSERT INTO users(school_id,email,role,privacy_version,privacy_acknowledged_at) VALUES($1,$2,$3,$4,now()) ON CONFLICT(email) DO NOTHING",
          values,
        ),
      refreshDemoTerm: () =>
        client.query(`WITH refreshed AS (
      UPDATE terms t SET starts_on=least(t.starts_on,current_date-7),ends_on=greatest(t.ends_on,current_date+90)
      FROM app_settings a WHERE a.id=1 AND t.id=a.current_term_id RETURNING t.id
    ) UPDATE app_settings SET service_ends_on=greatest(service_ends_on,current_date+90) WHERE id=1`),
      listDemoMeetings: (values: unknown[]) =>
        client.query(
          "SELECT topic FROM meetings WHERE host_id=ANY($1::uuid[]) AND term_id=$2 AND expires_at>now()",
          values,
        ),
      listDemoProjects: (values: unknown[]) =>
        client.query(
          "SELECT title FROM hosted_projects WHERE host_id=$1 AND term_id=$2 AND expires_at>now()",
          values,
        ),
    },
  };
}

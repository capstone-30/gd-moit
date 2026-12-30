import type { PoolClient } from "pg";
import type { DocumentsInput } from "../../../../shared/activity-documents";
import type {
  HostedMeetingSummary,
  HostedProjectSummary,
} from "../../../../shared/contracts";
import type { HostedActivityType } from "../../../../shared/hosted-activities";
import {
  type HostedStage,
  hostedStageKeys,
} from "../../../../shared/hosted-stages";

type HostedListRow = Omit<
  HostedMeetingSummary,
  | "projectId"
  | "projectTitle"
  | "activityType"
  | "documentRequirements"
  | "submittedCount"
  | "stage"
> & {
  submittedCount: number;
  stage: HostedStage;
  cursor_at: string;
  cursor_keys?: string[];
  require_activity: boolean;
  require_expenses: boolean;
} & (
    | {
        project_id: string;
        project_title: string;
        activity_type: HostedActivityType;
      }
    | { project_id: null; project_title: null; activity_type: null }
  );

// 요구된 서류를 모두 냈는지 판정한다. 요구가 없으면 제출한 것으로 세지 않는다.
const complete = `(h.require_activity OR h.require_expenses)
      AND (NOT h.require_activity OR d.activity_submitted) AND (NOT h.require_expenses OR d.expenses_submitted)`;
const submittedCount = `count(d.user_id) FILTER (WHERE ${complete})`;
const stage = `CASE WHEN h.activity_date IS NULL THEN 'unscheduled'
      WHEN count(m.user_id)>0 AND ${submittedCount}=count(m.user_id) THEN 'done'
      WHEN h.activity_date>=(now() AT TIME ZONE s.timezone)::date THEN 'upcoming'
      WHEN count(m.user_id)>0 AND (h.require_activity OR h.require_expenses) THEN 'waiting'
      ELSE 'done' END`;
// 학교($1)·역할($2)·계정($3)으로 볼 수 있는 보관 중인 주관 모임. 목록과 담당자 집계가 같은 기준을 쓴다.
const visibleMeetings = (
  filter = "",
) => `SELECT h.id,h.title,h.activity_date AS date,h.slot,p.name AS place,h.capacity,h.require_activity,h.require_expenses,
    count(m.user_id)::integer AS "memberCount",coalesce(bool_or(m.user_id=$3),false) AS "isMember",
    ${submittedCount}::integer AS "submittedCount",
    coalesce(bool_or(d.user_id=$3 AND ${complete}),false) AS "documentsSubmitted",
    ${stage} AS stage,h.project_id,hp.title AS project_title,hp.activity_type,
    to_char(h.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_at
    FROM hosted_meetings h JOIN terms t ON t.id=h.term_id JOIN schools s ON s.id=t.school_id
    LEFT JOIN places p ON p.id=h.place_id LEFT JOIN hosted_projects hp ON hp.id=h.project_id
    LEFT JOIN hosted_members m ON m.meeting_id=h.id
    LEFT JOIN activity_documents d ON d.meeting_id=m.meeting_id AND d.user_id=m.user_id
    WHERE t.school_id=$1 AND h.expires_at>now() AND (($2='student' AND EXISTS(SELECT 1 FROM hosted_members WHERE meeting_id=h.id AND user_id=$3)) OR ($2='institution' AND h.host_id=$3))
    AND (h.project_id IS NULL OR hp.expires_at>now()) ${filter}
    GROUP BY h.id,p.name,hp.title,hp.activity_type,s.timezone`;

// 날짜·교시·등록 시각 순서를 홈과 단계별 전체 목록에서 공유한다.
const stageOrder = `concat(to_char(date,'YYYY-MM-DD'),lpad(slot::text,5,'0'),cursor_at) COLLATE "C"`;
const staffOrder = `sort_schedule COLLATE "C",sort_project COLLATE hosted_name_order,title COLLATE hosted_name_order,id`;

export function repositories(client: Pick<PoolClient, "query">) {
  return {
    hostedMeetings: {
      findOwnedProject: (values: unknown[]) =>
        client.query(
          `SELECT p.* FROM hosted_projects p JOIN terms t ON t.id=p.term_id
    WHERE p.id=$1 AND p.host_id=$2 AND t.school_id=$3 AND p.expires_at>now()`,
          values,
        ),
      listOwnedProjects: (values: unknown[]) =>
        client.query<
          Omit<HostedProjectSummary, "expiresAt"> & {
            expiresAt: Date;
            cursor_at: string;
          }
        >(
          `SELECT p.id,p.title,p.activity_type AS "activityType",p.expires_at AS "expiresAt",
    count(h.id)::integer AS "meetingCount",coalesce(sum(h."memberCount"),0)::integer AS "memberCount",
    coalesce(sum(h."memberCount"-h."submittedCount") FILTER (WHERE h.stage='waiting'),0)::integer AS "missingCount",
    json_build_object(${hostedStageKeys.map((key) => `'${key}',count(h.id) FILTER (WHERE h.stage='${key}')`).join(",")}) AS stages,
    to_char(p.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_at
    FROM hosted_projects p JOIN terms t ON t.id=p.term_id
    LEFT JOIN (${visibleMeetings("AND ($7::uuid IS NULL OR h.project_id=$7)")}) h ON h.project_id=p.id
    WHERE t.school_id=$1 AND p.host_id=$3 AND p.expires_at>now() AND ($7::uuid IS NULL OR p.id=$7)
    AND ($4::timestamptz IS NULL OR (p.created_at,p.id)<($4::timestamptz,$5::uuid))
    GROUP BY p.id ORDER BY p.created_at DESC,p.id DESC LIMIT $6`,
          values,
        ),
      overview: (values: unknown[]) =>
        client.query<{
          missingCount: number;
          stages: Record<HostedStage, number>;
          meetings: HostedListRow[];
        }>(
          `WITH visible AS MATERIALIZED (${visibleMeetings()}),
    ranked AS (
      SELECT *, row_number() OVER (PARTITION BY stage ORDER BY ${stageOrder},title COLLATE hosted_name_order,id) AS rn
      FROM visible
      WHERE stage IN ('waiting','unscheduled','upcoming')
    )
    SELECT
      coalesce((SELECT sum("memberCount"-"submittedCount")::integer FROM visible WHERE stage='waiting'),0) AS "missingCount",
      json_build_object(${hostedStageKeys.map((key) => `'${key}',(SELECT count(*)::integer FROM visible WHERE stage='${key}')`).join(",")}) AS stages,
      coalesce((SELECT json_agg(to_jsonb(r) - 'rn' ORDER BY r.stage,r.rn) FROM ranked r WHERE (r.stage IN ('waiting','unscheduled') AND r.rn<=$4) OR (r.stage='upcoming' AND r.rn<=$5)),'[]'::json) AS meetings`,
          values,
        ),
      createProject: (values: unknown[]) =>
        client.query(
          `INSERT INTO hosted_projects(host_id,term_id,title,activity_type) VALUES($1,$2,$3,$4)
    RETURNING id,title,activity_type AS "activityType",expires_at AS "expiresAt",0 AS "meetingCount"`,
          values,
        ),
      deleteProject: (values: unknown[]) =>
        client.query(
          `WITH deleted AS (
      DELETE FROM hosted_projects WHERE id=$1 RETURNING id
    ) INSERT INTO deletion_outbox(entity_id) SELECT id FROM deleted RETURNING entity_id`,
          values,
        ),
      renameProject: (values: unknown[]) =>
        client.query(
          `UPDATE hosted_projects SET title=$2
    WHERE id=$1 AND title=$3 AND expires_at>now() RETURNING id`,
          values,
        ),
      findVisibleMeeting: (values: unknown[]) =>
        client.query(
          `SELECT h.*,p.name AS place_name,hp.title AS project_title,hp.activity_type,t.school_id,t.starts_on,t.ends_on,
    EXISTS(SELECT 1 FROM activity_documents WHERE meeting_id=h.id) AS has_documents,
    to_char(now() AT TIME ZONE s.timezone,'YYYY-MM-DD') AS today
    FROM hosted_meetings h JOIN terms t ON t.id=h.term_id JOIN schools s ON s.id=t.school_id LEFT JOIN places p ON p.id=h.place_id LEFT JOIN hosted_projects hp ON hp.id=h.project_id
    WHERE h.id=$1 AND t.school_id=$2 AND h.expires_at>now() AND (h.project_id IS NULL OR hp.expires_at>now()) AND (($3='student' AND EXISTS(SELECT 1 FROM hosted_members WHERE meeting_id=h.id AND user_id=$4)) OR ($3='institution' AND h.host_id=$4))`,
          values,
        ),
      listVisibleMembers: (values: unknown[]) =>
        client.query<
          { user_id: string; member_no: number; membership_id: string } & (
            | { submitted_at: null }
            | {
                submitted_at: Date;
                updated_at: Date;
                activity_submitted: boolean;
                expenses_submitted: boolean;
                content: string;
                outcome: string;
                expenses: DocumentsInput["expenses"];
                version: string;
              }
          )
        >(
          `SELECT d.*,m.user_id,m.member_no,m.id AS membership_id
    FROM hosted_members m LEFT JOIN activity_documents d ON d.meeting_id=m.meeting_id AND d.user_id=m.user_id AND ($2 OR d.user_id=$3)
    WHERE m.meeting_id=$1 ORDER BY m.member_no`,
          values,
        ),
      listVisibleMeetings: (values: unknown[]) =>
        client.query<HostedListRow>(
          `${visibleMeetings(`AND ($7::uuid IS NULL OR h.project_id=$7)
    AND ($4::timestamptz IS NULL OR (h.created_at,h.id)<($4::timestamptz,$5::uuid))`)}
    HAVING ($8::text IS NULL OR ${stage}=$8) ORDER BY h.created_at DESC,h.id DESC LIMIT $6`,
          values,
        ),
      listStaffMeetings: (values: unknown[]) =>
        client.query<HostedListRow>(
          `WITH visible AS (${visibleMeetings("AND ($7::uuid IS NULL OR h.project_id=$7)")}),
    ordered AS (
      SELECT visible.*,
        CASE WHEN $8::text IS NULL THEN '' ELSE ${stageOrder} END AS sort_schedule,
        CASE WHEN $8::text IS NULL THEN coalesce(project_title,'') ELSE '' END AS sort_project
      FROM visible WHERE $8::text IS NULL OR stage=$8
    )
    SELECT id,title,date,slot,place,capacity,require_activity,require_expenses,
      "memberCount","isMember","submittedCount","documentsSubmitted",stage,
      project_id,project_title,activity_type,cursor_at,
      ARRAY[sort_schedule,sort_project,title] AS cursor_keys
    FROM ordered
    WHERE ($4::text[] IS NULL OR
      (${staffOrder}) > ($4[1] COLLATE "C",$4[2] COLLATE hosted_name_order,$4[3] COLLATE hosted_name_order,$5::uuid))
    ORDER BY ${staffOrder} LIMIT $6`,
          values,
        ),
      lockNoticeTargets: (values: unknown[]) =>
        client.query<{ id: string }>(
          `SELECT h.id FROM hosted_meetings h JOIN terms t ON t.id=h.term_id
    LEFT JOIN hosted_projects hp ON hp.id=h.project_id
    WHERE h.id=ANY($1::uuid[]) AND t.school_id=$2 AND h.host_id=$3
      AND ($4::uuid IS NULL OR h.project_id=$4)
      AND h.expires_at>now() AND (h.project_id IS NULL OR hp.expires_at>now())
    ORDER BY h.id FOR NO KEY UPDATE OF h`,
          values,
        ),
      findAssignableStudents: (values: unknown[]) =>
        client.query(
          `SELECT u.id FROM unnest($2::text[]) WITH ORDINALITY AS e(email,member_no)
    JOIN users u ON u.email=e.email WHERE u.school_id=$1 AND u.role='student' ORDER BY e.member_no`,
          values,
        ),
      createMeeting: (values: unknown[]) =>
        client.query(
          `INSERT INTO hosted_meetings(host_id,term_id,title,capacity,expires_at,project_id)
    VALUES($1,$2,$3,$4,least(now()+interval '90 days',$6::timestamptz),$5) RETURNING id`,
          values,
        ),
      assignMembers: (values: unknown[]) =>
        client.query(
          `INSERT INTO hosted_members(meeting_id,user_id,member_no)
    SELECT $1,user_id,member_no FROM unnest($2::uuid[]) WITH ORDINALITY AS m(user_id,member_no)`,
          values,
        ),
      updateSchedule: (values: unknown[]) =>
        client.query(
          `UPDATE hosted_meetings h SET activity_date=$2,slot=$3,place_id=$4,version=h.version+1,
    expires_at=least(($2::date+30)::timestamp AT TIME ZONE s.timezone,h.created_at+interval '120 days',
      (SELECT expires_at FROM hosted_projects WHERE id=h.project_id))
    FROM schools s WHERE h.id=$1 AND s.id=$5`,
          values,
        ),
      createNotice: (values: unknown[]) =>
        client.query(
          `WITH publication AS MATERIALIZED (SELECT gen_random_uuid() AS id), inserted AS (
      INSERT INTO hosted_notices(meeting_id,title,body,document_requirements,publication_id)
      SELECT m.id,$2,$3,$4::jsonb,p.id FROM unnest($1::uuid[]) AS m(id) CROSS JOIN publication p RETURNING id,meeting_id,publication_id
    ), updated AS (UPDATE hosted_meetings h SET require_activity=($4::jsonb->>'activity')::boolean,
      require_expenses=($4::jsonb->>'expenses')::boolean,version=h.version+1
      FROM inserted n WHERE h.id=n.meeting_id AND $4::jsonb IS NOT NULL)
    SELECT id,meeting_id,publication_id FROM inserted ORDER BY array_position($1::uuid[],meeting_id)`,
          values,
        ),
      listNotices: (values: unknown[]) =>
        client.query(
          `SELECT id,title,body,document_requirements AS "documentRequirements",created_at AS "createdAt",updated_at AS "updatedAt",
    to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_at
    FROM hosted_notices WHERE meeting_id=$1
    AND ($2::timestamptz IS NULL OR (created_at,id)<($2::timestamptz,$3::uuid))
    ORDER BY created_at DESC,id DESC LIMIT $4`,
          values,
        ),
      findNotice: (values: unknown[]) =>
        client.query(
          `SELECT id,title,body,document_requirements AS "documentRequirements",created_at AS "createdAt",updated_at AS "updatedAt"
      FROM hosted_notices WHERE meeting_id=$1 AND id=$2`,
          values,
        ),
      listProjectMeetingIds: (values: unknown[]) =>
        client.query(
          `SELECT id FROM hosted_meetings WHERE project_id=$1 AND expires_at>now() ORDER BY id`,
          values,
        ),
      listProjectNotices: (values: unknown[]) =>
        client.query(
          `SELECT n.publication_id AS id,n.title,n.body,n.document_requirements AS "documentRequirements",
      n.created_at AS "createdAt",n.updated_at AS "updatedAt",n.version,
      jsonb_object_agg(h.id,h.title ORDER BY h.id) AS meetings,
      (SELECT jsonb_build_object('total',count(*),'completed',count(*) FILTER (WHERE
        (NOT coalesce((n.document_requirements->>'activity')::boolean,false) OR coalesce(d.activity_submitted,false)) AND
        (NOT coalesce((n.document_requirements->>'expenses')::boolean,false) OR coalesce(d.expenses_submitted,false))))
        FROM hosted_members m LEFT JOIN activity_documents d ON d.meeting_id=m.meeting_id AND d.user_id=m.user_id
        WHERE m.meeting_id=ANY(array_agg(h.id))) AS "submissionSummary",
      to_char(n.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_at
      FROM hosted_notices n JOIN hosted_meetings h ON h.id=n.meeting_id
      WHERE h.project_id=$1 AND h.expires_at>now()
      AND ($2::timestamptz IS NULL OR (n.created_at,n.publication_id)<($2::timestamptz,$3::uuid))
      GROUP BY n.publication_id,n.title,n.body,n.document_requirements,n.created_at,n.updated_at,n.version
      ORDER BY n.created_at DESC,n.publication_id DESC LIMIT $4`,
          values,
        ),
      findProjectNotice: (values: unknown[]) =>
        client.query(
          `SELECT n.* FROM hosted_notices n JOIN hosted_meetings h ON h.id=n.meeting_id
      WHERE h.project_id=$1 AND n.publication_id=$2 AND h.expires_at>now() ORDER BY h.id`,
          values,
        ),
      updateProjectNotice: (values: unknown[]) =>
        client.query(
          `UPDATE hosted_notices SET title=$3,body=$4,document_requirements=$5::jsonb,
      updated_at=now(),version=version+1 WHERE publication_id=$1 AND meeting_id=ANY($2::uuid[]) AND version=$6 RETURNING id`,
          values,
        ),
      deleteProjectNotice: (values: unknown[]) =>
        client.query(
          `WITH deleted AS (
      DELETE FROM hosted_notices WHERE publication_id=$1 AND meeting_id=ANY($2::uuid[]) AND version=$3 RETURNING id
    ) INSERT INTO deletion_outbox(entity_id) SELECT id FROM deleted RETURNING entity_id`,
          values,
        ),
      refreshDocumentRequirements: (values: unknown[]) =>
        client.query(
          `UPDATE hosted_meetings h SET
      require_activity=coalesce((SELECT (n.document_requirements->>'activity')::boolean FROM hosted_notices n
        WHERE n.meeting_id=h.id AND n.document_requirements IS NOT NULL ORDER BY n.created_at DESC,n.id DESC LIMIT 1),false),
      require_expenses=coalesce((SELECT (n.document_requirements->>'expenses')::boolean FROM hosted_notices n
        WHERE n.meeting_id=h.id AND n.document_requirements IS NOT NULL ORDER BY n.created_at DESC,n.id DESC LIMIT 1),false),
      version=h.version+1 WHERE h.id=ANY($1::uuid[])`,
          values,
        ),
      recordMeetingDeletion: (values: unknown[]) =>
        client.query(
          "INSERT INTO deletion_outbox(entity_id) VALUES($1)",
          values,
        ),
      deleteMeeting: (values: unknown[]) =>
        client.query("DELETE FROM hosted_meetings WHERE id=$1", values),
      recordMembershipDeletion: (values: unknown[]) =>
        client.query(
          "INSERT INTO deletion_outbox(entity_id) SELECT id FROM hosted_members WHERE meeting_id=$1 AND user_id=$2",
          values,
        ),
      deleteMembership: (values: unknown[]) =>
        client.query(
          "DELETE FROM hosted_members WHERE meeting_id=$1 AND user_id=$2",
          values,
        ),
      findOwnDocuments: (values: unknown[]) =>
        client.query(
          "SELECT d.version,m.id AS membership_id FROM activity_documents d JOIN hosted_members m USING(meeting_id,user_id) WHERE d.meeting_id=$1 AND d.user_id=$2",
          values,
        ),
      saveDocuments: (values: unknown[]) =>
        client.query(
          `INSERT INTO activity_documents
      (meeting_id,user_id,content,outcome,expenses,activity_submitted,expenses_submitted)
      VALUES($1,$2,coalesce($3::text,''),coalesce($4::text,''),coalesce($5::jsonb,'[]'),$3::text IS NOT NULL,$5::jsonb IS NOT NULL)
    ON CONFLICT(meeting_id,user_id) DO UPDATE SET
      content=coalesce($3::text,activity_documents.content),outcome=coalesce($4::text,activity_documents.outcome),
      expenses=coalesce($5::jsonb,activity_documents.expenses),
      activity_submitted=activity_documents.activity_submitted OR $3::text IS NOT NULL,
      expenses_submitted=activity_documents.expenses_submitted OR $5::jsonb IS NOT NULL,
      updated_at=now(),version=activity_documents.version+1`,
          values,
        ),
      findDownloadableDocuments: (values: unknown[]) =>
        client.query(
          `SELECT d.*,m.member_no FROM activity_documents d JOIN hosted_members m USING(meeting_id,user_id) WHERE d.meeting_id=$1 AND d.user_id=$2`,
          values,
        ),
    },
  };
}

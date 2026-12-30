import type { PoolClient } from "pg";
import type { MeetingSummaryRow } from "../domain/meetings";

type MemberRow = {
  user_id: string;
  department: string | null;
  entry_year: number | null;
  interests: string[];
  member_no: number;
  slots: number[];
};
type ProposalRow = {
  id: string;
  meeting_id: string;
  proposed_date: string;
  proposed_slot: number;
  status: string;
};
type CommentRow = {
  id: string;
  meeting_id: string;
  author_id: string;
  author_member_no: number;
  body: string;
  created_at: Date;
};

type MeetingListRow = MeetingSummaryRow & {
  member_count: number;
  is_member: boolean;
  is_overlapping: boolean;
  has_conflict: boolean;
  pending_count: number;
  cursor_rank: number;
  cursor_at: string;
};

export function repositories(client: Pick<PoolClient, "query">) {
  return {
    meetings: {
      countActiveReporters: (values: unknown[]) =>
        client.query(
          `SELECT count(DISTINCT reporter_id) AS n FROM reports WHERE target_user_id=$1 AND status<>'dismissed' AND expires_at>now()`,
          values,
        ),
      listMembers: (values: unknown[]) =>
        client.query<MemberRow>(
          `SELECT u.id AS user_id,u.department,u.entry_year,u.interests,mm.member_no,
    coalesce(a.slots,'{}'::smallint[]) AS slots
    FROM meeting_members mm JOIN users u ON u.id=mm.user_id JOIN meetings m ON m.id=mm.meeting_id
    JOIN terms t ON t.id=m.term_id JOIN schools s ON s.id=t.school_id
    LEFT JOIN availability a ON a.user_id=mm.user_id AND a.term_id=m.term_id AND now()<(t.ends_on+30)::timestamp AT TIME ZONE s.timezone
    WHERE mm.meeting_id=$1 ORDER BY mm.member_no`,
          values,
        ),
      findVisibleMeeting: (values: unknown[]) =>
        client.query(
          `SELECT m.*,p.name AS place_name,t.school_id,t.starts_on,t.ends_on,s.timezone,
    now()<(t.ends_on+30)::timestamp AT TIME ZONE s.timezone AS term_available FROM meetings m
    JOIN terms t ON t.id=m.term_id JOIN schools s ON s.id=t.school_id JOIN places p ON p.id=m.place_id
    WHERE m.id=$1 AND t.school_id=$2 AND m.expires_at>now()
    AND NOT EXISTS(SELECT 1 FROM blocks b WHERE (b.blocker_id=$3 AND b.blocked_id=m.host_id) OR (b.blocked_id=$3 AND b.blocker_id=m.host_id))`,
          values,
        ),
      findMyAvailability: (values: unknown[]) =>
        client.query<{ slots: number[] }>(
          `SELECT a.slots FROM availability a JOIN terms t ON t.id=a.term_id JOIN schools s ON s.id=t.school_id
    WHERE a.user_id=$1 AND a.term_id=$2 AND now()<(t.ends_on+30)::timestamp AT TIME ZONE s.timezone`,
          values,
        ),
      hasBlockedMember: (values: unknown[]) =>
        client.query(
          `SELECT 1 FROM blocks b JOIN meeting_members mm ON mm.meeting_id=$2
    WHERE (b.blocker_id=$1 AND b.blocked_id=mm.user_id) OR (b.blocked_id=$1 AND b.blocker_id=mm.user_id) LIMIT 1`,
          values,
        ),
      listAcceptances: (values: unknown[]) =>
        client.query<{ user_id: string; member_no: number }>(
          `SELECT a.user_id,mm.member_no FROM proposal_acceptances a JOIN meeting_members mm ON mm.user_id=a.user_id AND mm.meeting_id=$2 WHERE a.proposal_id=$1 ORDER BY mm.member_no`,
          values,
        ),
      findPendingProposal: (values: unknown[]) =>
        client.query<ProposalRow>(
          "SELECT * FROM proposals WHERE meeting_id=$1 AND status='pending'",
          values,
        ),
      findMeeting: (values: unknown[]) =>
        client.query("SELECT * FROM meetings WHERE id=$1", values),
      cancelActiveProposals: (values: unknown[]) =>
        client.query(
          "UPDATE proposals SET status='cancelled' WHERE meeting_id=$1 AND status IN ('pending','accepted')",
          values,
        ),
      resetCoordination: (values: unknown[]) =>
        client.query(
          `UPDATE meetings SET state='undecided',confirmed_date=NULL,confirmed_slot=NULL,confirmation_source=NULL,
      expires_at=created_at+interval '90 days',version=version+1 WHERE id=$1 RETURNING id,version,state`,
          values,
        ),
      incrementVersion: (values: unknown[]) =>
        client.query(
          "UPDATE meetings SET version=version+1 WHERE id=$1 RETURNING id,version,state",
          values,
        ),
      createMeeting: (values: unknown[]) =>
        client.query(
          `INSERT INTO meetings(host_id,term_id,topic,type,place_id,capacity) VALUES($1,$2,$3,$4,$5,$6) RETURNING id`,
          values,
        ),
      addMember: (values: unknown[]) =>
        client.query(
          "INSERT INTO meeting_members(meeting_id,user_id,member_no) VALUES($1,$2,$3)",
          values,
        ),
      advanceMemberNumber: (values: unknown[]) =>
        client.query(
          "UPDATE meetings SET next_member_no=next_member_no+1,version=version+1 WHERE id=$1",
          values,
        ),
      removeMember: (values: unknown[]) =>
        client.query(
          "DELETE FROM meeting_members WHERE meeting_id=$1 AND user_id=$2",
          values,
        ),
      confirmSchedule: (values: unknown[]) =>
        client.query(
          `UPDATE meetings SET state='confirmed',confirmed_date=$2,confirmed_slot=$3,confirmation_source=$4,version=version+1,
    expires_at=least(created_at+interval '120 days',($2::date+30)::timestamp AT TIME ZONE $5) WHERE id=$1 RETURNING id,version,state`,
          values,
        ),
      createProposal: (values: unknown[]) =>
        client.query<ProposalRow>(
          "INSERT INTO proposals(meeting_id,proposed_date,proposed_slot) VALUES($1,$2,$3) RETURNING *",
          values,
        ),
      beginProposal: (values: unknown[]) =>
        client.query(
          "UPDATE meetings SET state='proposing',version=version+1 WHERE id=$1 RETURNING id,version",
          values,
        ),
      findProposal: (values: unknown[]) =>
        client.query<ProposalRow>(
          "SELECT * FROM proposals WHERE id=$1 AND meeting_id=$2",
          values,
        ),
      acceptProposal: (values: unknown[]) =>
        client.query(
          "INSERT INTO proposal_acceptances(proposal_id,user_id) VALUES($1,$2)",
          values,
        ),
      completeProposal: (values: unknown[]) =>
        client.query(
          "UPDATE proposals SET status='accepted' WHERE id=$1",
          values,
        ),
      transferHost: (values: unknown[]) =>
        client.query(
          `UPDATE meetings m SET host_id=$2,version=version+1 WHERE m.id=$1
    AND EXISTS(SELECT 1 FROM meeting_members mm WHERE mm.meeting_id=m.id AND mm.user_id=$2) RETURNING id,version,state`,
          values,
        ),
      deleteMeeting: (values: unknown[]) =>
        client.query(
          `WITH deleted AS (DELETE FROM meetings WHERE id=$1 RETURNING id)
    INSERT INTO deletion_outbox(entity_id) SELECT id FROM deleted RETURNING entity_id`,
          values,
        ),
      createComment: (values: unknown[]) =>
        client.query<CommentRow>(
          "INSERT INTO comments(meeting_id,author_id,author_member_no,body) VALUES($1,$2,$3,$4) RETURNING *",
          values,
        ),
      findComment: (values: unknown[]) =>
        client.query<CommentRow>(
          "SELECT * FROM comments WHERE meeting_id=$1 AND id=$2",
          values,
        ),
    },
    lists: {
      // 겹침 판정은 상세 조회의 intersection 규칙과 같다. 전원의 가능 시간이 나와 겹치면 앞 순위로 둔다.
      listVisibleMeetings: (values: unknown[]) =>
        client.query<MeetingListRow>(
          `WITH visible AS (
      SELECT m.id,m.created_at,m.state,ms.member_count,ms.is_member,
        CASE WHEN m.state='confirmed' THEN coalesce(m.confirmed_slot=ANY(mine.slots),false)
        ELSE EXISTS(SELECT 1 FROM meeting_members mm
          JOIN availability a ON a.user_id=mm.user_id AND a.term_id=m.term_id CROSS JOIN LATERAL unnest(a.slots) AS shared(slot)
          WHERE mm.meeting_id=m.id AND shared.slot=ANY(mine.slots)
          GROUP BY shared.slot HAVING count(DISTINCT mm.user_id)=ms.member_count) END AS is_overlapping
      FROM meetings m JOIN terms t ON t.id=m.term_id JOIN schools s ON s.id=t.school_id
      LEFT JOIN availability mine ON mine.user_id=$3 AND mine.term_id=m.term_id AND now()<(t.ends_on+30)::timestamp AT TIME ZONE s.timezone
      CROSS JOIN LATERAL (SELECT count(*)::integer AS member_count,coalesce(bool_or(mm.user_id=$3),false) AS is_member
        FROM meeting_members mm WHERE mm.meeting_id=m.id) ms
      WHERE t.school_id=$1 AND m.expires_at>now() AND ($2::text IS NULL OR m.type=$2)
      AND ($4::text='all' OR ms.is_member=($4='joined'))
      AND NOT EXISTS(SELECT 1 FROM blocks b WHERE (b.blocker_id=$3 AND b.blocked_id=m.host_id) OR (b.blocked_id=$3 AND b.blocker_id=m.host_id))
    ), ranked AS (
      SELECT *, (count(*) FILTER (WHERE state<>'confirmed') OVER ())::integer AS pending_count,
        CASE WHEN $4='unjoined' AND NOT is_overlapping THEN 1 ELSE 0 END AS cursor_rank FROM visible
    ), page AS (
      SELECT * FROM ranked WHERE $5::timestamptz IS NULL OR cursor_rank>$7::integer
        OR (cursor_rank=$7 AND (created_at,id)<($5::timestamptz,$6::uuid))
      ORDER BY cursor_rank,created_at DESC,id DESC LIMIT $8
    )
    SELECT m.id,m.topic,m.type,m.place_id,p.name AS place_name,m.capacity,m.state,m.confirmed_date,m.confirmed_slot,
      m.confirmation_source,m.expires_at,m.version,page.member_count,page.is_member,page.is_overlapping,page.cursor_rank,page.pending_count,
      EXISTS(SELECT 1 FROM blocks b JOIN meeting_members mm ON mm.meeting_id=m.id
        WHERE (b.blocker_id=$3 AND b.blocked_id=mm.user_id) OR (b.blocked_id=$3 AND b.blocker_id=mm.user_id)) AS has_conflict,
      to_char(m.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_at
    FROM page JOIN meetings m ON m.id=page.id JOIN places p ON p.id=m.place_id
    ORDER BY page.cursor_rank,m.created_at DESC,m.id DESC`,
          values,
        ),
      listComments: (values: unknown[]) =>
        client.query<CommentRow & { cursor_at: string }>(
          `SELECT *,to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_at FROM comments WHERE meeting_id=$1 AND ($2::timestamptz IS NULL OR (created_at,id)>($2::timestamptz,$3::uuid)) ORDER BY created_at,id LIMIT $4`,
          values,
        ),
      listBlockedUsers: (values: unknown[]) =>
        client.query(
          `SELECT b.blocked_id AS id,b.created_at,to_char(b.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_at,u.department,u.entry_year,u.interests FROM blocks b JOIN users u ON u.id=b.blocked_id
    WHERE b.blocker_id=$1 AND ($2::timestamptz IS NULL OR (b.created_at,b.blocked_id)>($2::timestamptz,$3::uuid)) ORDER BY b.created_at,b.blocked_id LIMIT $4`,
          values,
        ),
    },
    safety: {
      findVisibleUser: (values: unknown[]) =>
        client.query(
          `SELECT * FROM users u WHERE u.id=$1 AND u.school_id=$2
    AND ($4 OR NOT EXISTS(SELECT 1 FROM blocks b WHERE (b.blocker_id=$3 AND b.blocked_id=u.id) OR (b.blocked_id=$3 AND b.blocker_id=u.id)))`,
          values,
        ),
      createReport: (values: unknown[]) =>
        client.query(
          "INSERT INTO reports(reporter_id,target_user_id,target_meeting_id,reason) VALUES($1,$2,$3,$4) RETURNING id,status,created_at",
          values,
        ),
      findOwnReport: (values: unknown[]) =>
        client.query(
          "SELECT id,created_at FROM reports WHERE id=$1 AND reporter_id=$2 AND expires_at>now()",
          values,
        ),
      removeBlock: (values: unknown[]) =>
        client.query(
          "DELETE FROM blocks WHERE blocker_id=$1 AND blocked_id=$2",
          values,
        ),
      createBlock: (values: unknown[]) =>
        client.query(
          "INSERT INTO blocks(blocker_id,blocked_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
          values,
        ),
      listSharedMeetings: (values: unknown[]) =>
        client.query(
          `SELECT m.id,m.host_id FROM meetings m JOIN meeting_members a ON a.meeting_id=m.id AND a.user_id=$1
    JOIN meeting_members b ON b.meeting_id=m.id AND b.user_id=$2 ORDER BY m.id`,
          values,
        ),
      removeConflictingMember: (values: unknown[]) =>
        client.query(
          "DELETE FROM meeting_members WHERE meeting_id=$1 AND user_id=$2",
          values,
        ),
      findBlock: (values: unknown[]) =>
        client.query(
          "SELECT created_at FROM blocks WHERE blocker_id=$1 AND blocked_id=$2",
          values,
        ),
    },
  };
}

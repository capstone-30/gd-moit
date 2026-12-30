import type { DocumentRequirements } from "../../../shared/activity-documents";
import type { HostedMeetingSummary } from "../../../shared/contracts";
import { type HostedStage, hostedStages } from "../../../shared/hosted-stages";
import { shortScheduleLabel, weekdayName } from "./calendar";
import { CapacityDots } from "./client";
import { ActivityThumbnail } from "./hosted-activity-poster";
import { IconTile } from "./icons";
import { ListRow } from "./list-rows";

export const hostedMeetingPath = (id: string) => `/institutions/meetings/${id}`;

// 활동일을 달력 한 장처럼 보여 준다. 날짜는 같은 행의 글자로도 전달하므로 보조 기술에는 숨긴다.
export function DateTile({ date }: { date: string | null }) {
  return date ? (
    <span className="icon-tile date-tile" aria-hidden="true">
      <span>{weekdayName(date)}</span>
      <strong>{Number(date.slice(8))}</strong>
    </span>
  ) : (
    <IconTile name="clock" />
  );
}
export function StageBadge({ stage }: { stage: HostedStage }) {
  return (
    <span className="badge" data-done={stage !== "waiting" || undefined}>
      {hostedStages[stage]}
    </span>
  );
}
export function SubmissionDots({
  total,
  completed,
}: {
  total: number;
  completed: number;
}) {
  return (
    <CapacityDots
      capacity={total}
      memberCount={completed}
      label={`${total}명 중 ${completed}명 제출 완료`}
    />
  );
}
// 표와 좁은 화면의 행이 같은 기준으로 제출 현황을 표시한다. 아직 낼 수 없는 모임에는 0명을 적지 않는다.
export function submissionState(
  m: Pick<
    HostedMeetingSummary,
    "documentRequirements" | "submittedCount" | "stage" | "date"
  >,
  today?: string,
) {
  const required = m.documentRequirements;
  if (!required?.activity && !required?.expenses) return "none";
  if (m.submittedCount) return "open";
  if (m.stage === "unscheduled") return "before";
  if (m.stage === "upcoming")
    return !today || !m.date || m.date > today ? "before" : "open";
  return "open";
}
export function SubmissionSummary({
  meeting: m,
  today,
}: {
  meeting: HostedMeetingSummary;
  today?: string;
}) {
  if (!m.memberCount) return <span className="muted">참여자 없음</span>;
  const state = submissionState(m, today);
  if (state === "none") return <span className="muted">받는 서류 없음</span>;
  if (state === "before") return <span className="muted">활동 전</span>;
  return (
    <span className="submission-summary">
      <SubmissionDots total={m.memberCount} completed={m.submittedCount ?? 0} />
      <span aria-hidden="true">
        {m.submittedCount}/{m.memberCount}명
      </span>
    </span>
  );
}
export function DocumentBadges({
  requirements,
  documents,
}: {
  requirements: DocumentRequirements;
  documents: { activitySubmitted: boolean; expensesSubmitted: boolean } | null;
}) {
  const items = [
    requirements.activity && {
      label: "보고서",
      submitted: documents?.activitySubmitted,
    },
    requirements.expenses && {
      label: "내역서",
      submitted: documents?.expensesSubmitted,
    },
  ].filter((item) => item !== false);
  return (
    <span className="document-badges">
      {items.map(({ label, submitted }) => (
        <span className="badge" data-done={!submitted || undefined} key={label}>
          {label} {submitted ? "제출" : "미제출"}
        </span>
      ))}
    </span>
  );
}

// 좁은 화면에서 표 대신 쓰는 소속 모임 행
export function StaffMeetingRow({
  meeting: m,
  today,
  showProject = false,
}: {
  meeting: HostedMeetingSummary;
  today?: string;
  showProject?: boolean;
}) {
  return (
    <ListRow
      lead={
        showProject ? (
          <ActivityThumbnail type={m.activityType} />
        ) : (
          <DateTile date={m.date} />
        )
      }
      title={m.title}
      href={hostedMeetingPath(m.id)}
      detail={
        <>
          {showProject && (
            <>
              {m.projectTitle ?? "프로젝트 미지정"}
              <br />
            </>
          )}
          {m.date && m.slot
            ? shortScheduleLabel(m.date, m.slot)
            : "활동 일정 미정"}
          {m.place && ` · ${m.place}`}
        </>
      }
      status={
        <>
          {m.stage && <StageBadge stage={m.stage} />}
          {submissionState(m, today) === "open" && (
            <SubmissionSummary meeting={m} today={today} />
          )}
        </>
      }
    />
  );
}

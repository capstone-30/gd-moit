import type { ReactNode } from "react";
import type {
  HostedMeetingSummary,
  MeetingSummary,
} from "../../../shared/contracts";
import {
  type HostedActivityType,
  hostedActivities,
} from "../../../shared/hosted-activities";
import { meetingTypes } from "../../../shared/meeting-types";
import AppLink from "./app-link";
import { scheduleLabel } from "./calendar";
import { CapacityDots } from "./client";
import { Icon, IconTile } from "./icons";

export function ListPanel({
  title,
  count,
  action,
  footer,
  empty,
  children,
}: {
  title?: string;
  count?: number;
  // 제목 오른쪽에 두는 전체 보기 등의 조작
  action?: ReactNode;
  footer?: ReactNode;
  // 행이 없을 때 목록 대신 보여 줄 안내
  empty?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="list-panel" aria-label={title}>
      {title && (
        <div className="list-panel-heading">
          <h2>
            {title}
            {Boolean(count) && <span> {count}</span>}
          </h2>
          {action}
        </div>
      )}
      {empty ? (
        <p className="list-panel-empty">{empty}</p>
      ) : (
        <ul className="rows">{children}</ul>
      )}
      {footer && <div className="list-panel-footer">{footer}</div>}
    </section>
  );
}

export function ListRow({
  lead,
  title,
  href,
  linkLabel,
  detail,
  status,
  inactive,
}: {
  lead: ReactNode;
  title: string;
  href: string;
  linkLabel?: string;
  detail: ReactNode;
  status?: ReactNode;
  inactive?: boolean;
}) {
  return (
    <li className="row" data-inactive={inactive || undefined}>
      {lead}
      <div className="row-text">
        <h3>
          <AppLink className="row-link" href={href} aria-label={linkLabel}>
            {title}
          </AppLink>
        </h3>
        <p>{detail}</p>
      </div>
      {status && <div className="row-status">{status}</div>}
    </li>
  );
}

// 목록 응답에는 개설자 여부가 없으므로 누가 정해야 하는지 대신 현재 상태만 적는다.
export function coordinationLabel(
  m: Pick<MeetingSummary, "state" | "memberCount">,
) {
  return m.state === "proposing"
    ? "시간 조율 중"
    : m.memberCount < 2
      ? "참여자 모집 중"
      : "시간 미정";
}

// compact는 좁은 홈 목록에서 상태를 보조 문구로 옮겨 제목이 잘리지 않게 한다.
export function MeetingRow({
  meeting: m,
  managed = false,
  hasAvailability = false,
  compact = false,
}: {
  meeting: MeetingSummary;
  managed?: boolean;
  hasAvailability?: boolean;
  compact?: boolean;
}) {
  const nonOverlapping = hasAvailability && !m.overlapsMyAvailability;
  const inactive = !managed && (!m.canJoin || nonOverlapping);
  const seats = m.capacity - m.memberCount;
  return (
    <ListRow
      lead={<IconTile name={m.type} />}
      title={m.topic}
      href={managed ? `/meetings/manage/${m.id}` : `/meetings/${m.id}`}
      linkLabel={`${m.topic} ${managed ? "모임 관리" : "상세 보기"}${!managed && !m.canJoin ? " · 참여 불가" : !managed && nonOverlapping ? " · 내 가능 시간과 겹치지 않음" : ""}`}
      inactive={inactive}
      detail={
        !managed ? (
          `${meetingTypes[m.type]} · ${m.place.name}`
        ) : m.confirmation ? (
          <>
            {scheduleLabel(m.confirmation.date, m.confirmation.slot)}
            <br />
            {m.place.name}
          </>
        ) : compact ? (
          `${coordinationLabel(m)} · ${m.place.name}`
        ) : (
          `${m.place.name} · ${m.memberCount}/${m.capacity}명`
        )
      }
      status={
        !managed ? (
          <>
            <strong>
              {seats <= 0
                ? "모집 마감"
                : m.canJoin
                  ? `${seats}자리 남음`
                  : m.state === "proposing"
                    ? "시간 조율 중"
                    : "참여 불가"}
            </strong>
            <CapacityDots capacity={m.capacity} memberCount={m.memberCount} />
          </>
        ) : compact ? null : m.confirmation ? (
          <Icon name="right" size={20} />
        ) : (
          <span className="badge">{coordinationLabel(m)}</span>
        )
      }
    />
  );
}

export function ActivityThumbnail({ type }: { type?: HostedActivityType }) {
  const preview = type && hostedActivities[type].preview;
  return preview ? (
    <img
      className="row-poster"
      src={preview.small}
      alt=""
      width={48}
      height={60}
      loading="lazy"
      decoding="async"
    />
  ) : (
    <IconTile name="campus" />
  );
}
function submissionLabel(m: HostedMeetingSummary) {
  const required = m.documentRequirements;
  if (!required?.activity && !required?.expenses) return null;
  return m.documentsSubmitted ? "제출 완료" : "제출 전";
}

export function HostedMeetingRow({
  meeting: m,
  compact = false,
}: {
  meeting: HostedMeetingSummary;
  compact?: boolean;
}) {
  const submission = submissionLabel(m);
  const schedule =
    m.date && m.slot ? scheduleLabel(m.date, m.slot) : "활동 일정 미정";
  return (
    <ListRow
      lead={<ActivityThumbnail type={m.activityType} />}
      title={m.title}
      href={`/meetings/institution/${m.id}`}
      detail={
        <>
          {schedule}
          <br />
          {m.place ?? "장소 미정"}
          {compact && submission && <> · 서류 {submission}</>}
        </>
      }
      status={
        !compact &&
        submission && (
          <span className="badge" data-done={m.documentsSubmitted || undefined}>
            서류 {submission}
          </span>
        )
      }
    />
  );
}

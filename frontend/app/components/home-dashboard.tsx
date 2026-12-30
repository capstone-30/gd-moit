"use client";
import { type ReactNode, useRef, useState } from "react";
import type {
  Availability,
  Config,
  HostedMeetingSummary,
  MeetingSummary,
} from "../../../shared/contracts";
import { hostedActivities } from "../../../shared/hosted-activities";
import { meetingTypes } from "../../../shared/meeting-types";
import AppLink from "./app-link";
import { dateLabel, schoolDate } from "./calendar";
import { AvailabilityReminder, Heading, LoadFeedback } from "./client";
import { useAvailabilityContext, useHostedMeetings, useMeetings } from "./data";
import { Icon } from "./icons";
import { HostedMeetingRow, MeetingRow } from "./list-rows";
import { buildWeek, type WeekEvent } from "./week";
import { WeekTimetable } from "./week-timetable";

type ListState = {
  data?: { data: unknown[]; nextCursor?: string | null };
  error?: Error;
  loading: boolean;
  reload: () => void;
};

export function HomeMeetings({
  id,
  title,
  count = 0,
  href,
  state,
  items,
  empty,
}: {
  id: string;
  title: string;
  count?: number;
  href: string;
  state: ListState;
  items: ReactNode[];
  empty: ReactNode;
}) {
  return (
    <section
      className="home-meetings"
      aria-labelledby={id}
      aria-busy={state.loading}
    >
      <div className="home-section-heading">
        <h2 id={id}>
          {title}
          {count > 0 && <span> {count}</span>}
        </h2>
        <AppLink
          className="text-link"
          href={href}
          aria-label={`${title} 전체 보기`}
        >
          전체 보기
        </AppLink>
      </div>
      <LoadFeedback state={state} />
      {state.data &&
        (items.length ? (
          <ul className="rows">{items}</ul>
        ) : (
          <div className="home-empty">{empty}</div>
        ))}
    </section>
  );
}

export function weekEvents(
  meetings: MeetingSummary[],
  hosted: HostedMeetingSummary[],
): WeekEvent[] {
  return [
    ...meetings.flatMap((m) =>
      m.confirmation
        ? [
            {
              id: m.id,
              kind: "meeting" as const,
              title: m.topic,
              label: meetingTypes[m.type],
              place: m.place.name,
              href: `/meetings/manage/${m.id}`,
              date: m.confirmation.date,
              slot: m.confirmation.slot,
            },
          ]
        : [],
    ),
    ...hosted.flatMap((m) =>
      m.date && m.slot
        ? [
            {
              id: m.id,
              kind: "hosted" as const,
              title: m.title,
              label:
                m.activityType && m.activityType !== "general"
                  ? hostedActivities[m.activityType].label
                  : "대학 주관",
              place: m.place,
              href: `/meetings/institution/${m.id}`,
              date: m.date,
              slot: m.slot,
            },
          ]
        : [],
    ),
  ];
}

export function HomeWeek({
  today,
  term,
  times,
  events,
  status,
}: {
  today: string;
  term: Config["term"];
  times: Availability | null;
  events: WeekEvent[];
  // 모임 목록이 준비되지 않았으면 일정이 없는 주로 읽히지 않게 상태를 구분한다.
  status: "ready" | "loading" | "error";
}) {
  const [offset, setOffset] = useState(0);
  const title = useRef<HTMLHeadingElement>(null);
  const available = term && times?.registered ? times.slots : null;
  const registered = available !== null;
  const week = buildWeek({
    today,
    offset,
    term,
    available: available ?? [],
    events,
  });
  const first = week.days[0].date,
    last = week.days[week.days.length - 1].date;
  return (
    <section className="home-week" aria-labelledby="home-week-title">
      <div className="page-heading">
        <div>
          <h1 id="home-week-title" aria-live="polite" ref={title} tabIndex={-1}>
            {dateLabel(first)} –{" "}
            {first.slice(0, 7) === last.slice(0, 7)
              ? `${Number(last.slice(8))}일`
              : dateLabel(last)}
          </h1>
          <p className="lede">
            {status === "loading"
              ? "모임 일정을 불러오고 있어요"
              : status === "error"
                ? "모임을 불러오지 못해 빠진 일정이 있을 수 있어요"
                : `정해진 모임 ${week.eventCount}개${registered ? `, 비어 있는 시간 ${week.freeCount}교시` : ""}`}
          </p>
        </div>
        <div className="week-controls">
          <button
            type="button"
            className="button icon-button"
            aria-label="이전 주"
            onClick={() => setOffset(offset - 1)}
          >
            <Icon name="left" size={20} />
          </button>
          <button
            type="button"
            className="button icon-button"
            aria-label="다음 주"
            onClick={() => setOffset(offset + 1)}
          >
            <Icon name="right" size={20} />
          </button>
        </div>
      </div>
      {term && !registered && (
        <AvailabilityReminder>
          등록하면 비어 있는 시간을 시간표에서 바로 볼 수 있어요.
        </AvailabilityReminder>
      )}
      {week.rows.length > 0 ? (
        <WeekTimetable week={week} />
      ) : (
        <p className="home-empty">
          학기가 설정되면 가능 시간을 등록하고 시간표를 볼 수 있어요.
        </p>
      )}
      <div className="week-footer">
        {registered && (
          <AppLink className="text-link" href="/profile#availability">
            가능 시간 수정
          </AppLink>
        )}
        {/* 이동 버튼 옆에 두면 나타날 때 버튼이 밀리므로 시간표 아래에 둔다. */}
        {offset !== 0 && (
          <button
            type="button"
            className="text-link"
            onClick={() => {
              // 누른 버튼이 사라지므로 바뀐 날짜 제목으로 포커스를 옮긴다.
              setOffset(0);
              title.current?.focus();
            }}
          >
            {week.shifted ? "다가오는 주 보기" : "이번 주 보기"}
          </button>
        )}
      </div>
    </section>
  );
}

export default function HomeDashboard() {
  const context = useAvailabilityContext();
  const meetings = useMeetings({ membership: "joined", limit: 50 });
  const hosted = useHostedMeetings({ limit: 50 });
  const joined = meetings.data?.data ?? [],
    assigned = hosted.data?.data ?? [];
  const pending = joined.filter((m) => !m.confirmation);
  const lists = [meetings, hosted];
  return (
    <div className="home-dashboard">
      <div>
        {context.data ? (
          <HomeWeek
            today={schoolDate(context.data.c.school?.timezone ?? "UTC")}
            term={context.data.c.term}
            times={context.data.times}
            events={weekEvents(joined, assigned)}
            status={
              lists.some((state) => !state.data && state.error)
                ? "error"
                : lists.some((state) => !state.data)
                  ? "loading"
                  : "ready"
            }
          />
        ) : (
          <>
            <Heading title="이번 주 일정" />
            <LoadFeedback state={context} />
          </>
        )}
        {(meetings.data?.nextCursor || hosted.data?.nextCursor) && (
          <p className="help">
            최근 모임 50개까지만 표시해요.{" "}
            <AppLink className="text-link" href="/meetings/manage">
              모임 관리에서 모두 보기
            </AppLink>
          </p>
        )}
      </div>
      <div className="home-side">
        <HomeMeetings
          id="home-pending-title"
          title="시간을 정할 모임"
          count={meetings.data?.pendingCount}
          href="/meetings/manage"
          state={meetings}
          items={pending
            .slice(0, 3)
            .map((m) => <MeetingRow key={m.id} meeting={m} managed compact />)}
          empty={
            meetings.data?.pendingCount ? (
              <p>시간을 정할 모임은 전체 보기에서 확인하세요.</p>
            ) : joined.length ? (
              <p>참여한 모임의 시간이 모두 정해졌어요.</p>
            ) : (
              <>
                <p>아직 참여한 모임이 없어요. 첫 모임을 만나볼까요?</p>
                <div className="form-actions">
                  <AppLink className="button primary" href="/meetings">
                    모임 찾기
                  </AppLink>
                  <AppLink className="button" href="/meetings/new">
                    모임 열기
                  </AppLink>
                </div>
              </>
            )
          }
        />
        <HomeMeetings
          id="home-hosted-title"
          title="대학 주관 모임"
          href="/meetings/manage#hosted"
          state={hosted}
          items={assigned
            .slice(0, 2)
            .map((m) => <HostedMeetingRow key={m.id} meeting={m} compact />)}
          empty={<p>대학 담당자가 모임을 배정하면 여기에 표시돼요.</p>}
        />
      </div>
    </div>
  );
}

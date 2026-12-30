"use client";
import {
  type ReactNode,
  useEffect,
  useId,
  useState,
  useSyncExternalStore,
} from "react";
import type { HostedMeetingSummary } from "../../../shared/contracts";
import type { HostedStage } from "../../../shared/hosted-stages";
import AppLink from "./app-link";
import { scheduleLabel, schoolDate, shortScheduleLabel } from "./calendar";
import { LoadFeedback, PageButtons } from "./client";
import {
  useConfiguration,
  useHostedMeeting,
  useHostedMeetings,
  useRefreshHosted,
} from "./data";
import { NoticeDialog } from "./hosted-meetings";
import {
  DocumentBadges,
  hostedMeetingPath,
  StaffMeetingRow,
  StageBadge,
  SubmissionSummary,
} from "./hosted-status";

// 표와 제출 현황을 나란히 둘 수 있는 폭. hosted-staff.css의 두 열 배치와 같은 값을 쓴다.
const wideScreen = "(min-width: 60rem)";
function useWideScreen() {
  return useSyncExternalStore(
    (notify) => {
      const media = window.matchMedia(wideScreen);
      media.addEventListener("change", notify);
      return () => media.removeEventListener("change", notify);
    },
    () => window.matchMedia(wideScreen).matches,
    () => false,
  );
}

export function HostedMeetingTable({
  meetings,
  selectedId,
  panelId,
  today,
  showProject = false,
  onSelect,
}: {
  meetings: HostedMeetingSummary[];
  selectedId?: string;
  panelId: string;
  today?: string;
  showProject?: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <table className="meeting-table">
      <caption className="sr-only">
        모임을 고르면 참여자별 제출 현황을 옆에 표시합니다.
      </caption>
      <thead>
        <tr>
          <th scope="col">모임</th>
          <th scope="col">활동일</th>
          <th scope="col">장소</th>
          <th scope="col">서류 제출</th>
          <th scope="col">상태</th>
        </tr>
      </thead>
      <tbody>
        {meetings.map((m) => (
          // 키보드로는 첫 칸의 버튼을 누르며, 줄 전체 클릭은 마우스 편의를 위한 것이다.
          <tr
            key={m.id}
            data-selected={m.id === selectedId || undefined}
            onClick={() => onSelect(m.id)}
          >
            <th scope="row">
              <button
                type="button"
                aria-pressed={m.id === selectedId}
                aria-controls={panelId}
              >
                {m.title}
              </button>
              {showProject && (
                <span className="help">
                  {m.projectTitle ?? "프로젝트 미지정"}
                </span>
              )}
            </th>
            <td>
              {m.date && m.slot ? (
                shortScheduleLabel(m.date, m.slot)
              ) : (
                <span className="muted">미정</span>
              )}
            </td>
            <td>{m.place ?? <span className="muted">미정</span>}</td>
            <td>
              <SubmissionSummary meeting={m} today={today} />
            </td>
            <td>{m.stage && <StageBadge stage={m.stage} />}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function SubmissionPanel({
  id,
  meeting: m,
  today,
  onNotice,
}: {
  id: string;
  meeting: HostedMeetingSummary;
  today?: string;
  onNotice: () => void;
}) {
  const state = useHostedMeeting(m.id),
    detail = state.data?.data;
  const members = detail && "members" in detail ? detail.members : undefined;
  const required = detail?.documentRequirements;
  return (
    <section
      id={id}
      className="submission-panel"
      aria-label="고른 모임의 제출 현황"
      aria-busy={state.loading}
    >
      <div>
        <h2>{m.title}</h2>
        <p>
          {m.date && m.slot ? scheduleLabel(m.date, m.slot) : "활동 일정 미정"}
          <br />
          {m.place ?? "장소 미정"}
        </p>
      </div>
      <SubmissionSummary meeting={m} today={today} />
      <LoadFeedback state={state} />
      {members && required && (required.activity || required.expenses) && (
        <ul>
          {members.map((member) => (
            <li key={member.userId}>
              <strong>참여자 {member.memberNo}</strong>
              <DocumentBadges
                requirements={required}
                documents={member.documents}
              />
            </li>
          ))}
        </ul>
      )}
      <div className="submission-panel-actions">
        <button
          type="button"
          className="button"
          aria-haspopup="dialog"
          onClick={onNotice}
        >
          공지 쓰기
        </button>
        <AppLink className="button" href={hostedMeetingPath(m.id)}>
          모임 열기
        </AppLink>
      </div>
    </section>
  );
}

// 넓은 화면은 표에서 고른 모임의 제출 현황을 옆에 보여 주고, 좁은 화면은 모임 상세로 이동하는 행을 보여 준다.
export function MeetingBrowser({
  title,
  count,
  projectId,
  stage,
  resetVersion = 0,
  empty,
  onNoticePublished,
  children,
}: {
  title: string;
  count?: number;
  projectId?: string;
  stage?: HostedStage;
  resetVersion?: number;
  empty: ReactNode;
  onNoticePublished: (message: string) => void;
  children?: ReactNode;
}) {
  const state = useHostedMeetings({ projectId, stage, limit: 50 }),
    config = useConfiguration().data,
    refresh = useRefreshHosted(),
    wide = useWideScreen(),
    panelId = useId();
  const { reset } = state;
  useEffect(() => {
    if (resetVersion) reset();
  }, [resetVersion, reset]);
  const today = config && schoolDate(config.school?.timezone ?? "UTC");
  const [selectedId, setSelectedId] = useState<string>(),
    [noticeFor, setNoticeFor] = useState<HostedMeetingSummary | null>(null);
  const page = state.data;
  const meetings = page?.data ?? [];
  const selected =
    meetings.find((m) => m.id === selectedId) ??
    meetings.find((m) => m.stage === "waiting") ??
    meetings.at(0);
  return (
    <div className="staff-columns">
      <div>
        <section
          className="list-panel"
          aria-label={title}
          aria-busy={state.loading}
        >
          <div className="list-panel-heading">
            <h2>
              {title}
              {Boolean(count) && <span> {count}</span>}
            </h2>
            <button
              type="button"
              className="text-button"
              disabled={state.loading}
              onClick={refresh}
            >
              새로고침
            </button>
          </div>
          <LoadFeedback state={state} />
          {page &&
            (meetings.length === 0 ? (
              <div className="project-empty">{empty}</div>
            ) : wide ? (
              <HostedMeetingTable
                meetings={meetings}
                selectedId={selected?.id}
                panelId={panelId}
                today={today}
                showProject={!projectId}
                onSelect={setSelectedId}
              />
            ) : (
              <ul className="rows">
                {meetings.map((m) => (
                  <StaffMeetingRow
                    key={m.id}
                    meeting={m}
                    today={today}
                    showProject={!projectId}
                  />
                ))}
              </ul>
            ))}
          {page && (
            <div className="form-actions pagination">
              <PageButtons {...state} nextCursor={page.nextCursor} />
            </div>
          )}
        </section>
        {children}
      </div>
      {wide && selected && (
        <SubmissionPanel
          id={panelId}
          meeting={selected}
          today={today}
          onNotice={() => {
            onNoticePublished("");
            setNoticeFor(selected);
          }}
        />
      )}
      {noticeFor && (
        <NoticeDialog
          title="이 모임에 공지"
          selected={{ [noticeFor.id]: noticeFor.title }}
          onClose={() => setNoticeFor(null)}
          onPublished={() => {
            onNoticePublished(`‘${noticeFor.title}’에 공지를 게시했습니다.`);
            setNoticeFor(null);
            refresh();
          }}
        />
      )}
    </div>
  );
}

"use client";
import { type ReactNode, useState } from "react";
import type {
  HostedMeetingSummary,
  HostedOverview,
} from "../../../shared/contracts";
import {
  type HostedStage,
  noticeMeetingLimit,
} from "../../../shared/hosted-stages";
import AppLink from "../components/app-link";
import {
  dateLabel,
  daysBetween,
  schoolDate,
  weekdayName,
} from "../components/calendar";
import { Heading, LoadFeedback } from "../components/client";
import {
  useConfiguration,
  useFetchHostedOverview,
  useHostedOverview,
  useRefreshHosted,
} from "../components/data";
import { ActivityThumbnail } from "../components/hosted-activity-poster";
import { NoticeDialog } from "../components/hosted-meetings";
import {
  DateTile,
  hostedMeetingPath,
  SubmissionDots,
} from "../components/hosted-status";
import { IconTile } from "../components/icons";
import { ListPanel, ListRow } from "../components/list-rows";

type NoticeStage = Extract<HostedStage, "waiting" | "unscheduled">;
const notices: Record<NoticeStage, string> = {
  waiting: "서류 안내 공지",
  unscheduled: "일정 안내 공지",
};
const projectName = (m: HostedMeetingSummary) =>
  m.projectTitle ?? "프로젝트 미지정";

function StagePanel({
  stage,
  title,
  count,
  empty,
  onNotice,
  children,
}: {
  stage: HostedStage;
  title: string;
  count: number;
  empty: string;
  onNotice?: () => void;
  children: ReactNode;
}) {
  return (
    <ListPanel
      title={title}
      count={count}
      empty={!count && empty}
      action={
        count > 0 && (
          <AppLink
            className="text-link"
            href={`/institutions/meetings/all?stage=${stage}`}
            aria-label={`${title} 전체 보기`}
          >
            전체 보기
          </AppLink>
        )
      }
      footer={
        count > 0 &&
        onNotice && (
          <button
            type="button"
            className="button"
            aria-haspopup="dialog"
            onClick={onNotice}
          >
            {notices[stage as NoticeStage]} 쓰기
          </button>
        )
      }
    >
      {children}
    </ListPanel>
  );
}

export function StaffOverview({
  overview,
  today,
  onNotice,
}: {
  overview: HostedOverview;
  // 학교 정보를 불러오지 못하면 날짜와 지난 날수를 생략한다.
  today?: string;
  onNotice: (stage: NoticeStage) => void;
}) {
  const { stages, missingCount } = overview;
  const total = Object.values(stages).reduce((sum, count) => sum + count, 0);
  return (
    <div className="staff-page">
      <Heading
        title={
          missingCount ? (
            <>
              아직 서류를 안 낸 <br />
              참여자가 {missingCount}명 있어요
            </>
          ) : total ? (
            <>
              지금 챙길 <br />
              서류가 없어요
            </>
          ) : (
            <>
              첫 프로젝트를 <br />
              시작해 보세요
            </>
          )
        }
        description={[
          today && `${dateLabel(today)} ${weekdayName(today)}요일`,
          `운영 중인 모임 ${total}개`,
        ]
          .filter(Boolean)
          .join(" · ")}
      />
      {total === 0 ? (
        <div className="empty-state">
          <h2>아직 운영 중인 모임이 없어요</h2>
          <p>프로젝트를 만들고 학생을 모임에 배정해 보세요.</p>
          <div className="form-actions">
            <AppLink
              className="button primary"
              href="/institutions/projects/new"
            >
              새 프로젝트
            </AppLink>
            <AppLink className="button" href="/institutions/meetings">
              프로젝트 관리
            </AppLink>
          </div>
        </div>
      ) : (
        <div className="staff-columns staff-home">
          <div>
            <StagePanel
              stage="waiting"
              title="서류를 기다려요"
              count={stages.waiting}
              empty="서류를 기다리는 모임이 없어요."
              onNotice={() => onNotice("waiting")}
            >
              {overview.waiting.slice(0, 6).map((m) => (
                <ListRow
                  key={m.id}
                  lead={<ActivityThumbnail type={m.activityType} />}
                  title={m.title}
                  href={hostedMeetingPath(m.id)}
                  detail={
                    <>
                      <span>{projectName(m)}</span>
                      {today && m.date && (
                        <span>활동한 지 {daysBetween(m.date, today)}일</span>
                      )}
                    </>
                  }
                  status={
                    <>
                      <strong>
                        {m.memberCount - (m.submittedCount ?? 0)}명 남음
                      </strong>
                      <SubmissionDots
                        total={m.memberCount}
                        completed={m.submittedCount ?? 0}
                      />
                    </>
                  }
                />
              ))}
            </StagePanel>
          </div>
          <div>
            <StagePanel
              stage="unscheduled"
              title="일정을 안 정했어요"
              count={stages.unscheduled}
              empty="모든 모임이 활동 일정을 정했어요."
              onNotice={() => onNotice("unscheduled")}
            >
              {overview.unscheduled.slice(0, 4).map((m) => (
                <ListRow
                  key={m.id}
                  lead={<IconTile name="clock" />}
                  title={m.title}
                  href={hostedMeetingPath(m.id)}
                  detail={projectName(m)}
                />
              ))}
            </StagePanel>
            <StagePanel
              stage="upcoming"
              title="다가오는 활동"
              count={stages.upcoming}
              empty="앞으로 예정된 활동이 없어요."
            >
              {overview.upcoming.map((m) => (
                <ListRow
                  key={m.id}
                  lead={<DateTile date={m.date} />}
                  title={m.title}
                  href={hostedMeetingPath(m.id)}
                  detail={[
                    m.date &&
                      (m.date === today
                        ? "오늘"
                        : `${dateLabel(m.date)} ${weekdayName(m.date)}요일`),
                    m.slot && `${m.slot % 100}교시`,
                    m.place,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                />
              ))}
            </StagePanel>
          </div>
        </div>
      )}
    </div>
  );
}

export function noticeDraft(overview: HostedOverview, stage: NoticeStage) {
  const targets = overview[stage];
  if (!targets.length) return null;
  return {
    stage,
    selected: Object.fromEntries(targets.map((m) => [m.id, m.title])),
    count: targets.length,
    limited: overview.stages[stage] > targets.length,
  };
}

export default function InstitutionHome() {
  const state = useHostedOverview(),
    config = useConfiguration().data,
    refresh = useRefreshHosted(),
    fetchOverview = useFetchHostedOverview();
  const [notice, setNotice] = useState<ReturnType<typeof noticeDraft>>(null),
    [message, setMessage] = useState("");
  const overview = state.data;
  // 작성 중인 공지는 그대로 두고 대상 모임만 최신 현황으로 바꾼다.
  async function retarget(stage: NoticeStage) {
    const next = noticeDraft(await fetchOverview(), stage);
    if (!next) return "대상 모임이 남아 있지 않아 게시할 수 없습니다.";
    setNotice(next);
    return "대상 모임이 바뀌어 게시하지 않았습니다. 바뀐 대상을 확인하고 다시 게시해주세요.";
  }
  return (
    <>
      {!overview && <h1 className="sr-only">대학 담당자 홈</h1>}
      <LoadFeedback state={state} />
      <p className="feedback success-message" role="status">
        {message}
      </p>
      {overview && (
        <StaffOverview
          overview={overview}
          today={config && schoolDate(config.school?.timezone ?? "UTC")}
          onNotice={(next) => {
            setMessage("");
            setNotice(noticeDraft(overview, next));
          }}
        />
      )}
      {notice && (
        <NoticeDialog
          title={notices[notice.stage]}
          selected={notice.selected}
          note={
            notice.limited
              ? `공지는 한 번에 ${noticeMeetingLimit}개 모임까지 보낼 수 있어요. 나머지 모임에는 따로 보내 주세요.`
              : undefined
          }
          stage={notice.stage}
          onTargetsMissing={() => retarget(notice.stage)}
          onClose={() => setNotice(null)}
          onPublished={() => {
            setNotice(null);
            setMessage(`모임 ${notice.count}개에 공지를 게시했습니다.`);
            refresh();
          }}
        />
      )}
    </>
  );
}

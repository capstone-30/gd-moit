"use client";
import { type ReactNode, useState } from "react";
import {
  type DocumentRequirements,
  documentsComplete,
} from "../../../shared/activity-documents";
import { formatTimestamp, scheduleLabel, schoolDate } from "./calendar";
import { Heading, LoadFeedback, PageBackLink } from "./client";
import { useConfiguration, useHostedMeeting, useRefreshHosted } from "./data";
import { Form } from "./form";
import {
  type Documents,
  DocumentView,
  NoticeDialog,
  Notices,
  ReferencePoster,
} from "./hosted-meetings";
import { projectPath } from "./hosted-projects";
import { DocumentBadges, SubmissionDots } from "./hosted-status";
import { Icon } from "./icons";
import Popup from "./popup";
import { rpc } from "./trpc";

export type Member = {
  userId: string;
  memberNo: number;
  documents: Documents | null;
};

export function submissionHeadline({
  date,
  today,
  requirements,
  members,
}: {
  date: string | null;
  today?: string;
  requirements: DocumentRequirements;
  members: Member[];
}): { title: string; help?: string } {
  const total = members.length,
    completed = members.filter((m) =>
      documentsComplete(requirements, m.documents),
    ).length;
  if (!total) return { title: "지금은 참여자가 없어요" };
  if (!requirements.activity && !requirements.expenses)
    return {
      title: "지금 받는 서류가 없어요",
      help: "공지를 쓸 때 제출 서류를 정할 수 있어요.",
    };
  if (!date)
    return {
      title: "아직 활동 일정을 안 정했어요",
      help: "학생이 일정을 정하면 활동일부터 서류를 낼 수 있어요.",
    };
  if (completed === total) return { title: `${total}명 모두 서류를 다 냈어요` };
  if (completed)
    return { title: `${total}명 중 ${completed}명이 서류를 다 냈어요` };
  if (!today) return { title: "서류 제출 현황" };
  return date > today
    ? {
        title: "활동을 앞두고 있어요",
        help: "활동일부터 서류를 낼 수 있어요.",
      }
    : { title: "아직 서류를 다 낸 참여자가 없어요" };
}

// 제출 요구가 바뀌거나 없어져도 이미 낸 서류는 열람할 수 있다.
export function SubmissionList({
  meetingId,
  requirements,
  members,
  timezone,
}: {
  meetingId: string;
  requirements: DocumentRequirements;
  members: Member[];
  timezone: string;
}) {
  return (
    <ul className="rows submission-rows">
      {members.map((m) => {
        const content = (
          <>
            <span className="icon-tile" aria-hidden="true">
              {m.memberNo}
            </span>
            <span className="row-text">
              <strong>참여자 {m.memberNo}</strong>
              <span>
                {m.documents
                  ? `${formatTimestamp(m.documents.updatedAt, timezone)} 제출`
                  : "아직 낸 서류가 없어요"}
              </span>
            </span>
            <DocumentBadges
              requirements={requirements}
              documents={m.documents}
            />
          </>
        );
        return (
          <li key={m.userId}>
            {m.documents ? (
              <Popup
                title={`참여자 ${m.memberNo}의 제출 서류`}
                triggerClassName="row row-button"
                trigger={
                  <>
                    {content}
                    <Icon name="right" size={20} />
                  </>
                }
              >
                <DocumentView
                  expanded
                  timezone={timezone}
                  meetingId={meetingId}
                  userId={m.userId}
                  documents={m.documents}
                />
              </Popup>
            ) : (
              <div className="row" data-inactive>
                {content}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function HostedMeetingManager({ id }: { id: string }) {
  const state = useHostedMeeting(id),
    config = useConfiguration().data,
    refresh = useRefreshHosted();
  const [composing, setComposing] = useState(false),
    [message, setMessage] = useState("");
  const m = state.data?.data,
    members: Member[] = (m && "members" in m && m.members) || [],
    schoolTimezone = config?.school?.timezone,
    timezone = schoolTimezone ?? "UTC";
  const headline =
    m &&
    submissionHeadline({
      date: m.date,
      today: schoolTimezone && schoolDate(schoolTimezone),
      requirements: m.documentRequirements,
      members,
    });
  const backHref = m?.projectId
    ? projectPath(m.projectId)
    : "/institutions/meetings";
  const submitted = (key: "activitySubmitted" | "expensesSubmitted") =>
    members.filter((member) => member.documents?.[key]).length;
  const facts: [string, ReactNode][] = m
    ? [
        ["프로젝트", m.projectTitle ?? "프로젝트 미지정"],
        ["활동일", m.date && m.slot ? scheduleLabel(m.date, m.slot) : "미정"],
        ["장소", m.place ?? "미정"],
        ["참여 인원", `${m.memberCount}/${m.capacity}명`],
      ]
    : [];
  if (m && schoolTimezone)
    facts.push([
      "자료 보관",
      `${formatTimestamp(m.expiresAt, schoolTimezone)}까지`,
    ]);
  return (
    <div className="staff-page">
      <PageBackLink href={backHref}>
        {m?.projectId ? "프로젝트로 돌아가기" : "프로젝트 관리로 돌아가기"}
      </PageBackLink>
      <LoadFeedback state={state} />
      {m && headline && (
        <>
          <Heading
            title={m.title}
            description={`${m.date && m.slot ? scheduleLabel(m.date, m.slot) : "활동 일정 미정"} · ${m.place ?? "장소 미정"}`}
          />
          {message && (
            <p className="feedback success-message" role="status">
              {message}
            </p>
          )}
          <div className="staff-columns">
            <section className="list-panel submission-overview">
              <div className="submission-headline">
                <h2>{headline.title}</h2>
                {headline.help && <p>{headline.help}</p>}
                {(m.documentRequirements.activity ||
                  m.documentRequirements.expenses) &&
                  members.length > 0 && (
                    <p>
                      <SubmissionDots
                        total={members.length}
                        completed={
                          members.filter((member) =>
                            documentsComplete(
                              m.documentRequirements,
                              member.documents,
                            ),
                          ).length
                        }
                      />
                      {[
                        m.documentRequirements.activity &&
                          `활동 보고서 ${submitted("activitySubmitted")}명`,
                        m.documentRequirements.expenses &&
                          `활동비 내역서 ${submitted("expensesSubmitted")}명`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
              </div>
              <SubmissionList
                meetingId={id}
                requirements={m.documentRequirements}
                members={members}
                timezone={timezone}
              />
              <div className="list-panel-footer">
                <button
                  type="button"
                  className="button primary"
                  aria-haspopup="dialog"
                  onClick={() => {
                    setMessage("");
                    setComposing(true);
                  }}
                >
                  이 모임에 공지 쓰기
                </button>
              </div>
            </section>
            <div>
              <Notices
                timezone={timezone}
                id={id}
                empty="이 모임에 게시한 공지가 없어요."
              />
              <section className="list-panel" aria-label="모임 정보">
                <div className="list-panel-heading">
                  <h2>모임 정보</h2>
                </div>
                <dl className="staff-facts">
                  {facts.map(([term, value]) => (
                    <div key={term}>
                      <dt>{term}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
                <ReferencePoster
                  type={m.activityType}
                  triggerClassName="text-button"
                />
              </section>
              <DeleteHostedMeeting id={id} returnTo={backHref} />
            </div>
          </div>
          {composing && (
            <NoticeDialog
              title="이 모임에 공지"
              selected={{ [id]: m.title }}
              onClose={() => setComposing(false)}
              onPublished={() => {
                setComposing(false);
                setMessage("공지를 게시했습니다.");
                refresh();
              }}
            />
          )}
        </>
      )}
    </div>
  );
}

function DeleteHostedMeeting({
  id,
  returnTo,
}: {
  id: string;
  returnTo: string;
}) {
  return (
    <Popup
      className="delete-meeting"
      title="주관 모임 삭제"
      trigger="모임 삭제"
      triggerClassName="text-button"
    >
      <Form
        danger
        label="주관 모임·전체 서류 삭제"
        submit={async () => {
          await rpc.hostedMeetings.close.mutate({ meetingId: id });
          return returnTo;
        }}
      >
        <label className="check-line">
          <input type="checkbox" name="confirm" required />
          모임과 모든 참여·공지·제출 서류를 함께 삭제합니다. 삭제 후 되돌릴 수
          없습니다.
        </label>
      </Form>
    </Popup>
  );
}

"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  Config,
  Meeting,
  MeetingActions,
  MeetingRef,
  MeetingSummary,
} from "../../../shared/contracts";
import { meetingTypes } from "../../../shared/meeting-types";
import { slotLabel } from "../../../shared/slots";
import AppLink from "./app-link";

import { dateRange, formatTimestamp } from "./calendar";
import {
  AvailabilityReminder,
  Heading,
  LoadFeedback,
  Loading,
  PageBackLink,
  PageButtons,
  ProfileText,
} from "./client";
import { CommonTimes } from "./common-times";
import {
  buildCandidateSuggestions,
  declineHints,
  upcomingDateForSlot,
} from "./coordination-suggestions";
import { loadAccountContext, useData, usePaginatedData } from "./data";
import { DateSlotFields } from "./date-slot-fields";
import { Form } from "./form";
import Popup from "./popup";
import { rpc } from "./trpc";
import { WritingAssistant } from "./writing-assistant";
export default function MeetingPage({
  id,
  managed = false,
}: {
  id: string;
  managed?: boolean;
}) {
  const listPath = managed ? "/meetings/manage" : "/meetings";

  const load = useCallback(
    async (signal: AbortSignal) => {
      const [meeting, context] = await Promise.all([
        rpc.meetings.detail.query({ meetingId: id }, { signal }),
        loadAccountContext(signal),
      ]);
      // 참여 전·후 모두 모임 학기의 내 가능 시간 등록 여부를 확인해 미등록 안내를 표시한다. 조회 실패는 안내만 생략한다.
      const times = await rpc.availability.byTerm
        .query({ termId: meeting.data.termId }, { signal })
        .catch(() => null);
      return {
        ...context,
        m: meeting.data,
        version: meeting.etag,
        actions: meeting.actions,
        times,
      };
    },
    [id],
  );
  const state = useData(load),
    d = state.data;
  useEffect(() => {
    if (d && d.m.isMember !== managed)
      window.location.replace(
        d.m.isMember
          ? `/meetings/manage/${encodeURIComponent(id)}`
          : `/meetings/${encodeURIComponent(id)}`,
      );
  }, [d, managed, id]);
  // 위임·철회처럼 팝업 안의 조작이 끝나면 결과를 알리고, 팝업이 닫힌 뒤 안내로 포커스를 옮긴다.
  // 안내는 그때의 모임 버전에서만 보여, 이후 확정·참여 변경 등으로 상황이 바뀌면 숨긴다.
  const [notice, setNotice] = useState<{
      text: string;
      key: number;
      version?: number;
      showDeclineHints?: boolean;
    } | null>(null),
    noticeRef = useRef<HTMLParagraphElement>(null),
    focusNotice = useRef(false);
  const [picked, setPicked] = useState<{
    date: string;
    slot: number | string;
  }>({ date: "", slot: "" });
  const [commentDraft, setCommentDraft] = useState("");
  const commentInputRef = useRef<HTMLTextAreaElement>(null);
  function announce(text: string, showDeclineHints = false) {
    focusNotice.current = true;
    setNotice({ text, key: Date.now(), showDeclineHints });
  }
  function applyCommentDraft(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    setCommentDraft((current) =>
      current.trim() ? `${current.trim()}\n\n${trimmed}` : trimmed,
    );
    requestAnimationFrame(() => {
      commentInputRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
      commentInputRef.current?.focus();
    });
  }
  const meetingId = d?.m.id,
    meetingState = d?.m.state;
  useEffect(() => {
    void meetingId;
    void meetingState;
    setPicked({ date: "", slot: "" });
  }, [meetingId, meetingState]);
  const coordinationRange =
    d?.c.school && d.m.term
      ? dateRange(d.c.school.timezone, d.m.term.startsOn, d.m.term.endsOn)
      : null;
  const canPickFromTable =
    Boolean(d) &&
    d?.me.id === d?.m.hostId &&
    d?.m.state === "undecided" &&
    (d?.m.memberCount ?? 0) >= 2 &&
    Boolean(
      coordinationRange && coordinationRange.min <= coordinationRange.max,
    );
  function pickSlotFromTable(slot: number) {
    if (!coordinationRange) return;
    const date = upcomingDateForSlot(coordinationRange, slot) ?? "";
    setPicked({ date, slot });
    const target = document.getElementById("meeting-date");
    target?.scrollIntoView({ behavior: "smooth", block: "center" });
    target?.focus();
  }
  useEffect(() => {
    if (
      !focusNotice.current ||
      !noticeRef.current ||
      !d ||
      document.querySelector("dialog[open]")
    )
      return;
    focusNotice.current = false;
    noticeRef.current.focus();
    const version = d.m.version;
    setNotice((current) => current && { ...current, version });
  });
  const actions = d?.actions ?? {};
  const shownNotice =
    notice && (notice.version === undefined || notice.version === d?.m.version)
      ? notice
      : null;
  if (d && d.m.isMember !== managed) return <Loading />;
  // 참여 패널의 가능 시간 등록 안내는 지금 참여할 수 있을 때만 띄운다. 정원·조율·확정 시간 때문에 막힌 경우는 JoinGuidance가 다음 행동을 안내한다.
  return (
    <>
      <PageBackLink href={listPath}>
        {managed ? "모임 관리로 돌아가기" : "모임 찾기로 돌아가기"}
      </PageBackLink>
      <LoadFeedback state={state} />
      {d && (
        <>
          <Heading
            title={d.m.topic}
            description={`${d.m.place.name} · ${d.m.memberCount}/${d.m.capacity}명`}
          >
            <div className="page-heading-actions">
              <span className="badge">{meetingTypes[d.m.type]}</span>
              <button
                type="button"
                className="text-button"
                onClick={state.reload}
                disabled={state.loading}
              >
                모임 새로고침
              </button>
            </div>
          </Heading>
          {actions.comments &&
            actions.addComment &&
            d.m.type === "reflection" && (
              <Comments
                timezone={d.c.school?.timezone ?? "UTC"}
                read={actions.comments}
                post={actions.addComment}
                reflection
                draft={commentDraft}
                onDraftChange={setCommentDraft}
                inputRef={commentInputRef}
              />
            )}
          <section
            className={`time-banner ${d.m.state === "confirmed" ? "confirmed" : ""}`}
          >
            <span>
              {d.m.state === "confirmed"
                ? "✓ 확정된 시간"
                : d.m.state === "proposing"
                  ? "시간 제안 조율 중"
                  : "시간 미정"}
            </span>
            <h2>
              {d.m.confirmation
                ? `${d.m.confirmation.date} · ${slotLabel(d.m.confirmation.slot)}`
                : d.m.memberCount < 2
                  ? "함께할 참여자를 기다려요"
                  : "함께 시간을 맞춰요"}
            </h2>
            <p>
              보관 만료:{" "}
              {formatTimestamp(d.m.expiresAt, d.c.school?.timezone ?? "UTC")}.
              만료 시 모임·코멘트가 삭제됩니다.
            </p>
          </section>
          {shownNotice && (
            <div className="meeting-notice-wrap">
              <p
                key={shownNotice.key}
                ref={noticeRef}
                tabIndex={-1}
                className="feedback success-message meeting-notice"
                role="status"
              >
                {shownNotice.text}
              </p>
              {shownNotice.showDeclineHints && actions.addComment && (
                <div className="hint-chips-block">
                  <p className="help">
                    괜찮은 시간대를 한 줄 남기면 다시 맞추기 쉬워요.
                  </p>
                  <div className="hint-chips">
                    {declineHints.map((hint) => (
                      <button
                        key={hint}
                        type="button"
                        className="hint-chip"
                        onClick={() => applyCommentDraft(hint)}
                      >
                        {hint}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
          <div className="detail-grid">
            <div>
              <section className="detail-section vertical-card">
                <h2>참여자</h2>
                <ul className="members">
                  {d.m.members.map((member) => (
                    <li key={member.userId}>
                      <Participant
                        member={member}
                        me={d.me.id}
                        host={d.me.id === d.m.hostId}
                        actions={actions}
                        listPath={listPath}
                        version={d.version}
                        reload={state.reload}
                        onNotice={announce}
                      />
                    </li>
                  ))}
                </ul>
              </section>
              {d.m.isMember && (
                <>
                  {d.m.term && d.times && !d.times.registered && (
                    <AvailabilityReminder>
                      가능 시간을 등록해야 참여자와 함께 가능한 시간을 맞출 수
                      있어요.
                    </AvailabilityReminder>
                  )}
                  <CommonTimes
                    termSlots={d.m.term?.slots}
                    slots={d.m.intersectionSlots}
                    nearIntersection={d.m.nearIntersection}
                    confirmed={d.m.state === "confirmed"}
                    onSlotPick={
                      canPickFromTable ? pickSlotFromTable : undefined
                    }
                    pickedSlot={picked.slot ? Number(picked.slot) : null}
                  />
                  <Coordination
                    m={d.m}
                    c={d.c}
                    version={d.version}
                    actions={actions}
                    host={d.me.id === d.m.hostId}
                    reload={state.reload}
                    onNotice={announce}
                    picked={picked}
                    onPick={setPicked}
                  />
                  {actions.writingDraft && (
                    <WritingAssistant
                      key={d.m.id}
                      action={actions.writingDraft}
                      topic={d.m.topic}
                      type={meetingTypes[d.m.type]}
                      reflection={d.m.type === "reflection"}
                      onApplyDraft={
                        actions.addComment ? applyCommentDraft : undefined
                      }
                    />
                  )}
                  {actions.comments &&
                    actions.addComment &&
                    d.m.type !== "reflection" && (
                      <Comments
                        timezone={d.c.school?.timezone ?? "UTC"}
                        read={actions.comments}
                        post={actions.addComment}
                        draft={commentDraft}
                        onDraftChange={setCommentDraft}
                        inputRef={commentInputRef}
                      />
                    )}
                </>
              )}
            </div>
            <aside
              className={`action-panel vertical-card${d.m.isMember ? " member-actions" : ""}`}
            >
              <h2>{d.m.isMember ? "참여 중인 모임" : "이 모임에 함께하기"}</h2>
              {d.m.canJoin && d.times && !d.times.registered && (
                <AvailabilityReminder>
                  참여 전에 등록해야 참여자와 함께 가능한 시간을 계산할 수
                  있어요.
                </AvailabilityReminder>
              )}
              {d.m.isMember ? (
                <>
                  <p>시간 조율과 참여자 코멘트에서 모임을 이어가세요.</p>
                  {actions.close && (
                    <HostActions
                      close={actions.close}
                      canDelegate={d.m.memberCount > 1}
                    />
                  )}
                  {actions.leave && (
                    <Popup title="모임 나가기" triggerClassName="button danger">
                      <Form
                        danger
                        label="모임 나가기"
                        submit={async () => {
                          await rpc.meetings.leave.mutate(actions.leave!);
                          return listPath;
                        }}
                      >
                        <label className="check-line">
                          <input type="checkbox" required />
                          나가면 조율 중인 제안이 취소될 수 있음을 확인했습니다.
                        </label>
                      </Form>
                    </Popup>
                  )}
                </>
              ) : actions.join ? (
                <Form
                  label="바로 참여하기"
                  submit={async () => {
                    await rpc.meetings.join.mutate(actions.join!);
                    return `/meetings/manage/${id}`;
                  }}
                >
                  <JoinGuidance meeting={d.m} />
                </Form>
              ) : (
                <JoinGuidance meeting={d.m} />
              )}
              <p className="help">
                개별 가능 시간과 이메일은 공개하지 않습니다. 코멘트는 참여자만
                볼 수 있습니다.
              </p>
              {actions.report && (
                <Popup title="모임 신고">
                  <Report type="meeting" id={id} />
                </Popup>
              )}
            </aside>
          </div>
        </>
      )}
    </>
  );
}
// 개설자는 나가기 대신 참여자 목록에서 위임하거나 모임을 닫는다(삭제, 종료 상태 없음).
function HostActions({
  close,
  canDelegate,
}: {
  close: MeetingRef;
  canDelegate: boolean;
}) {
  return (
    <>
      <p className="help">
        {canDelegate
          ? "개설자는 바로 나갈 수 없어요. 참여자를 눌러 개설자를 위임하면 나갈 수 있어요."
          : "다른 참여자가 들어오면 개설자를 위임할 수 있어요."}
      </p>
      <Popup title="모임 닫기" triggerClassName="button danger">
        <Form
          danger
          label="모임 닫기"
          submit={async () => {
            await rpc.meetings.close.mutate(close);
            return "/meetings/manage";
          }}
        >
          <p>모임을 닫으면 모든 참여자에게서 모임이 사라집니다.</p>
          <label className="check-line">
            <input type="checkbox" required />
            모임과 참여자·시간 제안·코멘트를 모두 삭제합니다. 되돌릴 수
            없습니다.
          </label>
        </Form>
      </Popup>
    </>
  );
}
export function JoinGuidance({ meeting: m }: { meeting: MeetingSummary }) {
  if (m.canJoin)
    return (
      <p>
        {m.state === "confirmed"
          ? "위 확정 일정을 확인하고 참여해주세요."
          : "승인 없이 바로 참여해요. 참여 후 함께 시간을 맞출 수 있어요."}
      </p>
    );
  if (m.memberCount >= m.capacity)
    return (
      <>
        <p>정원이 모두 찼어요.</p>
        <AppLink className="text-link" href="/meetings">
          다른 모임 찾기
        </AppLink>
      </>
    );
  if (m.state === "proposing")
    return (
      <>
        <p>참여자들이 제안된 시간을 조율하고 있어 지금은 참여할 수 없어요.</p>
        <AppLink className="text-link" href="/meetings">
          다른 모임 찾기
        </AppLink>
      </>
    );
  if (m.state === "confirmed" && !m.overlapsMyAvailability)
    return (
      <>
        <p>확정된 시간이 내 가능 시간에 포함되어야 참여할 수 있어요.</p>
        <AppLink className="text-link" href="/profile#availability">
          가능 시간 확인·수정
        </AppLink>
      </>
    );
  return (
    <>
      <p>지금은 참여할 수 없는 모임이에요.</p>
      <AppLink className="text-link" href="/meetings">
        다른 모임 찾기
      </AppLink>
    </>
  );
}
export function Coordination({
  m,
  c,
  version,
  actions,
  host,
  reload,
  onNotice,
  picked: controlledPicked,
  onPick,
}: {
  m: Meeting;
  c: Config;
  version?: string;
  actions: MeetingActions;
  host: boolean;
  reload: () => void;
  onNotice: (text: string, showDeclineHints?: boolean) => void;
  picked?: { date: string; slot: number | string };
  onPick?: (next: { date: string; slot: number | string }) => void;
}) {
  const [localPicked, setLocalPicked] = useState<{
    date: string;
    slot: number | string;
  }>({ date: "", slot: "" });
  const picked = controlledPicked ?? localPicked,
    setPicked = onPick ?? setLocalPicked;
  const slots = m.term
    ? m.term.slots.filter(
        (s) =>
          !m.intersectionSlots?.length || m.intersectionSlots.includes(s.slot),
      )
    : [];
  const range =
    c.school && m.term
      ? dateRange(c.school.timezone, m.term.startsOn, m.term.endsOn)
      : null;
  if (m.proposal) {
    const acceptedCount = m.proposal.acceptedMemberNos.length;
    const remainingCount = Math.max(0, m.memberCount - acceptedCount);
    return (
      <section className="detail-section vertical-card">
        <h2>제안된 시간</h2>
        <p>
          {m.proposal.date} · {slotLabel(m.proposal.slot)}
        </p>
        <p className="help">
          현재 참여자 전원 수락 시 확정됩니다. 수락 중에는 새 참여를 받지
          않습니다. 다른 시간을 맞추고 싶으면 참여자가 알리거나 개설자가 제안을
          철회해 시간 미정으로 돌아갈 수 있습니다.
        </p>
        <p>
          진행 현황: {acceptedCount}/{m.memberCount}명 수락
          {remainingCount > 0 ? ` · ${remainingCount}명 확인 중` : ""}
          {m.proposal.myAccepted ? " · 나는 수락함" : ""}
        </p>
        <Form
          label={m.proposal.myAccepted ? "이미 수락했습니다" : "이 시간 수락"}
          disabled={!actions.accept}
          onConflict={reload}
          submit={async () => {
            if (!actions.accept) return;
            await rpc.meetings.accept.mutate({
              ...actions.accept,
              expectedVersion: version,
            });
            reload();
          }}
        >
          <p className="help">수락은 학기 가능 시간을 바꾸지 않습니다.</p>
        </Form>
        {actions.withdraw && (
          <Popup title="제안 철회">
            <Form
              danger
              label="제안 철회"
              onConflict={reload}
              submit={async () => {
                await rpc.meetings.withdraw.mutate({
                  ...actions.withdraw!,
                  expectedVersion: version,
                });
                onNotice(
                  "제안을 철회했어요. 시간 미정으로 돌아갔으니 다시 시간을 맞춰주세요.",
                );
                reload();
              }}
            >
              <label className="check-line">
                <input type="checkbox" required />이 제안과 지금까지의 수락을
                취소하고 시간 미정으로 돌아갑니다.
              </label>
            </Form>
          </Popup>
        )}
        {actions.reject && (
          <Popup title="이 시간은 어려워요" triggerClassName="button">
            <Form
              secondary
              label="이 시간은 어려워요"
              onConflict={reload}
              submit={async () => {
                await rpc.meetings.reject.mutate({
                  ...actions.reject!,
                  expectedVersion: version,
                });
                onNotice(
                  "어렵다고 알렸어요. 기존 수락을 취소하고 시간 미정으로 돌아갔습니다.",
                  true,
                );
                reload();
              }}
            >
              <p className="help">
                부담 갖지 말고 알려주세요. 다시 조율한 뒤 코멘트로 괜찮은
                시간대를 남길 수 있어요.
              </p>
              <label className="check-line">
                <input type="checkbox" required />이 제안과 모든 참여자의 기존
                수락을 취소하고 다시 시간을 맞춥니다.
              </label>
            </Form>
          </Popup>
        )}
      </section>
    );
  }
  if (actions.cancelConfirmation)
    return (
      <section className="detail-section vertical-card">
        <h2>일정 재조율</h2>
        <Popup title="확정 일정 취소" triggerClassName="button danger">
          <Form
            danger
            label="일정 취소하고 다시 조율"
            onConflict={reload}
            submit={async () => {
              await rpc.meetings.cancelConfirmation.mutate({
                ...actions.cancelConfirmation!,
                expectedVersion: version,
              });
              onNotice(
                "확정 일정을 취소했어요. 기존 수락은 적용되지 않으며 다시 시간을 맞춰야 합니다.",
              );
              reload();
            }}
          >
            <label className="check-line">
              <input type="checkbox" required />
              확정된 날짜·교시를 취소하고 시간 미정으로 돌아갑니다. 새 대안은
              다시 전원 수락해야 합니다.
            </label>
          </Form>
        </Popup>
      </section>
    );
  if (m.state !== "undecided") return null;
  if (m.memberCount < 2)
    return (
      <section className="detail-section vertical-card">
        <h2>시간 조율</h2>
        <p className="muted">
          참여자가 2명 이상 모이면 함께 가능한 시간에서 확정하거나 대안 시간을
          제안할 수 있어요.
        </p>
        <AppLink className="text-link" href="/profile#availability">
          내 가능 시간 확인·수정
        </AppLink>
      </section>
    );
  if (!host)
    return (
      <section className="detail-section vertical-card">
        <h2>시간 조율</h2>
        <p className="muted">
          {m.intersectionSlots?.length
            ? "개설자가 함께 가능한 시간 중 하나를 확정하면 일정이 정해집니다."
            : "모두 겹치는 교시가 없어 개설자가 대안 시간을 제안하면 여기에 수락·거절 버튼이 표시됩니다."}
        </p>
        <AppLink className="text-link" href="/profile#availability">
          내 가능 시간 확인·수정
        </AppLink>
      </section>
    );
  const action = actions.confirm ?? actions.propose;
  const proposal = Boolean(actions.propose);
  const candidateSlotIds = m.intersectionSlots?.length
    ? m.intersectionSlots
    : (m.nearIntersection?.slots ?? []);
  const suggestions =
    range && m.term && range.min <= range.max && candidateSlotIds.length
      ? buildCandidateSuggestions({
          range,
          termSlots: m.term.slots,
          candidateSlotIds,
          meetingType: m.type,
        })
      : [];
  return (
    <section className="detail-section vertical-card">
      <h2>{proposal ? "대안 시간 제안" : "교집합 시간 확정"}</h2>
      {!action ||
      !m.term ||
      !slots.length ||
      !range ||
      range.min > range.max ? (
        <>
          <p>
            이 모임 학기의 운영 교시·날짜를 사용할 수 없어 조율할 수 없습니다.
          </p>
          <AppLink className="text-link" href="/meetings/manage">
            모임 관리로 돌아가기
          </AppLink>
        </>
      ) : (
        <Form
          dirtyGuard
          onConflict={reload}
          label={proposal ? "시간 제안하기" : "시간 확정하기"}
          submit={async (f) => {
            const input = {
              ...action,
              date: String(f.get("date")),
              slot: Number(f.get("slot")),
              expectedVersion: version,
            };
            if (proposal) await rpc.meetings.propose.mutate(input);
            else await rpc.meetings.confirm.mutate(input);
            setPicked({ date: "", slot: "" });
            reload();
          }}
        >
          {suggestions.length > 0 && (
            <div className="suggestion-chips-block">
              <p className="help">
                {proposal && m.nearIntersection
                  ? `${m.nearIntersection.memberCount}명 중 ${m.nearIntersection.availableCount}명 가능한 차선 추천 (누르면 아래 입력이 바로 채워져요)`
                  : "다가오는 추천 시간 (누르면 아래 날짜와 교시가 바로 채워져요)"}
              </p>
              <div className="suggestion-chips">
                {suggestions.map((candidate) => {
                  const selected =
                    picked.date === candidate.date &&
                    Number(picked.slot) === candidate.slot;
                  return (
                    <button
                      key={`${candidate.date}-${candidate.slot}`}
                      type="button"
                      className={`suggestion-chip${selected ? " is-selected" : ""}`}
                      aria-pressed={selected}
                      onClick={() =>
                        setPicked({
                          date: candidate.date,
                          slot: candidate.slot,
                        })
                      }
                    >
                      <span className="suggestion-chip-main">
                        <strong>{candidate.label}</strong>
                        <small>{candidate.timeRange}</small>
                      </span>
                      {candidate.badge && (
                        <span className="chip-badge">{candidate.badge}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <DateSlotFields
            prefix="meeting"
            range={range}
            slots={slots}
            date={picked.date}
            slot={picked.slot}
            onChange={setPicked}
            allowUndated
          />
          <p className="help">
            {proposal
              ? "교집합이 없어 대안을 제안합니다. 제안하면 개설자는 자동 수락되며, 나머지 참여자가 모두 수락하면 확정됩니다."
              : "참여자 모두 가능한 교시에서 확정합니다."}
          </p>
        </Form>
      )}
    </section>
  );
}
export function Comments({
  read,
  post,
  reflection = false,
  timezone = "UTC",
  draft,
  onDraftChange,
  inputRef,
}: {
  timezone?: string;
  read: MeetingRef;
  post: MeetingRef;
  reflection?: boolean;
  draft?: string;
  onDraftChange?: (value: string) => void;
  inputRef?: React.RefObject<HTMLTextAreaElement | null>;
}) {
  const [localBody, setLocalBody] = useState("");
  const body = draft ?? localBody,
    setBody = onDraftChange ?? setLocalBody;
  const state = usePaginatedData(
    useCallback(
      (cursor, signal) =>
        rpc.meetings.comments.query(
          { meetingId: read.meetingId, cursor },
          { signal },
        ),
      [read.meetingId],
    ),
  );
  const form = (
    <Form
      dirtyGuard
      label={reflection ? "회고 글 게시" : "코멘트 남기기"}
      submit={async () => {
        await rpc.meetings.addComment.mutate({ ...post, body });
        setBody("");
        state.reset();
        state.reload();
      }}
    >
      <label htmlFor="comment-body">
        {reflection ? "나의 회고" : "코멘트"}
      </label>
      <textarea
        ref={inputRef}
        id="comment-body"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder={
          reflection
            ? "어떤 경험을 했나요? 배운 점과 다음에 시도할 일을 나눠주세요."
            : undefined
        }
        rows={reflection ? 6 : undefined}
        maxLength={1000}
        required
      />
      <span className="help">
        {body.length}/1000자 · 참여자에게만 공개됩니다.
      </span>
    </Form>
  );
  return (
    <section className="detail-section vertical-card">
      <div className="section-heading">
        <h2>{reflection ? "회고 게시판" : "참여자 코멘트"}</h2>
        <button
          type="button"
          className="text-button"
          onClick={state.reload}
          disabled={state.loading}
        >
          새로고침
        </button>
      </div>
      <p className="help">
        {reflection
          ? "경험과 배움, 다음 시도를 글로 나누는 참여자 전용 공간입니다. 모임 전후로 회고를 공유하고 서로의 이야기를 읽어보세요."
          : "자기소개·장소 변경·지각·취소를 알려주세요. 새로고침하면 새 코멘트를 확인할 수 있습니다."}
      </p>
      {reflection && form}
      <LoadFeedback state={state} />
      {state.data?.data.length === 0 && (
        <p className="muted">
          {reflection
            ? "아직 회고 글이 없습니다. 첫 회고를 공유해보세요."
            : "아직 코멘트가 없습니다. 첫 인사를 남겨보세요."}
        </p>
      )}
      {state.data?.data.map((comment) => (
        <article className="comment" key={comment.id}>
          <p className="help">
            참여자 {comment.memberNo}
            {comment.isMine ? " · 나" : ""} ·{" "}
            {formatTimestamp(comment.createdAt, timezone)}
          </p>
          <p>{comment.body}</p>
        </article>
      ))}
      <div className="form-actions">
        <PageButtons
          {...state}
          nextCursor={state.data?.nextCursor}
          labels={
            reflection
              ? ["이전 회고 글", "다음 회고 글"]
              : ["이전 코멘트", "다음 코멘트"]
          }
        />
      </div>
      {!reflection && form}
    </section>
  );
}
function Report({
  type,
  id,
  secondary = false,
}: {
  type: "user" | "meeting";
  id: string;
  secondary?: boolean;
}) {
  return (
    <Form
      secondary={secondary}
      label="신고 접수"
      submit={async (f) => {
        await rpc.safety.report.mutate({
          targetType: type,
          targetId: id,
          reason: String(f.get("reason")),
        });
      }}
    >
      <label>
        신고 사유
        <textarea name="reason" maxLength={1000} required />
      </label>
      <p className="help">
        신고 사유만 수집하며 첨부나 코멘트 사본은 수집하지 않습니다.
      </p>
    </Form>
  );
}

export function Participant({
  member,
  me,
  host,
  actions,
  listPath,
  version,
  reload,
  onNotice,
}: {
  member: Meeting["members"][number];
  me: string;
  host: boolean;
  actions: MeetingActions;
  listPath: string;
  version?: string;
  reload: () => void;
  onNotice?: (text: string) => void;
}) {
  const remove = actions.removeMembers?.[member.userId],
    block = actions.blockMembers?.[member.userId];
  const info = (
    <>
      <span className="avatar" aria-hidden="true">
        {member.memberNo}
      </span>
      <span className="participant-info">
        <span>
          참여자 {member.memberNo}
          {member.isHost ? " · 개설자" : ""}
          {member.userId === me ? " · 나" : ""}
        </span>
        <ProfileText profile={member.profile} />
      </span>
    </>
  );
  if (member.userId === me)
    return <div className="participant-row">{info}</div>;
  return (
    <Popup
      key={host ? "host" : "member"}
      className="participant"
      title={`참여자 ${member.memberNo} 안전 메뉴`}
      trigger={
        <>
          {info}
          <span className="participant-affordance" aria-hidden="true">
            {host ? "위임·안전" : "안전 메뉴"} ›
          </span>
        </>
      }
      triggerClassName="participant-row participant-button"
    >
      {actions.host && (
        <section className="safety-section">
          <h3>개설자 위임</h3>
          <Form
            label="개설자 위임"
            onConflict={reload}
            submit={async () => {
              await rpc.meetings.transferHost.mutate({
                ...actions.host!,
                userId: member.userId,
                expectedVersion: version,
              });
              onNotice?.(
                `참여자 ${member.memberNo}에게 개설자를 넘겼어요. 이제 모임을 나갈 수 있어요.`,
              );
              reload();
            }}
          >
            <label className="check-line">
              <input type="checkbox" required />
              참여자 {member.memberNo}에게 개설자를 넘깁니다. 넘긴 뒤에는 시간
              조율·내보내기·모임 닫기를 할 수 없고, 모임을 나갈 수 있습니다.
            </label>
          </Form>
        </section>
      )}
      {remove && (
        <section className="safety-section">
          <h3>참여자 내보내기</h3>
          <Form
            danger
            label="참여자 내보내기"
            submit={async () => {
              await rpc.meetings.removeMember.mutate(remove);
              reload();
            }}
          >
            <label className="check-line">
              <input type="checkbox" required />이 참여자를 내보내겠습니다.
            </label>
          </Form>
        </section>
      )}
      {actions.reportMember && (
        <section className="safety-section">
          <h3>사용자 신고</h3>
          <Report type="user" id={member.userId} secondary={host} />
        </section>
      )}
      {block && (
        <section className="safety-section">
          <h3>사용자 차단</h3>
          <Form
            danger
            label="사용자 차단"
            submit={async (f) => {
              if (f.get("block") !== "on") return;
              await rpc.safety.block.mutate(block);
              if (host) reload();
              else return listPath;
            }}
          >
            <label className="check-line">
              <input type="checkbox" name="block" required />
              <span>
                차단하면 상대 모임이 숨겨집니다. 공동 모임에서는 내가 개설자면
                상대를 내보내고, 아니면 내가 나갑니다.
              </span>
            </label>
          </Form>
        </section>
      )}
    </Popup>
  );
}

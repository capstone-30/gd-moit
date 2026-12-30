"use client";
import { useState } from "react";
import type { MeetingSummary } from "../../../shared/contracts";
import { type MeetingType, meetingTypes } from "../../../shared/meeting-types";
import AppLink from "./app-link";
import {
  AvailabilityReminder,
  Heading,
  Loading,
  PageButtons,
  Retry,
} from "./client";
import { useAvailabilityContext, useMeetings } from "./data";
import { ListPanel, MeetingRow } from "./list-rows";

// 가능 시간을 등록하지 않으면 모든 모임이 겹치지 않는 것으로 조회되므로 겹침 여부로 묶지 않는다.
export function groupByOverlap(
  meetings: MeetingSummary[],
  registered: boolean,
) {
  const overlapping = meetings.filter((m) => m.overlapsMyAvailability);
  if (!registered && !overlapping.length)
    return [{ title: "열린 모임", meetings }];
  return [
    { title: "내 시간과 겹쳐요", meetings: overlapping },
    {
      title: "시간이 겹치지 않아요",
      meetings: meetings.filter((m) => !m.overlapsMyAvailability),
    },
  ].filter((group) => group.meetings.length);
}

export default function MeetingList() {
  const [type, setType] = useState<MeetingType | "">("");
  const state = useMeetings({
      membership: "unjoined",
      type: type || undefined,
    }),
    context = useAvailabilityContext().data;
  const filtered = Boolean(type);
  function applyType(next: MeetingType | "") {
    state.reset();
    setType(next);
  }
  return (
    <div className="list-page">
      <Heading
        title={
          <>
            내 시간에 맞는 <br />
            모임을 골라 보세요
          </>
        }
      />
      {context?.c.term && !context.times?.registered && (
        <AvailabilityReminder>
          등록하면 내 시간과 겹치는 모임을 먼저 보여드려요.
        </AvailabilityReminder>
      )}
      <fieldset className="type-filters">
        <legend className="sr-only">모임 유형</legend>
        {(["", ...Object.keys(meetingTypes)] as (MeetingType | "")[]).map(
          (value) => (
            <label key={value}>
              <input
                type="radio"
                name="type"
                aria-label={value ? meetingTypes[value] : "전체"}
                value={value}
                checked={type === value}
                onChange={() => applyType(value)}
              />
              <span>{value ? meetingTypes[value] : "전체"}</span>
            </label>
          ),
        )}
      </fieldset>
      <p className="sr-only" role="status">
        {state.loading
          ? "모임을 찾고 있어요"
          : state.error
            ? "목록을 불러오지 못했어요"
            : state.data
              ? `현재 페이지 ${state.data.data.length}개${state.data.nextCursor ? " · 다음 페이지 있음" : ""}`
              : ""}
      </p>
      <section
        className="list-groups"
        aria-label="열린 모임"
        aria-busy={state.loading}
      >
        <Retry error={state.error} reload={state.reload} />
        {state.loading && <Loading />}
        {!state.loading && !state.error && state.data && (
          <>
            {state.data.data.length === 0 ? (
              <div className="empty-state">
                <h2>
                  {filtered
                    ? "조건에 맞는 모임이 없어요"
                    : "아직 열린 모임이 없어요"}
                </h2>
                <p>
                  {filtered
                    ? "다른 유형을 고르거나 직접 모임을 열어 보세요."
                    : "첫 모임을 열어 보세요. 시간은 나중에 정해도 돼요."}
                </p>
                <div className="form-actions">
                  <AppLink className="button primary" href="/meetings/new">
                    모임 열기
                  </AppLink>
                  {filtered && (
                    <button
                      type="button"
                      className="button"
                      onClick={() => applyType("")}
                    >
                      전체 모임 보기
                    </button>
                  )}
                </div>
              </div>
            ) : (
              groupByOverlap(
                state.data.data,
                Boolean(context?.times?.registered),
              ).map((group) => (
                <ListPanel key={group.title} title={group.title}>
                  {group.meetings.map((m) => (
                    <MeetingRow
                      key={m.id}
                      meeting={m}
                      hasAvailability={Boolean(context?.times?.registered)}
                    />
                  ))}
                </ListPanel>
              ))
            )}
            {(state.pages.length > 1 || state.data.nextCursor) && (
              <nav
                className="form-actions pagination"
                aria-label="모임 목록 페이지"
              >
                <PageButtons
                  pages={state.pages}
                  setPages={state.setPages}
                  nextCursor={state.data.nextCursor}
                />
              </nav>
            )}
          </>
        )}
      </section>
    </div>
  );
}

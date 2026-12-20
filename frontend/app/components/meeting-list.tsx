"use client";
import { useState } from "react";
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
import { MeetingCard } from "./meeting-card";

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
    <>
      <Heading
        title="모임 찾기"
        description="열린 모임을 둘러보세요. 내 시간과 겹치는 모임부터 보여드려요."
      />
      {context?.c.term && !context.times?.registered && (
        <AvailabilityReminder>
          등록하면 내 시간과 겹치는 모임을 먼저 보여드려요.
        </AvailabilityReminder>
      )}
      <section className="discovery" aria-label="모임 탐색">
        <fieldset className="type-filters discovery-type-filters">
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
        <div className="discovery-results">
          <div className="section-heading results-heading">
            <h2>열린 모임</h2>
            <p className="help" role="status">
              {state.loading
                ? "모임을 찾고 있어요"
                : state.error
                  ? "목록을 불러오지 못했어요"
                  : state.data
                    ? `현재 페이지 ${state.data.data.length}개${state.data.nextCursor ? " · 다음 페이지 있음" : ""}`
                    : ""}
            </p>
          </div>
          <div className="results" aria-busy={state.loading}>
            <Retry error={state.error} reload={state.reload} />
            {state.loading && <Loading />}
            {!state.loading && !state.error && state.data && (
              <>
                {state.data.data.length === 0 ? (
                  <div className="empty-state">
                    <span className="empty-mark" aria-hidden="true">
                      {filtered ? "⌕" : "＋"}
                    </span>
                    <h3>
                      {filtered
                        ? "조건에 맞는 모임이 없어요"
                        : "아직 열린 모임이 없어요"}
                    </h3>
                    <p>
                      {filtered
                        ? "다른 유형을 선택하거나 전체 모임을 확인해보세요."
                        : "관심 있는 주제로 첫 모임을 열어보세요."}
                    </p>
                    {filtered ? (
                      <button
                        type="button"
                        className="button"
                        onClick={() => applyType("")}
                      >
                        전체 모임 보기
                      </button>
                    ) : (
                      <AppLink className="button primary" href="/meetings/new">
                        모임 열기
                      </AppLink>
                    )}
                  </div>
                ) : (
                  <ul className="meetings">
                    {state.data.data.map((m) => (
                      <MeetingCard key={m.id} meeting={m} />
                    ))}
                  </ul>
                )}
                <nav
                  className="form-actions pagination"
                  aria-label="모임 목록 페이지"
                >
                  <PageButtons
                    {...state}
                    nextCursor={state.data.nextCursor}
                    labels={["이전", "다음"]}
                  />
                </nav>
              </>
            )}
          </div>
        </div>
      </section>
    </>
  );
}

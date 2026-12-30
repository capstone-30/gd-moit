"use client";
import { type ReactNode, useEffect, useState } from "react";
import type { MeetingSummary } from "../../../shared/contracts";
import AppLink from "./app-link";
import { Heading, LoadFeedback, PageButtons } from "./client";
import { useHostedMeetings, useMeetings } from "./data";
import { HostedMeetingRow, ListPanel, MeetingRow } from "./list-rows";

const views = { ordinary: "자율 모임", hosted: "대학 주관" } as const;
type View = keyof typeof views;

export function groupByState(meetings: MeetingSummary[]) {
  const confirmed = meetings.filter((m) => m.confirmation),
    proposing = meetings.filter(
      (m) => !m.confirmation && m.state === "proposing",
    );
  return [
    { title: "만날 시간이 정해졌어요", meetings: confirmed },
    { title: "시간을 맞추고 있어요", meetings: proposing },
    {
      title: "시간을 정할 모임이에요",
      meetings: meetings.filter(
        (m) => !confirmed.includes(m) && !proposing.includes(m),
      ),
    },
  ].filter((group) => group.meetings.length);
}

function ManagedList({
  label,
  state,
  empty,
  children,
}: {
  label: string;
  state: ReturnType<typeof useMeetings> | ReturnType<typeof useHostedMeetings>;
  empty: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      className="list-groups"
      aria-label={label}
      aria-busy={state.loading}
    >
      <LoadFeedback state={state} />
      {state.data &&
        (state.data.data.length ? (
          children
        ) : state.pages.length === 1 ? (
          <div className="empty-state">{empty}</div>
        ) : null)}
      {(state.pages.length > 1 || state.data?.nextCursor) && (
        <nav className="form-actions pagination" aria-label={`${label} 페이지`}>
          <PageButtons
            pages={state.pages}
            setPages={state.setPages}
            nextCursor={state.data?.nextCursor}
          />
        </nav>
      )}
    </section>
  );
}

export default function ManagedMeetings() {
  const meetings = useMeetings({ membership: "joined" });
  const hosted = useHostedMeetings({});
  const [view, setView] = useState<View>("ordinary");
  // 주관 모임 상세나 홈에서 #hosted로 들어오면 대학 주관 모임을 바로 보여 준다.
  useEffect(() => {
    function fromHash() {
      setView(window.location.hash === "#hosted" ? "hosted" : "ordinary");
    }
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);
  function show(next: View) {
    window.history.replaceState(
      window.history.state,
      "",
      window.location.pathname +
        window.location.search +
        (next === "hosted" ? "#hosted" : ""),
    );
    setView(next);
  }
  return (
    <div className="list-page">
      <Heading title="내 모임" />
      <fieldset className="segments">
        <legend className="sr-only">모임 구분</legend>
        {(Object.keys(views) as View[]).map((value) => (
          <label key={value}>
            <input
              type="radio"
              name="view"
              value={value}
              checked={view === value}
              onChange={() => show(value)}
            />
            <span>{views[value]}</span>
          </label>
        ))}
      </fieldset>
      {view === "ordinary" ? (
        <ManagedList
          label="자율 모임"
          state={meetings}
          empty={
            <>
              <h2>참여 중인 모임이 없어요</h2>
              <p>열린 모임에 참여하거나 직접 모임을 열어보세요.</p>
              <div className="form-actions">
                <AppLink className="button primary" href="/meetings">
                  모임 찾기
                </AppLink>
                <AppLink className="button" href="/meetings/new">
                  모임 열기
                </AppLink>
              </div>
            </>
          }
        >
          {groupByState(meetings.data?.data ?? []).map((group) => (
            <ListPanel key={group.title} title={group.title}>
              {group.meetings.map((m) => (
                <MeetingRow key={m.id} meeting={m} managed />
              ))}
            </ListPanel>
          ))}
        </ManagedList>
      ) : (
        <ManagedList
          label="대학 주관 모임"
          state={hosted}
          empty={
            <>
              <h2>배정된 모임이 없어요</h2>
              <p>대학 담당자가 모임을 배정하면 여기에 표시돼요.</p>
            </>
          }
        >
          <ListPanel title="배정된 모임">
            {hosted.data?.data.map((m) => (
              <HostedMeetingRow key={m.id} meeting={m} />
            ))}
          </ListPanel>
        </ManagedList>
      )}
    </div>
  );
}

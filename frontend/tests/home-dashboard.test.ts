import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { accountHome } from "../../shared/account";
import { loadAvailabilityContext } from "../app/components/data";
import {
  HomeMeetings,
  HomeWeek,
  weekEvents,
} from "../app/components/home-dashboard";
import { RequestError } from "../app/components/trpc";
import { buildWeek, type WeekEvent } from "../app/components/week";

const term = {
  id: "term",
  startsOn: "2026-09-01",
  endsOn: "2026-12-31",
  slots: [1, 2, 3, 4, 5].flatMap((day) =>
    Array.from({ length: 14 }, (_, i) => ({
      slot: day * 100 + i + 1,
      startsAt: `${String(i + 8).padStart(2, "0")}:30:00`,
      endsAt: `${String(i + 9).padStart(2, "0")}:20:00`,
    })),
  ),
};
const event: WeekEvent = {
  id: "a",
  kind: "meeting",
  title: "함께 공부하기",
  label: "모각공",
  place: "공개 장소",
  href: "/meetings/manage/a",
  date: "2026-12-21",
  slot: 101,
};
const week = (overrides: Partial<Parameters<typeof buildWeek>[0]> = {}) =>
  buildWeek({
    today: "2026-12-23",
    offset: 0,
    term,
    available: [101, 102, 308],
    events: [event],
    ...overrides,
  });

test("로그인 목적지는 학생 홈과 기관 대시보드로 구분한다", () => {
  assert.equal(accountHome("student"), "/home");
  assert.equal(accountHome("institution"), "/institutions");
});

test("시간표는 이번 주를 보여주고 운영 요일이 지난 주말에는 다음 주로 넘긴다", () => {
  assert.deepEqual(
    week().days.map((d) => d.date),
    ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25"],
  );
  assert.deepEqual(
    week()
      .days.filter((d) => d.today)
      .map((d) => d.date),
    ["2026-12-23"],
  );
  const weekend = week({ today: "2026-12-26" });
  assert.equal(weekend.shifted, true);
  assert.equal(weekend.days[0].date, "2026-12-28");
  assert.equal(
    week({ today: "2026-12-27", offset: -1 }).days[0].date,
    "2026-12-21",
  );
  // 토요일 교시를 운영하면 토요일까지 이번 주다.
  const saturday = {
    ...term,
    slots: [
      ...term.slots,
      { slot: 601, startsAt: "08:30:00", endsAt: "09:20:00" },
    ],
  };
  const withSaturday = week({ today: "2026-12-26", term: saturday });
  assert.equal(withSaturday.shifted, false);
  assert.equal(withSaturday.days.at(-1)?.date, "2026-12-26");
});

test("시간표는 그 주의 모임만 배치하고 모임이 있는 교시는 비어 있는 시간에서 뺀다", () => {
  const current = week({
    events: [
      event,
      { ...event, id: "b" },
      { ...event, id: "next-week", date: "2026-12-28" },
    ],
  });
  assert.equal(current.eventCount, 2);
  assert.deepEqual(
    current.rows[0].cells[0].events.map((e) => e.id),
    ["a", "b"],
  );
  assert.equal(current.freeCount, 2);
  // 학기가 끝난 날짜에는 가능 시간을 표시하지 않는다.
  assert.equal(week({ today: "2027-01-06", events: [] }).freeCount, 0);
  // 학기 정보가 없어도 정해진 모임은 표시한다.
  const noTerm = week({ term: null });
  assert.deepEqual(
    noTerm.rows.map((r) => r.period),
    [1],
  );
  assert.equal(noTerm.freeCount, 0);
});

test("6교시 이후는 접되 모임이 있는 교시까지는 펼쳐 둔다", () => {
  assert.equal(week().foldAt, 6);
  assert.equal(week({ events: [{ ...event, slot: 109 }] }).foldAt, 9);
});

test("확정되지 않은 모임과 일정이 없는 주관 모임은 시간표에 넣지 않는다", () => {
  const meeting = {
    id: "m",
    topic: "함께 공부하기",
    type: "study" as const,
    place: { id: "place", name: "공개 장소" },
    expiresAt: "2026-12-31T00:00:00Z",
    version: 1,
    capacity: 4,
    memberCount: 2,
    state: "proposing" as const,
    confirmation: null,
    overlapsMyAvailability: true,
    canJoin: false,
    isMember: true,
  };
  const hosted = {
    id: "h",
    title: "학습공동체",
    date: null,
    slot: null,
    place: null,
    capacity: 4,
    memberCount: 3,
    isMember: true,
  };
  assert.deepEqual(weekEvents([meeting], [hosted]), []);
  const events = weekEvents(
    [
      {
        ...meeting,
        state: "confirmed",
        confirmation: { date: "2026-12-21", slot: 101, source: "intersection" },
      },
    ],
    [{ ...hosted, date: "2026-12-22", slot: 203 }],
  );
  assert.deepEqual(
    events.map((e) => [e.kind, e.href, e.date, e.slot]),
    [
      ["meeting", "/meetings/manage/m", "2026-12-21", 101],
      ["hosted", "/meetings/institution/h", "2026-12-22", 203],
    ],
  );
});

test("홈 시간표는 학기 미설정·가능 시간 미등록·모임 조회 실패를 일정 없음과 구분한다", () => {
  const render = (props: Partial<Parameters<typeof HomeWeek>[0]> = {}) =>
    renderToStaticMarkup(
      createElement(HomeWeek, {
        today: "2026-12-23",
        term,
        times: { registered: true, slots: [101, 102, 308] },
        events: [event],
        status: "ready",
        ...props,
      }),
    );
  const ready = render();
  assert.match(ready, /정해진 모임 1개, 비어 있는 시간 2교시/);
  assert.match(
    ready,
    /aria-label="모각공 함께 공부하기, 12월 21일 월요일 1교시, 공개 장소"/,
  );
  assert.match(ready, /href="\/profile#availability"/);
  // 접힌 교시에 있는 가능 시간도 버튼에서 알 수 있다.
  assert.match(ready, /7교시부터 더 보기 · 가능 1교시/);
  const unregistered = render({ times: { registered: false, slots: [] } });
  assert.match(unregistered, /아직 가능 시간을 등록하지 않았어요/);
  assert.doesNotMatch(unregistered, /비어 있는 시간 \d/);
  assert.match(
    render({ term: null, times: null, events: [] }),
    /학기가 설정되면/,
  );
  for (const status of ["loading", "error"] as const)
    assert.doesNotMatch(render({ events: [], status }), /정해진 모임/);
});

test("홈 모임 영역은 최초 로딩·빈 목록·재조회 중 기존 목록·실패 재시도를 구분한다", () => {
  const render = (state: Parameters<typeof HomeMeetings>[0]["state"]) =>
    renderToStaticMarkup(
      createElement(HomeMeetings, {
        id: "meetings",
        title: "참여 중인 모임",
        href: "/meetings/manage",
        state,
        empty: createElement("p", null, "참여 모임 없음"),
        items: state.data?.data.length
          ? [createElement("li", { key: "item" }, "기존 모임")]
          : [],
      }),
    );
  const state = {
    loading: true,
    reload: () => {},
    data: undefined,
    error: undefined,
  };
  const initial = render(state);
  assert.match(initial, /잠시만 기다려주세요/);
  assert.doesNotMatch(initial, /참여 모임 없음|기존 모임/);
  const empty = render({
    ...state,
    loading: false,
    data: { data: [] },
  });
  assert.match(empty, /참여 모임 없음/);
  assert.doesNotMatch(empty, /기존 모임/);
  const stale = render({ ...state, data: { data: [{}] } });
  assert.match(stale, /기존 모임/);
  assert.doesNotMatch(stale, /잠시만 기다려주세요|참여 모임 없음/);
  const failed = render({
    ...state,
    loading: false,
    error: new RequestError("조회 실패", 503, "INTERNAL_ERROR"),
  });
  assert.match(failed, /조회 실패/);
  assert.match(failed, /다시 불러오기/);
  assert.doesNotMatch(failed, /참여 모임 없음/);
});

test("홈은 현재 학기 시간만 요청하며 학기가 없으면 조회하지 않는다", async () => {
  const originalFetch = globalThis.fetch;
  const calls: string[] = [];
  let term: { id: string } | null = { id: "current-term" };
  const signal = new AbortController().signal;
  globalThis.fetch = (async (input, init) => {
    const path = new URL(String(input), "http://localhost");
    calls.push(path.pathname);
    if (path.pathname.endsWith("byTerm"))
      assert.equal(
        path.searchParams.get("input"),
        JSON.stringify({ termId: "current-term" }),
      );
    assert.ok(init?.signal && !init.signal.aborted);
    const data = path.pathname.endsWith("/configuration")
      ? { term }
      : path.pathname.endsWith("/me")
        ? { role: "student" }
        : { registered: true, slots: [101] };
    return new Response(JSON.stringify({ result: { data } }), { status: 200 });
  }) as typeof fetch;
  try {
    assert.deepEqual((await loadAvailabilityContext(signal)).times, {
      registered: true,
      slots: [101],
    });
    assert.ok(calls.includes("/api/trpc/availability.byTerm"));
    term = null;
    calls.length = 0;
    assert.equal((await loadAvailabilityContext(signal)).times, null);
    assert.deepEqual(calls.sort(), ["/api/trpc/configuration", "/api/trpc/me"]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

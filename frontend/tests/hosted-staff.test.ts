import assert from "node:assert/strict";
import test from "node:test";
import { SearchParamsContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type {
  HostedMeetingSummary,
  HostedOverview,
} from "../../shared/contracts";
import { HostedMeetingTable } from "../app/components/hosted-meeting-browser";
import { publishToMeetings } from "../app/components/hosted-meetings";
import {
  AllHostedMeetings,
  HostedProjectCard,
} from "../app/components/hosted-projects";
import { QueryProvider, RequestError } from "../app/components/orpc";
import { noticeDraft, StaffOverview } from "../app/institutions/home";
import { NewProjectForm } from "../app/institutions/projects/new/new-project-form";

const meeting = (
  props: Partial<HostedMeetingSummary>,
): HostedMeetingSummary => ({
  id: "m",
  title: "1조",
  projectTitle: "2학기 멘토링",
  activityType: "mentoring",
  date: "2026-12-22",
  slot: 203,
  place: "중앙도서관",
  capacity: 4,
  memberCount: 3,
  submittedCount: 2,
  isMember: false,
  documentRequirements: { activity: true, expenses: true },
  stage: "waiting",
  ...props,
});
const overview = (props: Partial<HostedOverview> = {}): HostedOverview => ({
  missingCount: 0,
  stages: { waiting: 0, unscheduled: 0, upcoming: 0, done: 0 },
  waiting: [],
  unscheduled: [],
  upcoming: [],
  ...props,
});
const home = (value: HostedOverview, today?: string) =>
  renderToStaticMarkup(
    createElement(StaffOverview, {
      overview: value,
      today,
      onNotice: () => {},
    }),
  );
// 태그 사이의 글자만 이어 붙인다.
const text = (html: string) =>
  Array.from(html.matchAll(/>([^<]+)/g), ([, part]) => part).join("");

test("담당자 홈은 서류를 안 낸 참여자 수를 제목으로 알리고 할 일별로 모임을 묶는다", () => {
  const html = home(
    overview({
      missingCount: 10,
      stages: { waiting: 5, unscheduled: 1, upcoming: 4, done: 8 },
      waiting: [meeting({ id: "late" })],
      unscheduled: [
        meeting({
          id: "open",
          projectTitle: undefined,
          date: null,
          slot: null,
          place: null,
          stage: "unscheduled",
        }),
      ],
      upcoming: [
        meeting({ id: "today", date: "2026-12-30", stage: "upcoming" }),
        meeting({ id: "next", date: "2026-12-31", stage: "upcoming" }),
      ],
    }),
    "2026-12-30",
  );
  assert.match(text(html), /아직 서류를 안 낸 참여자가 10명 있어요/);
  assert.match(text(html), /12월 30일 수요일 · 운영 중인 모임 18개/);
  assert.match(text(html), /활동한 지 8일/);
  assert.match(text(html), /1명 남음/);
  assert.match(html, /href="\/institutions\/meetings\/late"/);
  assert.match(text(html), /프로젝트 미지정/);
  assert.match(text(html), /오늘 · 3교시 · 중앙도서관/);
  assert.match(text(html), /12월 31일 목요일 · 3교시/);
  assert.match(html, />서류 안내 공지 쓰기</);
  assert.match(html, />일정 안내 공지 쓰기</);
  for (const stage of ["waiting", "unscheduled", "upcoming"])
    assert.ok(
      html.includes(`href="/institutions/meetings/all?stage=${stage}"`),
    );
  // 학교 날짜를 모르면 날짜와 지난 날수를 지어내지 않는다.
  assert.doesNotMatch(
    text(
      home(
        overview({
          stages: { waiting: 1, unscheduled: 0, upcoming: 0, done: 0 },
          waiting: [meeting({})],
        }),
      ),
    ),
    /활동한 지|요일/,
  );
});

test("담당자 홈은 할 일이 없는 상태와 첫 시작을 구분한다", () => {
  const clear = home(
    overview({ stages: { waiting: 0, unscheduled: 0, upcoming: 0, done: 2 } }),
  );
  assert.match(text(clear), /지금 챙길 서류가 없어요/);
  assert.match(clear, /서류를 기다리는 모임이 없어요/);
  assert.doesNotMatch(clear, /공지 쓰기|전체 보기/);
  const empty = home(overview());
  assert.match(text(empty), /첫 프로젝트를 시작해 보세요/);
  assert.match(empty, /href="\/institutions\/projects\/new"/);
});

test("프로젝트 목록은 단계별 모임 수와 미제출 참여자 수를 글자로도 알린다", () => {
  const card = (
    props: Partial<Parameters<typeof HostedProjectCard>[0]["project"]> = {},
  ) =>
    renderToStaticMarkup(
      createElement(HostedProjectCard, {
        project: {
          id: "p",
          title: "2학기 멘토링",
          activityType: "mentoring",
          expiresAt: "2027-04-10T15:00:00.000Z",
          meetingCount: 8,
          memberCount: 26,
          missingCount: 7,
          stages: { waiting: 3, unscheduled: 2, upcoming: 0, done: 3 },
          ...props,
        },
      }),
    );
  assert.match(card(), /href="\/institutions\/meetings\/projects\/p"/);
  assert.match(text(card()), /모임 8개 · 참여자 26명/);
  assert.match(text(card()), /완료 3서류 대기 3일정 미정 2/);
  assert.match(text(card()), /서류 7명 남음/);
  assert.doesNotMatch(card(), /활동 예정/);
  const empty = card({
    meetingCount: 0,
    memberCount: 0,
    missingCount: 0,
    stages: { waiting: 0, unscheduled: 0, upcoming: 0, done: 0 },
  });
  assert.match(empty, /아직 등록한 모임이 없어요/);
  assert.doesNotMatch(empty, /명 남음|stage-bar/);
});

test("담당자 홈 안내 공지 대상은 여는 시점의 스냅샷을 유지하고 비어 있으면 열지 않는다", () => {
  const waiting = [
    meeting({ id: "a", title: "1조" }),
    meeting({ id: "b", title: "2조" }),
  ];
  assert.equal(noticeDraft(overview(), "waiting"), null);
  assert.deepEqual(
    noticeDraft(
      overview({
        stages: { waiting: 2, unscheduled: 0, upcoming: 0, done: 0 },
        waiting,
      }),
      "waiting",
    ),
    {
      stage: "waiting",
      selected: { a: "1조", b: "2조" },
      count: 2,
      limited: false,
    },
  );
  assert.deepEqual(
    noticeDraft(
      overview({
        stages: { waiting: 101, unscheduled: 0, upcoming: 0, done: 0 },
        waiting: waiting.slice(0, 1),
      }),
      "waiting",
    ),
    {
      stage: "waiting",
      selected: { a: "1조" },
      count: 1,
      limited: true,
    },
  );
});

test("모임 표는 고른 모임을 알리고 아직 낼 수 없는 서류를 0명으로 적지 않는다", () => {
  const rows = renderToStaticMarkup(
    createElement(HostedMeetingTable, {
      meetings: [
        meeting({ id: "a" }),
        meeting({
          id: "b",
          date: null,
          slot: null,
          place: null,
          submittedCount: 0,
          stage: "unscheduled",
        }),
        meeting({
          id: "c",
          documentRequirements: { activity: false, expenses: false },
          stage: "done",
        }),
        meeting({
          id: "d",
          date: "2026-12-30",
          submittedCount: 0,
          stage: "upcoming",
        }),
        meeting({
          id: "e",
          date: "2026-12-31",
          submittedCount: 0,
          stage: "upcoming",
        }),
      ],
      selectedId: "a",
      panelId: "panel",
      today: "2026-12-30",
      onSelect: () => {},
    }),
  )
    .split("<tr")
    .slice(2);
  assert.equal(rows.length, 5);
  assert.match(rows[0], /aria-pressed="true" aria-controls="panel"/);
  assert.match(rows[0], /12\.22 화 3교시/);
  assert.match(rows[0], /3명 중 2명 제출 완료/);
  assert.match(rows[0], /서류 대기/);
  assert.match(rows[1], /aria-pressed="false"/);
  assert.match(rows[1], /활동 전/);
  assert.doesNotMatch(rows[1], /제출 완료|0\/3명/);
  assert.match(rows[2], /받는 서류 없음/);
  assert.match(rows[3], /3명 중 0명 제출 완료/);
  assert.match(rows[3], /0\/3명/);
  assert.doesNotMatch(rows[3], /활동 전/);
  assert.match(rows[4], /활동 전/);
  assert.doesNotMatch(rows[4], /제출 완료|0\/3명/);
});

test("프로젝트 만들기는 활동별로 받는 서류를 먼저 알린다", () => {
  const html = renderToStaticMarkup(createElement(NewProjectForm));
  assert.match(html, /어떤 활동을 시작할까요\?/);
  assert.match(html, /받는 서류: 활동 보고서, 활동비 사용 내역서/);
  assert.match(html, /직접 구성/);
  assert.match(
    html,
    /name="activityType"[^>]*checked=""[^>]*value="mentoring"|value="mentoring"[^>]*checked=""|checked=""[^>]*value="mentoring"/,
  );
});

test("전체 모임은 주소에 남은 단계를 고른 상태로 연다", () => {
  const checked = (query: string) => {
    const html = renderToStaticMarkup(
      createElement(
        SearchParamsContext,
        { value: new URLSearchParams(query) },
        createElement(QueryProvider, null, createElement(AllHostedMeetings)),
      ),
    );
    return Array.from(
      html.matchAll(/<input[^>]*name="stage"[^>]*>/g),
      ([tag]) =>
        tag.includes('checked=""')
          ? tag.match(/aria-label="([^"]*)"/)?.[1]
          : "",
    ).filter(Boolean);
  };
  assert.deepEqual(checked("stage=done"), ["완료"]);
  assert.deepEqual(checked(""), ["전체"]);
  assert.deepEqual(checked("stage=unknown"), ["전체"]);
});

test("대상 모임이 바뀌어 게시하지 못하면 대상을 다시 불러오고 바뀐 사실을 알린다", async () => {
  const original = globalThis.fetch;
  const input = { meetingIds: ["a", "b"], title: "안내", body: "내용" };
  let failure = { code: "NOT_FOUND", status: 404 };
  let reloaded = 0;
  const reload = async () => {
    reloaded += 1;
    return "대상 모임이 바뀌었습니다.";
  };
  globalThis.fetch = async (url) => {
    if (new URL((url as Request).url).pathname.includes("auth/csrf"))
      return Response.json({ json: { csrfToken: "test" } });
    if (failure.status === 409)
      assert.equal((await (url as Request).json()).json.stage, "waiting");
    return Response.json(
      {
        json: {
          defined: false,
          message: "서버 오류 문구",
          status: failure.status,
          code: failure.code,
          data: { httpStatus: failure.status, appCode: failure.code },
        },
      },
      { status: failure.status },
    );
  };
  try {
    await assert.rejects(publishToMeetings(input, reload), (error) => {
      assert.ok(error instanceof RequestError);
      assert.equal(error.message, "대상 모임이 바뀌었습니다.");
      return true;
    });
    assert.equal(reloaded, 1);
    failure = { code: "STATE_CONFLICT", status: 409 };
    await assert.rejects(
      publishToMeetings({ ...input, stage: "waiting" }, reload),
      /대상 모임이 바뀌었습니다/,
    );
    assert.equal(reloaded, 2);
    // 다른 오류에서는 대상을 바꾸지 않고 원래 문구를 보여 준다.
    failure = { code: "RATE_LIMITED", status: 429 };
    await assert.rejects(publishToMeetings(input, reload), /서버 오류 문구/);
    assert.equal(reloaded, 2);
  } finally {
    globalThis.fetch = original;
  }
});

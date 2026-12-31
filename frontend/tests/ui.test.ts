import assert from "node:assert/strict";
import test from "node:test";
import { type ComponentProps, createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type {
  HostedMeetingSummary,
  Me,
  MeetingSummary,
} from "../../shared/contracts";
import { slotMatchesDate } from "../../shared/date";
import { summarizeSlots } from "../../shared/slots";
import {
  reusableSlots,
  type SavedAvailability,
} from "../app/components/availability";
import AvailabilityForm from "../app/components/availability-form";
import {
  dateRange,
  formatTimestamp,
  schoolDate,
} from "../app/components/calendar";
import { Feedback, LoadFeedback, PageButtons } from "../app/components/client";
import { CommonTimes } from "../app/components/common-times";
import {
  buildCandidateSuggestions,
  upcomingDateForSlot,
} from "../app/components/coordination-suggestions";
import { loadAccountContext } from "../app/components/data";
import { DateSlotFields } from "../app/components/date-slot-fields";
import { isBusy, isLocked, statusAfterSubmit } from "../app/components/form";
import {
  StaffMeetingRow,
  SubmissionSummary,
} from "../app/components/hosted-status";
import { HostedMeetingRow, MeetingRow } from "../app/components/list-rows";
import { groupByState } from "../app/components/managed-meetings";
import { JoinGuidance, Participant } from "../app/components/meeting";
import { groupByOverlap } from "../app/components/meeting-list";
import { navigationLinks } from "../app/components/navigation";
import {
  QueryProvider,
  RequestError,
  requestError,
  rpc,
} from "../app/components/orpc";
import Popup, { ConfirmDialog } from "../app/components/popup";
import { withdrawalConfirmation } from "../app/components/profile-consent";
import { SlotOptions } from "../app/components/slot-options";
import { Slots } from "../app/components/slots";
import { isRepeatedClick } from "../app/components/step-flow";
import { analyzeTimetable } from "../app/components/timetable-image";
import config from "../next.config";

test("모든 경로에 프레임 차단과 주소 보호 정책을 적용한다", () => {
  const [rule] = config.headers();
  assert.equal(rule.source, "/:path*");
  const headers = new Headers();
  for (const { key, value } of rule.headers) headers.set(key, value);
  assert.match(
    headers.get("Content-Security-Policy") ?? "",
    /frame-ancestors 'none'/,
  );
  assert.equal(headers.get("Referrer-Policy"), "same-origin");
  assert.equal(headers.get("X-Content-Type-Options"), "nosniff");
});

test("가능 시간 폼은 부모의 미저장·저장 중 상태와 저장된 선택을 표시한다", () => {
  const props = {
    term: {
      id: "term",
      startsOn: "2026-09-01",
      endsOn: "2026-12-31",
      slots: [{ slot: 101, startsAt: "09:30:00", endsAt: "10:20:00" }],
    },
    times: { registered: true, slots: [101] },
    reload: () => {},
    onDirtyChange: () => {},
    onBusyChange: () => {},
  };
  const render = (dirty: boolean, busy: boolean) =>
    renderToStaticMarkup(
      createElement(
        QueryProvider,
        null,
        createElement(AvailabilityForm, { ...props, dirty, busy }),
      ),
    );
  const saved = render(false, false);
  assert.match(saved, /✓ 저장됨/);
  assert.match(saved, /<input[^>]*aria-label="월요일 1교시[^>]*checked/);
  const dirty = render(true, false);
  assert.match(dirty, /저장하지 않은 변경사항/);
  assert.match(dirty, /변경한 내용이 있습니다/);
  const saving = render(true, true);
  assert.match(saving, /저장 중…/);
});

test("함께 가능한 시간은 같은 시간표에 공통 교시만 읽기 전용으로 표시한다", () => {
  const termSlots = [
    { slot: 101, startsAt: "09:30:00", endsAt: "10:20:00" },
    { slot: 102, startsAt: "10:30:00", endsAt: "11:20:00" },
    { slot: 201, startsAt: "09:30:00", endsAt: "10:20:00" },
  ];
  const html = renderToStaticMarkup(
    createElement(CommonTimes, { termSlots, slots: [201, 101, 101] }),
  );
  assert.match(html, /2개 교시/);
  assert.match(html, /월요일 1교시 09:30~10:20 모두 가능/);
  assert.match(html, /월요일 2교시 10:30~11:20 공통 시간 아님/);
  assert.doesNotMatch(html, /<input|전체 선택|개 교시 선택됨/);
  const expired = renderToStaticMarkup(
    createElement(CommonTimes, { slots: [201, 101] }),
  );
  assert.match(expired, /월요일 1교시 · 화요일 1교시/);
});

test("함께 가능한 시간이 비어 있으면 대안 제안과 확정 유지 안내를 구분한다", () => {
  const render = (confirmed: boolean) =>
    renderToStaticMarkup(createElement(CommonTimes, { confirmed }));
  assert.match(render(false), /개설자가 다른 시간을 제안/);
  assert.match(render(true), /확정 일정은 유지/);
  assert.doesNotMatch(render(false), /개 교시|<dl/);
});

test("조회 피드백은 최초 로딩·기존 내용 유지·프로젝트 전환·실패 재시도를 구분한다", () => {
  const state = {
    loading: true,
    data: undefined as unknown,
    error: undefined as Error | undefined,
    reload: () => {},
  };
  const render = (hasData?: boolean) =>
    renderToStaticMarkup(createElement(LoadFeedback, { state, hasData }));
  assert.match(render(), /잠시만 기다려주세요/);
  state.data = { data: [] };
  assert.equal(render(), "");
  assert.match(render(false), /잠시만 기다려주세요/);
  state.loading = false;
  state.error = new RequestError("세션 만료", 401, "UNAUTHENTICATED");
  const failed = render();
  assert.match(failed, /role="alert"/);
  assert.match(failed, /세션 만료/);
  assert.match(failed, /href="\/login"/);
  assert.match(failed, /다시 불러오기/);
  assert.doesNotMatch(failed, /잠시만 기다려주세요/);
});

test("시간표는 폼 제출값·선택 상태·시작과 종료 시간·빈 상태를 제공", () => {
  const slots = Array.from({ length: 5 }, (_, day) =>
    Array.from({ length: 12 }, (_, period) => ({
      slot: (day + 1) * 100 + period + 1,
      startsAt: `${String(9 + period).padStart(2, "0")}:30:00`,
      endsAt: `${String(10 + period).padStart(2, "0")}:20:00`,
    })),
  ).flat();
  const onSelectedChange = () => {};
  const html = renderToStaticMarkup(
    createElement(Slots, { slots, selected: [101], onSelectedChange }),
  );
  assert.match(html, /1개 교시 선택됨/);
  assert.match(
    html,
    /aria-label="월요일 1교시 09:30~10:20" name="slots" checked="" value="101"/,
  );
  assert.match(html, /금요일 12교시 20:30~21:20/);
  assert.equal((html.match(/name="slots"/g) || []).length, 60);
  assert.equal((html.match(/checked=""/g) || []).length, 1);
  assert.match(
    renderToStaticMarkup(
      createElement(Slots, { slots, selected: [], onSelectedChange }),
    ),
    /가능한 교시를 선택해주세요/,
  );
  const fullDay = renderToStaticMarkup(
    createElement(Slots, {
      slots,
      selected: slots.filter((s) => s.slot < 200).map((s) => s.slot),
      onSelectedChange,
    }),
  );
  assert.match(fullDay, /aria-label="월요일 전체 선택" checked=""/);
  assert.doesNotMatch(fullDay, /aria-label="화요일 전체 선택" checked=""/);
  assert.equal((fullDay.match(/name="slots" checked=""/g) || []).length, 12);
  const fullPeriod = renderToStaticMarkup(
    createElement(Slots, {
      slots,
      selected: slots.filter((s) => s.slot % 100 === 1).map((s) => s.slot),
      onSelectedChange,
    }),
  );
  assert.match(fullPeriod, /aria-label="1교시 전체 선택" checked=""/);
  assert.doesNotMatch(fullPeriod, /aria-label="2교시 전체 선택" checked=""/);
  assert.match(
    renderToStaticMarkup(
      createElement(Slots, { slots: [], selected: [], onSelectedChange }),
    ),
    /운영 교시가 아직 설정되지 않았습니다/,
  );
});
test("목록 페이지 버튼은 커서 이력·첫/마지막 페이지·화면별 문구를 유지한다", () => {
  let pages: (string | null)[] = [null];
  const initial = pages;
  const view = (nextCursor?: string | null) =>
    PageButtons({
      pages,
      setPages: (update) => {
        pages = typeof update === "function" ? update(pages) : update;
      },
      nextCursor,
      labels: ["이전 공지", "다음 공지"],
    });
  const first = view("cursor-2");
  assert.doesNotMatch(renderToStaticMarkup(first), /이전 공지/);
  first.props.children[1].props.onClick();
  assert.deepEqual(pages, [null, "cursor-2"]);
  const middle = view("cursor-3");
  assert.match(renderToStaticMarkup(middle), /이전 공지/);
  assert.match(renderToStaticMarkup(middle), /다음 공지/);
  middle.props.children[1].props.onClick();
  const last = view(null);
  assert.doesNotMatch(renderToStaticMarkup(last), /다음 공지/);
  last.props.children[0].props.onClick();
  assert.deepEqual(pages, [null, "cursor-2"]);
  view(null).props.children[0].props.onClick();
  assert.deepEqual(pages, [null]);
  assert.deepEqual(initial, [null]);
  assert.equal(renderToStaticMarkup(view(undefined)), "");
});

test("학기 시간 불러오기는 요일·교시와 실제 시간 일치만 허용하고 원본을 보존", () => {
  const source: SavedAvailability = {
    termId: "previous",
    name: "이전 학기",
    startsOn: "2026-03-01",
    endsOn: "2026-08-31",
    slots: [101, 102, 201, 202],
    termSlots: [
      { slot: 101, startsAt: "09:00:00", endsAt: "10:00:00" },
      { slot: 102, startsAt: "10:00:00", endsAt: "11:00:00" },
      { slot: 201, startsAt: "09:00:00", endsAt: "10:00:00" },
    ],
  };
  const original = structuredClone(source);
  assert.deepEqual(
    reusableSlots(source, [
      { slot: 101, startsAt: "09:00:00", endsAt: "10:00:00" },
      { slot: 102, startsAt: "10:30:00", endsAt: "11:00:00" },
      { slot: 202, startsAt: "09:00:00", endsAt: "10:00:00" },
    ]),
    [101],
  );
  assert.deepEqual(source, original);
  assert.deepEqual(
    reusableSlots({ ...source, slots: [] }, source.termSlots),
    [],
  );
  assert.deepEqual(reusableSlots(source, []), []);
});
test("학교 날짜 경계·28일 상한·학기 범위·교시 요일", () => {
  assert.deepEqual(
    dateRange(
      "Asia/Seoul",
      "2026-09-01",
      "2026-12-31",
      new Date("2026-10-03T16:00:00Z"),
    ),
    { min: "2026-10-04", max: "2026-11-01" },
  );
  assert.deepEqual(
    dateRange(
      "UTC",
      "2026-10-10",
      "2026-10-20",
      new Date("2026-10-03T16:00:00Z"),
    ),
    { min: "2026-10-10", max: "2026-10-20" },
  );
  assert.equal(slotMatchesDate("2026-10-04", 701), true);
  assert.equal(slotMatchesDate("2026-10-04", 101), false);
});
test("변경마다 CSRF를 다시 발급하고 버전과 입력을 전송한다", async () => {
  const original = globalThis.fetch;
  const calls: string[] = [];
  let count = 0;
  globalThis.fetch = async (url, options) => {
    const path = new URL((url as Request).url).pathname;
    calls.push(path);
    assert.equal(options?.cache, "no-store");
    assert.equal(options?.credentials, "same-origin");
    if (path.endsWith("auth/csrf"))
      return Response.json({
        json: { csrfToken: String(++count) },
      });
    assert.equal((url as Request).method, "POST");
    assert.equal((url as Request).headers.get("x-csrf-token"), String(count));
    if (path.endsWith("meetings/confirm"))
      assert.deepEqual((await (url as Request).json()).json, input);
    return Response.json({ json: {} });
  };
  const input = {
    meetingId: "m",
    date: "2026-05-10",
    slot: 101,
    expectedVersion: "v1",
  };
  try {
    await rpc.meetings.confirm(input);
    await rpc.account.delete();
    assert.deepEqual(calls, [
      "/api/orpc/auth/csrf",
      "/api/orpc/meetings/confirm",
      "/api/orpc/auth/csrf",
      "/api/orpc/account/delete",
    ]);
  } finally {
    globalThis.fetch = original;
  }
});
test("인증 실패 시 변경을 중단하고 재시도 시간과 행 번호를 보존한다", async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return Response.json(
      {
        json: {
          defined: false,
          status: 429,
          code: "TOO_MANY_REQUESTS",
          message: "제한",
          data: {
            appCode: "RATE_LIMITED",
            httpStatus: 429,
            retryAfter: 13,
            row: 2,
          },
        },
      },
      { status: 429 },
    );
  };
  try {
    await assert.rejects(rpc.account.update({}), (e) => {
      const error = requestError(e);
      assert.ok(error instanceof RequestError);
      assert.equal(error.retryAfter, 13);
      assert.equal(error.row, 2);
      return true;
    });
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = original;
  }
});
test("주 메뉴는 계정 유형을 구분하고 상세·개설 화면에서 하나의 메뉴만 활성화한다", () => {
  for (const [institution, cases] of [
    [
      false,
      [
        ["/meetings", "/meetings"],
        ["/meetings/123", "/meetings"],
        ["/meetings/new", "/meetings/new"],
        ["/meetings/manage", "/meetings/manage"],
        ["/meetings/manage/123", "/meetings/manage"],
        ["/meetings/institution/123", "/meetings/manage"],
        ["/meetings/institution", "/meetings/manage"],
        ["/profile", "/profile"],
      ],
    ],
    [
      true,
      [
        ["/institutions", "/institutions"],
        ["/institutions/meetings/123", "/institutions/meetings"],
        ["/institutions/settings", "/institutions/settings"],
        ["/institutions/projects/new", "/institutions/projects/new"],
        ["/institutions/esg", "/institutions/esg"],
      ],
    ],
  ] as const) {
    for (const [path, expected] of cases) {
      const links = navigationLinks(path, institution);
      assert.deepEqual(
        links.filter((link) => link.active).map((link) => link.href),
        [expected],
      );
      assert.ok(
        links.every((link) =>
          institution
            ? link.href.startsWith("/institutions")
            : !link.href.startsWith("/institutions"),
        ),
      );
    }
  }
  assert.deepEqual(
    navigationLinks("/institutions", true).map((link) => link.label),
    ["홈", "프로젝트 생성", "프로젝트 관리", "ESG 성과", "프로필"],
  );
  const links = navigationLinks("/meetings/manage", false);
  assert.deepEqual(
    links.map((link) => link.label),
    ["홈", "모임 찾기", "모임 열기", "모임 관리", "프로필"],
  );
  assert.equal(links[0].href, "/home");
  assert.deepEqual(
    navigationLinks("/home", false)
      .filter((link) => link.active)
      .map((link) => link.label),
    ["홈"],
  );
  for (const institution of [false, true]) {
    const profile = navigationLinks(
      institution ? "/institutions/settings" : "/profile",
      institution,
    ).filter((link) => link.icon === "profile");
    assert.equal(profile.length, 1);
    assert.equal(profile[0].label, "프로필");
    assert.equal(profile[0].active, true);
  }
  assert.equal(
    navigationLinks("/privacy", false).filter((link) => link.active).length,
    0,
  );
  assert.equal(
    navigationLinks("/meetings-new", false).filter((link) => link.active)
      .length,
    0,
  );
});

const listed: MeetingSummary = {
  id: "example",
  topic: "함께 공부하기",
  type: "study",
  place: { id: "place", name: "공개 장소" },
  expiresAt: "2026-12-01T00:00:00Z",
  version: 1,
  capacity: 4,
  memberCount: 2,
  state: "undecided",
  confirmation: null,
  overlapsMyAvailability: true,
  canJoin: true,
  isMember: false,
};

test("참여 불가 모임도 상세를 열 수 있고 관리 행은 관리 화면으로 연결한다", () => {
  const meeting = listed;
  const view = (
    overrides: Partial<MeetingSummary> = {},
    managed = false,
    hasAvailability = true,
  ) =>
    renderToStaticMarkup(
      createElement(MeetingRow, {
        meeting: { ...meeting, ...overrides },
        managed,
        hasAvailability,
      }),
    );
  const html = view();
  assert.match(html, /모각공/);
  for (const [type, label] of [
    ["coffee", "커피챗"],
    ["lunch", "런치챗"],
    ["reflection", "회고"],
  ] as const)
    assert.ok(view({ type }).includes(label));
  assert.match(html, /aria-label="정원 4명 중 2명 참여"/);
  assert.match(html, /2자리 남음/);
  assert.match(html, /href="\/meetings\/example"/);
  const nonoverlap = view({ overlapsMyAvailability: false });
  assert.match(nonoverlap, /내 가능 시간과 겹치지 않음/);
  assert.doesNotMatch(nonoverlap, /참여 불가/);
  assert.match(nonoverlap, /data-inactive="true"/);
  assert.doesNotMatch(
    view({ overlapsMyAvailability: false }, false, false),
    /겹치지 않음|data-inactive/,
  );
  assert.match(
    view({ overlapsMyAvailability: false, canJoin: false }, false, false),
    /상세 보기 · 참여 불가/,
  );
  for (const [overrides, reason] of [
    [{ canJoin: false }, "<strong>참여 불가"],
    [{ memberCount: 4, canJoin: false }, "모집 마감"],
    [{ state: "proposing", canJoin: false }, "시간 조율 중"],
  ] as const) {
    const inactive = view(overrides);
    assert.ok(inactive.includes(reason), reason);
    assert.doesNotMatch(inactive, /자리 남음/);
    assert.match(inactive, /href="\/meetings\/example"/);
    assert.match(inactive, /data-inactive="true"/);
    assert.match(inactive, /상세 보기 · 참여 불가/);
    assert.doesNotMatch(inactive, /aria-disabled|disabled=/);
  }
  const managed = view(
    {
      state: "confirmed",
      confirmation: { date: "2026-10-19", slot: 101, source: "intersection" },
      canJoin: false,
    },
    true,
  );
  assert.match(managed, /10월 19일 월요일 1교시/);
  assert.match(managed, /href="\/meetings\/manage\/example"/);
  assert.match(managed, /함께 공부하기 모임 관리/);
  // 참여한 모임에는 참여 불가 표시를 하지 않는다.
  const waiting = view({ canJoin: false, memberCount: 1 }, true);
  assert.match(waiting, /참여자 모집 중/);
  assert.doesNotMatch(waiting, /data-inactive|참여 불가/);
});

test("모임 찾기는 가능 시간을 등록한 뒤에만 겹침 여부로 묶는다", () => {
  const overlap = { ...listed, id: "overlap" },
    miss = { ...listed, id: "miss", overlapsMyAvailability: false };
  const ids = (registered: boolean, meetings: MeetingSummary[]) =>
    groupByOverlap(meetings, registered).map((group) => [
      group.title,
      group.meetings.map((m) => m.id),
    ]);
  assert.deepEqual(ids(true, [miss, overlap]), [
    ["내 시간과 겹쳐요", ["overlap"]],
    ["시간이 겹치지 않아요", ["miss"]],
  ]);
  assert.deepEqual(ids(true, [miss]), [["시간이 겹치지 않아요", ["miss"]]]);
  assert.deepEqual(ids(false, [miss]), [["열린 모임", ["miss"]]]);
});

test("모임 관리는 확정·조율 중·미정 순서로 빠짐없이 묶는다", () => {
  const groups = groupByState([
    { ...listed, id: "undecided" },
    { ...listed, id: "proposing", state: "proposing" },
    {
      ...listed,
      id: "confirmed",
      state: "confirmed",
      confirmation: { date: "2026-10-19", slot: 101, source: "intersection" },
    },
  ]);
  assert.deepEqual(
    groups.map((group) => group.meetings.map((m) => m.id)),
    [["confirmed"], ["proposing"], ["undecided"]],
  );
});

test("가능 시간 요약은 같은 교시의 요일을 묶고 복잡하면 요일만 적는다", () => {
  assert.equal(
    summarizeSlots([502, 101, 102, 301, 302, 501]),
    "월·수·금 1–2교시",
  );
  assert.equal(summarizeSlots([101, 103, 201]), "월 1, 3교시 / 화 1교시");
  assert.equal(summarizeSlots([101, 202, 303]), "월·화·수요일");
  assert.equal(summarizeSlots([]), "가능한 교시 없음");
});

test("주관 모임은 역할별 목적지로 연결하고 다른 사람의 제출 현황을 노출하지 않는다", () => {
  const meeting = {
    id: "hosted",
    title: "주관 모임 예시",
    projectTitle: "프로젝트 예시",
    date: null,
    slot: null,
    place: null,
    capacity: 4,
    memberCount: 3,
    submittedCount: 2,
    isMember: true,
  };
  const row = (props: Partial<HostedMeetingSummary> = {}, compact = false) =>
    renderToStaticMarkup(
      createElement(HostedMeetingRow, {
        meeting: { ...meeting, ...props },
        compact,
      }),
    );
  const student = row();
  assert.match(student, /활동 일정 미정/);
  assert.match(student, /href="\/meetings\/institution\/hosted"/);
  // 제출할 서류가 없으면 본인 제출 상태도 표시하지 않는다.
  assert.doesNotMatch(student, /서류/);
  assert.match(row({ place: "공개 장소" }, true), /<br\/>공개 장소/);
  assert.match(
    row(
      {
        place: "공개 장소",
        documentRequirements: { activity: true, expenses: false },
      },
      true,
    ),
    /공개 장소.*서류 제출 전/,
  );
  const empty = renderToStaticMarkup(
    createElement(SubmissionSummary, {
      meeting: { ...meeting, memberCount: 0, submittedCount: 0 },
    }),
  );
  assert.match(empty, /참여자 없음/);
  assert.doesNotMatch(empty, /0\/0명/);
  const documentRequirements = { activity: true, expenses: false };
  assert.match(
    row({ documentRequirements, documentsSubmitted: false }),
    /서류 제출 전/,
  );
  assert.match(
    row({ documentRequirements, documentsSubmitted: true }),
    /서류 제출 완료/,
  );
  const staff = (props: Partial<HostedMeetingSummary> = {}) =>
    renderToStaticMarkup(
      createElement(StaffMeetingRow, {
        meeting: { ...meeting, stage: "waiting", ...props },
      }),
    );
  assert.match(staff(), /href="\/institutions\/meetings\/hosted"/);
  // 받는 서류가 없는 모임에는 제출 인원을 적지 않는다.
  assert.doesNotMatch(staff(), /2\/3명|제출 완료/);
  assert.match(staff({ documentRequirements }), /3명 중 2명 제출 완료/);
  assert.match(staff({ documentRequirements }), /서류 대기/);
  assert.doesNotMatch(
    staff({ documentRequirements, submittedCount: 0, stage: "upcoming" }),
    /제출 완료/,
  );
  assert.match(
    staff({ date: "2026-10-19", slot: 101, place: "공개 장소" }),
    /10\.19 월 1교시 · 공개 장소/,
  );
});

function timetableImage({
  dark = false,
  labels = true,
  blocks = [] as { day: number; from: number; to: number; color: number[] }[],
} = {}) {
  // 시간 열 40px·요일 열 150px×5·머리글 40px·1시간 100px(9시~21시) 합성 캡처
  const width = 40 + 150 * 5,
    height = 40 + 100 * 12,
    data = new Uint8ClampedArray(width * height * 4);
  const bg = dark ? 18 : 255,
    line = dark ? 48 : 232;
  const paint = (x: number, y: number, c: number[]) => {
    const i = (y * width + x) * 4;
    data[i] = c[0];
    data[i + 1] = c[1];
    data[i + 2] = c[2];
    data[i + 3] = 255;
  };
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) paint(x, y, [bg, bg, bg]);
  for (let d = 0; d <= 5; d++)
    for (let y = 0; y < height; y++)
      paint(Math.min(width - 1, 40 + 150 * d), y, [line, line, line]);
  for (let h = 0; h < 12; h++)
    for (let x = 0; x < width; x++) paint(x, 40 + 100 * h, [line, line, line]);
  // 요일 머리글 글자 자리. 없으면 스크롤해 첫 줄 위에 빈 줄 일부만 보이는 캡처가 된다.
  if (labels)
    for (let d = 0; d < 5; d++)
      for (let y = 12; y < 28; y++)
        for (let x = 40 + 150 * d + 65; x < 40 + 150 * d + 85; x++)
          paint(x, y, dark ? [230, 230, 230] : [60, 60, 60]);
  for (const b of blocks) {
    const top = 40 + Math.round((b.from - 9) * 100),
      bottom = 40 + Math.round((b.to - 9) * 100);
    for (let y = top; y < bottom; y++)
      for (let x = 40 + 150 * (b.day - 1) + 2; x < 40 + 150 * b.day - 1; x++)
        paint(x, y, (x + y) % 9 === 0 ? [255, 255, 255] : b.color);
  }
  return { width, height, data };
}

test("시간표 이미지 분석은 수업 블록과 10분 이상 겹치는 교시만 제외하고 다크 모드도 인식", () => {
  const pad = (n: number) => String(n).padStart(2, "0");
  const slots = [1, 2, 3, 4, 5].flatMap((day) =>
    Array.from({ length: 12 }, (_, i) => ({
      slot: day * 100 + i + 1,
      startsAt: `${pad(9 + i)}:30:00`,
      endsAt: `${pad(10 + i)}:20:00`,
    })),
  );
  const original = structuredClone(slots);
  const blocks = [
    { day: 1, from: 9.5, to: 11 + 20 / 60, color: [240, 135, 122] },
    { day: 3, from: 14.5, to: 15 + 20 / 60, color: [127, 209, 191] },
    { day: 5, from: 18.25, to: 20, color: [235, 196, 106] },
  ];
  for (const dark of [false, true]) {
    const result = analyzeTimetable(
      timetableImage({ dark, blocks }),
      slots,
      "hour",
    );
    assert.ok(result.ok);
    assert.equal(result.blocks, 3);
    assert.equal(result.grid, "hour");
    assert.deepEqual(result.busy, [101, 102, 306, 510, 511]);
    assert.equal(result.available.length, 60 - 5);
  }
  assert.deepEqual(slots, original);
});

test("정각 수업도 선택한 시간형 눈금으로 해석해 겹치는 첫 교시를 제외한다", () => {
  const slots = [101, 102, 103, 104].map((slot, i) => ({
    slot,
    startsAt: `${9 + i}:30:00`,
    endsAt: `${10 + i}:20:00`,
  }));
  const image = timetableImage({
    blocks: [{ day: 1, from: 10, to: 12, color: [240, 135, 122] }],
  });
  const hourly = analyzeTimetable(image, slots, "hour");
  const periods = analyzeTimetable(image, slots, "period");
  assert.ok(hourly.ok && periods.ok);
  assert.deepEqual(hourly.busy, [101, 102, 103]);
  assert.deepEqual(hourly.available, [104]);
  assert.deepEqual(periods.busy, [102, 103]);
});

test("교시 단위 격자·연한 블록 캡처는 블록이 걸친 교시를 그대로 제외", () => {
  // 시간 열 135px·요일 열 153px×5·머리글 60px·1교시 170px, 옅은 격자선·파스텔 블록과 왼쪽 진한 막대, 아래가 잘린 블록
  const time = 135,
    col = 153,
    head = 60,
    row = 170,
    width = time + col * 5,
    height = head + row * 10 + 60,
    data = new Uint8ClampedArray(width * height * 4);
  const paint = (x: number, y: number, c: number[]) => {
    const i = (y * width + x) * 4;
    data[i] = c[0];
    data[i + 1] = c[1];
    data[i + 2] = c[2];
    data[i + 3] = 255;
  };
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) paint(x, y, [255, 255, 255]);
  for (let d = 0; d <= 5; d++)
    for (let y = 0; y < height; y++)
      paint(Math.min(width - 1, time + col * d), y, [250, 250, 250]);
  for (let r = 0; r <= 10; r++)
    for (let x = 0; x < width; x++) paint(x, head + row * r, [250, 250, 250]);
  for (let d = 0; d < 5; d++)
    for (let y = 20; y < 40; y++)
      for (let x = time + col * d + 65; x < time + col * d + 85; x++)
        paint(x, y, [150, 150, 150]);
  const block = (
    day: number,
    from: number,
    to: number,
    fill: number[],
    bar: number[],
  ) => {
    for (
      let y = head + row * (from - 1);
      y < Math.min(height, head + row * to);
      y++
    )
      for (let x = time + col * (day - 1); x < time + col * day; x++)
        paint(x, y, x < time + col * (day - 1) + 4 ? bar : fill);
  };
  block(1, 6, 7, [250, 238, 253], [200, 167, 219]);
  block(2, 5, 6, [233, 251, 234], [90, 190, 100]);
  block(2, 7, 8, [255, 253, 231], [230, 200, 40]);
  block(5, 9, 12, [235, 247, 255], [60, 160, 220]);
  const pad = (n: number) => String(n).padStart(2, "0");
  const slots = [1, 2, 3, 4, 5].flatMap((day) =>
    Array.from({ length: 12 }, (_, i) => ({
      slot: day * 100 + i + 1,
      startsAt: `${pad(9 + i)}:30:00`,
      endsAt: `${pad(10 + i)}:20:00`,
    })),
  );
  const result = analyzeTimetable({ width, height, data }, slots, "period");
  assert.ok(result.ok);
  assert.equal(result.grid, "period");
  assert.deepEqual(result.busy, [106, 107, 205, 206, 207, 208, 509, 510, 511]);
});

test("시간표 이미지 분석은 시간표가 아니거나 수업 블록이 없는 이미지를 거부", () => {
  const slots = [{ slot: 101, startsAt: "09:30:00", endsAt: "10:20:00" }];
  assert.deepEqual(analyzeTimetable(timetableImage(), slots, "hour"), {
    ok: false,
    reason: "blocks",
  });
  assert.deepEqual(
    analyzeTimetable(
      timetableImage({
        labels: false,
        blocks: [{ day: 1, from: 10, to: 12, color: [240, 135, 122] }],
      }),
      slots,
      "hour",
    ),
    { ok: false, reason: "start" },
  );
  const noise = {
    width: 300,
    height: 300,
    data: Uint8ClampedArray.from({ length: 300 * 300 * 4 }, (_, i) =>
      i % 4 === 3 ? 255 : (i * 7919) % 256,
    ),
  };
  assert.equal(analyzeTimetable(noise, slots, "hour").ok, false);
  const plain = {
    width: 300,
    height: 300,
    data: new Uint8ClampedArray(300 * 300 * 4).fill(255),
  };
  assert.equal(analyzeTimetable(plain, slots, "hour").ok, false);
});

test("oRPC 목록은 커서 예약 문자를 보존한다", async () => {
  const original = globalThis.fetch;
  const cursor = "a+/= ?#%";
  globalThis.fetch = async (url) => {
    const data = new URL((url as Request).url).searchParams.get("data");
    assert.ok(data);
    assert.deepEqual(JSON.parse(data), { json: { cursor } });
    return Response.json({ json: { data: [], nextCursor: null } });
  };
  try {
    await rpc.projects.list({ cursor });
  } finally {
    globalThis.fetch = original;
  }
});
test("교시 옵션은 날짜의 요일·빈 날짜의 화면별 동작·시간 표시를 유지한다", () => {
  const slots = [101, 201].map((slot) => ({
    slot,
    startsAt: "09:30:00",
    endsAt: "10:20:00",
  }));
  const render = (
    props: Omit<ComponentProps<typeof SlotOptions>, "slots"> & {
      slots?: ComponentProps<typeof SlotOptions>["slots"];
    },
  ) => renderToStaticMarkup(createElement(SlotOptions, { slots, ...props }));
  const monday = render({ date: "2026-10-12" });
  assert.match(monday, /월요일 1교시 · 09:30~10:20/);
  assert.doesNotMatch(monday, /화요일/);
  assert.equal(render({ date: "" }), "");
  assert.equal(
    (render({ date: "", allowUndated: true }).match(/<option/g) || []).length,
    2,
  );
  assert.equal(render({ date: "invalid" }), "");
  assert.equal(render({ slots: [], date: "2026-10-12" }), "");
});

test("팝업은 접근 가능한 제목·열기·닫기 버튼을 제공하고 처음에는 닫혀 있다", () => {
  const html = renderToStaticMarkup(
    createElement(Popup, {
      title: "모임 신고",
      // biome-ignore lint/correctness/noChildrenProp: React.createElement의 타입은 필수 children을 props로 요구한다.
      children: createElement("p", null, "신고 내용"),
    }),
  );
  assert.match(
    html,
    /<button[^>]*aria-haspopup="dialog"[^>]*>모임 신고<\/button>/,
  );
  const dialogLabel = html.match(/<dialog[^>]*aria-labelledby="([^"]+)"/);
  assert.ok(dialogLabel);
  const titleId = dialogLabel[1];
  assert.ok(html.includes(`<h2 id="${titleId}">모임 신고</h2>`));
  assert.match(html, />닫기<\/button>/);
  assert.match(html, /신고 내용/);
  assert.doesNotMatch(html, /<dialog[^>]* open/);
});

test("선택 정보 삭제 확인은 저장된 정보가 있고 동의를 철회할 때만 띄운다", () => {
  const empty: Me = {
    id: "me",
    role: "student",
    email: "student.demo@tukorea.ac.kr",
    displayName: null,
    department: null,
    entryYear: null,
    interests: [],
    optionalProfileConsent: true,
    creationRestricted: false,
  };
  const saved: Partial<Me>[] = [
    { displayName: "모잇" },
    { department: "컴퓨터공학부" },
    { entryYear: 2024 },
    { interests: ["웹"] },
  ];
  for (const values of saved) {
    const me = { ...empty, ...values };
    assert.equal(withdrawalConfirmation(me, true), null);
    assert.ok(withdrawalConfirmation(me, false));
  }
  assert.equal(withdrawalConfirmation(empty, true), null);
  assert.equal(withdrawalConfirmation(empty, false), null);
});

test("변경 폐기 확인 창은 제목·안내와 삭제·계속 변경 버튼을 제공한다", () => {
  const html = renderToStaticMarkup(
    createElement(ConfirmDialog, {
      open: false,
      title: "변경한 내용을 삭제하겠습니까?",
      message: "지금 돌아가면 변경한 내용이 모두 삭제됩니다.",
      confirmLabel: "삭제",
      cancelLabel: "계속 변경",
      onConfirm: () => {},
      onCancel: () => {},
    }),
  );
  assert.match(html, /<dialog[^>]*role="alertdialog"/);
  assert.match(html, /<h2[^>]*>변경한 내용을 삭제하겠습니까\?<\/h2>/);
  assert.match(html, /지금 돌아가면 변경한 내용이 모두 삭제됩니다\./);
  assert.ok(
    html.indexOf(">삭제</button>") < html.indexOf(">계속 변경</button>"),
  );
  assert.doesNotMatch(html, /<dialog[^>]* open/);
});

test("참여자 항목 전체가 안전 메뉴를 열고 본인은 읽기 전용으로 표시한다", () => {
  const member = {
    userId: "other",
    memberNo: 2,
    isHost: false,
    profile: { department: "컴퓨터공학과", entryYear: 2026, interests: ["웹"] },
  };
  const render = (me: string, host = false) =>
    renderToStaticMarkup(
      createElement(Participant, {
        member,
        me,
        host,
        meetingId: "id",
        listPath: "/meetings",
        reload: () => {},
      }),
    );
  const html = render("me", true),
    trigger = html.slice(0, html.indexOf("<dialog"));
  assert.match(trigger, /<button[^>]*aria-haspopup="dialog"/);
  assert.match(trigger, /참여자 2/);
  assert.match(trigger, /컴퓨터공학과/);
  assert.match(trigger, /위임·안전/);
  assert.match(html, /사용자 차단/);
  assert.match(html, /참여자 내보내기/);
  assert.ok(
    html.indexOf("<h3>개설자 위임</h3>") <
      html.indexOf("<h3>참여자 내보내기</h3>"),
  );
  assert.ok(
    html.indexOf("<h3>참여자 내보내기</h3>") <
      html.indexOf("<h3>사용자 신고</h3>"),
  );
  assert.ok(
    html.indexOf("<h3>사용자 신고</h3>") < html.indexOf("<h3>사용자 차단</h3>"),
  );
  const memberView = render("me");
  assert.doesNotMatch(memberView, /참여자 내보내기/);
  assert.match(memberView, /안전 메뉴 ›/);
  const mine = render("other");
  assert.match(mine, /참여자 2 · 나/);
  assert.doesNotMatch(mine, /<button|<dialog/);
});

test("공통 계정 조회는 설정·계정을 병렬 요청하고 취소 신호와 응답을 보존한다", async () => {
  const original = globalThis.fetch,
    controller = new AbortController(),
    calls: string[] = [];
  let resolveConfig!: (value: Response) => void;
  const config = new Promise<Response>((resolve) => {
    resolveConfig = resolve;
  });
  globalThis.fetch = async (url) => {
    calls.push(new URL((url as Request).url).pathname);
    assert.ok(!(url as Request).signal.aborted);
    if (new URL((url as Request).url).pathname.endsWith("/configuration"))
      return config;
    return Response.json({
      json: { id: "student", role: "student" },
    });
  };
  try {
    const pending = loadAccountContext(controller.signal);
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.deepEqual(calls, ["/api/orpc/configuration", "/api/orpc/me"]);
    resolveConfig(Response.json({ json: { school: null, term: null } }));
    assert.deepEqual(await pending, {
      c: { school: null, term: null },
      me: { id: "student", role: "student" },
    });
  } finally {
    globalThis.fetch = original;
  }
});

test("공통 일정 입력은 날짜 범위·요일 필터와 화면별 초기값을 유지한다", () => {
  const props = {
    prefix: "meeting",
    range: { min: "2026-10-19", max: "2026-11-16" },
    slots: [101, 201].map((slot) => ({
      slot,
      startsAt: "09:30:00",
      endsAt: "10:20:00",
    })),
  };
  const ordinary = renderToStaticMarkup(
    createElement(DateSlotFields, { ...props, allowUndated: true }),
  );
  assert.match(
    ordinary,
    /<input[^>]*min="2026-10-19" max="2026-11-16"[^>]*name="date"/,
  );
  assert.equal((ordinary.match(/<option/g) || []).length, 3);
  const hosted = renderToStaticMarkup(
    createElement(DateSlotFields, {
      ...props,
      prefix: "hosted",
      initialDate: "2026-10-19",
      initialSlot: 101,
      dateLabel: "활동일",
      slotLabel: "활동 교시",
    }),
  );
  assert.match(hosted, /for="hosted-date">활동일/);
  assert.match(hosted, /value="2026-10-19"/);
  assert.match(hosted, /<option value="101" selected=""/);
  assert.doesNotMatch(hosted, /화요일/);
});

test("참여 안내는 정원·조율·확정 시간별 다음 행동을 제공한다", () => {
  const meeting = {
    capacity: 3,
    memberCount: 2,
    state: "undecided",
    canJoin: false,
    overlapsMyAvailability: false,
  } as MeetingSummary;
  const render = (changes: Partial<MeetingSummary>) =>
    renderToStaticMarkup(
      createElement(JoinGuidance, { meeting: { ...meeting, ...changes } }),
    );
  assert.match(render({ memberCount: 3 }), /정원이 모두/);
  assert.match(render({ state: "proposing" }), /조율하고 있어/);
  const unavailable = render({ state: "confirmed" });
  assert.match(unavailable, /href="\/profile#availability"/);
  assert.match(
    render({ state: "confirmed", overlapsMyAvailability: true }),
    /href="\/meetings"/,
  );
  assert.doesNotMatch(render({ canJoin: true }), /<a/);
});

test("인증번호 오류는 로그인 화면으로 되돌리지 않고 세션 만료만 로그인으로 연결한다", () => {
  const render = (code: string) =>
    renderToStaticMarkup(
      createElement(Feedback, {
        error: new RequestError("인증 실패", 401, code),
      }),
    );
  assert.doesNotMatch(render("OTP_INVALID"), /href="\/login"/);
  assert.match(render("UNAUTHENTICATED"), /href="\/login"/);
});

test("후보가 없는 날짜는 사유와 다른 날짜 선택을 안내한다", () => {
  const html = renderToStaticMarkup(
    createElement(DateSlotFields, {
      prefix: "empty",
      range: { min: "2026-11-13", max: "2026-12-01" },
      slots: [{ slot: 101, startsAt: "09:00", endsAt: "10:00" }],
      initialDate: "2026-11-14",
    }),
  );
  assert.match(html, /aria-describedby="empty-slot-help"/);
  assert.match(html, /가능한 교시가 없습니다.*다른 날짜/);
  assert.equal((html.match(/<option/g) || []).length, 1);
});

test("상세 권한 오류는 지정한 목록으로 복귀하고 일반 연결 오류는 재시도한다", () => {
  const render = (error: Error) =>
    renderToStaticMarkup(
      createElement(LoadFeedback, {
        state: { error, loading: false, reload: () => {} },
        recovery: { href: "/meetings/manage", label: "모임 목록" },
      }),
    );
  for (const status of [403, 404])
    assert.match(
      render(new RequestError("조회 실패", status, "NOT_FOUND")),
      /href="\/meetings\/manage"/,
    );
  assert.doesNotMatch(render(new Error("연결 실패")), /href=/);
});

test("학교 날짜와 시각은 브라우저 시간대와 무관하게 날짜 경계를 적용한다", () => {
  const at = new Date("2026-11-13T16:00:00Z");
  assert.equal(schoolDate("Asia/Seoul", at), "2026-11-14");
  assert.equal(schoolDate("America/Los_Angeles", at), "2026-11-13");
  assert.notEqual(
    formatTimestamp(at.toISOString(), "Asia/Seoul"),
    formatTimestamp(at.toISOString(), "America/Los_Angeles"),
  );
});

test("로그인 복귀는 역할에 맞는 내부 화면만 허용한다", async () => {
  const { accountDestination, loginPath } = await import(
    "../../shared/account"
  );
  for (const path of [
    "/home",
    "/profile#availability",
    "/meetings?type=study",
    "/meetings/new",
    "/meetings/manage/abc-123",
    "/meetings/institution/abc-123",
  ])
    assert.equal(accountDestination("student", path), path);
  for (const path of [
    "/institutions",
    "/institutions/esg",
    "/institutions/projects/new",
    "/institutions/meetings/projects/abc-123",
    "/institutions/meetings/abc-123",
  ])
    assert.equal(accountDestination("institution", path), path);
  for (const path of [
    undefined,
    "",
    "https://example.com",
    "//example.com",
    "/\\example.com",
    "/meetings/../login",
    "/meetings/%2e%2e/login",
    "/meetings\n",
    "/login",
    "/api/orpc/me",
    "/institutions",
    "/meetings/manage/../../institutions",
  ])
    assert.equal(accountDestination("student", path), "/home");
  assert.equal(
    accountDestination("institution", "/meetings/manage"),
    "/institutions",
  );
  const path = "/meetings/manage/abc?type=study#comments";
  assert.equal(
    new URL(loginPath(path), "http://localhost").searchParams.get("next"),
    path,
  );
});

test("조율 패널은 역할과 상태에 맞는 거절·재조율 및 동의 초기화를 안내한다", async () => {
  const { Coordination } = await import("../app/components/meeting");
  const base = {
    state: "proposing",
    memberCount: 2,
    intersectionSlots: [],
    proposal: {
      id: "p",
      date: "2026-11-16",
      slot: 101,
      acceptedMemberNos: [2],
      myAccepted: true,
    },
  };
  const render = (host: boolean, m = base) =>
    renderToStaticMarkup(
      createElement(Coordination, {
        m: m as never,
        c: {} as never,
        version: '"v1"',
        host,
        reload: () => {},
        onNotice: () => {},
      }),
    );
  const member = render(false);
  assert.match(member, /이 시간은 어려워요/);
  assert.match(member, /진행 현황: 1\/2명 수락 · 1명 확인 중 · 나는 수락함/);
  assert.match(member, /모든 참여자의 기존 수락을 취소/);
  assert.doesNotMatch(member, /제안 철회/);
  assert.doesNotMatch(member, /class="button danger"[^>]*>이 시간은 어려워요/);
  const host = render(true);
  assert.match(host, /제안 철회/);
  assert.doesNotMatch(host, /이 시간은 어려워요<\/button>/);
  const confirmed = {
    ...base,
    state: "confirmed",
    proposal: null,
  } as unknown as typeof base;
  assert.match(render(true, confirmed), /일정 취소하고 다시 조율/);
  assert.match(render(true, confirmed), /새 대안은 다시 전원 수락/);
  assert.equal(render(false, confirmed), "");
  const soloUndecided = {
    ...base,
    state: "undecided",
    memberCount: 1,
    proposal: null,
  } as unknown as typeof base;
  assert.match(render(true, soloUndecided), /참여자가 2명 이상 모이면/);
  assert.match(render(true, soloUndecided), /href="\/profile#availability"/);
  const memberUndecided = {
    ...base,
    state: "undecided",
    memberCount: 2,
    intersectionSlots: [101],
    proposal: null,
  } as unknown as typeof base;
  assert.match(
    render(false, memberUndecided),
    /개설자가 함께 가능한 시간 중 하나를 확정/,
  );
  assert.match(render(false, memberUndecided), /href="\/profile#availability"/);
});

test("보호 화면 목적지 헤더는 클라이언트 값 대신 실제 요청 경로로 덮어쓴다", async () => {
  const { proxy } = await import("../proxy");
  const { NextRequest } = await import("next/server");
  const response = proxy(
    new NextRequest("http://localhost/meetings/manage/abc?type=study", {
      headers: { "x-moit-path": "//example.com" },
    }),
  );
  assert.equal(
    response.headers.get("x-middleware-request-x-moit-path"),
    "/meetings/manage/abc?type=study",
  );
});

test("차선 가능 시간표·유형별 추천 후보·시간표 클릭 연동을 렌더링한다", async (t) => {
  const { Coordination } = await import("../app/components/meeting");
  const termSlots = [
    { slot: 101, startsAt: "09:30:00", endsAt: "10:20:00" },
    { slot: 102, startsAt: "10:30:00", endsAt: "11:20:00" },
    { slot: 104, startsAt: "12:30:00", endsAt: "13:20:00" },
    { slot: 301, startsAt: "09:30:00", endsAt: "10:20:00" },
  ];
  const range = { min: "2026-10-19", max: "2026-11-16" };
  assert.equal(upcomingDateForSlot(range, 101), "2026-10-19");
  assert.equal(upcomingDateForSlot(range, 301), "2026-10-21");
  const studyCandidates = buildCandidateSuggestions({
    range,
    termSlots,
    candidateSlotIds: [101, 102, 301],
    meetingType: "study",
  });
  assert.equal(studyCandidates[0].slot, 101);
  assert.equal(studyCandidates[0].badge, "2연강 추천");
  const lunchCandidates = buildCandidateSuggestions({
    range,
    termSlots,
    candidateSlotIds: [101, 104],
    meetingType: "lunch",
  });
  assert.equal(lunchCandidates[0].slot, 104);
  assert.equal(lunchCandidates[0].badge, "점심 추천");

  const nearHtml = renderToStaticMarkup(
    createElement(CommonTimes, {
      termSlots,
      slots: [],
      nearIntersection: { slots: [104], availableCount: 2, memberCount: 3 },
      onSlotPick: () => {},
      pickedSlot: 104,
    }),
  );
  assert.match(nearHtml, /3명 중 2명이 가능한 차선 교시\(1개\)/);
  assert.match(nearHtml, /개별 가능 시간은 공개하지 않고/);
  assert.match(nearHtml, /<button[^>]*aria-pressed="true"/);

  t.mock.timers.enable({ apis: ["Date"], now: Date.parse(range.min) });
  const hostProposalHtml = renderToStaticMarkup(
    createElement(Coordination, {
      m: {
        state: "undecided",
        type: "lunch",
        memberCount: 3,
        intersectionSlots: [],
        nearIntersection: { slots: [104], availableCount: 2, memberCount: 3 },
        term: {
          id: "term",
          startsOn: "2026-09-01",
          endsOn: "2026-12-31",
          slots: termSlots,
        },
        proposal: null,
      } as never,
      c: { school: { timezone: "Asia/Seoul" } } as never,
      version: '"v1"',
      host: true,
      reload: () => {},
      onNotice: () => {},
    }),
  );
  assert.match(hostProposalHtml, /3명 중 2명 가능한 차선 추천/);
  assert.match(hostProposalHtml, /점심 추천/);
  assert.match(hostProposalHtml, /제안하면 개설자는 자동 수락되며/);
});

test("oRPC 세션 오류는 로그인 안내에 사용하는 RequestError로 변환한다", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async (url) =>
    new URL((url as Request).url).pathname.endsWith("/me")
      ? Response.json(
          {
            json: {
              defined: false,
              message: "로그인이 필요합니다.",
              status: 401,
              code: "UNAUTHORIZED",
              data: {
                code: "UNAUTHORIZED",
                httpStatus: 401,
                appCode: "UNAUTHENTICATED",
              },
            },
          },
          { status: 401 },
        )
      : Response.json({ json: { term: null } });
  try {
    await assert.rejects(
      loadAccountContext(new AbortController().signal),
      (e) => {
        const error = requestError(e);
        assert.ok(error instanceof RequestError);
        assert.equal(error.status, 401);
        assert.equal(error.code, "UNAUTHENTICATED");
        assert.equal(error.message, "로그인이 필요합니다.");
        return true;
      },
    );
  } finally {
    globalThis.fetch = original;
  }
});

test("계정 화면을 떠나면 진행 중인 두 oRPC 요청을 모두 취소한다", async () => {
  const original = globalThis.fetch;
  const signals: AbortSignal[] = [];
  globalThis.fetch = async (request) => {
    const signal = (request as Request).signal;
    assert.ok(signal);
    signals.push(signal);
    return new Promise<Response>((_, reject) =>
      signal.addEventListener("abort", () => reject(signal.reason), {
        once: true,
      }),
    );
  };
  const controller = new AbortController();
  try {
    const pending = loadAccountContext(controller.signal);
    await new Promise<void>((resolve) => setImmediate(resolve));
    controller.abort();
    await assert.rejects(pending);
    assert.equal(signals.length, 2);
    assert.ok(signals.every((signal) => signal.aborted));
  } finally {
    globalThis.fetch = original;
  }
});

test("단계가 바뀐 직후의 연속 클릭만 무시하고 키보드 조작은 막지 않는다", () => {
  assert.equal(isRepeatedClick(2, 120), true);
  // 터치 화면에서는 연속으로 눌러도 클릭 횟수가 1로 전달될 수 있다.
  assert.equal(isRepeatedClick(1, 120), true);
  assert.equal(isRepeatedClick(1, 500), false);
  assert.equal(isRepeatedClick(0, 120), false);
});

test("제출 뒤 다른 화면으로 이동하는 동안에는 다시 제출하지 못하게 한다", () => {
  assert.equal(isBusy("submitting"), true);
  assert.equal(isBusy(statusAfterSubmit("/meetings/manage/1")), true);
  // 이동하지 않는 저장은 끝나는 즉시 다시 제출할 수 있다.
  assert.equal(isBusy(statusAfterSubmit(undefined)), false);
  assert.equal(isBusy("idle"), false);
  assert.equal(isBusy(new Error("실패")), false);
});

test("이동하지 못한 폼은 처리 중 표시를 끝내되 다시 제출하지 못하게 한다", () => {
  assert.equal(isBusy("stalled"), false);
  assert.equal(isLocked("stalled"), true);
  assert.equal(isLocked("submitting"), true);
  assert.equal(isLocked(statusAfterSubmit("/meetings/manage/1")), true);
  assert.equal(isLocked(statusAfterSubmit(undefined)), false);
  assert.equal(isLocked("idle"), false);
  assert.equal(isLocked(new Error("실패")), false);
});

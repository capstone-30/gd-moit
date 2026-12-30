import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  SubmissionList,
  submissionHeadline,
} from "../app/components/hosted-meeting-manager";
import {
  NoticeCard,
  NoticeForm,
  ProjectNotices,
} from "../app/components/hosted-meetings";
import Dashboard from "../app/institutions/dashboard";
import {
  esgHeadline,
  isRecorded,
  periodLabel,
  periodMonths,
  previousMonth,
  recordedMonths,
  summarizeDemo as summarizeEsgDemo,
  termMonths,
  termOf,
  termRecorded,
} from "../app/institutions/demo";

type DemoType = Parameters<typeof summarizeEsgDemo>[1];
const summarizeDemo = (month: string, type: DemoType) => {
  const { areas, ...summary } = summarizeEsgDemo([month], type);
  return summary;
};
const autumn = ["2026-09", "2026-10", "2026-11"];

test("기관 시연은 월·유형을 함께 적용하고 지표와 주제별 합계를 일치시킨다", () => {
  assert.deepEqual(summarizeDemo("2026-10", "study"), {
    meetings: 2,
    confirmed: 2,
    members: 7,
    fillRate: 100,
    topics: [
      {
        topic: "학습 나눔",
        area: "S",
        meetings: 1,
        members: 4,
        confirmed: 1,
      },
      {
        topic: "자원순환 실천",
        area: "E",
        meetings: 1,
        members: 3,
        confirmed: 1,
      },
    ],
  });
  assert.equal(summarizeEsgDemo(autumn, "").fillRate, 81);
  for (const months of [
    autumn,
    recordedMonths,
    ...recordedMonths.map((m) => [m]),
  ]) {
    for (const type of [
      "",
      "study",
      "coffee",
      "lunch",
      "reflection",
    ] as const) {
      const { areas, ...s } = summarizeEsgDemo(months, type);
      assert.deepEqual(
        areas.map((a) => a.area),
        ["E", "S", "G"],
      );
      for (const key of ["members", "meetings", "confirmed"] as const) {
        assert.equal(
          areas.reduce((n, a) => n + a[key], 0),
          s[key],
        );
      }
      assert.equal(
        s.topics.reduce((n, t) => n + t.members, 0),
        s.members,
      );
      assert.equal(
        s.topics.reduce((n, t) => n + t.meetings, 0),
        s.meetings,
      );
      assert.equal(
        s.topics.reduce((n, t) => n + t.confirmed, 0),
        s.confirmed,
      );
    }
  }
  assert.deepEqual(summarizeDemo("2026-11", ""), {
    meetings: 0,
    confirmed: 0,
    members: 0,
    fillRate: 0,
    topics: [],
  });
  assert.deepEqual(summarizeDemo("2026-10", "reflection"), {
    meetings: 1,
    confirmed: 1,
    members: 3,
    fillRate: 100,
    topics: [
      {
        topic: "공동체 운영 회고",
        area: "G",
        meetings: 1,
        members: 3,
        confirmed: 1,
      },
    ],
  });
});

test("기관 지표는 합성 데이터이며 평가 점수·고유 인원으로 해석하지 않도록 고지한다", () => {
  const html = renderToStaticMarkup(createElement(Dashboard));
  assert.match(html, /시연용 예시 숫자/);
  assert.match(html, /실제 학교 활동이나 ESG 평가 점수가 아니에요/);
  assert.match(html, /같은 학생이 여러 번 들어갈 수 있고/);
  assert.match(html, /실제로 참석한 사람 수는 아니에요/);
  assert.match(html, /활동을 마쳤다는 뜻도 아니에요/);
});

test("학기는 3월과 9월에 시작하고 2학기는 다음 해 2월까지 이어진다", () => {
  assert.deepEqual(termMonths(termOf("2026-10")), [
    "2026-09",
    "2026-10",
    "2026-11",
    "2026-12",
    "2027-01",
    "2027-02",
  ]);
  for (const [month, label] of [
    ["2026-02", "2025년 2학기 전체"],
    ["2026-03", "2026년 1학기 전체"],
    ["2026-08", "2026년 1학기 전체"],
    ["2026-09", "2026년 2학기 전체"],
    ["2027-01", "2026년 2학기 전체"],
  ])
    assert.equal(periodLabel({ term: termOf(month), month: "" }), label);
  assert.equal(previousMonth("2026-01"), "2025-12");
});

test("합성 기록이 있는 달과 학기만 고를 수 있다", () => {
  assert.equal(recordedMonths[0], "2025-10");
  assert.equal(recordedMonths.at(-1), "2026-12");
  assert.equal(recordedMonths.length, 15);
  // 모임이 없던 달도 기록이 있으면 0건으로 볼 수 있다.
  assert.equal(isRecorded("2026-11"), true);
  assert.equal(isRecorded("2025-09"), false);
  assert.equal(isRecorded("2027-01"), false);
  assert.equal(termRecorded(termOf("2025-10")), true);
  assert.equal(termRecorded(termOf("2025-08")), false);
  assert.equal(termRecorded(termOf("2027-03")), false);
});

test("제목은 지난달과 비교하고 비교할 수 없으면 건수만 말한다", () => {
  const headline = (month: string, type: DemoType = "", term = termOf(month)) =>
    esgHeadline(
      { term, month },
      summarizeEsgDemo(periodMonths({ term, month }), type).members,
      month ? summarizeEsgDemo([previousMonth(month)], type).members : 0,
    ).join(" ");
  assert.equal(headline("2026-10"), "10월 참여가 9월보다 5건 늘었어요");
  assert.equal(headline("2026-06"), "6월 참여가 5월보다 6건 줄었어요");
  assert.equal(headline("2026-12", "coffee"), "12월에는 2건 참여했어요");
  assert.equal(headline("2026-04", "coffee"), "4월 참여는 3월과 같아요");
  assert.equal(headline("2026-11"), "11월에는 참여한 활동이 없어요");
  assert.equal(headline("2025-12"), "2025년 12월 참여가 11월보다 5건 줄었어요");
  assert.equal(
    headline("", "", termOf("2026-03")),
    "2026년 1학기에는 모두 47건 참여했어요",
  );
  assert.equal(
    headline("", "", termOf("2026-09")),
    "2026년 2학기에는 모두 34건 참여했어요",
  );
});

test("첫 화면은 기록이 있는 달만 막대 버튼으로 보여 주고 고른 달을 알린다", () => {
  const html = renderToStaticMarkup(createElement(Dashboard));
  const bars = [
    ...html.matchAll(/aria-label="(\d+월 참여 \d+건)" aria-pressed="(\w+)"/g),
  ].map(([, label, pressed]) => [label, pressed]);
  assert.deepEqual(bars, [
    ["9월 참여 10건", "false"],
    ["10월 참여 15건", "true"],
    ["11월 참여 0건", "false"],
    ["12월 참여 9건", "false"],
  ]);
  assert.match(html, /aria-label="월 고르기: 2026년 10월"/);
  assert.match(html, /aria-label="다음 학기" aria-disabled="true"/);
  assert.match(html, /aria-label="이전 학기" aria-disabled="false"/);
});

import { documentsComplete } from "../../shared/activity-documents";
import { hostedActivities } from "../../shared/hosted-activities";
import { schoolDate } from "../app/components/calendar";
import {
  DocumentRequirementsSummary,
  Notices,
  ReportForm,
} from "../app/components/hosted-meetings";
import { QueryProvider } from "../app/components/trpc";

test("템플릿 기본 서류와 현재 요구에 따른 완료 상태를 구분한다", () => {
  assert.deepEqual(hostedActivities.general.requirements, {
    activity: false,
    expenses: false,
  });
  assert.deepEqual(hostedActivities.plogging.requirements, {
    activity: true,
    expenses: false,
  });
  for (const type of ["mentoring", "learning"] as const)
    assert.deepEqual(hostedActivities[type].requirements, {
      activity: true,
      expenses: true,
    });
  const reportOnly = { activitySubmitted: true, expensesSubmitted: false };
  assert.equal(
    documentsComplete(hostedActivities.plogging.requirements, reportOnly),
    true,
  );
  assert.equal(
    documentsComplete(hostedActivities.mentoring.requirements, reportOnly),
    false,
  );
  assert.equal(
    documentsComplete(hostedActivities.general.requirements, reportOnly),
    false,
  );
  assert.equal(
    documentsComplete(hostedActivities.plogging.requirements, null),
    false,
  );
  const requirements = { activity: false, expenses: true };
  const html = renderToStaticMarkup(
    createElement(DocumentRequirementsSummary, { requirements }),
  );
  assert.match(html, /활동비 사용 내역서/);
  assert.doesNotMatch(html, /활동 보고서/);
  const notices = (onRefresh?: () => void) =>
    renderToStaticMarkup(
      createElement(
        QueryProvider,
        null,
        createElement(Notices, { id: "m", onRefresh }),
      ),
    );
  assert.doesNotMatch(notices(), /공지 새로고침/);
  assert.match(
    notices(() => {}),
    /공지 새로고침/,
  );
  assert.doesNotMatch(notices(), /공지사항 (?:작성|수정|삭제)/);
  const project = renderToStaticMarkup(
    createElement(
      QueryProvider,
      null,
      createElement(ProjectNotices, { projectId: "p", onCreate: () => {} }),
    ),
  );
  assert.match(project, /aria-label="공지사항 작성"/);
  assert.doesNotMatch(project, /공지 새로고침/);
});

test("학생 제출 양식은 비활성 서류를 숨기고 입력을 보존하며 제출을 막는다", () => {
  const meeting = {
    id: "m",
    title: "활동",
    date: null,
    slot: null,
    place: null,
    placeId: null,
    capacity: 2,
    memberCount: 2,
    isMember: true,
    term: { id: "t", startsOn: "2026-09-01", endsOn: "2026-12-31", slots: [] },
    etag: "version",
    canSchedule: true,
    canSubmit: true,
    expiresAt: "2026-12-31",
    myDocuments: {
      activitySubmitted: true,
      expensesSubmitted: true,
      content: "기존 활동",
      outcome: "기존 성과",
      expenses: [{ date: "2026-10-25", description: "재료", amount: 1000 }],
      submittedAt: "2026-10-25",
      updatedAt: "2026-10-25",
      etag: "v",
    },
  };
  for (const documentRequirements of [
    { activity: true, expenses: false },
    { activity: false, expenses: true },
  ]) {
    const html = renderToStaticMarkup(
      createElement(ReportForm, {
        action: { meetingId: "m" },
        meeting: { ...meeting, documentRequirements },
        reload: () => {},
      }),
    );
    const fields = [
      ...html.matchAll(/<fieldset\b([^>]*)><div[^>]*><h3>([^<]*)<\/h3>/g),
    ];
    assert.equal(fields.length, 2);
    for (const [, attributes, title] of fields) {
      const active =
        title === "활동 보고서"
          ? documentRequirements.activity
          : documentRequirements.expenses;
      assert.equal(/hidden=""/.test(attributes), !active);
      assert.equal(/disabled=""/.test(attributes), !active);
    }
    assert.match(html, /name="content">기존 활동<\/textarea>/);
    assert.match(html, /name="outcome">기존 성과<\/textarea>/);
    assert.match(html, /value="재료"/);
    assert.ok(html.includes(`max="${schoolDate("UTC")}"`));
    assert.match(html, /aria-describedby="expense-date-help"/);
    assert.doesNotMatch(html, /<form[^>]*><fieldset[^>]*disabled=""/);
  }
  const none = renderToStaticMarkup(
    createElement(ReportForm, {
      meeting: {
        ...meeting,
        documentRequirements: { activity: false, expenses: false },
      },
      reload: () => {},
    }),
  );
  assert.match(none, /현재 제출을 요구하는 서류가 없습니다/);
  assert.doesNotMatch(none, /<form|<textarea|type="submit"/);
  for (const date of [null, "2026-12-01"]) {
    const waiting = renderToStaticMarkup(
      createElement(ReportForm, {
        meeting: {
          ...meeting,
          date,
          slot: date ? 101 : null,
          place: date ? "도서관" : null,
          canSubmit: false,
          documentRequirements: { activity: true, expenses: false },
        },
        reload: () => {},
      }),
    );
    assert.match(
      waiting,
      date ? /활동일부터 서류를 제출/ : /일정과 장소를 먼저 설정/,
    );
    assert.doesNotMatch(waiting, /<form|<textarea|type="submit"/);
  }
});

test("담당자 제출 현황은 요구 서류별 상태와 제출한 서류 열람을 제공한다", () => {
  const documents = {
    activitySubmitted: true,
    expensesSubmitted: false,
    content: "활동",
    outcome: "성과",
    expenses: [],
    submittedAt: "2026-10-25",
    updatedAt: "2026-10-25",
    etag: "v",
  };
  const members = [
    { userId: "a", memberNo: 1, documents: null },
    { userId: "b", memberNo: 2, documents },
  ];
  const render = (activity: boolean, expenses: boolean) =>
    renderToStaticMarkup(
      createElement(SubmissionList, {
        meetingId: "m",
        requirements: { activity, expenses },
        members,
        timezone: "UTC",
      }),
    )
      .split(/(?=<strong>참여자 )/)
      .slice(1);
  const [none, submitted] = render(true, true);
  assert.match(none, /아직 낸 서류가 없어요/);
  assert.match(none, /보고서 미제출.*내역서 미제출/);
  assert.doesNotMatch(none, /<dialog|CSV/);
  assert.match(submitted, /보고서 제출.*내역서 미제출/);
  assert.match(submitted, /활동 보고서 CSV/);
  assert.doesNotMatch(render(true, false).join(""), /내역서 (?:미제출|제출)/);
  // 제출 요구를 해제해도 이미 받은 서류는 볼 수 있다.
  const released = render(false, false);
  assert.doesNotMatch(released.join(""), /미제출/);
  assert.match(released[1], /활동 보고서 CSV/);
  const headline = (
    date: string | null,
    requirements: { activity: boolean; expenses: boolean },
    list: typeof members = members,
  ) =>
    submissionHeadline({
      date,
      today: "2026-10-26",
      requirements,
      members: list,
    }).title;
  const report = { activity: true, expenses: false },
    both = { activity: true, expenses: true };
  assert.equal(headline("2026-10-25", report), "2명 중 1명이 서류를 다 냈어요");
  assert.equal(
    headline("2026-10-25", report, [members[1]]),
    "1명 모두 서류를 다 냈어요",
  );
  assert.equal(
    headline("2026-10-25", both),
    "아직 서류를 다 낸 참여자가 없어요",
  );
  assert.equal(
    submissionHeadline({
      date: "2026-10-26",
      requirements: both,
      members,
    }).title,
    "서류 제출 현황",
  );
  assert.equal(
    headline("2026-10-26", both),
    "아직 서류를 다 낸 참여자가 없어요",
  );
  assert.equal(headline("2026-10-27", both), "활동을 앞두고 있어요");
  assert.equal(headline(null, both), "아직 활동 일정을 안 정했어요");
  assert.equal(
    headline("2026-10-25", { activity: false, expenses: false }),
    "지금 받는 서류가 없어요",
  );
  assert.equal(headline("2026-10-25", both, []), "지금은 참여자가 없어요");
});

test("프로젝트 공지는 대상 모임과 수정 기능을 제공하고 기존 내용을 수정 양식에 보존한다", () => {
  const notice = {
    id: "n",
    title: "기존 공지",
    body: "기존 본문",
    createdAt: "2026-10-25",
    version: 2,
    etag: '"n-v2"',
    documentRequirements: { activity: true, expenses: false },
    meetings: { m: "첫 모임" },
  };
  const html = renderToStaticMarkup(
    createElement(NoticeCard, {
      notice,
      onEdit: () => {},
      onDelete: () => {},
      audience: "첫 모임",
    }),
  );
  assert.match(html, /대상 모임: 첫 모임/);
  assert.match(html, /aria-label="공지사항 수정"/);
  assert.match(html, /aria-label="공지사항 삭제"/);
  const readOnly = renderToStaticMarkup(createElement(NoticeCard, { notice }));
  assert.doesNotMatch(
    readOnly,
    /aria-label="공지사항 수정"|aria-label="공지사항 삭제"/,
  );
  const form = renderToStaticMarkup(
    createElement(NoticeForm, {
      projectId: "p",
      initial: notice,
      selected: notice.meetings,
      clear: () => {},
      onBusy: () => {},
      dirty: false,
      onDirtyChange: () => {},
    }),
  );
  assert.match(form, /공지 수정 저장/);
  assert.match(form, /value="기존 공지"/);
  assert.match(form, />기존 본문<\/textarea>/);
  assert.match(form, /name="requireActivity" checked=""/);
  assert.doesNotMatch(form, /name="requireExpenses" checked=""/);
});

test("여러 모임에 보내는 안내 공지는 대상을 밝히고 제출 요구를 바꾸지 않는다", () => {
  const render = (count: number, canRequireDocuments?: boolean) =>
    renderToStaticMarkup(
      createElement(NoticeForm, {
        selected: Object.fromEntries(
          Array.from({ length: count }, (_, i) => [`m${i}`, `${i + 1}조`]),
        ),
        canRequireDocuments,
        clear: () => {},
        onBusy: () => {},
        dirty: false,
        onDirtyChange: () => {},
      }),
    );
  assert.match(render(1), />이 모임에 공지 게시</);
  assert.match(render(1), /이 공지로 제출 서류 설정/);
  const many = render(12, false);
  assert.match(many, />모임 12개에 공지 게시</);
  assert.match(many, /대상 모임 12개: 1조, .*10조 외 2개/);
  assert.doesNotMatch(many, /11조|제출 서류 설정|type="checkbox"/);
});

test("프로젝트 제출 공지는 전체 대상 합계를 표시하고 일반 공지는 숨긴다", () => {
  const notice = {
    id: "n",
    title: "전체 제출",
    body: "내용",
    createdAt: "2026-10-25",
    documentRequirements: { activity: true, expenses: false },
  };
  const render = (
    documentRequirements: typeof notice.documentRequirements | null,
  ) =>
    renderToStaticMarkup(
      createElement(NoticeCard, {
        notice: { ...notice, documentRequirements },
        summary: { total: 120, completed: 93 },
      }),
    );
  assert.match(render(notice.documentRequirements), /120명 중 93명 제출 완료/);
  assert.match(render(notice.documentRequirements), /93\/120명 제출/);
  assert.doesNotMatch(render(null), /120명 중|93\/120명 제출/);
});

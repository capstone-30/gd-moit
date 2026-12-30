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
import { summarizeDemo as summarizeEsgDemo } from "../app/institutions/demo";

const summarizeDemo = (
  month: string,
  type: Parameters<typeof summarizeEsgDemo>[1],
) => {
  const { areas, ...summary } = summarizeEsgDemo(month, type);
  return summary;
};

test("기관 시연은 월·유형을 함께 적용하고 지표와 주제별 합계를 일치시킨다", () => {
  assert.deepEqual(summarizeDemo("2026-10", "study"), {
    meetings: 2,
    confirmed: 2,
    members: 7,
    fillRate: 100,
    topics: [
      { topic: "학습 나눔", meetings: 1, members: 4, confirmed: 1 },
      { topic: "자원순환 실천", meetings: 1, members: 3, confirmed: 1 },
    ],
  });
  const all = summarizeDemo("", "");
  assert.equal(all.fillRate, 81);
  for (const month of ["", "2026-09", "2026-10", "2026-11"]) {
    for (const type of [
      "",
      "study",
      "coffee",
      "lunch",
      "reflection",
    ] as const) {
      const { areas, ...s } = summarizeEsgDemo(month, type);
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
      { topic: "공동체 운영 회고", meetings: 1, members: 3, confirmed: 1 },
    ],
  });
});

test("기관 지표는 합성 데이터이며 평가 점수·고유 인원으로 해석하지 않도록 고지한다", () => {
  const html = renderToStaticMarkup(createElement(Dashboard));
  assert.match(html, /ESG 평가 점수를 뜻하지 않습니다/);
  assert.match(html, /실제 학교·학생의 활동이나 ESG 평가 결과가 아닙니다/);
  assert.match(html, /중복을 포함하며 실제 참석 인원이 아닙니다/);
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

import type { MeetingType } from "../../../shared/meeting-types";

export { type MeetingType, meetingTypes } from "../../../shared/meeting-types";

// 월은 `2026-10` 형식으로, 학기는 차례대로 1씩 커지는 번호로 다룬다. 3~8월은 1학기, 9월~다음 해 2월은 2학기다.
const monthIndex = (month: string) =>
  Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1;
const monthAt = (index: number) =>
  `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
export const previousMonth = (month: string) => monthAt(monthIndex(month) - 1);
export const yearMonths = (year: number) =>
  Array.from({ length: 12 }, (_, i) => monthAt(year * 12 + i));
export const termOf = (month: string) =>
  Math.floor((monthIndex(month) - 2) / 6);
export const termMonths = (term: number) =>
  Array.from({ length: 6 }, (_, i) => monthAt(term * 6 + 2 + i));
export const termLabel = (term: number) => `${(term % 2) + 1}학기`;
export const yearOf = (month: string) => Number(month.slice(0, 4));
export const monthLabel = (month: string) => `${Number(month.slice(5))}월`;

// month가 비어 있으면 학기 전체를 뜻한다.
export type Period = { term: number; month: string };
export const periodMonths = ({ term, month }: Period) =>
  month ? [month] : termMonths(term);
export const periodLabel = ({ term, month }: Period) =>
  month
    ? `${yearOf(month)}년 ${monthLabel(month)}`
    : `${Math.floor(term / 2)}년 ${termLabel(term)} 전체`;

export const esgAreas = {
  E: {
    label: "환경",
    examples: "플로깅 · 자원순환",
  },
  S: {
    label: "사회",
    examples: "학습 나눔 · 진로 멘토링",
  },
  G: {
    label: "거버넌스",
    examples: "참여 규칙 · 운영 회고",
  },
} as const;
export type EsgArea = keyof typeof esgAreas;

// 고정 합성 시나리오. 사용자 식별자와 운영 데이터는 포함하지 않는다.
const topics: ReadonlyArray<{
  topic: string;
  type: MeetingType;
  area: EsgArea;
  capacity: number;
}> = [
  { topic: "학습 나눔", type: "study", area: "S", capacity: 4 },
  { topic: "자원순환 실천", type: "study", area: "E", capacity: 3 },
  { topic: "진로 멘토링", type: "coffee", area: "S", capacity: 3 },
  { topic: "캠퍼스 플로깅", type: "lunch", area: "E", capacity: 4 },
  { topic: "공동체 운영 회고", type: "reflection", area: "G", capacity: 3 },
];
// 달마다 위 활동 순서대로 모임의 참여 인원을 적는다. 0은 그 달에 열지 않은 활동이다.
const membersByMonth: Record<string, readonly number[]> = {
  "2025-10": [3, 0, 2, 2, 0],
  "2025-11": [4, 2, 0, 3, 2],
  "2025-12": [2, 2, 0, 0, 2],
  "2026-01": [0, 0, 2, 0, 0],
  "2026-02": [],
  "2026-03": [3, 2, 2, 0, 0],
  "2026-04": [4, 3, 2, 3, 0],
  "2026-05": [4, 3, 3, 4, 2],
  "2026-06": [3, 0, 2, 2, 3],
  "2026-07": [2, 0, 0, 0, 0],
  "2026-08": [],
  "2026-09": [3, 2, 3, 2, 0],
  "2026-10": [4, 3, 2, 3, 3],
  "2026-11": [],
  "2026-12": [3, 2, 2, 0, 2],
};
const unconfirmed = [
  "2026-09 자원순환 실천",
  "2026-09 캠퍼스 플로깅",
  "2026-10 진로 멘토링",
];
const meetings = Object.entries(membersByMonth).flatMap(([month, counts]) =>
  topics.flatMap((topic, i) =>
    counts[i]
      ? {
          ...topic,
          month,
          members: counts[i],
          confirmed: !unconfirmed.includes(`${month} ${topic.topic}`),
        }
      : [],
  ),
);
export const recordedMonths = Object.keys(membersByMonth);
export const isRecorded = (month: string) => month in membersByMonth;
export const termRecorded = (term: number) => termMonths(term).some(isRecorded);

function summarize(rows: typeof meetings) {
  return {
    meetings: rows.length,
    members: rows.reduce((sum, m) => sum + m.members, 0),
    confirmed: rows.filter((m) => m.confirmed).length,
  };
}

export function summarizeDemo(
  months: readonly string[],
  type: MeetingType | "",
) {
  const selected = meetings.filter(
    (m) => months.includes(m.month) && (!type || m.type === type),
  );
  const summary = summarize(selected),
    capacity = selected.reduce((sum, m) => sum + m.capacity, 0);
  return {
    ...summary,
    areas: (Object.keys(esgAreas) as EsgArea[]).map((area) => ({
      area,
      ...summarize(selected.filter((m) => m.area === area)),
    })),
    fillRate: capacity ? Math.round((summary.members / capacity) * 100) : 0,
    topics: Array.from(
      Map.groupBy(selected, (m) => m.topic),
      ([topic, rows]) => ({ topic, area: rows[0].area, ...summarize(rows) }),
    ).sort(
      (a, b) => b.members - a.members || a.topic.localeCompare(b.topic, "ko"),
    ),
  };
}

const lastYear = yearOf(recordedMonths[recordedMonths.length - 1]);

// 지난달보다 늘었는지 줄었는지를 제목으로 먼저 말한다.
export function esgHeadline(
  period: Period,
  members: number,
  previous: number,
): [string, string] {
  const { month } = period;
  const name = !month
    ? periodLabel(period).replace(" 전체", "")
    : yearOf(month) === lastYear
      ? monthLabel(month)
      : periodLabel(period);
  if (!members) return [`${name}에는`, "참여한 활동이 없어요"];
  if (!month) return [`${name}에는`, `모두 ${members}건 참여했어요`];
  if (!previous) return [`${name}에는`, `${members}건 참여했어요`];
  const before = monthLabel(previousMonth(month)),
    change = members - previous;
  if (!change) return [`${name} 참여는`, `${before}과 같아요`];
  return [
    `${name} 참여가`,
    `${before}보다 ${Math.abs(change)}건 ${change > 0 ? "늘었어요" : "줄었어요"}`,
  ];
}

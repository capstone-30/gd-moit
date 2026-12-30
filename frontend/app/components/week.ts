import type { Slot } from "../../../shared/contracts";
import { parseDate } from "../../../shared/date";

export type WeekEvent = {
  id: string;
  kind: "meeting" | "hosted";
  title: string;
  label: string;
  place: string | null;
  href: string;
  date: string;
  slot: number;
};
export type WeekCell = {
  date: string;
  slot: number;
  available: boolean;
  events: WeekEvent[];
};
export type Week = {
  days: { day: number; date: string; today: boolean }[];
  rows: { period: number; startsAt: string | null; cells: WeekCell[] }[];
  eventCount: number;
  freeCount: number;
  // 접어 둘 수 있는 첫 행의 위치. 그 주의 모임이 있는 교시까지는 접지 않는다.
  foldAt: number;
  // 오늘이 있는 주의 운영 요일이 모두 지나 다음 주를 첫 화면으로 쓰는지 나타낸다.
  shifted: boolean;
};

const foldedPeriods = 6;
function utc(date: string) {
  const value = parseDate(date);
  if (!value) throw new RangeError(`잘못된 날짜: ${date}`);
  return value;
}
const weekday = (date: string) => utc(date).getUTCDay() || 7;
export function addDays(date: string, days: number) {
  const value = utc(date);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function buildWeek({
  today,
  offset,
  term,
  available,
  events,
}: {
  today: string;
  offset: number;
  term: { startsOn: string; endsOn: string; slots: Slot[] } | null;
  available: number[];
  events: WeekEvent[];
}): Week {
  const slots = term?.slots ?? [];
  const termDays = slots.map((s) => Math.floor(s.slot / 100));
  const shifted = weekday(today) > Math.max(5, ...termDays);
  const monday = addDays(
    today,
    1 - weekday(today) + (offset + (shifted ? 1 : 0)) * 7,
  );
  const current = events.filter(
    (e) => e.date >= monday && e.date <= addDays(monday, 6),
  );
  const days = [
    ...new Set([
      1,
      2,
      3,
      4,
      5,
      ...termDays,
      ...current.map((e) => weekday(e.date)),
    ]),
  ]
    .sort((a, b) => a - b)
    .map((day) => {
      const date = addDays(monday, day - 1);
      return { day, date, today: date === today };
    });
  const periods = [
    ...new Set([...slots, ...current].map((s) => s.slot % 100)),
  ].sort((a, b) => a - b);
  const rows = periods.map((period) => {
    const starts = new Set(
      slots.filter((s) => s.slot % 100 === period).map((s) => s.startsAt),
    );
    return {
      period,
      // 요일마다 시작 시각이 다르면 한 시각으로 적지 않는다.
      startsAt: starts.size === 1 ? [...starts][0].slice(0, 5) : null,
      cells: days.map(({ day, date }) => {
        const slot = day * 100 + period;
        return {
          date,
          slot,
          available:
            term !== null &&
            date >= term.startsOn &&
            date <= term.endsOn &&
            slots.some((s) => s.slot === slot) &&
            available.includes(slot),
          events: current.filter((e) => e.date === date && e.slot === slot),
        };
      }),
    };
  });
  const lastEventRow = rows.findLastIndex((row) =>
    row.cells.some((cell) => cell.events.length),
  );
  return {
    days,
    rows,
    eventCount: current.length,
    freeCount: rows
      .flatMap((row) => row.cells)
      .filter((cell) => cell.available && !cell.events.length).length,
    foldAt: Math.max(foldedPeriods, lastEventRow + 1),
    shifted,
  };
}

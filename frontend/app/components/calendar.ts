import { coordinationRange } from "../../../shared/date";
import { slotLabel, weekdays } from "../../../shared/slots";
export function dateLabel(date: string) {
  const [, month, day] = date.split("-").map(Number);
  return `${month}월 ${day}일`;
}
export function scheduleLabel(date: string, slot: number) {
  return `${dateLabel(date)} ${slotLabel(slot)}`;
}
export function weekdayName(date: string) {
  return weekdays[new Date(`${date}T00:00:00Z`).getUTCDay() || 7];
}
// 표처럼 좁은 자리에 쓰는 "12.22 화 3교시"
export function shortScheduleLabel(date: string, slot: number) {
  const [, month, day] = date.split("-").map(Number);
  return `${month}.${day} ${weekdayName(date)} ${slot % 100}교시`;
}
export function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}
export function dateRange(
  timezone: string,
  startsOn: string,
  endsOn: string,
  now = new Date(),
) {
  return coordinationRange(schoolDate(timezone, now), startsOn, endsOn);
}
export function schoolDate(timezone: string, now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (key: "year" | "month" | "day") => {
    const value = parts.find((p) => p.type === key)?.value;
    if (value === undefined) throw new Error(`Missing date part: ${key}`);
    return value;
  };
  return `${part("year")}-${part("month")}-${part("day")}`;
}

// Intl.DateTimeFormat 생성 비용이 커서 코멘트·공지 목록을 그릴 때마다 만들지 않고 시간대별로 재사용한다.
const timestampFormats = new Map<string, Intl.DateTimeFormat>();
export function formatTimestamp(value: string, timezone: string) {
  let format = timestampFormats.get(timezone);
  if (!format) {
    format = new Intl.DateTimeFormat("ko-KR", {
      timeZone: timezone,
      dateStyle: "medium",
      timeStyle: "short",
    });
    timestampFormats.set(timezone, format);
  }
  return format.format(new Date(value));
}

import { coordinationRange } from "../../../shared/date";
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
  const part = (key: string) => parts.find((p) => p.type === key)!.value;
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

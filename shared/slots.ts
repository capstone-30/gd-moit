export const weekdays = ["", "월", "화", "수", "목", "금", "토", "일"];
// 같은 교시에 가능한 요일을 묶어 "월·수·금 1–2교시"처럼 줄인다. 묶음이 셋 이상이면 요일만 적는다.
export function summarizeSlots(slots: number[]) {
  const days = new Map<number, number[]>();
  for (const slot of [...new Set(slots)].sort((a, b) => a - b)) {
    const day = Math.floor(slot / 100);
    days.set(day, [...(days.get(day) ?? []), slot % 100]);
  }
  if (!days.size) return "가능한 교시 없음";
  const groups = new Map<string, string[]>();
  for (const [day, periods] of days) {
    const ranges: number[][] = [];
    for (const period of periods) {
      const range = ranges.at(-1);
      if (range && range[1] === period - 1) range[1] = period;
      else ranges.push([period, period]);
    }
    const label = ranges
      .map(([from, to]) => (from === to ? from : `${from}–${to}`))
      .join(", ");
    groups.set(label, [...(groups.get(label) ?? []), weekdays[day]]);
  }
  return groups.size > 2
    ? `${[...days.keys()].map((day) => weekdays[day]).join("·")}요일`
    : [...groups]
        .map(([label, names]) => `${names.join("·")} ${label}교시`)
        .join(" / ");
}
export function slotLabel(slot: number) {
  return `${weekdays[Math.floor(slot / 100)]}요일 ${slot % 100}교시`;
}

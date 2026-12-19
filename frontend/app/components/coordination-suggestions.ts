import type { Slot } from "../../../shared/contracts";
import { parseDate, slotMatchesDate } from "../../../shared/date";
import type { MeetingType } from "../../../shared/meeting-types";
import { weekdays } from "../../../shared/slots";

export type CoordinationCandidate = {
  date: string;
  slot: number;
  label: string;
  timeRange: string;
  badge?: string;
};

export const declineHints = [
  "이 날짜만 어려워요. 다른 날짜면 괜찮아요.",
  "오후 시간대가 더 괜찮아요.",
  "다음 주 같은 요일이면 가능해요.",
] as const;

export function upcomingDatesForSlot(
  range: { min: string; max: string },
  slot: number,
  limit = 1,
): string[] {
  const start = parseDate(range.min),
    end = parseDate(range.max);
  if (!start || !end || start > end || limit < 1) return [];
  const results: string[] = [];
  const cursor = new Date(start.getTime());
  while (cursor <= end && results.length < limit) {
    const iso = cursor.toISOString().slice(0, 10);
    if (slotMatchesDate(iso, slot)) results.push(iso);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return results;
}

export function upcomingDateForSlot(
  range: { min: string; max: string },
  slot: number,
): string | null {
  return upcomingDatesForSlot(range, slot, 1)[0] ?? null;
}

function shortDateLabel(date: string, slot: number) {
  const [, month, day] = date.split("-");
  const weekday = weekdays[Math.floor(slot / 100)];
  return `${Number(month)}/${Number(day)}(${weekday}) ${slot % 100}교시`;
}

export function recommendationForType(
  meetingType: MeetingType,
  slot: Slot,
  candidateSet: Set<number>,
): { score: number; badge?: string } {
  const start = slot.startsAt.slice(0, 5);
  if (meetingType === "study") {
    if (candidateSet.has(slot.slot + 1))
      return { score: 2, badge: "2연강 추천" };
    if (candidateSet.has(slot.slot - 1)) return { score: 1 };
    return { score: 0 };
  }
  if (meetingType === "lunch") {
    if (start >= "11:30" && start <= "13:30")
      return { score: 2, badge: "점심 추천" };
    return { score: 0 };
  }
  if (meetingType === "coffee") {
    if (start >= "10:30" && start <= "16:20")
      return { score: 1, badge: "낮 시간 추천" };
    return { score: 0 };
  }
  if (meetingType === "reflection") {
    if (start >= "14:30") return { score: 1, badge: "오후·저녁 추천" };
    return { score: 0 };
  }
  return { score: 0 };
}

export function buildCandidateSuggestions({
  range,
  termSlots,
  candidateSlotIds,
  meetingType,
  limit = 5,
}: {
  range: { min: string; max: string };
  termSlots: Slot[];
  candidateSlotIds: number[];
  meetingType: MeetingType;
  limit?: number;
}): CoordinationCandidate[] {
  const uniqueIds = [...new Set(candidateSlotIds)].sort((a, b) => a - b);
  if (!uniqueIds.length) return [];
  const candidateSet = new Set(uniqueIds);
  const slotMap = new Map(termSlots.map((s) => [s.slot, s]));
  const perSlotDates = uniqueIds.length < limit ? 2 : 1;
  const ranked: (CoordinationCandidate & { score: number })[] = [];
  for (const id of uniqueIds) {
    const info = slotMap.get(id);
    if (!info) continue;
    const { score, badge } = recommendationForType(
      meetingType,
      info,
      candidateSet,
    );
    const dates = upcomingDatesForSlot(range, id, perSlotDates);
    for (const date of dates) {
      ranked.push({
        date,
        slot: id,
        label: shortDateLabel(date, id),
        timeRange: `${info.startsAt.slice(0, 5)}~${info.endsAt.slice(0, 5)}`,
        ...(badge ? { badge } : {}),
        score,
      });
    }
  }
  ranked.sort(
    (a, b) =>
      b.score - a.score || a.date.localeCompare(b.date) || a.slot - b.slot,
  );
  return ranked.slice(0, limit).map(({ score: _score, ...item }) => item);
}

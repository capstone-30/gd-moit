import type {
  MeetingSummary,
  NearIntersection,
} from "../../../../shared/contracts";

export type Actor = { id: string; school_id: string };
export type { NearIntersection };
export type MeetingSummaryRow = {
  id: string;
  topic: string;
  type: MeetingSummary["type"];
  place_id: string;
  place_name: string;
  capacity: number;
  expires_at: Date;
  version: string | number;
} & (
  | {
      state: "confirmed";
      confirmed_date: string;
      confirmed_slot: number;
      confirmation_source: string;
    }
  | {
      state: "undecided" | "proposing";
      confirmed_date: null;
      confirmed_slot: null;
      confirmation_source: null;
    }
);
export const meetingSummary = (
  m: MeetingSummaryRow,
  viewer: Pick<
    MeetingSummary,
    "memberCount" | "isMember" | "overlapsMyAvailability" | "canJoin"
  >,
): MeetingSummary => ({
  id: m.id,
  topic: m.topic,
  type: m.type,
  place: { id: m.place_id, name: m.place_name },
  capacity: m.capacity,
  state: m.state,
  confirmation:
    m.state === "confirmed"
      ? {
          date: m.confirmed_date,
          slot: m.confirmed_slot,
          source: m.confirmation_source,
        }
      : null,
  expiresAt: m.expires_at.toISOString(),
  version: Number(m.version),
  ...viewer,
});
export const acceptsMembers = (
  m: Pick<MeetingSummaryRow, "state" | "capacity">,
  memberCount: number,
  overlap: boolean,
) =>
  m.state !== "proposing" &&
  memberCount < m.capacity &&
  (m.state !== "confirmed" || overlap);
export const publicProfile = (r: {
  department: string | null;
  entry_year: number | null;
  interests: string[];
}) => ({
  department: r.department,
  entryYear: r.entry_year,
  interests: r.interests,
});
export const etag = (m: { id: string; version: string | number }) =>
  `"meeting-${m.id}-v${m.version}"`;
export function intersection(arrays: number[][]) {
  return arrays.length
    ? arrays[0].filter((s) => arrays.every((a) => a.includes(s)))
    : [];
}
// 2인 모임에서는 1/2명 겹침이 상대방 개별 시간 역추적이 되므로 3인 이상이고 교집합이 없을 때만 익명 차선(N-1명)을 집계한다.
export function nearIntersection(arrays: number[][]): NearIntersection | null {
  const memberCount = arrays.length;
  if (memberCount < 3 || intersection(arrays).length > 0) return null;
  const counts = new Map<number, number>();
  for (const memberSlots of arrays) {
    for (const slot of new Set(memberSlots)) {
      counts.set(slot, (counts.get(slot) ?? 0) + 1);
    }
  }
  const availableCount = memberCount - 1;
  const slots = [...counts.entries()]
    .filter(([, count]) => count === availableCount)
    .map(([slot]) => slot)
    .sort((a, b) => a - b);
  return slots.length ? { slots, availableCount, memberCount } : null;
}
export function shouldReset(
  state: string,
  count: number,
  confirmedSlot: number | null,
  slots: number[],
  checkTime = true,
) {
  if (state === "proposing") return true;
  if (state !== "confirmed") return false;
  return (
    count < 2 ||
    (checkTime && (confirmedSlot === null || !slots.includes(confirmedSlot)))
  );
}

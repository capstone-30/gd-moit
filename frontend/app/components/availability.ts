import type { SavedAvailability, Slot } from "../../../shared/contracts";

export type { SavedAvailability } from "../../../shared/contracts";
export function reusableSlots(source: SavedAvailability, target: Slot[]) {
  return source.slots.filter((code) => {
    const previous = source.termSlots.find((s) => s.slot === code);
    return (
      previous &&
      target.some(
        (s) =>
          s.slot === code &&
          s.startsAt === previous.startsAt &&
          s.endsAt === previous.endsAt,
      )
    );
  });
}

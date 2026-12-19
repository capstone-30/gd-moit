import type { Slot } from "../../../shared/contracts";

export type Pixels = { width: number; height: number; data: Uint8ClampedArray };
const failureReasons = [
  "background",
  "columns",
  "grid",
  "start",
  "blocks",
] as const;
type TimetableFailure = (typeof failureReasons)[number];
export type TimetableGrid = "hour" | "period";
export type TimetableAnalysis =
  | {
      ok: true;
      available: number[];
      busy: number[];
      blocks: number;
      grid: TimetableGrid;
    }
  | { ok: false; reason: TimetableFailure };

type TimetableExports = {
  memory: WebAssembly.Memory;
  prepare(pixelCount: number, slotCount: number): number;
  slot_input(): number;
  busy_output(): number;
  analyze(width: number, height: number, periodGrid: number): number;
};
type Analyzer = (
  image: Pixels,
  slots: Slot[],
  grid: TimetableGrid,
) => TimetableAnalysis;

const minutes = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
};

export function createTimetableAnalyzer(
  instance: WebAssembly.Instance,
): Analyzer {
  const wasm = instance.exports as TimetableExports;
  return ({ width, height, data }, slots, grid) => {
    const pixelPointer = wasm.prepare(data.length, slots.length);
    new Uint8Array(wasm.memory.buffer, pixelPointer, data.length).set(data);
    const slotData = new Float64Array(
      wasm.memory.buffer,
      wasm.slot_input(),
      slots.length * 3,
    );
    for (const [index, slot] of slots.entries()) {
      slotData[index * 3] = slot.slot;
      slotData[index * 3 + 1] = minutes(slot.startsAt);
      slotData[index * 3 + 2] = minutes(slot.endsAt);
    }
    const blocks = wasm.analyze(width, height, Number(grid === "period"));
    if (blocks < 0) {
      return { ok: false, reason: failureReasons[-blocks - 1] };
    }
    const flags = new Uint8Array(
      wasm.memory.buffer,
      wasm.busy_output(),
      slots.length,
    );
    const busy = slots
      .filter((_, index) => flags[index])
      .map((slot) => slot.slot);
    const busySlots = new Set(busy);
    return {
      ok: true,
      available: slots
        .filter((slot) => !busySlots.has(slot.slot))
        .map((slot) => slot.slot),
      busy,
      blocks,
      grid,
    };
  };
}

let analyzer: Promise<Analyzer> | undefined;

export async function analyzeTimetable(
  image: Pixels,
  slots: Slot[],
  grid: TimetableGrid,
): Promise<TimetableAnalysis> {
  analyzer ??= WebAssembly.instantiateStreaming(
    fetch("/timetable-image-v1.wasm"),
  )
    .then(({ instance }) => createTimetableAnalyzer(instance))
    .catch((error: unknown) => {
      analyzer = undefined;
      throw error;
    });
  return (await analyzer)(image, slots, grid);
}

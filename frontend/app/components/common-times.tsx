import type { NearIntersection, Slot } from "../../../shared/contracts";
import { slotLabel } from "../../../shared/slots";
import { Slots } from "./slots";

export function CommonTimes({
  slots = [],
  termSlots = [],
  confirmed = false,
  nearIntersection = null,
  onSlotPick,
  pickedSlot = null,
}: {
  slots?: number[];
  termSlots?: Slot[];
  confirmed?: boolean;
  nearIntersection?: NearIntersection | null;
  onSlotPick?: (slot: number) => void;
  pickedSlot?: number | null;
}) {
  const sorted = [...new Set(slots)].sort((a, b) => a - b);
  const nearSlots =
    !sorted.length && !confirmed && nearIntersection?.slots.length
      ? [...new Set(nearIntersection.slots)].sort((a, b) => a - b)
      : [];
  return (
    <section className="detail-section vertical-card common-times">
      <div className="section-heading">
        <h2>함께 가능한 시간</h2>
        {sorted.length > 0 && (
          <span className="help">{sorted.length}개 교시</span>
        )}
      </div>
      {sorted.length > 0 ? (
        termSlots.length > 0 ? (
          <Slots
            slots={termSlots}
            selected={sorted}
            readOnly
            onSlotPick={onSlotPick}
            pickedSlot={pickedSlot}
          />
        ) : (
          <p>{sorted.map(slotLabel).join(" · ")}</p>
        )
      ) : (
        <>
          <p className="muted">
            {confirmed
              ? "모두 겹치는 교시는 없어요. 전원이 수락한 확정 일정은 유지됩니다."
              : "모두 겹치는 교시가 없어요. 개설자가 다른 시간을 제안할 수 있습니다."}
          </p>
          {nearSlots.length > 0 && nearIntersection && (
            <div className="near-intersection-note">
              <p>
                <strong>
                  {nearIntersection.memberCount}명 중{" "}
                  {nearIntersection.availableCount}명이 가능한 차선 교시(
                  {nearSlots.length}개)
                </strong>
                를 찾았어요.
              </p>
              <p className="help">
                개별 가능 시간은 공개하지 않고 겹치는 인원 수만 익명으로
                집계했습니다.
              </p>
              {termSlots.length > 0 ? (
                <Slots
                  slots={termSlots}
                  selected={nearSlots}
                  readOnly
                  onSlotPick={onSlotPick}
                  pickedSlot={pickedSlot}
                  cellLabel={`${nearIntersection.availableCount}명 가능`}
                  legend="차선 가능 시간표"
                />
              ) : (
                <p>{nearSlots.map(slotLabel).join(" · ")}</p>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}

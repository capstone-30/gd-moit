"use client";
import { useState } from "react";
import { Icon } from "../components/icons";
import { PopupDialog } from "../components/popup";
import {
  isRecorded,
  monthLabel,
  type Period,
  periodLabel,
  recordedMonths,
  termLabel,
  termOf,
  termRecorded,
  yearMonths,
  yearOf,
} from "./demo";

const firstYear = yearOf(recordedMonths[0]),
  lastYear = yearOf(recordedMonths[recordedMonths.length - 1]);

// 끝에 닿아도 포커스를 잃지 않게 disabled 대신 aria-disabled를 쓴다.
export function StepButton({
  direction,
  label,
  available,
  onClick,
}: {
  direction: "left" | "right";
  label: string;
  available: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="step-button"
      aria-label={label}
      aria-disabled={!available}
      onClick={() => available && onClick()}
    >
      <Icon name={direction} size={20} />
    </button>
  );
}

export default function MonthPicker({
  period,
  count,
  onPick,
}: {
  period: Period;
  count: (month: string) => number;
  onPick: (period: Period) => void;
}) {
  const [open, setOpen] = useState(false),
    [year, setYear] = useState(lastYear);
  function pick(next: Period) {
    setOpen(false);
    onPick(next);
  }
  return (
    <>
      <button
        type="button"
        className="month-picker-button"
        aria-label={`월 고르기: ${periodLabel(period)}`}
        aria-haspopup="dialog"
        onClick={() => {
          setYear(
            period.month ? yearOf(period.month) : Math.floor(period.term / 2),
          );
          setOpen(true);
        }}
      >
        {periodLabel(period)}
        <Icon name="down" size={18} />
      </button>
      <PopupDialog
        title="어느 달을 볼까요?"
        className="month-picker"
        open={open}
        onClose={() => setOpen(false)}
        closeOnBackdrop
      >
        <div className="month-picker-year">
          <StepButton
            direction="left"
            label="이전 해"
            available={year > firstYear}
            onClick={() => setYear(year - 1)}
          />
          <strong aria-live="polite">{year}년</strong>
          <StepButton
            direction="right"
            label="다음 해"
            available={year < lastYear}
            onClick={() => setYear(year + 1)}
          />
        </div>
        <div className="month-picker-months">
          {yearMonths(year).map((month) => (
            <button
              key={month}
              type="button"
              disabled={!isRecorded(month)}
              aria-pressed={period.month === month}
              onClick={() => pick({ term: termOf(month), month })}
            >
              <strong>{monthLabel(month)}</strong>{" "}
              {isRecorded(month) && <span>{count(month)}건</span>}
            </button>
          ))}
        </div>
        <div className="month-picker-terms">
          {[year * 2, year * 2 + 1].map((term) => (
            <button
              key={term}
              type="button"
              disabled={!termRecorded(term)}
              aria-pressed={!period.month && period.term === term}
              onClick={() => pick({ term, month: "" })}
            >
              {termLabel(term)} 전체
            </button>
          ))}
        </div>
      </PopupDialog>
    </>
  );
}

"use client";
import { useId, useState } from "react";
import { weekdays } from "../../../shared/slots";
import AppLink from "./app-link";
import { dateLabel, scheduleLabel } from "./calendar";
import type { Week, WeekCell } from "./week";

function CellContent({ cell }: { cell: WeekCell }) {
  if (cell.events.length)
    return cell.events.map((event) => (
      <AppLink
        key={`${event.kind}-${event.id}`}
        className="week-event"
        data-kind={event.kind}
        href={event.href}
        aria-label={`${event.label} ${event.title}, ${scheduleLabel(event.date, event.slot)}, ${event.place ?? "장소 미정"}`}
      >
        <strong className="week-event-title">{event.title}</strong>
        <strong className="week-event-label">{event.label}</strong>
        <span>{event.place ?? "장소 미정"}</span>
      </AppLink>
    ));
  return cell.available ? <span className="week-free">가능</span> : null;
}

export function WeekTimetable({ week }: { week: Week }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const folded = week.rows.slice(week.foldAt);
  const rows = open ? week.rows : week.rows.slice(0, week.foldAt);
  const foldedFree = folded
    .flatMap((row) => row.cells)
    .filter((cell) => cell.available).length;
  return (
    <div className="week">
      <table id={id}>
        <caption className="sr-only">
          {dateLabel(week.days[0].date)}부터{" "}
          {dateLabel(week.days[week.days.length - 1].date)}까지의 모임과 가능
          시간
        </caption>
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">교시</span>
            </th>
            {week.days.map(({ day, date, today }) => (
              <th
                scope="col"
                key={day}
                aria-current={today ? "date" : undefined}
              >
                {weekdays[day]}
                <span className="sr-only">요일</span>{" "}
                <strong>
                  {Number(date.slice(8))}
                  <span className="sr-only">일{today ? " 오늘" : ""}</span>
                </strong>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.period}>
              <th scope="row">
                <strong>
                  {row.period}
                  <span className="week-period-unit">교시</span>
                </strong>
                {row.startsAt && <small>{row.startsAt}</small>}
              </th>
              {row.cells.map((cell) => (
                <td key={cell.slot}>
                  <div className="week-cell">
                    <CellContent cell={cell} />
                  </div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {folded.length > 0 && (
        <button
          type="button"
          className="week-fold"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
        >
          {open
            ? "접기"
            : `${folded[0].period}교시부터 더 보기${foldedFree ? ` · 가능 ${foldedFree}교시` : ""}`}
        </button>
      )}
    </div>
  );
}

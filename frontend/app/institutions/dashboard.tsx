"use client";
import { type CSSProperties, useRef, useState } from "react";
import { Heading } from "../components/client";
import {
  esgAreas,
  esgHeadline,
  isRecorded,
  type MeetingType,
  meetingTypes,
  monthLabel,
  type Period,
  periodLabel,
  periodMonths,
  previousMonth,
  summarizeDemo,
  termLabel,
  termMonths,
  termOf,
  termRecorded,
} from "./demo";
import MonthPicker, { StepButton } from "./month-picker";

// onPick이 있으면 막대마다 그 달을 고르는 버튼이 된다.
function MonthBars({
  series,
  peak,
  selected,
  onPick,
}: {
  series: { month: string; members: number }[];
  peak: number;
  selected: string;
  onPick?: (month: string) => void;
}) {
  return (
    <ul className="esg-bars" data-large={onPick ? "" : undefined}>
      {series.map(({ month, members }) => {
        const bar = (
          <>
            <span>{monthLabel(month)}</span>
            {isRecorded(month) && (
              <>
                <i
                  data-empty={!members || undefined}
                  data-muted={(selected && selected !== month) || undefined}
                  style={{ "--ratio": members / peak } as CSSProperties}
                />
                <strong>
                  {members}
                  <span className={onPick ? undefined : "sr-only"}>건</span>
                </strong>
              </>
            )}
          </>
        );
        return (
          <li key={month}>
            {onPick && isRecorded(month) ? (
              <button
                type="button"
                className="esg-bar"
                aria-label={`${monthLabel(month)} 참여 ${members}건`}
                aria-pressed={selected === month}
                onClick={() => onPick(month)}
              >
                {bar}
              </button>
            ) : (
              <div className="esg-bar">{bar}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Count({ value, unit = "건" }: { value: number; unit?: string }) {
  return (
    <span className="esg-count">
      <strong>{value}</strong>
      {unit}
    </span>
  );
}

export default function Dashboard() {
  const [period, setPeriod] = useState<Period>({
      term: termOf("2026-10"),
      month: "2026-10",
    }),
    [type, setType] = useState<MeetingType | "">(""),
    topicsTitle = useRef<HTMLHeadingElement>(null);
  const { term, month } = period;
  const summary = summarizeDemo(periodMonths(period), type);
  const series = termMonths(term).map((month) => ({
    month,
    ...summarizeDemo([month], type),
  }));
  const peak = Math.max(1, ...series.map((m) => m.members));
  const areaPeak = Math.max(
    1,
    ...series.flatMap((m) => m.areas.map((a) => a.members)),
  );
  const [first, second] = esgHeadline(
    period,
    summary.members,
    month ? summarizeDemo([previousMonth(month)], type).members : 0,
  );
  const moveTerm = (term: number) => setPeriod({ term, month: "" });
  return (
    <div className="staff-page esg-dashboard">
      <Heading
        title={
          <>
            {first} <br />
            {second}
          </>
        }
      >
        <span className="badge">시연용 예시 숫자</span>
      </Heading>
      <fieldset className="type-filters">
        <legend className="sr-only">모임 유형</legend>
        {(["", ...Object.keys(meetingTypes)] as (MeetingType | "")[]).map(
          (value) => (
            <label key={value}>
              <input
                type="radio"
                name="type"
                aria-label={value ? meetingTypes[value] : "모든 유형"}
                value={value}
                checked={type === value}
                onChange={() => setType(value)}
              />
              <span aria-hidden="true">
                {value ? meetingTypes[value] : "모든 유형"}
              </span>
            </label>
          ),
        )}
      </fieldset>
      <p className="sr-only" role="status">
        {periodLabel(period)} · {type ? meetingTypes[type] : "모든 유형"} · 참여{" "}
        {summary.members}건
      </p>
      <div className="esg-panels">
        <section className="list-panel esg-months" aria-label="월별 참여">
          <div className="list-panel-heading">
            <div>
              <h2>월별 참여</h2>
              <p>막대를 눌러도 달이 바뀌어요</p>
            </div>
            <MonthPicker
              period={period}
              count={(month) => summarizeDemo([month], type).members}
              onPick={setPeriod}
            />
          </div>
          <div className="esg-term">
            <StepButton
              direction="left"
              label="이전 학기"
              available={termRecorded(term - 1)}
              onClick={() => moveTerm(term - 1)}
            />
            <strong>
              {Math.floor(term / 2)}년 {termLabel(term)}
            </strong>
            <StepButton
              direction="right"
              label="다음 학기"
              available={termRecorded(term + 1)}
              onClick={() => moveTerm(term + 1)}
            />
            <button
              type="button"
              className="esg-whole-term"
              aria-pressed={!month}
              onClick={() => moveTerm(term)}
            >
              학기 전체
            </button>
          </div>
          <MonthBars
            series={series}
            peak={peak}
            selected={month}
            onPick={(month) => setPeriod({ term, month })}
          />
        </section>
        <section className="esg-areas" aria-labelledby="esg-areas-title">
          <h2 id="esg-areas-title">영역별 흐름</h2>
          {summary.areas.map(({ area, members }) => (
            <article key={area}>
              <div className="esg-area-heading">
                <span className="icon-tile esg-letter" aria-hidden="true">
                  {area}
                </span>
                <div className="row-text">
                  <h3>{esgAreas[area].label}</h3>
                  <p>{esgAreas[area].examples}</p>
                </div>
                <Count value={members} />
              </div>
              <MonthBars
                series={series.map(({ month, areas }) => ({
                  month,
                  members: areas.find((a) => a.area === area)?.members ?? 0,
                }))}
                peak={areaPeak}
                selected={month}
              />
            </article>
          ))}
        </section>
        <section
          className="list-panel esg-summary"
          aria-labelledby="esg-summary-title"
        >
          <div className="list-panel-heading">
            <h2 id="esg-summary-title">
              {month ? monthLabel(month) : termLabel(term)} 운영 현황
            </h2>
          </div>
          <dl>
            {(
              [
                ["연 모임", summary.meetings, "개"],
                ["시간을 정한 모임", summary.confirmed, "개"],
                ["참여", summary.members, "건"],
                ["정원을 채운 비율", summary.fillRate, "%"],
              ] as const
            ).map(([label, value, unit]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  <Count value={value} unit={unit} />
                </dd>
              </div>
            ))}
          </dl>
        </section>
        <section
          className="list-panel esg-topics"
          aria-labelledby="esg-topics-title"
        >
          <div className="list-panel-heading">
            <h2 id="esg-topics-title" ref={topicsTitle} tabIndex={-1}>
              어떤 활동이 많았나요
            </h2>
          </div>
          {summary.topics.length ? (
            <ul className="rows">
              {summary.topics.map((row) => (
                <li className="row" key={row.topic}>
                  <span className="icon-tile esg-letter" aria-hidden="true">
                    {row.area}
                  </span>
                  <div className="row-text">
                    <h3>{row.topic}</h3>
                    <p>
                      {esgAreas[row.area].label} · 모임 {row.meetings}개
                    </p>
                  </div>
                  <Count value={row.members} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="empty-state">
              <h3>조건에 맞는 활동이 없어요</h3>
              <button
                type="button"
                className="button"
                onClick={() => {
                  setType("");
                  moveTerm(term);
                  // 누른 버튼이 사라지므로 목록 제목으로 포커스를 옮긴다.
                  topicsTitle.current?.focus();
                }}
              >
                학기 전체 보기
              </button>
            </div>
          )}
        </section>
        <aside className="esg-about" aria-labelledby="esg-about-title">
          <h2 id="esg-about-title">이 숫자는 이렇게 봐 주세요</h2>
          <p>
            화면을 보여 주려고 만든 예시예요. 실제 학교 활동이나 ESG 평가 점수가
            아니에요.
          </p>
          <p>
            참여는 모임마다 신청한 사람을 더한 수예요. 같은 학생이 여러 번
            들어갈 수 있고, 실제로 참석한 사람 수는 아니에요. 시간을 정했다고
            활동을 마쳤다는 뜻도 아니에요.
          </p>
        </aside>
      </div>
    </div>
  );
}

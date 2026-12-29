"use client";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { type MeetingType, meetingTypes } from "../../../shared/meeting-types";
import { slotLabel, weekdays } from "../../../shared/slots";

type Scenario = {
  type: MeetingType;
  title: string;
  time: string;
  // 참여자별 가능 교시(요일×100+교시). 화면에는 누구의 시간인지 구분하지 않고 인원만 표시한다.
  members: number[][];
};

export const scenarios: Scenario[] = [
  {
    type: "study",
    title: "알고리즘 모각공",
    time: "10:30",
    members: [
      [101, 102, 201, 202, 203, 304, 305, 402, 403, 504],
      [104, 202, 203, 204, 301, 305, 401, 402, 505, 506],
      [102, 103, 202, 203, 206, 304, 306, 404, 405, 504],
    ],
  },
  {
    type: "coffee",
    title: "교환학생 이야기",
    time: "13:30",
    members: [
      [103, 104, 201, 205, 206, 302, 404, 405, 501, 502],
      [101, 106, 203, 204, 303, 304, 405, 406, 503, 504],
    ],
  },
  {
    type: "lunch",
    title: "점심 먹으며 전시 이야기",
    time: "12:30",
    members: [
      [103, 104, 204, 205, 303, 304, 404, 501, 504],
      [104, 105, 203, 204, 304, 305, 403, 404, 503],
      [101, 104, 202, 204, 304, 306, 402, 504, 505],
      [102, 103, 205, 206, 304, 305, 401, 404, 504],
    ],
  },
  {
    type: "reflection",
    title: "공모전 돌아보기",
    time: "14:30",
    members: [
      [105, 106, 204, 205, 306, 405, 406, 505, 506],
      [104, 106, 206, 305, 306, 404, 406, 506],
      [103, 105, 205, 303, 304, 405, 501, 505, 506],
    ],
  },
];

export function commonSlots({ members }: Scenario) {
  return members[0].filter((slot) => members.every((m) => m.includes(slot)));
}

const days = [1, 2, 3, 4, 5];
const periods = [1, 2, 3, 4, 5, 6];
// 단계: 0 빈 시간표 → 참여자 수만큼 채우기 → 모두 되는 교시 표시 → 일정 확정
const commonStep = (scenario: Scenario) => scenario.members.length + 1;
const lastStep = (scenario: Scenario) => scenario.members.length + 2;

function stepDuration(scenario: Scenario, step: number) {
  if (step === 0) return 1500;
  if (step === lastStep(scenario)) return 4200;
  return step === commonStep(scenario) ? 2100 : 1950;
}

function caption(scenario: Scenario, step: number) {
  if (step <= 1) return "가능한 시간을 등록하면";
  if (step < commonStep(scenario)) return `${step}명의 시간이 모이고`;
  return step === commonStep(scenario)
    ? "모두 되는 시간이 켜져요"
    : "이제 만나기만 하면 돼요";
}

export default function LandingDemo() {
  // 서버 렌더링과 모션 감소 설정에서는 확정된 마지막 단계를 그대로 보여 준다.
  const [index, setIndex] = useState(0);
  const [step, setStep] = useState(lastStep(scenarios[0]));
  const [playing, setPlaying] = useState(false);
  const [inView, setInView] = useState(true);
  const board = useRef<HTMLDivElement>(null);
  const scenario = scenarios[index];
  const common = commonSlots(scenario);
  const revealed = step >= commonStep(scenario);
  const confirmed = step === lastStep(scenario);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setStep(0);
    setPlaying(true);
  }, []);

  useEffect(() => {
    if (!board.current) return;
    const observer = new IntersectionObserver(([entry]) =>
      setInView(entry.isIntersecting),
    );
    observer.observe(board.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || !inView) return;
    const timer = setTimeout(
      () => {
        if (step < lastStep(scenario)) return setStep(step + 1);
        setIndex((index + 1) % scenarios.length);
        setStep(0);
      },
      stepDuration(scenario, step),
    );
    return () => clearTimeout(timer);
  }, [playing, inView, step, index, scenario]);

  return (
    <div className="landing-demo" ref={board}>
      <fieldset className="landing-demo-types">
        <legend className="sr-only">예시로 볼 모임 유형</legend>
        {scenarios.map((item, i) => (
          <button
            key={item.type}
            type="button"
            aria-pressed={i === index}
            onClick={() => {
              setIndex(i);
              setStep(playing ? 0 : lastStep(item));
            }}
          >
            {meetingTypes[item.type]}
          </button>
        ))}
      </fieldset>
      <div className="landing-demo-status">
        <p aria-hidden="true" key={caption(scenario, step)}>
          {caption(scenario, step)}
        </p>
        <button
          type="button"
          aria-label={playing ? "예시 움직임 멈추기" : "예시 움직임 재생"}
          onClick={() => {
            if (!playing && confirmed) setStep(0);
            setPlaying(!playing);
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d={playing ? "M8 5h3v14H8zM13 5h3v14h-3z" : "M8 5l11 7-11 7z"}
            />
          </svg>
        </button>
      </div>
      <p className="sr-only">
        {`${meetingTypes[scenario.type]} 예시. 참여자 ${scenario.members.length}명이 모두 되는 ${slotLabel(common[0])}로 일정이 정해졌어요.`}
      </p>
      <div className="landing-demo-grid" aria-hidden="true">
        <span />
        {days.map((day) => (
          <span key={day}>{weekdays[day]}</span>
        ))}
        {periods.map((period) => [
          <span key={period}>{period}</span>,
          ...days.map((day) => {
            const slot = day * 100 + period;
            const count = scenario.members
              .slice(0, step)
              .filter((m) => m.includes(slot)).length;
            const isCommon = common.includes(slot);
            return (
              <i
                key={slot}
                data-common={(revealed && isCommon) || undefined}
                data-quiet={(revealed && !isCommon) || undefined}
                style={
                  {
                    "--fill": `${Math.round((count / scenario.members.length) * 30)}%`,
                    "--delay": `${revealed ? 0 : (day + period) * 45}ms`,
                  } as CSSProperties
                }
              >
                <span>
                  {scenario.members.map((m, i) => (
                    <b
                      // biome-ignore lint/suspicious/noArrayIndexKey: 각 점은 참여 순서의 고정 위치를 나타낸다.
                      key={i}
                      data-on={(i < step && m.includes(slot)) || undefined}
                    />
                  ))}
                </span>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M5 12.5l4.5 4.5L19 7.5" pathLength="1" />
                </svg>
              </i>
            );
          }),
        ])}
      </div>
      <div
        className="landing-demo-result"
        data-open={confirmed || undefined}
        aria-hidden="true"
      >
        <div>
          <span className="landing-demo-count">
            {scenario.members.map((_, i) => (
              <b
                // biome-ignore lint/suspicious/noArrayIndexKey: 각 점은 참여 순서의 고정 위치를 나타낸다.
                key={i}
                data-on={i < step || undefined}
              />
            ))}
          </span>
          <span>{`${scenario.members.length}명 중 ${Math.min(step, scenario.members.length)}명 등록했어요`}</span>
        </div>
        <div>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12.5l4.5 4.5L19 7.5" pathLength="1" />
          </svg>
          <p>
            <strong>{`${slotLabel(common[0])}로 정해졌어요`}</strong>
            <span>{`${scenario.title} · ${scenario.time} · ${scenario.members.length}명`}</span>
          </p>
        </div>
      </div>
    </div>
  );
}

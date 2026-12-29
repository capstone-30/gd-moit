import type { CSSProperties } from "react";
import { type MeetingType, meetingTypes } from "../../../shared/meeting-types";
import AppLink from "./app-link";
import LandingDemo from "./landing-demo";

// 추천 교시는 조율 화면의 유형별 추천 순서(coordination-suggestions.ts)와 같다.
const types: {
  type: MeetingType;
  description: string;
  hint: string;
  periods: number[];
}[] = [
  {
    type: "study",
    description: "각자 공부해도, 함께 꾸준히",
    hint: "이어지는 두 교시부터 추천해요",
    periods: [2, 3],
  },
  {
    type: "coffee",
    description: "궁금한 이야기를 가볍게 나눠요",
    hint: "낮 시간부터 추천해요",
    periods: [5],
  },
  {
    type: "lunch",
    description: "점심시간에 새로운 동료를 만나요",
    hint: "점심 교시부터 추천해요",
    periods: [4],
  },
  {
    type: "reflection",
    description: "경험과 배움, 다음 시도를 함께 나눠요",
    hint: "늦은 오후부터 추천해요",
    periods: [6],
  },
];

const submissions = [
  { label: "활동 보고서", done: 8, total: 10 },
  { label: "활동비 사용 내역서", done: 6, total: 10 },
];

function StartLink() {
  return (
    <AppLink className="button primary landing-start" href="/login">
      학교 이메일로 시작하기 <span aria-hidden="true">→</span>
    </AppLink>
  );
}

export default function Landing() {
  return (
    <div className="landing">
      <section className="landing-intro" aria-labelledby="landing-title">
        <div className="landing-copy">
          <p className="school-label">
            우리 학교 모임, <strong>모잇</strong>
          </p>
          <h1 id="landing-title">
            <span>
              <span>혼자 하던 공부도,</span>
            </span>{" "}
            <span>
              <span>함께 나누고 싶은</span>
            </span>{" "}
            <span>
              <span>이야기도.</span>
            </span>
          </h1>
          <p className="lede">
            가능한 시간만 등록해 두세요. 관심사가 맞는 모임을 찾고, 모두 되는
            시간으로 약속을 정할 수 있어요.
          </p>
          <StartLink />
          <p className="help">
            학생과 대학 담당자 모두 같은 로그인으로 시작해요.
          </p>
        </div>
        <LandingDemo />
      </section>

      <section className="landing-types" aria-labelledby="landing-types-title">
        <h2 id="landing-types-title" className="landing-reveal">
          어떤 시간을 함께할까요?
        </h2>
        <ul>
          {types.map(({ type, description, hint, periods }) => (
            <li key={type} className="landing-reveal">
              <div>
                <h3>{meetingTypes[type]}</h3>
                <p>{description}</p>
              </div>
              <div className="landing-day">
                <div aria-hidden="true">
                  {[1, 2, 3, 4, 5, 6].map((period) => (
                    <i key={period}>{period}</i>
                  ))}
                  <b
                    style={
                      {
                        "--start": periods[0],
                        "--span": periods.length,
                      } as CSSProperties
                    }
                  >
                    {`${periods.join("·")}교시`}
                  </b>
                </div>
                <p>{hint}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="landing-roles" aria-labelledby="landing-roles-title">
        <h2 id="landing-roles-title" className="landing-reveal">
          각자의 자리에서, 함께하는 모임
        </h2>
        <div>
          <article className="landing-reveal">
            <h3>학생</h3>
            <p>
              가능 시간을 등록하고 모임을 찾거나 직접 열어요. 배정된 대학 주관
              모임의 공지와 제출 서류도 한곳에서 확인해요.
            </p>
            <ol className="landing-checks" aria-hidden="true">
              {["가능 시간 등록", "모임 참여", "활동 보고서 제출"].map(
                (label) => (
                  <li key={label}>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M5 12.5l4.5 4.5L19 7.5" pathLength="1" />
                    </svg>
                    {label}
                  </li>
                ),
              )}
            </ol>
          </article>
          <article className="landing-reveal">
            <h3>대학 담당자</h3>
            <p>
              프로젝트와 대학 주관 모임을 만들고, 공지를 보내고 학생들의 제출
              서류를 확인해요.
            </p>
            <div className="landing-progress" aria-hidden="true">
              {submissions.map(({ label, done, total }) => (
                <div key={label}>
                  <span>{label}</span>
                  <strong>{`${done}/${total}`}</strong>
                  <i
                    style={
                      { "--done": `${(done / total) * 100}%` } as CSSProperties
                    }
                  />
                </div>
              ))}
            </div>
            <p className="help">
              예시 화면이에요. 기관 대시보드의 통계는 합성 데이터 시연으로
              제공해요.
            </p>
          </article>
        </div>
        <p className="help">
          로그인하면 등록된 계정 유형에 맞는 화면으로 이동해요. 담당자 계정은
          운영자가 지정해요.
        </p>
      </section>

      <section className="landing-close" aria-labelledby="landing-close-title">
        <h2 id="landing-close-title" className="landing-reveal">
          이번 주, 언제 시간 되세요?
        </h2>
        <StartLink />
      </section>
    </div>
  );
}

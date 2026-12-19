"use client";
import { useState } from "react";
import type { MeetingRef } from "../../../shared/contracts";
import { Form } from "./form";
import { rpc } from "./trpc";

export function WritingAssistant({
  action,
  topic,
  type,
  reflection,
  onApplyDraft,
}: {
  action: MeetingRef;
  topic: string;
  type: string;
  reflection: boolean;
  onApplyDraft?: (text: string) => void;
}) {
  return (
    <section className="detail-section vertical-card">
      <h2>AI 작성 지원</h2>
      <WritingForm
        action={action}
        kind="questions"
        topic={topic}
        type={type}
        onApplyDraft={onApplyDraft}
      />
      {reflection && (
        <WritingForm
          action={action}
          kind="reflection"
          onApplyDraft={onApplyDraft}
        />
      )}
    </section>
  );
}

function WritingForm({
  action,
  kind,
  topic,
  type,
  onApplyDraft,
}: {
  action: MeetingRef;
  kind: "questions" | "reflection";
  topic?: string;
  type?: string;
  onApplyDraft?: (text: string) => void;
}) {
  const [result, setResult] = useState("");
  const reflection = kind === "reflection";
  const label = reflection ? "회고 초안 만들기" : "대화 질문 제안받기";
  const resultLabel = reflection ? "회고 초안" : "추천 대화 질문";
  return (
    <details>
      <summary>{label}</summary>
      <Form
        label={label}
        secondary
        successMessage="아래에서 결과를 확인하세요."
        submit={async (form) => {
          const acknowledged = form.get("acknowledged") === "on";
          const notes = reflection
            ? {
                experience: String(form.get("experience")),
                learning: String(form.get("learning")),
                nextStep: String(form.get("nextStep")),
              }
            : undefined;
          const data = await rpc.meetings.writeDraft.mutate({
            ...action,
            request: notes
              ? { kind: "reflection", acknowledged, notes }
              : { kind: "questions", acknowledged },
          });
          setResult(data.text);
        }}
      >
        <p className="help">
          {reflection ? (
            "회고 초안을 만들기 위해 아래에 입력한 경험·배움·다음 시도를 Runyour AI와 Anthropic에 보냅니다."
          ) : (
            <>
              대화 질문을 만들기 위해 모임 주제 ‘{topic}’과 유형 ‘{type}’을
              Runyour AI와 Anthropic에 보냅니다.
            </>
          )}
        </p>
        {reflection && (
          <>
            <label>
              경험
              <textarea name="experience" rows={2} maxLength={300} required />
            </label>
            <label>
              배움
              <textarea name="learning" rows={2} maxLength={300} required />
            </label>
            <label>
              다음 시도
              <textarea name="nextStep" rows={2} maxLength={300} required />
            </label>
          </>
        )}
        <label className="check-line">
          <input name="acknowledged" type="checkbox" required />
          <span>
            타인 정보·이메일·가능 시간이 없는 합성 데이터임을 확인했고, 위 항목
            전송에 동의합니다.
          </span>
        </label>
      </Form>
      {result && (
        <div className="stack">
          <label>
            {resultLabel}
            <textarea readOnly value={result} rows={5} />
          </label>
          {onApplyDraft && (
            <>
              <button
                type="button"
                className="button"
                onClick={() => onApplyDraft(result)}
              >
                {reflection
                  ? "회고 작성창에 넣어 편집하기"
                  : "코멘트 입력창에 넣어 편집하기"}
              </button>
              <p className="help">
                바로 게시되지 않으며 입력창에서 직접 수정한 뒤 게시할 수 있어요.
              </p>
            </>
          )}
        </div>
      )}
    </details>
  );
}

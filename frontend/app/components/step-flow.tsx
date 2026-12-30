"use client";
import {
  type MouseEvent,
  type ReactNode,
  type SubmitEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import AppLink from "./app-link";
import { Form, useUnsavedGuard } from "./form";
import { Icon } from "./icons";

export function Choice({
  name,
  value,
  checked,
  lead,
  title,
  help,
  onSelect,
}: {
  name: string;
  value: string;
  checked: boolean;
  lead: ReactNode;
  title: string;
  help?: string;
  onSelect: () => void;
}) {
  return (
    <label className="choice">
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onSelect}
        required
      />
      {lead}
      <span className="choice-text">
        <strong>{title}</strong>
        {help && <span className="help">{help}</span>}
      </span>
      {checked && <Icon name="check" />}
    </label>
  );
}

export function StepTextField({
  id,
  name,
  label,
  value,
  placeholder,
  onChange,
}: {
  id: string;
  name: string;
  label: string;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="create-topic">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        name={name}
        value={value}
        maxLength={100}
        required
        pattern=".*\S.*"
        title="공백이 아닌 글자를 입력해주세요"
        placeholder={placeholder}
        autoComplete="off"
        enterKeyHint="next"
        aria-describedby={`${id}-help`}
        onChange={(event) => onChange(event.target.value)}
      />
      <p id={`${id}-help`} className="help">
        최대 100자
      </p>
    </div>
  );
}

type Step = { title: string; help?: string; content: ReactNode };

// 단계가 바뀐 직후의 클릭은 앞 단계 버튼을 연속으로 누른 것으로 본다. 키보드로 누른 클릭은 detail이 0이다.
const repeatedClickMs = 500;
export function isRepeatedClick(detail: number, sinceMoved: number) {
  return detail > 0 && sinceMoved < repeatedClickMs;
}

// 한 화면에 질문을 하나씩 보여 주고 마지막 화면에서 입력을 요약해 제출한다. 입력 값은 호출한 쪽이 보존한다.
export function StepFlow({
  label,
  back,
  steps,
  confirm,
  submitLabel,
  successMessage,
  dirty,
  onDirtyChange,
  submit,
}: {
  label: string;
  back: { href: string; label: string };
  steps: Step[];
  confirm: Omit<Step, "content"> & {
    summary: { term: string; value?: string }[];
  };
  submitLabel: string;
  successMessage: string;
  dirty: boolean;
  onDirtyChange: (dirty: boolean) => void;
  // 완료 뒤 이동할 주소를 반환한다.
  submit: () => Promise<string>;
}) {
  const [step, setStep] = useState(0),
    [busy, setBusy] = useState(false);
  useUnsavedGuard(dirty);
  const title = useRef<HTMLHeadingElement>(null),
    movedAt = useRef<number>(undefined);
  // 단계가 바뀌면 누른 버튼이 다른 질문의 버튼이 되므로 새 질문 제목으로 포커스를 옮긴다.
  // biome-ignore lint/correctness/useExhaustiveDependencies: 단계가 바뀔 때만 실행한다.
  useEffect(() => {
    if (movedAt.current !== undefined) title.current?.focus();
  }, [step]);
  function move(next: number) {
    movedAt.current = performance.now();
    setStep(next);
  }
  // 앞 단계와 새 단계의 버튼이 같은 자리에 있어 두 번째 클릭이 다음 질문을 건너뛰거나 확인 전에 제출하지 않게 한다.
  function ignoreRepeatedClick(event: MouseEvent) {
    if (
      movedAt.current !== undefined &&
      event.target instanceof Element &&
      event.target.closest("button,a") &&
      isRepeatedClick(event.detail, event.timeStamp - movedAt.current)
    ) {
      event.preventDefault();
      event.stopPropagation();
    }
  }
  const total = steps.length + 1,
    current = steps.at(step),
    question = current ?? confirm;
  return (
    <div className="create-flow" onClickCapture={ignoreRepeatedClick}>
      <div className="create-progress">
        {step === 0 ? (
          <AppLink
            className="icon-link"
            href={back.href}
            aria-label={back.label}
          >
            <Icon name="left" size={26} />
          </AppLink>
        ) : (
          <button
            type="button"
            className="icon-link"
            aria-label="이전 단계"
            disabled={busy}
            onClick={() => move(step - 1)}
          >
            <Icon name="left" size={26} />
          </button>
        )}
        <progress aria-label={`${label} 진행`} max={total} value={step + 1} />
        <span aria-hidden="true">
          {step + 1} / {total}
        </span>
      </div>
      <div className="page-heading">
        <div>
          <h1 ref={title} tabIndex={-1}>
            <span className="sr-only">
              {total}단계 중 {step + 1}단계.{" "}
            </span>
            {question.title}
          </h1>
          {question.help && <p className="lede">{question.help}</p>}
        </div>
      </div>
      {current ? (
        <form
          className="stack"
          onSubmit={(event: SubmitEvent<HTMLFormElement>) => {
            event.preventDefault();
            move(step + 1);
          }}
        >
          {current.content}
          <button type="submit" className="button primary">
            다음
          </button>
        </form>
      ) : (
        <Form
          label={submitLabel}
          successMessage={successMessage}
          dirty={dirty}
          onDirtyChange={onDirtyChange}
          onBusy={setBusy}
          submit={submit}
        >
          <dl className="create-summary">
            {confirm.summary.map(({ term, value }) => (
              <div key={term}>
                <dt>{term}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </Form>
      )}
    </div>
  );
}

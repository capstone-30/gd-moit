"use client";
import {
  createContext,
  type FormEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { useLeaveGuard } from "./app-link";
import { Feedback } from "./client";
import { ConfirmDialog } from "./popup";
import { RequestError, requestError } from "./orpc";

export const FormChange = createContext(() => {});
type FormStatus =
  | "idle"
  | "submitting"
  | "leaving"
  | "stalled"
  | "success"
  | Error;
// 이동할 주소를 받으면 새 화면이 열릴 때까지 제출 중으로 둔다. 그 사이에 다시 누르면 같은 항목이 하나 더 만들어진다.
export function statusAfterSubmit(result: unknown) {
  return typeof result === "string" ? "leaving" : "success";
}
export function isBusy(status: FormStatus) {
  return status === "submitting" || status === "leaving";
}
// 이탈 확인에서 취소하거나 로딩을 멈추면 새 화면이 열리지 않는다. 이미 처리된 요청이므로 폼은 잠가 두고 직접 이동할 버튼을 보여 준다.
const leaveWaitMs = 3000;
export function isLocked(status: FormStatus) {
  return isBusy(status) || status === "stalled";
}
// 저장하지 않은 입력이 있는 동안 링크·뒤로 이동과 새로고침·창 닫기에서 이탈 확인을 띄운다.
export function useUnsavedGuard(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [active]);
  useLeaveGuard(active);
}
export function Form({
  children,
  submit,
  label = "저장",
  successMessage = "완료했습니다.",
  danger = false,
  secondary = false,
  dirtyGuard = false,
  disabled = false,
  onConflict,
  onBusy,
  dirty: controlledDirty,
  onDirtyChange,
  confirmation,
}: {
  confirmation?: {
    title: string;
    message: string;
    confirmLabel: string;
  } | null;
  children: ReactNode;
  submit: (form: FormData) => Promise<unknown>;
  label?: string;
  successMessage?: string;
  danger?: boolean;
  secondary?: boolean;
  dirtyGuard?: boolean;
  disabled?: boolean;
  onConflict?: () => void;
  onBusy?: (busy: boolean) => void;
  dirty?: boolean;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const [status, setStatus] = useState<FormStatus>("idle");
  const busy = isBusy(status),
    locked = isLocked(status),
    error = status instanceof Error ? status : undefined;
  const [localDirty, setLocalDirty] = useState(false);
  const dirty = controlledDirty ?? localDirty,
    setDirty = onDirtyChange ?? setLocalDirty;
  const [destination, setDestination] = useState<string>();

  useEffect(() => {
    if (destination && !dirty) window.location.assign(destination);
  }, [destination, dirty]);
  // 뒤로 가기로 이동 직전 화면이 그대로 복원되면 다시 제출할 수 있게 한다.
  useEffect(() => {
    if (!destination) return;
    const restore = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      setDestination(undefined);
      setStatus("idle");
      onBusy?.(false);
    };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, [destination, onBusy]);
  useEffect(() => {
    if (status !== "leaving") return;
    const timer = setTimeout(() => setStatus("stalled"), leaveWaitMs);
    return () => clearTimeout(timer);
  }, [status]);
  useUnsavedGuard(dirtyGuard && dirty);

  const [pending, setPending] = useState<FormData>();
  // 제출 중에는 fieldset이 비활성이라 누른 버튼의 포커스가 사라진다. 처리가 끝나면 포커스를 잃은 경우에만 그 버튼으로 되돌린다.
  // 이동하지 못한 폼은 계속 비활성이므로 이동 버튼으로 옮긴다.
  const restoreFocus = useRef<HTMLElement | null>(null),
    leaveLink = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const target =
      status === "stalled" ? leaveLink.current : restoreFocus.current;
    if (busy || !target) return;
    restoreFocus.current = null;
    if (
      target.isConnected &&
      (!document.activeElement || document.activeElement === document.body)
    )
      target.focus();
  }, [busy, status]);
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    restoreFocus.current =
      submitter instanceof HTMLElement
        ? submitter
        : document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
    const form = new FormData(event.currentTarget);
    if (confirmation) {
      setPending(form);
      return;
    }
    await perform(form);
  }
  async function perform(form: FormData) {
    setPending(undefined);
    setStatus("submitting");
    onBusy?.(true);
    let leaving = false;
    try {
      const result = await submit(form);
      setDirty(false);
      setStatus(statusAfterSubmit(result));
      if (typeof result === "string") {
        leaving = true;
        setDestination(result);
      }
    } catch (cause) {
      const error = requestError(cause);
      setStatus(
        error instanceof RequestError
          ? error
          : new Error(
              "연결에 실패했습니다. 입력을 유지하고 다시 시도해주세요.",
            ),
      );
      if (
        error instanceof RequestError &&
        [
          "PRECONDITION_REQUIRED",
          "VERSION_CONFLICT",
          "PROPOSAL_STALE",
        ].includes(error.code)
      )
        onConflict?.();
    } finally {
      if (!leaving) onBusy?.(false);
    }
  }

  function changed() {
    setDirty(true);
    setStatus((value) => (value === "success" ? "idle" : value));
  }
  return (
    <>
      <form
        className="stack"
        aria-busy={busy}
        onSubmit={send}
        onChange={changed}
      >
        <fieldset disabled={locked || disabled} className="stack">
          <FormChange value={changed}>{children}</FormChange>
          {dirtyGuard && dirty && (
            <p className="unsaved-hint" role="status">
              변경한 내용이 있습니다. 저장해 반영해주세요.
            </p>
          )}
          <button
            className={`button${danger ? " danger" : secondary ? "" : " primary"}`}
            type="submit"
          >
            {busy ? "처리 중…" : label}
          </button>
        </fieldset>
        <Feedback error={error} />
        <p className="feedback success-message" role="status">
          {status === "success" || status === "leaving" || status === "stalled"
            ? successMessage
            : busy
              ? "처리 중입니다."
              : ""}
        </p>
        {status === "stalled" && (
          <>
            <p className="help">
              요청은 처리됐어요. 화면이 바뀌지 않았다면 아래 버튼을 눌러주세요.
            </p>
            <a ref={leaveLink} className="button" href={destination}>
              다음 화면으로 이동
            </a>
          </>
        )}
      </form>
      {confirmation && (
        <ConfirmDialog
          open={!!pending}
          {...confirmation}
          cancelLabel="계속 수정"
          onCancel={() => setPending(undefined)}
          onConfirm={() => {
            if (pending && !locked) void perform(pending);
          }}
        />
      )}
    </>
  );
}

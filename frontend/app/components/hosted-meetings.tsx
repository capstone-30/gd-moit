"use client";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import type {
  DocumentRequirements,
  DocumentsInput,
} from "../../../shared/activity-documents";
import type {
  Config,
  HostedMeetingSummary,
  Me,
} from "../../../shared/contracts";
import type { HostedActivityType } from "../../../shared/hosted-activities";
import { slotLabel } from "../../../shared/slots";
import { dateRange, formatTimestamp, schoolDate } from "./calendar";
import { Heading, LoadFeedback, PageBackLink, PageButtons } from "./client";
import {
  loadAccountContext,
  useHostedNotices,
  useProjectNotices,
  useQueryState,
} from "./data";
import { DateSlotFields } from "./date-slot-fields";
import { Form } from "./form";
import { HostedActivityPoster } from "./hosted-activity-poster";
import { RequestError, requestError, rpc } from "./orpc";
import Popup, { PopupDialog, useFormDialog } from "./popup";

type MeetingRef = { meetingId: string };

export type Documents = DocumentsInput & {
  activitySubmitted: boolean;
  expensesSubmitted: boolean;
  submittedAt: string;
  updatedAt: string;
  etag: string;
};
type HostedMeeting = HostedMeetingSummary & {
  documentRequirements: DocumentRequirements;
  placeId: string | null;
  term: NonNullable<Config["term"]>;
  etag: string;
  canSchedule: boolean;
  canSubmit: boolean;
  expiresAt: string;
  myDocuments: Documents | null;
};
const scheduleLabel = (m: HostedMeetingSummary) =>
  m.date && m.slot ? `${m.date} · ${slotLabel(m.slot)}` : "활동 일정 미정";

export function ManagementIcon({
  action,
  label,
}: {
  action: "edit" | "delete";
  label: string;
}) {
  return (
    <>
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {action === "edit" ? (
          <>
            <path d="m16 3 5 5M10 14l1-5 7-7 5 5-7 7-6 1Z" />
            <path d="M4 20h16" />
          </>
        ) : (
          <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7" />
        )}
      </svg>
      <span className="sr-only">{label}</span>
    </>
  );
}

export function DocumentRequirementsSummary({
  requirements,
}: {
  requirements: DocumentRequirements;
}) {
  const labels = [
    requirements.activity && "활동 보고서",
    requirements.expenses && "활동비 사용 내역서",
  ].filter(Boolean);
  return <p className="help">제출 요구: {labels.join(" · ") || "없음"}</p>;
}

type ProjectNotice = Notice & {
  version: number;
  etag: string;
  meetings: Record<string, string>;
  submissionSummary?: { total: number; completed: number };
};

// 대상 모임이 바뀌면 서버는 어느 모임에도 게시하지 않는다.
// 이때 onTargetsMissing이 대상을 다시 불러오고, 반환한 문구를 오류로 안내한다.
export async function publishToMeetings(
  input: Parameters<typeof rpc.hostedMeetings.publish>[0],
  onTargetsMissing?: () => Promise<string>,
) {
  try {
    await rpc.hostedMeetings.publish(input);
  } catch (cause) {
    const error = requestError(cause);
    if (
      !onTargetsMissing ||
      !(error instanceof RequestError) ||
      (error.code !== "NOT_FOUND" && error.code !== "STATE_CONFLICT")
    )
      throw cause;
    throw new RequestError(await onTargetsMissing(), error.status, error.code);
  }
}

export function NoticeForm({
  projectId,
  initial,
  selected,
  note,
  stage,
  clear,
  onBusy,
  dirty,
  onDirtyChange,
  onConflict,
  onTargetsMissing,
}: {
  // 대상 모임의 ID와 이름
  selected: Record<string, string>;
  note?: string;
  stage?: "waiting" | "unscheduled";
  clear: () => void;
  onBusy: (busy: boolean) => void;
  dirty: boolean;
  onDirtyChange: (dirty: boolean) => void;
  onConflict?: () => void;
  onTargetsMissing?: () => Promise<string>;
} & (
  | { projectId: string; initial?: ProjectNotice }
  | { projectId?: never; initial?: never }
)) {
  const [configure, setConfigure] = useState(
    Boolean(initial?.documentRequirements),
  );
  const meetingIds = Object.keys(selected),
    titles = Object.values(selected);
  const defaults = initial?.documentRequirements;
  return (
    <Form
      dirtyGuard
      dirty={dirty}
      onDirtyChange={onDirtyChange}
      onBusy={onBusy}
      onConflict={onConflict}
      label={
        initial
          ? "공지 수정 저장"
          : projectId
            ? "전체 모임에 공지 게시"
            : meetingIds.length > 1
              ? `모임 ${meetingIds.length}개에 공지 게시`
              : "이 모임에 공지 게시"
      }
      submit={async (f) => {
        const content = {
          title: String(f.get("title")),
          body: String(f.get("body")),
          documentRequirements: configure
            ? {
                activity: f.get("requireActivity") === "on",
                expenses: f.get("requireExpenses") === "on",
              }
            : null,
        };
        if (initial) {
          await rpc.projects.updateNotice({
            projectId,
            noticeId: initial.id,
            ...content,
            version: initial.version,
          });
        } else {
          const body = {
            ...content,
            documentRequirements: content.documentRequirements ?? undefined,
          };
          if (projectId) {
            try {
              await rpc.projects.publish({ projectId, ...body });
            } catch (cause) {
              const error = requestError(cause);
              if (
                !(error instanceof RequestError) ||
                error.code !== "STATE_CONFLICT"
              )
                throw cause;
              throw new RequestError(
                "공지를 받을 모임이 없어요. 모임을 등록한 뒤 다시 시도해 주세요.",
                error.status,
                error.code,
              );
            }
          } else {
            await publishToMeetings(
              { ...body, meetingIds, stage },
              onTargetsMissing,
            );
          }
        }
        clear();
      }}
    >
      <p role="status">
        {meetingIds.length
          ? `대상 모임 ${meetingIds.length}개: ${titles.slice(0, 10).join(", ")}${titles.length > 10 ? ` 외 ${titles.length - 10}개` : ""}`
          : "이 프로젝트의 전체 모임에 게시합니다. 대상은 변경할 수 없습니다."}
      </p>
      {note && <p className="help">{note}</p>}
      <label htmlFor="notice-title">공지 제목</label>
      <input
        id="notice-title"
        name="title"
        required
        maxLength={100}
        // biome-ignore lint/a11y/noAutofocus: 공지 작성 창을 열면 제목 입력란에 포커스를 둔다.
        autoFocus
        defaultValue={initial?.title}
      />
      <label htmlFor="notice-body">공지 내용</label>
      <textarea
        id="notice-body"
        name="body"
        required
        maxLength={5000}
        defaultValue={initial?.body}
      />
      {!stage && (
        <label className="check-line">
          <input
            type="checkbox"
            checked={configure}
            onChange={(e) => setConfigure(e.target.checked)}
          />
          이 공지로 제출 서류 설정
        </label>
      )}
      {configure && (
        <fieldset>
          <legend>제출을 요구할 서류</legend>
          <label className="check-line">
            <input
              type="checkbox"
              name="requireActivity"
              defaultChecked={defaults?.activity}
            />
            활동 보고서
          </label>
          <label className="check-line">
            <input
              type="checkbox"
              name="requireExpenses"
              defaultChecked={defaults?.expenses}
            />
            활동비 사용 내역서
          </label>
          <p className="help">
            선택한 서류의 제출을 활성화합니다. 모두 해제하면 제출 요구가
            없어지며 기존 자료는 보존됩니다. 현재 제출 요구는 게시 순서상 마지막
            제출 설정 공지를 따릅니다.
          </p>
        </fieldset>
      )}
    </Form>
  );
}

// 열 때마다 새로 마운트해 이전 입력을 남기지 않는다.
export function NoticeDialog({
  title,
  onClose,
  onPublished,
  ...target
}: {
  title: string;
  onClose: () => void;
  onPublished: () => void;
} & Pick<
  Parameters<typeof NoticeForm>[0],
  "projectId" | "selected" | "note" | "stage" | "onTargetsMissing"
>) {
  const { close, confirmation, busy, ...form } = useFormDialog(onClose);
  return (
    <PopupDialog title={title} open onClose={close}>
      <NoticeForm {...target} {...form} clear={onPublished} />
      {confirmation}
    </PopupDialog>
  );
}

export function ProjectNotices({
  projectId,
  onCreate,
  onChanged,
  timezone = "UTC",
}: {
  timezone?: string;
  projectId: string;
  onCreate?: () => void;
  onChanged?: () => void;
}) {
  const state = useProjectNotices(projectId);
  const [editing, setEditing] = useState<ProjectNotice | null>(null);
  const [deleting, setDeleting] = useState<ProjectNotice | null>(null);
  const currentDeletion =
    state.data?.data.find((n) => n.id === deleting?.id) ?? deleting;
  const form = useFormDialog(() => setEditing(null));
  const latest = state.data?.data.find((n) => n.id === editing?.id);
  return (
    <section
      className="detail-section vertical-card"
      aria-label="프로젝트 공지사항"
    >
      <div className="section-heading notice-section-heading">
        <h2>공지사항</h2>
        <button
          type="button"
          className="button notice-create"
          disabled={form.busy || !onCreate}
          aria-label="공지사항 작성"
          title="공지사항 작성"
          aria-haspopup="dialog"
          onClick={onCreate}
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-7" />
            <path d="m16 3 5 5M10 14l1-5 7-7 5 5-7 7-6 1Z" />
          </svg>
        </button>
      </div>
      <p className="help">
        {onCreate
          ? "작성한 공지는 전체 소속 모임에 게시됩니다. 공지를 열면 수정·삭제 아이콘을 사용할 수 있습니다."
          : "공지를 쓰려면 먼저 모임을 등록하세요."}
      </p>
      <LoadFeedback state={state} />
      {state.data && (
        <>
          {state.data.data.length ? (
            <div className="notice-list">
              {state.data.data.map((n) => (
                <NoticeCard
                  timezone={timezone}
                  key={n.id}
                  notice={n}
                  summary={n.submissionSummary}
                  onEdit={() => setEditing(n)}
                  onDelete={() => setDeleting(n)}
                  audience={Object.values(n.meetings).join(", ")}
                />
              ))}
            </div>
          ) : (
            <p className="muted">
              게시된 공지사항이 없습니다. 우측 상단 버튼으로 첫 공지를
              작성해보세요.
            </p>
          )}
          <div className="form-actions pagination">
            <PageButtons
              {...state}
              nextCursor={state.data.nextCursor}
              labels={["이전 공지", "다음 공지"]}
            />
          </div>
        </>
      )}
      {editing && (
        <PopupDialog title="공지사항 수정" open onClose={form.close}>
          <NoticeForm
            projectId={projectId}
            initial={{
              ...editing,
              version: latest?.version ?? editing.version,
            }}
            selected={editing.meetings}
            {...form}
            onConflict={state.reload}
            clear={() => {
              setEditing(null);
              state.reload();
              onChanged?.();
            }}
          />
          {form.confirmation}
        </PopupDialog>
      )}
      {currentDeletion && (
        <PopupDialog
          title="공지사항 삭제"
          open
          onClose={() => {
            if (!form.busy) setDeleting(null);
          }}
        >
          <Form
            danger
            label="공지사항 삭제"
            onBusy={form.onBusy}
            onConflict={state.reload}
            submit={async () => {
              await rpc.projects.deleteNotice({
                projectId,
                noticeId: currentDeletion.id,
                expectedVersion: currentDeletion.etag,
              });
              setDeleting(null);
              state.reload();
              onChanged?.();
            }}
          >
            <p>
              ‘{currentDeletion.title}’ 공지를 대상 모임{" "}
              {Object.keys(currentDeletion.meetings).length}개에서 삭제합니다.
            </p>
            <p className="help">
              모임과 제출 자료는 유지합니다. 요구 서류는 남은 공지의 마지막 제출
              설정을 따르며, 설정 공지가 없으면 제출 요구가 해제됩니다.
            </p>
            <label className="check-line">
              <input type="checkbox" name="confirm" required />
              공지를 삭제합니다. 삭제 후 되돌릴 수 없습니다.
            </label>
          </Form>
        </PopupDialog>
      )}
    </section>
  );
}

function ScheduleForm({
  action,
  meeting,
  timezone,
  places,
  reload,
}: {
  action: MeetingRef;
  meeting: HostedMeeting;
  timezone: string;
  places: Config["places"];
  reload: () => void;
}) {
  const range = dateRange(timezone, meeting.term.startsOn, meeting.term.endsOn);
  return (
    <section className="detail-section vertical-card">
      <h2>활동일·장소 설정</h2>
      <Form
        dirtyGuard
        label="활동 일정·장소 저장"
        onConflict={reload}
        submit={async (f) => {
          await rpc.hostedMeetings.schedule({
            ...action,
            date: String(f.get("date")),
            slot: Number(f.get("slot")),
            placeId: String(f.get("placeId")),
            expectedVersion: meeting.etag,
          });
          reload();
        }}
      >
        <p className="help">
          배정된 학생 누구나 설정할 수 있습니다. 서류 제출 후에는 변경할 수
          없습니다.
        </p>
        <DateSlotFields
          prefix="hosted"
          range={range}
          slots={meeting.term.slots}
          initialDate={meeting.date ?? range.min}
          initialSlot={meeting.slot ?? ""}
          dateLabel="활동일"
          slotLabel="활동 교시"
        />
        <label htmlFor="hosted-place">공개 장소</label>
        <select
          id="hosted-place"
          name="placeId"
          required
          defaultValue={meeting.placeId ?? ""}
        >
          <option value="" disabled>
            장소 선택
          </option>
          {places.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </Form>
    </section>
  );
}

type Notice = {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  updatedAt?: string;
  documentRequirements: DocumentRequirements | null;
};
export function NoticeCard({
  notice: n,
  onEdit,
  onDelete,
  audience,
  summary,
  timezone = "UTC",
}: {
  timezone?: string;
  notice: Notice;
  summary?: { total: number; completed: number };
  onEdit?: () => void;
  onDelete?: () => void;
  audience?: string;
}) {
  const required = n.documentRequirements;
  const requests = required && (required.activity || required.expenses);
  return (
    <article className="submission-record notice-record">
      <div className="notice-heading">
        <Popup
          className="notice-title-popup"
          title={n.title}
          triggerClassName="notice-title"
          trigger={
            <>
              <span className="badge">{requests ? "서류 제출" : "공지"}</span>
              <span className="notice-title-text">{n.title}</span>
            </>
          }
          actions={
            (onEdit || onDelete) && (
              <div className="notice-actions">
                {onEdit && (
                  <button
                    className="button management-button"
                    type="button"
                    aria-label="공지사항 수정"
                    title="공지사항 수정"
                    aria-haspopup="dialog"
                    onClick={onEdit}
                  >
                    <ManagementIcon action="edit" label="공지사항 수정" />
                  </button>
                )}
                {onDelete && (
                  <button
                    className="button danger management-button"
                    type="button"
                    aria-label="공지사항 삭제"
                    title="공지사항 삭제"
                    aria-haspopup="dialog"
                    onClick={onDelete}
                  >
                    <ManagementIcon action="delete" label="공지사항 삭제" />
                  </button>
                )}
              </div>
            )
          }
        >
          <p className="help">
            {formatTimestamp(n.createdAt, timezone)}
            {n.updatedAt &&
              n.updatedAt !== n.createdAt &&
              ` · 수정 ${formatTimestamp(n.updatedAt, timezone)}`}
          </p>
          {audience && <p className="help">대상 모임: {audience}</p>}
          <p className="document-text">{n.body}</p>

          {required && (
            <div>
              <p className="help">게시 당시 제출 설정</p>
              <DocumentRequirementsSummary requirements={required} />
            </div>
          )}
        </Popup>
        {requests && summary && (
          <span className="notice-submission-summary">
            <span className="sr-only">
              {summary.total}명 중 {summary.completed}명 제출 완료
            </span>
            <span aria-hidden="true">
              {summary.completed}/{summary.total}명 제출
            </span>
          </span>
        )}
      </div>
    </article>
  );
}

export function Notices({
  id,
  onRefresh,
  timezone = "UTC",
  empty = "게시된 공지사항이 없습니다. 담당자가 공지를 등록하면 여기에 표시됩니다.",
}: {
  timezone?: string;
  id: string;
  // 지정하면 새로고침 버튼을 두고 공지와 함께 모임 정보도 다시 불러온다.
  onRefresh?: () => void;
  empty?: string;
}) {
  const state = useHostedNotices(id);
  return (
    <section className="detail-section vertical-card">
      <div className="section-heading notice-section-heading">
        <h2>공지사항</h2>
        {onRefresh && (
          <button
            type="button"
            className="text-button"
            onClick={() => {
              state.reload();
              onRefresh();
            }}
            disabled={state.loading}
          >
            공지 새로고침
          </button>
        )}
      </div>
      <LoadFeedback state={state} />
      {state.data && (
        <>
          {state.data.data.length === 0 ? (
            <p className="muted">{empty}</p>
          ) : (
            <div className="notice-list">
              {state.data.data.map((n) => (
                <NoticeCard timezone={timezone} key={n.id} notice={n} />
              ))}
            </div>
          )}
          <div className="form-actions pagination">
            <PageButtons
              {...state}
              nextCursor={state.data.nextCursor}
              labels={["이전 공지", "다음 공지"]}
            />
          </div>
        </>
      )}
    </section>
  );
}

export function ReferencePoster({
  type,
  triggerClassName,
}: {
  type?: HostedActivityType;
  triggerClassName?: string;
}) {
  return type && type !== "general" ? (
    <Popup
      title="활동 참고 포스터"
      trigger="참고 포스터 보기"
      triggerClassName={triggerClassName}
    >
      <HostedActivityPoster type={type} />
      <p className="help">
        참고 포스터입니다. 실제 일정·장소는 활동 안내를 확인하세요. 앱에서는
        지원금 지급·정산을 제공하지 않습니다.
      </p>
    </Popup>
  ) : null;
}

// 배정된 학생이 보는 모임 상세다. 담당자 화면은 hosted-meeting-manager.tsx에 있다.
export function HostedMeetingDetail({ id }: { id: string }) {
  const state = useQueryState(
      useQuery({
        queryKey: ["hostedMeetingDetail", id],
        queryFn: async ({ signal }) => {
          const [m, { me, c }] = await Promise.all([
            rpc.hostedMeetings.detail({ meetingId: id }, { signal }),
            loadAccountContext(signal),
          ]);
          return { m: m.data, me, c };
        },
      }),
    ),
    d = state.data;
  return (
    <>
      <PageBackLink href="/meetings/manage#hosted">
        모임 관리로 돌아가기
      </PageBackLink>
      <LoadFeedback state={state} />
      {d && (
        <>
          <Heading
            title={d.m.title}
            description={`${scheduleLabel(d.m)} · ${d.m.place ?? "장소 미정"}`}
          />
          <section className="time-banner">
            <span className="badge">대학 주관</span>
            <h2>활동 안내</h2>
            {d.m.projectTitle && <p>프로젝트: {d.m.projectTitle}</p>}
            <p>
              학생 {d.m.memberCount}/{d.m.capacity}명 · 자료 보관 만료:{" "}
              {formatTimestamp(d.m.expiresAt, d.c.school?.timezone ?? "UTC")}
            </p>
            <p className="help">
              활동 서류는 제출한 본인과 주관 담당자만 확인합니다.
              연락처·계좌번호 등 불필요한 개인정보를 작성하지 마세요.
            </p>
            <ReferencePoster type={d.m.activityType} />
          </section>
          <Notices
            timezone={d.c.school?.timezone ?? "UTC"}
            id={id}
            onRefresh={state.reload}
          />
          <StudentDocuments
            meeting={d.m}
            c={d.c}
            me={d.me}
            reload={state.reload}
          />
        </>
      )}
    </>
  );
}

function StudentDocuments({
  meeting,
  c,
  me,
  reload,
}: {
  meeting: HostedMeeting;
  c: Config;
  me?: Me;
  reload: () => void;
}) {
  if (!meeting.isMember) return null;
  const ref = { meetingId: meeting.id };
  const isStudent = me?.role !== "institution";
  return (
    <>
      {isStudent && meeting.canSchedule && c.school && (
        <ScheduleForm
          action={ref}
          meeting={meeting}
          timezone={c.school.timezone}
          places={c.places}
          reload={reload}
        />
      )}
      <section className="detail-section vertical-card">
        <h2>활동 서류 제출</h2>
        {meeting.myDocuments && me && (
          <DocumentView
            timezone={c.school?.timezone ?? "UTC"}
            meetingId={meeting.id}
            userId={me.id}
            documents={meeting.myDocuments}
          />
        )}
        <ReportForm
          action={isStudent && meeting.canSubmit ? ref : undefined}
          timezone={c.school?.timezone ?? "UTC"}
          meeting={meeting}
          reload={reload}
        />
      </section>
      {isStudent && (
        <section className="detail-section vertical-card">
          <h2>모임 참여 관리</h2>
          <p className="help">
            참여를 취소하면 이 주관 모임에서 나가며 제출한 활동 서류도 함께
            삭제됩니다.
          </p>
          <Popup title="참여 취소" triggerClassName="button danger">
            <Form
              danger
              label="참여 취소·서류 삭제"
              submit={async () => {
                await rpc.hostedMeetings.leave(ref);
                return "/meetings/manage#hosted";
              }}
            >
              <label className="check-line">
                <input type="checkbox" name="confirm" required />
                참여와 제출 서류를 함께 삭제합니다.
              </label>
            </Form>
          </Popup>
        </section>
      )}
    </>
  );
}

export function DocumentView({
  meetingId,
  userId,
  documents,
  timezone,
  expanded = false,
}: {
  timezone: string;
  meetingId: string;
  userId: string;
  documents: Documents;
  // 이미 팝업 안이면 내용을 바로 펼쳐 보여 준다.
  expanded?: boolean;
}) {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  async function download(kind: "activity" | "expenses") {
    setPending(true);
    setError("");
    try {
      const csv = await rpc.hostedMeetings.download({
        meetingId,
        userId,
        kind,
      });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(
        new Blob([csv], { type: "text/csv;charset=utf-8" }),
      );
      link.download =
        kind === "activity" ? "activity-report.csv" : "expense-statement.csv";
      try {
        link.click();
      } finally {
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      }
    } catch (cause) {
      setError(requestError(cause).message);
    } finally {
      setPending(false);
    }
  }
  const content = (
    <>
      {documents.activitySubmitted && (
        <>
          <h3>활동 내용</h3>
          <p className="document-text">{documents.content}</p>
          <h3>활동 성과</h3>
          <p className="document-text">{documents.outcome}</p>
        </>
      )}
      {documents.expensesSubmitted && (
        <>
          <h3>활동비 사용 내역</h3>
          {documents.expenses.length === 0 ? (
            <p>지출 없음</p>
          ) : (
            <ul className="expense-items">
              {documents.expenses.map((e, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: 제출된 읽기 전용 항목에는 ID가 없다.
                <li key={i}>
                  <span>
                    {e.date} · {e.description}
                  </span>
                  <strong>{e.amount.toLocaleString("ko-KR")}원</strong>
                </li>
              ))}
            </ul>
          )}
          <p>
            <strong>
              합계{" "}
              {documents.expenses
                .reduce((n, e) => n + e.amount, 0)
                .toLocaleString("ko-KR")}
              원
            </strong>
          </p>
        </>
      )}
    </>
  );
  return (
    <div className="document-view">
      {error && <p role="alert">{error}</p>}
      <p className="help">
        최초 제출 {formatTimestamp(documents.submittedAt, timezone)} · 최종 수정{" "}
        {formatTimestamp(documents.updatedAt, timezone)}
      </p>
      {expanded ? content : <Popup title="제출 서류 보기">{content}</Popup>}
      <div className="form-actions">
        {documents.activitySubmitted && (
          <button
            type="button"
            className="button"
            disabled={pending}
            onClick={() => download("activity")}
          >
            활동 보고서 CSV
          </button>
        )}
        {documents.expensesSubmitted && (
          <button
            type="button"
            className="button"
            disabled={pending}
            onClick={() => download("expenses")}
          >
            사용 내역서 CSV
          </button>
        )}
      </div>
    </div>
  );
}

export function ReportForm({
  action,
  meeting,
  reload,
  timezone = "UTC",
}: {
  action?: MeetingRef;
  timezone?: string;
  meeting: HostedMeeting;
  reload: () => void;
}) {
  const [expenses, setExpenses] = useState(() =>
    (meeting.myDocuments?.expenses ?? []).map((e, index) => ({
      date: e.date,
      description: e.description,
      amount: String(e.amount),
      rowId: index,
    })),
  );
  const nextExpenseRowId = useRef(expenses.length);
  function change(
    index: number,
    key: "date" | "description" | "amount",
    value: string,
  ) {
    setExpenses((rows) =>
      rows.map((row, i) => (i === index ? { ...row, [key]: value } : row)),
    );
  }
  if (
    !meeting.documentRequirements.activity &&
    !meeting.documentRequirements.expenses
  )
    return (
      <p className="muted">
        현재 제출을 요구하는 서류가 없습니다. 새 제출 안내는 공지사항에서
        확인해주세요.
      </p>
    );
  if (!action)
    return (
      <div className="stack">
        <p>
          {!meeting.date
            ? "활동 일정과 장소를 먼저 설정해주세요."
            : "활동일부터 서류를 제출할 수 있어요."}
        </p>
        <p className="help">
          {meeting.date ? `활동일: ${meeting.date}. ` : ""}
          {meeting.canSchedule
            ? "위 활동 일정 설정에서 확인·수정할 수 있어요."
            : "설정된 활동 일정은 위 활동 안내에서 확인할 수 있어요."}
        </p>
      </div>
    );
  return (
    <Form
      dirtyGuard
      label={meeting.myDocuments ? "서류 수정 제출" : "요구 서류 제출"}
      onConflict={reload}
      submit={async (f) => {
        const { activity, expenses: requiresExpenses } =
          meeting.documentRequirements;
        try {
          await rpc.hostedMeetings.submit({
            ...action,
            content: activity ? String(f.get("content")) : undefined,
            outcome: activity ? String(f.get("outcome")) : undefined,
            expenses: requiresExpenses
              ? expenses.map(({ date, description, amount }) => ({
                  date,
                  description,
                  amount: Number(amount),
                }))
              : undefined,
            expectedVersion: meeting.myDocuments?.etag,
          });
          reload();
        } catch (cause) {
          const error = requestError(cause);
          if (error instanceof RequestError && error.code === "STATE_CONFLICT")
            reload();
          throw error;
        }
      }}
    >
      <fieldset
        className="stack document-fields"
        hidden={!meeting.documentRequirements.activity}
        disabled={!meeting.documentRequirements.activity}
      >
        <div className="form-section-heading">
          <h3>활동 보고서</h3>
          <p className="help">
            무엇을 했고, 어떤 결과를 얻었는지 작성해주세요.
          </p>
        </div>
        <label htmlFor="activity-content">활동 내용</label>
        <textarea
          id="activity-content"
          required
          maxLength={5000}
          name="content"
          defaultValue={meeting.myDocuments?.content ?? ""}
        />
        <label htmlFor="activity-outcome">활동 성과</label>
        <textarea
          id="activity-outcome"
          required
          maxLength={2000}
          name="outcome"
          defaultValue={meeting.myDocuments?.outcome ?? ""}
        />
      </fieldset>
      <fieldset
        className="stack document-fields"
        hidden={!meeting.documentRequirements.expenses}
        disabled={!meeting.documentRequirements.expenses}
      >
        <div className="form-section-heading">
          <h3>활동비 사용 내역서</h3>
        </div>
        <p className="help">
          지출이 없다면 항목을 추가하지 않고 제출하세요. 금액은 원 단위이며 최대
          합계 100,000,000원입니다.
        </p>
        <p id="expense-date-help" className="help">
          지출일은 학교 기준 오늘({schoolDate(timezone)})까지 입력할 수
          있습니다.
        </p>
        {expenses.map((e, i) => (
          <fieldset className="expense-row" key={e.rowId}>
            <legend>지출 {i + 1}</legend>
            <div>
              <label htmlFor={`expense-date-${i}`}>지출일</label>
              <input
                id={`expense-date-${i}`}
                type="date"
                required
                max={schoolDate(timezone)}
                aria-describedby="expense-date-help"
                value={e.date}
                onChange={(event) => change(i, "date", event.target.value)}
              />
            </div>
            <div>
              <label htmlFor={`expense-purpose-${i}`}>사용 목적</label>
              <input
                id={`expense-purpose-${i}`}
                required
                maxLength={120}
                value={e.description}
                onChange={(event) =>
                  change(i, "description", event.target.value)
                }
              />
            </div>
            <div>
              <label htmlFor={`expense-amount-${i}`}>금액 (원)</label>
              <input
                id={`expense-amount-${i}`}
                type="number"
                required
                min={1}
                max={100000000}
                step={1}
                value={e.amount}
                onChange={(event) => change(i, "amount", event.target.value)}
              />
            </div>
            <button
              className="button"
              type="button"
              onClick={() =>
                setExpenses((rows) => rows.filter((_, index) => index !== i))
              }
            >
              항목 삭제
            </button>
          </fieldset>
        ))}
        <button
          className="button"
          type="button"
          disabled={expenses.length >= 20}
          onClick={() => {
            const rowId = nextExpenseRowId.current++;
            setExpenses((rows) => [
              ...rows,
              { date: meeting.date ?? "", description: "", amount: "", rowId },
            ]);
          }}
        >
          지출 항목 추가
        </button>
        <p className="expense-total" role="status">
          합계{" "}
          {expenses
            .reduce((n, e) => n + (Number(e.amount) || 0), 0)
            .toLocaleString("ko-KR")}
          원 · {expenses.length}/20항목
        </p>
      </fieldset>
      <p className="help">
        제출하면 주관 담당자가 제출한 서류를 열람·다운로드할 수 있습니다.
      </p>
    </Form>
  );
}

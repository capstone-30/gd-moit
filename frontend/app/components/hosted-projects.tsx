"use client";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import type { HostedProjectSummary } from "../../../shared/contracts";
import {
  type HostedStage,
  hostedStageKeys,
  hostedStages,
} from "../../../shared/hosted-stages";
import AppLink from "./app-link";
import { schoolDate } from "./calendar";
import { Heading, LoadFeedback, PageBackLink, PageButtons } from "./client";
import {
  useConfiguration,
  useProject,
  useProjects,
  useRefreshHosted,
} from "./data";
import { Form } from "./form";
import { MeetingBrowser } from "./hosted-meeting-browser";
import {
  ManagementIcon,
  NoticeDialog,
  ProjectNotices,
} from "./hosted-meetings";
import { ActivityThumbnail } from "./list-rows";
import Popup, { PopupDialog, useFormDialog } from "./popup";
import { RequestError, requestError, rpc } from "./trpc";

const projectsPath = "/institutions/meetings";
const newProjectPath = "/institutions/projects/new";
export const projectPath = (projectId: string) =>
  `${projectsPath}/projects/${encodeURIComponent(projectId)}`;

// 끝난 모임부터 아직 정하지 않은 모임까지 진행된 순서로 쌓는다.
const progressOrder = [
  "done",
  "waiting",
  "upcoming",
  "unscheduled",
] as const satisfies HostedStage[];

export function HostedProjectCard({
  project: p,
}: {
  project: HostedProjectSummary;
}) {
  const present = progressOrder.filter((stage) => p.stages[stage]);
  return (
    <li className="project-card">
      <ActivityThumbnail type={p.activityType} />
      <div className="project-card-body">
        <div className="project-card-heading">
          <div>
            <h2>
              <AppLink className="row-link" href={projectPath(p.id)}>
                {p.title}
              </AppLink>
            </h2>
            <p>
              모임 {p.meetingCount}개 · 참여자 {p.memberCount}명
            </p>
          </div>
          {p.missingCount > 0 && (
            <span className="badge">서류 {p.missingCount}명 남음</span>
          )}
        </div>
        {present.length ? (
          <>
            <span className="stage-bar" aria-hidden="true">
              {present.map((stage) => (
                <span
                  key={stage}
                  data-stage={stage}
                  style={{ flexGrow: p.stages[stage] }}
                />
              ))}
            </span>
            <ul className="stage-counts">
              {present.map((stage) => (
                <li key={stage}>
                  <i data-stage={stage} aria-hidden="true" />
                  {hostedStages[stage]} <strong>{p.stages[stage]}</strong>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p>아직 등록한 모임이 없어요</p>
        )}
      </div>
    </li>
  );
}

export function HostedProjectManager() {
  const state = useProjects();
  return (
    <div className="staff-page project-list">
      <Heading title="프로젝트">
        <AppLink className="button primary" href={newProjectPath}>
          새 프로젝트
        </AppLink>
      </Heading>
      <LoadFeedback state={state} />
      {state.data && (
        <>
          {state.data.data.length ? (
            <ul className="project-cards">
              {state.data.data.map((p) => (
                <HostedProjectCard key={p.id} project={p} />
              ))}
            </ul>
          ) : (
            <div className="empty-state">
              <span className="empty-mark" aria-hidden="true">
                ＋
              </span>
              <h2>아직 만든 프로젝트가 없어요</h2>
              <p>활동을 고르고 첫 프로젝트를 만들어 보세요.</p>
              <AppLink className="button primary" href={newProjectPath}>
                새 프로젝트
              </AppLink>
            </div>
          )}
          <div className="form-actions pagination">
            <PageButtons {...state} nextCursor={state.data.nextCursor} />
          </div>
        </>
      )}
      <AppLink className="text-link" href={`${projectsPath}/all`}>
        전체 모임 보기 · 프로젝트 미지정 모임 포함
      </AppLink>
    </div>
  );
}

export function HostedProjectPage({ projectId }: { projectId: string }) {
  const state = useProject(projectId),
    config = useConfiguration().data,
    refresh = useRefreshHosted();
  const project = state.data,
    timezone = config?.school?.timezone;
  const [editor, setEditor] = useState<"meetings" | "notice" | null>(null);
  const [message, setMessage] = useState("");
  const [pageReset, setPageReset] = useState(0);
  const form = useFormDialog(
    () => setEditor(null),
    "저장하지 않은 입력을 버리고 닫을까요?",
  );
  function finish(next: string) {
    setEditor(null);
    setMessage(next);
    refresh();
  }
  function openMeetings() {
    setMessage("");
    setEditor("meetings");
  }
  const keepUntil =
    project &&
    timezone &&
    schoolDate(timezone, new Date(project.expiresAt)).split("-");
  return (
    <div className="staff-page">
      <PageBackLink href={projectsPath}>프로젝트 관리로 돌아가기</PageBackLink>
      <LoadFeedback state={state} />
      {project && (
        <>
          <div className="page-heading project-heading">
            <ActivityThumbnail type={project.activityType} />
            <div>
              <h1>{project.title}</h1>
              <p className="lede">
                모임 {project.meetingCount}개 · 참여자 {project.memberCount}명
                {keepUntil && (
                  <span className="nowrap">
                    {" · "}
                    {keepUntil[0]}년 {Number(keepUntil[1])}월{" "}
                    {Number(keepUntil[2])}일까지 보관
                  </span>
                )}
              </p>
            </div>
            <div className="management-actions">
              <ProjectTitleEditor project={project} reload={refresh} />
              <DeleteHostedProject project={project} />
              <button
                type="button"
                className="button primary"
                aria-haspopup="dialog"
                onClick={openMeetings}
              >
                모임 등록
              </button>
            </div>
          </div>
          {message && (
            <p className="feedback success-message" role="status">
              {message}
            </p>
          )}
          <MeetingBrowser
            title="소속 모임"
            count={project.meetingCount}
            projectId={projectId}
            resetVersion={pageReset}
            onNoticePublished={setMessage}
            empty={
              <>
                <h3>아직 등록한 모임이 없어요</h3>
                <p>모임 이름과 학생 구성을 입력해 첫 모임을 등록하세요.</p>
                <button
                  type="button"
                  className="button primary"
                  aria-haspopup="dialog"
                  onClick={openMeetings}
                >
                  첫 모임 등록
                </button>
              </>
            }
          >
            <ProjectNotices
              timezone={timezone}
              projectId={projectId}
              onChanged={refresh}
              onCreate={
                project.meetingCount
                  ? () => {
                      setMessage("");
                      setEditor("notice");
                    }
                  : undefined
              }
            />
          </MeetingBrowser>
          {editor === "meetings" && (
            <PopupDialog title="모임 일괄 등록" open onClose={form.close}>
              <CreateHostedMeetings
                projectId={projectId}
                done={(count) => {
                  setPageReset((n) => n + 1);
                  finish(`${count}개 모임을 등록했습니다.`);
                }}
                {...form}
              />
              {form.confirmation}
            </PopupDialog>
          )}
          {editor === "notice" && (
            <NoticeDialog
              title="전체 모임에 공지"
              projectId={projectId}
              selected={{}}
              onClose={() => setEditor(null)}
              onPublished={() => finish("전체 모임에 공지를 게시했습니다.")}
            />
          )}
        </>
      )}
    </div>
  );
}

export function AllHostedMeetings() {
  // 모임을 열었다가 뒤로 와도 고른 단계가 그대로 보이게 주소에서 단계를 읽는다.
  const selected = useSearchParams().get("stage"),
    stage = hostedStageKeys.find((key) => key === selected),
    [message, setMessage] = useState("");
  function filter(next?: HostedStage) {
    setMessage("");
    // window.history.state를 넘기면 Next.js 라우터가 바뀐 주소를 반영하지 않는다.
    window.history.replaceState(
      null,
      "",
      next ? `?stage=${next}` : window.location.pathname,
    );
  }
  return (
    <div className="staff-page">
      <PageBackLink href={projectsPath}>프로젝트 관리로 돌아가기</PageBackLink>
      <Heading
        title="전체 모임"
        description="프로젝트를 지정하지 않은 모임도 함께 보여 드려요."
      />
      <fieldset className="type-filters">
        <legend className="sr-only">진행 단계</legend>
        {[undefined, ...hostedStageKeys].map((value) => (
          <label key={value ?? ""}>
            <input
              type="radio"
              name="stage"
              aria-label={value ? hostedStages[value] : "전체"}
              value={value ?? ""}
              checked={stage === value}
              onChange={() => filter(value)}
            />
            <span aria-hidden="true">
              {value ? hostedStages[value] : "전체"}
            </span>
          </label>
        ))}
      </fieldset>
      {message && (
        <p className="feedback success-message" role="status">
          {message}
        </p>
      )}
      <MeetingBrowser
        key={stage}
        title={stage ? hostedStages[stage] : "전체 모임"}
        stage={stage}
        onNoticePublished={setMessage}
        empty={
          stage ? (
            <h3>{hostedStages[stage]} 모임이 없어요</h3>
          ) : (
            <>
              <h3>아직 등록한 모임이 없어요</h3>
              <p>프로젝트를 만든 뒤 모임을 등록하세요.</p>
              <AppLink className="button primary" href={newProjectPath}>
                새 프로젝트
              </AppLink>
            </>
          )
        }
      />
    </div>
  );
}

function DeleteHostedProject({
  project,
}: {
  project: Pick<HostedProjectSummary, "id" | "title">;
}) {
  return (
    <Popup
      title="프로젝트 삭제"
      trigger={<ManagementIcon action="delete" label="프로젝트 삭제" />}
      triggerClassName="button danger management-button"
    >
      <Form
        danger
        label="프로젝트 삭제"
        submit={async () => {
          await rpc.projects.delete.mutate({ projectId: project.id });
          return "/institutions/meetings";
        }}
      >
        <p>
          ‘{project.title}’ 프로젝트와 소속 모임·참여·공지·제출 자료를 모두
          삭제합니다.
        </p>
        <label className="check-line">
          <input type="checkbox" name="confirm" required />
          삭제 후 되돌릴 수 없음을 확인했습니다.
        </label>
      </Form>
    </Popup>
  );
}

export function ProjectTitleEditor({
  project,
  reload,
}: {
  project: Pick<HostedProjectSummary, "id" | "title">;
  reload: () => void;
}) {
  return (
    <Popup
      title="프로젝트 제목 수정"
      className="project-title-action"
      trigger={<ManagementIcon action="edit" label="프로젝트 제목 수정" />}
      triggerClassName="button management-button"
    >
      <Form
        label="제목 저장"
        successMessage="프로젝트 제목을 수정했습니다."
        onConflict={reload}
        submit={async (f) => {
          await rpc.projects.rename.mutate({
            projectId: project.id,
            title: String(f.get("title")),
            previousTitle: project.title,
          });
          reload();
        }}
      >
        <label>
          프로젝트 제목
          <input
            name="title"
            defaultValue={project.title}
            maxLength={100}
            required
          />
        </label>
      </Form>
    </Popup>
  );
}

function CreateHostedMeetings({
  projectId,
  done,
  onBusy,
  dirty,
  onDirtyChange,
}: {
  projectId: string;
  done: (count: number) => void;
  onBusy: (busy: boolean) => void;
  dirty: boolean;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const [rows, setRows] = useState([0]);
  const [invalidRow, setInvalidRow] = useState<number>();
  return (
    <Form
      dirtyGuard
      dirty={dirty}
      onDirtyChange={onDirtyChange}
      onBusy={onBusy}
      label={`${rows.length}개 모임 한 번에 등록`}
      submit={async (f) => {
        const meetings = rows.map((id) => ({
          title: String(f.get(`title-${id}`)),
          studentEmails: String(f.get(`students-${id}`))
            .split(/[\s,;]+/)
            .filter(Boolean),
        }));
        setInvalidRow(undefined);
        try {
          await rpc.projects.createMeetings.mutate({ projectId, meetings });
          done(meetings.length);
        } catch (cause) {
          const error = requestError(cause);
          if (error instanceof RequestError && error.row) {
            setInvalidRow(rows[error.row - 1]);
            throw new RequestError(
              `모임 ${error.row}의 이름과 학생 이메일을 확인해주세요. 이름은 100자 이내, 이메일은 중복 없이 같은 학교에 가입한 학생 2~4명이어야 합니다. 전체 입력은 유지됩니다.`,
              error.status,
              error.code,
            );
          }
          throw error;
        }
      }}
    >
      <p className="help" id="batch-students-help">
        모임마다 가입한 학생 2~4명의 학교 이메일을 쉼표나 줄바꿈으로 구분하세요.
        최대 20개까지 등록하며, 일정과 장소는 학생이 정합니다. 잘못된 입력이
        있으면 전체 등록을 취소하고 입력을 유지합니다.
      </p>
      {rows.map((id, index) => (
        <fieldset
          className="batch-meeting-row vertical-card"
          key={id}
          onChange={() => {
            if (invalidRow === id) setInvalidRow(undefined);
          }}
        >
          <legend>모임 {index + 1}</legend>
          {invalidRow === id && (
            <p className="error-message" id={`batch-error-${id}`}>
              이 모임의 이름과 학생 이메일을 확인해주세요. 같은 학교에 가입한
              학생 2~4명을 중복 없이 입력하세요.
            </p>
          )}
          <div>
            <label htmlFor={`hosted-title-${id}`}>모임 이름</label>
            <input
              id={`hosted-title-${id}`}
              name={`title-${id}`}
              maxLength={100}
              required
              aria-invalid={invalidRow === id || undefined}
              // biome-ignore lint/a11y/noAutofocus: 모임 등록 창을 열면 첫 입력란에 포커스를 둔다.
              autoFocus={index === 0}
            />
          </div>
          <div>
            <label htmlFor={`hosted-students-${id}`}>학생 이메일 · 2~4명</label>
            <textarea
              id={`hosted-students-${id}`}
              name={`students-${id}`}
              required
              maxLength={1100}
              aria-describedby={`batch-students-help${invalidRow === id ? ` batch-error-${id}` : ""}`}
              aria-invalid={invalidRow === id || undefined}
              rows={2}
              placeholder="student1@school.ac.kr, student2@school.ac.kr"
            />
          </div>
          <button
            className="text-button"
            type="button"
            disabled={rows.length === 1}
            onClick={() => {
              onDirtyChange(true);
              setInvalidRow(undefined);
              setRows((current) => current.filter((row) => row !== id));
            }}
          >
            모임 {index + 1} 입력 삭제
          </button>
        </fieldset>
      ))}
      <button
        className="button"
        type="button"
        disabled={rows.length >= 20}
        onClick={() => {
          onDirtyChange(true);
          setRows((current) => [...current, Math.max(...current) + 1]);
        }}
      >
        모임 입력 추가
      </button>
    </Form>
  );
}

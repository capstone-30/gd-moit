"use client";
import { useState } from "react";
import {
  type HostedActivityType,
  hostedActivities,
} from "../../../../../shared/hosted-activities";
import AppLink from "../../../components/app-link";
import { LoadFeedback } from "../../../components/client";
import { useConfiguration } from "../../../components/data";
import { ActivityThumbnail } from "../../../components/hosted-activity-poster";
import { projectPath } from "../../../components/hosted-projects";
import { rpc } from "../../../components/orpc";
import { Choice, StepFlow, StepTextField } from "../../../components/step-flow";

const activityTypes: HostedActivityType[] = [
  "mentoring",
  "learning",
  "plogging",
  "general",
];
function documentNames(type: HostedActivityType) {
  const { activity, expenses } = hostedActivities[type].requirements;
  return [activity && "활동 보고서", expenses && "활동비 사용 내역서"]
    .filter(Boolean)
    .join(", ");
}

export function NewProjectForm() {
  const [type, setType] = useState<HostedActivityType>("mentoring"),
    [title, setTitle] = useState(""),
    [dirty, setDirty] = useState(false);
  return (
    <StepFlow
      label="프로젝트 만들기"
      back={{
        href: "/institutions/meetings",
        label: "프로젝트 관리로 돌아가기",
      }}
      submitLabel="프로젝트 만들기"
      successMessage="프로젝트를 만들었어요."
      dirty={dirty}
      onDirtyChange={setDirty}
      submit={async () => {
        const project = await rpc.projects.create({
          activityType: type,
          title,
        });
        return projectPath(project.id);
      }}
      confirm={{
        title: "이대로 프로젝트를 만들까요?",
        help: "만든 뒤 바로 모임을 등록할 수 있어요.",
        summary: [
          { term: "활동", value: hostedActivities[type].label },
          { term: "이름", value: title },
          { term: "받는 서류", value: documentNames(type) || "아직 없음" },
        ],
      }}
      steps={[
        {
          title: "어떤 활동을 시작할까요?",
          content: (
            <fieldset className="choices">
              <legend className="sr-only">활동</legend>
              {activityTypes.map((value) => (
                <Choice
                  key={value}
                  name="activityType"
                  value={value}
                  checked={type === value}
                  lead={<ActivityThumbnail type={value} />}
                  title={hostedActivities[value].label}
                  help={
                    documentNames(value)
                      ? `받는 서류: ${documentNames(value)}`
                      : hostedActivities[value].description
                  }
                  onSelect={() => {
                    setType(value);
                    setDirty(true);
                  }}
                />
              ))}
            </fieldset>
          ),
        },
        {
          title: "프로젝트 이름을 지어 주세요",
          help: "학생에게도 이 이름으로 보여요.",
          content: (
            <StepTextField
              id="project-title"
              name="title"
              label="프로젝트 이름"
              value={title}
              placeholder="예: 2학기 멘토링"
              onChange={(value) => {
                setTitle(value);
                setDirty(true);
              }}
            />
          ),
        },
      ]}
    />
  );
}

export default function NewProject() {
  const config = useConfiguration();
  const ready = Boolean(config.data?.term);
  return (
    <div className="create-page">
      {!ready && <h1 className="sr-only">프로젝트 만들기</h1>}
      <LoadFeedback state={config} />
      {config.data &&
        (ready ? (
          <NewProjectForm />
        ) : (
          <div className="empty-state">
            <h2>프로젝트 생성 준비 중입니다</h2>
            <p>학교 학기가 설정된 뒤 프로젝트를 만들 수 있습니다.</p>
            <AppLink className="button primary" href="/institutions/meetings">
              프로젝트 관리로 돌아가기
            </AppLink>
          </div>
        ))}
    </div>
  );
}

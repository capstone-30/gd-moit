// 담당자 화면에서 주관 모임을 나누는 진행 단계. 판정 기준은 docs/features/institution.md의 진행 단계를 따른다.
export const hostedStages = {
  waiting: "서류 대기",
  unscheduled: "일정 미정",
  upcoming: "활동 예정",
  done: "완료",
} as const;
export type HostedStage = keyof typeof hostedStages;
export const hostedStageKeys = Object.keys(hostedStages) as HostedStage[];

// 한 번에 같은 공지를 보낼 수 있는 모임 수
export const noticeMeetingLimit = 100;

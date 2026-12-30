import type { Me } from "../../../shared/contracts";

// 저장된 선택 정보가 있는데 동의를 철회해 저장할 때만 삭제 범위를 확인한다.
export function withdrawalConfirmation(me: Me, consent: boolean) {
  const saved =
    me.displayName || me.department || me.entryYear || me.interests.length;
  if (consent || !saved) return null;
  return {
    title: "선택 프로필을 삭제할까요?",
    message:
      "표시 이름·학과·입학 연도·관심 주제를 모두 삭제합니다. 삭제 후 되돌릴 수 없습니다.",
    confirmLabel: "선택 정보 삭제·저장",
  };
}

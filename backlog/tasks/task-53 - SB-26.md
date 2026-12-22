---
id: TASK-53
title: '[SB-26] 신고·차단·내보내기 연동'
status: Done
assignee: []
created_date: '2026-09-29T10:15:12Z'
updated_date: '2026-12-27T05:37:12Z'
field_updated_at:
  content: '2026-12-27T05:37:12.535Z'
labels:
  - SB
dependencies: []
priority: high
ordinal: 53000
workflow_history:
  - at: '2026-12-27T05:37:12Z'
    checked: {ac: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 제품 PB: 07, 10, 12
- 선행: SB-14, SB-22의 서버 구현
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 [요구사항](../../docs/features/student.md#기능) S-FR-07과 [요구사항](../../docs/features/common.md#개인정보-정책)의 신고 3명 제한·기각/만료 해제·차단·내보내기를 자동 검증한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

main 안전 기능·운영자 감사 검토·원자 이탈 CI 검증 완료. 운영자 실제 절차 확인은 SB-31에서 진행.

근거: [안전 모델](https://github.com/capstone-30/gd-moit/blob/3779a73/backend/lib/models/safety.ts)
<!-- SECTION:NOTES:END -->

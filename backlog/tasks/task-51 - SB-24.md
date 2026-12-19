---
id: TASK-51
title: '[SB-24] 상태 재검증·동시성 처리'
status: Done
assignee: []
created_date: '2026-09-29T10:15:06Z'
updated_date: '2026-12-19T14:25:12Z'
field_updated_at:
  content: '2026-12-19T14:25:12.756Z'
labels:
  - SB
dependencies: []
priority: high
ordinal: 51000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 제품 PB: 05, 07, 09~10
- 선행: SB-21~23, SB-26의 서버 구현
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 [요구사항](../../docs/features/02-student.md#조율-규칙)의 확정 방식별 재검증, 마지막 자리 경합·중복 수락·ETag 충돌·차단/탈퇴 경합을 자동 검증한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

main 트랜잭션·잠금·버전 검사와 상태 전이 CI 검증 완료.

근거: [통합 테스트](../../backend/tests/api.test.ts)
<!-- SECTION:NOTES:END -->

---
id: TASK-50
title: '[SB-23] 교집합·시간 확정 연동'
status: Done
assignee: []
created_date: '2026-09-29T10:15:03Z'
updated_date: '2026-12-19T14:25:12Z'
field_updated_at:
  content: '2026-12-19T14:25:12.705Z'
labels:
  - SB
dependencies: []
priority: high
ordinal: 50000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 제품 PB: 08~09
- 선행: SB-21~22의 서버 구현
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 [요구사항](../../docs/features/02-student.md#조율-규칙)의 교집합 조회·확정·대안·전원 수락·날짜 경계·권한을 자동 검증한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

main 구현·PostgreSQL 자동 검증 완료. 실제 배포 확인은 SB-31에서 진행.

근거: [모임 모델](https://github.com/capstone-30/gd-moit/blob/3779a73/backend/lib/models/meetings.ts)
<!-- SECTION:NOTES:END -->

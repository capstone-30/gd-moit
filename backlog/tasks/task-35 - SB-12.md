---
id: TASK-35
title: '[SB-12] DB 스키마·마이그레이션'
status: Backlog
assignee: []
created_date: '2026-09-29T10:14:42Z'
updated_date: '2026-12-29T03:54:19Z'
field_updated_at:
  status: '2026-12-27T05:38:01.797Z'
  content: '2026-12-29T03:54:19.592Z'
labels:
  - SB
dependencies:
  - TASK-31
  - TASK-32
priority: high
ordinal: 43000
workflow_history:
  - at: '2026-12-27T05:38:01Z'
    from: In progress
    status: Backlog
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 제품 PB: 03, 21~22
- 외부 조건: AWS DB 확보
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 스키마를 새 운영 환경에 재현하고 [운영 안내](../../docs/operations/README.md)에 따라 호환 배포·롤백·복구를 검증한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

마이그레이션 001~007과 CI 새 PostgreSQL 적용 완료. AWS DB·운영 롤백 검증 대기.

근거: [마이그레이션](../../backend/db/migrations)

**2026-12-29 점검**

[main CI](https://github.com/capstone-30/gd-moit/actions/runs/52442768351)에서 PostgreSQL 18.7 마이그레이션 001~015와 백엔드 테스트가 통과했다. 운영 DB의 호환 배포·롤백·복구는 대상 환경에서 검증한다.
<!-- SECTION:NOTES:END -->

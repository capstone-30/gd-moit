---
id: TASK-43
title: '[SB-12] DB 스키마·마이그레이션'
status: In progress
assignee: []
created_date: '2026-09-29T10:14:42Z'
updated_date: '2026-12-19T14:25:12Z'
field_updated_at:
  content: '2026-12-19T14:25:12.348Z'
labels:
  - SB
dependencies: []
priority: high
ordinal: 43000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 제품 PB: 03, 21~22
- 선행: SB-03~04, AWS DB 확보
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
<!-- SECTION:NOTES:END -->

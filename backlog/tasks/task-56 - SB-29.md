---
id: TASK-56
title: '[SB-29] 시연 데이터·통합 회귀 검증'
status: In review
assignee: []
created_date: '2026-09-29T10:15:20Z'
updated_date: '2026-12-19T14:25:13Z'
field_updated_at:
  content: '2026-12-19T14:25:13.016Z'
labels:
  - SB
dependencies: []
priority: medium
ordinal: 56000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 제품 PB: 15, 20~23
- 선행: SB-21~28, SB-36~41
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 운영과 분리된 합성 데이터로 로컬 핵심 흐름을 확인하고 [CI 검사](../../README.md#테스트)를 통과한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

main의 마이그레이션·타입·통합 테스트·빌드 통과. 미커밋 UI/API 변경은 이 CI에 포함되지 않아 최신 회귀 확인 대기.

근거: [CI](https://github.com/capstone-30/gd-moit/actions/runs/38555825618): main `3779a73`, 마이그레이션·타입 검사·PostgreSQL 통합 테스트·빌드 통과(2026-10-14).
<!-- SECTION:NOTES:END -->

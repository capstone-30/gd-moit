---
id: TASK-42
title: '[SB-11] 환경·운영 설정 구현'
status: In progress
assignee: []
created_date: '2026-09-29T10:14:39Z'
updated_date: '2026-12-19T14:25:12Z'
field_updated_at:
  content: '2026-12-19T14:25:12.298Z'
labels:
  - SB
dependencies: []
priority: high
ordinal: 42000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 제품 PB: 02
- 선행: SB-02~04
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 [요구사항](../../docs/features/01-common.md#출시-조건)에 따른 설정 누락 시 가입 차단과 실제 환경별 운영 설정을 검증한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

설정 검증·가입 차단 구현 및 CI 검증. 실제 운영값·AWS 환경 주입 대기.

근거: [설정 모델](https://github.com/capstone-30/gd-moit/blob/3779a73/backend/lib/models/configuration.ts)
<!-- SECTION:NOTES:END -->

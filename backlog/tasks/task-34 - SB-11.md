---
id: TASK-34
title: '[SB-11] 환경·운영 설정 구현'
status: Backlog
assignee: []
created_date: '2026-09-29T10:14:39Z'
updated_date: '2026-12-29T03:54:19Z'
field_updated_at:
  status: '2026-12-27T05:38:01.611Z'
  content: '2026-12-29T03:54:19.427Z'
labels:
  - SB
dependencies:
  - TASK-30
  - TASK-31
  - TASK-32
priority: high
ordinal: 42000
workflow_history:
  - at: '2026-12-27T05:38:01Z'
    from: In progress
    status: Backlog
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 제품 PB: 02
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 [요구사항](../../docs/features/common.md#출시-조건)에 따른 설정 누락 시 가입 차단과 실제 환경별 운영 설정을 검증한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

설정 검증·가입 차단 구현 및 CI 검증. 실제 운영값·AWS 환경 주입 대기.

근거: [설정 모델](https://github.com/capstone-30/gd-moit/blob/3779a73/backend/lib/models/configuration.ts)

**2026-12-27 점검**

첫 테스트 설정은 확정됐다. 운영 환경에 적용한 뒤 설정 누락 시 가입 차단을 확인한다.

**2026-12-29 점검**

[검증 기록](../../docs/development/verification.md#최신-판정)에서 staging 가입 화면이 열려 있음을 확인했다. 운영 환경에서 설정 누락 시 차단 동작과 실제 설정값을 대조한다.
<!-- SECTION:NOTES:END -->

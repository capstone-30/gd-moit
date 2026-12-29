---
id: TASK-41
title: '[SB-22] 모임 개설·탐색·참여 연동'
status: Backlog
assignee: []
created_date: '2026-09-29T10:15:00Z'
updated_date: '2026-12-29T03:54:20Z'
field_updated_at:
  status: '2026-12-27T05:38:02.480Z'
  content: '2026-12-29T03:54:20.256Z'
labels:
  - SB
dependencies:
  - TASK-36
  - TASK-37
priority: high
ordinal: 49000
workflow_history:
  - at: '2026-12-27T05:38:02Z'
    from: In progress
    status: Backlog
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 제품 PB: 06~07
- 검증 범위: TASK-62와 관리 화면 이동을 함께 검증한다. 기존 개설·참여 API는 구현돼 있다.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 [요구사항](../../docs/features/student.md#기능) S-FR-02~03의 탐색·시간 겹침·정원·중복·차단과 개설/참여 후 관리 이동을 검증한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

main 개설·탐색·참여 CI 검증. 탐색/관리 분리·목록 API 범위는 미커밋 변경 중이며 배포 검증 대기.

근거: [모임 모델](https://github.com/capstone-30/gd-moit/blob/3779a73/backend/lib/models/meetings.ts)

**2026-12-27 점검**

관리 화면은 커밋 27ce777에 포함돼 있다. 배포 환경의 개설·참여 후 이동은 미확인이다.

**2026-12-29 점검**

[검증 기록](../../docs/development/verification.md#최신-판정)의 배포 합성 데모에서 개설·탐색·참여를 확인했고 [main CI](https://github.com/capstone-30/gd-moit/actions/runs/52442768351)에서 목록 정렬·정원·중복·차단 검증이 통과했다. 개설·참여 직후 관리 화면 이동을 TASK-62와 함께 확인한다.
<!-- SECTION:NOTES:END -->

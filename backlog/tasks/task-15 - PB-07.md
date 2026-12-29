---
id: TASK-15
title: '[PB-07] 학생으로서 관심사와 내 시간에 맞는 모임을 찾아 바로 참여하고 싶다'
status: Done
assignee: []
created_date: '2026-09-29T10:13:45Z'
updated_date: '2026-12-29T03:54:17Z'
field_updated_at:
  content: '2026-12-29T03:54:17.612Z'
  status: '2026-12-29T03:54:17.612Z'
labels:
  - PB
dependencies: []
priority: medium
ordinal: 23000
workflow_history:
  - at: '2026-12-29T03:54:17Z'
    from: In progress
    status: Done
    checked: {ac: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 연결 작업: SB-22, SB-24, SB-26, SB-41
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 [요구사항](../../docs/features/student.md#기능) S-FR-03에 따라 미참여 모임 중 시간이 겹치는 그룹이 먼저 나오고 중복 참여와 정원 초과는 거부된다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

탐색·즉시 참여·정원/중복/차단 검사 구현. 탐색과 참여 모임 관리 분리는 미커밋 로컬 변경 중.

**2026-12-29 점검**

[검증 기록](../../docs/development/verification.md#최신-판정)의 배포 합성 데모에서 탐색·참여를 확인했다. [main CI](https://github.com/capstone-30/gd-moit/actions/runs/52442768351)에서 겹침 우선 목록 정렬·마지막 자리 경합·중복 참여 거부를 검증했다.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
겹치는 모임 우선 정렬과 정원·중복 참여 제한을 PostgreSQL에서 검증했고 배포 합성 데모에서 탐색과 참여를 확인했다.
<!-- SECTION:FINAL_SUMMARY:END -->

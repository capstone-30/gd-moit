---
id: TASK-17
title: '[PB-09] 개설자와 참여자로서 합의된 날짜·교시를 확정하고 싶다'
status: Done
assignee: []
created_date: '2026-09-29T10:13:50Z'
updated_date: '2026-12-29T03:54:17Z'
field_updated_at:
  content: '2026-12-29T03:54:17.939Z'
  status: '2026-12-29T03:54:17.939Z'
labels:
  - PB
dependencies: []
priority: medium
ordinal: 25000
workflow_history:
  - at: '2026-12-29T03:54:17Z'
    from: In review
    status: Done
    checked: {ac: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 연결 작업: SB-23~24
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 [요구사항](../../docs/features/student.md#조율-규칙) 교집합은 개설자가 확정하고 대안은 전원 수락 시에만 확정된다. 거절하면 미정으로 돌아간다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

교집합 확정·대안 제안·전원 수락과 날짜/권한 검사 구현 및 CI 검증. 배포 확인 대기.

**2026-12-29 점검**

[검증 기록](../../docs/development/verification.md#최신-판정)에서 교집합 일정 확정과 커피챗 대안 수락·확정을 확인했다. [main CI](https://github.com/capstone-30/gd-moit/actions/runs/52442768351)에서 교집합이 없는 경우 전원 수락과 거절 후 재조율 검증이 통과했다.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
교집합 확정, 대안 전원 수락, 거절 후 미정 복귀를 검증했다.
<!-- SECTION:FINAL_SUMMARY:END -->

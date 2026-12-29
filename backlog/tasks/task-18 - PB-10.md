---
id: TASK-18
title: '[PB-10] 참여자로서 인원·시간이 바뀌었을 때 유효한 약속 상태를 확인하고 싶다'
status: Done
assignee: []
created_date: '2026-09-29T10:13:53Z'
updated_date: '2026-12-29T03:54:18Z'
field_updated_at:
  content: '2026-12-29T03:54:18.104Z'
  status: '2026-12-29T03:54:18.104Z'
labels:
  - PB
dependencies: []
priority: medium
ordinal: 26000
workflow_history:
  - at: '2026-12-29T03:54:18Z'
    from: In review
    status: Done
    checked: {ac: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 연결 작업: SB-24, SB-26~27
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 [요구사항](../../docs/features/student.md#조율-규칙) 가능 시간 변경으로 교집합이 깨지면 미정으로 돌아가고 전원 수락으로 확정된 대안은 유지된다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

확정 방식별 시간 변경·인원 감소·제안 취소·탈퇴 상태 전이 CI 검증. 배포 확인 대기.

**2026-12-29 점검**

[main CI](https://github.com/capstone-30/gd-moit/actions/runs/52442768351)에서 가능 시간 변경·교집합 재검증과 전원 수락으로 확정한 대안의 유지·인원 감소 후 재검증을 통과했다.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
가능 시간이나 인원이 바뀔 때 확정 방식에 따라 상태가 갱신되는 것을 PostgreSQL 테스트로 확인했다.
<!-- SECTION:FINAL_SUMMARY:END -->

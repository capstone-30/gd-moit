---
id: TASK-21
title: '[PB-13] 학생으로서 공개할 정보와 수집·보관·삭제 방식을 알고 탈퇴할 수 있기를 원한다'
status: Backlog
assignee: []
created_date: '2026-09-29T10:14:02Z'
updated_date: '2026-12-29T03:54:18Z'
field_updated_at:
  content: '2026-12-29T03:54:18.597Z'
  status: '2026-12-29T03:54:18.596Z'
labels:
  - PB
dependencies: []
priority: medium
ordinal: 29000
workflow_history:
  - at: '2026-12-29T03:54:18Z'
    from: In progress
    status: Backlog
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 연결 작업: SB-14, SB-16, SB-27, SB-36, SB-38~39
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 [요구사항](../../docs/features/common.md#개인정보-정책) 선택 정보만 동의 범위에서 공개되고 탈퇴 후 세션과 개인정보가 삭제되며 백업 복원 시 삭제가 재적용된다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

선택 프로필·탈퇴·만료 삭제·복구용 삭제 목록 구현. 고지 확정·분리 저장소·실제 복구/경보 검증 대기.

**2026-12-29 점검**

[검증 기록](../../docs/development/verification.md#최신-판정)에서 격리 DB 계정 탈퇴와 삭제 목록 복원 재적용을 확인했다. 운영 고지·분리 저장소·경보·백업 복원 검증은 TASK-39·46에서 추적한다.
<!-- SECTION:NOTES:END -->

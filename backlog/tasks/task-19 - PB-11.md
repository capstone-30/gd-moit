---
id: TASK-19
title: '[PB-11] 참여자로서 모임 안에서 자기소개와 장소 변경·지각·취소 연락을 남기고 싶다'
status: Done
assignee: []
created_date: '2026-09-29T10:13:57Z'
updated_date: '2026-12-29T03:54:18Z'
field_updated_at:
  content: '2026-12-29T03:54:18.272Z'
  status: '2026-12-29T03:54:18.272Z'
labels:
  - PB
dependencies: []
priority: medium
ordinal: 27000
workflow_history:
  - at: '2026-12-29T03:54:18Z'
    from: In review
    status: Done
    checked: {ac: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 연결 작업: SB-25, SB-28
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 [요구사항](../../docs/features/student.md#기능) S-FR-06에 따라 참여자는 새로고침으로 새 코멘트를 확인하고 비참여자는 조회와 작성을 모두 거부당한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

참여자 전용 새로고침 코멘트와 비참여자 거부 CI 검증. 배포 환경 확인 대기.

**2026-12-29 점검**

[검증 기록](../../docs/development/verification.md#최신-판정)의 배포 합성 데모에서 코멘트 재조회를 확인했고 [main CI](https://github.com/capstone-30/gd-moit/actions/runs/52442768351)의 PostgreSQL 테스트에서 참여자 권한과 이탈 후 접근 거부를 검증했다.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
배포 합성 데모에서 코멘트 재조회를 확인하고 PostgreSQL 테스트에서 비참여자 접근 제한을 검증했다.
<!-- SECTION:FINAL_SUMMARY:END -->

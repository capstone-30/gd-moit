---
id: TASK-44
title: '[SB-25] 참여자 코멘트 연동'
status: Backlog
assignee: []
created_date: '2026-09-29T10:15:09Z'
updated_date: '2026-12-29T03:54:20Z'
field_updated_at:
  status: '2026-12-27T05:38:02.641Z'
  content: '2026-12-29T03:54:20.415Z'
labels:
  - SB
dependencies:
  - TASK-41
priority: high
ordinal: 52000
workflow_history:
  - at: '2026-12-27T05:38:02Z'
    from: In progress
    status: Backlog
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 제품 PB: 11
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 배포 환경에서 [요구사항](../../docs/features/student.md#기능) S-FR-06 참여자 코멘트·새로고침·비참여자/담당자 거부를 검증한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

코멘트·권한·페이지 조회 CI 검증. 실제 배포 확인 대기.

근거: [CI](https://github.com/capstone-30/gd-moit/actions/runs/38555825618): main `3779a73`, 마이그레이션·타입 검사·PostgreSQL 통합 테스트·빌드 통과(2026-10-14).

**2026-12-29 점검**

[검증 기록](../../docs/development/verification.md#최신-판정)의 배포 합성 데모에서 코멘트 재조회를 확인했다. 비참여자·담당자 거부는 PostgreSQL 테스트를 통과했으며 배포 환경에서 재현을 확인한다.
<!-- SECTION:NOTES:END -->

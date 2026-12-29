---
id: TASK-11
title: '[PB-03] 사용자가 배포된 서비스에 안정적으로 접속하고 데이터를 다시 사용할 수 있다'
status: Backlog
assignee: []
created_date: '2026-09-29T10:13:34Z'
updated_date: '2026-12-29T03:54:16Z'
field_updated_at:
  content: '2026-12-29T03:54:16.968Z'
  status: '2026-12-29T03:54:16.968Z'
labels:
  - PB
dependencies: []
priority: high
ordinal: 19000
workflow_history:
  - at: '2026-12-29T03:54:16Z'
    from: In progress
    status: Backlog
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 연결 작업: SB-04, SB-12, SB-15, SB-27, SB-31
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 [요구사항](../../docs/features/common.md#완료-기준) 배포 URL에서 재배포 후 저장한 데이터를 다시 조회하고 복구 후 삭제된 정보가 남지 않는지 확인한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

단일 Next.js·PostgreSQL 구조와 배포 템플릿, CI 확보. AWS 연결·재배포·복구 검증 대기.

**2026-12-29 점검**

[검증 기록](../../docs/development/verification.md#최신-판정)에서 staging 접속과 임시 DB 삭제·복원 리허설을 확인했다. 실제 대상 환경에서 재배포 후 데이터 조회, 복구와 삭제 재적용을 검증한다(TASK-35·38·46).
<!-- SECTION:NOTES:END -->

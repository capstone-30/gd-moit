---
id: TASK-54
title: '[PB-21] 대학 담당자로서 프로젝트별 주관 모임을 배정하고 공지·삭제할 수 있다'
status: Done
assignee: []
created_date: '2026-10-15T02:50:52Z'
updated_date: '2026-12-29T03:54:21Z'
field_updated_at:
  content: '2026-12-29T03:54:21.063Z'
  status: '2026-12-29T03:54:21.063Z'
labels:
  - PB
dependencies: []
priority: medium
ordinal: 62000
workflow_history:
  - at: '2026-12-29T03:54:21Z'
    from: In review
    status: Done
    checked: {ac: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 연결 작업: SB-36, SB-38
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 [요구사항](../../docs/features/institution.md#대학-주관-모임제출-서류) 담당자는 본인 프로젝트에 학생을 배정하고 공지·삭제할 수 있으며 다른 담당자의 프로젝트 변경은 거부된다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

프로젝트·1~20개 모임 일괄 생성·학생 배정·여러 모임 공지·삭제·권한/보관 처리 CI 검증. 배포 시연 확인 대기.

**2026-12-29 점검**

[검증 기록](../../docs/development/verification.md#최신-판정)의 배포 합성 데모에서 프로젝트 생성·학생 2명 배정·공지·삭제를 확인했다. [main CI](https://github.com/capstone-30/gd-moit/actions/runs/52442768351)의 PostgreSQL 통합 테스트에서 담당자 간 프로젝트 격리를 검증했다.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
배포 합성 데모에서 프로젝트 배정·공지·삭제를 확인했고 자동 테스트에서 다른 담당자의 프로젝트 변경 거부를 검증했다.
<!-- SECTION:FINAL_SUMMARY:END -->

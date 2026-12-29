---
id: TASK-55
title: '[PB-22] 배정된 학생은 활동 일정·서류를 제출하고 담당자는 제출 현황과 자료를 받을 수 있다'
status: Done
assignee: []
created_date: '2026-10-15T02:50:53Z'
updated_date: '2026-12-29T03:54:21Z'
field_updated_at:
  content: '2026-12-29T03:54:21.225Z'
  status: '2026-12-29T03:54:21.225Z'
labels:
  - PB
dependencies: []
priority: medium
ordinal: 63000
workflow_history:
  - at: '2026-12-29T03:54:21Z'
    from: In review
    status: Done
    checked: {ac: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 연결 작업: SB-36, SB-38~39
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 [요구사항](../../docs/features/institution.md#대학-주관-모임제출-서류) 배정된 학생은 일정과 서류를 제출하고 해당 담당자는 제출 현황과 자료를 확인한다. 다른 학생의 서류는 학생 간에 공개되지 않는다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

학생 일정·장소 설정, 활동 보고서/활동비 내역 제출·재제출·CSV·담당자 수신 CI 검증. 배포 시연 확인 대기.

**2026-12-29 점검**

[검증 기록](../../docs/development/verification.md#최신-판정)에서 배포 합성 계정의 일정 저장과 기존 합성 서류 CSV 권한을 확인했다. 새 제출·담당자 조회·다른 학생의 접근 거부는 격리 PostgreSQL 통합 테스트로 검증했다.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
격리 DB에서 서류 제출과 권한을 검증했고 배포 합성 데모에서 일정 저장과 기존 서류 조회를 확인했다. 실제 학교 계정으로 새 서류를 제출하는 흐름은 TASK-49에서 추적한다.
<!-- SECTION:FINAL_SUMMARY:END -->

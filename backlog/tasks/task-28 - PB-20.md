---
id: TASK-28
title: '[PB-20] 집계형 시연 기관 대시보드로 서비스 활용 현황 제시'
status: Done
assignee: []
created_date: '2026-09-29T10:14:23Z'
updated_date: '2026-12-29T03:54:19Z'
field_updated_at:
  content: '2026-12-29T03:54:19.104Z'
  status: '2026-12-29T03:54:19.104Z'
labels:
  - PB
dependencies: []
priority: medium
ordinal: 36000
workflow_history:
  - at: '2026-12-29T03:54:19Z'
    from: In review
    status: Done
    checked: {ac: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 연결 작업: SB-36~37
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 [요구사항](../../docs/features/institution.md#기관-시연) ESG 화면에서 합성 데이터 고지를 유지하고 월별·유형별 집계와 빈 결과를 실제 학생 데이터 없이 확인한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

추가 범위로 구현됨. 월·유형 필터, 모임/확정/참여 건수·충원율·주제별 합계와 합성 고지 CI 검증. 담당자 배포 시연 확인 대기.

**2026-12-29 점검**

[main CI](https://github.com/capstone-30/gd-moit/actions/runs/52442768351)에서 합성 ESG 월·유형 필터, 집계와 빈 결과, 합성 데이터 고지 검증이 통과했다. 검증 범위는 TASK-58과 같다.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
합성 데이터의 월별·유형별 ESG 집계, 빈 결과, 합성 데이터 고지를 자동 검증했다.
<!-- SECTION:FINAL_SUMMARY:END -->

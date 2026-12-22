---
id: TASK-38
title: '[SB-02] 캠퍼스 운영값 확정'
status: Backlog
assignee: []
created_date: '2026-09-29T10:14:28Z'
updated_date: '2026-12-27T05:37:10Z'
field_updated_at:
  content: '2026-12-27T05:37:10.816Z'
labels:
  - SB
dependencies: []
priority: high
ordinal: 38000
workflow_history:
  - at: '2026-12-27T05:37:10Z'
    checked: {ac: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 제품 PB: 02
- 선행: 없음
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 [첫 테스트 운영값](../../docs/operations/operations.md#첫-테스트-운영값)과 [초기 설정 SQL](../../deploy/sql/tukorea-pilot.sql)의 학교·도메인·학기·교시·장소가 일치한다.
- [ ] #2 [요구사항](../../docs/features/common.md#출시-조건)의 실제 학교·도메인·학기·교시·공개 장소를 승인한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

차단: 실제 운영값 미확정. 학교 승인값을 확보하면 재개. 합성 데모 설정은 운영값 확정 근거가 아님.

근거: [기술 구조](../../docs/architecture/overview.md)

**2026-12-27 점검**

[검증 기록](../../docs/development/verification.md#최신-판정)의 12월 6일 초기 설정 결과와 SQL을 대조했다. 평일 70교시와 장소 3곳을 확인했다. 학교 승인 근거를 확보하면 두 번째 기준을 판정한다. 기존 학기는 12월 22일 종료됐으므로 실제 검증 전 대상 학기와 서비스 종료일을 재확인한다.
<!-- SECTION:NOTES:END -->

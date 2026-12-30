---
id: TASK-69
title: 목록 조회와 주관 모임 서류 검증 중복 제거
status: Done
assignee: []
created_date: '2026-12-30T12:26:05Z'
updated_date: '2026-12-30T12:27:49Z'
field_updated_at:
  status: '2026-12-30T12:27:49.226Z'
  content: '2026-12-30T12:27:49.226Z'
labels:
  - SB
dependencies: []
ordinal: 81000
workflow_history:
  - at: '2026-12-30T12:26:05Z'
    status: Backlog
  - at: '2026-12-30T12:26:12Z'
    from: Backlog
    status: In progress
  - at: '2026-12-30T12:27:49Z'
    from: In progress
    status: Done
    checked: {ac: [1, 2]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
docs/api/README.md 및 docs/features/institution.md 기준으로 호출 계약 유지
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 목록 조회 훅의 페이지 처리를 공유하고 서류 입력 검증 중복을 제거한다
- [x] #2 격리 DB 테스트와 정적 검사를 통과한다
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
페이지 조회 훅 통합, Zod 서류 스키마 재사용 후 격리 DB에서 검증
<!-- SECTION:PLAN:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
목록 7곳의 커서 처리와 서류 검증을 통합하고 불완전한 보고서의 400 INVALID_INPUT 응답을 검증했다. 격리 PostgreSQL 18.7에서 마이그레이션과 테스트 152개 통과. mise run check, 포맷 검사, 빌드 통과. 린트 경고 149건 남음. 브라우저 수동 검증은 생략했다.
<!-- SECTION:FINAL_SUMMARY:END -->

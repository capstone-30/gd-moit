---
id: TASK-73
title: 모잇 백엔드 모듈러 모놀리스 전환
status: Done
assignee:
  - '@codex'
created_date: '2026-12-22T02:40:13Z'
updated_date: '2026-12-22T02:51:13Z'
field_updated_at:
  status: '2026-12-22T02:51:13.624Z'
  assignee: '2026-12-22T02:40:23.335Z'
  content: '2026-12-22T02:51:13.624Z'
labels:
  - SB
dependencies: []
ordinal: 73000
workflow_history:
  - at: '2026-12-22T02:40:13Z'
    status: Backlog
  - at: '2026-12-22T02:40:23Z'
    from: Backlog
    status: In progress
  - at: '2026-12-22T02:51:13Z'
    from: In progress
    status: Done
    checked: {ac: [1, 2]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
docs/architecture/overview.md와 docs/development/verification.md 기준으로 기능별 책임을 분리하고 단일 배포와 기존 tRPC 동작을 유지한다.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 모듈 공개 API와 의존 방향을 테스트로 검사한다
- [x] #2 기존 기능 검사와 빌드 결과를 기록하고 구조 문서를 갱신한다
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
기능별 포트와 SQL 어댑터를 분리하고 조립 지점에서 연결한다. 의존성 테스트와 문서를 수정하고 전용 DB 검사와 빌드로 확인한다.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
docs/architecture/overview.md와 docs/development/verification.md 갱신. PostgreSQL 18.7 전용 DB 마이그레이션, mise run check, pnpm run format:check, mise run build 통과. 백엔드 75건, 프런트엔드 54건 통과. Biome 경고 158건, 전환 전 162건.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
7개 기능 모듈의 포트와 SQL을 분리했다. 공개 API와 저장소 접근을 자동 검사하고 단일 배포와 트랜잭션 경계를 유지했다. 실제 가입 개방, 외부 연동 실서비스와 원격 배포는 이번 검증 범위에서 제외했다.
<!-- SECTION:FINAL_SUMMARY:END -->

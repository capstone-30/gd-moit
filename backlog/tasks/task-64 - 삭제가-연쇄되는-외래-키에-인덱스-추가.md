---
id: TASK-64
title: 삭제가 연쇄되는 외래 키에 인덱스 추가
status: Done
assignee:
  - 오현근
created_date: '2026-12-28T13:06:22Z'
updated_date: '2026-12-29T03:54:21Z'
field_updated_at:
  status: '2026-12-29T03:54:21.896Z'
  content: '2026-12-29T03:54:21.896Z'
labels:
  - SB
dependencies: []
references:
  - https://github.com/capstone-30/gd-moit/pull/10
  - https://github.com/capstone-30/gd-moit/actions/runs/52302819603
documentation:
  - docs/architecture/overview.md
  - docs/operations/operations.md
  - docs/development/verification.md
modified_files:
  - backend/db/migrations/015_cascade_foreign_key_indexes.sql
  - backend/tests/api.test.ts
  - docs/development/verification.md
priority: medium
type: enhancement
ordinal: 76000
workflow_history:
  - at: '2026-12-28T13:06:22Z'
    status: In progress
  - at: '2026-12-28T13:06:23Z'
    from: In progress
    status: In review
    checked: {ac: [1, 2, 3]}
  - at: '2026-12-29T03:54:21Z'
    from: In review
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
계정이나 모임을 삭제하면 세션·코멘트·신고 등도 함께 지우는데, 외래 키 8개에 인덱스가 없어 삭제할 때마다 테이블 전체를 탐색한다. 서비스 종료일에는 모든 계정을 한 트랜잭션에서 지우므로 다른 쓰기 작업이 오래 기다릴 수 있다.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 삭제가 연쇄되는 모든 외래 키를 인덱스로 찾는다.
- [x] #2 빈 DB와 재실행에서 마이그레이션이 통과한다.
- [x] #3 새 외래 키의 인덱스 누락을 PostgreSQL 통합 테스트가 찾아낸다.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. 삭제 경로와 조회에 쓰이는 외래 키를 고른다.

2. 새 마이그레이션으로 인덱스를 추가한다.

3. 임시 DB에서 전후 삭제 시간을 비교하고 누락 검사를 추가한다.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-12-28 기준** 로컬 임시 PostgreSQL 16 DB, 합성 계정 5,000개·코멘트 100,000개에서 계정 삭제 SQL의 중앙값 12.47ms → 0.38ms, 계정 1,000개 연속 삭제 9,667ms → 446ms. 계정 50개 규모에서는 0.42ms와 0.67ms로 개선이 없었다. 코멘트 저장 시간은 5,000개 규모에서 131.9ms와 131.8ms로 같았다.

학교·학기·장소를 참조하는 외래 키는 삭제가 연쇄되지 않고 해당 행을 지우는 기능이 없어 제외했다. 주관 모임의 복합 외래 키는 기존 project_id 인덱스로 찾는다. 인덱스 추가만 포함하므로 이전 버전 앱과 호환된다.

백엔드 테스트 70건, 타입 검사, 린트, 마이그레이션 재실행이 통과했다. 프로덕션 빌드와 PostgreSQL 18.7 CI는 실행 전이며 데모 DB에는 적용하지 않았다.

이후 로컬 프로덕션 빌드와 LF 기준 전체 포맷 검사도 통과했다. 측정 결과는 검증 기준 문서의 최신 판정에 반영했다.

**2026-12-29 점검**

[PR #10](https://github.com/capstone-30/gd-moit/pull/10)가 538f0ad에 병합됐다. [PR 검증](https://github.com/capstone-30/gd-moit/actions/runs/52302819603)에서 PostgreSQL 18.7 검사와 빌드가 통과했고 [main CI](https://github.com/capstone-30/gd-moit/actions/runs/52442768351)의 백엔드 70건도 통과했다. 운영 DB 성능은 검증 기록에서 미측정으로 남아 있다.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
삭제가 연쇄되는 외래 키의 인덱스 누락을 보완했다. 격리 DB에서 마이그레이션 재실행을 확인했고 합성 계정 1,000건 연속 삭제 시간이 9.7초에서 0.45초로 줄었다.
<!-- SECTION:FINAL_SUMMARY:END -->

---
id: TASK-63
title: 모임 목록 조회를 쿼리 한 번으로 통합
status: Done
assignee:
  - 오현근
created_date: '2026-12-28T12:46:36Z'
updated_date: '2026-12-29T03:54:21Z'
field_updated_at:
  status: '2026-12-29T03:54:21.727Z'
  assignee: '2026-12-28T12:52:19.953Z'
  content: '2026-12-29T03:54:21.727Z'
labels:
  - SB
dependencies: []
references:
  - https://github.com/capstone-30/gd-moit/pull/10
  - https://github.com/capstone-30/gd-moit/actions/runs/52302819603
documentation:
  - docs/features/student.md
  - docs/api/README.md
modified_files:
  - backend/modules/meetings/adapters/postgres.ts
  - backend/modules/meetings/application/lists.ts
  - backend/modules/meetings/application/meetings.ts
  - backend/modules/meetings/domain/meetings.ts
  - backend/adapters/http/meetings.ts
  - backend/tests/api.test.ts
  - backend/tests/lists.test.ts
priority: medium
type: enhancement
ordinal: 75000
workflow_history:
  - at: '2026-12-28T12:46:36Z'
    status: In progress
  - at: '2026-12-28T12:49:55Z'
    from: In progress
    status: In review
    checked: {ac: [1, 2, 3]}
  - at: '2026-12-29T03:54:21Z'
    from: In review
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
모임 찾기 목록은 후보 모임마다 상세 조회를 반복해 모임 1건당 쿼리 4번을 보낸다. 로컬 임시 DB에서 모임 200개일 때 20건을 보여 주려고 쿼리 804번을 실행했다. 겹침 정렬과 페이지 제한이 애플리케이션에 있어 모임 수에 비례해 느려진다.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 모임 수와 관계없이 목록 한 페이지를 목록 쿼리 한 번으로 조회한다.
- [x] #2 겹침 우선·최신순 정렬, 커서, 필터, 차단 제외와 응답 필드가 변경 전과 같다.
- [x] #3 PostgreSQL 통합 테스트가 목록 요약과 모임 상세의 일치, 페이지 순서를 검증한다.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. 겹침 순위, 커서, 페이지 제한과 요약 필드를 목록 SQL로 옮긴다.

2. 목록과 상세가 같은 요약 변환과 참여 가능 규칙을 쓰도록 정리한다.

3. 정렬 단위 테스트를 PostgreSQL 통합 테스트로 옮기고 상세와의 일치 검사를 추가한다.

4. 임시 테스트 DB에서 변경 전후 결과와 쿼리 수를 비교하고 전체 검사를 실행한다.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-12-28 기준** 로컬 임시 PostgreSQL 16 DB에서 미참여 목록 20건을 7회 조회한 중앙값: 모임 200개 쿼리 804번·338.9ms → 4번·7.1ms, 1,000개 4,004번·1,305.1ms → 4번·46.6ms. 4번 중 3번은 트랜잭션 시작·잠금 제한·커밋이다.

무작위 데이터 10세트에서 변경 전후 목록 1,627쪽(항목 13,076개)의 내용과 순서가 모두 같았다. 백엔드 69건·프런트엔드 54건, 타입 검사, 린트, 변경 파일 포맷 검사가 통과했다. 합성 _demo DB의 모임 찾기 화면에서 목록 3건 표시를 확인했다. 프로덕션 빌드와 PostgreSQL 18.7 CI는 실행 전이다.

모의 SQL 문자열에 의존하던 lists.test.ts의 정렬·커서 검사는 api.test.ts의 PostgreSQL 통합 테스트로 옮겼다.

**2026-12-29 점검**

[PR #10](https://github.com/capstone-30/gd-moit/pull/10)가 538f0ad에 병합됐다. [PR 검증](https://github.com/capstone-30/gd-moit/actions/runs/52302819603)에서 PostgreSQL 18.7 검사와 빌드가 통과했다. [main CI](https://github.com/capstone-30/gd-moit/actions/runs/52442768351)에서 마이그레이션과 백엔드 70건이 통과했다. 프런트엔드는 실행일에 따라 추천 범위가 달라지는 차선 교시 화면 테스트 1건이 실패해 빌드 단계에 도달하지 않았다.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
목록 한 페이지를 SQL 한 번으로 조회하도록 통합했다. 합성 모임 200개에서 트랜잭션 포함 804회가 4회로 줄었고 비교한 1,627쪽의 내용과 순서가 일치했다.
<!-- SECTION:FINAL_SUMMARY:END -->

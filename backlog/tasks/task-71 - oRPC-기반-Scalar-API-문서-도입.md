---
id: TASK-71
title: oRPC 기반 Scalar API 문서 도입
status: Done
assignee: []
created_date: '2026-12-30T14:02:44Z'
updated_date: '2026-12-30T14:08:48Z'
field_updated_at:
  content: '2026-12-30T14:08:48.059Z'
  status: '2026-12-30T14:08:48.059Z'
labels:
  - SB
dependencies: []
documentation:
  - docs/api/README.md
modified_files:
  - backend/adapters/http/orpc.ts
  - backend/adapters/http/procedure.ts
  - backend/tests/openapi.test.ts
  - frontend/app/api/reference/[[...reference]]/route.ts
  - docs/api/README.md
  - package.json
  - pnpm-lock.yaml
ordinal: 83000
workflow_history:
  - at: '2026-12-30T14:02:44Z'
    status: In progress
  - at: '2026-12-30T14:08:48Z'
    from: In progress
    status: Done
    checked: {ac: [1, 2]}
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 로컬 개발 서버에서 oRPC 라우터로 생성한 OpenAPI 명세와 Scalar 문서를 열 수 있다.
- [x] #2 Scalar 요청에 기존 인증, CSRF 및 본문 제한이 적용되고 운영 빌드에서는 개발용 경로가 닫힌다.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. API 계약에 개발 문서 경로와 호출 방법을 기록한다.
2. 기존 라우터에서 OpenAPI 명세와 Scalar UI를 제공하고 공통 요청 처리를 재사용한다.
3. 명세와 HTTP 동작, 운영 경로 차단을 검증한다.
<!-- SECTION:PLAN:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
oRPC 절차 57개에서 OpenAPI 명세를 생성하고 개발 모드에서 Scalar를 제공한다. Chrome의 Scalar에서 설정 조회가 200을 반환했고, 운영 빌드에서 Scalar·명세·호출 경로가 404를 반환했다. 별도 PostgreSQL에 마이그레이션한 뒤 mise run check(154개 테스트)와 프로덕션 빌드 및 포맷 검사를 통과했다.
<!-- SECTION:FINAL_SUMMARY:END -->

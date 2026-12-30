---
id: TASK-72
title: 'CD #49 헬스 체크 호환성 복구와 배포 코드 단순화'
status: Done
assignee: []
created_date: '2026-12-30T14:21:53Z'
updated_date: '2026-12-30T14:23:33Z'
field_updated_at:
  status: '2026-12-30T14:23:33.797Z'
  content: '2026-12-30T14:23:33.797Z'
labels:
  - SB
dependencies: []
ordinal: 84000
workflow_history:
  - at: '2026-12-30T14:21:53Z'
    status: In progress
  - at: '2026-12-30T14:23:33Z'
    from: In progress
    status: Done
    checked: {ac: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
docs/operations/deploy.md, docs/api/README.md 기준으로 이전 서버 설치본과의 호환성을 검증한다.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 기존과 신규 헬스 체크 URL이 동일한 설정 조회를 수행하고 회귀 검사를 통과한다
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
CD #49에서 앱 기동 후 내부 헬스 체크 실패와 롤백 성공을 확인했다. 직전 deploy.sh의 tRPC 설정 경로를 oRPC 조회로 연결하고 양쪽 재시도 루프를 curl로 단순화했다. PostgreSQL 18.7 테스트 DB 마이그레이션, mise run check(154건), docs, format:check, build, actionlint, bash -n 통과. 로컬 프로덕션 빌드에서 두 경로가 동일한 200 응답, DB 중단 시 모두 500을 반환했다. staging 재배포는 미검증.
<!-- SECTION:NOTES:END -->

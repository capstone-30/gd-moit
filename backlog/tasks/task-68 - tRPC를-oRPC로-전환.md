---
id: TASK-68
title: tRPC를 oRPC로 전환
status: Done
assignee: []
created_date: '2026-12-30T12:19:24Z'
updated_date: '2026-12-30T12:24:34Z'
field_updated_at:
  status: '2026-12-30T12:24:34.095Z'
  content: '2026-12-30T12:24:34.095Z'
labels:
  - SB
dependencies: []
ordinal: 80000
workflow_history:
  - at: '2026-12-30T12:19:24Z'
    status: In progress
  - at: '2026-12-30T12:24:34Z'
    from: In progress
    status: Done
    checked: {ac: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
docs/api/README.md 및 docs/architecture/overview.md 기준으로 서버, 클라이언트와 배포 검사를 함께 변경한다.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 oRPC 조회·변경과 인증·오류 처리를 검증하고 기본 검사 및 빌드 통과
<!-- AC:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
서버와 화면을 oRPC로 전환하고 배포 헬스 체크와 문서를 갱신했다. PostgreSQL 17 전용 테스트 DB 마이그레이션 후 mise run check(백엔드 73개, 프런트엔드 79개 통과, 린트 경고 152개), 포맷 검사, 문서 검사, 빌드 통과. 빌드 서버에서 헬스 체크·미인증·CSRF·로그아웃을 확인하고 별도 데모 DB에서 두 역할의 OTP 로그인·목록 조회·로그아웃을 검증했다. 운영 배포와 실제 이메일 가입은 미검증. 배포 전 서버의 deploy.sh와 사용자 지정 헬스 체크 경로를 갱신해야 한다.
<!-- SECTION:FINAL_SUMMARY:END -->

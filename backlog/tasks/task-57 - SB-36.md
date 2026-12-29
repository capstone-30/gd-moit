---
id: TASK-57
title: '[SB-36] 학생·대학 담당자 인증·계정 유형 권한 구현'
status: Done
assignee: []
created_date: '2026-10-15T02:50:56Z'
updated_date: '2026-12-29T03:54:30Z'
field_updated_at:
  content: '2026-12-29T03:54:30.433Z'
labels:
  - SB
dependencies: []
priority: medium
ordinal: 65000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 제품 PB: 04, 13, 20~22
- 선행: SB-03, SB-14의 서버 구현
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 [요구사항](../../docs/features/common.md#로그인계정-유형)에 따라 역할별 화면/API·서버 세션·CLI 감사·역할 변경 시 세션 폐기를 자동 검증한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

main 학생/담당자 분리·프로필 계정 관리·운영자 CLI 및 CI 검증 완료. 실제 운영자 지정은 SB-31에서 확인.

근거: [계정 유형 CLI](../../backend/scripts/account-role.ts)

**2026-12-29 점검** 현재 작업 트리에서 담당자 역할 변경 시 미사용 OTP 폐기까지 검증했고 별도 PostgreSQL 18의 기본 검사가 통과했다. 해당 변경의 원격 CI 및 운영자 지정은 확인 대기 중이다.
<!-- SECTION:NOTES:END -->

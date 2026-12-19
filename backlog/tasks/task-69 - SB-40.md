---
id: TASK-69
title: '[SB-40] 합성 로그인·시간표 이미지 목업 데모 구현'
status: Done
assignee: []
created_date: '2026-10-15T02:51:01Z'
updated_date: '2026-12-19T14:25:13Z'
field_updated_at:
  content: '2026-12-19T14:25:13.693Z'
labels:
  - SB
dependencies: []
priority: medium
ordinal: 69000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 제품 PB: 05, 23
- 선행: SB-13, SB-21, SB-36의 서버 구현
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 [요구사항](../../docs/features/01-common.md#합성-계정-로그인-데모)의 개발/루프백/별도 DB 제한·합성 OTP·교시·브라우저 전용 이미지 목업을 구현하고 검증한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

main 데모 설정·합성 계정·시간표 목업 구현 및 CI 검증 완료. 최신 UI 회귀는 SB-29에서 확인.

근거: [데모 테스트](../../backend/tests/demo.test.ts) · [실행 안내](../../docs/features/01-common.md#합성-계정-로그인-데모)
<!-- SECTION:NOTES:END -->

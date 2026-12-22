---
id: TASK-64
title: '[PB-23] 팀은 실제 메일 없이 합성 학생·담당자 계정으로 핵심 흐름을 시연할 수 있다'
status: In review
assignee: []
created_date: '2026-10-15T02:50:55Z'
updated_date: '2026-12-27T05:36:38Z'
field_updated_at:
  content: '2026-12-27T05:36:38.337Z'
labels:
  - PB
dependencies: []
priority: medium
ordinal: 64000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 연결 작업: SB-40
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 [요구사항](../../docs/features/common.md#합성-계정-로그인-데모) 별도 `_demo` DB에서 실제 메일 없이 학생과 담당자가 각자 홈에 진입하고 운영 환경에서는 합성 로그인이 거부된다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

합성 학생/담당자 OTP·별도 데모 DB·월~금 12교시·이미지 공강 목업 구현. 운영 인증을 대신하지 않으며 최신 로컬 UI 회귀 확인 대기.
<!-- SECTION:NOTES:END -->

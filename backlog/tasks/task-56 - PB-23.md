---
id: TASK-56
title: '[PB-23] 팀은 실제 메일 없이 합성 학생·담당자 계정으로 핵심 흐름을 시연할 수 있다'
status: Done
assignee: []
created_date: '2026-10-15T02:50:55Z'
updated_date: '2026-12-29T03:54:21Z'
field_updated_at:
  content: '2026-12-29T03:54:21.394Z'
  status: '2026-12-29T03:54:21.394Z'
labels:
  - PB
dependencies: []
priority: medium
ordinal: 64000
workflow_history:
  - at: '2026-12-29T03:54:21Z'
    from: In review
    status: Done
    checked: {ac: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 연결 작업: SB-40
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 [요구사항](../../docs/features/common.md#합성-계정-로그인-데모) 별도 `_demo` DB에서 실제 메일 없이 학생과 담당자가 각자 홈에 진입하고 운영 환경에서는 합성 로그인이 거부된다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

합성 학생/담당자 OTP·별도 데모 DB·월~금 12교시·이미지 공강 목업 구현. 운영 인증을 대신하지 않으며 최신 로컬 UI 회귀 확인 대기.

**2026-12-29 점검**

[검증 기록](../../docs/development/verification.md#최신-판정)에서 별도 합성 데모의 학생 3명·담당자 1명 OTP 로그인과 역할별 홈 이동을 확인했다. staging 일반 환경에 합성 계정이 없고 데모 비활성화 후 합성 OTP·세션을 거부하는 것을 확인했다.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
분리된 데모에서 실제 메일 없이 역할별 로그인을 검증했고 일반 환경의 합성 인증 제한을 확인했다.
<!-- SECTION:FINAL_SUMMARY:END -->

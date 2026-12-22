---
id: TASK-44
title: '[SB-13] OTP·세션 연동'
status: Backlog
assignee: []
created_date: '2026-09-29T10:14:45Z'
updated_date: '2026-12-27T05:46:51Z'
field_updated_at:
  status: '2026-12-27T05:38:01.975Z'
  content: '2026-12-27T05:46:51.389Z'
labels:
  - SB
dependencies:
  - TASK-46
  - TASK-47
  - TASK-54
priority: high
ordinal: 44000
workflow_history:
  - at: '2026-12-27T05:38:01Z'
    from: In progress
    status: Backlog
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 제품 PB: 03~04
- 외부 조건: SMTP 또는 SES 연결과 학교 메일 수신 환경 확보
- [출시 조건](../../docs/features/common.md#출시-조건)을 충족한 별도 환경에서만 실제 이메일 인증을 검증한다.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 배포 환경에서 [요구사항](../../docs/features/common.md#c-fr-01-이메일-otp-인증) C-FR-01의 정상·만료·재발송·오입력·세션 폐기와 실제 학교 수신을 검증한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

OTP·세션·제한·학교 검사 구현 및 CI 검증. SMTP/SES 정보와 실제 학교 수신 검증 대기.

근거: [인증 모델](https://github.com/capstone-30/gd-moit/blob/3779a73/backend/lib/models/auth.ts)
<!-- SECTION:NOTES:END -->

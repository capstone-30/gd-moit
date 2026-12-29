---
id: TASK-36
title: '[SB-13] OTP·세션 연동'
status: Backlog
assignee: []
created_date: '2026-09-29T10:14:45Z'
updated_date: '2026-12-29T03:54:30Z'
field_updated_at:
  status: '2026-12-27T05:38:01.975Z'
  content: '2026-12-29T03:54:30.588Z'
labels:
  - SB
dependencies:
  - TASK-38
  - TASK-39
  - TASK-46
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

**2026-12-29 점검**

[검증 기록](../../docs/development/verification.md#최신-판정)에서 배포 합성 OTP 로그인과 역할별 접근을 확인했다. 실제 학교 도메인 메일 수신과 운영 OTP 흐름은 가입 출시 조건 확인 후 검증한다.

현재 작업 트리에서는 OTP 발급 후 허용 도메인 변경과 학교 불일치에 따른 코드 폐기를 별도 PostgreSQL에서 검증했다. 실제 메일 수신 확인은 남아 있다.
<!-- SECTION:NOTES:END -->

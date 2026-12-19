---
id: TASK-44
title: '[SB-13] OTP·세션 연동'
status: In progress
assignee: []
created_date: '2026-09-29T10:14:45Z'
updated_date: '2026-12-19T14:25:12Z'
field_updated_at:
  content: '2026-12-19T14:25:12.399Z'
labels:
  - SB
dependencies: []
priority: high
ordinal: 44000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 제품 PB: 03~04
- 선행: SB-11~12, SB-15
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 배포 환경에서 [요구사항](../../docs/features/02-student.md#기능) FR-01의 정상·만료·재발송·오입력·세션 폐기와 실제 학교 수신을 검증한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

OTP·세션·제한·학교 검사 구현 및 CI 검증. SMTP/SES 정보와 실제 학교 수신 검증 대기.

근거: [인증 모델](https://github.com/capstone-30/gd-moit/blob/3779a73/backend/lib/models/auth.ts)
<!-- SECTION:NOTES:END -->

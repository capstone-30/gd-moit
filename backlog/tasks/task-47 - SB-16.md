---
id: TASK-47
title: '[SB-16] 개인정보 안내 반영'
status: In progress
assignee: []
created_date: '2026-09-29T10:14:54Z'
updated_date: '2026-12-19T14:25:12Z'
field_updated_at:
  content: '2026-12-19T14:25:12.552Z'
labels:
  - SB
dependencies: []
priority: medium
ordinal: 47000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 제품 PB: 02, 13
- 선행: SB-03, 운영 고지 확정
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 [요구사항](../../docs/features/01-common.md#개인정보-정책)에 맞춰 /privacy에 실제 연락처·위탁/이전 고지·동의 근거를 반영한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

개인정보 화면·고지 누락 시 가입 차단 구현. 실제 운영자 연락처·메일 처리 경로·위탁/이전 고지 확정 대기.

근거: [개인정보 화면](../../frontend/app/privacy/page.tsx) · [구현 계획](../../docs/architecture/01-architecture.md)
<!-- SECTION:NOTES:END -->

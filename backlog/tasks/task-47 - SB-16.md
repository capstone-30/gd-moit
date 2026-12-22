---
id: TASK-47
title: '[SB-16] 개인정보 안내 반영'
status: Backlog
assignee: []
created_date: '2026-09-29T10:14:54Z'
updated_date: '2026-12-27T05:38:02Z'
field_updated_at:
  content: '2026-12-27T05:37:11.667Z'
  status: '2026-12-27T05:38:02.141Z'
labels:
  - SB
dependencies:
  - TASK-39
priority: medium
ordinal: 47000
workflow_history:
  - at: '2026-12-27T05:38:02Z'
    from: In progress
    status: Backlog
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 제품 PB: 02, 13
- 외부 조건: 운영 연락처와 위탁·국외 이전 고지 확정
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 [요구사항](../../docs/features/common.md#개인정보-정책)에 맞춰 /privacy에 실제 연락처·위탁/이전 고지·동의 근거를 반영한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

개인정보 화면·고지 누락 시 가입 차단 구현. 실제 운영자 연락처·메일 처리 경로·위탁/이전 고지 확정 대기.

근거: [개인정보 화면](../../frontend/app/privacy/page.tsx) · [기술 구조](../../docs/architecture/overview.md)
<!-- SECTION:NOTES:END -->

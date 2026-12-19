---
id: TASK-68
title: '[SB-39] 활동 보고서·활동비 내역 제출·담당자 수신 구현'
status: Done
assignee: []
created_date: '2026-10-15T02:50:59Z'
updated_date: '2026-12-19T14:25:13Z'
field_updated_at:
  content: '2026-12-19T14:25:13.641Z'
labels:
  - SB
dependencies: []
priority: medium
ordinal: 68000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 제품 PB: 13, 22
- 선행: SB-38의 서버 구현
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 [요구사항](../../docs/features/03-institution.md#대학-주관-모임제출-서류)의 활동일부터 제출·재제출·금액/지출일·ETag 충돌·본인/담당자 조회·CSV 수식 방어·연계 삭제를 자동 검증한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

main 보고서/활동비 내역·제출 현황·CSV·권한/삭제 CI 검증 완료. 배포 통합은 SB-31에서 확인.

근거: [서류 테스트](../../backend/tests/activity-documents.test.ts)
<!-- SECTION:NOTES:END -->

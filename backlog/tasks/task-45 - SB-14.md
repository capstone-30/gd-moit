---
id: TASK-45
title: '[SB-14] 서버 권한·입력 경계 구현'
status: Done
assignee: []
created_date: '2026-09-29T10:14:48Z'
updated_date: '2026-12-19T14:25:12Z'
field_updated_at:
  content: '2026-12-19T14:25:12.450Z'
labels:
  - SB
dependencies: []
priority: high
ordinal: 45000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 제품 PB: 03~04, 08, 12~13, 20~22
- 선행: SB-11~13의 서버 구현
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 [요구사항](../../docs/features/01-common.md#로그인계정-유형)·입력·CSRF·참여/개설자/담당자 권한과 비공개 정보 미노출을 자동 검증한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

main 서버 경계·권한·입력 검증 완료. 배포 통합은 SB-31, 미커밋 목록 변경은 SB-41에서 검증.

근거: [Controller](https://github.com/capstone-30/gd-moit/blob/3779a73/backend/lib/controllers/api.ts)
<!-- SECTION:NOTES:END -->

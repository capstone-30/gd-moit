---
id: TASK-67
title: '[SB-38] 프로젝트·주관 모임·학생 일정·공지 구현'
status: Done
assignee: []
created_date: '2026-10-15T02:50:58Z'
updated_date: '2026-12-19T14:25:13Z'
field_updated_at:
  content: '2026-12-19T14:25:13.587Z'
labels:
  - SB
dependencies: []
priority: medium
ordinal: 67000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 제품 PB: 13, 21~22
- 선행: SB-12, SB-14, SB-36의 서버 구현
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 [요구사항](../../docs/features/03-institution.md#대학-주관-모임제출-서류)의 프로젝트·일괄 생성 전체 롤백·학생 배정·일정/공지·삭제·권한·만료를 자동 검증한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

main 프로젝트·주관 모임·학생 일정·여러 모임 공지·삭제 CI 검증 완료. 배포 통합은 SB-31에서 확인.

근거: [주관 모임 모델](https://github.com/capstone-30/gd-moit/blob/3779a73/backend/lib/models/hosted-meetings.ts)
<!-- SECTION:NOTES:END -->

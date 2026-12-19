---
id: TASK-54
title: '[SB-27] 탈퇴·삭제 구현'
status: In progress
assignee: []
created_date: '2026-09-29T10:15:14Z'
updated_date: '2026-12-19T14:25:12Z'
field_updated_at:
  content: '2026-12-19T14:25:12.912Z'
labels:
  - SB
dependencies: []
priority: high
ordinal: 54000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 제품 PB: 10, 13, 21~22
- 선행: SB-03, SB-21~26, 별도 저장소·경보 수신부 확보
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 [요구사항](../../docs/features/01-common.md#개인정보-정책)에 따른 탈퇴·만료·별도 삭제/감사 저장·백업 복구 후 삭제 재적용·정기 삭제 경보를 검증한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

트랜잭션 삭제·만료 제외·outbox·배치 전달·CLI·타이머 구현 및 CI 검증. 실제 분리 저장소·복구·경보 검증 대기.

근거: [삭제 모델](https://github.com/capstone-30/gd-moit/blob/3779a73/backend/lib/models/retention.ts) · [운영 안내](../../docs/operations/README.md)
<!-- SECTION:NOTES:END -->

---
id: TASK-46
title: '[SB-27] 탈퇴·삭제 구현'
status: Backlog
assignee: []
created_date: '2026-09-29T10:15:14Z'
updated_date: '2026-12-29T03:54:20Z'
field_updated_at:
  status: '2026-12-27T05:38:02.827Z'
  content: '2026-12-29T03:54:20.575Z'
labels:
  - SB
dependencies:
  - TASK-35
priority: high
ordinal: 54000
workflow_history:
  - at: '2026-12-27T05:38:02Z'
    from: In progress
    status: Backlog
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 제품 PB: 10, 13, 21~22
- 외부 조건: 별도 저장소·경보 수신부 확보
- SB-21~26의 기존 구현으로 삭제·복구를 먼저 검증한다. 실제 이메일 인증을 열기 전에 완료한다.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 [요구사항](../../docs/features/common.md#개인정보-정책)에 따른 탈퇴·만료·별도 삭제/감사 저장·백업 복구 후 삭제 재적용·정기 삭제 경보를 검증한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

트랜잭션 삭제·만료 제외·outbox·배치 전달·CLI·타이머 구현 및 CI 검증. 실제 분리 저장소·복구·경보 검증 대기.

근거: [삭제 모델](https://github.com/capstone-30/gd-moit/blob/3779a73/backend/lib/models/retention.ts) · [운영 안내](../../docs/operations/README.md)

**2026-12-29 점검**

[검증 기록](../../docs/development/verification.md#최신-판정)에서 임시 DB 삭제·전달·백업 복원 후 재적용을 확인했다. 삭제 연계 외래 키 인덱스는 TASK-64에서 적용했다. 운영 분리 저장소·경보와 실제 백업 복원은 대상 환경에서 검증한다.
<!-- SECTION:NOTES:END -->

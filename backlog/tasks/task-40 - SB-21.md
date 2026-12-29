---
id: TASK-40
title: '[SB-21] 프로필·학기 가능 시간 연동'
status: Backlog
assignee: []
created_date: '2026-09-29T10:14:57Z'
updated_date: '2026-12-29T03:54:20Z'
field_updated_at:
  status: '2026-12-27T05:38:02.308Z'
  content: '2026-12-29T03:54:20.093Z'
labels:
  - SB
dependencies:
  - TASK-36
  - TASK-37
priority: high
ordinal: 48000
workflow_history:
  - at: '2026-12-27T05:38:02Z'
    from: In progress
    status: Backlog
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 제품 PB: 05
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 [요구사항](../../docs/features/student.md#기능) S-FR-01 저장·동일 교시 불러오기·예외·원본 보존을 운영 DB에서도 검증한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

학기 시간·선택 프로필·예외 구현 및 CI 검증. 운영 DB 연결 검증 대기.

근거: [프로필 모델](https://github.com/capstone-30/gd-moit/blob/3779a73/backend/lib/models/profile.ts)

**2026-12-29 점검**

[main CI](https://github.com/capstone-30/gd-moit/actions/runs/52442768351)에서 학기 시간 저장·동일 교시 필터·원본 보존을 자동 검증했다. 운영 DB 저장·재조회는 실제 인증 검증 환경에서 확인한다.
<!-- SECTION:NOTES:END -->

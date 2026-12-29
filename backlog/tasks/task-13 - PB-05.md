---
id: TASK-13
title: '[PB-05] 참여자로서 모임 제안을 받을 시간을 학기별로 저장해 재사용하고 싶다'
status: Done
assignee: []
created_date: '2026-09-29T10:13:39Z'
updated_date: '2026-12-29T03:54:17Z'
field_updated_at:
  content: '2026-12-29T03:54:17.293Z'
  status: '2026-12-29T03:54:17.293Z'
labels:
  - PB
dependencies: []
priority: medium
ordinal: 21000
workflow_history:
  - at: '2026-12-29T03:54:17Z'
    from: In review
    status: Done
    checked: {ac: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 연결 작업: SB-21, SB-24, SB-40
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 [요구사항](../../docs/features/student.md#기능) S-FR-01에 따라 다른 학기에서 번호와 시각이 같은 교시만 불러오고 저장 후 원본 학기가 유지된다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

학기 시간 저장·불러오기·일치 교시 필터·모임 예외 구현 및 CI 검증. 배포 환경 확인 대기.

**2026-12-29 점검**

[main CI](https://github.com/capstone-30/gd-moit/actions/runs/52442768351)의 PostgreSQL 테스트에서 불러온 학기 시간 저장·학기 격리를, 프런트엔드 테스트에서 요일·교시·실제 시각 일치와 원본 보존을 확인했다.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
번호와 실제 시각이 일치하는 교시만 불러오고, 새 학기에 저장한 뒤 원본 학기를 보존하는 동작을 자동 검증했다. 운영 DB 확인은 TASK-40에서 추적한다.
<!-- SECTION:FINAL_SUMMARY:END -->

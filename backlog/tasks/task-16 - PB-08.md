---
id: TASK-16
title: '[PB-08] 참여자로서 함께하는 사람과 모두 가능한 시간을 확인하고 싶다'
status: In review
assignee: []
created_date: '2026-09-29T10:13:48Z'
updated_date: '2026-12-29T03:54:17Z'
field_updated_at:
  content: '2026-12-29T03:54:17.771Z'
labels:
  - PB
dependencies: []
priority: medium
ordinal: 24000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 연결 작업: SB-14, SB-23, SB-28
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 [요구사항](../../docs/features/student.md#기능) S-FR-04에 따라 참여자가 공통 시간을 확인하고 교집합이 없을 때 3~4인 모임에서만 익명 차선 교시를 본다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

참여 순서 번호·선택 프로필·교집합 조회 구현 및 CI 검증. 대상 기기·배포 확인 대기.

**2026-12-29 점검**

[main CI](https://github.com/capstone-30/gd-moit/actions/runs/52442768351)에서 마이그레이션과 백엔드 70건이 통과했다. 프런트엔드는 실행일에 따라 추천 범위가 달라지는 차선 교시 화면 테스트 1건이 실패해 빌드 단계에 도달하지 않았다. 작업 트리에서 테스트 시각을 고정한 상태로 프런트엔드 54건이 통과했다. 수정이 포함된 원격 CI를 확인한다.
<!-- SECTION:NOTES:END -->

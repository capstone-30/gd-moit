---
id: TASK-22
title: '[PB-14] 모바일에서 입력·탐색하고 실패 후 다시 시도할 수 있다'
status: Backlog
assignee: []
created_date: '2026-09-29T10:14:06Z'
updated_date: '2026-12-29T03:54:18Z'
field_updated_at:
  content: '2026-12-29T03:54:18.767Z'
  status: '2026-12-29T03:54:18.767Z'
labels:
  - PB
dependencies: []
priority: medium
ordinal: 30000
workflow_history:
  - at: '2026-12-29T03:54:18Z'
    from: In progress
    status: Backlog
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 연결 작업: SB-28, SB-41
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 [요구사항](../../docs/features/common.md#출시-조건) [화면 검증](../../docs/development/verification.md#화면-검증) 환경에서 메뉴 겹침 없이 탐색하고 저장 실패 후 입력을 유지한 채 재시도할 수 있다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

상태·재시도·ETag 충돌 처리와 반응형 기준 구현. 로그인/탐색/관리 UI는 로컬 변경 중이며 대상 기기 검증 대기.

**2026-12-29 점검**

[검증 기록](../../docs/development/verification.md#최신-판정)에서 모바일 브라우저 390×845 탐색과 이전 버전 저장 412 응답을 확인했다. 실기기에서 입력 보존·재시도와 화상 키보드·포커스는 TASK-47·62에서 검증한다.
<!-- SECTION:NOTES:END -->

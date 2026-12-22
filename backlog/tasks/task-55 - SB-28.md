---
id: TASK-55
title: '[SB-28] 상태별 UI 마감'
status: Backlog
assignee: []
created_date: '2026-09-29T10:15:17Z'
updated_date: '2026-12-27T05:38:02Z'
field_updated_at:
  content: '2026-12-27T05:37:12.891Z'
  status: '2026-12-27T05:38:02.990Z'
labels:
  - SB
dependencies: []
priority: medium
ordinal: 55000
workflow_history:
  - at: '2026-12-27T05:38:02Z'
    from: In progress
    status: Backlog
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 제품 PB: 08, 11, 14, 21~23
- 검증 범위: SB-21~27 화면을 대상으로 한다. 대상 기기 확보 후 수동 검증한다.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 [디자인 기준](../../docs/features/design.md)의 320/375/414/768px·상태·키보드·대비·충돌 입력 보존·재시도를 대상 기기에서 검증한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

화면·복구 동작 구현 및 main UI 자동 검증. 최신 디자인/로그인/관리 화면 변경 중. 대상 기기 확보 후 수동 검증.

근거: [디자인 기준](../../docs/features/design.md) · [기술 구조](../../docs/architecture/overview.md)

**2026-12-27 점검**

[검증 기록](../../docs/development/verification.md#최신-판정)의 390×845 모바일 브라우저 확인과 실기기 검증을 구분한다. 화상 키보드·스크린리더·전체 포커스 순서 확인이 남았다.
<!-- SECTION:NOTES:END -->

---
id: TASK-70
title: '[SB-41] 모임 탐색·관리 분리와 로그인·목록 UI 개선'
status: In progress
assignee: []
created_date: '2026-10-15T02:51:03Z'
updated_date: '2026-12-19T14:25:13Z'
field_updated_at:
  content: '2026-12-19T14:25:13.748Z'
labels:
  - SB
dependencies: []
priority: medium
ordinal: 70000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 제품 PB: 06~07, 14, 23
- 선행: SB-22, SB-28, SB-40의 기존 구현
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 [요구사항](../../docs/features/01-common.md#로그인계정-유형)의 탐색·개설·모임 관리 역할 분리와 개설/참여 후 관리 이동, [디자인 기준](../../docs/features/04-design.md)의 로그인 단계·목록/내비게이션을 구현하고 최신 CI·기기 검증을 통과한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

미커밋 로컬 변경: /meetings/manage 및 상세·목록 scope·메뉴·로그인 단계/디자인·테스트 수정 확인. main 게시·최신 CI·대상 기기 검증 대기. 기존 CI 통과를 이 변경의 검증으로 간주하지 않음.

근거: 로컬 작업 트리 git diff 및 신규 파일(2026-10-15). 게시 전 main 링크에는 해당 변경이 없음.
<!-- SECTION:NOTES:END -->

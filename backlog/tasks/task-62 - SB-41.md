---
id: TASK-62
title: '[SB-41] 모임 탐색·관리 분리와 로그인·목록 UI 개선'
status: Backlog
assignee: []
created_date: '2026-10-15T02:51:03Z'
updated_date: '2026-12-29T03:54:21Z'
field_updated_at:
  status: '2026-12-27T05:38:03.154Z'
  content: '2026-12-29T03:54:21.559Z'
labels:
  - SB
dependencies: []
priority: medium
ordinal: 70000
workflow_history:
  - at: '2026-12-27T05:38:03Z'
    from: In progress
    status: Backlog
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 제품 PB: 06~07, 14, 23
- 검증 범위: SB-22, SB-28, SB-40의 기존 구현을 사용한다. 배포 검증은 TASK-41에서 추적한다.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 [요구사항](../../docs/features/common.md#로그인계정-유형)의 탐색·개설·모임 관리 역할 분리와 개설/참여 후 관리 이동, [디자인 기준](../../docs/features/design.md)의 로그인 단계·목록/내비게이션을 구현하고 최신 CI·기기 검증을 통과한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

미커밋 로컬 변경: /meetings/manage 및 상세·목록 scope·메뉴·로그인 단계/디자인·테스트 수정 확인. main 게시·최신 CI·대상 기기 검증 대기. 기존 CI 통과를 이 변경의 검증으로 간주하지 않음.

근거: 로컬 작업 트리 git diff 및 신규 파일(2026-10-15). 게시 전 main 링크에는 해당 변경이 없음.

**2026-12-27 점검**

관리 화면은 커밋 27ce777에서 확인했다. 최신 원격 CI와 실기기 검증은 미확인이다.

**2026-12-29 점검**

[main CI](https://github.com/capstone-30/gd-moit/actions/runs/52442768351)에서 관리 목록 API와 메뉴·카드 연결 자동 테스트가 통과했다. 개설·참여 직후 관리 화면 이동과 실기기 확인을 이어간다. [main CI](https://github.com/capstone-30/gd-moit/actions/runs/52442768351)에서 마이그레이션과 백엔드 70건이 통과했다. 프런트엔드는 실행일에 따라 추천 범위가 달라지는 차선 교시 화면 테스트 1건이 실패해 빌드 단계에 도달하지 않았다.
<!-- SECTION:NOTES:END -->

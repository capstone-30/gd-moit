---
id: TASK-66
title: 담당자 화면을 할 일 중심 홈과 모임 현황표로 개편
status: In review
assignee: []
created_date: '2026-12-30T06:04:43Z'
updated_date: '2026-12-30T12:10:40Z'
field_updated_at:
  status: '2026-12-30T08:42:08.552Z'
  content: '2026-12-30T12:10:40.088Z'
labels:
  - SB
dependencies: []
references:
  - https://github.com/capstone-30/gd-moit/pull/15
documentation:
  - docs/features/institution.md
  - docs/features/design.md
  - docs/api/README.md
modified_files:
  - README.md
  - backend/adapters/http/hosted.ts
  - backend/adapters/http/schemas.ts
  - backend/modules/hosted/adapters/postgres.ts
  - backend/modules/hosted/api.ts
  - backend/modules/hosted/application/hosted-meetings.ts
  - backend/tests/api.test.ts
  - backend/tests/hosted-projects.test.ts
  - docs/api/README.md
  - docs/development/verification.md
  - docs/features/assets/institution-home.png
  - docs/features/design.md
  - docs/features/institution.md
  - frontend/app/components/calendar.ts
  - frontend/app/components/client.tsx
  - frontend/app/components/data.ts
  - frontend/app/components/form.tsx
  - frontend/app/components/home-dashboard.css
  - frontend/app/components/hosted-activity-poster.tsx
  - frontend/app/components/hosted-meeting-browser.tsx
  - frontend/app/components/hosted-meeting-manager.tsx
  - frontend/app/components/hosted-meetings.tsx
  - frontend/app/components/hosted-projects.tsx
  - frontend/app/components/hosted-staff.css
  - frontend/app/components/hosted-status.tsx
  - frontend/app/components/list-rows.tsx
  - frontend/app/components/profile-cards.tsx
  - frontend/app/components/step-flow.css
  - frontend/app/components/step-flow.tsx
  - frontend/app/globals.css
  - frontend/app/institutions/home.tsx
  - frontend/app/institutions/layout.tsx
  - frontend/app/institutions/meetings/[id]/page.tsx
  - frontend/app/institutions/meetings/all/page.tsx
  - frontend/app/institutions/meetings/page.tsx
  - frontend/app/institutions/meetings/projects/[id]/page.tsx
  - frontend/app/institutions/page.tsx
  - frontend/app/institutions/projects/new/new-project-form.tsx
  - frontend/app/institutions/projects/new/page.tsx
  - frontend/app/meetings/new/new-meeting-form.tsx
  - frontend/app/meetings/new/page.tsx
  - frontend/tests/hosted-staff.test.ts
  - frontend/tests/institutions.test.ts
  - frontend/tests/navigation-performance.test.ts
  - frontend/tests/ui.test.ts
  - shared/contracts.ts
  - shared/hosted-activities.ts
  - shared/hosted-stages.ts
priority: medium
type: enhancement
ordinal: 78000
workflow_history:
  - at: '2026-12-30T06:04:43Z'
    status: In progress
  - at: '2026-12-30T06:25:58Z'
    checked: {ac: [1, 2, 3, 4, 5, 6]}
  - at: '2026-12-30T07:07:26Z'
    from: In progress
    status: In review
  - at: '2026-12-30T08:37:22Z'
    from: In review
    status: In progress
  - at: '2026-12-30T08:42:08Z'
    from: In progress
    status: In review
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
담당자 홈은 링크 모음이라 챙길 일이 보이지 않고, 서류를 안 낸 학생을 찾으려면 프로젝트, 모임, 공지, 제출 현황을 차례로 열어야 했다. 시안 3종 가운데 홈과 프로젝트 관리는 할 일을 먼저 보여 주는 안을, 프로젝트 안은 현황표 안을 골랐다. 색상과 글꼴은 유지하고 학생 화면과 같은 목록 행과 단계 입력을 함께 쓴다.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 담당자 홈은 미제출 참여자 수, 서류 대기·일정 미정·활동 예정 모임을 표시하고 서류 대기와 일정 미정 모임 전체에 안내 공지를 보낼 수 있다.
- [x] #2 프로젝트 관리는 프로젝트별 단계별 모임 수와 남은 서류 인원을 표시한다.
- [x] #3 프로젝트 화면은 소속 모임을 표로 보여 주고 고른 모임의 참여자별 제출 현황을 함께 표시하며, 좁은 화면에서는 모임 상세로 연결한다.
- [x] #4 프로젝트 생성은 한 화면에 질문 하나씩 진행하며 이전 단계로 돌아가거나 제출에 실패해도 입력을 보존한다.
- [x] #5 담당자 화면은 320px부터 1280px까지 가로로 넘치지 않고 기존 공지·서류 열람·삭제 기능을 유지한다.
- [x] #6 명세와 테스트를 함께 갱신하고 린트, 포맷, 타입, 테스트, 빌드가 통과한다.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. 명세를 고른 시안에 맞춰 갱신한다. 2. 진행 단계와 담당자 집계를 서버에 추가한다. 3. 담당자 홈과 프로젝트 관리를 바꾼다. 4. 프로젝트 화면의 표와 제출 현황을 만든다. 5. 프로젝트 생성과 모임 상세를 맞춘다. 6. 데모 화면과 자동 검사로 확인한다.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
기준일 2026-12-30. 테스트 전용 DB에서 백엔드 72건·프런트엔드 72건, 린트, 타입 검사, 프로덕션 빌드 통과. 변경 파일 포맷 통과. 화면 확인 결과는 docs/development/verification.md 최신 판정에 기록했다. 여러 모임에 배정된 학생은 모임마다 세므로 화면에서는 학생 대신 참여자라고 적는다. 홈의 안내 공지는 활동이 다른 모임에 함께 가므로 제출 요구를 바꾸지 않는다. 미확인: mise가 없어 문서 검사, 실기기, 스크린리더, 원격 CI.

PR #15 후속 수정으로 담당자 목록의 서버 정렬·커서, 학교 시간대 표시, CSS, 빈 참여자 표시, 일괄 공지 쿼리와 빈 프로젝트의 공지 버튼을 수정했다. docs/features/institution.md 및 docs/api/README.md와 함께 갱신했다. PostgreSQL 18.7 테스트 DB에서 016 마이그레이션을 적용했고 60개 모임의 페이지 순서와 서류 대기 순서를 포함한 mise run check 및 mise run build가 통과했다.

PR #15 검토 반영. 게시 시점에 단계별 공지 대상을 다시 확인하고 대상이 달라지면 게시를 중단한다. 일정 확정과 제출 완료 회귀 검증 포함. PostgreSQL 18.7 테스트 DB로 mise run check(백엔드 72개, 프런트엔드 79개), 포맷 검사와 빌드 통과.
<!-- SECTION:NOTES:END -->

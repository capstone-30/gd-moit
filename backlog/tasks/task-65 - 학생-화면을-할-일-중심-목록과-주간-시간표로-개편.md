---
id: TASK-65
title: 학생 화면을 할 일 중심 목록과 주간 시간표로 개편
status: In review
assignee: []
created_date: '2026-12-30T05:06:32Z'
updated_date: '2026-12-30T12:10:40Z'
field_updated_at:
  status: '2026-12-30T08:42:08.467Z'
  content: '2026-12-30T12:10:40.002Z'
labels:
  - SB
dependencies: []
references:
  - https://github.com/capstone-30/gd-moit/pull/15
documentation:
  - docs/features/design.md
  - docs/features/student.md
  - docs/api/README.md
modified_files:
  - README.md
  - backend/modules/hosted/adapters/postgres.ts
  - backend/modules/hosted/application/hosted-meetings.ts
  - backend/tests/api.test.ts
  - docs/api/README.md
  - docs/development/verification.md
  - docs/features/assets/institution-projects.png
  - docs/features/assets/meeting-coordination.png
  - docs/features/assets/meeting-discovery.png
  - docs/features/assets/student-home.png
  - docs/features/design.md
  - docs/features/student.md
  - frontend/app/components/calendar.ts
  - frontend/app/components/client.tsx
  - frontend/app/components/form.tsx
  - frontend/app/components/home-dashboard.css
  - frontend/app/components/home-dashboard.tsx
  - frontend/app/components/hosted-meetings.tsx
  - frontend/app/components/icons.tsx
  - frontend/app/components/landing.css
  - frontend/app/components/list-rows.tsx
  - frontend/app/components/managed-meetings.tsx
  - frontend/app/components/meeting-card.tsx
  - frontend/app/components/meeting-list.tsx
  - frontend/app/components/navigation.tsx
  - frontend/app/components/profile-cards.tsx
  - frontend/app/components/week-timetable.tsx
  - frontend/app/components/week.ts
  - frontend/app/globals.css
  - frontend/app/institutions/esg/dashboard.css
  - frontend/app/institutions/home.tsx
  - frontend/app/institutions/settings/page.tsx
  - frontend/app/layout.tsx
  - frontend/app/meetings/institution/page.tsx
  - frontend/app/meetings/new/new-meeting-form.tsx
  - frontend/app/meetings/new/new-meeting.css
  - frontend/app/meetings/new/page.tsx
  - frontend/app/profile/page.tsx
  - frontend/tests/home-dashboard.test.ts
  - frontend/tests/ui.test.ts
  - frontend/tokens.css
  - shared/contracts.ts
  - shared/slots.ts
  - frontend/app/components/profile-consent.ts
priority: medium
type: enhancement
ordinal: 77000
workflow_history:
  - at: '2026-12-30T05:06:32Z'
    status: In progress
  - at: '2026-12-30T05:30:48Z'
    checked: {ac: [1, 2, 3, 4, 5, 6]}
  - at: '2026-12-30T07:07:25Z'
    from: In progress
    status: In review
  - at: '2026-12-30T08:37:21Z'
    from: In review
    status: In progress
  - at: '2026-12-30T08:42:08Z'
    from: In progress
    status: In review
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
학생 화면이 비슷한 카드의 나열이라 지금 할 일과 이번 주 일정을 한눈에 찾기 어렵다. 시안 3종 가운데 공통 틀, 찾기, 열기, 관리, 프로필은 한 번에 하나의 일에 집중하는 안을, 홈은 주간 시간표 안을 골랐다. 색상과 글꼴은 그대로 유지한다. 메뉴와 공통 스타일은 담당자 화면도 함께 쓰므로 회귀를 확인한다.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 학생 홈은 확정된 자율 모임, 대학 주관 모임, 가능 시간을 주간 시간표에 표시하고 다른 주로 이동할 수 있다.
- [x] #2 모임 찾기는 내 시간과 겹치는 모임과 겹치지 않는 모임을 묶어 보여 주고 참여할 수 없는 이유를 구분한다.
- [x] #3 모임 열기는 한 화면에 질문 하나씩 진행하며 이전 단계로 돌아가거나 제출에 실패해도 입력을 보존한다.
- [x] #4 모임 관리는 자율 모임을 일정 상태별로 묶고 대학 주관 모임의 본인 서류 제출 여부를 표시한다.
- [x] #5 메뉴는 넓은 화면에서 상단, 모바일에서 하단 탭으로 표시하고 학생과 담당자 화면 모두 390px에서 가로로 넘치지 않는다.
- [x] #6 명세와 테스트를 함께 갱신하고 린트, 포맷, 타입, 테스트, 빌드가 통과한다.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. 명세(디자인·학생·API)를 고른 시안에 맞춰 갱신한다. 2. 학생 주관 모임 목록에 본인 서류 제출 여부를 추가한다. 3. 공통 메뉴·목록 행·토큰을 정리한다. 4. 홈 주간 시간표, 모임 찾기·열기·관리, 프로필을 바꾼다. 5. 데모 화면과 자동 검사로 확인한다.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
기준일 2026-12-30. 테스트 전용 DB에서 백엔드 71건·프런트엔드 65건, 린트, 타입 검사, 프로덕션 빌드 통과. 변경 파일 포맷 통과, 변경하지 않은 파일은 Windows 줄바꿈 차이만 있어 원격 CI로 판정한다. 화면 확인 결과는 docs/development/verification.md 최신 판정에 기록했다. 개편 중 발견한 기존 문제인 동의를 유지한 저장에도 삭제 확인 창이 뜨던 조건을 함께 고쳤다. 미확인: mise가 없어 문서 검사, 실기기, 스크린리더, 원격 CI.

PR #15 후속 수정으로 가능 시간 미등록 행 표시·접근성 문구, 주관 모임 홈의 장소 표기, 내 정보 팝업 닫기 확인을 반영했다. docs/features/design.md와 함께 갱신했으며 PostgreSQL 18.7 테스트 DB에서 백엔드 72개·프런트엔드 79개 테스트, mise run check와 mise run build를 통과했다. 브라우저·스크린리더 수동 검증은 수행하지 않았다.

PR #15 검토 반영. 학생 홈에서 최근 50개 범위 밖의 미확정 모임도 전체 수에 포함하고 모임 관리로 안내한다. PostgreSQL 18.7 테스트 DB로 mise run check(백엔드 72개, 프런트엔드 79개), 포맷 검사와 빌드 통과.
<!-- SECTION:NOTES:END -->

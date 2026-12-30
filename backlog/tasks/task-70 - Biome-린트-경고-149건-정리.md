---
id: TASK-70
title: Biome 린트 경고 149건 정리
status: Done
assignee: []
created_date: '2026-12-30T12:29:55Z'
updated_date: '2026-12-30T13:08:05Z'
field_updated_at:
  status: '2026-12-30T13:08:05.513Z'
  content: '2026-12-30T13:08:05.514Z'
labels:
  - SB
dependencies: []
documentation:
  - docs/development/verification.md
modified_files:
  - backend/modules/campus/application/configuration.ts
  - backend/modules/hosted/adapters/postgres.ts
  - backend/modules/hosted/application/hosted-meetings.ts
  - backend/modules/meetings/adapters/postgres.ts
  - backend/modules/meetings/application/meetings.ts
  - backend/modules/meetings/domain/meetings.ts
  - backend/modules/profile/application/profile.ts
  - backend/scripts/demo.ts
  - backend/tests/api.test.ts
  - backend/tests/rules.test.ts
  - backend/tests/writing-assistant.test.ts
  - frontend/app/components/calendar.ts
  - frontend/app/components/home-dashboard.css
  - frontend/app/components/hosted-activity-poster.tsx
  - frontend/app/components/hosted-meetings.tsx
  - frontend/app/components/hosted-staff.css
  - frontend/app/components/landing.css
  - frontend/app/components/list-rows.tsx
  - frontend/app/components/meeting.tsx
  - frontend/app/components/timetable-image-import.tsx
  - frontend/app/globals.css
  - frontend/app/login/login-form.tsx
  - frontend/app/profile/page.tsx
  - frontend/tests/ui.test.ts
  - frontend/app/components/hosted-projects.tsx
  - frontend/app/components/hosted-status.tsx
  - frontend/app/components/step-flow.css
  - frontend/app/institutions/home.tsx
  - frontend/app/institutions/projects/new/new-project-form.tsx
  - frontend/tests/navigation-performance.test.ts
type: chore
ordinal: 82000
workflow_history:
  - at: '2026-12-30T12:29:55Z'
    status: In progress
  - at: '2026-12-30T12:39:08Z'
    from: In progress
    status: Done
    checked: {ac: [1, 2]}
  - at: '2026-12-30T12:42:09Z'
    from: Done
    status: In progress
  - at: '2026-12-30T13:08:05Z'
    from: In progress
    status: Done
    checked: {ac: [3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Biome 린트에서 경고 149건을 재현했다. CSS 캐스케이드와 데이터 계약을 확인하면서 경고를 정리한다.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 전체 린트 경고가 0건이다.
- [x] #2 프로젝트 검사를 실행하고 결과를 기록한다.
- [x] #3 기존 린트 예외 98건을 재검토하고 코드로 해결 가능한 예외를 제거한다.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. CSS 선택자 경고를 캐스케이드에 영향이 없도록 정리한다.
2. 데이터 타입과 필수값 검증을 명시하고 이미지 경고의 원인을 확인한다.
3. 경고 0건과 프로젝트 검사 결과를 확인한다.

4. 남은 예외 98건을 재현하고 CSS 캐스케이드 및 이미지 렌더링을 검증하며 예외를 줄인다.
<!-- SECTION:PLAN:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Biome 경고 149건과 정보 진단 8건을 0건으로 정리했다. CSS 선택자 경고 13건은 규칙 순서로 해결하고, 기존 캐스케이드를 보존해야 하는 93건에는 해당 규칙에만 근거를 붙였다. 모션 감소 선언 2건과 로컬·축소 이미지 3건에도 범위를 한정한 예외를 사용했다.

PostgreSQL 18.7 테스트 DB 마이그레이션, mise run check(백엔드 73건, 프런트엔드 79건, 린트·타입·문서 검사), pnpm run format:check, mise run build, git diff --check 통과. Chromium에서 390px·1280px 및 모션 감소 설정 켜짐·꺼짐으로 CSS 비교용 HTML 요소 78개의 계산된 스타일이 변경 전후에 일치함을 확인했다. 실제 기기와 서비스 가입 흐름은 확인하지 않았다.

재검토에서 예외 98건을 모두 제거했다. CSS 선택자 93건은 순서와 공통 규칙을 정리했고, 모션 2건은 전환 효과를 모션을 허용할 때만 적용하는 방식으로 해결했다. 포스터의 반응형 WebP는 picture와 Next Image로, 목록 축소본과 시간표 미리보기는 unoptimized Next Image로 제공한다.

최종 Biome 경고·오류·정보 진단 모두 0건. mise run check(백엔드 73건, 프런트엔드 79건), 포맷 검사, 프로덕션 빌드 통과. Chromium CSS 비교용 HTML에서 390px·1280px, 포커스 위치 4곳, 모션 설정 2종을 검증했다. 별도 합성 데모 DB에서 목록 축소본과 DPR 1·2 포스터의 WebP 로딩, 시간표 PNG의 로컬 미리보기와 적용 취소를 확인했다.
<!-- SECTION:FINAL_SUMMARY:END -->

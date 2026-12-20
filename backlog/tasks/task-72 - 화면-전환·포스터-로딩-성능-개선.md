---
id: TASK-72
title: 화면 전환·포스터 로딩 성능 개선
status: Done
assignee: []
created_date: '2026-12-19T16:15:04Z'
updated_date: '2026-12-20T12:27:08Z'
field_updated_at:
  status: '2026-12-20T12:24:16.971Z'
  content: '2026-12-20T12:27:08.469Z'
labels:
  - SB
dependencies: []
documentation:
  - docs/features/04-design.md
  - docs/architecture/01-architecture.md
  - docs/development/01-verification.md
modified_files:
  - frontend/app/components/app-link.tsx
  - frontend/app/components/form.tsx
  - frontend/app/components/trpc.tsx
  - frontend/app/components/calendar.ts
  - frontend/app/components/hosted-activity-cards.tsx
  - shared/hosted-activities.ts
  - frontend/public/posters
  - frontend/app/components/navigation.tsx
  - frontend/tests/navigation-performance.test.ts
priority: medium
type: enhancement
ordinal: 72000
workflow_history:
  - at: '2026-12-19T16:15:04Z'
    status: In progress
  - at: '2026-12-19T16:15:12Z'
    from: In progress
    status: In review
    checked: {ac: [1, 2, 3, 4]}
  - at: '2026-12-20T12:24:16Z'
    from: In review
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
실측 기준으로 사용자가 체감하는 로딩만 줄인다. 하단 탭·카드 이동마다 전체 문서를 다시 받던 문제와 원본 포스터(최대 4.7MB) 직접 표시를 개선하고, 클라이언트 전환에서도 이탈 확인을 유지한다.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 화면 안 링크는 클라이언트 전환하고 로그인·로그아웃·탈퇴·오류 복귀는 전체 화면을 다시 불러온다.
- [x] #2 저장하지 않은 입력이 있으면 링크 이동과 브라우저 뒤로 이동에서 이탈 확인을 띄우고 취소 시 입력을 보존한다.
- [x] #3 조회 결과를 5분간 보관해 다시 들어온 화면에 마지막 결과를 먼저 표시한다.
- [x] #4 카드와 상세는 포스터 축소본 WebP를 표시하고 원본은 포스터 원본 보기 링크에서만 내려받는다.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. 디자인 기준과 기술 구조에 화면 전환·이탈 확인·포스터 표시 기준을 기록한다.
2. 공통 링크와 이탈 가드를 추가하고 내부 링크를 전환한다.
3. 조회 캐시 보관 시간과 시각 표시 형식 재사용을 적용한다.
4. 포스터 축소본을 만들고 srcset으로 연결한다.
5. 기본 검사와 브라우저 흐름을 확인한다.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-12-20 기준**

포스터: 원본 learning.png 4,904,016B·plogging.jpg 912,404B·mentoring.png 199,665B → 축소본(600px) 62,534B·52,632B·52,502B, 확대본(1200px 이하) 160,888B·113,344B·80,338B. 로컬 Chromium 390px 폭에서 담당자 프로젝트 관리 화면이 축소본 3개(합계 167,668B)만 내려받음.
화면 전환: 하단 탭·홈 바로가기·카드 등 내부 링크 38곳 전환. 같은 문서가 유지되는 것과 로그아웃 뒤 전체 화면 재로드를 확인.
이탈 확인: 프로젝트 생성 입력 중 하단 탭 이동과 브라우저 뒤로 이동에서 확인 창 표시, 취소 시 입력 보존, 확인 시 이동.
검사: 타입 검사, 변경 파일 Biome 검사(기존 경고만 남음), Wasm을 쓰지 않는 프런트엔드 테스트 통과. 로컬에 Rust가 없어 시간표 Wasm 테스트 4건과 프로덕션 빌드, 백엔드 테스트는 실행하지 못함.

자동 테스트 추가(navigation-performance.test.ts 6건): 이탈 가드 등록·해제, 링크 취소/진행, 뒤로·앞으로만 확인, 포스터 축소본·원본 링크, 축소본 용량 상한, 시간대별 시각 형식 재사용. Wasm 4건을 제외한 프런트엔드 테스트 54건 중 50건 통과.

2026-12-20 Rust 1.100.1 설치 후 build:timetable(43,450B) → 프런트엔드 54건 통과, moit_test 마이그레이션 후 백엔드 69건 통과, 프로덕션 빌드 통과.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
내부 링크 38곳 클라이언트 전환, 이탈 가드(링크 onNavigate·Navigation API traverse), TanStack Query 5분 캐시(SSR Infinity로 서버 GC 타이머 방지), 시간대별 시각 형식 재사용, 활동 포스터 WebP 축소본(srcset) 적용 및 리뷰 반영(AppLink onNavigate 취소 순서, 디자인 문서 문구 정리)을 완료했다. 프런트엔드 54건 테스트·린트·포맷·타입·문서 검사·프로덕션 빌드를 확인했다.
<!-- SECTION:FINAL_SUMMARY:END -->

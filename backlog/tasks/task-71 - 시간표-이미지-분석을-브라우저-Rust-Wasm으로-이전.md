---
id: TASK-71
title: 시간표 이미지 분석을 브라우저 Rust/Wasm으로 이전
status: Done
assignee: []
created_date: '2026-12-19T15:25:39Z'
updated_date: '2026-12-27T05:37:24Z'
field_updated_at:
  status: '2026-12-19T15:32:46.081Z'
  content: '2026-12-27T05:37:24.963Z'
labels:
  - SB
dependencies: []
documentation:
  - docs/features/student.md
  - docs/architecture/overview.md
  - docs/development/verification.md
modified_files:
  - frontend/wasm/timetable/src/lib.rs
  - frontend/app/components/timetable-image.ts
  - frontend/app/components/timetable-image-import.tsx
  - frontend/tests/ui.test.ts
  - frontend/tests/timetable-benchmark.mjs
  - package.json
  - .github/workflows/ci.yml
  - .github/workflows/cd.yml
ordinal: 71000
workflow_history:
  - at: '2026-12-19T15:25:39Z'
    status: Backlog
  - at: '2026-12-19T15:25:55Z'
    from: Backlog
    status: In progress
  - at: '2026-12-19T15:32:45Z'
    checked: {ac: [1, 2, 3]}
  - at: '2026-12-19T15:32:46Z'
    from: In progress
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
브라우저에서 이미지를 처리하는 정책을 유지하면서 분석 결과와 초기화 포함 성능을 검증한다.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 시간표 이미지 분석만 브라우저 Wasm에서 수행하고 이미지를 서버에 보내지 않는다.
- [x] #2 기존 이미지 분석 테스트에서 TypeScript와 Wasm 결과가 일치한다.
- [x] #3 브라우저에서 첫 로딩 포함 시간과 반복 분석 시간을 TypeScript와 비교한다.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. 이미지 분석 경계와 빌드 절차를 명세에 기록한다.
2. Rust/Wasm 구현을 연결하고 기존 TypeScript 픽스처와 결과를 비교한다.
3. 브라우저 성능과 기본 검사를 확인한다.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Chrome 158 ARM64 macOS 로컬 HTTP, 크기별 21회, 중앙값(ms, TypeScript→Wasm) 첫 분석 395×620 11.8→3.4, 790×1240 27.5→8.3, 1529×2400 72.1→26.7. 반복 분석 7.2→0.7, 12.2→2.8, 54.6→12.1. 모듈 43,450바이트.

**2026-12-27 점검**

[검증 기록](../../docs/development/verification.md#최신-판정)에 따라 2026-12-25에 Rust/Wasm을 제거하고 [TypeScript 분석기](../../frontend/app/components/timetable-image.ts)로 복귀했다. 앞서 기록한 성능 수치는 이전 구현의 측정값이다.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
기존 테스트의 Wasm·TypeScript 결과 일치, 자동 테스트 117건과 기본 검사·프로덕션 빌드·Rust 포맷 및 Clippy 통과. 별도 합성 DB로 학생 프로필 이미지 가져오기·미리보기·적용 취소와 이미지 전송 요청이 없음을 확인했다. 원격 CI/CD와 모바일 실기기 성능은 미확인.
<!-- SECTION:FINAL_SUMMARY:END -->

---
id: TASK-67
title: ESG 성과 화면을 월별 흐름과 월 고르기로 개편
status: In review
assignee: []
created_date: '2026-12-30T06:58:03Z'
updated_date: '2026-12-30T07:07:27Z'
field_updated_at:
  content: '2026-12-30T07:07:27.235Z'
  status: '2026-12-30T07:07:27.235Z'
labels:
  - SB
dependencies: []
references:
  - https://github.com/capstone-30/gd-moit/pull/15
documentation:
  - docs/features/institution.md
  - docs/features/design.md
modified_files:
  - docs/development/verification.md
  - docs/features/design.md
  - docs/features/institution.md
  - frontend/app/components/icons.tsx
  - frontend/app/components/popup.tsx
  - frontend/app/globals.css
  - frontend/app/institutions/dashboard.tsx
  - frontend/app/institutions/demo.ts
  - frontend/app/institutions/esg/dashboard.css
  - frontend/app/institutions/month-picker.tsx
  - frontend/tests/institutions.test.ts
priority: medium
type: enhancement
ordinal: 79000
workflow_history:
  - at: '2026-12-30T06:58:03Z'
    status: In progress
  - at: '2026-12-30T07:03:41Z'
    checked: {ac: [1, 2, 3, 4, 5, 6]}
  - at: '2026-12-30T07:07:27Z'
    from: In progress
    status: In review
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
ESG 화면은 선택 상자가 첫 화면을 차지해 숫자가 아래로 밀리고 달끼리 비교하기 어려웠다. 시안 3종 가운데 월별 흐름 안을 골랐고, 달이 늘어도 원하는 달을 바로 볼 수 있게 월 고르기와 학기 이동을 더했다. 색상과 글꼴, 합성 데이터 고지, 지표 종류는 유지한다. 고르기를 시연할 수 있게 합성 기록을 2025년 10월부터 2026년 12월까지로 늘리고 기존 9~11월 숫자는 그대로 둔다.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 제목은 고른 달의 참여 건수를 지난달과 비교하고, 학기 전체를 고르면 학기 합계를 적는다.
- [x] #2 월 고르기에서 기록이 있는 달과 학기 전체를 바로 고르고, 기록이 없는 달과 학기는 누를 수 없다.
- [x] #3 월별 참여는 한 학기 6개월씩 표시하고 막대와 화살표로 달과 학기를 옮길 수 있으며, 모임 유형을 바꿔도 고른 기간을 유지한다.
- [x] #4 합성 데이터이며 ESG 평가 점수가 아니라는 안내와 지표 네 가지를 유지하고 2026년 9~11월의 기존 숫자가 바뀌지 않는다.
- [x] #5 320px부터 1280px까지 가로로 넘치지 않고 키보드만으로 달을 고르고 닫을 수 있다.
- [x] #6 명세와 테스트를 함께 갱신하고 린트, 포맷, 타입, 테스트, 빌드가 통과한다.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. 명세를 고른 시안에 맞춰 갱신한다. 2. 합성 기록과 학기 계산을 늘리고 테스트를 고친다. 3. 월별 참여, 영역별 흐름, 월 고르기를 만든다. 4. 쓰지 않는 스타일을 지운다. 5. 데모 화면과 자동 검사로 확인한다.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
기준일 2026-12-30. 테스트 전용 DB에서 백엔드 72건·프런트엔드 76건, 린트, 타입 검사, 프로덕션 빌드 통과. 변경 파일 포맷 통과. 화면 확인 결과는 docs/development/verification.md 최신 판정에 기록했다. 월 고르기는 공통 팝업을 쓰고 넓은 화면에서만 CSS anchor positioning으로 버튼 아래에 붙인다. 지원하지 않는 브라우저는 화면 중앙에 연다. 기록이 있는 달은 demo.ts의 membersByMonth에 달을 추가하면 늘어난다. 미확인: mise가 없어 문서 검사, Chrome 외 브라우저, 실기기, 스크린리더, 원격 CI.
<!-- SECTION:NOTES:END -->

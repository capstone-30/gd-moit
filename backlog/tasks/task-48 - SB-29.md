---
id: TASK-48
title: '[SB-29] 시연 데이터·통합 회귀 검증'
status: Done
assignee: []
created_date: '2026-09-29T10:15:20Z'
updated_date: '2026-12-29T03:54:30Z'
field_updated_at:
  status: '2026-12-27T11:36:23.900Z'
  content: '2026-12-29T03:54:30.270Z'
labels:
  - SB
dependencies: []
priority: medium
ordinal: 56000
workflow_history:
  - at: '2026-12-27T11:36:23Z'
    from: In review
    status: Done
    checked: {ac: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 제품 PB: 15, 20~23
- 검증 범위: SB-21~28, SB-36~41의 구현을 합성 데이터로 검증한다. 운영 인프라 연결은 별도 작업이다.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 운영과 분리된 합성 데이터로 로컬 핵심 흐름을 확인하고 [CI 검사](../../README.md#테스트)를 통과한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

main의 마이그레이션·타입·통합 테스트·빌드 통과. 미커밋 UI/API 변경은 이 CI에 포함되지 않아 최신 회귀 확인 대기.

근거: [CI](https://github.com/capstone-30/gd-moit/actions/runs/38555825618): main `3779a73`, 마이그레이션·타입 검사·PostgreSQL 통합 테스트·빌드 통과(2026-10-14).

**2026-12-27 점검**

[검증 기록](../../docs/development/verification.md#최신-판정)에 로컬 회귀와 합성 로그인 결과가 있다. 이번 임시 테스트 DB에서 기본 검사와 백엔드 69건·프런트엔드 54건이 통과했다. 최신 원격 CI와 브라우저 전체 흐름은 미확인이다.

2026-12-27 [원격 CI](https://github.com/capstone-30/gd-moit/actions/runs/52065783023) 통과(50b59cc). 개발 배지 설정 변경 후 로컬 기본 검사 123건, 포맷, 빌드와 [모바일 합성 계정 검증](../../docs/development/verification.md#최신-판정) 통과.

**2026-12-29 점검**

[main CI](https://github.com/capstone-30/gd-moit/actions/runs/52442768351)에서 마이그레이션과 백엔드 70건이 통과했다. 프런트엔드는 실행일에 따라 추천 범위가 달라지는 차선 교시 화면 테스트 1건이 실패해 빌드 단계에 도달하지 않았다. 작업 트리에서 테스트 시각을 고정한 뒤 프런트엔드 54건이 통과했다.

현재 작업 트리의 별도 PostgreSQL 18 테스트 DB에서 마이그레이션 최초 적용과 재실행, 기본 검사, 포맷 검사, 프로덕션 빌드가 통과했다. 이 결과에는 아직 게시되지 않은 OTP 검증 변경과 화면 테스트 시각 고정이 포함돼 있다.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
학생 일정 확정·코멘트 재조회와 담당자 보고서 수신·CSV를 검증했다. 개발 배지로 가려진 홈 탭을 두 역할에서 수정 확인했다. 배포 환경은 TASK-49에서 검증한다.
<!-- SECTION:FINAL_SUMMARY:END -->

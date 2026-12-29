---
id: TASK-49
title: '[SB-31] 배포 환경 E2E 검증'
status: Backlog
assignee: []
created_date: '2026-09-29T10:15:23Z'
updated_date: '2026-12-27T11:45:59Z'
field_updated_at:
  content: '2026-12-27T11:45:59.236Z'
labels:
  - SB
dependencies:
  - TASK-48
  - TASK-40
  - TASK-44
priority: high
ordinal: 57000
workflow_history:
  - at: '2026-12-27T11:45:59Z'
    checked: {ac: [2]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 제품 PB: 03~15, 20~23
- 검증 범위: 실제 인증 검증 전 [출시 조건](../../docs/features/common.md#출시-조건)을 확인하고 가입 차단을 우회하지 않는다.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 [완료 기준](../../docs/features/common.md#완료-기준)에 따라 실제 학교 이메일·다중 브라우저로 학생/담당자 핵심 흐름·권한·데이터 지속성·신고/탈퇴·주관 모임/서류를 검증하고 공개 가능한 배포 URL과 결과를 남긴다.
- [x] #2 [학생 기능](../../docs/features/student.md#기능) S-FR-08의 개설자 위임 후 퇴장과 모임 닫기 후 연계 데이터 삭제를 확인한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

차단: 실제 배포·메일·운영 고지 검증 전. 합성 데모·CI를 실제 학교 인증 근거로 사용하지 않음.

근거: [기술 구조](../../docs/architecture/overview.md)

2026-12-27 [배포 검증 결과](../../docs/development/verification.md#최신-판정). [합성 데모](https://demo.13-124-185-151.sslip.io) Chrome·WebKit에서 위임 후 퇴장·새 개설자 닫기와 연계 조회 404 확인. 격리 PostgreSQL에서 참여·제안·코멘트·모임 신고 0건 확인. 마이그레이션, 기본 검사(69+54건), 포맷·빌드·문서 통과. [학교 이메일 로그인](https://13-124-185-151.sslip.io/login)은 가입 가능 상태다. #1은 출시 조건 확인 후 실제 학교 이메일의 전용 학생·담당자 계정으로 인증, 프로필·가능 시간 저장, 권한·모임·신고·서류 제출과 탈퇴를 검증해야 한다. 공유 합성 계정은 유지했다.
<!-- SECTION:NOTES:END -->

---
id: TASK-10
title: '[PB-02] 운영자가 확정된 캠퍼스·개인정보 정책으로 서비스를 제공할 수 있다'
status: Backlog
assignee: []
created_date: '2026-09-29T10:13:30Z'
updated_date: '2026-12-29T03:54:16Z'
field_updated_at:
  content: '2026-12-29T03:54:16.796Z'
  status: '2026-12-29T03:54:16.796Z'
labels:
  - PB
dependencies: []
priority: high
ordinal: 18000
workflow_history:
  - at: '2026-12-29T03:54:16Z'
    from: In progress
    status: Backlog
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 연결 작업: SB-02~03, SB-11, SB-16
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 [요구사항](../../docs/features/common.md#출시-조건) 학교 설정이나 필수 고지가 누락되면 가입이 차단되고 실제 적용값을 운영 기록과 대조할 수 있다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

정책·가입 차단은 구현됨. 실제 캠퍼스 운영값·연락처·위탁/이전 고지 확정 대기.

**2026-12-27 점검**

[첫 테스트 운영값](../../docs/operations/operations.md#첫-테스트-운영값)은 확정됐다. 실제 환경 설정과 연락처·위탁·이전 고지 검증은 TASK-34와 TASK-39에서 추적한다.

**2026-12-29 점검**

[검증 기록](../../docs/development/verification.md#최신-판정)에서 staging 학교 이메일 가입 화면과 개인정보 안내가 공개된 것을 확인했다. 실제 캠퍼스 설정 승인과 권리행사 연락처·위탁·이전 고지 검증은 TASK-30·34·39의 근거가 필요하다.
<!-- SECTION:NOTES:END -->

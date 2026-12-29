---
id: TASK-12
title: '[PB-04] 재학생으로서 학교 이메일로 인증해 같은 학교 학생의 모임에 접근하고 싶다'
status: Backlog
assignee: []
created_date: '2026-09-29T10:13:37Z'
updated_date: '2026-12-29T03:54:17Z'
field_updated_at:
  content: '2026-12-29T03:54:17.129Z'
  status: '2026-12-29T03:54:17.129Z'
labels:
  - PB
dependencies: []
priority: medium
ordinal: 20000
workflow_history:
  - at: '2026-12-29T03:54:17Z'
    from: In progress
    status: Backlog
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 연결 작업: SB-13~14, SB-31, SB-36
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 [요구사항](../../docs/features/common.md#로그인계정-유형) 학교 이메일 OTP로 로그인하면 역할에 맞는 화면이 열리고 만료된 코드와 허용되지 않은 도메인은 거부된다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

OTP·세션·계정 유형별 이동/권한 구현. 실제 학교 메일 수신·배포 검증 대기.

**2026-12-29 점검**

[검증 기록](../../docs/development/verification.md#최신-판정)에서 합성 학생·담당자 OTP와 보호 화면 복귀를 확인했다. 출시 조건 확인 후 실제 학교 메일 수신과 인증을 검증한다(TASK-36·49).
<!-- SECTION:NOTES:END -->

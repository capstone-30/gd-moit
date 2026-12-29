---
id: TASK-14
title: '[PB-06] 개설자로서 시간이 정해지기 전에도 관심 주제의 모임을 열고 싶다'
status: In review
assignee: []
created_date: '2026-09-29T10:13:42Z'
updated_date: '2026-12-29T03:54:17Z'
field_updated_at:
  content: '2026-12-29T03:54:17.455Z'
labels:
  - PB
dependencies: []
priority: medium
ordinal: 22000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 연결 작업: SB-22, SB-41
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 [요구사항](../../docs/features/student.md#기능) S-FR-02에 따라 검증된 장소와 정원으로 시간 미정 모임을 열고 관리 화면에서 확인한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

검증 장소·2~4명 정원·시간 미정 개설 구현 및 CI 검증. 개설 후 관리 화면 이동은 로컬 변경 중.

**2026-12-29 점검**

[검증 기록](../../docs/development/verification.md#최신-판정)의 배포 합성 데모에서 모임 개설을 확인했고 관리 목록 조회는 [main CI](https://github.com/capstone-30/gd-moit/actions/runs/52442768351)의 API 테스트를 통과했다. 개설 직후 관리 화면 이동 재현은 TASK-41·62에서 확인한다.
<!-- SECTION:NOTES:END -->

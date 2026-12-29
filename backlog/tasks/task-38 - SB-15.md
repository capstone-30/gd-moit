---
id: TASK-38
title: '[SB-15] 빈 앱 배포'
status: Backlog
assignee: []
created_date: '2026-09-29T10:14:51Z'
updated_date: '2026-12-29T03:54:19Z'
field_updated_at:
  content: '2026-12-29T03:54:19.913Z'
labels:
  - SB
dependencies:
  - TASK-34
  - TASK-35
priority: high
ordinal: 46000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 제품 PB: 03
- 외부 조건: AWS 대상·계정·도메인 확보
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 [운영 안내](../../docs/operations/README.md)의 서버 설치·TLS·비밀값·DB·헬스·재배포/롤백을 실제 대상 서버에서 검증한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

차단: AWS 대상 서버·접속/도메인 정보 미확정. Caddy·systemd 템플릿은 준비됨. 실제 정보 확보 후 설치·검증.

근거: [기술 구조](../../docs/architecture/overview.md) · [배포 템플릿](../../deploy)

**2026-12-29 점검**

[검증 기록](../../docs/development/verification.md#최신-판정)에서 staging HTTPS 공개 화면과 보호 화면 복귀를 확인했다. 운영 대상 서버의 재배포·롤백과 비밀값 분리 적용을 검증한다.
<!-- SECTION:NOTES:END -->

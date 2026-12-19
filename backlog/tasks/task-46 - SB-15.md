---
id: TASK-46
title: '[SB-15] 빈 앱 배포'
status: Backlog
assignee: []
created_date: '2026-09-29T10:14:51Z'
updated_date: '2026-12-19T14:25:12Z'
field_updated_at:
  content: '2026-12-19T14:25:12.501Z'
labels:
  - SB
dependencies: []
priority: high
ordinal: 46000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
- 제품 PB: 03
- 선행: SB-11~12, AWS 대상·계정·도메인 확보
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 [운영 안내](../../docs/operations/README.md)의 서버 설치·TLS·비밀값·DB·헬스·재배포/롤백을 실제 대상 서버에서 검증한다.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
**2026-10-15 기준**

차단: AWS 대상 서버·접속/도메인 정보 미확정. Caddy·systemd 템플릿은 준비됨. 실제 정보 확보 후 설치·검증.

근거: [구현 계획](../../docs/architecture/01-architecture.md) · [배포 템플릿](../../deploy)
<!-- SECTION:NOTES:END -->

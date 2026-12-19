# 모잇 작업 지침

## 프로젝트 범위

같은 학교 학생의 모임 개설과 일정 조율을 지원한다. 학생과 대학 담당자의 기능을 구분한다.

## 작업별 참고 문서

<!-- doc-standard:start — check_docs.py --sync로 동기화한다. 이 구간은 직접 고치지 않는다. -->
작업 전 [요구사항](docs/features/README.md)과 [기술 구조](docs/architecture/01-architecture.md)를 순서대로 읽는다. 두 문서가 충돌하면 요구사항을 우선한다.

[문서 목차](docs/README.md)에서 작업에 필요한 자료를 찾고, 문서를 수정할 때는 [작성·관리 기준](docs/development/documentation.md)을 따른다.
<!-- doc-standard:end -->

계정과 인증은 [공통 요구사항](docs/features/01-common.md), UI는 [디자인 기준](docs/features/04-design.md), 서버 연동은 [API 계약](docs/api/README.md)을 확인한다.

## 변경 규칙

- 동작을 바꿀 때는 관련 명세를 먼저 갱신하고 테스트를 함께 수정한다.
- 합성 계정 데모는 이름이 `_demo`로 끝나는 별도 DB에서만 실행한다. 실제 가입은 [출시 조건](docs/features/01-common.md#출시-조건)을 따른다.

## 실행과 검증

루트에서 `mise tasks`로 [작업 목록](mise.toml)을 확인하고 `mise run check`로 기본 검사를 실행한다. DB는 아래 테스트 전용 설정을 사용한다.

[시작하기](README.md#시작하기)와 [테스트](README.md#테스트)를 기준으로 변경 범위에 맞게 검증한다.

루트에서 `DATABASE_URL`을 데모와 분리한 테스트 DB로 설정한 뒤 `pnpm run db:migrate`와 `pnpm test`를 순서대로 실행한다. 정적 검사와 빌드는 [CI](.github/workflows/ci.yml)를 따른다.

문서 변경 후 루트에서 `mise run docs`로 링크·제목·등록 여부를 확인한다.

## 완료 기준

데모 성공과 실제 가입 가능 여부를 구분하고 [검증 기준](docs/development/01-verification.md)에 따라 판정한다. 실행한 검사와 결과, 확인하지 못한 항목을 보고한다.

<!-- BACKLOG.MD GUIDELINES START -->
<!-- backlog.md-instructions-version: 2.0.0 -->
## Backlog.md

[작업 관리 안내](backlog/README.md)에서 프로젝트별 규칙을 확인한다. 저장소 루트에서 `mise run backlog agent-instructions`를 실행하고, 안내의 `backlog` 명령은 `mise run backlog`로 실행한다. 하위 명령의 도움말은 `mise run backlog -- <명령> --help`로 확인한다.

계획이나 인수인계가 필요한 작업은 먼저 검색하고, 기존 작업이 없으면 완료 기준과 함께 등록한다. 작업 상태와 검증 결과는 CLI로 갱신한다. 요구사항과 설계 결정은 기존 `docs/`에서 관리하고 작업에 원문 경로를 남긴다.
<!-- BACKLOG.MD GUIDELINES END -->

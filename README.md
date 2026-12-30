# 모잇 (Moit)

## 소개

모잇은 같은 학교 재학생이 관심사와 가능한 시간을 바탕으로 소규모 모임을 여는 모바일 웹 서비스입니다.

[시작하기](#시작하기) · [사용 방법](#사용-방법) · [테스트](#테스트) · [관련 문서](#관련-문서)

### 핵심 기능

- 학생은 학교 이메일을 인증하고 같은 학교에서 공부나 식사를 함께할 소규모 모임을 엽니다.
- 참여자는 가능한 시간을 비교하고 대안 일정을 제안한 뒤 함께 확정합니다.
- 대학 담당자는 주관 모임에 공지를 보내고 학생이 제출한 활동 보고서와 활동비 내역을 확인합니다.

[상세 요구사항](docs/features/README.md)

### 주요 화면

로컬 데모의 합성 계정과 데이터를 모바일 뷰로 촬영했다(이미지를 클릭하면 원본이 열린다).

| 학생 홈 | 모임 찾기 | 함께 가능한 시간 | 대학 담당자 홈 |
| --- | --- | --- | --- |
| [![학생 홈의 주간 시간표에서 모임과 가능 시간 확인](docs/features/assets/student-home.png)](docs/features/assets/student-home.png) | [![내 시간과 겹치는 순서로 묶은 모임 목록](docs/features/assets/meeting-discovery.png)](docs/features/assets/meeting-discovery.png) | [![참여자 모두 가능한 교시를 표시한 시간표](docs/features/assets/meeting-coordination.png)](docs/features/assets/meeting-coordination.png) | [![서류를 기다리는 모임과 일정을 정하지 않은 모임을 모은 담당자 홈](docs/features/assets/institution-home.png)](docs/features/assets/institution-home.png) |
| 한 주의 모임과 비어 있는 시간을 시간표로 확인한다. | 내 시간과 겹치는 모임부터 찾아 참여한다. | 참여자 전원이 가능한 교시를 확인하고 조율한다. | 프로젝트별 소속 모임, 공지, 제출 서류를 관리한다. |

## 기술 스택

Next.js App Router · TypeScript · oRPC · TanStack Query · Zod · PostgreSQL · SMTP. [의존성](package.json)

### 아키텍처

Next.js에서 화면과 API를 제공하며, 이메일 인증에는 SMTP를 사용합니다. [기술 구조](docs/architecture/overview.md)

## 시작하기

저장소 루트에서 `mise install`과 `mise run setup`을 순서대로 실행합니다. [작업 목록](mise.toml)은 `mise tasks`로 확인하고 기본 검사는 `mise run check`로 실행합니다. 전용 테스트 DB에 마이그레이션을 적용한 뒤 검사합니다.

### 작업 관리

저장소 루트에서 `mise run backlog browser`로 보드를 엽니다. 준비 사항과 작업 등록·공유 방법은 [Backlog.md 작업 관리 안내](backlog/README.md)를 참고하세요.

### 사전 요구사항

[mise.toml](mise.toml)의 Node.js와 [package.json](package.json)의 pnpm, PostgreSQL을 준비합니다. 로컬 데모에는 이름이 `_demo`로 끝나는 별도 DB를 사용합니다.

### 환경 설정

저장소 루트에서 실행합니다. mise 사용 시 먼저 `mise install`을 실행합니다.

```sh
pnpm install --frozen-lockfile
cp -n frontend/.env.example frontend/.env.local
```

`frontend/.env.local`에 데모 DB의 `DATABASE_URL`, `APP_ORIGIN=http://127.0.0.1:3000`, 32자 이상의 `AUTH_SECRET`과 `DEMO_LOGIN=true`를 설정합니다.

### 설치 및 실행

저장소 루트에서 아래 명령으로 합성 계정과 예시 모임을 준비합니다. `demo:setup`은 마이그레이션도 실행합니다.

```sh
pnpm run demo:setup
WATCHPACK_POLLING=true pnpm run dev --hostname 127.0.0.1 --webpack
```

[로그인 화면](http://127.0.0.1:3000)에서 데모 계정을 선택합니다. 실제 가입은 [출시 조건](docs/features/common.md#출시-조건)을 충족한 뒤에 열립니다.

## 사용 방법

학생 계정으로 화면에 표시된 인증번호를 입력합니다. 모임을 선택해 참여자 모두가 가능한 교시를 확인하고 일정을 조율합니다. [담당자 시연과 AI 설정](docs/development/setup.md#로컬-로그인-데모)

## 테스트

`DATABASE_URL`을 데모와 분리한 테스트 DB로 지정하고 마이그레이션합니다.

```sh
pnpm run db:migrate
pnpm run lint && pnpm run format:check && pnpm run typecheck
pnpm test && pnpm run build
```

[검증 결과](docs/development/verification.md) · [CI](.github/workflows/ci.yml) · [보안 검사](.github/workflows/security.yml)

## 관련 문서

<!-- doc-standard:start — check_docs.py --sync로 동기화한다. 이 구간은 직접 고치지 않는다. -->
[프로젝트 문서 목차](docs/README.md)에서 설계, 개발과 검증, 기능, API, 설계 결정, 운영 자료를 찾을 수 있다.
<!-- doc-standard:end -->

[작업 지침](AGENTS.md) · [일반 개발 환경](docs/development/setup.md) · [API 호출](docs/api/README.md#orpc-절차) · [운영](docs/operations/README.md) · [출시 전 점검](docs/architecture/overview.md#남은-작업과-리스크)

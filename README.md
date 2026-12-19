# 모잇 (Moit)

## 소개

모잇은 같은 학교 재학생이 관심사와 가능한 시간을 바탕으로 소규모 모임을 여는 모바일 웹 서비스입니다.

[시작하기](#시작하기) · [사용 방법](#사용-방법) · [테스트](#테스트) · [관련 문서](#관련-문서)

### 핵심 기능

학생은 모임 일정을 조율하고, 대학 담당자는 주관 모임의 공지와 제출 서류를 관리합니다.

![모잇 핵심 기능](docs/features/assets/key-features.svg)

### 주요 화면

로컬 데모의 합성 계정과 데이터를 모바일 뷰로 촬영했다(이미지를 클릭하면 원본이 열린다).

| 학생 홈 | 모임 찾기 | 함께 가능한 시간 | 대학 담당자 프로젝트 관리 |
| --- | --- | --- | --- |
| [![학생 홈에서 가능 시간과 참여 모임 확인](docs/features/assets/student-home.png)](docs/features/assets/student-home.png) | [![유형별 열린 모임 탐색](docs/features/assets/meeting-discovery.png)](docs/features/assets/meeting-discovery.png) | [![참여자 모두 가능한 교시를 표시한 시간표](docs/features/assets/meeting-coordination.png)](docs/features/assets/meeting-coordination.png) | [![주관 프로젝트의 소속 모임과 공지 관리](docs/features/assets/institution-projects.png)](docs/features/assets/institution-projects.png) |
| 가능 시간, 참여 모임, 배정 활동을 확인한다. | 모각공·커피챗·런치챗·회고 모임을 찾아 참여한다. | 참여자 전원이 가능한 교시를 확인하고 조율한다. | 프로젝트별 소속 모임, 공지, 제출 서류를 관리한다. |

## 기술 스택

Next.js App Router · TypeScript · tRPC · TanStack Query · Zod · PostgreSQL · SMTP. [의존성](package.json)

### 아키텍처

Next.js에서 화면과 API를 제공하며, 이메일 인증에는 SMTP를 사용합니다. [설계 문서](docs/architecture/01-architecture.md) · [구조도](docs/architecture/assets/architecture.svg)

## 시작하기

저장소 루트에서 `mise install`과 `mise run setup`을 순서대로 실행합니다. [작업 목록](mise.toml)은 `mise tasks`로 확인하고 기본 검사는 `mise run check`로 실행합니다. 전용 테스트 DB에 마이그레이션을 적용한 뒤 검사합니다.

### 작업 관리

저장소 루트에서 `mise run backlog browser`로 보드를 엽니다. 준비 사항과 작업 등록·공유 방법은 [Backlog.md 작업 관리 안내](backlog/README.md)를 참고하세요.

### 사전 요구사항

[mise.toml](mise.toml)의 Node.js와 [package.json](package.json)의 pnpm, PostgreSQL을 준비합니다. 프런트엔드 개발·빌드·테스트에는 Rust stable과 `rustup target add wasm32-unknown-unknown`으로 설치한 대상이 필요합니다. 로컬 데모에는 이름이 `_demo`로 끝나는 별도 DB를 사용합니다.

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

[로그인 화면](http://127.0.0.1:3000)에서 데모 계정을 선택합니다. 실제 가입은 [출시 조건](docs/features/01-common.md#출시-조건)을 충족한 뒤에 열립니다.

## 사용 방법

학생 계정으로 화면에 표시된 인증번호를 입력합니다. 모임을 선택해 참여자 모두가 가능한 교시를 확인하고 일정을 조율합니다. [담당자 시연과 AI 설정](docs/development/setup.md#로컬-로그인-데모)

## 테스트

`DATABASE_URL`을 데모와 분리한 테스트 DB로 지정하고 마이그레이션합니다.

```sh
pnpm run db:migrate
pnpm run lint && pnpm run format:check && pnpm run typecheck
pnpm test && pnpm run build
```

[검증 결과](docs/development/01-verification.md) · [CI](.github/workflows/ci.yml)

## 관련 문서

<!-- doc-standard:start — check_docs.py --sync로 동기화한다. 이 구간은 직접 고치지 않는다. -->
[프로젝트 문서 목차](docs/README.md)에서 설계, 개발과 검증, 기능, API, 설계 결정, 운영 자료를 찾을 수 있다.
<!-- doc-standard:end -->

[작업 지침](AGENTS.md) · [일반 개발 환경](docs/development/setup.md) · [API 호출](docs/api/README.md#trpc-절차) · [운영](docs/operations/README.md) · [출시 전 점검](docs/architecture/01-architecture.md#남은-작업과-리스크)

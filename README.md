# 모잇 (Moit)

## 소개

모잇은 같은 학교 재학생이 관심 주제와 가능 시간에 맞춰 소규모 모임을 여는 모바일 웹 서비스이며, 대학 담당자를 위한 주관 모임 관리와 기관 시연 기능을 함께 제공한다. 운영 연결과 출시 대기 항목은 [남은 작업과 리스크](docs/03-tech/01-architecture.md#남은-작업과-리스크)에서 관리한다.

![모잇 핵심 기능](docs/assets/key-features.svg)

### 주요 화면

로컬 데모의 합성 계정과 데이터를 모바일 뷰로 촬영했다(이미지를 클릭하면 원본이 열린다).

| 학생 홈 | 모임 찾기 | 함께 가능한 시간 | 대학 담당자 프로젝트 관리 |
| --- | --- | --- | --- |
| [![학생 홈에서 가능 시간과 참여 모임 확인](docs/assets/student-home.png)](docs/assets/student-home.png) | [![유형별 열린 모임 탐색](docs/assets/meeting-discovery.png)](docs/assets/meeting-discovery.png) | [![참여자 모두 가능한 교시를 표시한 시간표](docs/assets/meeting-coordination.png)](docs/assets/meeting-coordination.png) | [![주관 프로젝트의 소속 모임과 공지 관리](docs/assets/institution-projects.png)](docs/assets/institution-projects.png) |
| 가능 시간, 참여 모임, 배정 활동을 확인한다. | 모각공·커피챗·런치챗·회고 모임을 찾아 참여한다. | 참여자 전원이 가능한 교시를 확인하고 조율한다. | 프로젝트별 소속 모임, 공지, 제출 서류를 관리한다. |

## 기술 스택

프런트엔드와 API 진입점은 Next.js App Router와 TypeScript로 구성하고, 데이터 저장은 PostgreSQL, 이메일 인증 발송은 SMTP를 사용한다. 상세 계층 구조는 [기술 구조](docs/03-tech/01-architecture.md)를 따른다.

![모잇 시스템 아키텍처](docs/assets/architecture.svg)

## 시작하기

[package.json](package.json)의 `engines` 조건을 만족하는 Node.js와 PostgreSQL을 준비한 뒤 저장소 루트에서 실행한다(기본 주소 `http://localhost:3000`).

```sh
npm ci
cp frontend/.env.example frontend/.env.local
# DB 연결, 32자 이상 AUTH_SECRET, APP_ORIGIN 설정
npm run db:migrate
npm run dev
```

환경 변수는 [설정 예시](frontend/.env.example)를 따르며, 로컬 개발에서 메일을 파일로 수신하려면 `TEST_MAIL_DIR`을 설정한다. 실제 가입은 [출시 조건](docs/01-func/01-common.md#출시-조건)을 충족하기 전까지 차단한다.

## 사용 방법

### 로컬 로그인 데모

이름이 `_demo`로 끝나는 로컬 PostgreSQL 데이터베이스를 만들고 `frontend/.env.local`에 해당 `DATABASE_URL`, `APP_ORIGIN=http://127.0.0.1:3000`, 32자 이상 `AUTH_SECRET`, `DEMO_LOGIN=true`를 설정한다.

```sh
npm run demo:setup
WATCHPACK_POLLING=true npm run dev -- --hostname 127.0.0.1 --webpack
```

- 로그인 화면에서 합성 학생·담당자 계정을 선택하고 화면에 표시되는 인증번호로 로그인한다([합성 계정 로그인 정책](docs/01-func/01-common.md#합성-계정-로그인-데모) · [배포 가이드](docs/05-ops/01-deploy.md)).
- `demo:setup`은 합성 가능 시간, 자율 모임, 템플릿별 주관 프로젝트·공지·서류를 생성한다. 학생 1과 학생 3으로 대안 시간 수락·거절을, 담당자로 보고서와 지출 없는 사용 내역서의 제출 완료 상태를 확인할 수 있다. 명령을 다시 실행하면 기존 활동과 사용자 입력을 보존한 채 누락된 `[데모]` 예시만 보충한다.
- 개발 서버를 시작하는 터미널에 `RUNYOUR_API_KEY`를 설정하면 참여 중인 모임 상세에서 AI 대화 질문과 회고 초안을 시험할 수 있다([AI 작성 지원](docs/01-func/02-student.md#ai-작성-지원)).

### 학생

학생은 `학교 이메일 로그인 → 프로필 가능 시간 등록 → 모임 찾기·열기 → 모임 관리` 순서로 이용한다([학생 메뉴](docs/01-func/02-student.md#내비게이션프로필) · [시간표·이미지 불러오기](docs/01-func/02-student.md#시간표이미지-불러오기) · [서류 제출·열람](docs/01-func/03-institution.md#서류-제출열람)).

### 대학 담당자

담당자는 [계정 유형 관리](docs/05-ops/02-operations.md#계정-유형-관리)에서 역할을 지정받은 뒤 다시 로그인해 `프로젝트 생성 → 모임 등록 → 공지 작성 → 제출 자료 확인` 순서로 이용한다([기관 메뉴](docs/01-func/03-institution.md#내비게이션프로필) · [대학 주관 모임 정책](docs/01-func/03-institution.md#대학-주관-모임제출-서류) · [주관 모임 디자인](docs/02-uxui/01-design.md#대학-주관-모임)).

### API

API 기본 경로는 `/api/v1`이며 [REST API 계약](docs/03-tech/01-architecture.md#rest-api-계약), [HTTP 어댑터](backend/adapters/http/api.ts), [Scalar 문서](http://localhost:3000/docs)에서 상세 스펙을 확인한다.

- 같은 주소의 앱에서 로그인한 브라우저로 `/docs`를 열고 **Test Request**로 호출한다. 요청 예시의 ID·날짜·이메일은 테스트 데이터 값으로 바꾸며, 공개 설정과 학기·장소 ID는 `GET /configuration`에서 조회한다.
- 상태를 변경하는 요청을 보내기 전에는 `GET /auth/csrf`가 반환한 `csrfToken`을 `X-CSRF-Token` 헤더에 넣는다. 로그인하거나 계정을 전환하면 토큰을 다시 조회한다.
- 일반 모임 조율 요청은 상세 응답의 `Meeting-Version` 헤더를, 주관 모임 일정 변경 요청은 상세 JSON의 `data.etag`를 `If-Match` 헤더에 넣는다.

## 테스트

별도 테스트 데이터베이스를 `DATABASE_URL`에 지정하고 마이그레이션한 뒤 아래 명령을 실행한다([검증 전략](docs/04-test/01-verification.md#검증-전략) · [package.json](package.json) · [CI 워크플로](.github/workflows/ci.yml)).

```sh
npm run typecheck
npm test
npm run build
```

## 관련 문서

- [작업 지침](AGENTS.md): 작업 순서와 문서 관리 규칙을 정의한다.

### 문서 분류 기준

<!-- doc-standard:start — doc-standard에서 동기화한다. 이 구간은 직접 고치지 않는다. -->
| 위치 | 담는 내용 |
| --- | --- |
| [`docs/01-func/`](docs/01-func/README.md) | 범위, 역할별 기능, 업무 정책, 완료 기준 |
| [`docs/02-uxui/`](docs/02-uxui/01-design.md) | 화면 배치·조작·디자인 기준·시각 자산 |
| [`docs/03-tech/`](docs/03-tech/01-architecture.md) | 아키텍처, 소스 구조, 데이터 모델, REST/IPC 계약 |
| [`docs/04-test/`](docs/04-test/01-verification.md) | 검증 방법, 판정 기준, 최신 판정과 증거 |
| [`docs/05-ops/`](docs/05-ops/README.md) | 배포·인프라 구성·운영 점검·장애 대응 |
| `docs/` 루트·주제 폴더 | 비명세 자료(과제 안내, 보고서, 발표, 협업 규칙, 자료 수집 기록) |
| 코드 저장소 루트 README | 로컬 설치·실행·테스트 명령 |

API 상세 원본은 OpenAPI·라우터·DTO이며 명세에는 원본 위치와 한계만 적는다. 배포 절차는 `05-ops/`(없으면 기술 명세)에 두고 로컬 실행 명령은 README를 링크한다.
<!-- doc-standard:end -->

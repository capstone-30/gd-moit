# 개발 서버와 데모 계정

## 일반 개발 환경

[mise.toml](../../mise.toml)에 지정한 Node.js와 [package.json](../../package.json)에 지정한 pnpm을 사용한다. mise를 사용한다면 저장소 루트에서 `mise install`로 도구를 설치한다. PostgreSQL을 준비한 뒤 아래 명령을 실행한다(기본 주소 `http://localhost:3000`).

```sh
pnpm install --frozen-lockfile
cp -n frontend/.env.example frontend/.env.local
# DB 연결, 32자 이상 AUTH_SECRET, APP_ORIGIN 설정
pnpm run db:migrate
pnpm run dev
```

환경 변수는 [설정 예시](../../frontend/.env.example)를 따르며, 로컬 개발에서 메일을 파일로 수신하려면 `TEST_MAIL_DIR`을 설정한다. 실제 가입은 [출시 조건](../features/01-common.md#출시-조건)을 충족하기 전까지 차단한다.

## 로컬 로그인 데모

이름이 `_demo`로 끝나는 로컬 PostgreSQL 데이터베이스를 만들고 `frontend/.env.local`에 해당 `DATABASE_URL`, `APP_ORIGIN=http://127.0.0.1:3000`, 32자 이상 `AUTH_SECRET`, `DEMO_LOGIN=true`를 설정한다.

```sh
pnpm run demo:setup
WATCHPACK_POLLING=true pnpm run dev --hostname 127.0.0.1 --webpack
```

- 로그인 화면에서 합성 학생·담당자 계정을 선택하고 화면에 표시되는 인증번호로 로그인한다([합성 계정 로그인 정책](../features/01-common.md#합성-계정-로그인-데모) · [배포 가이드](../operations/01-deploy.md)).
- `demo:setup`은 합성 가능 시간, 자율 모임, 템플릿별 주관 프로젝트·공지·서류를 생성한다. 학생 1과 학생 3으로 대안 시간 수락·거절을, 담당자로 보고서와 지출 없는 사용 내역서의 제출 완료 상태를 확인할 수 있다. 명령을 다시 실행하면 기존 활동과 사용자 입력을 보존한 채 누락된 `[데모]` 예시만 보충한다.
- 개발 서버를 시작하는 터미널에 `RUNYOUR_API_KEY`를 설정하면 참여 중인 모임 상세에서 AI 대화 질문과 회고 초안을 시험할 수 있다([AI 작성 지원](../features/02-student.md#ai-작성-지원)).

## 학생과 대학 담당자

### 학생

학생은 `학교 이메일 로그인 → 프로필 가능 시간 등록 → 모임 찾기·열기 → 모임 관리` 순서로 이용한다([학생 메뉴](../features/02-student.md#내비게이션프로필) · [시간표·이미지 불러오기](../features/02-student.md#시간표이미지-불러오기) · [서류 제출·열람](../features/03-institution.md#서류-제출열람)).

### 대학 담당자

담당자는 [계정 유형 관리](../operations/02-operations.md#계정-유형-관리)에서 역할을 지정받은 뒤 다시 로그인해 `프로젝트 생성 → 모임 등록 → 공지 작성 → 제출 자료 확인` 순서로 이용한다([기관 메뉴](../features/03-institution.md#내비게이션프로필) · [대학 주관 모임 정책](../features/03-institution.md#대학-주관-모임제출-서류) · [주관 모임 디자인](../features/04-design.md#대학-주관-모임)).

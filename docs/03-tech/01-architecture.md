# 기술 구조 및 설계 — 모잇

[기능 명세](../01-func/README.md) · [디자인 기준](../02-uxui/01-design.md) · [테스트 명세](../04-test/01-verification.md) · [운영 명세](../05-ops/README.md) · [README](../../README.md)

## 아키텍처와 경계

- 전체 시스템 구성은 [기술 스택](../../README.md#기술-스택)과 [헥사고날 아키텍처](../assets/hexagonal-architecture.svg)를 따른다.
- 백엔드는 헥사고날 경계를 유지한다. `backend/application`은 `backend/domain`에만 의존하며, 두 계층 모두 어댑터를 직접 참조하지 않고 `backend/composition.ts`에서 포트를 주입받는다([아키텍처 경계 검증](../04-test/01-verification.md#아키텍처-경계-검증)).
- HTTP 계층은 [REST API 계약](#rest-api-계약)을 따른다. 라우트 선언은 요청 실행·응답 직렬화와 분리하고, 프런트엔드 공통 모듈은 데이터 조회·폼 제출·시간표·화면 표현으로 책임을 나눈다. 화면과 서버가 공유하는 계약 타입은 `shared`에서 관리한다.

## 소스 구조

의존성과 실행 스크립트는 루트 [package.json](../../package.json)에서 관리한다.

| 경로 | 책임 |
| --- | --- |
| `frontend/app` | 화면, 입력 상태, Next.js App Router 진입점(`institutions/demo.ts`: ESG 합성 시나리오, `public/posters`: 활동 포스터 원본) |
| `backend/domain`, `backend/application` | 순수 업무 규칙·도메인 오류, 유스케이스와 포트 인터페이스 |
| `backend/adapters`, `backend/composition.ts` | HTTP·PostgreSQL·메일·외부 전달·AI 어댑터와 의존성 조합 |
| `backend/scripts`, `backend/db/migrations`, `deploy` | 운영 CLI, 데이터베이스 마이그레이션, 배포·초기 설정 파일 |
| `shared` | 화면·서버 공통 타입(`account.ts`: 역할별 진입 경로, `hosted-activities.ts`: 주관 활동 템플릿·제출 기본값·포스터 매핑) |

업무 정책은 [기능 명세](../01-func/README.md), 화면 기준은 [디자인 기준](../02-uxui/01-design.md), 배포와 운영 CLI는 [운영 명세](../05-ops/README.md)에서 관리한다.

## 데이터 모델

- **스키마 원본**: PostgreSQL 테이블과 제약의 원본은 [마이그레이션 디렉터리](../../backend/db/migrations)이며 번호 순서대로 누적 적용한다.
- **핵심 도메인 묶음**: 학교·허용 도메인·학기·교시·장소·앱 설정(`app_settings`), 사용자·인증(OTP 챌린지·발송 제한·세션)·학기 가능 시간, 자율 모임(참여·대안 제안·수락·코멘트·신고·차단), 대학 주관 프로젝트·주관 모임(배정·공지·제출 서류), 복원 재적용용 삭제 outbox(`deletion_outbox`)로 나뉜다.
- **트랜잭션과 날짜 경계**: [db.ts](../../backend/adapters/db.ts)는 날짜(`date`) 값을 호스트 시간대로 변환하지 않고 학교 현지 날짜 문자열로 다룬다. 읽기는 `REPEATABLE READ READ ONLY`를 사용하며, 쓰기는 `READ COMMITTED`에서 트랜잭션 단위 자문 잠금과 `users → meetings` 잠금 순서로 정원·조율·탈퇴 경합을 직렬화하고 재시도 가능한 충돌 오류는 최대 3회 재시도한다.

## REST API 계약

### 진입점과 원본

- API 기본 경로는 `/api/v1`이며, Scalar 문서(`/docs`)는 `/openapi.json`에서 경로·상태 코드·요청 예시를 읽는다.
- 권한과 필드 계약의 원본은 [HTTP 라우트](../../backend/adapters/http/routes.ts)와 [입력 검증](../../backend/adapters/http/input.ts)이다. 수동 호출 절차는 [README의 API 안내](../../README.md#api)를 따른다.

### HTTP 규칙과 상태 코드

| 항목 | 계약 |
| --- | --- |
| 자원·메서드 | 자원 중심 URL을 사용하며 `GET`·`HEAD` 조회, `POST` 생성·처리, `PUT` 전체 교체(멱등), `PATCH` 부분 수정, `DELETE` 무본문 삭제(멱등)를 따른다. |
| 상태 코드 | 생성 `201`(+`Location`), 비동기 처리 `202`, 무본문 성공 `204`, 문법 오류 `400`, 미디어 타입 오류 `415`, `If-Match` 누락 `428`, 조건 불일치 `412`를 반환한다. |
| 공통 헤더 | `Link`(자신·다음 페이지·일괄 생성의 `item` 관계), `OPTIONS`/`Allow`, `HEAD`, 개인정보 응답의 `Cache-Control: no-store`를 제공한다. |

### 동시성 제어와 다음 동작

- `Location` 헤더는 새로 생성한 자원을 가리킨다. 일괄 생성 응답은 첫 자원을 `Location`에 두고 전체 자원은 `Link`의 `item` 관계로 제공한다.
- 모임 상세 응답은 본문 기반의 강한 `ETag`를 생성하며, `If-None-Match`가 일치하면 `GET`과 `HEAD` 모두 `304`를 반환한다.
- 일반 모임 일정 조율은 `Meeting-Version` 헤더로 동시성 토큰을 제공하고 변경 요청의 `If-Match`로 검증한다. 주관 모임 일정 변경은 상세 JSON의 `data.etag`를 사용하며, 서류 수정은 선행 제출이 있을 때만 동시성 토큰을 요구한다.
- 일반 모임과 주관 모임 상세 응답은 현재 로그인 사용자의 역할·참여·일정 상태에 맞춰 실행 가능한 요청 URL과 메서드를 `actions` 필드에 담아 제공한다. 화면은 이 동작 목록을 사용해 참여·조율·코멘트·권한 위임·서류 제출을 호출하며, 서버는 모든 변경 요청에서 권한과 상태를 다시 검증한다.

### 인증·응답·오류 형식

- 인증은 `moit_session` 쿠키로 처리하고 변경 요청에는 `GET /api/v1/auth/csrf`에서 받은 `X-CSRF-Token` 헤더를 요구한다. 역할별 권한은 [인증·접근 권한](../01-func/01-common.md#인증접근-권한)을 따르며 업무 요청은 자원 ID, 입력, `ETag` 조건만으로 처리한다.
- JSON 성공 응답은 `{data, nextCursor?, actions?}`, CSRF 조회 응답은 `{csrfToken}` 형식을 따른다.
- JSON 오류 응답은 `{error: {code, message, requestId, row?}}` 형식이며 허용되지 않은 쿼리 파라미터는 거부한다. 일괄 등록 오류의 `row`는 1부터 시작하는 행 번호이며, 오류 응답에는 이메일과 계정 정보를 포함하지 않는다.
- OTP 검증 실패는 모두 `401`을 반환하되 오입력(`OTP_INVALID`), 만료(`OTP_EXPIRED`), 5회 오입력 폐기·재사용 불가(`OTP_DISCARDED`) 코드를 구분한다.

## AI 작성 지원 연동

- 로컬 합성 데모 환경에서만 `RUNYOUR_API_KEY`로 Runyour AI의 `POST /v1/chat/completions` 엔드포인트를 호출한다. 학교 키를 사용해 `anthropic/claude-haiku-5-5` 모델과 텍스트 응답 형식을 확인했다.
- 서버는 참여 권한과 입력(이메일 포함 여부 등)을 검증하고 데이터베이스 읽기 트랜잭션을 종료한 뒤 외부 API를 호출한다.
- 데모 서버 프로세스마다 분당 최대 10회 호출을 허용하며, 외부 오류와 호출 한도 도달 상태는 학생에게 안내한다.

## 남은 작업과 리스크

프로젝트 기간은 `2026-09-28~2026-12-28`이며 일정과 우선순위는 [GitHub Project](https://github.com/orgs/capstone-30/projects/1)에서 관리한다.

| 항목 | 현재 상태와 대기 이유 | 재개 조건과 다음 작업 |
| --- | --- | --- |
| 실제 학생 대상 AI 작성 지원 | 현재 로컬 합성 데모에만 적용돼 있다. 학교 크레딧 단가·유효기간과 외부 입력의 보관·학습·처리 국가가 아직 확인되지 않았다. | 계약·처리 조건을 확인한 뒤 전송 고지와 운영 호출 한도를 정하고 실제 계정 제공 여부를 결정한다. |
| 운영 인프라 연결과 CD 검증 | AWS 서버·SMTP·삭제/감사 저장소·경보 수신부 접속 정보가 확정되지 않았으며, CD 파이프라인은 실제 운영 AWS 환경에서 전체 검증을 마치지 못했다. | 접속 정보를 확보한 뒤 배포 템플릿과 [CD 스택](../05-ops/01-deploy.md#cd-최초-설정)을 설치하고 삭제·복구·메일 수신·배포·롤백을 검증한다. |
| 실제 가입 개방 | [첫 테스트 운영값](../05-ops/02-operations.md#첫-테스트-운영값)은 확정했으나 실제 연락처, 수탁자·국외 이전 정보와 운영 환경 검증이 남아 있다. | 개인정보 고지를 보완하고 [출시 조건](../01-func/01-common.md#출시-조건)을 모두 충족한 뒤 가입을 연다. |
| 사용성 추가 검증 | 19.5:9 모바일 브라우저(`390×845`) 기준 검증을 수행했으나 실기기·화상 키보드·스크린리더와 [이슈 #2](https://github.com/capstone-30/gd-moit/issues/2)의 잔여 항목 확인이 남아 있다. | [화면 검증](../04-test/01-verification.md#화면-검증) 기준에 따라 핵심 흐름과 재현 가능한 항목을 추가 확인한다. |

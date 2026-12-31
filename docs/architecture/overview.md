# 기술 구조 — 모잇

[역할별 요구사항](../features/README.md) · [디자인 기준](../features/design.md) · [검증 기준](../development/verification.md) · [운영 명세](../operations/README.md) · [README](../../README.md)

## 아키텍처와 경계

```mermaid
flowchart LR
    B[학생 · 대학 담당자] --> W[Next.js 화면 및 API]
    W --> M[모임 · 일정 · 서류 유스케이스]
    C[운영 CLI] --> M
    M --> DB[(PostgreSQL)]
    W --> A[학교 이메일 인증]
    A --> S[SMTP]
```

- 전체 시스템 구성은 [기술 스택](../../README.md#기술-스택)과 [헥사고날 아키텍처](assets/hexagonal-architecture.svg)를 따른다.
- 모듈러 모놀리스로 Next.js 서버 하나와 PostgreSQL 하나를 사용한다. 각 모듈은 업무 규칙, 유스케이스와 SQL을 관리한다. 다른 모듈의 기능은 `api.ts`로만 호출한다. [경계 검사](../development/verification.md#아키텍처-경계-검증)가 참조 방향과 저장소 접근을 검사한다.
- [조립 코드](../../backend/composition.ts)는 트랜잭션마다 [저장소](../../backend/adapters/repositories.ts)를 동일한 PostgreSQL 클라이언트로 구성한다. 유스케이스는 조합된 `DB` 타입을 사용하고 모듈 간 호출에도 같은 트랜잭션을 전달한다. 예를 들어 가능 시간 변경은 프로필 저장과 모임 재검증을 함께 처리한다.

| [모듈](../../backend/modules) | 책임 | 참조할 수 있는 모듈 |
| --- | --- | --- |
| `campus` | 학교 설정, 학기, 교시, 장소와 데모 정책 | 없음 |
| `identity` | 이메일 인증, OTP 발송 실패 처리, 세션 | campus |
| `meetings` | 자율 모임, 조율, 댓글, 신고·차단, AI 작성 지원 | campus |
| `hosted` | 주관 프로젝트, 배정, 공지와 제출 서류 | campus |
| `profile` | 프로필, 가능 시간과 탈퇴 | campus, identity, meetings |
| `operations` | 감사, 권한 관리, 보관 기한과 삭제 전달·복원 | meetings, profile, hosted |
| `demo` | 합성 계정·활동 초기화 | campus, identity, meetings, profile, hosted |

- HTTP 계층은 [API 계약](#api-계약)을 따른다. 라우트 선언은 요청 실행·응답 직렬화와 분리하고, 프런트엔드 공통 모듈은 데이터 조회·폼 제출·시간표·화면 표현으로 책임을 나눈다. 화면과 서버가 공유하는 계약 타입은 `shared`에서 관리한다.

## 소스 구조

의존성과 실행 스크립트는 루트 [package.json](../../package.json)에서 관리한다.

| 경로 | 책임 |
| --- | --- |
| `frontend/app` | 화면, 입력 상태, Next.js App Router 진입점(`institutions/demo.ts`: ESG 합성 시나리오, `public/posters`: 활동 포스터 원본) |
| `backend/modules/<기능>/` | 공개 API, 도메인 규칙, 유스케이스와 PostgreSQL 구현 |
| `backend/kernel`, `backend/transaction.ts` | 공통 오류, 페이지 처리, 런타임 계약과 트랜잭션 타입 |
| `backend/adapters`, `backend/composition.ts` | HTTP·PostgreSQL·메일·외부 전달·AI 어댑터와 의존성 조합 |
| `backend/scripts`, `backend/db/migrations`, `deploy` | 운영 CLI, 데이터베이스 마이그레이션, 배포·초기 설정 파일 |
| `shared` | 화면·서버 공통 타입(`account.ts`: 역할별 진입 경로, `hosted-activities.ts`: 주관 활동 템플릿·제출 기본값·포스터 매핑) |

업무 정책은 [역할별 요구사항](../features/README.md), 화면 기준은 [디자인 기준](../features/design.md), 배포와 운영 CLI는 [운영 명세](../operations/README.md)에서 관리한다.

## 데이터 모델

- **스키마 원본**: PostgreSQL 테이블과 제약의 원본은 [마이그레이션 디렉터리](../../backend/db/migrations)이며 번호 순서대로 누적 적용한다.
- **핵심 도메인 묶음**: 학교·허용 도메인·학기·교시·장소·앱 설정(`app_settings`), 사용자·인증(OTP 챌린지·발송 제한·세션)·학기 가능 시간, 자율 모임(참여·대안 제안·수락·코멘트·신고·차단), 대학 주관 프로젝트·주관 모임(배정·공지·제출 서류), 복원 재적용용 삭제 outbox(`deletion_outbox`)로 나뉜다.
- **트랜잭션과 날짜 경계**: [db.ts](../../backend/adapters/db.ts)는 날짜(`date`) 값을 호스트 시간대로 변환하지 않고 학교 현지 날짜 문자열로 다룬다. 읽기는 `REPEATABLE READ READ ONLY`를 사용하며, 쓰기는 `READ COMMITTED`에서 트랜잭션 단위 자문 잠금과 `users → meetings` 잠금 순서로 정원·조율·탈퇴 경합을 직렬화하고 재시도 가능한 충돌 오류는 최대 3회 재시도한다.

## API 계약

웹 화면은 oRPC로 조회와 변경을 요청하고 TanStack Query로 조회 상태를 관리한다. [API 계약](../api/README.md)에서 절차별 권한과 동시성 검사를 확인한다.

## 시간표 이미지 분석

- 브라우저가 캡처를 디코딩해 캔버스에서 RGBA 픽셀을 읽고, TypeScript 분석기([timetable-image.ts](../../frontend/app/components/timetable-image.ts))가 요일 열, 격자, 수업 블록과 교시 겹침을 판정한다. 이미지와 픽셀은 서버로 전송하지 않는다.
- React([timetable-image-import.tsx](../../frontend/app/components/timetable-image-import.tsx))는 미리보기, 적용 취소와 수동 선택을 제공한다.

## 화면 전환과 조회 캐시

- 화면 안 링크는 [공통 링크](../../frontend/app/components/app-link.tsx)(`next/link`)로 클라이언트 전환한다. 레이아웃과 TanStack Query 캐시를 유지하므로 탭을 옮겨도 전체 문서와 공통 조회를 다시 받지 않는다.
- 조회 결과는 마지막 사용 뒤 5분간 보관한다. 화면에 다시 들어오면 보관한 결과를 먼저 표시하고 백그라운드에서 다시 조회한다. 레이아웃은 계정 ID를 키로 `QueryProvider`를 만들며, 로그인·로그아웃·탈퇴는 전체 화면을 다시 불러와 캐시를 비운다.
- 클라이언트 전환에서는 `beforeunload`가 발생하지 않는다. `dirtyGuard` 폼은 공통 이탈 가드에 등록되고, 링크 이동은 `onNavigate`, 뒤로·앞으로 이동은 Navigation API의 `navigate` 이벤트에서 확인한다. Navigation API가 없는 브라우저의 뒤로·앞으로 이동은 확인하지 않는다.
- 오류 화면 복귀 링크, 로그인 유도 링크, 제출 뒤 이동 버튼, 새 탭 링크와 본문 건너뛰기 링크는 일반 `<a>`를 유지한다.
- 활동 포스터 원본(최대 4.7MB)은 `포스터 원본 보기` 링크에서만 내려받는다. 카드와 상세는 `srcset`으로 폭 600px 축소본과 1200px 이하 확대본 WebP 중 화면에 맞는 파일을 고른다.

## AI 작성 지원 연동

- 로컬 합성 데모 환경에서만 `RUNYOUR_API_KEY`로 Runyour AI의 `POST /v1/chat/completions` 엔드포인트를 호출한다. 학교 키를 사용해 `anthropic/claude-haiku-5-5` 모델과 텍스트 응답 형식을 확인했다.
- 서버는 참여 권한과 입력(이메일 포함 여부 등)을 검증하고 데이터베이스 읽기 트랜잭션을 종료한 뒤 외부 API를 호출한다.
- 데모 서버 프로세스마다 분당 최대 10회 호출을 허용하며, 외부 오류와 호출 한도 도달 상태는 학생에게 안내한다.

## 남은 작업과 리스크

프로젝트 기간은 `2026-09-28~2026-12-28`이며 일정과 우선순위는 [Backlog.md](../../backlog/README.md)에서 관리한다.

| 항목 | 현재 상태와 대기 이유 | 재개 조건과 다음 작업 |
| --- | --- | --- |
| 실제 학생 대상 AI 작성 지원 | 현재 로컬 합성 데모에만 적용돼 있다. 학교 크레딧 단가·유효기간과 외부 입력의 보관·학습·처리 국가가 아직 확인되지 않았다. | 계약·처리 조건을 확인한 뒤 전송 고지와 운영 호출 한도를 정하고 실제 계정 제공 여부를 결정한다. |
| 운영 인프라 연결과 CD 검증 | [staging 배포](https://github.com/capstone-30/gd-moit/actions/runs/52065887120)와 공개 화면을 확인했다. 운영 환경의 전체 검증은 남아 있다. | 운영 환경에서 삭제·복구·메일 수신·배포·롤백을 검증한다. |
| 실제 가입 검증 | [배포 환경 확인 결과](../development/verification.md#최신-판정) 학교 이메일 가입이 열려 있다. 실제 메일 수신·고지 내용의 정확성·운영 데이터 보관과 삭제는 미확인이다. | 운영자와 [출시 조건](../features/common.md#출시-조건) 충족 근거를 확인하고 미충족 시 가입을 차단한다. |
| 사용성 추가 검증 | 19.5:9 모바일 브라우저(`390×845`) 기준 검증을 수행했으나 실기기·화상 키보드·스크린리더와 [이슈 #2](https://github.com/capstone-30/gd-moit/issues/2)의 잔여 항목 확인이 남아 있다. | [화면 검증](../development/verification.md#화면-검증) 기준에 따라 핵심 흐름과 재현 가능한 항목을 추가 확인한다. |

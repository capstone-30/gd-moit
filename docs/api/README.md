# API 계약 — 모잇

## oRPC 절차

브라우저는 `GET /api/orpc/<절차 이름>`으로 조회하고 `POST /api/orpc/<절차 이름>`으로 변경한다. 한 요청에 한 절차만 호출한다. 절차 이름의 점은 URL에서 슬래시로 바꾼다(예: `/api/orpc/meetings/detail`). oRPC는 입력을 GET의 `data` 쿼리 매개변수 또는 POST의 JSON 본문에 담고, 응답은 `json` 필드에 담는다. [oRPC 라우터](../../backend/adapters/http/orpc.ts)가 Zod로 입력을 검증한다. 클라이언트는 라우터에서 입출력 타입을 추론한다.

아래 표에서 같은 행의 절차는 첫 항목의 접두사를 공유한다. 예를 들어 `meetings.detail` 옆의 `create`는 `meetings.create`다.

| 절차 | 접근 권한 | 기능 |
| --- | --- | --- |
| `configuration` | 공개 | 학교·학기·장소·가입 설정 |
| `me` | 학생·담당자 | 본인 계정 |
| `availability.history`, `availability.byTerm` | 학생 | 저장한 학기 목록 또는 지정한 `termId`의 가능 시간 |
| `meetings.list` | 학생 | `type`과 `membership`으로 필터링한 자율 모임. `membership=joined`의 첫 페이지에는 같은 필터의 전체 미확정 모임 수(`pendingCount`)를 포함한다. |
| `hostedMeetings.list` | 학생·담당자 | 배정받거나 주관하는 모임. 담당자는 `projectId`로 소유 프로젝트를, `stage`로 [진행 단계](../features/institution.md#진행-단계)를 지정할 수 있다. 학생에게는 요구된 서류를 본인이 모두 제출했는지(`documentsSubmitted`)를, 담당자에게는 제출 인원(`submittedCount`)과 진행 단계(`stage`)를 반환한다. |
| `hostedMeetings.overview` | 담당자 | 본인 주관 모임 전체의 단계별 모임 수, 미제출 참여자 수와 담당자 홈 목록 |
| `auth.csrf`, `auth.issueOtp`, `auth.login`, `auth.logout` | 공개 | CSRF 토큰, 인증번호 발급 결과, 로그인 계정, 로그아웃 |
| `account.update`, `availability.save` | 학생 | 프로필과 학기별 가능 시간 저장 |
| `account.delete` | 학생·담당자 | 탈퇴와 세션 폐기 |
| `meetings.detail`, `create`, `join`, `leave`, `close`, `removeMember`, `transferHost` | 학생 | 자율 모임과 참여자 관리 |
| `meetings.confirm`, `cancelConfirmation`, `propose`, `proposal`, `accept`, `withdraw`, `reject` | 참여 학생 | 일정 확정과 제안 조율 |
| `meetings.comments`, `comment`, `addComment`, `writeDraft` | 참여 학생 | 코멘트와 글쓰기 보조 |
| `safety.blocks`, `block`, `unblock`, `report`, `receipt` | 학생 | 차단 목록·변경과 신고·접수 확인 |
| `projects.list`, `detail`, `create`, `rename`, `delete`, `createMeetings` | 담당자 | 소유 프로젝트 관리와 모임 일괄 등록. `list`와 `detail`은 모임·참여자·미제출 참여자 수와 단계별 모임 수를 함께 반환한다. |
| `projects.notices`, `notice`, `publish`, `updateNotice`, `deleteNotice` | 담당자 | 프로젝트 공지 조회와 관리 |
| `hostedMeetings.detail`, `notices`, `notice` | 학생·담당자 | 주관 모임 상세와 공지 |
| `hostedMeetings.schedule`, `submit`, `leave` | 참여 학생 | 일정 설정, 서류 제출과 나가기 |
| `hostedMeetings.publish`, `close` | 담당자 | 하나 이상의 모임에 공지 발행과 모임 삭제. 홈 안내 공지는 `stage`(`waiting` 또는 `unscheduled`)를 보내며 제출 요구를 설정할 수 없다. 현재 단계의 발송 대상과 다르면 전체 게시를 거부한다(`STATE_CONFLICT`). |
| `hostedMeetings.download` | 담당자·제출자 본인 | 제출 서류 CSV 문자열 |

## 로컬 API 문서와 호출

`mise run dev`로 로컬 서버를 시작하면 [Scalar](http://127.0.0.1:3000/api/reference)에서 절차를 탐색하고 호출할 수 있다. [OpenAPI JSON](http://127.0.0.1:3000/api/reference/openapi.json)의 경로, 메서드와 입력 스키마는 oRPC 라우터에서 생성한다. 출력 형식은 절차에 출력 스키마를 선언한 경우에 명세에 포함된다. Scalar와 `/api/reference` 아래의 모든 API 경로는 개발 모드에서만 제공한다.

- Scalar UI는 jsDelivr에서 버전을 고정한 스크립트를 불러온다. [oRPC OpenAPI Reference 플러그인](https://v1.orpc.dev/docs/openapi/plugins/openapi-reference)
- Scalar는 `/api/reference/<절차 경로>`로 요청을 보낸다. GET은 입력 필드를 쿼리 매개변수로, POST는 입력 객체를 JSON 본문으로 받는다.
- 보호된 절차를 호출하려면 Scalar와 같은 주소의 `/login`에서 먼저 로그인한다. 브라우저가 세션 쿠키를 전송한다.
- POST 전에 Scalar에서 `GET /auth/csrf`를 호출하고 반환된 `csrfToken`을 요청의 `X-CSRF-Token` 헤더에 입력한다. 로그인 후에는 토큰을 다시 조회한다. `APP_ORIGIN`은 Scalar를 연 주소의 출처와 일치해야 한다.

## 목록 페이지

- 담당자 주관 모임 목록은 단계 필터에 따른 홈 순서 또는 프로젝트·모임 이름순으로 페이지를 나눈다. 학생 목록은 등록 최신순이다. 커서는 같은 필터를 쓴 목록에 전달한다.

## 인증과 변경 요청

- [클라이언트](../../frontend/app/components/orpc.tsx)는 변경 직전 `auth.csrf`를 조회해 `X-CSRF-Token`을 보낸다. 로그인 전에는 `moit_preauth`, 로그인 후에는 `moit_session` 쿠키에 토큰을 연결한다. 서버는 요청 출처와 [접근 권한](../features/common.md#인증접근-권한)을 확인한다.
- 자율 모임의 조율·위임에는 상세의 `etag`를, 주관 모임 일정과 기존 서류 수정에는 해당 항목의 `etag`를 `expectedVersion`으로 전달한다. 프로젝트 공지를 수정할 때는 `version`, 삭제할 때는 `expectedVersion`을 보낸다. 현재 버전 하나와 정확히 일치해야 한다. 필수 버전 누락은 428, 불일치는 412로 처리한다.
- 서류 다운로드는 `kind`로 `activity` 또는 `expenses`를 지정한다. 브라우저가 반환값을 CSV 파일로 저장한다.

## 조회와 오류

- 목록은 `limit`(기본 20, 1~50)과 `cursor`를 받아 `{data, nextCursor}`를 반환한다. 서버가 발급한 형식이 아닌 커서는 400(`INVALID_INPUT`)으로 거절한다.
- 응답은 `Cache-Control: no-store`를 사용한다. 오류에는 HTTP 상태, 업무 오류 코드(`data.appCode`), 요청 ID를 제공한다. 일괄 등록 오류는 1부터 시작하는 `row`를, 요청 제한 오류는 `retryAfter`와 `Retry-After` 헤더를 제공한다.
- OTP 검증 실패는 401을 반환한다. 오입력(`OTP_INVALID`), 만료(`OTP_EXPIRED`), 5회 오입력·역할 변경·학교 또는 도메인 불일치로 폐기되거나 이미 사용한 코드(`OTP_DISCARDED`)를 구분한다.

[기술 구조](../architecture/overview.md) · [검증 기준](../development/verification.md)

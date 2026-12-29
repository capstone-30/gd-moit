# 운영 안내 — 모잇

[운영 명세](README.md) · [배포 가이드](deploy.md) · [역할별 요구사항](../features/README.md) · [README](../../README.md)

## 첫 테스트 운영값

| 항목 | 운영값 | 참고 |
| --- | --- | --- |
| 학교·도메인·시간대 | 한국공학대학교 제1캠퍼스, `tukorea.ac.kr`, `Asia/Seoul` | [학교 캠퍼스 안내도](https://autoedu.tukorea.ac.kr/center-intro/location.hs) |
| 모임 장소 | 기술혁신파크(TIP), 중앙도서관, 공학관 E동 | 검증된 캠퍼스 장소 3곳 |
| 학기·교시·종료일 | 2026학년도 2학기(`2026-09-01~2026-12-22`), 평일 1~14교시 학교 공식 시각, 시범 서비스 종료일 `2026-12-28` | [학사일정](https://homepage.tukorea.ac.kr/schdulHaksa/haksa/list.do) · [교시별 강의시간](https://www.tukorea.ac.kr/haksa/2965/subview.do) |
| 선택 프로필 목록 | 학과와 입학 연도 선택 목록은 초기 테스트에서 비워 둔다. | 필요 시 운영 설정으로 추가한다. |
| 개인정보 고지 | 버전 `tukorea-pilot-v1`, 기준 정책은 [개인정보 정책](../features/common.md#개인정보-정책)을 따른다. | [개인정보보호위원회 안내서](https://pipc.go.kr/np/cop/bbs/selectBoardList.do?bbsId=BS217&mCode=G010030000) |

- **초기 설정 적용**: 마이그레이션 직후 비어 있는 운영용 데이터베이스에만 [초기 설정 SQL](../../deploy/sql/tukorea-pilot.sql)을 적용한다. 운영자는 연결 대상을 확인한 뒤 인증서 검증이 적용된 마이그레이션 계정으로 `psql -X -v ON_ERROR_STOP=1 -f deploy/sql/tukorea-pilot.sql`을 실행한다.
- **가입 개방 전 보완**: 운영자는 실제 운영자·책임자 연락처, 수탁자와 위탁 업무, 메일 처리 경로와 국외 이전 여부를 확인해 `app_settings.privacy_notice`의 `operatorContact`, `responsibleContact`, `processors`, `mailRoute`에 반영한 뒤 가입을 연다.

## 계정 유형 관리

대학 담당자 지정과 해제는 대상 계정이 최초 이메일 인증을 마친 뒤, 지정 운영자가 웹 서비스와 자격 증명이 분리된 별도 감사 환경에서 실행한다([로그인·계정 유형](../features/common.md#로그인계정-유형) · [출시 조건](../features/common.md#출시-조건)). 감사 기록 전달이 실패하면 역할 변경을 중단하며, 변경에 성공하면 기존 세션과 미사용 OTP를 함께 폐기하므로 대상 계정은 새 OTP로 로그인해야 한다.

```sh
pnpm run accounts:role <userId> <student|institution> '<reason>'
```

## 삭제·감사·복구

보관 기간과 삭제 대상의 원본 기준은 [개인정보 정책](../features/common.md#개인정보-정책)이다.

### 일일 삭제·저장소

- [서버 설치](deploy.md#서버-설치)의 `moit-retention.timer`가 매일 `pnpm run retention`을 실행해 만료 원본을 삭제하고, 미전달 삭제 목록을 500건 단위로 외부 저장소에 전달한다. 전달이 실패하면 다음 실행에서 재시도한다.
- 삭제 목록과 감사 기록은 서울 리전 S3의 암호화·수명 정책이 적용된 별도 비공개 저장소에 보관하며, 일반 웹 서비스 계정에는 수정·삭제 권한을 주지 않는다.

### 신고 검토

신고 검토는 지정 운영자가 별도 감사 환경에서 실행하며, 감사 기록 저장에 실패하면 상태 변경을 중단한다.

```sh
pnpm run reports:review <reportId> <upheld|dismissed> '<reason>'
```

### 백업 복구

자동 데이터베이스 백업의 목표 복구 지표는 RPO 24시간, RTO 4시간이다. 백업을 복원한 뒤에는 삭제 목록과 미전달 outbox를 병합한 JSON(`entityId`, `deletedAt`) 파일로 `pnpm run db:restore-deletions <file>`과 만료 삭제 작업을 실행하고, 미전달 건이 없을 때만 서비스를 연다.

### 구현 원본

| 작업 | 소스 경로 |
| --- | --- |
| 만료 삭제 | [retention.ts](../../backend/modules/operations/application/retention.ts) |
| 삭제 목록 전달 | [delivery.ts](../../backend/modules/operations/application/delivery.ts) |
| 신고 검토 CLI | [review-report.ts](../../backend/scripts/review-report.ts) |
| 복원 후 삭제 재적용 CLI | [restore-deletions.ts](../../backend/scripts/restore-deletions.ts) |

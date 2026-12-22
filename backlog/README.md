# 모잇 작업 관리

[Backlog.md](https://github.com/MrLesk/Backlog.md)에서 작업 상태와 일정을 관리합니다. 최신 명세는 [문서 목차](../docs/README.md)에서 확인합니다.

## 실행 준비

`mise install`과 `mise run setup`을 순서대로 실행하면 [package.json](../package.json)에 지정된 버전이 설치됩니다. 아래 명령은 저장소 루트에서 실행합니다.

## 작업 찾기

웹 보드, 터미널 보드, 작업 목록 중 원하는 방식으로 확인합니다.

```sh
mise run backlog browser
mise run backlog board
mise run backlog task list --plain --limit 100
mise run backlog task flow --json
```

개발·검증 작업만 보려면 `mise run backlog task list -l SB --plain --limit 100`을 실행합니다.

| 라벨 | 관리 대상 | 기록할 내용 |
| --- | --- | --- |
| DS | 발표와 스터디 일정 | 시작일, 마감일, 활동 결과 |
| PB | 제품 요구사항 | 인수 기준이 있는 명세 링크와 연결 작업 |
| SB | 개발·검증 작업 | 선행 조건, 완료 조건, 검증 결과 |

기존 코드가 같은 일정은 고유한 `TASK-번호`로 구분합니다. 우선순위는 P0부터 P2까지 각각 high, medium, low에 해당합니다.

직접 선행 작업만 `--add-dep TASK-번호`로 등록합니다. 관련 작업과 외부 조건은 설명에 적습니다. 변경 후 `mise run backlog doctor`로 순환을, `task flow`로 차단·누락 관계를 확인합니다.

## 팀 작업 절차

1. 최신 변경을 받은 뒤 기존 작업을 검색합니다. 새 작업은 `mise run backlog task create "작업 제목" -l SB --ac "완료 기준"`으로 등록합니다.
2. 미착수 또는 외부 입력을 기다리는 작업은 `Backlog`에 두고 재개 조건을 기록합니다. 선행 조건이 충족되면 `Ready`, 착수하면 `In progress`, 검토를 요청하면 `In review`로 옮깁니다.
3. 완료 기준을 확인하고 검증 결과를 기록한 뒤 `Done`으로 옮깁니다. 구현 완료와 [실제 가입 출시 조건](../docs/features/common.md#출시-조건)은 별도로 판정합니다.
4. 변경한 작업 파일을 코드와 함께 커밋합니다. 공개 저장소이므로 개인 연락처, 비공개 문서 주소, 접속 정보는 기록하지 않습니다.

## 과거 기록 해석

작업의 구현 기록은 표시된 기준일의 상태입니다. [2026년 10월 14일 CI 결과](https://github.com/capstone-30/gd-moit/actions/runs/38555825618)는 당시 커밋에만 적용됩니다. 현재 상태는 [최신 판정](../docs/development/verification.md#최신-판정)과 [남은 작업](../docs/architecture/overview.md#남은-작업과-리스크)을 대조합니다. 일정이 지난 DS는 활동 결과를 확인한 뒤 상태를 변경합니다.

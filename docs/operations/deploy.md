# 배포 가이드 — 모잇

[운영 명세](README.md) · [운영 안내](operations.md) · [기술 구조](../architecture/overview.md) · [README](../../README.md)

로컬 실행은 [README 시작하기](../../README.md#시작하기), 운영 연결의 대기 조건은 [남은 작업과 리스크](../architecture/overview.md#남은-작업과-리스크), 전체 연결 구성은 [기술 스택](../../README.md#기술-스택)을 따른다.

## 배포 구성

| 영역 | 목표 구성 |
| --- | --- |
| 애플리케이션 서버 | 서울(`ap-northeast-2`) Lightsail Linux IPv4 2GB 단일 인스턴스에 [Node.js 24.24.0](../../mise.toml)과 `systemd`를 구성한다. |
| 데이터베이스 | 암호화 관리형 PostgreSQL 2GB Standard를 사용하며 `public mode`를 끄고 `DATABASE_CA`로 인증서를 검증한다. 마이그레이션은 별도 계정으로 하위 호환 변경부터 적용한다. |
| 메일 발송 | Amazon SES SMTP를 발송 전용 자격 증명으로 연결한다. 465 포트는 TLS로 연결하고 그 외 포트는 STARTTLS가 실패하면 발송을 중단한다. DKIM·SPF·DMARC를 설정한다. |
| 네트워크·프록시 | 고정 IP, DNS, Caddy TLS를 적용해 외부에는 80/443 포트만 개방한다. Caddy는 `X-Real-IP`를 덮어쓰고 요청 접근 로그는 비활성화하며 SSH는 운영자 IP로 제한한다. |

### 보안·환경 분리

- 애플리케이션은 최소 권한 데이터베이스 계정, 매개변수화 SQL, OTP HMAC, 32바이트 세션 토큰 해시, `HttpOnly`/`Secure`/`SameSite=Lax`/`Path=/` 쿠키와 개인정보 `Cache-Control: no-store` 응답을 적용한다.
- [보안 워크플로](../../.github/workflows/security.yml)에서 CodeQL·Gitleaks·Trivy 검사를 실행한다. [Dependabot](../../.github/dependabot.yml)은 보안 업데이트 PR만 생성한다.
- `development`, `staging`(합성 데이터만 사용 후 삭제), `production` 환경을 분리한다. 개인 IAM MFA와 [출시 조건](../features/common.md#출시-조건) 충족 여부를 배포 전에 확인한다.

## 서버 설치

1. [배포 템플릿](../../deploy) 기준으로 `/usr/bin/node`, 로그인 불가 계정 `moit`, 읽기 전용 릴리스 경로 `/opt/moit/releases`와 심볼릭 링크 `/opt/moit/current`, 쓰기 허용 경로 `frontend/.next/cache`를 준비한다. 서버에 `.env.local` 파일은 배포하지 않는다.
2. `/etc/moit`(`root:moit`, `0750`) 아래에 환경 비밀 파일(`0640`, 원본 변수 목록은 [환경 변수 예시](../../frontend/.env.example))을 용도별로 분리해 둔다.

| 파일 | 권한·소유자 | 용도 |
| --- | --- | --- |
| `/etc/moit/app.env` | `root:moit`, `0640` | 런타임 DB·인증·메일·삭제 전달 설정(운영자·감사 자격 증명 제외) |
| `/etc/moit/retention.env` | `root:moit`, `0640` | 일일 삭제 작업용 런타임 DB·삭제 전달 설정 |
| `/etc/moit/alert.curl` | `root:moit`, `0640` | 경보 수신부 `url`과 `header`(서비스명과 오류 코드만 전송) |
| `/etc/moit/migrate.env` | `root:root`, `0600` | CD 또는 수동 마이그레이션 전용 DB 자격 증명 |

3. Caddy에 `APP_HOST`와 [Caddyfile](../../deploy/Caddyfile)(`/etc/caddy/Caddyfile`)을 적용하고 `APP_ORIGIN=https://<APP_HOST>`를 설정한다.
4. 데이터베이스 마이그레이션을 적용한다. [회고 저장소 이전](../../backend/db/migrations/011_reflections_to_comments.sql)처럼 앱 정지가 필요한 마이그레이션은 서비스를 멈춘 상태에서 적용하며 이전 버전으로 되돌릴 수 없다.
5. [systemd 유닛 파일](../../deploy/systemd)을 `/etc/systemd/system`에 설치하고 검증·활성화한다.

```sh
sudo systemd-analyze verify /etc/systemd/system/moit*.service /etc/systemd/system/moit-retention.timer
sudo caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
sudo systemctl daemon-reload
sudo systemctl enable --now moit.service moit-retention.timer
sudo systemctl reload caddy
sudo systemctl start moit-retention.service
sudo systemctl start moit-alert@deployment-check.service
sudo systemctl list-timers moit-retention.timer
```

## 지속 배포(CD)

- CI와 CD의 빌드 작업은 로컬 개발과 같은 [Node.js 버전 설정](../../mise.toml)을 사용한다.
- CI가 통과하면 [CD 워크플로](../../.github/workflows/cd.yml)가 빌드 산출물을 패키징하고, [배포 단계](../../.github/workflows/deploy.yml)가 OIDC 역할로 S3에 업로드한 뒤 SSM 문서로 서버의 [배포 스크립트](../../deploy/scripts/deploy.sh)를 실행한다(SSH 미사용).
- `main` 브랜치 푸시는 저장소 변수 `STAGING_ENABLED=true`일 때만 `staging`에 자동 배포한다. `production` 배포는 `workflow_dispatch` 수동 실행과 GitHub Environment 승인을 통해서만 수행한다.
- 서버의 `deploy.sh`는 `체크섬 검증 → releases/<sha> 해제 → 마이그레이션(/etc/moit/migrate.env) → current 원자적 전환·재시작 → 헬스 체크` 순서로 실행한다. 헬스 체크에 실패하면 직전 릴리스로 자동 복구하되 데이터베이스 변경은 되돌리지 않으므로 하위 호환 마이그레이션만 자동 배포한다.

### CD 최초 설정

1. 환경마다 [CD 스택](../../deploy/aws/cd-stack.yml)을 배포한다. 같은 AWS 계정에 두 번째 스택을 만들 때는 `CreateOidcProvider=false`를 지정한다.

   ```sh
   aws cloudformation deploy --stack-name moit-production-cd --template-file deploy/aws/cd-stack.yml \
     --capabilities CAPABILITY_NAMED_IAM --parameter-overrides EnvironmentName=production
   ```

2. 서버에 SSM Agent를 설치하고 스택 출력 `NodeRoleName`으로 하이브리드 활성화(`aws ssm create-activation --registration-limit 1`)를 발급해 등록한다. 등록된 노드(`mi-…`)에는 `aws ssm add-tags-to-resource --resource-type ManagedInstance`로 `moit-environment=<환경>` 태그를 붙인다.
3. 서버에 `deploy.sh`를 `/opt/moit/bin/deploy.sh`(`root:root`, `0750`)로 설치하고 `/etc/moit/migrate.env`(`root:root`, `0600`)를 준비한다. 앱 릴리스는 서버에 설치된 스크립트를 교체하지 않는다. 롤백 대상까지 oRPC를 지원하면 최신 스크립트로 교체한다(curl 7.71 이상). `MOIT_HEALTH_URL`을 따로 지정했다면 `/api/orpc/configuration`을 사용한다. 직전 릴리스가 tRPC라면 전환 중에는 양쪽 모두 지원하는 `/api/trpc/configuration`으로 검사한다. 이 경로는 설정 조회의 HTTP 상태 확인용이며 새 릴리스의 응답 형식은 oRPC다.
4. GitHub Environment(`staging`, `production`)에 변수 `AWS_REGION`, `AWS_DEPLOY_ROLE_ARN`, `ARTIFACT_BUCKET`, `SSM_DOCUMENT`, `SSM_INSTANCE_ID`, `APP_URL`을 등록하고, `production`에는 필수 승인자를 지정한다.
5. 앱 정지가 필요한 마이그레이션([회고 저장소 이전](../../backend/db/migrations/011_reflections_to_comments.sql) 등)이 포함된 릴리스는 자동 배포하지 않는다. [서버 설치](#서버-설치) 절차대로 서비스를 멈추고 수동 적용한 뒤 `migrate=false` 옵션으로 배포한다.

### 배포 확인·장애 대응

- 서비스가 재시작 한도에 도달하거나 일일 삭제 작업이 실패하면 경보를 전송한다. 서비스와 삭제 작업 로그는 보관 기한이 적용된 `journalctl -u moit -u moit-retention`으로 확인한다.
- 인증 메일 발송 실패는 `MAIL_UNAVAILABLE`로 기록하고 SMTP 오류 분류가 있으면 `MAIL_UNAVAILABLE_EAUTH`(인증 실패)처럼 뒤에 붙인다. 이 기록은 경보를 전송하지 않으므로 로그인 장애가 접수되면 먼저 확인한다.
- 배포 직후에는 `/api/orpc/configuration`의 HTTPS 응답과 가입 차단 상태를 확인한다. 문제가 발생하면 `/opt/moit/current`를 직전 호환 릴리스로 되돌려 재시작하며, [서버 설치](#서버-설치)에 명시된 롤백 제한을 준수한다.

## 스테이징 합성 계정 시연

1. 이름이 `_demo`로 끝나는 빈 스테이징 전용 DB와 별도 자격 증명을 준비한다. `/etc/moit/app.env`, `/etc/moit/migrate.env`, `/etc/moit/retention.env`의 DB 연결 대상을 모두 이 DB로 맞춘다. 앱과 일일 삭제 환경에서 `MOIT_ENV=staging`, `DEMO_LOGIN=true`, HTTPS `APP_ORIGIN`을 설정한다. 앱은 스테이징 전용 `AUTH_SECRET`을 사용한다. 스테이징 데모는 메일, 삭제 목록, AI 입력을 외부로 전송하지 않는다.
2. 스테이징에 릴리스를 배포해 마이그레이션을 적용한다. 배포 후 앱 환경을 읽는 일회성 서비스로 합성 계정과 데이터를 채운다.

   ```sh
   sudo systemd-run --quiet --wait --pipe --collect \
     -p User=moit -p Group=moit -p WorkingDirectory=/opt/moit/current \
     -p EnvironmentFile=/etc/moit/app.env -p Environment=NODE_ENV=production \
     /usr/bin/node --conditions=react-server --import tsx backend/scripts/demo.ts --seed-only
   ```

3. `/api/orpc/configuration` 응답의 `json`에서 `registrationAvailable`이 참이고 `demoAccounts`가 4개인지 확인한다. `/login`에서 학생·담당자 각각 화면에 표시된 OTP로 로그인해 역할별 홈을 확인한다.
4. 실제 학교 이메일 인증은 별도 운영 환경에서 연다. 앱의 `DEMO_LOGIN=false`와 운영 전용 DB·인증 비밀을 사용한다. [첫 테스트 초기 설정과 실제 고지](operations.md#첫-테스트-운영값)를 적용하고, [출시 조건](../features/common.md#출시-조건)과 OTP 메일 수신을 검증한 뒤 가입을 연다. 시연 종료 후 스테이징 합성 데이터를 폐기한다.

gitleaks_image := "ghcr.io/gitleaks/gitleaks:v8.30.1"
mock_api := "mock-api"
dev_app := "app-dev"

default:
    @just --list

# 루트 yarn workspace(도구, app, ui)를 yarn.lock 그대로 설치하고, 앱의 .env가 없으면 예시에서 만듦
install:
    yarn install --frozen-lockfile --ignore-scripts
    [ -f app/.env ] || cp app/.env.example app/.env

# e2e가 쓰는 브라우저 설치 (Chromium, 한 번만)
install-browsers:
    cd app && yarn playwright install chromium

# 흉내 API 서버를 백그라운드로 시작 (포트 8080, 이미 떠 있으면 그대로 둠, commands.up)
up:
    #!/usr/bin/env bash
    set -euo pipefail
    cd app
    [ -f .env ] || cp .env.example-e2e .env
    yarn -s pm2 describe {{mock_api}} > /dev/null 2>&1 || yarn -s pm2 start "yarn run-mock-server" --name {{mock_api}}
    for attempt in $(seq 1 30); do
      curl -sS -o /dev/null http://127.0.0.1:8080/ 2> /dev/null && exit 0
      sleep 1
    done
    echo "the mock API server did not answer on port 8080; see: cd app && yarn pm2 logs {{mock_api}}" >&2
    exit 1

# up과 demo가 시작한 프로세스 중지
down:
    cd app && { yarn -s pm2 delete {{mock_api}} {{dev_app}} > /dev/null 2>&1 || true; }

# 전체 정적 검사: ESLint(Prettier 포함), 타입, 코드 규칙 (파일 수정 없음, commands.check)
lint: && code-rules
    cd ui && yarn -s lint
    cd ui && yarn -s check-types
    cd app && yarn -s lint
    cd app && yarn -s check-types

# ESLint가 고칠 수 있는 문제와 Prettier 서식을 적용 (commands.format)
format:
    cd ui && yarn -s lint --fix
    cd app && yarn -s lint --fix

# 바뀐 패키지만 빠르게: ESLint, 타입, 코드 규칙 (agentStop hook, slice 2/4/6/7단계, commands.fast_check)
quick-check:
    bash scripts/agent-hooks/quick-check.sh

# 구현 코드에 주석 없음, 테스트 지원 코드 경계, 쓰이지 않는 코드, unit ≥ integration ≥ e2e
code-rules:
    node .harness/bin/code-rules.mjs

# 앱의 Vitest 테스트를 한 번 실행 (watch 아님)
test-app:
    cd app && yarn -s vitest run

# UI 컴포넌트 패키지의 Vitest 테스트를 한 번 실행
test-ui:
    cd ui && yarn -s vitest run

# 하네스 스크립트의 테스트
test-scripts:
    node --test 'scripts/*.test.mjs'

# 모든 패키지의 단위·통합 테스트, e2e 제외 (commands.test)
test: test-ui test-app test-scripts

# 테스트 파일 하나만 실행: 경로로 Vitest, Playwright, node:test를 고름 (commands.test_one)
test-one file:
    #!/usr/bin/env bash
    set -euo pipefail
    case {{ quote(file) }} in
      app/e2e/*) just up && cd app && PW_TEST_HTML_REPORT_OPEN=never yarn -s playwright test --reporter=list,html {{ quote(trim_start_match(file, "app/")) }} ;;
      app/*) cd app && yarn -s vitest run {{ quote(trim_start_match(file, "app/")) }} ;;
      ui/*) cd ui && yarn -s vitest run {{ quote(trim_start_match(file, "ui/")) }} ;;
      *) node --test {{ quote(file) }} ;;
    esac

# 인수 검사: 흉내 API 서버를 띄우고, 개발 서버로 연 앱을 Playwright가 실제 브라우저로 걸음 (commands.accept)
accept: up
    cd app && PW_TEST_HTML_REPORT_OPEN=never yarn -s playwright test --reporter=list,html

# 사람이 써 볼 수 있게 흉내 API 서버와 앱을 백그라운드로 실행하고 여는 방법 출력 (commands.demo, 중지는 down)
demo: up
    #!/usr/bin/env bash
    set -euo pipefail
    cd app
    yarn -s pm2 describe {{dev_app}} > /dev/null 2>&1 || yarn -s pm2 start "yarn dev --port 3000" --name {{dev_app}}
    curl -fsS -o /dev/null --retry 30 --retry-delay 2 --retry-all-errors http://127.0.0.1:3000/
    if [ -n "${CODESPACE_NAME:-}" ]; then
      echo "On your machine: gh codespace ports forward 3000:3000 8080:8080 -c $CODESPACE_NAME, then open http://localhost:3000"
    else
      echo "Open http://localhost:3000 and register a user (the first user of a team is its admin)"
    fi

# UI 컴포넌트 카탈로그를 Storybook으로 띄움 (포트 6006)
storybook:
    cd ui && yarn -s storybook

# Storybook을 정적 사이트로 빌드 (ui/storybook-static, 모든 스토리가 렌더되는지 확인)
build-storybook:
    cd ui && yarn -s build-storybook --quiet

# 작업 트리의 비밀값 검사 (gitleaks, commands.secrets)
secrets:
    docker run --rm -v "{{justfile_directory()}}:/repo" {{gitleaks_image}} dir /repo --config /repo/.gitleaks.toml --redact

# base 이후 바뀐 파일만 mutation 테스트 (slice 8단계에서 한 번, commands.mutation)
mutation-changed base="origin/main":
    node scripts/mutation.mjs --base {{base}}

# app과 ui 패키지 전체를 floor 기준으로 mutation 테스트 (야간 또는 필요할 때)
mutation:
    node scripts/mutation.mjs --full

# 관행 목록, stack pack, 예시 명세, 레퍼런스 릴리스와 하네스 스크립트 검사
harness-check: test-scripts
    node scripts/check-manifest.mjs
    for dir in specs/*/; do node .harness/bin/slice.mjs plan "${dir%/}"; done
    node .harness/bin/slice.mjs check --all
    python3 scripts/check-reference.py

# PR 전에 한 번: 비밀값, 정적 검사, 하네스 검사
pre-commit: secrets lint harness-check

# Slice 상태 CLI (slice-pipeline). 예: just slice status specs/002-feature
slice *args:
    node .harness/bin/slice.mjs {{args}}

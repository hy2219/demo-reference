# demo-reference

**harness-kit 플러그인이 고르는 Next.js 레퍼런스입니다.** 에이전트는 이 저장소의 코드와 테스트를 읽고, 같은 구조로 자기 프로젝트를 새로 씁니다.

`app/`은 팀이 토론을 올리고 댓글을 다는 Next.js App Router 앱이고, 앱이 부르는 API는 흉내 API 서버가 대신합니다.
화면 부품(버튼, 입력, 여러 줄 입력, 폼, 대화상자, 표 …)과 디자인 토큰은 별도 패키지 `ui/`(`@repo/ui`)에 있고, 앱은 그것을 가져다 쓰기만 합니다. `just storybook`으로 전체 카탈로그를 봅니다.
앱은 [bulletproof-react](https://github.com/alan2207/bulletproof-react)의 `apps/nextjs-app`(MIT, © 2024 Alan Alickovic)이며, 원본과 다른 곳은 [NOTICE](NOTICE)에 모두 적혀 있습니다.

| 스택 | |
|---|---|
| 앱 | TypeScript, Next.js 14 (App Router), React 18, TanStack Query, zod, Tailwind, Radix |
| 테스트 | Vitest, Testing Library, MSW와 메모리 DB, Playwright, Stryker |
| UI | `ui/` 패키지: 디자인 토큰(Tailwind preset), Radix 기반 컴포넌트, Storybook 8 |
| 도구 | yarn 1 workspace, ESLint와 Prettier, just |

## 시작하기

Node.js 22, yarn 1.22, just가 필요합니다. 비밀값 검사(`just secrets`)에는 Docker가 필요합니다. Codespaces에서는 `.devcontainer`가 같은 준비를 합니다.

```sh
just install            # 루트 workspace(도구, app/, ui/), app/.env
just install-browsers   # e2e용 Chromium (한 번)
just demo               # 흉내 API 서버(8080)와 앱(3000)
```

http://localhost:3000 에서 "Get started" → "Register"로 가입합니다. Team Name을 적어 가입한 사람이 그 팀의 관리자입니다. 끝나면 `just down`.

## 주요 명령

| 명령 | 용도 |
|---|---|
| `just install` | 패키지 설치 (lockfile 그대로) |
| `just lint` / `just format` | ESLint, 타입, 코드 규칙 검사 / 고칠 수 있는 것 적용 |
| `just test` | ui·app의 Vitest와 하네스 스크립트 테스트를 한 번 실행 |
| `just storybook` / `just build-storybook` | UI 컴포넌트 카탈로그 (포트 6006) / 정적 빌드로 모든 스토리 렌더 확인 |
| `just accept` | 흉내 API 서버 위에서 Playwright 여정 |
| `just mutation-changed` / `just mutation` | 바뀐 파일만 / app·ui 전체 변이 테스트 |
| `just secrets` | 비밀값 검사 |
| `just up` / `just demo` / `just down` | 흉내 API 서버 / 앱까지 실행 / 중지 |
| `just harness-check` | 관행 목록, stack pack, 예시 명세, 릴리스 버전 검사 |

## 레퍼런스로서 담고 있는 것

| 위치 | 내용 |
|---|---|
| `harness.manifest.yml` | 관행 목록(practice id → 설명과 파일), capability, 이 레퍼런스의 도메인 단어와 버전 |
| `stack/` | 설치 때 새 저장소로 복사되는 stack pack: 도구 버전, bootstrap, 빠른 검사, Codespace, 규칙(`instructions/`) |
| `.harness/presets/harness-slice/` | spec-kit preset |
| `specs/001-discussions/` | 명세, 계획, 작업, 선택지와 동의를 담은 예시 기능 폴더 |
| `app/` | 실행되는 예시: 라우트, 기능 폴더, 요청 계층, 폼, 권한, 테스트, 흉내 API ([앱 안내](app/README.md)) |
| `ui/` | 공용 UI 컴포넌트 라이브러리: 디자인 토큰, 컴포넌트와 스토리, 테스트. 앱은 `@repo/ui/<이름>`으로만 가져다 씀 |
| `scripts/` | 변이 테스트 실행기와 레퍼런스 검사 |

## 문서

| 문서 | 내용 |
|---|---|
| [구성과 실행 흐름](docs/ARCHITECTURE.md) | 폴더, 의존 규칙, 본보기 파일 |
| [기능 지도](docs/FEATURE_MAP.md) | 사용자가 할 수 있는 일과 그 검사 |
| [도메인 지도](docs/DOMAIN.md) / [용어집](docs/GLOSSARY.md) | 컨텍스트, 불변 조건, 용어 |
| [결정 기록](docs/DECISIONS.md) / [버전](docs/VERSIONS.md) / [열린 질문](docs/OPEN_QUESTIONS.md) | 왜 이렇게 했는지, 고정한 버전과 함정, 정해지지 않은 규칙 |
| [에이전트 규칙](AGENTS.md) | 에이전트가 따르는 규칙 |

## 라이선스

`app/`과 `ui/`의 컴포넌트는 MIT 라이선스([LICENSE](LICENSE))를 따르는 bulletproof-react에서 왔습니다. 출처와 변경 내용은 [NOTICE](NOTICE)에 있습니다.

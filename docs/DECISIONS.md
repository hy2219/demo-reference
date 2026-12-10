# 결정 기록

바꾸기 전에 읽습니다. 새 결정은 번호를 이어 붙입니다.

## D-001 기능 폴더와 한 방향 import
코드는 `src/app`(라우트) → `src/features/<feature>` → 공용 폴더 순서로만 의존하고, 기능끼리는 import하지 않습니다. 두 기능을 한 화면에 놓는 일은 라우트가 합니다.
규칙은 `app/.eslintrc.cjs`의 `import/no-restricted-paths`가 강제하며, 기능을 새로 만들면 그 영역을 거기에 추가합니다.

## D-002 요청 하나에 파일 하나
요청마다 `features/<feature>/api/<동사>-<대상>.ts`에 입력 스키마(zod), fetcher, query options, 훅을 함께 둡니다. 폼은 그 스키마를 그대로 씁니다. 응답 타입은 `src/types/api.ts`에 둡니다.

## D-003 서버 상태는 React Query, 화면 상태는 최소로
API에서 온 데이터는 모두 React Query 캐시에 있고, 서버의 `page.tsx`가 미리 받아 `HydrationBoundary`로 넘깁니다. 전역 스토어(zustand)는 알림 하나뿐입니다.

## D-004 테스트는 화면을 실제 훅으로 그리고 흉내 API가 답한다
화면과 폼은 `renderApp`으로 실제 프로바이더 안에 그리고, 요청은 MSW 핸들러가 메모리 DB에서 답합니다. 앱의 모듈은 바꿔 끼우지 않습니다.
요청 파일과 기능 컴포넌트는 그 화면 테스트가 증명하므로 따로 테스트 파일을 두지 않습니다. 공용 컴포넌트, 훅, 순수 규칙에는 작은 단위 테스트를 둡니다. 테스트는 대상 옆의 `__tests__/`에 둡니다.

## D-005 흉내 API는 한 벌의 핸들러로 세 곳에서
같은 핸들러를 Vitest(프로세스 안), 로컬 실행과 e2e(`mock-server.ts`, 포트 8080), 브라우저 워커가 씁니다. 핸들러는 인증, 역할, 팀 범위, 오류 응답을 실제 API처럼 지킵니다.
`src/testing/`은 테스트 지원 코드이며 `.harness/code-rules.json`의 `test_support`에 올라 있습니다.

## D-006 서식은 ESLint 안의 Prettier로
Prettier는 ESLint 규칙(`prettier/prettier`)으로 돌고, `just format`은 `yarn lint --fix`입니다. `just lint`는 ESLint와 `tsc --noEmit`, 코드 규칙을 돌리며 파일을 고치지 않습니다.

## D-007 설치는 lockfile 그대로, 스크립트 없이
`just install`은 `yarn install --frozen-lockfile --ignore-scripts`로 루트 workspace(도구, `app/`, `ui/`)를 한 번에 설치합니다. 패키지의 설치 스크립트를 돌리지 않으므로 e2e 브라우저는 `just install-browsers`로 따로 받습니다.

## D-008 변이 테스트는 Stryker로 앱과 UI 패키지에, 도구는 루트 패키지에
`scripts/mutation.mjs`가 base 이후 바뀐 파일만(`just mutation-changed`, 기준 70%) 또는 앱 전체(`just mutation`, floor) Stryker로 돌립니다. 테스트, 스토리, `src/testing/`은 변이하지 않습니다. 앱 전체의 floor는 처음 잰 점수(30%)이며 내리지 않고 올리기만 합니다.
Stryker와 그 Vitest runner는 루트 `package.json`에 두어 앱의 `yarn.lock`을 건드리지 않습니다. 루트의 `vitest`는 앱이 쓰는 버전과 같게 고정합니다.

## D-009 e2e는 개발 서버와 흉내 API 서버 위에서
`just accept`는 흉내 API 서버를 띄우고(`just up`), Playwright가 `yarn dev`로 앱을 띄워 Chromium으로 여정을 걷습니다. 한 번 가입하고 로그인한 세션을 `e2e/.auth/user.json`에 저장해 다른 여정이 씁니다.

## D-010 공용 컴포넌트는 별도 패키지 `ui/`에, 앱은 가져다 쓰기만
버튼, 입력, 여러 줄 입력, 폼, 대화상자, 표 같은 화면 부품과 디자인 토큰은 yarn workspace 패키지 `ui/`(`@repo/ui`)에 둡니다. 부품마다 Storybook 스토리를, 동작이 있으면 테스트를 둡니다. 앱은 `@repo/ui/<이름>`으로 가져다 쓰기만 하고 자기 화면 안에서 컨트롤을 새로 그리지 않습니다. 없는 부품은 `ui/`에 스토리와 함께 먼저 만듭니다.
그래서 디자인은 한 곳(`ui/tailwind-preset.cjs`의 토큰과 `ui/src/components`)에서 바뀌고, `just storybook`으로 앱 없이 전체 카탈로그를 볼 수 있습니다. 기본 톤은 무채색(zinc) 바탕에 거의 검정인 주 색, 얇은 테두리와 4px 포커스 링입니다.
`input`, `textarea`는 폼을 모르는 기본 부품이고, 폼 필드(`InputField`, `TextareaField`)는 그것을 `FieldWrapper`와 폼 등록으로 감쌉니다.

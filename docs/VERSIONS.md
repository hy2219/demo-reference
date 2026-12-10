# 버전

버전은 `app/package.json`, `ui/package.json`, 루트 `package.json`과 하나뿐인 루트 `yarn.lock`(yarn workspace), `stack/toolchain.yml`에만 고정합니다(스킬 `upgrade-dependencies`).

## 기준

| 무엇 | 버전 | 고정하는 곳 |
| ---- | ---- | ----------- |
| Node.js | 22 | `stack/toolchain.yml` |
| yarn | 1.22.22 | `stack/toolchain.yml` |
| Next.js | 14.2 | `yarn.lock` |
| React | 18.3 | `yarn.lock` |
| TypeScript | 5.5 | `yarn.lock` |
| TanStack Query | 5 | `yarn.lock` |
| Vitest | 2.1.4 | `yarn.lock`, 루트 `package.json` (workspace가 하나로 끌어올림) |
| MSW | 2.3 | `yarn.lock` |
| Playwright | 1.65 | `yarn.lock` (1.59는 GitHub 러너의 Ubuntu 26.04를 몰라 브라우저 설치가 실패) |
| Storybook | 8.2 | `yarn.lock` (`ui/`) |
| ESLint / Prettier | 8.57 / 3.3 | `yarn.lock` |
| Stryker | 10.1.1 | 루트 `package.json` |

## 업그레이드하며 찾은 함정 (이것들을 건드리기 전에 읽으세요)

| 라이브러리 | 함정 | 해결 |
| ---------- | ---- | ---- |
| Node.js 25 이상 + jsdom | Node가 전역 `localStorage`를 직접 내놓아 jsdom의 것을 가립니다. `window.localStorage`가 비어 `src/testing/mocks/db.ts`를 쓰는 모든 테스트가 실패합니다 | Node 22를 씁니다(`stack/toolchain.yml`). 더 높은 Node에서만 돌릴 수 있으면 그 실행에 `NODE_OPTIONS=--no-experimental-webstorage`를 줍니다 |
| Node.js 26 + Playwright 설치 | `playwright install`이 브라우저 zip을 받은 뒤 압축을 풀다가 끝나지 않습니다 | Node 22에서 `just install-browsers`를 실행합니다 |
| Stryker의 위치 | Stryker는 도구라 앱이나 UI 패키지의 의존성이 아닙니다 | Stryker는 루트 `package.json`에만 두고 `scripts/mutation.mjs`가 `app/`과 `ui/`에서 루트의 `stryker`를 실행합니다 |
| Stryker + Vitest | runner와 테스트가 서로 다른 `vitest`를 쓰면 테스트가 실행 상태를 찾지 못합니다 | 루트 `package.json`의 `vitest`를 패키지들이 쓰는 버전과 같게 고정해 workspace가 하나만 설치하게 합니다 |
| Stryker의 tsconfig 재작성 | Stryker가 샌드박스의 tsconfig를 고치려고 `typescript`를 import하는데 루트에는 없습니다 | `app/stryker.config.json`의 `tsconfigFile`을 없는 파일로 두어 건너뜁니다. 경로 별칭은 Vitest의 `vite-tsconfig-paths`가 앱의 tsconfig로 풉니다 |
| Stryker + 동적 라우트 폴더 | `mutate`의 `[discussionId]`가 glob의 문자 묶음으로 읽혀 파일을 찾지 못합니다 | `scripts/mutation.mjs`의 `literalGlob`이 대괄호를 `[[]`, `[]]`로 바꿉니다 |
| Playwright HTML 리포터 | 실패하면 리포트 서버를 띄운 채 끝나지 않습니다 | 레시피가 `PW_TEST_HTML_REPORT_OPEN=never`와 `--reporter=list,html`로 실행합니다. `list`가 여정 제목을 출력해야 slice CLI가 통과한 여정을 찾습니다 |
| 패키지 밖의 UI 소스 | Next.js는 `node_modules` 안 패키지의 TypeScript를 컴파일하지 않고, 앱의 `@/` 별칭은 `ui/` 파일에도 적용됩니다 | `app/next.config.mjs`의 `transpilePackages: ['@repo/ui']`, 앱 tsconfig의 `moduleResolution: bundler`(package `exports`), `ui/` 안에서는 상대 경로만(ESLint) |
| React 두 벌 | `ui/`가 자기 `node_modules`에 React를 따로 가지면 훅이 깨집니다 | yarn workspace가 React를 루트 하나로 끌어올리고, `ui/`는 `react`, `react-dom`, `next`를 peer로 둡니다 |
| yarn 1 + `--ignore-scripts` | 설치 스크립트가 돌지 않아 Playwright 브라우저가 받아지지 않습니다 | `just install-browsers` |

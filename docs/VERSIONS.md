# 버전

버전은 `app/package.json`과 `app/yarn.lock`, 루트 `package.json`과 `yarn.lock`, `stack/toolchain.yml`에만 고정합니다(스킬 `upgrade-dependencies`).

## 기준

| 무엇 | 버전 | 고정하는 곳 |
| ---- | ---- | ----------- |
| Node.js | 22 | `stack/toolchain.yml` |
| yarn | 1.22.22 | `stack/toolchain.yml` |
| Next.js | 14.2 | `app/yarn.lock` |
| React | 18.3 | `app/yarn.lock` |
| TypeScript | 5.5 | `app/yarn.lock` |
| TanStack Query | 5 | `app/yarn.lock` |
| Vitest | 2.1.4 | `app/yarn.lock`, 루트 `package.json` (둘이 같아야 함) |
| MSW | 2.3 | `app/yarn.lock` |
| Playwright | 1.59 | `app/yarn.lock` |
| ESLint / Prettier | 8.57 / 3.3 | `app/yarn.lock` |
| Stryker | 10.1.1 | 루트 `package.json` |

## 업그레이드하며 찾은 함정 (이것들을 건드리기 전에 읽으세요)

| 라이브러리 | 함정 | 해결 |
| ---------- | ---- | ---- |
| Node.js 25 이상 + jsdom | Node가 전역 `localStorage`를 직접 내놓아 jsdom의 것을 가립니다. `window.localStorage`가 비어 `src/testing/mocks/db.ts`를 쓰는 모든 테스트가 실패합니다 | Node 22를 씁니다(`stack/toolchain.yml`). 더 높은 Node에서만 돌릴 수 있으면 그 실행에 `NODE_OPTIONS=--no-experimental-webstorage`를 줍니다 |
| Node.js 26 + Playwright 1.59 설치 | `playwright install`이 브라우저 zip을 받은 뒤 압축을 풀다가 끝나지 않습니다 | Node 22에서 `just install-browsers`를 실행합니다 |
| Stryker + 앱의 lockfile | Stryker를 앱 패키지에 넣으면 앱의 `yarn.lock`이 바뀝니다 | Stryker는 루트 `package.json`에만 두고 `scripts/mutation.mjs`가 `app/`에서 루트의 `stryker`를 실행합니다 |
| Stryker + 루트의 Vitest | runner는 루트의 `vitest`를 쓰고 테스트는 앱의 `vitest`를 import합니다. 두 버전이 다르면 테스트가 실행 상태를 찾지 못합니다 | 루트 `package.json`의 `vitest`를 앱의 lockfile이 고른 버전과 같게 고정합니다 |
| Stryker의 tsconfig 재작성 | Stryker가 샌드박스의 tsconfig를 고치려고 `typescript`를 import하는데 루트에는 없습니다 | `app/stryker.config.json`의 `tsconfigFile`을 없는 파일로 두어 건너뜁니다. 경로 별칭은 Vitest의 `vite-tsconfig-paths`가 앱의 tsconfig로 풉니다 |
| Stryker + 동적 라우트 폴더 | `mutate`의 `[discussionId]`가 glob의 문자 묶음으로 읽혀 파일을 찾지 못합니다 | `scripts/mutation.mjs`의 `literalGlob`이 대괄호를 `[[]`, `[]]`로 바꿉니다 |
| Playwright HTML 리포터 | 실패하면 리포트 서버를 띄운 채 끝나지 않습니다 | 레시피가 `PW_TEST_HTML_REPORT_OPEN=never`와 `--reporter=list,html`로 실행합니다. `list`가 여정 제목을 출력해야 slice CLI가 통과한 여정을 찾습니다 |
| yarn 1 + `--ignore-scripts` | 설치 스크립트가 돌지 않아 Playwright 브라우저가 받아지지 않습니다 | `just install-browsers` |

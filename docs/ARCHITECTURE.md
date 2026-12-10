# 구성과 실행 흐름

**`app/`은 Next.js App Router 앱 하나이고, 화면 부품은 별도 패키지 `ui/`에서 가져오며, 앱이 부르는 API는 흉내 API 서버가 대신합니다.**
팀이 토론을 올리고 댓글을 다는 작은 앱으로, 가입과 로그인, 토론, 댓글, 프로필, 사용자 관리를 담고 있습니다.

```mermaid
flowchart LR
    subgraph APP["app/ (Next.js, 포트 3000)"]
        ROUTE["src/app<br/>라우트: page, layout, 화면"]
        FEATURE["src/features/&lt;feature&gt;<br/>api, components"]
        SHARED["src/components, hooks, lib,<br/>types, utils, config"]
        ROUTE --> FEATURE --> SHARED
        ROUTE --> SHARED
    end
    subgraph UI["ui/ (@repo/ui, Storybook 포트 6006)"]
        TOKENS["tailwind-preset.cjs<br/>디자인 토큰"]
        COMPONENTS["src/components/&lt;name&gt;<br/>button, input, textarea, form, …"]
        TOKENS --> COMPONENTS
    end
    ROUTE -->|"@repo/ui/&lt;name&gt;"| COMPONENTS
    FEATURE -->|"@repo/ui/&lt;name&gt;"| COMPONENTS
    CLIENT["src/lib/api-client.ts"]
    SHARED --- CLIENT
    CLIENT -->|"NEXT_PUBLIC_API_URL, 쿠키"| MOCK["흉내 API 서버 (포트 8080)<br/>mock-server.ts"]
    MOCK --> HANDLERS["src/testing/mocks/handlers<br/>MSW 핸들러"]
    HANDLERS --> DB["src/testing/mocks/db.ts<br/>메모리 DB (@mswjs/data)"]
    VITEST["Vitest (jsdom)"] -->|"같은 핸들러를 프로세스 안에서"| HANDLERS
    PW["Playwright"] -->|"브라우저"| APP
```

## 폴더

| 위치 | 담는 것 |
|---|---|
| `app/src/app/` | 라우트. 폴더마다 `page.tsx`(메타데이터와 서버 prefetch), 화면은 `_components/`, 화면 테스트는 `__tests__/` |
| `app/src/features/<feature>/` | 기능 하나의 `api/`(요청마다 파일 하나)와 `components/` |
| `ui/` (`@repo/ui`) | 기능을 모르는 공용 컴포넌트 라이브러리. 별도 workspace 패키지로, 디자인 토큰(`tailwind-preset.cjs`), `src/components/<이름>/`마다 컴포넌트·스토리·`index.ts`·필요하면 `__tests__/`, Storybook. 앱은 `@repo/ui/<이름>`으로만 가져다 씀 |
| `app/src/lib/` | API 클라이언트, React Query 설정, 로그인한 사용자, 권한 규칙 |
| `app/src/config/` | 검증된 환경 변수(`env.ts`), 경로(`paths.ts`) |
| `app/src/types/api.ts` | API 응답 타입 |
| `app/src/testing/` | 테스트 지원: 설정, `renderApp`, 데이터 생성기, 흉내 API(`mocks/`) |
| `app/mock-server.ts` | 같은 핸들러를 실제 HTTP 서버로 띄움 (로컬 실행과 e2e) |
| `app/e2e/tests/` | Playwright 여정 |
| `scripts/`, `stack/`, `.harness/` | 하네스 검사, stack pack, 엔진과 설정 |

## 요청 하나가 지나는 길

1. 서버의 `page.tsx`가 요청 파일의 query options로 데이터를 미리 받아 `HydrationBoundary`에 담습니다. 이때 API 클라이언트가 들어온 요청의 쿠키를 API로 넘깁니다.
2. 브라우저의 화면 컴포넌트는 같은 훅(`useDiscussions` 등)으로 그 캐시를 읽고, 바꾸는 요청은 mutation 훅이 보낸 뒤 자기가 바꾼 query를 무효화합니다.
3. 실패한 응답은 API 클라이언트가 오류 알림으로 띄우고 Error를 던집니다. 던져진 오류는 가장 가까운 `ErrorBoundary`가 받습니다.
4. API는 쿠키로 사용자를 확인하고 역할과 팀으로 범위를 정합니다. 화면은 같은 규칙(`lib/authorization.ts`)으로 버튼을 숨깁니다.

## 의존 규칙 (이 문서가 아니라 검사가 강제합니다)

- `src/app` → `src/features` → 공용 폴더 한 방향으로만 import하고, 기능끼리는 import하지 않습니다 (`app/.eslintrc.cjs`의 `import/no-restricted-paths`, `import/no-cycle`).
- `src/` 아래 파일과 폴더 이름은 kebab-case입니다 (`check-file` 규칙).
- 구현 코드에는 주석이 없고, 테스트 지원 코드(`src/testing/`, `__mocks__/`, `mock-server.ts`)는 따로 테스트하지도 변이하지도 않습니다 (`just code-rules`, `.harness/code-rules.json`).
- 테스트는 핸들러가 없는 요청을 만나면 실패합니다 (`src/testing/setup-tests.ts`의 `onUnhandledRequest: 'error'`).

## Exemplars (본보기: 이 파일들을 따라 씁니다)

| 관심사 | 파일 |
|---|---|
| 라우트 폴더 (prefetch하는 page, 화면, 화면 테스트) | `app/src/app/app/discussions/page.tsx`, `_components/discussions.tsx`, `__tests__/discussions.test.tsx` |
| 동적 라우트 | `app/src/app/app/discussions/[discussionId]/page.tsx`, `_components/discussion.tsx` |
| 레이아웃과 프로바이더 | `app/src/app/layout.tsx`, `app/src/app/provider.tsx`, `app/src/app/app/_components/dashboard-layout.tsx` |
| 읽는 요청 | `app/src/features/discussions/api/get-discussions.ts`, `get-discussion.ts` |
| 바꾸는 요청 | `app/src/features/discussions/api/create-discussion.ts`, `update-discussion.ts`, `delete-discussion.ts` |
| 끝없이 이어 받는 목록 | `app/src/features/comments/api/get-comments.ts`, `components/comments-list.tsx` |
| 폼 (서랍, 스키마, 알림) | `app/src/features/discussions/components/create-discussion.tsx` |
| 확인을 받는 삭제 | `app/src/features/discussions/components/delete-discussion.tsx` |
| API 클라이언트와 오류 알림 | `app/src/lib/api-client.ts`, `ui/src/components/notifications/notifications-store.ts` |
| 로그인한 사용자와 권한 | `app/src/lib/auth.tsx`, `app/src/lib/authorization.ts`, `app/src/lib/__tests__/authorization.test.tsx` |
| 환경 변수 | `app/src/config/env.ts`, `app/.env.example` |
| 공용 컴포넌트 (토큰, 변형, 스토리, 테스트) | `ui/tailwind-preset.cjs`, `ui/src/components/button/`, `ui/src/components/input/`, `ui/src/components/form/input.tsx`, `ui/src/components/dialog/` |
| 화면 테스트 | `app/src/app/app/discussions/[discussionId]/__tests__/discussion.test.tsx` |
| 폼 컴포넌트 테스트 | `app/src/features/auth/components/__tests__/register-form.test.tsx` |
| 훅과 순수 규칙의 단위 테스트 | `app/src/hooks/__tests__/use-disclosure.test.ts`, `app/src/lib/__tests__/authorization.test.tsx` |
| 테스트 지원 | `app/src/testing/test-utils.tsx`, `app/src/testing/setup-tests.ts`, `app/src/testing/data-generators.ts` |
| 흉내 API 핸들러와 DB | `app/src/testing/mocks/handlers/discussions.ts`, `app/src/testing/mocks/db.ts`, `app/src/testing/mocks/utils.ts` |
| e2e | `app/e2e/tests/auth.setup.ts`, `app/e2e/tests/smoke.spec.ts` |
| 변이 테스트 | `scripts/mutation.mjs`, `app/stryker.config.json` |

[시작 방법](../README.md) | [기능 지도](FEATURE_MAP.md) | [결정 기록](DECISIONS.md)

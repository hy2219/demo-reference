# Implementation Plan: Discussions list (구현 계획: 토론 목록)

**Branch**: `001-discussions` | **Spec**: [spec.md](spec.md)

## 요약

토론 목록 화면(`/app/discussions`)에서 관리자가 토론을 만들고, 보고, 지웁니다.
화면은 `features/discussions`의 목록, 만들기, 지우기 컴포넌트를 조립하고, 요청은 요청별 api 파일의 훅이 공용 API 클라이언트로 보냅니다.
화면 테스트 하나가 실제 훅으로 화면을 그리고 흉내 API 서버의 핸들러가 답하게 하여 만들기, 목록, 지우기를 한 번에 증명합니다.

## Codebase analysis

| 관심사 | 지금 있는 코드 | 따라 할 Exemplar (`docs/ARCHITECTURE.md`) |
| ------ | -------------- | ----------------------------------------- |
| 라우트와 화면 | `app/src/app/app/discussions/page.tsx`, `_components/discussions.tsx` | 같은 파일 |
| 요청 | `app/src/features/discussions/api/get-discussions.ts`, `create-discussion.ts`, `delete-discussion.ts` | 같은 파일 |
| 컴포넌트 | `app/src/features/discussions/components/discussions-list.tsx`, `create-discussion.tsx`, `delete-discussion.tsx` | 같은 파일 |
| 권한 | `app/src/lib/authorization.ts` | 같은 파일 |
| 흉내 API | `app/src/testing/mocks/handlers/discussions.ts`, `app/src/testing/mocks/db.ts` | 같은 파일 |

## Examples to mirror

| 관심사 | 따라 할 것 | 출처 | 어떻게 맞추나 |
| ------ | ---------- | ---- | ------------- |
| 라우트 폴더 | 관행 `routing` | 이 저장소 | `page.tsx`는 prefetch만, 화면은 `_components/`, 테스트는 `__tests__/` |
| 요청 파일 | 관행 `api-layer` | 이 저장소 | 요청 하나에 파일 하나: zod 스키마, fetcher, 훅 |
| 폼 | 관행 `forms` | 이 저장소 | `FormDrawer` 안의 `Form`, 스키마는 요청 파일에서 |
| 화면 테스트 | 관행 `app-tests` | 이 저장소 | `renderApp`으로 그리고 핸들러가 답함 |
| 흉내 API | 관행 `local-standins` | 이 저장소 | 핸들러는 인증, 관리자 확인, 팀 범위를 실제 API처럼 지킴 |
| 여정 | 관행 `e2e` | 이 저장소 | Playwright가 개발 서버와 흉내 API 서버 위에서 걸음 |

## 도메인 모델

| 바운디드 컨텍스트 | 애그리거트 (루트) | 동사가 지키는 불변 조건 | 값 객체 | 도메인 이벤트 | 새 용어 |
| --------------- | ---------------- | ---------------------- | ------- | ------------- | ------- |
| 토론 | Discussion | 만들기와 지우기는 관리자만; 토론은 만든 사람의 팀에 속하고 그 팀 사람에게만 목록으로 보임; 제목과 본문은 비울 수 없음 | 없음 | 없음 | Discussion, Team, Admin, User |

## 바뀌는 모듈

| 모듈 | 변경 | 의존 방향을 지키나 |
| ---- | ---- | ------------------ |
| `app/src/app/app/discussions` | 없음 (Guard) | 예: 라우트가 feature를 조립 |
| `app/src/features/discussions` | 없음 (Guard) | 예: 다른 feature를 import하지 않음 |
| `app/src/lib/authorization.ts` | 없음 (Guard) | 예: 공용 모듈은 feature를 모름 |

## 인수 조건별 테스트 전략

| AC | 테스트 이름 | 테스트 파일 | 종류 | 따라 할 테스트 | 예상 Red |
| -- | ----------- | ----------- | ---- | -------------- | -------- |
| AC-1, AC-2, AC-3 | `should create, render and delete discussions` | `app/src/app/app/discussions/__tests__/discussions.test.tsx` | integration (화면 + 핸들러) | 관행 `app-tests` | Guard: 처음부터 통과 |
| AC-4 | `should allow admin to create discussions`, `should allow admin to delete discussions` | `app/src/lib/__tests__/authorization.test.tsx` | unit | 관행 `auth` | Guard |
| AC-5 | `should fail submission if validation fails` | `ui/src/components/form/__tests__/form.test.tsx` | unit | 관행 `forms` | Guard |
| 여정 | DISC-01 (`smoke`) | `app/e2e/tests/smoke.spec.ts` | e2e | 관행 `e2e` | 단계 9에서 가드로 실행 |

요청 파일과 목록, 만들기, 지우기 컴포넌트는 따로 테스트 파일을 두지 않고 화면 테스트가 증명합니다. `page.tsx`는 여정이 증명합니다.

## 외부 시스템과 mock

| 시스템 | 포트 / 어댑터 | 대역 | 환경 변수 |
| ------ | ------------- | ---- | --------- |
| API | `app/src/lib/api-client.ts` | 핸들러 `app/src/testing/mocks/handlers/discussions.ts`: Vitest에서는 `server.ts`, 로컬과 e2e에서는 `mock-server.ts` | `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_MOCK_API_PORT` |

## UI (공용 컴포넌트만)

| 화면 | 컴포넌트 | 카탈로그에 없나? |
| ---- | -------- | ---------------- |
| 토론 목록 | `Table`, `Button`, `FormDrawer`, `Form`, `InputField`, `TextareaField`, `Switch`, `ConfirmationDialog`, `Link`, `Spinner` (`@repo/ui`, `ui/src/components`) | 아니오 |

## 문서와 모델

- 기능 지도 행: DISC-01
- 상태 차트: 없음 (토론은 있거나 없을 뿐 상태를 옮겨 다니지 않음)
- TLA+ / Lean: 없음 (동시성이나 여러 단계에 걸친 불변 조건이 없음)

## 건드리는 human gate

- 없음

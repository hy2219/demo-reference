# 도메인 지도

이 제품이 무엇을 다루는지 제품 자신의 말로 정리합니다. 스킬 `study`가 이 저장소의 코드, 테스트, 이력을 읽어 만들고 갱신합니다.
모든 행에는 근거가 붙어 있습니다. 아무도 확인하지 않은 규칙은 "코드에서 관찰됨"으로 표시하고 `OPEN_QUESTIONS.md`에 올립니다.
용어는 `GLOSSARY.md`에 있습니다. 경로는 `app/` 기준입니다.

## 바운디드 컨텍스트 (Bounded contexts)

| 컨텍스트 | 모듈 | 소유하는 것 | 대화하는 상대 |
|---|---|---|---|
| 인증 | `src/lib/auth.tsx`, `src/features/auth` | 가입, 로그인, 로그아웃, 지금 로그인한 사용자 | API |
| 토론 | `src/features/discussions` | 토론의 목록, 보기, 만들기, 고치기, 지우기 | API, 인증(사용자와 역할) |
| 댓글 | `src/features/comments` | 토론에 달린 댓글의 목록, 달기, 지우기 | API, 인증 |
| 사용자와 팀 | `src/features/users`, `src/features/teams` | 팀 사용자 목록과 삭제, 프로필, 가입 때 고르는 팀 목록 | API, 인증 |

기능끼리는 서로 import하지 않습니다. 토론 화면에 댓글을 함께 보이는 일은 라우트(`src/app/app/discussions/[discussionId]/_components/discussion.tsx`)가 조립합니다.

## 애그리거트 (Aggregates)

| 애그리거트 | 불변 조건 | 근거 |
|---|---|---|
| Team | 가입하며 팀 이름을 적으면 새 팀이 생기고 그 사람이 관리자가 됨; 있는 팀을 고르면 사용자로 들어감 | `src/testing/mocks/handlers/auth.ts` (register) |
| User | 이메일은 하나뿐; 역할은 `ADMIN` 또는 `USER`; 사용자는 한 팀에 속함 | `src/testing/mocks/handlers/auth.ts`, `src/types/api.ts` |
| Discussion | 만들기, 고치기, 지우기는 관리자만; 만든 사람의 팀에 속하고 그 팀에만 목록으로 보임; 공개(public)면 로그인 없이도 볼 수 있음; 제목과 본문은 비울 수 없음 | `src/lib/authorization.ts`, `src/testing/mocks/handlers/discussions.ts`, `src/features/discussions/api/create-discussion.ts` |
| Comment | 토론 하나에 속함; 관리자는 어느 댓글이든, 사용자는 자기 댓글만 지움; 본문은 비울 수 없음 | `src/lib/authorization.ts`, `src/lib/__tests__/authorization.test.tsx` "should not allow users to delete others comments" |

## 흐름 (Flows)

| 흐름 | 단계 | 근거 |
|---|---|---|
| 가입 | 이름, 이메일, 비밀번호와 팀(새 이름 또는 있는 팀) → 사용자 생성 → 쿠키로 로그인 → `/app` | `src/features/auth/components/register-form.tsx`, e2e `e2e/tests/auth.setup.ts` |
| 토론 올리기 | 관리자가 서랍에서 제목과 본문을 냄 → 목록 갱신 → 알림 | `src/app/app/discussions/__tests__/discussions.test.tsx` |
| 댓글 | 토론 화면에서 본문을 냄 → 댓글 목록 갱신 → 알림 | `src/app/app/discussions/[discussionId]/__tests__/discussion.test.tsx` |

## 외부 시스템

| 시스템 | 대역 | 근거 |
|---|---|---|
| API (`NEXT_PUBLIC_API_URL`) | MSW 핸들러와 메모리 DB: Vitest에서는 프로세스 안, 로컬과 e2e에서는 `mock-server.ts` | `src/testing/mocks/`, `mock-server.ts` |

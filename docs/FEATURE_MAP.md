# 기능 지도

사용자가 할 수 있는 모든 일을 사용자의 말로 적고, 어떻게 들어가는지와 어떻게 검증하는지를 함께 적습니다. 에이전트는 이 표를 보고 앱을 조작합니다.
화면 문구는 테스트가 확인하는 문구 그대로 적습니다. 테스트 파일 경로는 `app/` 기준입니다.

| ID      | 기능                         | 진입점                          | 사전 조건                    | 단계                                                                 | 기대하는 증거                                                        | 검사 |
| ------- | ---------------------------- | ------------------------------- | ---------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------- | ---- |
| AUTH-01 | 가입하고 로그인하기          | http://localhost:3000           | `just demo`                  | "Get started" → "Register" → 이름, 이메일, 비밀번호, Team Name → "Register"; "Open user menu" → "Sign Out"; 이메일과 비밀번호 → "Log in" | `/app`으로 이동, 로그아웃하면 `/auth/login?redirectTo=%2Fapp` | `src/features/auth/components/__tests__/register-form.test.tsx`, `login-form.test.tsx`, e2e `e2e/tests/auth.setup.ts` |
| DISC-01 | 토론 만들고, 목록에서 보고, 지우기 | `/app/discussions`         | 관리자로 로그인              | "Create Discussion" → Title, Body → "Submit"; 행의 "Delete Discussion" → 확인 창의 "Delete Discussion" | "Discussion Created", 목록의 새 행, "Discussion Deleted", "No Entries Found" | `src/app/app/discussions/__tests__/discussions.test.tsx`, `src/lib/__tests__/authorization.test.tsx`, e2e `e2e/tests/smoke.spec.ts` |
| DISC-02 | 토론 열어 보고 고치기        | `/app/discussions/<id>`         | 관리자로 로그인, 토론 있음   | 목록의 "View" → "Update Discussion" → Title, Body → "Submit"         | 제목과 본문, "Discussion Updated", 바뀐 제목과 본문                  | `src/app/app/discussions/[discussionId]/__tests__/discussion.test.tsx`, e2e `e2e/tests/smoke.spec.ts` |
| CMT-01  | 댓글 달고 지우기             | `/app/discussions/<id>`         | 로그인, 토론 있음            | "Create Comment" → Body → "Submit"; "Delete Comment" → 확인 창의 "Delete Comment" | "Comment Created", 댓글 본문, "Comment Deleted", "No Comments Found" | `src/app/app/discussions/[discussionId]/__tests__/discussion.test.tsx`, `src/lib/__tests__/authorization.test.tsx`, e2e `e2e/tests/smoke.spec.ts` |
| PROF-01 | 내 프로필 고치기             | `/app/profile`                  | 로그인                       | "Open user menu" → "Your Profile" → "Update Profile" → Bio → "Submit" | "Profile Updated", 바뀐 Bio                                          | e2e `e2e/tests/profile.spec.ts` |
| USER-01 | 관리자가 팀 사용자를 보고 지우기 | `/app/users`                | 관리자로 로그인              | 왼쪽 메뉴 "Users"                                                    | 사용자 표; 관리자가 아니면 "Only admin can view this."               | `src/lib/__tests__/authorization.test.tsx` (`should allow admin to view users`) |
| PUB-01  | 로그인 없이 공개 토론 보기   | `/public/discussions/<id>`      | Public을 켠 토론             | 주소를 엶                                                            | 제목, 본문, 댓글 목록 (댓글 달기는 없음)                             | 없음 |

## 지름길

| 레시피        | 효과                                                          |
| ------------- | ------------------------------------------------------------- |
| `just up`     | 흉내 API 서버 (포트 8080)                                     |
| `just demo`   | 위와 앱 개발 서버 (포트 3000), 여는 방법을 출력               |
| `just down`   | 둘 다 중지                                                    |
| `just accept` | 흉내 API 서버 위에서 Playwright 여정 전체                     |

처음 가입하며 Team Name을 적은 사람이 그 팀의 관리자입니다. 흉내 API 서버의 데이터는 `app/mocked-db.json`에 남고, 지우면 빈 상태로 시작합니다.

## 검증되지 않은 것

| ID      | 빠진 검사 |
| ------- | --------- |
| USER-01 | 사용자 목록 화면과 삭제를 걷는 화면 테스트나 여정 |
| PUB-01  | 공개 토론 화면을 여는 화면 테스트나 여정 |

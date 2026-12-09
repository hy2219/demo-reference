# Feature Specification: Discussions list (기능 명세: 토론 목록)

**Feature Branch**: `001-discussions` | **Created**: 2026-12-08

Prerequisites: none
Touches: app/src/app/app/discussions/__tests__/discussions.test.tsx, app/src/lib/__tests__/authorization.test.tsx, app/e2e/tests/smoke.spec.ts, docs/FEATURE_MAP.md
Feature map: DISC-01
Human gates: none

## 사용자 스토리 1: 팀의 관리자가 토론을 만들고, 목록에서 보고, 지운다 (Priority: P1)

**관리자(Admin)** 가 로그인한 뒤 **토론(Discussion)** 목록 화면에서 자기 **팀(Team)** 의 토론을 봅니다.
관리자는 제목과 본문으로 새 토론을 만들고, 필요 없는 토론을 확인을 거쳐 지웁니다. 관리자가 아닌 **사용자(User)** 는 목록만 봅니다.

**독립 테스트**: `just demo` 후 http://localhost:3000 에서 가입하고 Discussions로 가면 "No Entries Found"가 보이고, "Create Discussion"으로 만든 토론이 목록에 나타나며, "Delete Discussion"으로 지우면 다시 "No Entries Found"가 보입니다.

### 인수 조건 (Acceptance criteria)

- **AC-1** Given 로그인한 관리자의 팀에 토론이 없을 때, When 토론 목록 화면(`/app/discussions`)을 열면, Then 불러오는 표시가 사라진 뒤 "No Entries Found"가 보입니다.
- **AC-2** Given 관리자가 토론 목록 화면에 있을 때, When "Create Discussion"을 눌러 열린 서랍에 Title과 Body를 적고 "Submit"을 누르면, Then 서랍이 닫히고 "Discussion Created" 알림이 뜨며 목록에 그 제목과 만든 날, "View", "Delete Discussion"이 있는 행이 보입니다.
- **AC-3** Given 목록에 토론이 있을 때, When 관리자가 그 행의 "Delete Discussion"을 누르고 확인 창에서 다시 "Delete Discussion"을 누르면, Then "Discussion Deleted" 알림이 뜨고 그 행이 목록에서 사라집니다.
- **AC-4** Given 관리자가 아닌 사용자가 로그인했을 때, When 토론 목록 화면을 열면, Then 목록은 보이고 "Create Discussion"과 "Delete Discussion"은 보이지 않으며, API도 그 사용자의 만들기와 지우기 요청을 거절합니다.
- **AC-5** Given Title이나 Body가 비어 있을 때, When 관리자가 "Submit"을 누르면, Then 서랍은 열린 채로 그 칸 아래에 "Required"가 보이고 토론은 만들어지지 않습니다.

## 가정

- 토론은 만든 관리자의 팀에 속하며, 목록에는 로그인한 사람의 팀 토론만 한 쪽에 10개씩 나옵니다.
- 토론 하나를 열어 보고 고치는 일(DISC-02)과 댓글(CMT-01)은 이 슬라이스가 아닙니다.

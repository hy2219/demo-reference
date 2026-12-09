# Tasks: Discussions list (작업: 토론 목록)

**Input**: spec.md, plan.md | **Pipeline**: slice-pipeline. 같은 ID의 줄이 한 주기의 테스트입니다.

## 1단계: 토론 목록

### AC-1: 토론이 없으면 "No Entries Found"
- [x] T001 Guard: `should create, render and delete discussions` in `app/src/app/app/discussions/__tests__/discussions.test.tsx`

### AC-2: 만든 토론이 목록에 보임
- [x] T002 Guard: `should create, render and delete discussions` in `app/src/app/app/discussions/__tests__/discussions.test.tsx`

### AC-3: 확인을 거쳐 지우면 목록에서 사라짐
- [x] T003 Guard: `should create, render and delete discussions` in `app/src/app/app/discussions/__tests__/discussions.test.tsx`
- [x] T004 E2E: `smoke` in `app/e2e/tests/smoke.spec.ts`

### AC-4: 관리자만 만들고 지움
- [x] T005 Guard: `should allow admin to create discussions` in `app/src/lib/__tests__/authorization.test.tsx`
- [x] T005 Guard: `should allow admin to delete discussions` in `app/src/lib/__tests__/authorization.test.tsx`

### AC-5: 빈 칸으로는 만들 수 없음
- [x] T006 Guard: `should fail submission if validation fails` in `app/src/components/ui/form/__tests__/form.test.tsx`

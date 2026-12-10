# 용어집

스펙, 코드, 테스트, 화면에서 이 단어들을 씁니다. 새 용어는 그 용어를 처음 쓰는 변경에서 함께 여기에 추가합니다. 경로는 `app/` 기준입니다.

| Term         | 뜻                                                                                     | 코드                                                          |
| ------------ | -------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Team         | 팀. 사용자와 토론이 속하는 단위. 다른 팀의 토론은 목록에 보이지 않음                    | `Team` (`src/types/api.ts`), `src/features/teams`             |
| User         | 사용자. 한 팀에 속하며 역할이 `USER`인 사람. 토론을 보고 댓글을 달고 자기 댓글을 지움    | `User` (`src/types/api.ts`), `useUser` (`src/lib/auth.tsx`)   |
| Admin        | 관리자. 역할이 `ADMIN`인 사용자. 팀을 만들며 가입한 사람. 토론을 만들고 고치고 지우며 팀 사용자를 관리함 | `role === 'ADMIN'` (`src/lib/authorization.ts`)  |
| Discussion   | 토론. 제목과 본문이 있는 팀의 글. 공개로 두면 로그인 없이 볼 수 있음                    | `Discussion` (`src/types/api.ts`), `src/features/discussions` |
| Comment      | 댓글. 토론 하나에 달리는 글                                                             | `Comment` (`src/types/api.ts`), `src/features/comments`       |
| Profile      | 프로필. 사용자가 스스로 고치는 이름, 이메일, 소개(Bio)                                  | `src/features/users/api/update-profile.ts`                    |
| Notification | 알림. 요청의 성공이나 실패를 화면 구석에 잠깐 알리는 메시지                             | `useNotifications` (`@repo/ui/notifications`)                 |

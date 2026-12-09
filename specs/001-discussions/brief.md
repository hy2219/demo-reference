# Brief: Discussions list

Spec: specs/001-discussions/spec.md · Feature map: DISC-01

## 한눈에 보기: 토론 목록 (skill explain-plainly)

### 1. 전체 흐름
1. 관리자가 로그인하고 왼쪽 메뉴의 Discussions를 누릅니다.
2. 팀의 토론이 표로 보입니다. 없으면 "No Entries Found"가 보입니다.
3. "Create Discussion"을 누르면 옆에서 서랍이 열리고, 제목과 본문을 적어 내면 목록에 새 행이 생깁니다.
4. 행의 "Delete Discussion"을 누르고 한 번 더 확인하면 그 행이 사라집니다.

```mermaid
flowchart LR
  A[토론 목록] -->|Create Discussion| B[서랍: Title, Body] -->|Submit| A
  A -->|Delete Discussion| C[확인 창] -->|Delete Discussion| A
```

### 2. 넣는 것
| 무엇을 | 어디서 | 규칙 | 예 |
|---|---|---|---|
| Title | 만들기 서랍 | 비울 수 없음 | "다음 분기 계획" |
| Body | 만들기 서랍 | 비울 수 없음 | "초안을 올립니다." |
| Public | 만들기 서랍의 스위치 | 켜면 로그인하지 않은 사람도 그 토론을 볼 수 있음 | 꺼짐 |

### 3. 나오는 것
| 언제 | 보이는 것 (화면 문구 그대로) |
|---|---|
| 토론이 없을 때 | "No Entries Found" |
| 만든 뒤 | 알림 "Discussion Created", 목록의 새 행 |
| 지운 뒤 | 알림 "Discussion Deleted" |
| 칸을 비우고 냈을 때 | 그 칸 아래 "Required" |
| 관리자가 아닐 때 | 목록만 보이고 만들기와 지우기 버튼은 없음 |

### 4. 저장되는 것
| 무엇 | 얼마나 오래 | 개인정보인가 | 누가 볼 수 있나 |
|---|---|---|---|
| 토론(제목, 본문, 공개 여부, 만든 사람, 팀) | 지울 때까지 | 아니오 | 같은 팀 사람, 공개면 누구나 |

### 5. 설정 값
| 설정 | 지금 값 | 누가 바꾸나 | 바꾸면 달라지는 것 | 위치 (개발자용) |
|---|---|---|---|---|
| 한 쪽에 보이는 토론 수 | 10 | 개발자 | 목록의 쪽 나눔 | API (`app/src/testing/mocks/handlers/discussions.ts`가 흉내 냄) |

## Choices

- 지우기 전에 확인을 받을지: (a) 확인 창에서 한 번 더 누르게 함 (b) 바로 지우고 되돌리기를 제공함 Answer: "(a)로 해 주세요. 확인 창이면 충분합니다."
- 관리자가 아닌 사람에게 만들기 버튼을 어떻게 보일지: (a) 보이지 않게 함 (b) 보이되 누르면 권한이 없다고 알림 Answer: "(a) 안 보이게요."

## Human gates touched

- none

Value: 팀의 관리자는 논의할 주제를 한곳에 올리고 정리할 수 있고, 팀 사람들은 자기 팀의 토론만 봅니다.

## Slices (만드는 순서; 브랜치 하나, PR 하나)

1. `specs/001-discussions` (이 폴더)

Consent: "네, 이 계획대로 토론 목록을 테스트로 고정해 주세요. 커밋해서 이 PR에 올려도 됩니다."

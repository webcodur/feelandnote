# 신화의 세계 인수인계

`/explore` 신화 구획(신화의 세계)의 **화면과 데이터 구조** 남은 작업이다. 인물 미등록·배정 누락·정보 부족·아바타와 공개 대기는 [건국신화 후속 작업](todo-25-founding-myth.md), 표기·계보 공백은 [`todo-21-myth.md`](todo-21-myth.md)가 쥔다. 화면 규격은 [탐색 — 신화](../project/service/service-01-02-explore-myth.md)가 쥔다.

조회는 `sw/web/src/actions/home/getMythData.ts`, 화면은 `sw/web/src/components/features/user/explore/myth/`가 쥔다.

## 1. 구조

- **공개 여부는 DB가 쥔다.** `faction_lv2.published`가 참인 신화만 열리고, 거짓이면 칩이 잠기며 「작업 예정」이 붙는다. 백오피스 세력도감 목록의 「신화 공개」 토글로 켜고 끈다. 배포가 필요 없고 행이 바뀌면 DB가 캐시를 비운다.
- **명단·그룹·차례는 웹이 쥔다.** 차례는 배정(`faction_members`)의 `sort_order` 하나이고, 정비 스크립트는 「그룹 차례 × 1000 + 그룹 안 차례 × 10」으로 매긴다. 그룹 탭 차례는 `faction_lv3.sort_order`다. 손으로 고칠 때는 백오피스 「신화 편집」(`/myths`)에서 끌어 정렬한다.
- **차례를 다시 줄 세우지 않는다.** 연결 작품 수 같은 기준으로 인물을 재정렬하면 전승마다 잡아 둔 계보·이야기 순서가 뒤집힌다. 조회와 화면 어디에도 재정렬을 넣지 않는다.
- **대표 3인**(타이틀 아트 얼굴)은 `faction_lv2.lead_person_ids`가 쥐고 `/myths`의 대표 인물 칸에서 고른다. 모자라면 노출 명단 차례로 채운다.
- **「이 신화의 책」** 주제책 명단은 `faction_lv2.theme_book_ids`가 쥔다. 서버가 카드에 `isTheme` 표식을 붙이고, 이름 딴 신화(오디세이아 → 『오디세이아』)의 원전은 `themeBooks.ts`의 제목 접두 매칭이 안전망으로 잡는다.
- **구매 링크는 인물 도서 사슬을 그대로 쓴다.** 인물 → 작품 → 판본(ISBN) → 상품 연결을 아틀라스가 읽는다. 세력 전용 연결을 만들지 않는다. 상품 판정은 [`coupang-book-affiliate`](../../.agents/skills/coupang-book-affiliate/SKILL.md) 스킬을 따른다.
- 한국 전승은 별도 테마 없이 `myth-korea-` 앞머리로 신화 화면 「한국」 칸에 선다.
- 그룹·편성 기준은 [탐색 — 신화](../project/service/service-01-02-explore-myth.md)의 「신화 그룹 기준」·「신화 편성 기준」이 쥔다. Devin 위임 절차와 자주 걸린 흠은 [`devin-swe`](../../.agents/skills/devin-swe/SKILL.md) 스킬이 쥔다.

쓰지 않는 안:

- 순번에 간격을 두고 웹 인물에 사이 값을 주는 방식 — 사람이 인물마다 숫자를 매겨야 하고, 영상 대본에 인물이 하나만 늘어도 숫자가 전부 어긋난다.
- 영상 인물 행에 웹 전용 묶음·순서 칸을 얹는 방식 — 영상 대본을 다시 들여오는 도구가 그 에피소드의 묶음과 인물을 통째로 지우고 새로 만들어 웹 값이 날아간다. `web_hidden` 값이 지금 같은 위험에 놓여 있다.
- 묶음 이름을 인물마다 문자열로 적는 방식 — 오타 하나로 묶음이 갈라지고 이름을 바꾸려면 여러 행을 고쳐야 한다.

## 2. 남은 작업

- **신화 편성 후속** — 아프리카·켈트의 혼합 전승을 원전·문화권에 맞게 재편한다.
- **미등록 인물** — 현재 DB 명단을 대조해 필요한 인물을 등록·배정한다.
- **주제책 편집 UI** — `/myths` 편집기에 `theme_book_ids`를 고르는 칸이 없다. 지금은 스크립트·SQL로만 고친다.
- **영상 재수입의 `web_hidden` 보존** — 위 「쓰지 않는 안」의 위험이 `web_hidden`에 남아 있다.
- **주요 장면 확장** — 다음 신화·세력에 장면과 한·영 해설을 보탠다. 이미지 생성 모듈을 쓸 수 있고 사용자가 허용할 때만 진행한다. 짧게 완결되고 인물 REF가 준비된 이야기를 먼저 고른다. 규칙은 [주요 장면 룰북](../project/production/prod-02-myth-image-captions.md), 일본 신화의 반영본·누락 전승·REF·재검수는 [주요 장면 제작 인수인계](todo-23-myth-scenes-handoff.md)가 쥔다. `D:\feelandnote\remotion-assets\factions`의 필요한 자료를 DB·R2로 옮겨 검증한 뒤 백업 폴더를 폐기한다.

전승 여닫이는 DB만 바꾸면 된다. 코드를 고쳤을 때만 [`oracle-web-deploy`](../../.agents/skills/oracle-web-deploy/SKILL.md) 스킬로 배포한다.

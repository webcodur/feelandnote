# Remotion 영상 제작

Remotion으로 만드는 영상 시리즈의 문서 허브다. 이 문서는 진입점만 쥐고, 시리즈별 데이터·제작 규격과 파이프라인 단계는 하위 문서가 쥔다.

파일명은 `<영역>-<NN>-<이름>.md`다. 최상위는 `remotion-`, 서재 탐방은 `br-`, 그 음성 하위는 `voice-`, 가상 담화는 `discourse-`를 쓴다. 두 자리 번호는 읽는 순서 겸 묶음 주소다(서재 탐방: 01~09 형식·계약, 10대 편성, 40대 이미지, 50대 출력·검수, 60대 파생물). 글쓰기 단계 `writer/0-draft.md`~`7-translation.md`는 실행 순서 번호라 그대로 둔다.

## 1. 시리즈

| 시리즈 | 먼저 볼 문서 | 범위 |
|---|---|---|
| 서재 탐방 | [`book-recommend/`](book-recommend/README.md) | 인물의 추천 도서를 소개하는 롱폼·쇼츠·SOLO |
| 책과 사람 | [`book-person/`](book-person/README.md) | 나레이터 단독 세로 쇼츠 |
| 가상 담화 | [`discourse/`](discourse/README.md) | 인물의 1인칭 독백·반박·대담 |
| 랭킹 | [`ranking/`](ranking/README.md) | 한 축의 순위를 나레이터가 읽고, 인물마다 설명·이미지가 한 번씩 나온다 |

Remotion 영상의 남은 작업은 [`docs/todo/todo-31-remotion.md`](../../todo/todo-31-remotion.md)가 쥔다.

세력도감 영상 시리즈는 저장소에 없다. 영상·음성·자산은 `D:\feelandnote\remotion-assets\factions`, 렌더본은 `D:\feelandnote\remotion_done\Faction`, DB 제작 표·어록·유튜브 업로드 기록은 `D:\feelandnote\backups\faction-video`에 있고, 코드는 커밋 이력에서 꺼낸다. 세력도감은 웹 도감만 남았다([`apps-01-web-bo.md`](../apps/apps-01-web-bo.md) 「세력도감」).

## 2. 인물 그룹

시리즈와 직교하는 인물 명단은 별도 문서와 코드 SSoT가 쥔다.

| 그룹 | 문서 | 코드 SSoT |
|---|---|---|
| 삼국지 | [`remotion-01-three-kingdoms.md`](remotion-01-three-kingdoms.md) | `packages/shared/src/lib/three-kingdoms.ts` |

## 3. 제작 공통

| 문서 | 책임 |
|---|---|
| [`remotion-02-workspace.md`](remotion-02-workspace.md) | 코드·데이터 진입점, 자산 보관소와 작업 폴더, 기본 명령 |
| [`remotion-90-gotchas.md`](remotion-90-gotchas.md) | 음성·렌더·데이터 구조의 제작 함정 |
| [`apps-01-web-bo.md`](../apps/apps-01-web-bo.md) | 편집·출간 창구(백오피스) |

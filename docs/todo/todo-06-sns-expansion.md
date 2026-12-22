# [세력확장] SNS 멀티채널 확장 작전

목표: 보유 영상·데이터 자산을 여러 SNS에 퍼뜨려 feelandnote.com 유입과 인지도를 키운다. 사용자가 `[세력확장]`을 말하면 이 문서부터 연다. 확정된 방침은 [SNS 채널 운영](../project/operations/ops-05-sns-channels.md), 발표용 사업계획서는 `docs/todo/sns-expansion-plan.html`이 쥔다. 방침이 새로 정해지면 ops-05에 쓰고 이 문서에서는 그 항목을 지운다.

## 1. 현재 상태

| 자산 | 상태 |
|---|---|
| 서재 탐방 영상 | 유튜브에 공개 운영 중이다. 새 에피소드는 재렌더가 필요하고, 솔로 롱폼은 음성이 없어 막혀 있다 |
| 카드 생성기 | 렌더러(`sw/remotion/src/compositions/BookCard/`), 미리보기·편성 화면(web-bo `/book-recommend/<인물>/cards`), 출고 배치(`pnpm render:cards`)가 있다. 구현은 [카드뉴스](../project/remotion/book-recommend/br-60-card-news.md)가 쥔다. 전권 PNG 양산은 하지 않았다 |
| 「독서 이야기」 카드 | 저장소 밖 `D:\feelandnote\outreach\sns-reading-story`에 5명 10편, 카드 70장 시안이 있다. 게시 전이다 |
| 한 사람, 한 권(감상 기록 쇼츠) | 저장소 밖 `D:\feelandnote\video`에서 운영한다. 규칙과 진행은 그 저장소의 `README.md`가 쥔다 |
| 공유 버튼 | 인물·책 페이지에 X·페이스북·링크 복사가 있다(`sw/web/src/components/ui/ShareButtons.tsx`). 카카오는 앱 키가 없어 빠졌다 |
| 인스타그램·스레드·X·틱톡·페이스북 | 이 문서에 개설 기록이 없다. 착수 전에 사용자에게 계정 유무를 확인한다 |

## 2. 다음 착수점

1. **카드 정지 이미지 양산.** 1:1 레이아웃에서 책이 많은 목차·긴 감상경위가 넘치는지, 세로 인물 사진의 초점 정보가 비어 있는지 먼저 본다. 그다음 전권 배치로 PNG를 뽑는다.
2. **X 텍스트·카드 시작.** 프로필·고정 게시물(대표 카드)부터 깐다.
3. **인스타그램**, 이어서 **스레드**를 연다.

## 3. 게시 전에 정할 것

- 영상 생산량, 채널별 지표·점검 주기·기준선, 전환 목표를 숫자로 정한다([운영 기준](../project/operations/ops-05-sns-channels.md#7-운영-기준)).
- 카드 디자인 틀(레이아웃·톤)과 계정 이름·핸들 통일(`feelandnote`).
- X Premium 유료 인증을 브랜드 계정 하나에 쓸지.
- 시네마틱 3분 영상이 유튜브 쇼츠와 일반 영상 중 어디에 맞는지 초기 형식 시험.
- 영상용 이미지가 버전 관리 밖에 있다. 클라우드 백업을 점검한다.
- 「독서 이야기」:
  - 독서 방식 글에는 문장별 출처가 없다. 게시 전 편마다 일화의 원출처를 확인한다.
  - 인물 사진을 SNS에 쓸 권리. 페이커 사진에는 스폰서 로고가 보인다.
  - 책 6권 묶음 카드에는 이야기와 관계없는 책이 섞인다. 뺄지, 이어지는 책만 고를지 정한다.
  - 유튜브 게시물에서 여러 장 이미지가 어떻게 보이는지 확인한다.
  - 도구를 BookCard에 합칠지 저장소로 들일지 정한다. BookCard는 영상 에피소드(`sw/remotion/public/episodes`)의 책 데이터를, 독서 이야기는 DB 독서 방식 글을 읽어 재료가 다르다.

## 4. 「독서 이야기」 시안 다시 만들기

시안 폴더에는 보고서 `독서이야기-SNS-시안.html`, 카드 원본 `story-cards.html`, 이미지 `out\`, 사진·표지 `assets\`, 도구 `tools\`가 있다. 글은 `tools\stories.json`을 고치고, 글 발주문은 `tools\prompts\`에 있다.

```bash
cd sw/web-bo
node --import tsx D:/feelandnote/outreach/sns-reading-story/tools/build-all.mjs   # 카드 원본·보고서
node D:/feelandnote/outreach/sns-reading-story/tools/render.mjs                    # 카드 PNG, 넘침 검사
```

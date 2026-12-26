# 인물 남은 작업

현재 규격은 [`docs/project/celeb/`](../../project/celeb/README.md), 전체 남은 작업은
[`docs/todo/README.md`](../README.md)를 본다.

| 문서 | 다음 작업 |
|---|---|
| [`todo-celeb-02-viewing-review-verbatim.md`](todo-celeb-02-viewing-review-verbatim.md) | 감상배경 소스 원문 재구축 소급 — 오프라·빌 게이츠·머스크 등 발췌형 기록에 쿠셔닝+구분선 구조 적용 |
| [`todo-celeb-03-reading-way-incident-handoff.md`](todo-celeb-03-reading-way-incident-handoff.md) | 독서방식 오저장 사고 잔여 처리 — OpenBot 스킬·메모리 정리, 책장 변경 추적 한계, 백업 삭제 |
| [`todo-celeb-04-favorbook-candidates.md`](todo-celeb-04-favorbook-candidates.md) | 국내 배우·아이돌 감상 보강 — 경쟁 서비스 명단(1차)과 사용자 수집 자료(2차), 원출처 공신력 판정 |
| [`todo-celeb-06-youtube-creator-candidates.md`](todo-celeb-06-youtube-creator-candidates.md) | 신규 유튜브 크리에이터 등록 후보군 — 50만+ 개인, 독서 감상경위 특화 16인 + 확장 22인 |
| [`todo-celeb-07-influence-spectrum.md`](todo-celeb-07-influence-spectrum.md) | 영향력·스펙트럼 잔여 검토 — 다른 15축 근거 적정성, 검사에 걸린 근거문, 사실성. |

미등록 후보의 조사 자료를 별도로 보관하지 않는다. [데이터 원칙](../../project/data/README.md)을 따르며, 인물 1명 등록 절차는 [`celeb-00-04-new-figure-checklist.md`](../../project/celeb/celeb-00-04-new-figure-checklist.md)가 쥔다. 등록용 원고는 반영·재조회 검증 뒤 폐기한다.

## 1. 문서 없이 남은 판단

- **오브리 플라자의 가스 브룩스 감상곡** — `contents` `b8555e2b-8f42-45c5-b0c1-b0eb7673af63`, 《Ain't Going Down ('Til the Sun Comes Up)》. [당사자 감상 근거](https://www.nme.com/features/tv-interviews/soundtrack-of-my-life-aubrey-plaza-4642)는 확인했고, 다른 가수 Jim Finnegan의 iTunes ID와 표지는 제거했다. 감상 기록은 보존했으며, 가스 브룩스 원곡의 iTunes 메타·미리듣기 확인이 남았다.

- **각성모드 사용자 웹 도입** — 각성 이미지(저장 규격은 [`celeb-08-00-image-map.md`](../../project/celeb/celeb-08-00-image-map.md))를 사용자 웹에서 호버·탭·스크롤 중 무엇으로 바꿔 보일지(모바일 포함), 이집트 21인만인지 `celeb_reality=FICTION` 전체인지 사용자가 정한다. 비교 화면은 대표 사진과 각성 이미지를 인물 단위로 붙여 보인다.
- **서점 추천사 감상배경 재작성** — 알라딘 추천사를 출처로 둔 감상 6,404행 중 1,720행을 [서점 추천사](../../project/celeb/celeb-02-03-content-review.md#25-서점-추천사) 규칙으로 다시 써 반영했다. 이어서 DB에서 출처가 알라딘이고 감상배경이 이 형식이 아닌 행을 골라 진행한다. 착수한 컴퓨터의 임시 상태는 다른 컴퓨터에서 쓰지 않는다. 알라딘 수집 간격은 10초 이상 둔다. 같은 판본 제목의 판본 불일치 455건은 그대로 둔다.
- **ISBN-10·13으로 갈라진 작품 병합 잔여 14쌍** — 같은 셀럽의 서로 다른 감상 충돌 4쌍(당신이 남긴 증오, 설득의 심리학 1 20주년판, 플랫랜드, 베르가모의 페스트 외), 영어 판본 가드 9쌍, 집계 불일치 1쌍이다. 병합은 `merge-works.mjs`로 한다. 『최적의 건강을 위한 8주』 두 행은 케빈 로즈의 출처가 다른 감상이 양쪽에 달려 병합 도구가 거부하므로 감상을 하나로 합칠지부터 정한다. 『제르미날 1』 여러 행은 번역이 다른 판본이라 번역자 근거를 확인한 뒤 판본으로 묶는다.
- **한국어판이 틀렸던 작품 다섯 건** — 위키데이터 저작 768건의 원서·한국어판 짝을 모두 읽어 찾았다. 틀린 책에는 「다른 저작」 표시를 달았다. 맞는 번역본 네 건(『러브』 9788975275562, 『사르트르의 상상력』 9788991965362, 『방법서설』 9788931022759, 『산책 외』 9788970137377)을 `source-edition-batch.ts`로 등록하고 `reviewedRepresentativeReplacement`로 대표를 바꾸는 일이 남았다. 루터 『의지의 속박』은 한국어 단행본을 찾지 못했다.
- **판본별로 갈라진 같은 작품** — 서점 추천 대응에서 같은 제목·저자의 작품이 따로 있는 경우가 207건 나왔다(『그릿』 3개, 『히트 메이커스』 3개 등). 다시 조회해 `merge-works.mjs`로 합친다.
- **감상 도서 절판 잔여 170건** — 같은 작품의 판매 판본이 없음을 확인한 상태다. 신판이 나오면 다시 잡는다. 처리 규칙은 [콘텐츠 등록](../../project/celeb/celeb-02-02-content-registration.md) 「절판」 절이 쥔다.

# 콘텐츠 데이터 감사

이 문서는 인물과 콘텐츠의 관계, 작품 정체성, locale, 표지 데이터를 함께 대조해 잘못 연결되거나 근거 없이 채워진 값을 찾고 보완하는 규칙을 쥔다.

데이터의 기준과 검수는 [데이터 문서](../data/README.md)를 따른다.

실존 인물의 관계 채택 근거는 [`celeb-02-01-content-research.md`](celeb-02-01-content-research.md), 작품·판본·외부 메타·locale 규칙은 [`celeb-02-02-content-registration.md`](celeb-02-02-content-registration.md), `review`·`review_en` 문장은 [`celeb-02-03-content-review.md`](celeb-02-03-content-review.md)가 정본이다. 등장 관계와 설명은 [`celeb-02-05-figure-books.md`](celeb-02-05-figure-books.md)를 따른다.

## 1. 감사 대상

감상 관계 감사는 `celeb_tier`가 가른다.

| 티어 | 관계 데이터 | 감사 범위 |
|---|---|---|
| `full` | `celeb_contents` | 모든 감상 관계와 연결 작품·locale |
| `light` | `celeb_contents` 없음 | 0건 확정 여부와 실제 관계 부재. 관계가 있다면 티어·트리거 불일치로 보고 |

등장·연관 도서 감사는 `figure_book_contents`·`figure_book_characters`를 본다. 이 카탈로그는 실존 축과 무관하게 모든 인물에 붙을 수 있으므로, 관계가 있는 인물이면 티어와 관계없이 감사 대상이다.

등장 작품도 `contents`·`content_locales`의 작품 정체성과 판본 규칙은 공유한다. 다만 인물이 작품을 감상한 것이 아니므로 `source_url`·`review`를 요구하거나 `celeb_contents`로 옮기지 않는다.

`celeb_reality='FICTION'`은 `celeb_contents`를 쓰지 않으므로 감상 관계 감사에서 관계 부재가 정상이다. 실존·전승 판정 자체는 이 문서의 감사 대상이 아니다.

## 2. 감사 절차

### 2.1 Phase 1: 현재값을 빠짐없이 불러온다

대상의 `celebs.id`·`celeb_tier`·`celeb_reality`를 먼저 고정한 뒤 해당하는 관계, `contents`, 모든 `content_locales`를 함께 조회한다.

- 감상 관계는 `celeb_contents → contents → content_locales`를 본다.
- 등장·연관 도서는 `figure_book_characters → figure_book_contents → contents → content_locales`를 본다.
- 판본이 있는 작품은 `figure_book_editions`와 연결 상품도 조회한다. 카드에 없는 구판과 비활성 상품 이력을 빠뜨리지 않는다.
- locale이 없는 작품도 결과에서 사라지지 않도록 LEFT JOIN한다.
- 수정 전 관계 ID·콘텐츠 ID·서버의 현재값을 조회해 변경 대상을 고정한다.

관계 행과 locale의 존재·부재를 모두 목록에 올렸을 때 조회가 끝난다.

### 2.2 Phase 2: 인물과 작품의 관계를 검증한다

full의 각 `source_url`을 열어 인물의 실제 감상·선호 또는 감상을 바탕으로 한 평가·추천과 대상을 확인한다. 개별 제목이 없으면 [대표 작품 기준](celeb-02-01-content-research.md#대표-작품)으로 판정한다. HTTP 응답만으로 통과시키지 않고 본문을 대조한다.

출처 점검 스크립트도 대상 인물과 이 룰북에 맞춰 임시로 생성하며, 생성·폐기는 감상경위 문서의 배치 규칙을 따른다. 기존 링크의 본문을 확인하고, 문제가 있는 항목만 대체 출처를 찾는다.

- 링크가 열리지 않으면 접근 제한인지 확인하고 같은 발언의 다른 공개 경로나 대체 원출처를 찾는다. 열람 실패만으로 감상 근거가 없다고 판정하지 않는다.
- 대체 출처가 뒷받침하는 범위로 `review`를 고친다. 기존 글의 과장·오역까지 입증하려 하지 말고, 확인된 감상은 살리고 근거 없는 부분은 덜어낸다.
- 추가 조사 후에도 개별 작품이나 대표 대응의 근거를 확보하지 못하면 서비스에 남길 근거가 부족한 감상 관계로 폐기한다. 이는 실제로 감상하지 않았다는 단정과 구분한다.
- 상태가 출처에 나타난 실제 감상 여부와 맞는지 본다. 허용값과 공개 목록·집계 기준은 [감상 관계](../data/data-02-content.md#2-감상-관계)를 따른다. 감상 예정이라는 의사만 확인되는 관계는 상태값과 무관하게 제외한다.
- `review`와 요청 범위의 `review_en`이 출처에 없는 동기·영향·감정을 보태지 않았는지 확인한다.
- 원문·번역으로 등록된 리뷰는 [완성된 리뷰 규칙](celeb-02-03-content-review.md#2-완성된-리뷰의-원문과-번역)에 따라 검수한다.
- 감상경위의 화자·시점 보존과 문장, 같은 인물 내 표현 반복은 [검수할 문제유형](celeb-02-03-content-review.md#51-검수할-문제유형)에 따라 점검한다.

등장·연관 도서는 작품 안에서 인물의 실제 등장 여부, `relation_type`, 순서를 확인하며, 폐기된 `description`·`description_en`은 `NULL`이어야 한다. 같은 세계관에 속한다는 이유로 관계를 통과시키지 않는다.

### 2.3 Phase 3: 작품 정체성과 판본을 검증한다

제목·원저자·원제·외부 ID·ISBN·본문 범위를 대조해 연결된 `contents`가 실제 작품과 같은지 확인한다.

- 번역자·출판사·표지·장정만 다른 판본이 별도 작품으로 중복되지 않았는지 본다.
- 원전·판본과 시리즈 대표 정리는 [인물 도서의 작품·판본·상품 규칙](celeb-02-05-figure-books.md)을 따른다. 첫 권이나 전체 시리즈로 대표를 모은 사실만으로 권별 작품 결손이라고 판정하지 않는다. 실제 ISBN·판본 범위·감상 출처의 실독 범위가 보존됐는지 확인하고, 독립 선집·해설·재화의 오귀속은 구분해 교정한다.
- 한 locale 안의 제목·저자·ISBN·출판사·표지가 같은 판본에서 왔는지 확인한다.
- ISBN은 카드·판본·대표값 후보 모두 공통 [ISBN 검증 함수](../../../packages/content-search/src/book-isbn.ts)의 `toIsbn13`으로 검사한다. ISBN이 아닌 공급자 코드는 `sources.provider_product_id` 등에 보존하고 ISBN 칸에서는 제거한다. 실재 ISBN 없는 카탈로그의 제목·출판사·표지는 유지한다.
- 외부 메타와 표지 출처의 허용값은 등록 문서와 [`../platform/platform-05-external-services.md`](../platform/platform-05-external-services.md)를 그대로 적용한다.

동일 작품 여부를 확정하지 못하면 작품 행을 임의로 합치거나 교체하지 않는다. 기존 도서 감상 관계의 소급 정비는 해당 룰북에 따라 추가 조사 후 연결 교정이나 감상 관계 폐기까지 처리한다.

### 2.4 Phase 4: locale과 표지를 검증한다

locale은 실제 언어판 카드와 등록 규칙에 따른 표시용 제목 행을 구분해 검사한다. ko·en 한쪽이 없다는 사실만으로 결손 판정을 내리지 않는다.

- 실제 판본을 확인하지 못했으면 등록 문서의 표시용 제목 행 규칙을 따른다. `sources.primary='none'`과 허용된 제목 표식으로 구분하고, ISBN·출판사·표지는 비우되 확인된 소개·번역문·출처는 보존한다.
- locale별 제목·저자·ISBN·표지가 실제 같은 판본인지 확인한다.
- 표지를 확인할 수 없고 `sources.thumbnail='confirmed_unavailable'`로 기록됐다면 정상 예외로 둔다.
- 다른 판본의 표지를 쓰려면 그 판본의 ISBN과 메타도 함께 맞아야 한다.
- `verified=false`만으로 판본이 화면에서 숨겨지는 것은 아니다. 실재 여부가 모순된 판본은 실제 소비 코드의 노출 경로와 참조를 확인하고, 참조를 보존하면서 노출용 판본에서 분리한다.
- 전체 한영 감사를 요청받았다면 `review`와 `review_en`을 각각 같은 근거 범위에서 검사한다. 한국어만 감사하라는 요청에서는 영문값을 만들거나 고치지 않는다.

`review_en`은 `content_locales`의 en 행과 별개인 인물×작품 관계 값이다. 영문판 locale의 유무만으로 `review_en`의 정상 여부를 판정하지 않는다.

### 2.5 Phase 5: 확인된 오류만 고치고 재조회한다

조회·보고만 요청받았다면 값을 쓰지 않는다. 보완·반영이 범위에 포함된 경우에도 출처와 작품 정체성이 확인된 오류만 수정한다.

기존 카탈로그 교정의 미리보기는 [`guarded-catalog-repairs.mjs`](../../../sw/web-bo/scripts/figure-books/lib/guarded-catalog-repairs.mjs)의 `planGuardedCatalogRepairs`를 쓴다. `guardedCatalogRepairs`는 실제 쓰기 함수이며 `apply:false`·`dryRun:true`를 거부한다. 병렬 반영은 대상 소유와 쓰기 차례를 확보한 뒤 실행하고, 보호 검사에 막혀 롤백된 변경은 미반영으로 보고한다.

- 관계 수정은 인물 ID와 콘텐츠 ID를 함께 고정한다. 기존 관계 ID·`created_at`, 기여자·회원·자식 참조와 나머지 정상 감상을 보존한다.
- 실제 출처의 다른 화자 발언을 인물의 독서로 잘못 옮긴 관계는 현재 행 전체와 화자·본문 위치를 검수한 뒤 폐기한다. 작품 병합의 검수된 오귀속 제거 경로를 쓴다.
- locale 수정은 콘텐츠 ID와 locale을 함께 고정한다.
- 영어 항목의 ISBN이 다른 언어판으로 확정돼 제외된 경우, 같은 작품의 정상 한국어판을 보존하고 `reviewedDisplayTitleConversion` 검수로 영어 항목을 표시용 제목으로 바꾼다. 기존 제외 근거와 두 판본의 출처를 대조하며, ISBN·출판사·표지·구매 링크를 함께 비운다. 제외 근거만 붙이면 상세 화면에는 잘못된 ISBN이 남을 수 있다.
- 제외 판본을 대표하던 언어 카드를 이미 등록·검수된 정상 판본으로 바꿀 때는 `reviewedRepresentativeReplacement`에 실제 판본 ID와 독립 출처를 명시한다. 제외 근거와 실제 판본은 보존하며, 기존 제외 판정을 복원하는 검수와 구별한다.
- 기존 유효값을 빈 문자열·`null`로 덮지 않는다.
- 기존 영문 BOOK의 소개에 다른 판본 문구가 섞였으면, 현재 ISBN과 일치하는 실제 OpenLibrary 판본 응답의 서지 사실로 바로잡을 수 있다. `guarded-catalog-repairs.mjs`의 제공자 서지 설명 검수를 쓰며, 이를 독립 본문·완역·축약 여부의 근거로 확대하지 않는다.
- 감사 중 새 추천 후보 작품, 진행 상태, 작업 큐를 만들지 않는다. 승인된 교정 범위에서 서로 다른 실재 저작이 섞인 것이 확인되면 등록 규칙에 따라 분리 복원하고, 각 관계는 출처가 특정하는 저작에만 연결한다.
- 반영 뒤 같은 조건으로 다시 조회해 관계·작품·locale이 의도한 ID에 남았는지 확인한다.

추가 조사가 끝나지 않았거나 반영 검증에 실패한 항목은 미해결로 보고한다. 조사를 마친 관계는 복구·교정·폐기 판정과 실제 DB 상태를 대조하고, 수정한 모든 값이 재조회 결과와 일치해야 감사가 끝난다.

## 3. BOOK 언어 카드 전수 센서스

인물 단위 감사와 별개로 BOOK 언어 카드 전체를 기계로 훑는 기준이다. 감지 기준은 교정 후보를 찾는 단서이며, 제목 문자나 ISBN 국가군만으로 언어·작품 오류를 확정하지 않는다. 카드를 만든 여러 배치가 같은 경로(카카오 제목 검색으로 수입 원서를 `ko`에 저장, OpenLibrary ISBN을 언어 확인 없이 `en`에 저장)를 써 왔으므로 새 배치가 들어오면 다시 돈다. 스크립트는 `sw/web-bo/scripts/figure-books/`에 있고 `sw/web-bo`에서 `node --env-file=.env scripts/figure-books/<파일>`로 실행한다.

| 감지 항목 | 기준 | 판정 |
|---|---|---|
| `ko` 카드 영문 제목 | `title`에 한글이 없음 | 한국 ISBN이면 카카오 ISBN 역조회로 제목이 맞을 때 정상(「1Q84 1」). 그 외는 카카오 저자·제목 검색으로 한국어판을 찾아 교체하고, 없으면 한국어 번역 제목의 표시용 제목 행(`sources.title='translated'`)으로 바꾼다 |
| `ko` 카드 영문 소개문 | `description`이 `KAKAO`·`DAUM`·`OPEN`·NULL이 아니고 한글이 없음 | 결함. 본문 언어를 확인하고 올바른 언어로 옮기거나 번역한다. 유효한 소개의 보존·출처 처리는 등록 문서를 따른다 |
| `ko` 카드 ISBN 없음 | `isbn` NULL이고 표시용 제목 행이 아님 | 공급자 코드로 확인된 실재 구판이면 카탈로그를 유지한다. 그 외는 카카오 제목·저자·결합 질의로 한국어판을 찾아 채우고, 미확인이면 등록 규칙에 따른 표시용 제목 행으로 바꾼다 |
| `ko` 카드 비한국 ISBN | 978·979로 시작하는데 978-89·979-11이 아님 | 한글 제목에 영문판 ISBN을 복사한 카드(「고기를 먹어야 할까?」에 붙은 9781118278727). 한국어판을 찾아 교체하고, 없으면 ISBN을 비워 표시용 제목 행으로 바꾼다. 카카오가 옛 국내서에 주는 바코드형 13자리(2008238000098 등)는 ISBN이 아니므로 제외한다 |
| `en` 카드 비영어권 ISBN | 978-0·978-1·979-8 밖 | OL 작품→판본 경로로 `eng` 판본을 찾아 교체한다. OL 태그만 믿지 않고 제목 언어·출판사를 같이 본다. 못 찾으면 [`celeb-02-05-figure-books.md`](celeb-02-05-figure-books.md)「작품 정체성」의 미확인 `en` 처리 규칙을 따른다 |
| 언어 카드 0장 작품 | `content_locales` 행 없음 | 관계가 있으면 대표 ISBN으로 카드를 만든다. 관계·기록 참조가 전혀 없으면 해당 작품을 지운다 |
| 대표 ISBN 불일치 | `contents.external_id`가 어느 카드 ISBN과도 다름(카드에 ISBN이 하나도 없는 작품은 제외) | 같은 원전의 실재 구판이면 정상으로 보존한다. 다른 작품의 ISBN이 붙은 경우에만 정체성을 교정한다. 동일 원전의 중복은 출처로 확정한 뒤 `merge-works.mjs`로 통합하며, 대표값 충돌만으로 동일 원전이라고 단정하지 않는다. 회원 기록(`member_contents`)은 보존하고, `contents.record_count`는 셀럽 감상 수까지 합친 값이라 회원 기록 유무의 판정 기준으로 쓰지 않는다 |

- 정상 예외(결함으로 잡지 않는다): ISBN 없이 공급자 코드로 확인되는 옛 국내서 카탈로그(코드는 ISBN 칸에 넣지 않는다), 악보의 ISMN, 한국 ISBN을 단 영문 원문 POD(`en`만 둔다), 영어권 출판사(Springer·Tuttle·인도·싱가포르·홍콩 등)의 `en` 카드, 기관 선정 적재분에서 옮겨 온 수입 원서 `en` 카드(`sources.primary='kakao_book'`, `note`에 imported foreign edition — [`../service/service-03-01-curated-structure.md`](../service/service-03-01-curated-structure.md) 5-4).
- `celeb_contents.updated_at`은 수정해도 바뀌지 않아 변경 시점 근거로 쓰지 않는다. 책장 연결 여부는 번역 제목이 다를 수 있으므로 저자·원제로 대조한다.
- `content_locales.updated_at`은 갱신에도 바뀌지 않아 시각으로 변경을 추적할 수 없다. 갱신한 `ko` 행이 옛 값으로 돌아간 원인 미상 사례가 있다. 재발하면 원인을 찾는다.
- 동일 원전의 같은 번역은 대표 판본 하나로 정리하고, 축약본은 서비스 판본에서 제거한다. 기록이 확인한 실독 범위와 독립 저작은 보존한다. 정체성이 미확인인 행은 추가 조사한 뒤 처리한다.
- 집계: `locale-census.mjs`(전체·배치별, `--out`으로 목록 저장) · `locale-verify.mjs`(인물 연결분·비연결분 분리).
- 교정: `locale-plan-apply.mjs`(계획 JSON의 `koFix`·`koDel`·`enFix`) · `locale-restore.mjs`(지운 카드 복구·카드 0장 작품에 카드 신설) · `locale-display-title.mjs`(미확인 언어 카드를 표시용 제목 행으로 전환·신설) · `locale-dead-works.mjs`(참조 없는 카드 0장 작품 삭제 — `contents`를 가리키는 표 전부를 참조로 본다) · `../contents/display-names-apply.mjs`(표시용 행 저자명을 그 언어 표기로, ko 표시행 신설) · `../contents/book-availability-sync.mjs --aladin`(실판본 절판 표식, 표본 점검용). 모두 dry-run이 기본이고 `--apply`로 반영한다.
- 카카오 저자 검색은 결과 10건이 한도라 다작 저자(스티븐 킹)의 책을 놓친다. 제목 검색과 제목+저자 결합 질의를 함께 돌리고, 후보의 저자·역자·출판사로 동명이서를 가른 뒤 채택한다. 카드 제목만 보고 고르면 「열역학 강의」(플랑크)에 손탁의 교재가 붙는다.
- 소개 출처 재선정은 서버의 현재 `content_locales`와 `sources`를 조회해 판단한다.
- 새 카드의 소개 표식은 `@feelandnote/content-search/book-introduction`의 `fetchBookIntroduction({ isbn, locale })`로만 정한다. 소개를 받지 못하면 `description`은 NULL이다.
- 표시용 제목 행 판정은 `sources.primary='none'`이고 `sources.title`이 `translated`·`romanized`·`original` 중 하나일 때다. `sources.title`은 옛 등록 경로가 제목 필드의 출처 URL로도 쓰던 키라(3,788행) 값이 있다는 것만으로 표시행으로 보면 정상 한국어판에 `[no-ko]`가 붙는다. 웹 배지·검증 스크립트·배치 모두 같은 기준을 쓴다.

## 4. 보고

```text
## 감사 결과
| 콘텐츠 | 관계 근거 | 작품·판본 | locale·표지 | 문장 | 판정 |

## 수정 내역
| 대상 ID | 변경 전 | 변경 후 | 근거 |

## 미해결
| 대상 ID | 확인하지 못한 항목 | 필요한 확인 |
```

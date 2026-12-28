# 도서 소개 보완

서비스에 노출되는 책 가운데 소개가 없는 행을 채우거나 책장에서 빼는 규칙이다. 채널별 수집 특성과 번역·조사 작성의 일반 규칙은 [소개 수집 채널](celeb-02-06-content-introduction-sources.md), 판본·인물 연결은 [인물 도서](celeb-02-05-figure-books.md)가 쥔다. 남은 수와 다음 착수점은 [작품 소개 보완](../../continuous/cont-14-content-introductions.md)이 쥔다.

## 1. 대상과 집계

- 절판(`out_of_print`)과 번역본 없음 표시용 카드(`no-ko`·`no-en`)도 서비스에 노출되므로 소개 보완 대상에 포함한다. 언어 카드 행 자체가 없는 작품은 `missingLocaleRow`로 별도 집계하며 표시용 카드를 만든 뒤 보완한다.
- `pnpm contents:book-introductions`는 기본 선택판과 사용자가 고를 수 있는 다른 판본을 함께 본다. 전체 보완 대상은 `targetRows`, 언어별 `defaultMissing`은 기본 선택판의 소개 누락 수다. 본문도 언어에 맞는 출처 참조도 없으면 누락이다. 출처 표식만 있고 유효한 ISBN·소개 조회 주소가 없어도 누락이다.
- `KAKAO`·`DAUM`·`OPEN` 표식의 외부 원문이 지금 실제로 조회되는지는 검사하지 않는다. 집계가 0이어도 화면의 소개가 모두 정상이라는 뜻은 아니다.
- 다른 언어 판본만 있고 해당 언어 판본이 없는 작품은 카드 소개를 넣어도 상세에 나오지 않는다. 실제 판본까지 확인한 경우에만 검수 항목에 `catalogReview`를 지정해 판본을 함께 잇는다.

## 2. 채우는 순서

1. 검증한 제공자 본문을 먼저 쓴다. ISBN 일치 응답을 우선 채택하고, ISBN 없는 카드에는 판본 고유 서술이 없는 같은 저작 소개만 쓴다.
2. 반대 언어에만 본문이 있으면 번역한다.
3. 원문 소개가 없으면 조사 작성(`apply-book-research-introductions.ts --plan FILE --apply`)으로 채운다. 작품 정체를 확인할 수 있는 책부터 쓴다.

- 버리는 응답: 복각본 안내문(「selected by scholars」「scarce antiquarian」「pre-1923 reproduction」), 본문 발췌, 서지 규격, 형식적 안내 문구, 제목 반복, 추천사만 있는 응답, 판본 고유 문구. 비소개 판정 규칙은 `packages/content-search/src/book-introduction-contract.ts`(`isNonBookIntroduction`)를 단일 원천으로 두고 화면(`forLocale`)·블로그 반영·교체·조사 작성 스크립트가 공유한다.
- 복각본 ISBN의 수록 범위(권차·축약 여부)가 불명확하면 판본 서술 없이 저작 단위로만 쓴다.
- Google Books 무료 키의 일일 한도가 차면 ISBN 일치 응답을 받을 수 없다. 이때는 OpenLibrary 판본·원전 설명과 출판사·도서관·서평 페이지를 읽어 쓰고 그 페이지를 `sourceUrl`·`evidence`로 남긴다.
- 조사 작성의 근거 주소는 ISBN의 WorldCat 검색(`https://search.worldcat.org/search?q=bn:<ISBN>`)이나 카카오·위키백과 문서를 쓴다. OpenLibrary 주소는 교정 경로의 독립 출처 검사에서 거부된다.
- 조사 작성 분량은 공백 제외 한국어 150–450자, 영어 350–1,400자다. 한 행이라도 분량·대상이 맞지 않으면 그 묶음 전체가 반영되지 않는다.
- **분량을 맞추려고 어느 책에나 붙는 문장을 덧붙이지 않는다.** 한국어판 여부처럼 확인하지 않은 사실이 섞인다.
- 출판사 소개나 서평을 찾지 못한 실제 책은 확인한 서지와 인물 정보만 적고 자료가 없다고 밝힌다.
- 실제 책의 완전 낭독 오디오북(Library Edition, Bookcassette, CST 등)은 판매 형식만으로 빼지 않고 작품 소개를 쓴다.
- 인물이 직접 쓴 어린이 책, 인물 연결 없이 읽기 목록에 오른 그림책·동화, 영어 번역이 없는 외국어 원서가 읽기 목록에 오른 경우는 소개를 쓴다.
- 본문 검사(`forLocale`)는 영문 제목을 괄호로 많이 단 한국어 소개를 받지 않는다. 이런 행은 조사 작성이나 번역 경로로 채운다.
- `hasText` 대상은 저장된 출처 표식이 있어 수집 소개로 덮어쓰지 않는다. 비소개 판정 뒤 교체 경로로 처리한다.
- 출처가 CAPTCHA로 막혀도 화면은 소개 없음으로 확정하지 않고 다시 시도한다. 요청 실패만으로 기존 출처를 지우지 않는다.

## 3. 소개를 쓰지 않고 빼는 행

그 언어의 ISBN 행 전부(언어 카드와 판본 행)에 `sources.edition_selection_evidence`(`independent_selection_review`)를 붙여 책장에서 뺀다. 카드에도 근거를 붙여야 남은 카드가 대체 노출되지 않는다. 작품·관계·이용 기록은 지우지 않는다.

| 사유 | 대상 |
|---|---|
| `non_reading_product` | 미리보기·챕터 샘플러, 서점 진열대·묶음 박스, 판촉 스티커, 봉제 인형·담요 선물 세트, 빈 쪽 개그 노트·일지, 타로 덱, 다이어리, 구성 권을 알 수 없는 세트, 원작 낭독이 아닌 라디오 드라마 음원 |
| `editorial_exclusion` | 학습 해설·요약서(SparkNotes·Monarch Notes 등), 독서 모임 안내 책자, 자가출판 명언집·약력집·짜깁기 책, 위키 문서 편집 주문형 출판물, 저자·번역 표시 없는 주문형 복각본, 국내 전자책 출판사(부크크·유페이퍼·퍼플·퍼블리안·뉴가출판사 등)의 공유 저작물 재수록본, 씨엘·굿에듀러닝 PDF 소책자, 인물 이름이 제목의 비유로만 쓰인 책, 출간 예정으로만 남은 ISBN, 한두 곡짜리 연주용 악보, 내용을 확인할 수 없는 행 |
| `children_only`·`children_picture`·`graded_reader` | 인물을 다룬 어린이 전기·그림책·학습만화와 단계별 영어 읽기 교재 |
| `wrong_locale` | 다른 언어판(스페인어·프랑스어·독일어·베트남어·일본어·중국어)이나 한국어 제목 상품이 그 언어 행에 들어간 경우 |

- 어린이 전기·학습 총서는 작품 단위로 선정 제외한다. 원작 앵커(`workTitle`·`workCreator`)가 있으면 `contents.metadata.figureBook.workSelectionEvidence`, 없으면 해당 ISBN 행의 `sources.edition_selection_evidence`에 근거를 둔다. 새 필드를 만들지 않는다.
- 엉뚱한 인물에 붙은 비도서(제목의 낱말이 인물 이름과 겹친 악보·잡지·음악 이론서 등)와 인물 연결 없이 남은 문제집은 `guardedCatalogExclusions`의 `catalog_only`로 책장에서 빼고, 그 ISBN 행에 `non_reading_product`·`editorial_exclusion` 근거를 붙인다.
- ISBN도 작품 앵커도 없어 근거를 붙일 수 없는 값 없는 행(내용을 확인할 수 없는 악보·플레이스홀더)은 `guardedCatalogExclusions`의 `whole_work`로 작품째 지운다. 감상·이용 기록 같은 보호 참조가 있으면 가드가 막는다.

## 4. 출처 표식

- 영어 판본 행에 소개 대신 `KAKAO`·`DAUM` 표식만 있으면 영어 화면은 원문을 불러오지 않아 누락으로 잡힌다. 실제 소개로 바꾼다.
- 한국어 행의 같은 표식은 화면이 카카오·다음 원문을 불러오는 정상 참조다. 건드리지 않는다.

## 5. 이미 쓴 소개 고치기

`reviewedIntroductionCorrection`을 붙여 보호 반영(`guarded-catalog-repairs.mjs`)으로 고친다. 행 형태별 계약은 다음과 같다.

- 한국어 행에 ISBN이 있으면 ISBN 교정(`reviewedIntroductionCorrection`의 isbn·locale·editionTitle).
- ISBN 없는 한국어 카드이고 영어 카드에 ISBN이 있으면 `independent_locale_reference_introduction_review`.
- 작품 전체에 ISBN이 없으면 `independent_work_introduction_review`. 비우기(null)를 허용하지 않아 근거 있는 소개로만 바꿀 수 있다. ISBN 없는 판본 행도 같은 언어 카드를 참조하고 `editionId`를 명시하면 이 경로로 고친다. 어느 카드에도 저자가 없을 때만 `creatorUnrecorded: true`로 제목 결속을 허용하며, 저자를 새로 넣지 못한다.
- 두 ISBN 없는 경로 모두 행의 `sources.primary`(`none`·`kakao_book`·`openlibrary` 등)를 그대로 둬야 한다. 바꾸면 거부한다.

## 6. 잘린 소개

소개가 문장 중간에 끊겨 있으면 저장값이 잘린 사본이다. 원인과 채널 특성은 [소개 수집 채널](celeb-02-06-content-introduction-sources.md)이 쥔다. 새 대량 등록 뒤에는 끝이 문장이 아닌 240~262자 행과 정확히 500자·1,200자인 행을 먼저 뽑아 본다.

- 대조에 실패한 행은 도구가 그대로 둔다. 저장값과 다음 전문을 나란히 읽어 판단한다.
- 끝이 문장이 아니어도 추천사 출처(`-동아일보`), 수록작 목록, 인용 쪽수(`【389-390쪽】`)는 잘림이 아니다.
- 더 긴 원문이 없으면 마지막 완결 문장까지만 남긴다. 작품명 괄호 안의 느낌표에서 끊지 않도록 괄호 짝을 본다.
- 영문이 주인 한국어 행은 표식으로 바꾸면 화면이 거르므로 전문을 본문으로 저장한다.
- 잘린 영문을 번역한 행에는 끊긴 조각이 남는다(`Grammy Awar 후보`). 원문을 고치면 번역도 함께 본다.

## 7. 절차

`sw/web-bo`에서 실행한다. 입력 형식과 전체 옵션은 [실행 스크립트](../../../sw/web-bo/scripts/contents/book-introductions.mjs)의 `--help`를 본다.

```powershell
# 현재 남은 대상 집계
pnpm contents:book-introductions

# 현재 대상의 소개 원문 수집(새 책만: --content-id <작품 ID>, 이어 쓰기: --work-dir "<기존 작업 폴더>")
pnpm contents:book-introductions --collect

# 검수한 소개의 변경 내용 확인 → 반영
pnpm contents:book-introductions --reviewed "<검수 JSON 경로>"
pnpm contents:book-introductions --reviewed "<검수 JSON 경로>" --apply

# 잘린 소개: 미리보기로 사유별 건수를 본 뒤 --apply --backup-dir <작업 폴더>/_backup
pnpm contents:book-sources --content-ids-file <ID 파일> --include-stored --locale ko --limit 100000   # 저장 본문이 전문의 일부면 전문 출처로
pnpm contents:book-sources --content-ids-file <ID 파일> --kakao-to-daum --locale ko --limit 100000    # KAKAO 표식을 같은 ISBN의 더 긴 다음 전문으로

# 블로그 책 소개 서비스 반영 · 출판방식/복각본 안내문 계획 교체
pnpm contents:sync-blog-intros --from-blog-assets [--apply]                                           # 블로그 자산 또는 --summaries=<book-summaries.json> 반영
pnpm contents:replace-intros --plan=<검수 계획 JSON> [--limit=1] [--apply]                            # 출판방식·발췌·형식 안내문 일괄 교체(CAS·판본 동시 갱신)
```

- 어느 경우든 현재 DB에서 대상을 다시 읽는다. 수집한 소개는 같은 작품·ISBN·언어·본문 범위인지 읽고 검수한다.
- 반영 명령은 DB 재조회, 책장 선택 확인, 관련 캐시 갱신, 기본 선택판의 운영 상세 확인까지 한다. `catalogReview`를 지정하면 같은 카드·ISBN·제목·저자와 읽은 출처를 대조하고, 판본 연결 뒤에도 소개가 선택되는지 확인한다.
- 영상·게임·음악도 같은 출처 룰북을 쓰고, 검수한 소개는 `apply-media-introductions.ts --plan FILE --apply`로 반영한다.

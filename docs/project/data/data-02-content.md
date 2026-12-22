# 콘텐츠 DB

작품 원본과 언어별 메타, 회원·인물의 감상 관계, 인물 등장·연관 도서의 작품·판본·상품 구조를 설명한다. 작품 판정과 외부 API 사용법은 [`../celeb/celeb-02-02-content-registration.md`](../celeb/celeb-02-02-content-registration.md)와 [`../platform/platform-05-external-services.md`](../platform/platform-05-external-services.md)가 쥔다.

## 1. 작품과 locale

`contents`는 언어 중립인 작품 원본이다.

- `id`는 UUID 문자열이지만 컬럼 타입은 `text`다. 외부 서비스의 ISBN·TMDB·IGDB·iTunes 식별자는 `external_id`에 둔다.
- `type`은 `BOOK`·`VIDEO`·`GAME`·`MUSIC`이다.
- `member_count`·`celeb_count`·`record_count`는 관계 테이블에서 파생되는 개수다.
- 제목·제작자·표지·설명·ISBN·출판사·제휴 링크는 `contents`가 아니라 `content_locales`에 둔다.
- BOOK 한 행은 서비스에서 보여 주는 작품을 대표한다. 번역·출판사·장정·분권이 다른 판본 때문에 `contents`를 복제하지 않는다. 셀럽 감상의 대상은 작품 ID다. 현재 셀럽 감상 관계에는 특정 판본 ID를 저장하지 않으며, 확인된 번역·판본·읽은 범위는 감상경위와 출처에 남긴다. 책장에서 고른 판본은 표지·소개·구매 정보를 바꾸는 선택이며, 그 판본을 셀럽이 읽었다는 근거가 아니다.

첫 권·전체 시리즈의 대표 선정과 실제 판본·감상 범위 보존은 콘텐츠 등록·감사 룰북을 따른다.

`content_locales`의 PK는 `(content_id, locale)`이다. 한 작품에 한 언어만 있는 상태도 정상이며, locale 행이 없다는 이유로 작품 원본까지 누락시키면 안 된다.

| 필드 | 의미 |
|---|---|
| `title`, `creator`, `description` | 해당 언어의 표시 메타 |
| `thumbnail_url`, `isbn`, `publisher` | 해당 언어에서 확인한 판본 메타 |
| `affiliate_url` | 역사적 단수형 이름을 유지한 JSONB 배열. 일반 콘텐츠의 locale별 `{ platform, url }` 제휴 링크 |
| `sources` | 필드 출처를 보존하는 자유 JSONB. DB가 키 집합을 강제하지 않는다 |
| `verified` | `null` 미조사 / `true` 확인 / `false` 조사했으나 없음 |

`verified`의 세 상태를 boolean 두 상태로 합치지 않는다. `false`와 `null`은 재수집 여부가 다르다. 신규 수집 제공자와 `sources`에 남아 있는 과거 출처 문자열은 같은 집합이 아니므로, 신규 메타 정책은 외부 서비스 문서에서 확인한다.

ISBN 검증 기준은 [`packages/content-search/src/book-isbn.ts`](../../../packages/content-search/src/book-isbn.ts)가 쥔다. `content_locales.isbn`과 `figure_book_editions.isbn`의 DB CHECK도 이 기준에서 생성한다. [`scripts/oracle-db/content-isbn-check.ts`](../../../scripts/oracle-db/content-isbn-check.ts)는 SQL만 출력하며, 생성 결과는 [`20261002000000_content_isbn_valid.sql`](../../../sw/web/database/migrations/20261002000000_content_isbn_valid.sql)과 일치해야 한다.

관리자 판본 저장과 판본 배치는 [`book-edition-work.ts`](../../../sw/web-bo/src/lib/book-edition-work.ts)로 공식 ISBN의 원전 귀속을 대조한다. OpenLibrary의 원전 ID가 같다는 이유만으로 제목이 다른 판본을 연결하지 않는다. 다른 제목의 번역·분권은 서버에 보존한 독립 검수 근거가 해당 ISBN·공식 제목·전체 원저자·원전·본문 범위와 맞아야 저장할 수 있다. 시리즈의 권별 원전 ID·제목 차이는 서버의 독립 시리즈 검수 근거가 대표와 실제 권 양쪽에 맞을 때 허용한다. 합본 ISBN을 여러 원전이 공유하려면 서버의 독립 합본 검수 근거가 공식 판본·목차와 현재 ISBN 소유 원전 전체에 맞아야 한다. 시리즈·합본 판본 저장은 개별 원전 메타를 덮어쓰지 않는다. 근거의 필드와 허용 조건은 이 코드가 쥔다.

### 1.1 조회 경계

locale 행을 조건으로 `content_locales!inner` 조인하면 그 언어가 없는 작품이 결과에서 사라진다. 작품 목록은 `contents`를 기준으로 두고 locale을 LEFT JOIN한 뒤 요청 언어와 명시적인 fallback을 선택한다.

```sql
select content.id, locale.title, locale.creator
from contents as content
left join content_locales as locale
  on locale.content_id = content.id
 and locale.locale = :locale
where content.id = :content_id;
```

`contents` 생성만으로 locale 행이 생긴다고 가정하지 않는다. 등록 경로는 작품 원본과 확인된 각 locale을 함께 저장하고 다시 조회한다.

사용자 기록 등록도 기존 `contents.id`를 먼저 확인한다. 기존 작품을 재사용할 때는 회원 관계만 추가하며 메타를 다시 덮어쓰지 않는다. 신규 도서의 공식 메타 검증은 웹과 백오피스가 같은 [`external-book-input.ts`](../../../packages/content-search/src/external-book-input.ts)를 사용한다. 공식 제목에 명시된 원서·외국어판 표시를 한글 제목이나 국내 ISBN이라는 이유로 무시하지 않는다. 작품명·저자 성으로 원전을 추정해 자동 합치지 않는다.

## 2. 감상 관계

| 저장소 | 주체와 의미 |
|---|---|
| `member_contents` | 회원의 감상 상태·평점·리뷰·공개 범위 |
| `celeb_contents` | 실존 인물과 작품 사이의 출처 기반 감상 관계 |
| `records` | 회원의 노트·인용 기록 |
| `notes`·`note_sections` | 구조화된 감상 노트 |

감상 여부는 회원·셀럽 모두 공용 [`statuses.ts`](../../../packages/shared/src/constants/statuses.ts)의 두 상태만 사용한다. `FINISHED`는 감상함, 기존 저장값 `WANT`는 감상 안함이다. 감상문 없이 감상함을 선택할 수 있으며 감상문을 지워도 상태는 유지한다. 회원이 별점·감상문·짧은 반응을 저장하면 감상함으로 전환하고, 상태만 바꿀 때는 기존 감상 내용을 보존한다. 감상자·공개 셀럽 책장·전체 감상 권수는 감상함만 세며, 회원 목록은 선택한 감상 여부로 목록과 숫자를 함께 조회한다. 블로그의 전체 감상 도서 수와 글에서 소개한 권수는 구분한다.

`member_contents`와 `celeb_contents`는 각각 `(주체, content_id)` 관계를 한 번만 가진다. 회원 평점은 `member_contents.rating`에만 있으며 `celeb_contents`에는 평점이 없다. 인물 관계에는 `source_url`과 감상경위 `review`·`review_en`을 사용한다. 셀럽 감상 기록에는 개별 공개 범위가 없으며 `visibility`는 기존 조회와의 호환을 위해 `public`으로 고정한다. 비공개·팔로워 공개·NULL은 DB 제약으로 금지하고, 인물 자체의 공개 여부는 `celebs.publication_status`가 결정한다. 회원 감상 기록의 공개 범위는 별개다. 조사·등록·감상경위의 세부 경계는 [`../celeb/README.md`](../celeb/README.md)의 콘텐츠 문서군을 따른다.

첫 `celeb_contents` 관계가 생기면 DB가 `light` 인물을 `full`로 승격하고 0건 확정 시각을 비운다. `full` 전환에는 적어도 한 관계가 있어야 한다. 이 티어 의미는 [`../celeb/celeb-00-01-pipeline.md`](../celeb/celeb-00-01-pipeline.md)가 쥔다.

## 3. 인물 등장·연관 도서

인물의 등장·연관 도서 관계는 감상이 아니므로 `celeb_contents`를 사용하지 않는다. 이 카탈로그는 `celeb_tier`·`celeb_reality` 어느 쪽과도 무관하게 모든 인물을 연결한다 — 옛 이름 `fiction_source_*`가 "픽션 전용"이라는 오해를 낳아 `figure_book_*`로 정정했다.

```text
contents
  └─ figure_book_contents       작품을 카탈로그에 지정
       ├─ figure_book_characters  작품 ↔ 인물
       └─ figure_book_editions    작품 아래 실제 읽는 판본
            └─ figure_book_products  판본별 판매 상품과 교체 이력
```

- `figure_book_contents.content_id`는 `contents.id`를 재사용하는 PK다.
- `figure_book_characters`의 PK는 `(content_id, celeb_id)`다. `relation_type`은 `appearance`·`authored`를 허용하며 모든 인물 티어를 연결할 수 있다. `appearance`가 아닌 관계에서는 `description`·`description_en`이 모두 `NULL`이어야 한다.
- `figure_book_editions.id`가 판본 PK다. locale은 `ko`·`en`, `edition_kind`는 마이그레이션 CHECK 값만 허용한다. ISBN이 있으면 `(content_id, locale, isbn)`이 유일하다. ISBN 없는 판본은 이 유일성 조건에 들어가지 않는다.
- `figure_book_products`는 `edition_id`를 참조한다. 플랫폼은 `coupang`·`amazon`이며, 한 판본·플랫폼에는 활성 상품 하나만 허용한다. 공개 조회는 활성 상품만 노출한다.

작품 선정, 판본 범위, 등장 관계와 설명은 [`../celeb/celeb-02-05-figure-books.md`](../celeb/celeb-02-05-figure-books.md)가 유일하게 쥔다. 쿠팡 상품 검증은 `coupang-book-affiliate` 스킬을 따른다.

## 4. 플로우와 학습

- `flows`·`flow_nodes`·`flow_stages`·`flow_progress`·`saved_flows`: 콘텐츠를 순서와 단계로 묶는 플로우
- `academy_lesson_progress`: 학당 레슨 진행

`flow_nodes.content_id`는 `contents.id`를 참조한다. 옛 라우트 이름이 남아 있어도 DB 모델은 `playlists`가 아니라 `flows`다.

`flows.tiers`와 `flow_nodes.bonus_content_ids`, `tier_lists.tiers`·`unranked`, `faction_lv2.theme_book_ids`에도 작품 ID가 들어간다. 작품 통합은 [`merge-works.mjs`](../../../sw/web-bo/scripts/figure-books/merge-works.mjs)에서 이 배열을 포함한 실제 참조를 함께 옮긴다. 티어 편집은 읽어 온 기존 값과 저장 시점의 값을 비교하고, 작품 ID 조회 실패와 동시 수정 충돌을 사용자에게 반환한다.

배열 참조 경로는 [`content-array-references.mjs`](../../../sw/web-bo/scripts/figure-books/lib/content-array-references.mjs)가 쥔다. 감사·병합·[`DB 보호 SQL 생성기`](../../../scripts/oracle-db/content-array-reference.mjs)가 같은 경로를 사용하며, 생성 결과는 [`20261002000002_content_array_reference.sql`](../../../sw/web/database/migrations/20261002000002_content_array_reference.sql)과 일치해야 한다. DB는 존재하지 않는 작품 ID의 배열 저장과 배열에서 참조 중인 작품의 삭제·ID 변경을 거부한다. 실제 삭제·ID 변경은 동시 참조를 놓치지 않도록 `READ COMMITTED`에서 실행하며, 높은 격리 수준에서는 재실행 오류를 반환한다.

`activity_logs.content_id`는 현재 작품 ID를 참조하며 작품 삭제 시 `NULL`이 된다. 활동 기록 자체와 `target_id`는 보존한다. 입력 식별자의 원값은 `metadata.historicalContentId`에 남기고, 연결할 현재 작품이 없는 기록은 작품 카드로 반환하지 않는다.

백오피스에서 `node --env-file=.env --import tsx scripts/figure-books/audit.ts --integrity`를 실행하면 ISBN·카드·참조 배열·카운터의 문제 ID를 읽기 전용으로 확인할 수 있다. 여러 API 조회의 결과이므로 쓰기가 진행 중인 경우 원자적 스냅샷처럼 해석하지 않는다. 여러 원전을 묶은 실물 합본은 같은 ISBN을 공유할 수 있어 ISBN 겹침은 `reviewCandidates`로 따로 반환한다. 원전 동일성과 수록 범위의 판정은 콘텐츠 감사 룰북을 따른다.

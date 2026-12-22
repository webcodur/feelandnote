# 기관 선정 (`(main)/explore/works/curated/*`)

「기관 선정 (`(main)/explore/works/curated/*`)」 묶음: `service-03-01-curated-structure.md`(이 문서) · [`service-03-02-curated-collection.md`](service-03-02-curated-collection.md) · [`service-03-03-curated-operations.md`](service-03-03-curated-operations.md)

사용자 노출 명칭은 **「기관 선정」**이며, 코드 식별자는 `curator`/`curated_list`다. 작품 첫 화면과 기관 선정 허브가 같은 기관 탐색 화면을 쓴다. 탐색 공통 배치는 [service-01-01-explore-home.md](service-01-01-explore-home.md), 작품 모드의 다른 화면은 [service-02-library.md](service-02-library.md)가 쥔다.

## 1. 역할

기관·매체가 발표한 선정 목록으로 작품을 탐색한다. 인물의 감상 관계(`celeb_contents`), 회원의 개인 컬렉션(`flows`), 인물을 묶는 세력도감(`faction_lv2`)과 구분한다. 도서·영상·게임·음악을 같은 구조로 담으며 목록마다 매체와 주제 표식을 지정한다.

## 2. 선례 — 세력도감을 본떴다

세력도감은 **여러 인물을 하나의 묶음으로 진열**하는 완성된 기능이다. 인물→콘텐츠로 대상만 바꾸면 구조가 그대로 맞는다.

| 세력도감이 이미 푼 문제 | 그대로 쓴 답 |
|---|---|
| 묶음의 다국어 | 콘텐츠는 DB 이중 컬럼(`_en`), UI 라벨은 messages 파일. 폴백은 `en ?? ko` |
| 묶음 안에서만 감추기 | 연결 행에 `hidden`. **대상의 전역 status로 진열을 결정하지 않는다** — 그 실수로 인물 42명이 13개 테마에서 사라진 사고가 `getFeaturedFactions.ts` 주석에 남아 있다 |
| 묶음별 개별 설명 | 연결 행에 `note`·`sort_order` |
| 캐시 무효화 | 쓰기 액션마다 BO 화면 + web 캐시 태그를 함께 무효화. 변경 범위에 맞춰 태그를 고른다 |

**한 가지는 따르지 않았다.** 세력도감은 층마다 표를 갈랐다(`faction_lv1` 분류 → `faction_lv2` 세력 → `faction_lv3` 그룹). 여기서는 **기관과 목록의 성격이 다르므로**(기관: 국가·설립연도·성격 / 목록: 발표연도·선정 방식·근거) 역시 테이블을 갈랐다.

## 3. 데이터 구조 (구현 완료)

### 3.1 `curators` — 선정 주체

| 컬럼 | 비고 |
|---|---|
| `id` uuid PK / `slug` text UNIQUE | |
| `name` / `name_en` | |
| `kind` | CHECK 8종: `university` `media` `award` `organization` `community` `bookstore` `library` `festival` |
| `country` / `founded_year` | |
| `description` / `description_en` | |
| `logo_url` / `homepage_url` | |
| `logo_palette` jsonb | 로고 팔레트(`treatment`·`monochrome`·`accent`·`colors[{hex,weight}]`). null이면 기관 종류별 기본 배색. 아래 5.4 |
| `is_featured` / `sort_order` | |

### 3.2 `curated_lists` — 목록

| 컬럼 | 비고 |
|---|---|
| `curator_id` | FK → `curators` CASCADE |
| `slug` UNIQUE / `title` / `title_en` | |
| `description` / `description_en` | |
| `published_year` / `edition` | 발표 연도, 회차 표기 |
| `series_key` | **같은 목록의 해마다 다른 판을 묶는 열쇠.** 아래 2.4 |
| `method` / `method_en` | 선정 방식 |
| `source_url` | **NOT NULL.** 근거 원문 링크 |
| `cover_image_url` | |
| `is_ranked` / `is_annual` | 순위 있는 목록인가 / 해마다 갱신되는 상인가 |
| `content_type` | CHECK BOOK\|VIDEO\|GAME\|MUSIC. 기본 BOOK |
| `topics` text[] | 주제·장르 표식(`sf`, `horror`, `mystery`…). 비면 종합 목록. GIN 인덱스 |
| `is_featured` / `sort_order` | |

### 3.3 `curated_list_items` — 목록에 담긴 작품

| 컬럼 | 비고 |
|---|---|
| `list_id` | FK → `curated_lists` CASCADE |
| `content_id` | FK → `contents.id` SET NULL. **NULL 허용** |
| `raw_title` | **NOT NULL.** 목록 원문의 제목 |
| `raw_creator` | 목록 원문의 저자 |
| `rank` / `year` | 순위 / 수상 연도 |
| `note` / `note_en` | 선정 사유 |
| `hidden` / `sort_order` | |

**`content_id`를 NULL 허용으로 둔 것이 이 설계의 핵심이다.** 100선을 수집하면 상당수가 아직 우리 DB에 없다. 매칭된 것만 담으면 목록이 조각나 "100선"이라는 말 자체가 거짓이 된다. 원문 제목을 먼저 전량 적재하고 연결은 나중에 채운다. 실측으로 1차 수집 360항목 중 연결된 것은 149건(41%)이고, 나머지 211건은 원문 표기만으로 목록에 남아 있다.

🔴 **`UNIQUE(list_id, raw_title)`은 걸지 않는다.** 처음에 걸었다가 제거했다 — 서울대 100선에 오비디우스 『변신』과 카프카 『변신』이 **둘 다** 있다. 제목만으로 막으면 한 권이 통째로 사라진다. 중복 방지는 적재 도구가 제목+저자로 맡는다.

인덱스: `(curator_id, sort_order)` · `(list_id, sort_order)` · `(content_id) WHERE NOT NULL` · `(series_key, published_year desc) WHERE NOT NULL` · GIN `topics`

### 3.4 해마다 나오는 목록 — 두 종류를 구분한다

성격이 다르므로 담는 방식도 다르다. 실제 수집에서 둘 다 나왔다.

**해마다 통째로 갈리는 것** (대학 100선 개정판). 2024년판과 2025년판은 내용이 100권씩 다른 별개 목록이다.
→ 목록 행을 해마다 따로 만들고 `series_key`를 같은 값으로 두어 묶는다. `edition`에 판 표기. 화면에서 연도 전환.

**해마다 한두 편씩 쌓이는 것** (부커상). 1969~2025년 57년치가 목록 하나에 60항목으로 들어간다.
→ 목록 1행 + `is_annual=true` + 각 항목의 `year`. 연도별로 쪼개면 목록 57개가 각 1항목씩 갖는 꼴이 된다.

**기관이 판을 명시해 다시 발표한 경우에만 별도 목록으로 세운다.** 살아 있는 페이지의 특정 시점 전사본은 담지 않는다. 발표된 판만 목록으로 세운다(고려대 학과별 2020년 전사본을 담았다가 폐기한 선례).

### 3.5 RLS

세 테이블 모두 SELECT `USING (true)`, 쓰기는 `admin`·`super_admin`만. `faction_lv2`와 동일 패턴. 실측 확인: 테이블별 정책 4개(select 1 + admin 3).

## 4. 화면

### 4.1 사용자 웹

| 경로 | 역할 | 화면 |
|---|---|---|
| `/explore/works` · `/explore/works/curated` | 선정 목록 카드 격자. 기관·선정 목록 검색, 매체 선택, 국가·주제·기관 종류 선택 | `curated/CuratedHubView.tsx` · `CuratedListCard.tsx` |
| `/explore/works/curated/[curator]` | 기관 소개 + 그 기관이 낸 목록 전부 | `curated/CuratorView.tsx` |
| `/explore/works/curated/[curator]/[list]` | 목록. 데스크톱은 상자로 감싼 카드 격자, 모바일은 2열 격자·한 편씩 보는 펼침 선택 + 같은 계열 연도 전환 | `curated/CuratedListView.tsx` · `CuratedListGrid.tsx` · `CuratedListContents.tsx` · `CuratedListExpand.tsx` |

- 허브는 선정 목록 한 건이 카드 한 장인 격자(`CuratedListTile`, `CuratedGallery.module.css`)다. 카드는 기관의 정사각 로고 아래 목록명과 편수만 단다. 대표 작품 표지는 겹치지 않는다. 기관명은 화면에 쓰지 않고 화면낭독용 이름에만 넣는다. 다만 「올해의 앨범」처럼 같은 이름의 목록이 여럿 보일 때는 그 카드들의 편수 앞에만 기관명을 붙인다. 한 줄 장수는 인물 목록과 같이 모바일 3장에서 넓은 화면 6장까지다. 쪽 나눔은 기관 24곳 단위다(`CURATOR_PAGE_SIZE`). 카드를 누르면 그 목록으로 바로 가며, 기관 상세는 목록 화면에서 들어간다.
- 기관명·선정 목록명을 검색한다. 접속 국가의 기관과 국가 선택지를 먼저 두고, 각 묶음 안에서는 이름순으로 표시한다. 검색·조건·페이지는 URL에 보존하며 국가 조건을 자동으로 제한하지 않는다. 옛 `sort` 주소값은 무시한다. 허용값·조건 순서·페이지 크기는 `hub/curatorExplore.ts`가 쥔다.
- 매체는 하나를 고르는 모드이며 전체 선택은 없다. 조건은 국가 | 주제 | 기관 셋을 검색창 아래 줄에 각자 버튼으로 펼쳐 둔다(한 「필터」 버튼 안에 접지 않는다). 버튼은 고르기 전엔 조건 이름, 고른 뒤엔 값을 금색으로 보이므로 따로 조건 칩을 달지 않는다. 선택 창은 값마다 다른 조건·검색을 그대로 둔 채 그 값을 골랐을 때 남는 기관 수를 보이고, 0곳인 값은 잠근다. 골라도 목록이 그대로인 조건(게임·음악의 주제·기관 — 기관이 모두 시상 기관이고 주제가 없다)은 버튼을 잠근다. 선택지는 현재 매체의 목록에서 집계하며, 매체를 바꾸면 조건과 페이지를 초기화한다.
- 기관 로고·이름은 기관 상세로, 카드 안 각 목록은 해당 목록 상세로 연결한다. 기관 링크에는 매체·주제 조건을 넘긴다. 링크를 중첩하지 않으며 기관·목록 주소가 모두 첫 화면 HTML의 실제 `<a>`로 실린다.
- 기관 상세(`CuratorView`)는 큰 로고와 기관 소개를 나란히 놓고, 아래에 각 목록의 설명과 표지 미리보기를 담은 `CuratedListCard`를 진열한다. 선정 목록 상세(`CuratedListView`)도 머리말에 기관 로고·이름과 큰 제목을 이어받는다.
- 인물과 공유하는 검색 패널·카드 반응·스크롤 유지 규칙은 [탐색](service-01-01-explore-home.md)을 따른다. 로고 선택·표시 규칙은 이 문서의 「기관 로고」 절이 쥔다.
- 선정 목록 소개 아래 「전체 목록 다운로드」로 전체 공개 항목을 CSV로 받는다. 원문 제목·저자·순서와 기관·목록·출처를 담고, 순위·연도·선정 사유는 해당 값이 있을 때 함께 싣는다. 미연결 작품도 포함하며 숨긴 항목은 제외한다. 다운로드 조회는 화면의 구간·조회 상한과 별개로 전량 페이징한다. 한글은 UTF-8 BOM으로 저장하고 파일명·열 제목은 화면 언어를 따른다. 형식은 `lib/library/curatedListCsv.ts`, 다운로드 주소는 `/api/curated-lists/[curator]/[list]/download`가 쥔다.
- 조회는 `sw/web/src/actions/library/curated.ts` 하나가 전담한다(허브·기관·목록·전체 목록 다운로드·작품 역조회). 캐시 태그는 `CACHE_TAGS.CURATED`다. DB 조회의 `error`는 행 없음과 구분해 던져야 하며, 일시 장애를 빈 기관·빈 목록으로 바꾸어 7일 캐시에 저장하지 않는다. 이 오류 미캐시 규칙의 회귀 검사는 `sw/web/src/actions/library/curated.cache.test.ts`에 있다.
- 작품 모드 첫 화면(베스트셀러) 아래 「주제별 탐색」 카드에서 들어온다(26.09.28까지는 작품 첫 화면이었다). 기관별 전체 보기와 개별 목록 주소는 유지하며 탐색·푸터 링크는 `navigation.tsx`가 쥔다.
- 🔴 **주소 짝 검증** — 목록 화면은 주소의 기관과 목록이 실제로 맺어진 짝인지 확인하고 어긋나면 `notFound()`로 보낸다. 확인하지 않으면 아무 기관 이름으로나 남의 목록이 열린다.
- 미연결 작품은 링크로 감싸지 않고 흐리게 두며 "아직 등록되지 않은 작품"을 붙인다. **목록에서 빼지 않는다.**
- 사이트맵에 기관·목록 주소를 개별 등재한다(`sw/web/src/lib/sitemap.ts`의 `fetchCuratedPaths`). "서울대 권장도서 100선" 같은 검색어와 정면으로 맞는 자리다.

**작품 상세 연결** — `ContentDetailPage.tsx`에 「선정 이력」 구획을 넣었다(`CuratedEntriesSection`). `getContentDetail`의 `Promise.all`에 조회를 더하고 `ContentDetailData.curatedEntries`를 늘린 구조로, 등장인물 구획과 같은 모양이다. 순위가 있는 선정을 앞에 놓아 훈장처럼 읽히게 정렬한다.

아코디언 제목은 `DecorativeLabel`이 **글자 사이를 벌려** 그린다(「선 정 이 력」). HTML에서 제목을 문자열로 찾을 때 연속 검색이 실패하므로 없는 것으로 오판하지 마라.

### 4.2 백오피스

`sw/web-bo`의 `/curated`에서 기관·목록 원장을 조회하고, 기관·목록 메타와 목록 항목을 직접 편집한다. `/curated/[listId]`에서는 원문 제목·저자·순위·연도·선정 사유·숨김 여부를 고치고, 기존 `contents`를 검색해 목록 항목에 연결하거나 해제한다. 기관과 목록을 새로 만들 수 있으며, 목록 삭제는 항목까지 함께 지우는 확인 작업이다.

적재가 끝난 목록의 원본은 DB다. 보정·노출 설정·콘텐츠 연결은 백오피스에서 한다. 저장 뒤에는 `curated` 캐시를 무효화한다.

적재 스크립트가 쓰는 파일은 전부 `sw/web-bo/scripts/curated/.tmp/`에 둔다. git이 무시하는 일회성 작업 폴더다. 적재 대기 수집 JSON은 `lists/`, 한국어 제목 답변은 `korean-titles/`, 중복 행 수리 계획·백업은 `split-rows/`에 두고, 실행 보고는 폴더 바로 아래에 생긴다. 작업이 끝나면 폴더째 지운다. 🔴 이미 있는 slug를 `curated:import`로 다시 넣으면 항목을 전량 교체하고 JSON에 없는 칸을 비운다 — 백오피스에서 고친 숨김·선정 사유·순위·로고가 사라진다.

## 5. 미결정
- 목록 대표 이미지의 규격. 세력도감은 1080×1080 정사각이지만 목록은 가로 배너가 어울릴 수 있다.
- **세종도서 도입 여부.** 심사로 뽑는 상이 아니라 정부가 사들여 배포하는 지원 사업이라 성격이 다르다. 대한민국학술원 우수학술도서(교육부 위탁 연례 심사)도 같은 논점이며, 담는다면 출처는 `nas.go.kr` 공식 목록, 연도별 목록 + 공유 `series_key`로 담는다.
- 아쿠타가와상 132건처럼 로마자 표기만 남은 항목을 일본어 서지로 되짚을지. 카카오·Open Library로는 길이 없다.

## 6. 정한 것

- 목록에 걸려고 등록했다가 어디에도 이어지지 못한 책은 지우지 않고 둔다. 나중에 다른 목록에서 쓰일 수 있다.
- 기관 페이지에 읽음 체크·달성률 같은 상호작용을 더하지 않는다. 기관 52곳 중 47곳이 목록 하나뿐이라 기관 페이지는 허브에서 목록으로 가는 통과 지점이고, 거기에 기능을 쌓는 것은 엉뚱한 자리를 키우는 일이다.

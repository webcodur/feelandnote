# SEO

「SEO」 묶음: `ops-02-01-seo-metadata.md`(이 문서) · [`ops-02-02-seo-principles.md`](ops-02-02-seo-principles.md) · [`ops-02-03-seo-search-engines.md`](ops-02-03-seo-search-engines.md) · [`ops-02-04-seo-crawl-surface.md`](ops-02-04-seo-crawl-surface.md)

사이트맵·robots·메타데이터·구조화 데이터·검색엔진 등록과 색인 운영 규칙이다. 일일 작업은 이 문서의 「일일 SEO 실행」을 따르고, 엔진별 마지막 접수·다음 주소·미확정 주소는 [색인·수집 신청](../../continuous/cont-04-google-indexing.md)이 쥔다. 작업 중 주소별 상태는 OS 임시 작업 폴더에서만 유지하며, 검색 노출·색인의 날짜별 실측을 이 문서에 쌓지 않는다.

인물 상세의 감상 목록은 초기 본문과 같은 데이터·순서로 JSON-LD를 만든다. 후속 기록은 「감상 기록 전체 보기」에서 `/celeb/<slug>/records/<page>`로 연결한다. 각 쪽은 감상·출처와 이전·다음 링크를 HTML에 싣고, 한국어·영어마다 자기 canonical과 hreflang을 제공한다. 페이지 크기는 `recordsPageData.ts`의 `RECORDS_PAGE_SIZE`가 쥔다. [Google 크롤 가능한 링크](https://developers.google.com/search/docs/crawling-indexing/links-crawlable) · [구조화 데이터 정책](https://developers.google.com/search/docs/appearance/structured-data/sd-policies)

## 1. 브랜드·사이트명 단일원천

브랜드 표기 규약은 문서 문자열이 아니라 코드가 쥔다.

**영문 브랜드는 `feelandnote`, 한글 브랜드는 `필앤노트`다.** 이름·주소·검색용 별칭은 `packages/shared/src/constants/site-brand.ts`가 쥐고 사용자 웹과 백오피스가 함께 쓴다. 공식 표기와 다른 이름은 검색용 별칭에도 넣지 않는다. `alternateName`은 검색엔진이 사이트명으로 선택할 수 있는 후보이며 과거 이름의 보관함이 아니다. 로고는 `feel`·`and`·`note` 세 span을 공백 없이 붙여 DOM 텍스트가 한 단어가 되게 한다. 언어별 소개 문장은 locale 메시지가 쥔다.

같은 날 함께 반영한 조치 두 가지다. ① 미들웨어 matcher가 `.txt`·`.xml` 같은 확장자 경로를 건너뛰어 `/llms.txt`가 `locale="llms.txt"`로 레이아웃까지 와 홈 HTML을 200으로 돌려주던 소프트 404를 `[locale]/layout.tsx`의 locale 검증(`hasLocale` → `notFound`)으로 막았다. 루트 레이아웃이 던진 404는 Next 기본 404 셸로 나가며 상태 코드·noindex만 필요하므로 별도 루트 not-found를 두지 않는다. ② 홈의 오늘의 인물 구획을 `data-nosnippet`으로 감쌌다. `site:` 결과에서 홈 설명이 그날 인물의 소개문(프레디 머큐리)으로 나왔기 때문이며, 색인·순위와 무관한 미리보기 통제다.

| 무엇 | 단일원천 |
|------|----------|
| 서비스 이름·주소·검색용 별칭·공식 블로그 주소 | `packages/shared/src/constants/site-brand.ts` |
| 정본 URL·기본 사이트명·검색 별칭·Organization/WebSite JSON-LD 생성 | `sw/web/src/lib/seo.ts` |
| locale별 홈페이지 제목·내부 페이지 제목 템플릿·설명·H1·가시 별칭 | `sw/web/messages/{ko,en}/core.json`의 `site` |
| 홈페이지 자기참조 canonical·hreflang | `sw/web/src/app/[locale]/(main)/page.tsx` → `getLocalizedAlternates('/')` |
| 내부 페이지 제목 접미사 적용 | `sw/web/src/app/[locale]/layout.tsx` → `title.template` |
| 홈페이지 가시 브랜드·접근성 제목 | `sw/web/src/components/features/home/HomeBrandHeader.tsx` |
| 홈 구획 순서·목차 라벨·구획별 더보기 대상 | `sw/web/src/components/shared/hubSectionUtils.tsx`의 `HOME_SECTIONS` |

운영 규칙:

1. `WebSite` 구조화 데이터는 도메인 홈페이지(`/`, `/en`)에서만 출력한다. `Organization`은 공통 레이아웃에서 출력한다.
2. 두 구조화 데이터는 반드시 `lib/seo.ts`의 같은 이름·별칭 상수를 사용한다. 문자열을 페이지에 다시 적지 않는다.
3. 홈페이지는 설명형 절대 제목을 사용하고, 내부 페이지는 locale별 짧은 브랜드 접미사를 자동으로 붙인다. 개별 메시지에 같은 브랜드 접미사를 또 넣지 않는다. 인물 상세만 예외로 접미사 없이 절대 제목을 쓴다(아래 「인물 상세 메타데이터」).
4. 한국어 화면의 한글 표기, 영문 워드마크, 붙여쓰기 별칭 `feelandnote`가 같은 서비스임을 홈페이지 가시 텍스트와 `alternateName`으로 함께 밝힌다.
5. `meta keywords`는 Google 색인·순위 신호가 아니다. 메시지에 남은 keywords 배열을 브랜드 회복 수단으로 간주하지 않는다.

## 2. 인물 상세 메타데이터

인물 상세의 제목과 설명은 `sw/web/src/lib/celeb/meta.ts`가 만들고, 메타 태그 조립은
`celeb/[slug]/celebPageMetadata.ts`가 맡는다.

Google은 `<title>`이 길거나 틀에 박혀 있으면 화면에서 크게 보이는 문구로 제목을 바꿔 쓴다.
`headline`을 이름 앞에 두면 검색 결과 제목에서 이름이 빠지므로 이름을 앞세운다.
제목을 바꾼 뒤의 재수집 신청은 [Google·네이버 일일 색인 신청](../../continuous/cont-04-google-indexing.md)이 쥔다.
그래서 제목은 이름을 앞쪽에 두고, 한국어는 쉼표로 여러 토막을 내지 않으며, 제목의 말이 화면 머리
(수식어·이름 h1·`headline`·건수 줄)에도 보이게 한다. [Google — Title links](https://developers.google.com/search/docs/appearance/title-link)

| 대상 | 제목 | 설명문 |
|---|---|---|
| 독서 감상 기록 있음 (`BOOK > 0`) | 이름·수식어와 추천도서·읽은 책 건수(여유 폭이 있으면 타 분야 꼬리 추가). 책 1~2권은 숫자 생략 | 요청 언어의 bio 전문 |
| 독서 감상 기록 없음 (`BOOK = 0`, 영상·음악·게임만 있는 인물 포함) | 이름, headline. 없으면 확인된 등장 작품, 수식어, 이름 순으로 보완한다 | 요청 언어의 bio 전문 |

분기는 실제 독서(`BOOK`) 감상 기록 유무 하나만 사용한다. 영상·음악·게임 감상 기록만 있는 인물은 `headline` 신원 제목을 사용한다. full/light와 REAL/BOTH/FICTION은 제목·설명 분기에 쓰지 않는다. 등장·집필 도서는 감상 건수에 포함하지 않는다. 셀럽 감상 기록의 공개 범위는 [인물 감상 데이터](../data/data-02-content.md)가 쥔다.

설명은 headline·대표 감상작·기능 문구를 조립하지 않는다. bio가 없거나 공백뿐일 때만 같은 언어의 인물 안내 전문을 사용하며, 둘 다 없으면 이름·수식어 등 기존 신원 대체값으로 보완한다. 소개와 안내를 첫 문장·글자 수·검색 결과 폭으로 미리 자르지 않는다. 표시할 스니펫은 검색엔진이 결정한다. 공백과 끝 문장부호만 정리한다.

- 감상 기록 제목에는 수식어(`title`)를 이름 뒤 괄호로 붙인다. 이름만으로는 누군지 모를 인물이 많아서다.
  수식어는 화면에서 이름 위에 얹는 딱지라 문장 속 꾸밈말로 두면 어색하거나(「MS 설립 빌 게이츠가」)
  뜻이 갈린다(「「레미제라블」 빅토르 위고가 감상한」). 조사는 괄호 앞 이름에 맞추고, 괄호는 동명이인도 가른다.
- 감상 기록이 없는 인물의 제목은 `이름, headline`에서 끝낸다. 「~의 이야기」를 붙이면 headline이 「~의 X」로 끝나는
  인물은 「의」가 겹치고(「조조의 책사의 이야기」), 서술형 headline은 문장이 깨진다.
- 인물 상세 제목에는 브랜드 접미사를 붙이지 않는다(`celebPageMetadata.ts`의 `title.absolute`).
  검색 결과의 사이트 이름은 Google이 홈페이지의 `WebSite` 구조화 데이터·제목·헤딩으로 정하므로 인물 제목의
  접미사는 그 신호가 아니다. [Google — Site names](https://developers.google.com/search/docs/appearance/site-names)
  접미사 7자는 수식어와 건수에 쓴다. 03-26 전역 접미사 제거와 4월 노출 급락은 시기만 겹쳤고
  같은 기간 서비스 장애로 인한 빈 본문 재수집이 더 유력한 원인이다. 잃는 것은 「필앤노트 + 인물명」
  질의에서 제목이 브랜드와 맞지 않게 되는 점이다.
- headline이 없을 때 보완하는 《등장 작품》은 `rankSourceWork`가 고른다. 위키데이터에 잡힌 작품, 원제·원저자가 기록된 번역본, 그 밖의 책,
  다시 쓴 책(retelling)·ISBN으로만 식별되는 요즘 책 순이다. 목록 차례만 보던 때 제우스의 원전이 《일리아스》가 아닌 책으로 나갔다.
- 영어 제목은 `Name: headline`이 64자를 넘으면 `Name: title`로 줄인다(`EN_TITLE_MAX_CHARS`). 검색 결과 한 줄에 64자는 들고 76자는 잘렸다.
- 인용문과 모든 인물에 똑같이 붙는 안내 문구(「한 페이지에서 살펴보세요」 등)는 설명문에 넣지 않는다.
- 인물 허브 `/explore`의 메타 설명은 검색용으로만 사용하고 본문 상단에 소개 문단을 추가하지 않는다. 한국어 서비스 안내는 존댓말로 쓴다.
- Daum의 본문 지정 클래스 `daum-wm-content`는 셀럽 상세의 인물 소개에 붙인다. 소개가 없으면 완성된 신원 구획을 지정한다. 첫 책의 소개·감상문이 인물 문서 본문으로 선택되는 것을 막고, 변경 뒤 웹마스터 문서분석에서 실제 선택 결과를 확인한다.
- 영문 화면에서 한국어로 대체된 인물 안내·bio는 설명문에 싣지 않는다(`translationFallbacks`).
- 화면 머리의 건수 줄은 `full` 인물에만 `HeroIdentity.tsx`가 그리고, 문구는 제목과 같은
  `formatCelebRecordCounts`를 쓴다.

구조화 데이터는 모두 `Person`을 중심 엔터티로 유지한다. `full`의 공개 감상 기록만
`ItemList`로 연결하고, `fiction`의 원전·등장 작품은 `CreativeWork.character`로 인물과 잇는다.
픽션 프로필의 서사 기준 연도와 배경 국가는 실제 생몰일·국적이 아니므로 해당 값을
구조화 데이터에 선언하지 않는다. canonical·hreflang·Open Graph·Twitter 문구도 같은
제목과 설명을 공유한다.

## 3. 인물 상세 밖 페이지 메타데이터

- **메타데이터는 `<head>`에 있어야 한다.** Next.js는 `htmlLimitedBots`에 든 봇에만 메타데이터를 기다려
  `<head>`에 싣고, 나머지는 해석이 늦으면 본문 뒤쪽으로 스트리밍한다. 기본 명단은 JS를 실행한다는 이유로
  Googlebot을 뺀다. 감사 때 기관 선정 약 70쪽의 title·description·canonical이 `<head>`에 없었다(재요청 때는
  있었다 — 캐시가 식은 요청에서만 난다). Google은 `<head>` 밖의 rel=canonical을 무시하므로 `next.config.ts`가
  `Googlebot`을 Next 기본 정규식 앞에 이어 붙인다. 이 설정은 기본 명단을 대체하므로 기본 정규식을 빼지 않는다.
  [Google — rel=canonical](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls)
- **기관 선정** — 기관 상세 제목은 `기관명: 목록1, 목록2 외 N개`(`lib/library/curatedMeta.ts`, 접미사를 뺀 폭
  24). 기관명만 쓰던 제목(「CNN」)은 무엇이 있는 페이지인지 알리지 못했고, 실제 검색어는 목록 이름이다.
  목록 이름 앞의 기관명은 뗀다(「칸 영화제: 황금종려상」). 떼면 토막만 남는 이름(「여성문학상 수상작」→「수상작」,
  「Women's Prize for Fiction」→「for Fiction」)은 떼지 않고 기관명 머리도 두지 않는다(`curatedListSubject`).
  기관·목록 설명은 머리 문장 — 목록은 「누가 낸 무슨 목록, 수록작 N편·개·장」, 기관은 「이 기관의 선정 목록: …」 —
  뒤에 소개문 요약을 잇는다(`leadDescription`). 게임·음악 수상 목록의 소개문은 상 이름 없이 연도로 시작해
  소개문만으로는 무슨 상인지 몰랐다. 화면의 소개문은 고치지 않는다. 소개문 전문(170~690자) 대신
  `toSeoSummary`(`lib/seo.ts`)가 남은 폭 안에 드는 앞 문장까지만 싣는다.
  해마다 발표하는 수상 목록(`isAnnual`이고 기관 종류가 시상 기관·영화제, `isAwardHistoryList`)은 제목을
  `역대 {목록} 수상작 N개 · {기관}`로 쓴다 — 「GOTY 수상작」「황금종려상 수상작」이 실제 검색어다. 기관명을 붙여 폭 24를
  넘으면 기관명을 뗀다. 영어는 `{목록}: Every Winner`. 목록 이름 끝의 「수상작」「Winners」는 떼고 붙인다. 설명은
  「{기관} {목록} 역대 수상작.」 뒤에 「최근 수상작: 〈A〉, 〈B〉.」를 잇는다. 연도는 쓰지 않는다 — 시상식 해와 출시·개봉 해 중 무엇을
  기준으로 삼는지가 목록마다 다르다. 허브의 영화·게임·음악 화면은
  `metaTitleByMedia`와 실제 기관·목록 수로 만든 설명을, 2쪽부터는 제목 끝에 `· N쪽`을 붙인다(정본 규칙은
  「내부 링크 통로」의 기관 선정 허브).
- **작품 첫 화면은 베스트셀러다**(`/explore/works`). 검색 제목·설명은 기관 선정이 아니라 분야별 순위와 그 출처를
  말한다(`library.meta`). 불후의 명작은 「주제별 탐색」 카드 문구(`library.hub.classics*`)가 짧은 안내라
  검색용 문구를 따로 둔다(`library.popular.classicsMeta*`).
- **제목은 본문 + 사이트명 접미사 하나다.** 메시지에 `| 인물`·`| 작품` 같은 중간 구획을 넣지 않는다
  (「세력도감 | 인물 | 필앤노트」). 하위 화면이 허브 이름을 이어 쓰는 경우(`세력 · 세력도감`,
  `강좌 - 분야 | 학당`)가 있으므로 허브 `metaTitle`은 짧은 이름으로 두고, 허브 자체의 긴 제목은 따로 둔다
  (`explore.faction.hubMetaTitle`).
- **쿼리로 갈리는 주소는 제목·설명도 갈린다.** 분야별 챔피언 4개 주소는 `metaTitleByType`·
  `metaDescriptionByType`을 쓴다. 설명이 없는 페이지는 사이트 공통 설명을 물려받아 홈과 중복되므로
  (세력도감이 그랬다) 실제 섹션 이름과 규모로 설명을 만든다.
- **인원·건수를 문구에 박지 않는다.** 「1,000명 이상」은 실제 인원의 몇 분의 일이 된 채 남아 있었다.
  디렉토리처럼 화면이 이미 세는 값이 있으면 그 값을 넘기고, 없으면 숫자 없이 쓴다.
- 노출 용어는 [platform-02-code-rules.md](../platform/platform-02-code-rules.md) 「사용자 노출 용어」를 따른다(셀럽 → 인물,
  Celebrity → Figure). 한국어 조사가 붙는 이름은 `withParticle`을 쓴다(「빌 게이츠이」 교정).
- **공유 정보(og·twitter)의 제목·설명·주소는 레이아웃에 두지 않는다.** 레이아웃(`[locale]/layout.tsx`)은 대표 이미지·
  사이트명·로케일만 두고, 제목·설명은 Next가 각 페이지의 title·description으로 채운다. 레이아웃에 두면 자기
  openGraph가 없는 모든 페이지가 홈 제목·홈 주소로 공유됐다. 페이지는 제목·설명만 다시 적는 openGraph를 선언하지
  않는다 — 선언하면 레이아웃 값을 통째로 덮어 대표 이미지가 빠진다.
  자기 그림이 있는 인물·작품 상세만 openGraph를 통째로 선언한다.
- **기관·목록 상세의 h1은 기관명·목록명이다.** 배너 이름은 클라이언트에서 채워져 서버 HTML에서 「기관 선정」으로
  굳으므로, 이 주소에서 배너는 제목 요소를 내려놓고(`BannerHeading asHeading`) 본문 머리가 h1이 된다.
- 한 페이지의 h1 여러 개는 검색 결함으로 보지 않는다. Google은 h1 개수를 문제 삼지 않는다고 밝혔다
  ([Search Engine Land, 2019 Mueller 답변](https://searchengineland.com/multiple-h1s-wont-get-in-the-way-of-your-seo-google-says-322909)).
  직군 명부의 배너 h1과 「지도자 인물」 h1이 그렇다. 탐색 배너 h1에 허브 이름이 섞여 「탐색 분야별 챔피언」으로
  읽히는 문제는 배너 머리(`BannerHeading`)가 경로 줄과 제목을 나누는 작업에서 다룬다.

## 4. 설명문은 끝난 문장만 싣는다

인물 설명은 앞 절의 bio·인물 안내 전문 규칙을 따른다. 그 밖의 페이지 검색 설명을 「…」로 자르지 않는다. 소개문을 줄일 때는 폭 안에 통째로 드는 앞 문장까지만 잇고,
첫 문장부터 넘치면 그 페이지의 머리 문장만 둔다. 작품 이름·인용 속 마침표와 「…」는 원문이므로 괄호·따옴표 안과
영어 약어(no.·Dr.·U.S.) 뒤에서는 문장을 끊지 않는다. 문장 나누기와 폭 어림은 `lib/seoSentences.ts`
(`splitSentences`·`summarizeSentences`·`appendWithinSnippet`)가 쥐고 `toSeoSummary`·신화·세력 메타가 함께 쓴다.
검색 결과 설명 두 줄은 한글 한 자를 1로 친 폭 84로 어림한다(`SNIPPET_WIDTH`). 기관 선정 설명은 종전대로 160자 안에서 줄인다.

설명은 백과사전 첫머리처럼 무엇인지와 누가 있는지만 말한다. 「봅니다」「모았습니다」「살펴보세요」처럼 페이지가 하는 일을
말하거나 권하는 문장은 넣지 않는다. 새로 쓰는 설명은 소개글과 같은 「-다」체로 맺는다. 명단·판본처럼
자주 바뀌는 수(인원·책 수)도 넣지 않는다 — 검색 결과는 다음 방문까지 옛 숫자를 보인다. 한 해에 한 번 바뀌는 수상 목록의
수상작 수는 제목에만 둔다.

## 5. 신화·세력도감

26.09.29 전까지 신화 78편은 `/explore/myth` 한 주소를 정본으로 나눠 썼고, 세력 188개 주소는 사이트맵에도 서버 HTML의
링크에도 없었다. 「오디세이아 줄거리」로 찾아올 페이지가 없었던 것이다.

- **주소** — 신화는 `/explore/myth/<slug>`, 세력은 `/explore/faction/<slug>`가 정본이다. 옛 `/explore/myth?myth=<slug>`는
  미들웨어가 나머지 조건을 실은 채 308로 옮긴다. 화면 동작과 h1은 [탐색](../service/service-01-02-explore-myth.md) 「신화 주소」가 쥔다.
- **제목** — 실제 검색어를 쓴다. 신화는 `{이름} 줄거리와 등장인물`(영어 `{Name}: Story and Characters`), 세력은
  `{이름}: {대표 2명} 등`, 이야기 속 세력은 `{이름} 등장인물: …`이다. 세력 이름과 같은 사람(「임꺽정」)은 제목에서 빼고,
  접미사를 뺀 폭 24를 넘으면 대표를 한 명으로, 그래도 넘치면 `{이름} 주요 인물`로 둔다. 첫 화면은 `hubMetaTitle`을 쓴다. 지역별 신화 페이지는 두지 않는다 — 「일본 신화」「그리스 신화」
  같은 기존 신화 한 편과 검색어가 겹친다.
- **설명** — `{한 줄 정의}.`로 연다(`faction_lv2.headline`, 규격은 [탐색](../service/service-01-03-explore-faction.md) 「한 줄 정의」) — 이름은
  제목이 이미 말하므로 되풀이하지 않는다. 뒤는 「만나 보세요!」로 끝내는 초대 문장이다(앞 절의 권유 금지에서 이 자리만 예외다):
  그룹이 둘 이상이면 「그룹1, 그룹2, 그룹3 등으로 나뉜 인물들을」을 싣고, 그룹 이름이 이미 사람을 가리키면(들·진·사상가 꼬리 등)
  「…로 나눠 만나 보세요!」로 줄인다. 그룹이 없거나 하나뿐이면 제목·한 줄 정의가 부르지 않은 사람으로 「…도 만나 보세요!」를 잇고,
  부를 사람도 없으면 「{이름}의 인물들을 만나 보세요!」로 끝낸다. 영어는 같은 구조를 「Meet …!」로 옮긴다.
  한 줄 정의가 없으면 이름과 소개글의 끝난 문장으로 시작한다. 첫 화면 설명은 지역·분야 이름만 싣는다.
  조립은 `lib/atlasMeta.ts`가 쥔다.
- **통로** — 탐색의 `?mode=myth`·`?mode=faction`에 표시하는 공용 전체 목록(`AtlasCatalog`)과 인물 상세의 「소속 신화·세력」 링크(`RelatedFigureLinks`)가
  한 편 주소로 가는 서버 HTML 링크다. 각 상세는 전체 목록으로 돌아가는 링크를 제공한다. 선택기 창은 누른 뒤에만 그려져 통로가 아니다.
- **사이트맵** — 화면이 여는 것과 같은 조건(신화는 `published`, 세력은 `is_featured`, 숨기지 않은 인물 한 명 이상)만
  `core.xml`에 싣는다(`lib/sitemap.ts`의 `fetchAtlasPaths`).

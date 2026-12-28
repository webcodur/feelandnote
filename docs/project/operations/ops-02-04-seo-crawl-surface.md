# SEO — 사이트맵·피드·로봇

「SEO」 묶음: [`ops-02-01-seo-metadata.md`](ops-02-01-seo-metadata.md) · [`ops-02-02-seo-principles.md`](ops-02-02-seo-principles.md) · [`ops-02-03-seo-search-engines.md`](ops-02-03-seo-search-engines.md) · `ops-02-04-seo-crawl-surface.md`(이 문서)

## 1. 내부 링크 통로

사이트맵은 "URL이 있다"만 알린다. **어느 페이지가 중요한지는 내부 링크가 말한다.** 인물 1,858명
전원이 `/explore/directory` 한 장에서만 링크되던 때, 링크 1,777개가 한 곳에 몰려 모든 인물이
똑같이 1/1777이었고 크롤러는 크롤 순서를 정할 근거가 없었다. 작품 사이트맵 제외(08-14)와 별개
축의 병목이라 통로를 층으로 나눴다.

| 층 | 화면 | 인물 링크 | 단일원천 |
|---|---|---:|---|
| 1 | 홈 | 6 (검색 급증순) | `components/features/home/HomeFigureLinks.tsx` |
| 2 | `/explore` | 24 (최근 30일 조회순, 유동) | `app/[locale]/(main)/explore/sections.tsx`의 `FigureLinksSection` |
| 3 | `/explore/directory` | 전량 + 직군 명부 15장으로 분기 | `app/[locale]/(main)/explore/directory/` |
| 4 | 인물 상세 ↔ 인물 상세 | 최대 12 (공개 관계 인물) | `app/[locale]/(main)/celeb/[slug]/RelatedFigureLinks.tsx` |

- **직군 명부**(`/explore/directory/{profession}`): 직군 목록은 `CELEB_PROFESSIONS` 상수가 쥔다.
  상수 밖 값은 404다. 15장 × ko·en = 30 URL을 `core.xml`에 싣는다. 초성이 아니라 직군으로 쪼갠
  이유는 "기업가 인물 목록"이 실제 검색어와 이어지고 "ㄱ"은 그렇지 않기 때문이다.
- **관계 링크**: 관계 그래프(`RelationGraphSection`)는 모달로만 이동해 크롤러에게 막다른 길이다.
  서버가 이미 들고 있는 `profile.relations`에서 `slug`가 있는(=공개) 인물만 골라 실제 `<a>`로
  세운다. 추가 조회는 없다.
- **기관 선정 허브**(`/explore/works/curated`): 작품 첫 화면(`/explore/works`, 베스트셀러)의 「주제별 탐색」
  카드에서 한 층 아래로 들어간다. 격자는 선정 목록 카드(`CuratedListCard`)이고, 카드마다 목록 상세와 기관 상세
  주소가 실제 `<a>`로 HTML에 실린다(링크 안에 링크를 넣지 않는다). 한 쪽에 12개라 나머지 목록은 쪽 링크와
  매체 칩(`?media=`) 링크 뒤에 있다. 그래서 **매체(도서 밖)·쪽 주소는 자기 주소를 정본으로 둔다** — 1쪽으로
  모으면 2쪽부터의 목록 링크가 정본이 아닌 화면에만 남는다. 검색·국가·주제·기관 조건은 그 매체의 첫 쪽으로
  모은다. 규칙은 `lib/library/curatedMeta.ts`의 `resolveCuratedHubMeta`가 쥔다.
  [Google — 쪽 나눔](https://developers.google.com/search/docs/specialty/ecommerce/pagination-and-incremental-page-loading)
  모든 기관·목록 주소는 `core.xml`에도 있다. 클릭 뒤에 생기는 모달의 링크만으로 검색 접근이 보장된다고
  판정하지 않는다.
- **카테고리 탭도 링크여야 한다**: 탭이 `onClick` 상태 전환이면 선택된 탭의 내용만 HTML에 실린다.
  `<Link href>`로 세우고 `onClick`에서 `preventDefault` 하면 사용자 경험은 그대로면서 나머지 탭이
  크롤러에 보인다(`components/ui/CategoryTabFilter.tsx`). **접힌 것은 없는 것이다** — 아코디언·모달·탭·
  「더 보기」 뒤에 링크를 두면 색인에서 사라진다.
- **신화·세력 주소**로 가는 전체 목록과 인물 상세의 소속 링크는 「신화·세력도감」 절이 쥔다.
- **홈 인물 링크는 빼지도 늘리지도 않는다**: 홈을 개편해도 인물 링크 구획은 남긴다. 늘리면 링크 하나의 무게가
  옅어지고 화면에는 명단 벽이 선다. 커버리지는 3층(직군 명부)이 맡는다.

## 2. 사이트맵

- **데이터·XML 단일원천**: `sw/web/src/lib/sitemap.ts`
- **정본 주소 동기화**: 사이트맵의 한영 주소는 페이지 메타와 같은 `getAlternates`를 쓴다. 기관 선정의 매체별·쪽별 주소는 매체별 공개 기관 수와 `CURATOR_PAGE_SIZE`, `resolveCuratedHubMeta`로 산출하고, 영향력 분야별 주소는 `INFLUENCE_RANKING_FIELDS`·`getInfluenceRankingHref`를 쓴다.
- **조회 실패**: DB 설정 누락·조회 실패·중간 페이지 실패는 빈 XML이나 부분 XML로 바꾸지 않는다. 하위 사이트맵 라우트는 `503`·`Cache-Control: no-store`·`Retry-After`를 반환한다.
- **인덱스 라우트**: `sw/web/src/app/sitemap.xml/route.ts` → `https://feelandnote.com/sitemap.xml`
- **하위 라우트**: `sw/web/src/app/sitemaps/[name]/route.ts` → `/sitemaps/*.xml`
- **방식**: PostgREST API 직접 fetch(DB SDK는 메타데이터 라우트에서 동작하지 않았음)
- **캐시**: 인덱스·하위 파일 모두 `revalidate = 86400` (ISR 하루. Next.js route config 정적 분석 때문에 두 route 파일의 값은 숫자 리터럴이어야 하며, 데이터 fetch 주기는 `lib/sitemap.ts`가 쥔다)
- **URL 구성**: 정적 탐색·기관 선정·직군 명부·신화·세력 한 편 주소는 `core.xml`, 공개 인물 상세는 Google용 우선 명단 `celebs.xml`에 담고 각 경로가 ko·en 2 URL로 나간다. 네이버용 `naver.xml`은 `core` 경로와 전체 인물의 한국어 주소만 hreflang 없이 담는다. 현재 건수는 XML에서 확인한다. 작품 첫 화면(베스트셀러, `/explore/works`)·불후의 명작(`?mode=classics`)·기관 선정은 `core.xml`에 따로 등재한다. 옛 베스트셀러 주소 `/explore/works/popular`(`mode` 없음)는 `/explore/works`로 영구 이동하므로 싣지 않는다. 베스트셀러의 분야(`?category=`)는 외부 차트를 옮겨 보여 주는 화면이라 정본을 `/explore/works` 하나로 모은다.
- **분할 구조**: 인덱스는 `core`·`celebs` 2개 파일을 가리킨다. 네이버용 `naver.xml`은 인덱스·robots.txt에 넣지 않고 네이버 서치어드바이저에만 등록한다. 작품 사이트맵(`contents-*`)은 없다.
- **인물 우선 명단**: Google용 `celebs.xml`은 전체 인물이 아니라 우선 명단이다. 전체를 내밀면 Google이 앞부분만 읽고 멈춰 대부분이 「Google에 알려지지 않은 URL」로 남는다. Google은 사이트가 내미는 주소 목록을 크롤링 요청량의 가장 큰 통제 요소로 꼽는다([크롤링 예산 관리](https://developers.google.com/crawling/docs/crawl-budget)의 perceived inventory). 명단 크기는 시작일부터 날짜로 저절로 커지고, 구성은 최근 방문 상위 몫과 공개 기록 상위 몫으로 재생성 때마다 DB에서 다시 뽑는다. 사람이 고칠 값은 없으며 시작일·크기·증가율·몫은 `sw/web/src/lib/sitemapCelebPriority.ts` 상수가 쥔다. 명단 밖 인물도 noindex·robots 차단 없이 열려 있고 내부 링크(인물 명부·관계·영문판)로 닿는다. 위키 유명도 같은 외부 스냅숏은 쓰지 않는다 — 갱신을 사람이 해야 해서 자동 방식이 깨진다. 회복 판정은 명단 안 페이지의 색인 비율로 하고, 속도 조정은 상수 하나로 한다.
- **작품 상세 제외**: `/content/{uuid}`는 사이트맵에 넣지 않고 페이지 자체도 `noindex`다. 본문이 외부 서지와 겹치고 제출 URL의 대부분을 차지했다. 되돌리려면 작품 상세가 고유한 본문을 갖췄음을 먼저 보인다.
- **분할 이유**: 종전 단일 파일은 9.21MiB로 네이버의 10MB 제한 직전이었다. 작품 제외 후에는 여유가 크지만, 인물 증가에 대비해 인덱스 구조는 유지한다. 기존 제출 주소 `/sitemap.xml`은 인덱스로 그대로다. [네이버 서치어드바이저 — RSS 및 사이트맵 제출](https://searchadvisor.naver.com/guide/request-feed)
- **등재 기준**: 인물은 active이면서 `INDEXABLE_TIERS`에 포함된 티어만(`naver`). `celebs`는 그중 우선 명단이다(위 항목). 현행 인물 티어는 모두 고유한 상세 정보를 제공하므로 색인하며, 페이지 robots 기준과 사이트맵 기준은 같은 상수를 쓴다. 작품은 등재하지 않는다(위 항목)
- **리다이렉트 스텁 제외**: `/explore/feed`·`/explore/celebs`·`people`·`figure`·`celeb-feed`·`top-by-type`, `/agora` 미등재
- **페이지네이션**: PostgREST 기본 제한 1,000행 → 1,000행씩 반복 fetch
- **hreflang**: ko, en, x-default. 페이지 HTML은 각 `generateMetadata`의 `alternates`가 같은 https 주소로 선언한다. next-intl 미들웨어의 `Link` 응답 헤더는 프록시 뒤 요청 주소로 만들어져 `http://`로 나가므로 `i18n/routing.ts`의 `alternateLinks: false`로 끈다.
- **lastModified**: 인물은 `celebs.updated_at ?? created_at`을 사용한다. `updated_at`은 트리거 `touch_profile_updated_at`이 조회수·접속 시각·slug를 뺀 실제 열 변경에만 올린다. 정적 경로·기관 선정 화면은 정확한 수정 시각을 산출할 수 없어 기록하지 않는다. `new Date()` 폴백으로 매 재생성마다 "방금 수정됨"을 신고하지 않는다.

## 3. RSS 피드

- **파일**: `sw/web/src/app/feed.xml/route.ts`
- **URL**: `https://feelandnote.com/feed.xml`
- **내용**: 최근 등록 셀럽 100명 (created_at DESC)
- **캐시**: `revalidate = 3600` (ISR 1시간)
- **디스커버리**: `[locale]/layout.tsx` metadata → `alternates.types` → `application/rss+xml`
- **브랜드**: 공통 `site-brand`의 한국어 이름·영문 이름·서비스 주소를 사용한다.
- **등록처**: 네이버 서치어드바이저 RSS 제출란, Daum 웹마스터의 RSS/리스트 Seed 입력란. 네이버 접수 여부는 [색인 신청](../../continuous/cont-04-google-indexing.md)이 쥔다.

## 4. IndexNow

- **키**: `4f3c45379c68dc5a57ad8927e92dda93`
- **키 파일**: `sw/web/public/4f3c45379c68dc5a57ad8927e92dda93.txt`
- **유틸**: `sw/web-bo/src/lib/indexnow.ts` → 인물 변경은 `notifyCelebIndexNow(slug)`, 그 외 주소 통지는 `notifyIndexNow(paths)` (호출 주체가 BO이므로 web이 아니라 web-bo에 있다)
- **대상 엔진**: 네이버, Bing, Yandex 등 IndexNow 지원 엔진. 공용 접수 한 번을 참여 엔진이 공유하므로 같은 변경을 엔진별로 중복 전송하지 않는다([공식 FAQ](https://www.indexnow.org/faq)).
- **영문 주소는 통지하지 않는다.** 참여 엔진이 접수 주소를 공유해 네이버에도 가며, 네이버에는 한국어 주소만 보낸다. 영문 주소의 Bing 신청은 「일일 SEO 실행」이 맡는다.
- 백오피스는 로컬에서 운영 DB를 수정하므로 개발 환경에서도 통지한다.
- `updateCeleb`의 공개 인물 정보 저장과 `toggleCelebStatus`의 active 전환은 운영 캐시 갱신 뒤 한국어 정식 주소를 통지한다. 통신 실패·비정상 응답은 경고로 남기되 이미 저장한 인물 정보를 실패 처리하지 않는다.
- 스크립트·SQL로 인물을 공개하거나 고치면 백오피스를 거치지 않으므로 그 작업에서 `sw/web-bo`의 `pnpm celeb:indexnow <slug…> --execute`로 통지한다. slug 목록 파일은 `--file <경로>`로 준다.
- 통지는 재수집 요청이며 검색엔진의 실제 재크롤·색인·대표 이미지 반영을 보장하지 않는다.
- **평상시에는 변경된 URL만 증분 통지한다.** 사이트 전역 변경(브랜드 메타·구조화 데이터, 인물 제목·설명문 전량 개편, 새 주소 묶음 개설)일 때만 해당 사이트맵 전량을 통지한다. Google은 같은 날 사이트맵 재제출(`sitemaps.submit`)과 URL 색인 요청으로 처리한다([Google 일일 색인 신청](../../continuous/cont-04-google-indexing.md)). Bing·네이버 콘솔의 사이트맵은 다시 제출하지 않는다.
- 사이트맵에서 제외한 작품 URL은 통지하지 않는다.

## 5. Robots

- **파일**: `sw/web/src/app/robots.txt/route.ts`(텍스트 응답·Daum 공개 인증 주석), `sw/web/src/lib/robots.ts`(크롤링 규칙)
- **URL**: `https://feelandnote.com/robots.txt`
- **Daum 인증**: 발급 화면의 공개 확인 문구를 응답 하단에 그대로 둔다. 로그인 PIN은 코드·문서에 보관하지 않는다. Next 메타데이터 자동 직렬화는 인증 주석을 출력하지 않으므로 명시적 텍스트 라우트를 사용한다.
- **일반 크롤러(`*`)**: `allow: /` + `crawlDelay: 1`. Disallow는 아래.
  - 시스템: `/private/`, `/admin/`, `/api/`
  - 인증: `/login`, `/signup`, `/reset-password` (각각 `/en` 접두 변형 포함)
  - 개인: `/*/reading`, `/*/chamber`, `/*/merits`
  - 기타: `/notifications`, `/search`, `/lab` (`/en` 접두 변형 포함)
  - 쿼리: `/*?*search=`, `/*?*sortBy=`, `/*?*sort=`, `/*?*page=` — **무한 조합을 만드는 파라미터만** 차단한다. `/*?` 전면 차단은 `?category=`가 붙은 콘텐츠 상세 내부 링크까지 크롤 불가로 만들어 색인을 무너뜨린다
  - 기관 선정 허브의 한영 매체·쪽 주소는 자기 canonical을 가진 공개 화면이라 더 긴 Allow로 연다. 검색·국가·주제·기관·정렬 필터는 더 긴 Disallow로 차단한다. 필터 키는 `CURATED_FILTER_KEYS`를 메타데이터와 공유한다.
- **검색·답변·사용자 요청 크롤러 9종**: `OAI-SearchBot`, `ChatGPT-User`, `Claude-SearchBot`, `Claude-User`, `PerplexityBot`, `Perplexity-User`, `Amzn-SearchBot`, `Amzn-User`, `YouBot`. 일반 검색엔진과 같은 공개 범위만 허용하고 `crawlDelay: 1`을 선언한다.
- **모델 학습·대량 수집 크롤러 UA 20종**(`GPTBot`·`ClaudeBot`·`CCBot`·`Bytespider`·`Amazonbot`·`meta-externalagent`와 SEO 수집기 등, 명단은 `sw/web/src/lib/blocked-crawlers.ts`): `Disallow: /` 전 경로 차단. 같은 명단을 Cloudflare WAF(1차 차단)와 미들웨어(2차 403)가 쓴다. 답변 엔진을 열었다고 학습 수집까지 연 것이 아니다.
- **robots 전용 토큰** `Applebot-Extended`: UA 없이 robots.txt로만 작동하며 Apple 모델 학습만 제어한다. Siri·Spotlight 검색은 `Applebot`이 담당하므로 전면 차단해도 검색 노출은 유지된다.
- **`Google-Extended`는 기본 안내만 허용**: 홈·`/about`·`/explore/directory`·`/privacy`·`/terms`와 `/en` 변형만 `Allow`, 나머지는 `Disallow: /`. 이 토큰은 Gemini 모델 학습과 **Gemini 앱·Vertex AI 그라운딩**을 함께 제어하므로 전면 차단하면 Gemini 답변에서 서비스 소개조차 빠진다. 경로 규칙을 따르고 자체 크롤을 하지 않아 추가 부하는 없다. [Google-Extended](https://developers.google.com/search/docs/crawling-indexing/google-common-crawlers)
- 일반 `Googlebot`은 Google 검색·AI Overviews/AI Mode를 함께 제어하고, `Google-Extended`는 Google 검색 포함·순위에 영향을 주지 않는다.
- **분리 원칙**: 개별 데이터(인물·작품 상세) 보호는 학습 차단 한 축으로만 한다. 검색·답변 봇에게 상세를 감추지 않는다 — Google AI Mode는 Googlebot 색인을 그대로 쓰므로 3자 답변 봇만 막아도 보호 효과가 없고 인용만 잃는다. `data-nosnippet`·Bing `nocache`로 상세 블록을 빼는 안은 검색 스니펫까지 잃어 쓰지 않는다.
- **Cloudflare 층**(학습 봇 1차 차단, 호스팅 ASN 챌린지의 Perplexity 예외, AI 봇 정책 Search·Agent·Training 허용, 관리 규칙이 미검증 IP의 AI 봇 UA를 막으므로 로컬 curl 시험이 진짜 봇 처리와 다르다는 점)은 [platform-05-external-services.md](../platform/platform-05-external-services.md)의 「Cloudflare 앞단 캐시」 절이 쥔다. 진짜 봇의 허용·차단은 대시보드 AI Crawl Control › Security로 본다.

## 6. 미들웨어 SEO 경로 제외

`sw/web/src/middleware.ts`에서 SEO 경로를 코드 가드로 제외한다:

```ts
const SEO_PATHS = ['/sitemap.xml', '/robots.txt', '/feed.xml', '/opengraph-image']
const SEO_PATH_PREFIXES = ['/seo-image/', '/sitemaps/']

if (
  SEO_PATHS.includes(request.nextUrl.pathname)
  || SEO_PATH_PREFIXES.some((prefix) => request.nextUrl.pathname.startsWith(prefix))
) {
  return NextResponse.next()
}
```

실제 조건문은 `SEO_PATHS` exact match와 `SEO_PATH_PREFIXES` prefix match를 함께 검사한다. 여기에 matcher도
`seo-image/`, `sitemaps/`, `opengraph-image`를 제외해 해당 요청이 미들웨어 함수를 호출하기 전에 차단한다.
코드 가드는 matcher의 확장자·dot 처리 차이나 향후 경로 변경에 대비한 방어선으로 유지한다. 단일 SEO 경로는
`SEO_PATHS`, 여러 하위 파일을 갖는 경로는 `SEO_PATH_PREFIXES`에 추가하고 matcher 제외 여부도 함께 검토한다.
회귀 검사는 Next.js의 실제 matcher 판정기를 쓰는 `sw/web/src/middleware.test.ts`가 맡는다.

아이콘은 이제 규약 파일이 아니라 `public/icon.png`·`public/apple-icon.png` 정적 파일로 서빙되므로 `SEO_PATHS`에 넣지 않는다. `[locale]/layout.tsx`의 `icons`와 `manifest.ts`가 이 경로를 가리킨다.

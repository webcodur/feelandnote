# SEO — 운영 원칙

「SEO」 묶음: [`ops-02-01-seo-metadata.md`](ops-02-01-seo-metadata.md) · `ops-02-02-seo-principles.md`(이 문서) · [`ops-02-03-seo-search-engines.md`](ops-02-03-seo-search-engines.md) · [`ops-02-04-seo-crawl-surface.md`](ops-02-04-seo-crawl-surface.md)

## 1. SEO·AEO·GEO 운영 원칙

세 용어를 서로 다른 비법처럼 운영하지 않는다. 검색과 답변 엔진이 공통으로 쓰는 공개 문서를 정확히 만들고, 엔진별 수집 통로만 구분한다.

| 축 | 이 프로젝트의 구현 |
|----|-------------------|
| 검색 발견 | canonical·hreflang·내부 링크·XML sitemap·RSS·IndexNow |
| 브랜드/엔터티 판독 | 홈페이지 `WebSite`, 공통 `Organization`, 공식 YouTube `sameAs`, 인물 `Person` + Wikidata `sameAs` |
| 답변 가능성 | 소개·인물·작품·감상경위·근거 URL을 서버 HTML의 가시 텍스트로 제공 |
| 답변 엔진 접근 | 검색·사용자 요청용 UA만 공개 경로 허용; 모델 학습·대량 수집 UA는 차단 |
| 품질 경계 | 구조화 데이터는 가시 본문과 같은 사실만 선언하고, 페이지 성격에 맞지 않는 `FAQPage`·`ProfilePage`를 억지로 붙이지 않음 |

판단 근거:

- Google AI Overviews·AI Mode는 별도 schema나 AI 전용 파일을 요구하지 않고 기존 SEO·색인·가시 텍스트·내부 링크·일치하는 구조화 데이터를 사용한다. 따라서 `llms.txt`를 검색 노출 필수 파일처럼 만들지 않는다. [Google Search Central — AI features and your website](https://developers.google.com/search/docs/appearance/ai-features)
- Google 사이트명은 홈페이지 `WebSite`의 `name`·`alternateName`, `og:site_name`, 제목·헤딩·가시 텍스트의 일관성을 함께 본다. [Google Search Central — Site names](https://developers.google.com/search/docs/appearance/site-names)
- `ProfilePage`는 사이트와 연관된 작성자·회원 프로필용이다. 역사 인물 자료 페이지에는 `Person`을 유지하고, 설명·생몰일·Wikidata 식별자를 보강한다. [Google Search Central — ProfilePage](https://developers.google.com/search/docs/appearance/structured-data/profile-page)
- OpenAI·Anthropic·Perplexity·Amazon은 모델 학습용 봇과 검색/사용자 요청용 봇을 별도로 제공한다. `robots.ts`의 두 배열을 합치지 않는다. [OpenAI crawlers](https://developers.openai.com/api/docs/bots) · [Anthropic bots](https://support.anthropic.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler) · [Perplexity crawlers](https://docs.perplexity.ai/docs/resources/perplexity-crawlers) · [Amazon bots](https://developer.amazon.com/amazonbot)

### 1.1 답변 엔진이 인용하는 조건

검색 순위와 별개로 AI Overviews·AI Mode·ChatGPT·Perplexity가 문서를 인용할지는 아래가 가른다.
외부 관측을 정리한 것이므로 자사 실측으로 확인하기 전에는 가설로 다룬다.

| 조건 | 내용 | 현재 상태 |
|------|------|-----------|
| 서버 렌더 | AI 크롤러는 JavaScript를 실행하지 않는다. 클라이언트에서만 그리는 텍스트는 인용 후보가 아니다 | 충족. `/celeb/chey-tae-won` 실측에서 감상배경 전문·출처 URL·인물 안내가 서버 HTML 가시 텍스트 4,069자로 나온다 |
| 자기완결 | 앞뒤 맥락 없이 떼어도 말이 되는 단락 | 충족. 감상배경이 누가·언제·무엇을·출처를 한 단락에 담는다 |
| 직답 선행 | 구획 첫머리에 정의와 결론을 두고 근거를 뒤에 붙인다 | 인물 안내 집필은 [전용 규칙](../celeb/celeb-05-01-reading.md)을 따른다 |
| 신선도 | 오래 방치된 문서는 인용 후보에서 밀린다 | 인물 페이지는 정적이라 취약하다 |
| 출처 명시 | 구체 사실과 1차 출처를 단 문장이 인용된다 | 충족. 감상배경마다 출처 URL이 붙는다 |

영어권 연구가 제시하는 「최적 구절 134~167 단어」 같은 길이 기준은 옮기지 않는다. 한국어는 단어 수가
대응하지 않는다. 길이가 아니라 자기완결성으로 판단한다.

**브랜드 언급이 백링크보다 강한 신호다.** Ahrefs가 75,000개 브랜드를 본 조사에서 YouTube 언급이 AI 인용과
가장 강하게 상관했고 백링크 기반 도메인 지표는 약했다(3자 연구, 자사 미검증). 이 프로젝트는 이미 한국어
YouTube 채널로 서재탐방을 발행한다. 외부 신뢰도를 백링크로 쌓으려 하지 말고 영상과 인물
페이지가 서로를 가리키게 만드는 편이 빠르다. `Organization.sameAs`의 YouTube 연결이 그 통로다.

### 1.2 AI 답변 노출의 통제 수단

AI 전용 opt-out 파일은 없다. AI Overviews·AI Mode 노출은 `noindex`·`nosnippet`·`data-nosnippet`·`max-snippet`
같은 표준 색인·미리보기 지시자가 함께 통제한다. 3자 AI 크롤러를 막는 `robots.ts`의 UA 차단과는 별개 축이다.
[Google Search Central — AI features](https://developers.google.com/search/docs/appearance/ai-features)

여기서 두 가지가 따라 나온다.

1. 작품 상세 noindex(08-25)는 검색과 AI 답변에서 동시에 뺀다. 다만 셀럽 감상 원문은 인물 상세에 그대로
   실리므로 인용 소재 자체가 사라지지는 않는다.
2. **게임용 창작 대사가 인용 가능한 상태다.** 인물 상세의 「고유 대사」는 실제 발언이 아니라 게임용
   창작물인데 서버 HTML 가시 텍스트로 나온다. 면책 문구가 같은 페이지에 있어도 단락만 떼어가면 함께
   가지 않고, 프로필 상단의 실제 인용구와 한 층에 섞여 있다. 창작 대사 블록을 `data-nosnippet`으로 감싸는
   것을 검토한다.

### 1.3 구조화 데이터 타입 판정

Google이 리치 결과를 거둬들인 타입을 새로 붙이지 않는다. 판정만 적고 실제 출력은 `sw/web/src/lib/seo.ts`와
각 페이지가 쥔다.

| 타입 | 판정 | 근거 |
|------|------|------|
| Book Actions | 붙이지 않는다 | 리치 결과에서 제거됐다. 도서 서비스라도 SERP 이득이 없다 |
| `FAQPage` | 새로 붙이지 않는다 | 전체 사이트 대상 FAQ 리치 결과가 폐지됐다. 진짜 Q&A 페이지에는 `QAPage`를 쓴다 |
| `HowTo`·`SpecialAnnouncement`·`ClaimReview` | 붙이지 않는다 | 리치 결과 폐지 |
| `Person`·`WebSite`·`Organization`·`BreadcrumbList`·`ItemList`·`VideoObject` | 유지 | 현행 유효 |

JSON-LD는 서버 렌더 HTML에 싣는다. 클라이언트에서 주입하면 처리가 지연된다. 모든 출력은 `sw/web/src/lib/jsonLd.ts`의 `serializeJsonLd`를 써서 소개문 속 태그·HTML 주석이 script를 끊지 않게 하고 원문·쿼리 URL을 보존한다.

## 2. 판정에서 굳은 원칙

과거 노출 붕괴·색인 실패 조사에서 확인해 규칙으로 남긴 것이다. 날짜별 실측과 경위는 커밋 이력에서 꺼낸다.

1. **색인 보존과 검색 노출을 구분한다.** 홈·허브가 「제출되고 색인 생성됨」이어도 일반 검색 후보에서 사실상 탈락할 수 있다. 색인이 남았다는 이유로 사용자 체감 문제를 축소하지 않는다. 회복 판정은 같은 page 필터와 비개인화 검색을 7·14·28일에 비교해 내린다. 한 번의 수동 검색이나 하루의 노출 변동으로 회복을 선언하지 않는다.
2. **크롤러가 받는 500은 색인 이탈이다.** 한 컬럼 오류로 `full` 인물 상세 81%가 500이 된 배포가 있었다. 배포 뒤에는 티어별(`full`·`light`·`BOTH`·`FICTION`) 인물 상세 표본의 200을 확인한다. 조회 시간 초과로 화면이 통째로 죽는 경우도 같다 — 필요한 대상 id만 넘겨 집계한다.
3. **접힌 링크는 없는 링크다.** 아코디언·모달 뒤의 목록과 `onClick` 상태 전환 탭은 크롤러가 받는 HTML에 링크로 남지 않는다. 항상 그려지는 카드와 `<Link href>`를 쓴다. 규칙은 「내부 링크 통로」가 쥔다.
4. **작품 상세 `/content/[id]`는 전량 `noindex, follow`이고 사이트맵에서 뺀다.** 본문 대부분이 서점·출판사에 선재하는 소개문이고 주소가 UUID라 작품명 질의 유입이 0이었으며, 오히려 브랜드+인물 질의에서 인물 페이지 자리를 잠식했다. 페이지는 열려 있고 내부 링크로 닿는다.
5. **사이트맵 크기는 처방이 아니다.** 제출 URL을 늘렸을 때도 줄였을 때도 색인은 움직이지 않았다. 크기 조정을 반복해 제안하지 않는다. 다만 공개 범위를 넓히면 `INDEXABLE_TIERS`를 통해 색인 기준도 딸려 넓어진다는 것을 결정 때 의식한다.
6. **사이트맵 등재 기준과 `noindex` 기준은 일치시킨다.** 등재해 놓고 색인을 거부하면 모순 신호다. 「감상문 1건 이상」이 곧 색인할 가치를 뜻하지는 않는다.
7. **구글 전용 noindex로 인물 페이지를 거르지 않는다.** 구글이 방문하지 않은 페이지를 막아도 평가 재료가 바뀌지 않고, 오래 둔 noindex는 재방문을 줄여 신뢰가 오른 뒤 넓힐 자리를 스스로 닫는다. 감상 기록 수는 인물 페이지 가치 기준이 아니다(신화·전설 인물은 인물 분석이 본체다).
8. **제출·통지는 수신일 뿐이다.** 사이트맵 재제출은 재읽기 예약이고, 같은 URL을 반복 제출해도 대기열 우선순위는 오르지 않는다. IndexNow HTTP 200도 색인 보장이 아니다. 접수·재읽기·재크롤·색인·노출을 구분해 보고한다.
9. **외부 통로는 소속을 밝힌다.** 네이버 블로그(책)는 검색 결과 자리를 차지해 사람을 사이트로 보내는 통로다. 소속 공개가 저가치 대량 콘텐츠의 면제 조건은 아니다([Google 스팸 정책](https://developers.google.com/search/docs/essentials/spam-policies)). 운영은 [`project/blog/`](../blog/README.md)가 쥔다. 같은 목적의 티스토리(영화)는 유입이 없어 닫았다. 블로그가 감상 배경 원문을 일부 옮겨 싣는 것은 중단 사유가 아니다.
10. **수동 조치·보안 문제는 API로 못 읽는다.** Search Console 화면으로 확인하며, 「감지된 문제 없음」은 자동 시스템 평가까지 배제하는 근거가 아니다. 화면을 열기 위해 도메인 속성(`sc-domain:feelandnote.com`, DNS 확인)과 URL 접두어 속성(`https://feelandnote.com/`, 메타태그 확인)을 함께 유지한다.
11. **H1은 문서에 하나다.** 모바일·데스크톱 배너를 CSS로 숨기더라도 둘 다 `<h1>`이면 다중 H1이다. 모바일 제목은 접근성 헤딩 role로 둔다. `aria-hidden` 장식 이미지의 `alt=""`는 정상이며 경고를 없애려 의미 없는 alt를 만들지 않는다.
12. **옛 주소는 308로 통합한다.** 강세부호가 든 옛 slug·오염된 인물 주소는 `sw/web/src/middleware.ts`에서 현행 ASCII slug로 영구 이동한다. 병합으로 사라진 작품 주소는 남은 작품의 `metadata.mergedFrom`을 조회해 작품 페이지에서 영구 이동한다. `merge-works.mjs`가 이 기록을 남긴다.
13. **표기가 검색어와 다르면 DB 이름을 고친다.** 통용 표기와 다른 `celebs.nickname`(예: `멧 데이먼`)은 Wikidata 한국어 라벨·한국어 위키백과 문서명과 대조해 교정한다. slug·영문명·canonical은 그대로 둔다.

## 3. 재발 방지 — 렌더와 메타 파일

- **핵심 본문은 서버에서 생성한다.** Google과 네이버 모두 JavaScript 렌더링을 지원하므로 스켈레톤 자체를 색인 실패의 원인으로 일반화하지 않는다. SEO 방어보다 사용자 이탈 방지를 우선한다. `Lane`은 서비스의 비동기 서버 구획에서 미확인·빈 UA를 포함해 준비된 본문부터 스트리밍하고, 알려진 봇에만 완성 본문을 선택한다. 정적 HTML 캐시 화면은 이미 완성된 본문을 그대로 제공한다. 판정은 `lib/render-user-agent.ts`를 본문·전역 메타데이터·앞단 캐시가 공유하고, `lib/render-mode.ts`가 요청 헤더를 읽는다. `loading.tsx`의 자동 경계는 봇별로 끌 수 없으므로 회원 화면도 명시적인 `Lane`을 사용한다. `next.config.ts`의 `htmlLimitedBots`는 같은 봇 명단의 메타데이터를 기다리게 한다. 인물 상세의 Cloudflare HTML 캐시는 일반 브라우저 요청만 저장해 봇의 head 메타데이터가 사람용 스트림과 섞이지 않게 한다. 핵심 본문을 `useEffect` 조회에만 의존시키지 않는다. 배포 검증은 봇 UA의 최종 HTML에서 제목·본문·실제 링크·JSON-LD와 미완성 경계가 없는지를 함께 확인한다. 규칙 원문은 [`platform-02-code-rules.md`](../platform/platform-02-code-rules.md), 검색엔진 동작은 [Google JavaScript SEO](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics)·[네이버 JavaScript 가이드](https://searchadvisor.naver.com/guide/seo-advanced-javascript)가 설명한다.
- **새 메타데이터 규약 파일은 미들웨어 제외에 넣는다.** `next-intl` 미들웨어가 `/sitemap.xml`·`/opengraph-image` 같은 확장자 없는 경로를 locale 라우트로 가로챈다(「미들웨어 SEO 경로 제외」). 아이콘은 `public/icon.png`(192×192, 48px 배수)·`public/apple-icon.png` 정적 파일이다.
- **검색 결과 대표 이미지는 자체 도메인 라우트로 준다.** 인물·작품 메타는 `/seo-image/celeb/[slug]`·`/seo-image/content/[contentId]`를 Open Graph·Twitter·JSON-LD에 함께 선언한다. 인물은 상세와 같은 대표사진 → 세력도감 개인화보 → 아바타 순으로 선택한다. 대표사진·개인화보는 단색 여백 없이 정사각형을 채우도록 크롭하며, 세로 사진은 위쪽을 보존한다. 아바타만 있으면 얼굴을 황갈색 종이·회벽 질감 배경에 합성한다. 원본이 없으면 기본 이미지를 정상 캐시하지만, 조회·다운로드·변환 실패는 503·no-store로 반환해 다음 요청에서 재시도한다. 규격·허용 호스트는 `sw/web/src/lib/seoImage.ts`·`seoImageOrigin.ts`가 쥔다.
- **상세 화면의 인물 사진도 초기 HTML에 주소를 싣는다.** `HeroPhoto`가 `imageSizes`를 전달하면 대표사진·화보와 대체 아바타에 `src`·`srcSet`·`sizes`를 제공한다. CSS로 숨긴 PC·모바일 이미지의 불필요한 다운로드는 `loading="lazy"`로 피하고, 파생 이미지 실패 시 원본으로 복귀한다. 이미지가 없으면 기존 이름 첫 글자를 유지한다. 작은 목록 아바타는 기존 크기 측정 방식을 유지한다. 이 선언은 검색엔진의 썸네일 선택을 보장하지 않는다.
- **인용부호는 한 텍스트 노드의 유니코드 따옴표로 출력한다.** 여러 React 텍스트 노드로 쪼개면 SSR 엔티티와 노드 경계 주석이 검색 스니펫에 평문으로 샌다(`FormattedText`, 메타 설명은 `normalizeSeoText()`).
- **메타 문구에 locale을 빠뜨리지 않는다.** 영문 페이지 제목에 한국어 직업명이 섞였던 적이 있다(`getCelebProfessionLabel`에 locale 전달).
- **`?? []` 폴백으로 조회 오류를 삼키지 않는다.** 없는 컬럼 오류가 빈 사이트맵으로 조용히 나간 적이 있다. 배포 전 REST 쿼리를 로컬에서 실제로 호출해 본다.

# SEO — 검색엔진 등록과 검증

「SEO」 묶음: [`ops-02-01-seo-metadata.md`](ops-02-01-seo-metadata.md) · [`ops-02-02-seo-principles.md`](ops-02-02-seo-principles.md) · `ops-02-03-seo-search-engines.md`(이 문서) · [`ops-02-04-seo-crawl-surface.md`](ops-02-04-seo-crawl-surface.md)

## 1. 검색엔진 등록 현황

| 서비스 | 상태 | 인증 방식 | 제출 항목 | 비고 |
|--------|------|----------|----------|------|
| Google Search Console | 등록됨 | 메타태그 (`google` verification) | 사이트맵 인덱스·URL 검사 | 도메인 속성과 URL 접두어 속성을 유지한다. 접수·재수집의 현재 도달점은 [색인 신청](../../continuous/cont-04-google-indexing.md)이 쥔다 |
| Google Analytics (GA4) | ✅ 수집 중 | — | — | Property ID: `526353156`. **MCP는 현재 미연결** — `.mcp.json`에 서버 정의 없음(`settings.local.json`의 허용 목록에 이름만 잔존) |
| 네이버 서치어드바이저 | 등록됨 | 메타태그 (`naver-site-verification`) | 사이트맵 + RSS + 웹 페이지 수집 | 한국어 주소만 담은 `https://feelandnote.com/sitemaps/naver.xml` 하나를 사이트맵으로 등록하고(한영 혼합인 루트 `sitemap.xml`은 등록하지 않는다), 변경된 주요 한국어 주소를 수집 요청한다. Yeti의 `/en` 접근은 막지 않는다 |
| Bing Webmaster Tools | 등록됨 | 기존 확인된 사이트 속성 | 사이트맵·URL 검사 | 기존 사이트에서 사이트맵 `Re-submit`과 URL `Request indexing`을 사용한다 |
| Daum 검색등록 | 한글 등록명·HTTPS 검색 반영 확인 | 기존 신청자 인증 완료 | 사이트명·URL·설명 | 한글·영문 서비스명 검색에서 정식 홈페이지 노출을 확인했다 |
| Daum 웹마스터 도구 | 인증됨 | robots.txt 공개 확인 문구 + PIN 로그인 | 사이트맵·RSS/리스트 Seed·개별 문서 수집 | 검색등록과 별개다 |

Daum 사이트 검색등록의 승인과 웹문서 수집 상태는 따로 확인한다. 사이트맵 Seed에는 기존 `https://feelandnote.com/sitemap.xml`과 인물 우선 사이트맵 `https://feelandnote.com/sitemaps/celebs.xml`을 사용한다. RSS/리스트 Seed에는 `/feed.xml`과 메인·탐색·인물 명부의 실제 링크가 있는 첫 페이지를 사용한다. 리스트는 연결된 URL 1단계까지만 수집하므로 상세 개별 요청과 사이트맵을 함께 쓴다. Seed 접수도 실제 수집·노출을 보장하지 않는다. [Daum 수집 Seed 안내](https://cs.daum.net/faq/service/15/category/4118/detail/38543)

### 1.1 일일 SEO 실행

일일 SEO 대상은 **Google·네이버·Bing**이며, Daum은 사용자 지시로 제외한다.

1. **이어서 시작한다.** [진행 문서](../../continuous/cont-04-google-indexing.md)의 엔진별 마지막 작업 시각·마지막 성공·다음 대상 유형·다음 주소·미확정을 읽는다. 브라우저·배치를 조작하기 전에 기존 탭과 프로세스를 확인해 작업 중 만든 것과 구분한다. 5번의 우선순위와 접수 이력을 대조한 뒤 같은 유형의 기록된 다음 주소에서 이어간다. 이 주소는 재개 위치이지 그 앞의 모든 주소가 접수됐다는 증거는 아니다. 날짜가 바뀌었다는 이유만으로 한도 회복을 가정하지 않는다.
2. **검색과 운영 응답을 확인한다.** `필앤노트`·`feelandnote`로 홈페이지를 찾고, 진행 문서의 인물 표본에서 제목·설명·대표사진을 확인한다. 일반 검색에 없으면 정확한 상세주소의 `site:` 검색·URL 검사로 순위 문제와 미색인을 구분한다. 현재 HTML·검색엔진 저장본·사이트 등록·공식 채널을 대조하고, 원인을 확인하지 않은 메타 수정이나 대량 접수를 브랜드 검색 문제의 해결로 보고하지 않는다.
3. **접수 전에 대조를 끝낸다.** 현재 active 명단 전체와 공개 사이트맵을 대조하고, 엔진별로 아래 이력을 읽어 제외할 주소를 만든다. 오래전에 생성한 인물도 새로 공개될 수 있으므로 `created_at`만으로 신규 공개를 판단하지 않는다. 신청 주소는 사이트맵의 전체 HTTPS 정본 주소를 쓰고 한국어·영어를 별도로 취급한다. 사이트맵에 누락된 인물은 DB의 active·정확한 slug와 운영 페이지의 200·자기 canonical·검색 허용을 교차 확인한 뒤 그 정본으로 신청하며, 사이트맵 누락도 보완 대상으로 남긴다. 비공개·의도적 noindex·영구 이동하는 옛 주소·해리스 프리커는 제외한다. 변경이 확인된 주소의 재수집은 변경 근거를 남기고 기존 미접수 신청과 구분한다.
4. **접수와 기록을 함께 진행한다.** 작업 폴더는 [임시 자료 규칙](../data/README.md)을 따른다. 엔진별 후보·기존 접수 제외 목록·확정 결과를 같은 작업 폴더에 저장하고, 각 요청 전에 대상 주소를 미확정으로 기록한다. 같은 주소의 성공 증거를 확인한 즉시 확정으로 바꾸고 다음 주소를 갱신한다. 제어 연결·프로세스가 바뀌면 이 파일을 다시 읽고 콘솔과 대조한 뒤 이어간다. 파일이나 이력을 잃었으면 대조부터 복구한다. 실패·미확정 주소는 성공 수에 넣거나 완료 처리하지 않으며, 다른 주소를 처리해도 미확정으로 남겨 둔다.
5. **실존인물 → 가상인물 → 세력 페이지 순으로 실제 제한까지 이어간다.** 엔진마다 공개·유효한 미접수 **실존인물(`REAL`·`BOTH`) → 가상인물(`FICTION`) → 세력·신화 상세** 순으로 후보를 나눈다. 실존 구분은 DB `celeb_reality`와 [인물 분류 규약](../celeb/celeb-00-01-pipeline.md#1-먼저-두-축을-가른다)을 쓰며, `full`·`light`나 이름으로 추측하지 않는다. 각 유형 안에서는 신규 공개 주소와 기존 미접수 주소를 처리한다. 이미 접수한 주소의 내용 변경에 따른 재수집은 실존인물·가상인물·세력·신화의 미접수 주소를 처리한 뒤로 미룬다. 같은 조건에서는 인물 `created_at.asc,id.asc`, 같은 인물은 한국어 → 영어 순으로 고정한다. **네이버는 한국어 주소만 신청한다.** 영문 주소는 미접수로 세지 않으며 변경분 재수집에도 넣지 않는다. 세력·신화는 정본 경로 오름차순으로 진행한다. 상위 유형의 미접수 주소가 남으면 하위 유형으로 넘어가지 않으며, 상위 유형의 잔여 여부를 확인하지 못한 경우에도 완료로 간주하지 않는다. 신규 가상인물이나 이전 커서가 실존인물보다 앞서지 않는다. 홈페이지·사이트맵 점검은 이 상세주소 신청 순서와 별개로 먼저 수행한다. 엔진별 실제 할당량 소진·제한 응답 또는 유효한 미접수 주소 소진을 확인한다. 한 엔진이 막혀도 나머지는 계속하며 사이트맵·IndexNow 통지 건수를 개별 신청 건수로 합치지 않는다.
6. **재조회하고 정리한다.** 신청 대상과 접수 결과를 주소별로 대조하고, 성공·거절·미확정 및 과거 주소 재신청을 구분해 집계한다. 진행 문서의 해당 엔진 행을 실제 마지막 작업 시각·성공 수·제한 원문·마지막 성공·다음 대상 유형·다음 주소로 교체한다. 대상 유형을 넘길 때는 상위 유형의 잔여 주소가 없음을 확인한 결과도 남긴다. 남은 미확정 주소는 해결될 때까지 유지한다. 필요한 값의 반영을 검수한 뒤 임시 자료를 지운다. 시작 때 확인한 기존 탭·프로세스와 구분해 이번 작업에서 연 탭·창·배치·연결 프로세스를 종료하고, 실제 탭 목록과 프로세스에서 잔존 여부를 확인한다.

| 엔진 | 신청 전 대조 | 같은 주소의 접수 확정·제한 판정 |
|---|---|---|
| Google | 진행 문서의 재개 주소·미확정과 URL 검사 결과. 현재 변경까지 색인된 주소는 제외 | 검사 대상 주소를 확인하고 이전 대화상자를 닫은 뒤 신청한다. SPA 이동 뒤 같은 이름의 숨은 버튼이 DOM에 남으므로 현재 화면에 표시된 요청 버튼을 선택한다. 새 완료 대화상자의 「색인 생성 요청됨 / URL이 우선순위 크롤링 대기열에 추가되었습니다」로 확정한다. 기존 「요청됨 / 다시 요청」 칩은 새 접수 증거가 아니다. 「일일 할당량 초과」는 해당 엔진 신청 종료, 일반 제출 오류는 해당 주소 미확정으로 구분한다 |
| 네이버 | 「요청 → 웹 페이지 수집」 최근 50개 내역의 **모든 쪽**에서 실제 링크·등록일을 읽는다. 시작 전 목록과 이번 작업의 확정 주소를 계속 합쳐 제외 | 새 내역의 실제 링크·등록일로 확정한다. 갱신 지연이나 이전 행의 접근성 이름만 보이면 링크와 행 본문을 다시 읽고, 확인 전에 재신청하지 않는다. 「사이트별 일간 최대 요청 수를 초과하였습니다.」는 브라우저 경고로도 확인하고 해당 엔진 신청을 끝낸다 |
| Bing | 전체 접수 이력을 내려받아 후보와 대조 | 접수 뒤 전체 이력을 다시 내려받아 추가 주소 전부와 당일 접수 수·잔여 한도를 확인한다 |

최근 내역에 없다는 것만으로 전체 과거 미접수를 보장하지 않는다. 전체 이력을 읽을 수 없는 엔진은 확인한 이력 범위를 집계에 명시하고, 접수 여부를 알 수 없는 주소를 신규로 확정하지 않는다. 접수는 재읽기·재크롤·색인·검색 노출 완료와 구분한다. 검수에서는 마지막 크롤 시각과 저장 문서의 최신 여부도 확인한다. 대표이미지를 아바타로 쓰면 승인된 원래 황갈색 배경까지 대조한다.

**콘솔 조작 수단은 ① Chrome 확장(`claude-in-chrome`) → ② ego-lite(`ego-browser` 스킬) → ③ Aside 순으로 쓴다.** 앞 수단이 연결·로그인·조작 모두 안 될 때만 다음으로 넘기고, Aside는 앞의 둘이 모두 막혔을 때의 마지막 수단이다. ego-lite는 프로필 **`Web Codur`(id `Profile 1`)** 로 작업 공간을 만든다(`taskSpace(이름, { profileId: "Profile 1" })`). 이 프로필에 webcodur 구글과 로그인 세션이 들어 있다. 프로필을 지정하지 않으면 기본 프로필(`t5`, topstarpicks005)이 열려 모든 서비스가 로그아웃으로 보인다. 아래 Aside 설명은 그 마지막 수단을 쓸 때만 적용한다.

Aside를 쓸 때는 [aside-browser 스킬](../../../.agents/skills/aside-browser/SKILL.md)을 따른다. 로그인을 요청하기 전에 Aside 프로필 목록과 기존 로그인 계정의 해당 사이트 권한을 확인한다. 로그인을 맡았으면 폼의 Aside 저장 로그인 또는 스킬 `scripts/auth.mjs`의 자격정보 경로로 직접 진행하며, 값은 출력하지 않는다. Search Console은 `u0`의 webcodur 계정 외에 `u1`의 feelandnote@gmail.com(authuser 3)도 기존 도메인 속성에 접근할 수 있다. Bing은 이 서비스 계정에 기존 사이트가 없으며, 기존 소유자 webcodur 계정으로 로그인한다. 네이버 계정은 `booster`다. 로그인 복구 뒤에는 콘솔을 다시 열어 새 세션을 적용한다. 콘솔 접근 실패 시 IndexNow는 별도 통지로만 기록하고 개별 신청 완료로 대체하지 않는다.

### 1.2 주소 개편 후 검색 등록

작품의 정본 경로는 `/explore/works`다. 옛 주소의 308 이전과 모드별 진입점은 [작품 화면](../service/service-02-library.md)이 쥔다. 배포 뒤 실제 HTML의 canonical·hreflang, 옛 주소의 목적지·검색 조건 보존, `core.xml`의 새 주소, robots 접근 허용을 함께 확인한다.

제출 주소는 기존 `https://feelandnote.com/sitemap.xml`을 유지한다. 구글·빙에서는 등록된 사이트맵을 재제출할 수 있으며, 네이버는 등록된 `naver.xml`을 삭제·재등록할 필요 없이 주요 새 주소를 「웹 페이지 수집」에 넣는다. 네이버 입력란에는 경로만 넣지 말고 `https://feelandnote.com/...` 전체 주소를 쓴다. [네이버 사이트맵 안내](https://searchadvisor.naver.com/guide/request-feed)

작품 탐색 첫 화면(베스트셀러, `/explore/works`)·불후의 명작·기관 선정은 각각 별도 주소이며, 구글·빙의 개별 요청에는 한국어와 영문 주소를 사용한다. 제출 접수, 사이트맵 재읽기, URL 재크롤, 색인·검색 노출을 구분한다. 같은 URL을 반복 제출해 처리 순서를 당기려 하지 않는다. [Google 재크롤 요청 안내](https://developers.google.com/search/docs/crawling-indexing/ask-google-to-recrawl)

### 1.3 인증 메타태그 위치

`sw/web/src/app/[locale]/layout.tsx` → `generateMetadata()` → `verification`:
```ts
verification: {
  google: [
    "Rstp-6NcSTn3BTPnDH06HS5PN2goDih-CVNg",        // 도메인 속성 sc-domain:feelandnote.com
    "T7ZylbeabtPvV55la720kqhWakxGDQDgh6MJ3k4q6ms", // URL 접두어 속성 https://feelandnote.com/
  ],
  other: {
    "naver-site-verification": "693d325afc4dad4701aa2c7c4a29c78f2ee7e445",
  },
},
```

두 개를 다 유지한다. 하나를 지우면 그 속성의 소유권 확인이 풀린다. 왜 둘인지는
「판정에서 굳은 원칙」 10이 쥔다.

## 2. MCP 도구

| MCP | 용도 | 주요 도구 |
|-----|------|----------|
| `google-search-console` | 검색 성과 분석, 색인 상태 확인, 사이트맵 제출 | `search_analytics`, `index_inspect`, `submit_sitemap`, `detect_quick_wins` |
| ~~`google-analytics`~~ | 트래픽·사용자 행동 분석 | **현재 `.mcp.json`에 미등록.** 쓰려면 서버 정의부터 되살려야 한다 |

`google-search-console` MCP의 `submit_sitemap`이 `403 Insufficient Permission`을 반환하더라도 사이트 소유 권한 부족으로 단정하지 않는다. 읽기 API와 제출 권한은 다르다. 승인된 제출 작업은 [aside-browser](../../../.agents/skills/aside-browser/SKILL.md) 또는 코덱스 브라우저 확장의 기존 관리자 로그인으로 이어갈 수 있다. 다른 계정의 빈 사이트 목록을 보고 새 사이트를 중복 등록하지 말고, 기존 소유 계정과 속성을 먼저 확인한다. 공식 Sitemaps PUT API를 직접 사용하는 경우에는 `https://www.googleapis.com/auth/webmasters` scope가 필요하며 토큰·자격 파일 내용은 출력하지 않는다.

## 3. 로컬 검증 방법

배포 전 PostgREST curl로 검증한다:

```bash
cd sw/web && source .env.local

# 사이트맵 쿼리 테스트
curl -s "${NEXT_PUBLIC_DB_API_URL}/rest/v1/celebs?select=slug,created_at&publication_status=eq.active&celeb_tier=eq.full&slug=not.is.null&order=created_at.asc&limit=3" \
  -H "apikey: ${NEXT_PUBLIC_DB_PUBLISHABLE_KEY}" \
  -H "Authorization: Bearer ${NEXT_PUBLIC_DB_PUBLISHABLE_KEY}"

# 배포 후 검증
curl -s "https://feelandnote.com/sitemap.xml" | grep -c "<sitemap>" # 현재 하위 파일 2개
curl -s "https://feelandnote.com/sitemaps/celebs.xml" | grep -c "<url>"     # Google 우선 명단(한·영 쌍)
curl -s "https://feelandnote.com/sitemaps/naver.xml" | grep -c "<url>"      # 네이버용 한국어 전체
curl -s "https://feelandnote.com/sitemaps/naver.xml" | grep -c "feelandnote.com/en" # 예상: 0
curl -s -o /dev/null -w "%{http_code}\n" "https://feelandnote.com/sitemaps/contents-0.xml" # 예상: 404
curl -s -I "https://feelandnote.com/feed.xml" | grep Content-Type  # 예상: application/rss+xml
curl -s -I "https://feelandnote.com/robots.txt" | grep Content-Type # 예상: text/plain
```

# 웹 응답 속도와 조회 안정성

목표: 해외 접속 지연과 느린 조회를 줄이고, 행 수 상한·시간 제한 때문에 잘리거나 멈추는 조회를 없앤다. 캐시 정책은 [Cloudflare 앞단 캐시](../project/platform/platform-05-external-services.md), 조회 규칙은 `docs/project/platform/platform-02-code-rules.md`가 쥔다.

## 1. 해외 접속 지연

26.09.21 check-host.net 58노드로 잰 값이다. 인물·작품 상세의 엣지 HIT는 해외에서도 0.03~0.3초지만, 캐시 제외 화면(홈·탐색·검색·광장·API)은
매 요청 춘천 VM까지 왕복해 3~4.7초다(순수 왕복 하한: 아시아 0.16~0.19초 · 북미 0.4~0.6초 · 유럽 0.7~1.3초).
아래 셋은 무료 플랜 기능과 코드 작업이라 추가 요금이 없다.

- [ ] 비개인화 화면(탐색·명부 등)의 익명 응답도 엣지 캐시에 넣는다. 무효화는 DB 트리거 → `/api/revalidate` 경로를 재사용한다.
- [ ] 홈(449KB)·탐색(517KB) HTML의 RSC 페이로드를 줄인다. 국내외 모두 이득이다.
- [ ] 헤더 알림 초기 조회(`useHeaderNotifications.ts`가 브라우저에서 `db.feelandnote.com`으로 `auth.getUser`+알림을 직접 조회)를 서버 렌더에 합쳐 터널 왕복을 없앤다.

유료 선택지는 해외 트래픽 비중이 실제로 커졌다고 확인된 뒤 판단한다. Argo Smart Routing($5/월 + 비캐시 전송 $0.10/GB)이
다이내믹 화면의 해외 왕복을 줄이는 사실상 유일한 스위치다. Pro 플랜은 한국 사용자의 ICN 엣지 배정을 개선할 수 있으나 보장이 없고
해외 왕복은 줄지 않는다(무료 플랜에서는 한국 사용자도 HKG·NRT 엣지로 배정되는 일이 있다).

## 2. 느린 조회와 잘리는 조회

- **1,000행 상한 감사에서 남긴 조회(26.09.14).** 여러 행 조회를 `selectAllPages`로 나눠 받는 규칙은
  `docs/project/platform/platform-02-code-rules.md` 「필수」가 쥔다. 지금 잘리던 곳(세력도감·크론·게임·피드·서재·표지·제휴·신화 원전·
  오늘의 인물 시드)은 고쳤고, 아래는 실측으로 아직 안전하거나 재 보지 못해 남겼다.
  - 검색어 부분일치 4곳 — `getCelebContentExpand`·`getUserContents`·`getMyContents`·`searchRecords`가 `content_locales`를
    `ilike` 무제한으로 읽어 `.in(content_id)`에 넣는다. 짧고 흔한 검색어면 1,000행에서 잘리고 주소 길이로도 실패한다.
  - 영향력 대전 카드 풀 `getCelebCards` — 647명으로 아직 안전하지만, 그 id를 한 번에 `.in()`에 넣어 수백 명이면 주소 길이로 실패한다.
  - 제휴 직군 동료 `getAffiliateBooks` profession-read·celeb-read — 여전히 `.limit(1000)`이다(26.09.29 코드 확인, 당시 719행으로 턱밑).
  - 미궁 게임 `getTrackerRound` — 후보 함수 `get_tracker_candidates`에 LIMIT가 없고(모수 미측정), 함수 실패 때 도는
    폴백은 200명 묶음마다 1,000행에서 잘린다.

## 3. 배치·브라우저 요청

- 배치 스크립트의 SSH 세션 재사용: `sw/web-bo/scripts/contents/book-description-sources.ts`(책마다 `spawnSync ssh`),
  `sw/web-bo/scripts/celeb/headline-rewrite/apply.ts`(쿼리마다 ssh), `sw/web-bo/scripts/figure-books/source-book-batch.ts`.
  전량 처리 때 SQL을 묶어 한 세션으로 보내는 공용 실행기를 두고 세 스크립트가 쓰게 한다.

- 작품소개 모달·인물 감상 화면의 클라이언트 요청에 시간 제한과 재시도·소개 없음 상태를 둔다. 서버 쪽 30초 상한은
  `lib/db/restFetch.ts`가 맡으므로 브라우저 쪽 스켈레톤 종료 처리만 남았다.

# 사용자 웹 남은 작업

구획별 렌더 규칙은 `docs/project/platform/platform-02-code-rules.md`, 운영·캐시는
`docs/project/platform/platform-05-external-services.md`를 따른다. 외부 채널 소개는 [`todo-09-service-introduction.md`](todo-09-service-introduction.md), 응답 속도·조회 안정성은 [`todo-10-web-performance.md`](todo-10-web-performance.md)가 쥔다.

## 1. 구현

- 신규 공개 인물이 최초 입력의 자동완성에서 빠지는 문제를 확인·수정한다. 사용자는 ‘티보’가 검색 실행 후에는 나오지만 그 전 자동완성에는 없었다고 보고했다.
  `app/api/revalidate/handler.ts`는 일반 `celebs` 태그를 `max`로 갱신하므로 첫 조회에 이전 이름 목록이 반환될 수 있다. `components/layout/header/useHeaderSearch.ts`는 그 결과가 비어도 이름 목록 갱신 후 같은 입력을 자동으로 다시 조회하지 않는다.
  첫 입력에 빈 후보가 계속 남는 경우가 수정 대상이며, 잠깐 기다린 뒤 후보가 뜨는 입력 대기만으로는 수정하지 않는다.

- **TMDB·IGDB 상업 이용:** 2026-09-27 `feelandnote@gmail.com`에서 TMDB(`sales@themoviedb.org`)에 상업 라이선스 조건·견적을 문의하고 IGDB(`partner@igdb.com`)에 무료 상업 파트너 등록을 요청했다. TMDB 회신은 2026-10-16 메일 검색에서 확인하지 못했다. IGDB는 9월 28일 Christian Frithiof(`christif@twitch.tv`)가 상업 파트너 API도 무료라고 회신했으며, 계약 준비를 위해 프로젝트명·이용 방식·공개 URL·개인/법인 구분·서명자 이름과 이메일·Client ID·연락 이메일을 요청했다. 해당 대화에는 후속 답장이 없으며 계약 체결은 완료되지 않았다.
  메일 제목은 각각 `Commercial API licensing inquiry — Feel&Note (South Korea)`, `Commercial partnership registration request — Feel&Note`다.
  2026-10-16 TMDB 기존 메일에 후속 문의를 발송했다. 사이트의 도서 제휴·AdSense 연동을 밝히고, TMDB를 쓰는 영화·TV 및 인물 참여작 페이지를 광고·유료 접근·영상 제휴 없이 운영하면 무료 개발자 API를 쓸 수 있는지, 별도 허가나 소규모 프로젝트용 무상 옵션이 있는지 물었다. 해당 페이지의 광고 제외는 제안한 조건이며 아직 구현하지 않았다.
  기존 검색·상세의 메타데이터·이미지 사용과 추가로 검토 중인 TMDB 영화·TV 트렌딩, IGDB 게임 인기 지표의 이용 조건을 물었다. 영상은 Apple 영화 스토어의 한국·미국 공개 차트로 연결했다. 게임은 PC·콘솔 우선이며 App Store 무료 게임 연결은 제거했다. 플랫폼별 플레이·다운로드·관심도는 서로 다른 지표이므로 근거 없이 종합 순위로 합치지 않는다. 공식 신청 경로는 [외부 콘텐츠 검색 API](../project/platform/platform-05-external-services.md#2-외부-콘텐츠-검색-api)를 따른다.

- 회원 기록 첫 화면은 현재 프로필만 서버에서 읽고 목록을 브라우저가 다시 조회한다(26.09.29 코드 확인 — `reading/page.tsx`에 첫 페이지 조회 없음).
  `sw/web/src/app/[locale]/(main)/[userId]/reading/page.tsx`에서 첫 페이지를 조회해
  `RecordsContent`와 `ContentLibrary`의 `initialContents`로 넘긴다. 본인·타인의 공개 범위와
  검색·정렬·쪽 이동은 그대로 유지한다.

- 인물 필터 줄과 결과 목록의 조회·대기·실패 상태를 분리한다. 검색어·정렬·쪽·필터 URL 동기화와
  모바일 필터 상태는 유지한다. 재개 경로는
  `sw/web/src/app/[locale]/(main)/explore/figures/sections.tsx`,
  `sw/web/src/components/features/home/CelebCarousel.tsx`,
  `sw/web/src/components/features/home/useCelebFilters.ts`다.

## 2. 다국어

규격은 [`platform-03-i18n.md`](../project/platform/platform-03-i18n.md)가 쥔다.

- [ ] 언어 전환 UI(설정 또는 헤더)와 브라우저 언어 자동 감지.
- [ ] 번들 크기 확인 — 모든 네임스페이스가 전 화면 응답에 실린다(`i18n/request.ts`).
- [ ] 게임 UI 번역(천도 `features/game/`, 톤별 범용 대사 `defaultLines`). 게임 공개가 정해진 뒤에 한다.

## 3. 서비스 탐색에서 확인한 개선점

2026-09-05 운영 사이트의 데스크톱·비로그인 탐색에서 확인했다. 아래 개선 방향은 비평에서 나온 제안이다.

- [ ] 《21세기 자본》 인물 감상의 문장 교정. 「괴짜 지수」 같은 직역투와 긴 1인칭 번역문을 자연스러운 한국어로 고치고, 편집자 요약과 본인 발언 번역을 구별한다. 무스타파 술레이만(참고문헌 등재뿐)·래리 핑크(원문 없는 2차 글)는 비교 본문에 쓰지 않는다.
- [ ] 빌 게이츠 [2026 여름 목록](https://www.gatesnotes.com/books/reading-lists/reader/summer-best-2026)의 미연결 도서 3권(《Culpability》·Sorkin 《1929》·《Gray Matters》) 수집. 절차는 [콘텐츠 조사](../project/celeb/celeb-02-01-content-research.md)를 따른다.
- [ ] 경쟁 목록에서 얻은 인물 단서 Derek Sivers([독서 노트](https://sive.rs/book/OnLooking))·Sean Carroll([읽기 목록](https://preposterousuniverse.com/blog/2015/12/16/reading-list/)) 등록 검토.

- [ ] 세력도감은 ‘누가 누구와 함께했는가’를 내세우지만, 확인한 OpenAI 테마는 화보·명단·직함·개인 소개가 중심이다.
  인물들이 함께 한 일과 역할 차이를 설명해 관계를 이해할 수 있게 한다.
  문장을 넣는 작업은 작지만, 협업·역할의 근거를 조사하고 테마 안에서 설명할 자리를 정해야 한다.

## 4. 실화면·운영

- 데스크톱 인물 상세 펼쳐보기의 매체 아이콘·순위 배지 위치와 링크를 누른 직후의 대기 표식을 확인한다.

- 스펙트럼 | 영향력 화면을 작은 너비에서 확인하고 넘침·잘림이 있으면 보정한다.

- 공개 GitHub 저장소의 홈페이지 값을 `https://feelandnote.com`으로 바꾼다.

- Oracle public vantage point에서 홈 REST를 10분마다 확인하고
  `MemoryUtilization[5m].mean() > 90` 알람을 기존 이메일 topic에 연결한다.

- Cloudflare API 토큰에 존 Analytics 읽기 권한을 추가한다. 26.09.10 장애의 트래픽 출처(봇·사람)를 확인하려 했으나
  현재 토큰(캐시 퍼지 전용)으로는 `httpRequests1mGroups` 조회가 거부됐다.

- (우선순위 낮음) 인물 상세(`/celeb/[slug]`) 크롬 반응형 모드에서 상단 구획 제목줄(`CelebSectionHeading`,
  `position: sticky` + 근처 `backdrop-blur`)이 간헐적으로 이전 폭 그대로 잘려 보이고 새로고침으로도
  안 풀릴 때가 있다. 실제 창 크기 변경으로는 재현 안 되고 스스로 복구됨 — 서비스 워커·CSS 그리드
  구조 자체는 정상 확인됨. 크롬 DevTools 반응형(에뮬레이션) 렌더링 경로 쪽 버그로 추정, 실사용자
  화면에선 이 경로를 안 타 실서비스 영향 낮음. 재현 시 콘솔 에러와 함께 다시 본다.

# 네이버 경제연구 블로그 「원론적물음」

블로그 [`blog.naver.com/tlwns5598`](https://blog.naver.com/tlwns5598)(원론적물음)의 운영 규칙·글 틀·디자인·도구다. 1차 원문과 원론부터 묻고 정리하는 독립 경제연구 블로그로, 거시경제 공부 노트, 미국주식·빅테크 공시·어닝콜 정리, 경영·경제·금융 자격증 도감, 가상화폐 시리즈를 다룬다. 현재 도달점과 다음 할 일은 [`cont-02-blog-naver-econ.md`](../../continuous/cont-02-blog-naver-econ.md), 글별 예약·발행 기록은 `posts.json`이 쥔다.

필앤노트 책 블로그(`dmx777`)와는 별개 채널이다. **상호 링크·글 복붙·공감/댓글 품앗이는 하지 않는다.**

## 1. 접근 환경과 자산

**이 계정은 `ego lite`의 `feelandnote` 프로필로 접근한다.** 책 블로그용 Chrome 프로필(`C:/project/_chrome-naver`, `dmx777`)과 섞지 않는다.

| 리소스 | 위치 · 값 | 비고 |
|---|---|---|
| 블로그명 · 별명 | `원론적물음` / `원론적물음` | 네이버 통합 프로필 동기화(`#chk1`)는 해제한 채로 둔다 |
| 블로그 주소 | `https://blog.naver.com/tlwns5598` | 기존 주소를 유지한다(1회 변경권 미사용) |
| 소개글 | `거시경제, 미국주식, 경제·경영 자격증에 대해 알아봅니다` | 200자 한도 |
| 관리 화면 | `https://admin.blog.naver.com/tlwns5598` | `/config/blog`(카테고리), `/config/bloginfo`(기본정보·모바일 커버), `/skin/list`(스킨), `LayoutSelect.naver`(폭·위젯), `Remocon.naver`(세부 디자인·타이틀) |
| 브라우저 · 프로필 | `ego lite` 프로필 이름 `feelandnote` | 프로필 ID는 `Profile 14`다. 이름이 비슷한 `feelnnote`(`Profile 6`)와 혼동하지 않는다. 운용 규약은 [`res-06-ego-browser.md`](../../resource/res-06-ego-browser.md)와 `ego-browser` 스킬을 따른다 |
| 작업 공간 이름 | `naver-econ Profile 14` | `taskSpace("naver-econ Profile 14", { profileId: "Profile 14" })` — 프로필은 공간을 만들 때만 적용되므로 이름에 ID를 붙인다 |
| 로컬 자산 · 원장 | `D:/feelandnote/blog-assets/naver-econ/` | git 밖. `posts.json`(예약·발행 원장), `articles/`(원고 JSON·HTML), `images/`(프로필·로고·인포그래픽·배너·검수 시트), `fonts/`(OFL `PretendardVariable`·`IBMPlexMono`·`Newsreader`), `tools/`(렌더러·조립 스크립트), `backup-before-reset.json`, `backup-20261207/`(옛 글 20편 HTML 백업) |

- 로그인이 풀렸거나 본인인증·CAPTCHA가 뜨면 임의로 우회하지 않고 `task.handOff()`로 사용자에게 넘긴다.
- 한 번에 한 탭·한 작업만 실행하고, 응답 종료 전 별도 스크립트에서 `task.finish({ keep: [] })`로 공간을 닫는다.
- 프로필 ID는 재가져오기 등으로 바뀔 수 있으므로 스크립트에서는 `await profiles()`에서 **`name === "feelandnote"`**로 대조한다.

## 2. 블로그 구성

공식 블로그 주제와 카테고리별 주제는 모두 `비즈니스·경제`(`directorySeq = 33`)다.

| 순서 | 카테고리 | 역할 | 글 형식 |
|---:|---|---|---|
| 1 | `블로그 안내` | 블로그 안내·로드맵, 출처·확인 일자 기준, 투자 비권유 고지 | 짧은 정중체 안내 |
| 2 | `경제` | 금리·환율·물가·FOMC, 채권, 국제금융 공부 정리 | 공식 통계·한은/연준 원문 기반, 다른 글과 내부 링크 연결 |
| 3 | `경영과 기업` | 재무제표 읽기, 분기 실적 핵심 표, 공시·어닝콜 발언 번역, 경영 개념 | 사실·원문 정리 + 하단 투자 비권유 고지 |
| 4 | `자격과 전공` | 경영·경제·무역·노무·부동산 자격증, 컴퓨터공학 자격증(디자인·그래픽 제외), 사무 컴퓨터·영어 등 기초 소양 시험, 관련 학과 가이드 | 책 블로그 [기관 안내서 양식](blog-03-naver-institution-guide.md#1-기관-안내서-양식) 방식 — 공식 시행처 대조 + `YY.MM.DD 기준 확인` + 일정·과목·응시료·합격률 표 |
| 5 | `가상화폐` | 비트코인·다른 코인의 개념, 인물, 사건, 시장과 제도 | [가상화폐 시리즈](#7-가상화폐-시리즈) |

어느 카테고리에도 하위를 두지 않는다. 글이 쌓여도 상위 하나에 모으고, 시리즈는 제목 머리로 구분한다. 경영 글은 블로그를 따로 열지 않고 여기에 함께 낸다.

## 3. 운영 원칙

- **1차 출처 대조·확인 일자.** 자격증 요강(시행처)·공시(SEC/DART)·어닝콜 원문·통계(한은/FRB/BLS)를 직접 확인하고, 변동 정보 글에는 확인 일자(`YY.MM.DD 기준으로 확인한 정보입니다.`)를 붙인다.
- **투자 비권유.** 종목 매수·매도 추천이나 목표가 단정을 쓰지 않는다. 모든 기업·시장 글 하단에 사실 정리 목적이며 투자 판단과 책임은 본인에게 있다는 고지 한 줄을 정중체로 둔다.
- **발행 페이스와 외부 링크.** 같은 틀의 대량 발행을 피하고, 질문·비교형 제목과 외부 링크 최소화(공식 출처 위주 1~2개)로 지수를 쌓는다. 현재 발행 간격은 진행 문서가 쥔다.
- **우선순위·난이도·저작권.** 개념·연구 글보다 `자격과 전공` 시리즈를 먼저 완성한다. 이후 개념 글은 중·고등학교 경제 수준부터 인포그래픽 중심으로 넓힌다. 경제기사 읽기 시리즈는 기사 본문 복붙·단순 문장 바꿔쓰기·언론사 표/차트 캡처를 금지하고, 1차 공공통계·공시·시행처 원문으로 사실을 확인한 뒤 교과서 개념 해설과 자체 제작 인포그래픽이 본문의 80% 이상을 차지하도록 쓴다(언론사 원문은 최소 인용만).
- **자격증 시리즈 발행 순서.** `[로드맵]` 허브 → 난이도순(Tier 1 입문 → Tier 2 기초 → Tier 3 실무 → Tier 4 고급 → Tier 5 전문 → 학과)으로 낸다.
- **로드맵은 두 편이다.** `경제·금융`(경제, 금융·투자, 리스크·보험, 부동산)과 `경영·실무`(회계·세무, 무역·통관, 노무·경영 자문, 유통·물류, 기업 실무)로 나누고 서로 링크한다. 자격은 한쪽에만 싣고, 새 자격 글을 내면 해당 로드맵의 단계표·그림·일정표에도 넣는다. 제목 머리가 같으므로 글을 찾는 키워드는 `[로드맵] 경제`·`[로드맵] 경영`이다.
- **자격 종류 표기.** 자격증 글은 첫머리에 `종류 · 소관 · 시행` 한 줄과 자격증 종류·시행기관 안내글 링크를 둔다. 값은 `tools/cred-table.mjs` 하나가 쥐고, 새 글은 생성기가, 기존 글은 `tools/add-cred-line.mjs`가 넣는다. 종류는 `국가전문자격`·`국가기술자격`·`국가공인 민간자격`·`등록 민간자격`만 쓰고 「국가공인 자격」으로 줄이지 않는다.
- **기관 로고.** 기관이 배포한 원본을 색·비율 변경 없이 `images/org/`에 두고 `orgs` 카드에만 쓴다. 이용 조건을 확인하지 못했거나 상업적 활용·사전 협의 제한이 있는 기관(금융감독원·한국산업인력공단 등)은 이름만 적는다. 대표 이미지에는 넣지 않는다.
- **학과 가이드.** 학점은행제·독학사·MBA 같은 학위 경로는 소개하지 않고(각 자격증 글의 `활용처`에서만 언급) 경영·경제 관련 학과를 다룬다. 주요 교과목·개설 대학 수·졸업 후 진로·연계 자격·소계열 통계(입학자·취업률·진학률·첫 직업 분야)는 커리어넷 학과정보로 확인한다. 통계는 학과가 아닌 소계열 단위이므로 본문에 그 점을 밝히고, 대학별 수치는 대학알리미로 안내만 한다. 공통 틀은 `tools/specs/dept-common.mjs`다.
- **본문 설명은 코드 인포그래픽으로 만든다.** 비교·비중·일정·자격 경로·출제 항목은 표나 AI 이미지로 만들지 않는다. 표는 목차, 낱말 풀이, 링크가 든 목록, 응시료·환불에만 쓴다. 시험일·합격률 같은 핵심 수치는 본문 문장에도 적는다.
  - 틀과 분야별 테마는 `tools/info.mjs`가 쥐고 `post-engine.mjs`가 대표 사진 분야를 보고 입힌다. 표의 칸을 옮긴 그림이 아니라 관계·크기·순서가 드러나는 틀을 고른다. 한 절에서 같은 값을 두 카드로 되풀이하지 않는다. 겹치는 표는 스펙에서 `drop: 1`로 빼고(표 번호가 밀리지 않는다) 남길 내용만 문장으로 옮긴다.
  - AI 이미지는 대표 사진처럼 실물 그림이 꼭 필요한 곳에만 쓴다.
  - 출처와 이용조건이 확인되는 사진(위키미디어 공용 등)은 필요한 만큼 잘라 그대로 쓴다. 캡션에 `(사진: 저작자, 이용조건, 출처, 일부 잘라 냄)`을 적는다. 사진은 반드시 스펙의 `photo` 블록으로 넣는다. 올린 글에만 넣으면 다시 조립할 때 사라진다.
  - 본문에 AI 이미지를 쓰면 캡션 끝에 `(AI 생성 이미지)`를 적는다. 실존 인물은 합성하지 않는다.
  - 인포그래픽의 이름표와 수치는 본문에서 확인된 것만 쓴다.
- **발행 옵션 기본.** `전체공개` · `검색허용` · `블로그/카페 공유(링크 허용)` · `외부 공유 허용`. 본문 안 `#해시태그` 금지, 발행 패널 태그는 띄어쓰기 없이 입력한다. 보류했던 글을 다시 낼 때는 이 옵션을 다시 확인하고 날짜를 난이도순으로 앞당긴다.
- **애드포스트.** 1인 1계정 원칙이다. 개설·운영 요건을 채운 뒤 같은 명의 계정(`dmx777`) 애드포스트의 「미디어 추가」로 연동해 수익을 합산할 수 있다.

## 4. 문장 규칙

- **문체 경계.** 설명·해설 문단(여는 도입·1장~마지막 장 산문)은 짧은 정보 전달형 정중체(`~입니다·~합니다`)로 쓴다(해요체 금지). 표·불릿 `•`·넘버링·캡션 `▲`·인포그래픽·순수 데이터 주석 `※`는 간결체(`~다·~이다`) 또는 명사형으로 쓴다. 공고 확인 당부·투자 비권유 `※`는 모든 글에서 정중체다(스펙에는 `notePolite`나 `footNote`로 넣는다). `tools/post-engine.mjs`의 `pProse`/`pPolite`는 정중체 검사 대상, `pList`/`pNote`/캡션은 비검사 간결체다.
- **문장은 한국어답게.** 첫 문장은 「X는 ~입니다」로 쓴다(뒤집힌 「~자격이 X입니다」 금지). 피동(「통지됩니다·평가됩니다」)은 능동으로, 명사 나열은 풀어 쓴다. 같은 기준 문구(「5단계 기준에서」 등)를 문단마다 되풀이하지 않는다.
- **군더더기 금지.** ① 도입의 작업 설명 문장(`~추렸습니다·적었습니다·보실 수 있게`) ② 마무리 훈수·권유 문단(`~무난합니다·~보시기 바랍니다·다 딸 필요는 없습니다·따로 올리겠습니다`)은 쓰지 않는다. 글은 확인 일자 → 한 줄 도입 → 목차 → 본문 → 참고 자료 → 확인 당부 `※`로 끝낸다. 기존 글은 `tools/repara-rules.mjs` 규칙표 + `tools/trim-text.mjs`(실제 키보드 선택·붙여넣기)로 제자리 교체한다.
- **쓰레기 문구·AI 슬롭 금지.**
  1. 시행처 홍보·약관·잔소리·표 중복 풀이(이미 표/그림에 있는 숫자 재낭독, 지난 회차 안내, 당연한 훈계)
  2. 작업 생중계·메타 표현(「이 글은 / 정리했·정리한다 / 다음과 같다 / 담았 / 띄웠 / 짚어 / 예정입」)
  3. AI 문체 습관(한국인이 한국어로 쓴 글답게 작성): 가짜 속마음 인용, `영어에 토익이 있다면…`, `~이라기보다`, `단순 ~을 넘어`, `색깔이 묻어 / 담담하게 / 정직하게 돌아 / 사다리 / 기본 문법 / 최상단 / 전면에 세운 / 흐름이 선명 / 취소 문이 닫 / 승부처 / 무게중심`, `~라는 점`, `~편이 안전·유리·효율적·맞다` 반복, `~로 이어지는 구조다`, 교훈형 마무리. 낫표 `「」` 부호 자체는 금지하지 않는다
  4. 판박이 마무리(「댓글로 알려 주세요 / 남겨 주세요」)
  - `build-series-v6.mjs`의 `BANNED_RE`와 `ko-script-editor`의 `audit_ko_script.cjs`가 막는다.
- **참고 자료 블록.** 글 맨 아래(확인 당부 `※` 바로 위)에 `참고 자료` 제목(시리즈 강조색 bold) + `• 기관명 (공식 도메인) — 사용한 자료·확인일` 목록을 둔다. 실제로 열어 읽은 공식 도메인만 싣는다.
  - **참고 자료는 반드시 링크다.** 스펙·규칙표에 `((이름|https://주소))`로 적으면 생성기가 파란색 밑줄 링크로 바꾼다(이름에 `|`·괄호 불가, 주소에 공백·괄호 불가).
  - 붙여 넣은 뒤 편집기에서는 `<a>`가 아니라 `span.se-link[data-href]`로 남는다. 검증은 이 선택자로 센다.
  - 맨 아래 확인 당부는 `spec.footNote`로 바꾸거나(`false`면 생략) 기본 문구를 쓴다. 가상화폐 글은 `false`, 학과 글은 교과목·통계용 문구다.
  - 규칙표는 `tools/refs-rules.mjs`다. 신규 글은 스펙의 `refs` 배열로 생성하고, 기존 글은 `trim-text.mjs`의 `replace`+`lines`로 교체한다.

## 5. 정체성과 표준 글 틀

- **정체성.** 공식 문서·1차 경제 자료를 직접 대조해 기록하는 주인장(`원론적물음`)이다. 가짜 경력·자격·수익률, 일상 필러, 불필요한 직군 수식(「개발자」 등)은 쓰지 않는다.
- **금지 박스.** `이 글을 정리한 이유` / `이 질문을 꺼낸 이유`, `3줄 핵심 요약`, 인위적인 `주인장 메모` 박스 헤더는 넣지 않는다.
- **표준 순서.** 문서 제목(가운데) → 대표 이미지(자격증·학과·가상화폐 글은 `280px`, 그 외 글은 `400px` 가운데 정렬, `대표` 배지) → 확인 일자(`YY.MM.DD 기준으로 확인한 정보입니다.`, 가운데·정중체) → 짧은 도입(정중체, 좌측) → `목차` 박스(`#f8fafc` 바탕 + 좌측 3px `#0f172a` 선, 패딩 `24×28px`, 섹션 제목과 1:1 일치) → 네이티브 `구분선` + 본문·인포그래픽·표(1~2문장 짧은 문단, `line-height: 2.0` 빈 줄 여백) → 참고 출처 · 고지(`13px` 회색, 좌측).
- **리듬 조화(산문 × 리스팅 × 표 × 인포그래픽).** 모든 섹션을 `[클리셰 도입 → 설명 → 조언]`의 3문장 동일 길이로 채우지 않는다. 사실·핵심은 짧은 간결체 산문으로, 체크리스트·분류 기준·트랙 요약은 넘버링/불릿 리스팅으로, 수치·일정·비중·시간 흐름은 인포그래픽으로 나눈다. 표·인포그래픽과 겹치는 문장은 뺀다.
- **절 첫머리 안내.** 절마다 첫 문단에 이 항목을 왜 지금 보는지 1~2문장으로 적는다. 앞 절과 어떻게 이어지는지, 알면 무엇을 정할 수 있는지를 그 글에 있는 사실로 쓴다. 어느 시험에나 붙는 일반론과 같은 끝맺음의 반복은 쓰지 않는다. 첫 문단이 이미 그 일을 하는 절과 마지막 요약 절은 비운다. 글 전체의 작업을 설명하는 문장(「군더더기 금지」)과는 다르다.
- **표 분할·모바일 가독성.** 많은 항목을 한 표에 구겨 넣지 않는다(`커리큘럼 랭크`는 Tier 1~5마다 전용 3열 표). 모바일 세로 화면에서 글자가 꺾이지 않도록 2~4열 간결한 열 구성, 선명한 테두리(`#cbd5e1`), 넉넉한 셀 패딩(`12px+`)을 쓴다.
- **정렬 구분.** 제목 · 대표 이미지 · 본문 인포그래픽 · 이미지 캡션 · 상단 확인 일자 · 섹션 소제목(`1. …`) · 표 위 1줄 안내만 가운데 정렬한다. 모든 본문 문단 · 소단위 라벨(`Tier 1 · …`) · 표 하단 `※` 주석 · 참고 출처 · 고지문은 좌측 정렬한다.
- **자격증 가이드 8단계 틀(`매경TEST` 기준).** 짧은 도입 → `목차` → ① 시험 성격·연혁 → ② 공부 커리큘럼에서의 위치와 체감 위상(Tier 지도) → ③ 공식 활용처 → ④ 기본 개요·응시료·환불 규정 → ⑤ 출제 영역·배점 구조 → ⑥ 등급·학점·취득 비율 → ⑦ 연간 일정·당일 체크리스트(인포그래픽 분리) → ⑧ 짧은 관련 시험 안내표와 마무리(다른 자격증은 모두 단독 글로 다룬다는 전제로 비교 지면을 최소화).

## 6. 비주얼 · 디자인 시스템

무료 로컬 Puppeteer + Chrome 2× DPR + `sharp` Lanczos 리샘플링, OFL `PretendardVariable` + `IBMPlexMono`로 만든다. 유료 API는 쓰지 않는다. 도구는 `tools/gen-v8-toned.mjs`(로고·인포그래픽), `tools/build-series-v6.mjs`(원고), `tools/update-post.mjs`(SE ONE 제자리 갱신)다.

- **여백 분리·비백색 배경.** 여백은 페이지 본문 레이아웃(빈 줄 `line-height: 2.0`, 네이티브 구분선, 이미지 좌우 여백)으로 확보한다. 이미지·인포그래픽 내부는 컴팩트·고밀도로 채우고, 텅 빈 백색(`#FFFFFF`·극단적 연백) 배경을 쓰지 않는다.
- **팔레트·굵기(라이트모드 고대비).**
  - 모든 기본 텍스트(본문 줄글·목록·목차·소제목·표 헤더/셀·주석)는 단일 외곽 `<b>` + `font-weight:700` 전체 bold로 쓴다(중첩 `<b>` 금지, `dmx777`과 같다).
  - 본문·제목·표 셀은 `#000000`, 각주·캡션·출처는 `#1F2937`, 표 선 `#94A3B8`, 표 헤더 `#DFE6EE`.
  - 원래 볼드 강조가 들어가던 핵심어·표 첫 열 항목·주의 문구는 bold를 유지한 채 색을 바꾼다: `매경TEST`/공지/엔비디아 `#0B6E4F`, `커리큘럼 랭크` `#0A6670`, 거시/금리 `#1D4ED8`, 주의·마감·불가·중복 제한 `#B91C1C`, 4트랙/Tier 표·소제목은 그림과 같은 색.
  - 인포 보조 라벨은 `#1E293B`~`#334155`다(`#94A3B8`·`#B0B8C4` 흐린 글자 금지). 인포 바탕은 톤드 그라데이션이다: `매경` 세이지 `#DCE6E2→#CDDBD6` + 딥 포레스트 헤더 `#0B261E→#143E30`, `로드맵` 슬레이트 `#DCE5EC→#CCD8E2` + 딥 틸 헤더 `#0B222C→#123845`, 내부 카드 `#EDF3F1`/`#EDF2F6` 틴트, 순백 미사용.
- **PC 스킨·레이아웃.** `화이트 라벨` + 좌측 사이드바 2단(`#skinselect_01`) + `wide`(`966px`, 좌측 사이드바 `171px` · 우측 본문 `773px`, `이웃커넥트`·`최근댓글` 숨김) + `스킨배경` 단색 `#F4F6F9` + 글자 없는 미니멀 프로스트 글라스 배너 `pc-banner.png`(`966×168`) + 네이티브 벡터 제목(`#chk_title_display` ON, `나눔고딕` `30px`, `#FFFFFF`, 중간 왼쪽).
- **모바일.** 원형 크롭 안전 `profile-512.png`(`512×512`) + 상단 텔레메트리 곡선·하단 저조도 스크림 `mobile-cover.png`(`1200×900`).
- **대표 사진(`1080×1080` `thumb-<글 id>.png`).** 목록에서 분야가 바로 구분되도록 바탕·그림체·글꼴을 분야마다 다르게 쓴다. 경제·금융은 지폐 동판화, 경영·실무는 오린 색종이, 컴퓨터공학은 네온 터미널 창, 학과는 칠판 분필화, 기초 소양은 노란 바탕, 가상화폐는 어두운 방에 초록 불빛만 비치는 사이퍼펑크 장면이다. 가상화폐 인포그래픽도 같은 짙은 초록이다. 글마다 그 글에서 다루는 물건 하나를 그린다. 배정은 `tools/thumb-map.mjs`가 쥐고, 그림 묶음(한 장에 네 칸)은 `gemini-image/queue-thumbs.mjs`(가상화폐는 `queue-noir.mjs`) → `gen.mjs`, 완성은 `thumb.mjs <글 id>`로 만든다. 한글은 그림에 넣지 않고 렌더러가 얹는다.
- **본문 인포그래픽·도표(`560px` 1열 세로형 카드 `info-*-v8-*` / `3:4` 세로형 도표 `fig-*` → 에디터 크기 변경 없이 원본 크기 그대로 가운데 정렬).** 대표 썸네일만 `1:1` 정사각형(`1080×1080`, 본문 `280px`)을 쓰고, 본문 인포그래픽·도표는 반드시 `height > width` 세로형으로 설계한다(`560px` 폭 기준 세로 1열 스택, 단순 리사이즈가 아니라 내부 행·카드 배치를 세로로 재구성). 업로드 시 강제로 가로폭을 채우거나 리사이즈하지 않는다.
  - 딥 톤 헤더 밴드(좌: 키커 `20px` + 화이트 제목 `40px` / 우: 핵심 수치·범위 칩, 미세 격자·사선 광택) + 톤드 그라데이션·도트 패턴 본문(`padding: 22px 36px 20px`) + 틴트 내부 서브카드(순백 미사용) + 톤드 하단 출처 바에 고대비 어두운 잉크(`#090E1A`)를 올린다.
  - 1장 = 1단일 주제다. 표형 이미지는 금지하고 진짜 다이어그램만 그린다.
  - 세로 진행형 다이어그램은 `위(출발) ↓ 아래(최종)` 순서 + 하향 화살표 + Tier 태그(`T1–2`~`T5`)를 병기한다.
  - 콘텐츠 자동 높이(`.mat`)로 캡처하고, 흰 바탕 위 `340px` 모바일 시트로 반드시 검수한다.

## 7. 가상화폐 시리즈

비트코인을 쉬운 단계부터 한 편씩 쓰고, 인물(사이퍼펑크·사토시 정체설)과 사회적 사건을 함께 다룬다. 가격 전망·매수 권유는 쓰지 않는다.

- **표기.** 카테고리 `가상화폐`, 제목 머리 `[가상화폐] N편`, 강조색 주황(`hue 30`). 자격증 글과 분리해 매일 18:00에 낸다.
- **시리즈는 제목 머리로 나눈다.** `[가상화폐] N편`은 입문과 인물·사건이다. `[비트코인 원리] N편`은 부품 하나를 한 편에서 원문으로 끝까지 판다(SHA-256, 전자서명·secp256k1, 타임스탬프·머클 트리, 이캐시·은닉 서명, 해시캐시, b-money·비트골드·RPOW). 공통 값은 `tools/specs/_pr.mjs`가 쥔다. 다른 코인은 같은 꼴로 머리만 바꿔 붙인다: `[이더리움 원리] N편`(계정과 상태·EVM·가스 계산·지분증명과 검증자·레이어2), `[리플 원리] N편`(XRP 레저의 합의 방식·발행 구조·송금 용도·SEC 소송 경과). 번호는 시리즈마다 1부터 센다. 카테고리는 `가상화폐` 하나이며, 다른 코인 글도 나누지 않고 여기에 넣는다.
- **어느 편부터 읽어도 막히지 않게 한다.** 각 편 앞에 「용어 풀이」 표를 둔다(1편만 둘째 섹션이다). 표 앞에 편마다 같은 안내 문장을 되풀이하지 않는다.
- **사건과 이야기는 산문으로 쓴다.** 사건마다 절을 하나씩 두고 배경, 벌어진 일, 드러난 과정, 뒤처리를 일어난 차례대로 문단을 나누어 적는다. 연표와 카드는 그 뒤에 붙이는 보조 자료다.
- **글 짜임.** 표만 놓고 넘어가지 않는다. 섹션 첫머리에 그 표가 무엇을 보여 주는지 산문 한두 문장을 둔다. 낱말은 뜻을 먼저 말한 뒤 쓴다(해시·난이도·해시레이트·큐비트·공개키). 맨 끝 「요약」 섹션이 글 전체를 산문으로 묶는다. 다음 편과 이어지는 곳은 `※ …는 N편에서 다룬다`로 적는다.
- **제목·목차는 내용을 그대로 적는다.** 제목은 자격증 글처럼 `[머리] 주제 항목·항목·항목 (날짜)` 꼴로 그 글에 든 것을 늘어놓는다. 쉼표 뒤에 풀이를 붙인 꼴(「비트코인이란 무엇인가, 은행 없이 돈을 보내는 장부」), 비유(「지갑은 열쇠 보관함」), 되묻는 꼴(「누가, 언제 만들었나」「왜 아직도 모르나」), 「숫자로 보는 …」「…을 한 문장으로」「자주 헷갈리는 것」「한 문단으로 다시」 같은 틀은 쓰지 않는다. 목차는 「난이도 조정」「채굴 보상」「흔한 오해」「요약」처럼 명사로 짧게 쓴다. 낱말 표 앞에 편마다 같은 안내 문장을 되풀이하지 않는다.
- **인물.** 필앤노트에 등록된 관련 인물(`feelandnote.com/celeb/<slug>`: hal-finney·satoshi-nakamoto·nick-szabo·adam-back·david-chaum·wei-dai·ralph-merkle·whitfield-diffie·gavin-andresen·vitalik-buterin·michael-saylor·changpeng-zhao·friedrich-hayek·milton-friedman)을 글에 등장시킬 수 있다. 인물 사진 블록과 필앤노트 인물 링크는 생성기에 없어 본문에는 이름과 표로만 나온다.
- **AI 설명 그림.**
  - 코드로 그릴 수 없는 실물·장면에만 Gemini 웹챗으로 만든다(GPT는 쓰지 않는다). 기준은 「이 그림을 보면 개념이 더 이해되는가」다.
  - 글자 없는 분위기 사진은 장식에 그치므로 쓰지 않는다. 구조·순서·비교를 보여 주는 한글 이름표가 붙은 설명 그림을 쓴다. 프롬프트에 이름표 문구를 따옴표로 정확히 적으면 오탈자 없이 나온다. 넣을 문구와 숫자는 본문에서 확인된 것만 쓴다.
  - 스펙 블록은 `{ photo: { file, alt }, caption: '▲ … (AI 생성 이미지)' }`이다. 파일은 `images/fig-btc-NN-a|b.jpg`(설명 그림)·`photo-btc-NN-a|b.jpg`(사진), 모음은 `images/sheet-btc-figs.jpg`, 워터마크 제거 전 원본은 `images/gemini-raw/`에 둔다.
  - 생성·워터마크 제거 절차와 검수 요령은 [이미지 생성 도구 「Gemini 웹(ego 브라우저)」](../production/prod-01-03-image-tools.md#3-gemini-웹ego-브라우저)가 쥔다.
  - 워터마크 자리가 그림 테두리와 겹치면 `patch-corner.mjs`가 `CONTENT`로 건너뛴다. 글자를 위쪽 절반에 두라고 적어 다시 뽑고, 남은 별은 배경 밝기 화소만 골라 덮는다. `patch-corner.mjs`·`sheet.mjs`는 sharp가 있는 `C:\project\gemini-watermark-remover`에 복사해 돌린다.
- **사실 확인 출처.**
  - 기본: 백서(`bitcoin.org/bitcoin.pdf`), Satoshi Nakamoto Institute(`nakamotoinstitute.org/library/<slug>/`, 메일·글 원문), 블록 탐색기 API(`blockstream.info/api` — `blocks/tip/height`, `block-height/<n>`, `block/<hash>`, `tx/<txid>`).
  - 기술: BIP 원문(`raw.githubusercontent.com/bitcoin/bips/master/bip-NNNN.mediawiki` — 13·32·39·173·340·341·350·360), `mempool.space/api`(`v1/mining/hashrate/3d`, `v1/difficulty-adjustment`, `v1/mining/pools/1w`), `hashcash.org/papers/announce.txt`, `bitcointalk.org/index.php?topic=137.0`(피자), arXiv `2612.13694`(구글·KTH 21초 논문)·`2603.28846`(선행 자원 추정), `csrc.nist.gov/pubs/fips/204/final`.
  - 할 피니·사토시 2008년 11월 메일: `metzdowd.com/pipermail/cryptography/2008-November/014827`·`014832`. 할 피니 NYT 부고: `metzdowd.com/pipermail/cryptography/2014-September/022676.html`.
  - 인물·정체설·사건: 포브스 「Nakamoto's Neighbor」(2014년 3월), 뉴스위크 「The Face Behind Bitcoin」(2014년 3월), `blog.lopp.net/hal-finney-was-not-satoshi-nakamoto/`, 영국 법원 `judiciary.uk/judgments/copa-v-wright/`(판결문 PDF), The Block `post/396663`(NYT 보도)·`post/320144`(HBO), `schneier.com`, `mtgox.com` 공고 PDF, `ic3.gov/PSA/2025/PSA250226`, SEC 현물 ETF 승인 성명, `law.go.kr/LSW/lsInfoP.do?lsiSeq=252731`(가상자산 이용자 보호법), 백악관 행정명령·GENIUS 설명 자료, `ethereum.org/ethereum-forks/`.
  - 이더리움·토큰·거래소: `ethereum.org`(what-is-ethereum·smart-contracts·gas·staking·roadmap/merge·stablecoins), `eips.ethereum.org/EIPS/eip-20|721`, `circle.com/transparency`, `tether.to/en/transparency/`, 업비트 개발자 센터(`docs.upbit.com/kr/reference/…`, 주소 끝에 `.md`를 붙이면 본문이 온다), 공개 API `api.upbit.com/v1/market/all`.
  - 원리 편: NIST FIPS 180-4(`nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.180-4.pdf`), SEC 2 2.0판(`secg.org/sec2-v2.pdf`), `developer.bitcoin.org/reference/block_chain.html`, 하버·스토네타 1991 초록(`link.springer.com/article/10.1007/BF00196791`), 해시캐시 2002 논문(`hashcash.org/papers/hashcash.pdf`), b-money 원문(`weidai.com/bmoney.txt`), 비트골드·RPOW(`nakamotoinstitute.org/library/bit-gold/`·`finney/rpow/`). 차움 1982 논문(`chaum.com/wp-content/uploads/2022/01/Chaum-blind-signatures.pdf`)은 스캔본이라 `pdftotext`로 글자가 안 나온다 — Firecrawl에 PDF 주소를 주면 본문이 온다. 해시 예시 값과 작업증명 시연 숫자는 Node `crypto`로 직접 계산한다.
  - **`justice.gov` 보도자료와 국가법령정보센터 조문은 curl로 본문이 오지 않는다.** Firecrawl로 읽는다(조문은 `query` 형식으로 그대로 받는다).

## 8. 1차 자료 수집 요령

- 공식 사이트에서 확인되지 않은 항목(응시료, 합격 기준 점수 등)은 싣지 않고 `※`로 밝힌다. `search_web` 요약은 사이트마다 수치가 어긋나므로 확정 근거로 쓰지 않는다.
- 한글 주소·파라미터는 Git Bash `curl --data-urlencode`에서 깨지므로 Node `encodeURIComponent`로 만든다. `curl -k`는 쓰지 않는다.

| 출처 | 읽는 법 |
|---|---|
| PQI(`pqi.or.kr/inf/qul/infQulList.do`) | 합격률의 공식 근거다. `tools/pqi-lookup.mjs`의 `pqiLookup(page, 자격명, { recognized })`가 검색→상세를 읽어 등록번호·주무부처·연도별 접수·응시·취득·합격률(`rows`)을 돌려준다(공인이면 `recognized:true`, 등록민간이면 `false`). 손으로는 폼 `#searchQulCpCd2`(공인)·`#searchQulNm`에 자격명을 넣고 검색한다(예: 회계관리 `2008-0105`) |
| 한국금융연수원 `www.kbi.or.kr` | 서버렌더링이라 직접 열린다. `자격시험안내`(`/platformWeb/Qual.do?cmd=openPage&pageName=qualMain`)의 `qualInfo&p_iQlfn=<코드>`(신용분석사 01·여신심사역 02·국제금융역 03·자산관리사 04·신용위험분석사 05·외환전문역 Ⅰ종 09·Ⅱ종 10)에 접수·추가접수 일시, 응시료, 시험과목·배점·시간, 합격자 결정, 면제가 있고, `시험일정`(`qualTestScheduleList`)에 연간 일정이 있다. 취소·환불은 로그인 화면이라 싣지 않는다 |
| 금융투자협회 `license.kofia.or.kr` | `시험개요`(`/examInfo/examInfo.do`) 탭(투자권유대행인·투자자산운용사·금융투자분석사 등)에 과목별 문항·과락·합격기준·회차 일정이, `시험일정`(`/examInfo/examYearly.do`)에 연간 일정이 있다. `원서접수`는 로그인 알림이 떠서 응시료를 읽을 수 없다. 환불·입실·신분증은 공지사항(`goBoardDetail`)과 규정(`law.kofia.or.kr` 법규정보)에서 읽는다 |
| 한국세무사회 `license.kacta.or.kr` | 프레임셋이라 직접 주소는 `잘못된 접근`이 뜬다. 홈에서 `go_main_sub(1,1~4)`(개요·일정·우대·합격률)·`go_main_sub(4,2)`(FAQ)로 이동한다 |
| 삼일회계법인 `samilexam.com` | SPA다. `시험일정` 탭을 눌러 렌더링한 뒤 읽는다. 응시료·시험시간·환불·신분증은 `/exam-info/regulation`(일반 관리규정·취소/환불 규정 탭)과 `/exam-info/guide` 카드에 있다 |
| FPSB Korea | `korea.fpsb.org`(`fpsbkorea.org`는 여기로 넘어간다) |
| GARP | Candidate Guide·Learning Objectives는 이메일 양식 뒤에 있어 받지 않는다(영역별 비중은 생략) |
| Q-Net 전문자격(`gId`: 공인노무사 05, 가맹거래사 07, 공인중개사 08, 세무사 22, 관세사 24, 행정사 31, 경영지도사 49, 감정평가사 60, 물류관리사 61) | 화면이 ajax라 `crf005.do?id=crf00503s01|s02|s03&gSite=L&gId=<g>&jmCd=<코드>`를 직접 받는다. 공지 첨부는 `man004.do?id=man00402`에 `ARTL_SEQ`를 POST해 `fileDownMan004(...)` 인자를 읽어 `man00402s01`로 받는다. 다음 해 일정은 공지사항의 「국가전문자격시험 시행일정 사전 공고」 한글 파일에 있다. 공단 통계 한글 파일 일부는 배포용 문서라 열리지 않는다(그 항목은 생략) 국가기술자격은 `gId` 없이 `crf005.do?id=crf00503s01|s02&jmCd=<코드>`로 받는다. PDF 한글은 `pymupdf`로 읽는다 |
| 법령 조문 | 국가법령정보센터 DRF(`law.go.kr/DRF/lawService.do`)를 `Referer` 머리글과 함께 부르면 조문이 온다 |
| 한국생산성본부(ERP정보관리사) | 연간 일정은 `selectExprschdul.do?year=<연도>` |
| 보험계리사·손해사정사 | 보험개발원 `certi.kidi.or.kr:10443`(서버렌더링, 첨부는 `/file/static/download/<값>/<파일명>`). 합격 통계는 금융감독원 보도자료 게시판(`fss.or.kr/fss/bbs/B0000188`) 「최종 합격자 발표」 PDF |
| 대한상공회의소(`license.korcham.net`) | EUC-KR이다. 종목 요강 `co/examguide.do?mm=&cd=`, 연간 일정은 `co/examschedule.do`의 포스터 이미지다(자주 묻는 질문의 발표일은 옛 값이 섞여 있어 일정표를 따른다). 출제기준과 현행·개편 대조표는 자료실 `customer/materialList.do`에 있고, 첨부 주소의 파일명은 EUC-KR로 인코딩해야 받아진다 |
| 국가기술자격 합격률·소관 | 큐넷 「국가기술자격 통계연보」 PDF의 종목별 표(필기·실기 응시·합격). 소관 부처는 「국가기술자격법 시행규칙」 별표 7이고, 표에 없는 종목은 고용노동부다. 법령 API(`law.go.kr/DRF`)는 `Referer: https://www.law.go.kr/`를 넣고 한 건씩 부른다 |
| 커리어넷(학과 가이드) | `career.go.kr/cloud/api/major/uSearch`(POST JSON `{keyword}`)·`uView?seq=<번호>`가 교과목·관련 자격·진로·개설 대학·소계열 통계를 JSON으로 준다. 통계는 학과가 아니라 소계열 단위다 |

## 9. 글 생성기와 도구

- **글 생성기(`tools/post-engine.mjs` + `tools/specs/*.mjs`).** 구조 데이터(스펙) 하나로 인포그래픽 9종(`tier·ladder·bars·grid·timeline·stats·tracks·spans·orgs`)·원고 JSON/HTML·340px 모바일 시트를 생성하고 문체·금지어·중첩 `<b>`를 검사한다. 스펙의 `date`는 처음 예약일이므로, 다시 생성한 뒤에는 원고의 `scheduledDate`를 `posts.json` 날짜로 되돌린다.
- **표 → 인포그래픽 전환.** 글 제목과 공개 시각의 기준은 원고가 아니라 원장(`posts.json`)이다.
  - `auto-info.mjs`가 원고의 표를 틀로 바꾼다. 글마다 다른 틀은 `info-over.mjs`에 적는다. 열 제목이 빠지면 숫자의 뜻을 알 수 없는 표는 같은 파일의 `AXIS`에 기준 줄을 적는다. 원고 파일이 없는 초기 글은 `revive.mjs`가 올린 본문에서 되살린다.
  - 절 안내 문장은 `leads/*.txt`에 글 id와 절 번호로 적는다. 비우는 절은 `번호| -`로 두고, 절 수가 맞지 않으면 조립이 멈춘다.
  - `build-all.sh <id…>`로 조립한다. 글자가 카드 밖으로 넘치면 멈춘다. 문장만 바꿨으면 앞에 `TEXT=1`을 붙여 인포그래픽을 다시 그리지 않는다. 글마다 쓴 카드 내용은 `info-data/cards/<id>.json`에 남는다. `cards-sheet.py`로 눈 검수하고, `lanes.mjs`(날짜)·`lost-col.mjs`(빠진 낱말)로 원고 표와 맞춰 본다.
  - `update-posts.mjs`(`IDS`)로 저장한다. 네이버 본문과 원고의 문장이 다르면 저장하지 않고 멈추므로, 내용을 읽고 최신 쪽에 맞춘다. 남은 글은 `next.mjs`가 공개 순으로 알려 준다.
- **올린 글의 대표 사진 교체(`tools/swap-thumbs.mjs`).** `globalThis.IDS`에 글 id를 넣고 불러온다. 첫 그림이 옛 로고인지 보고 「교체」로 바꾼 뒤 폭·가운데·대표 지정·예약 시각을 검사해 저장하고 원장에 `thumb`를 남긴다. `globalThis.DRY=true`면 저장하지 않는다.
- **발행** `tools/create-post.mjs`. 달력 날짜 칸을 누르기 전에 `scrollIntoView` 한다. 달력 아랫줄이 발행 창 밖으로 잘린 채 누르면 창이 닫혀 `PUB_CHECK {}`로 멈춘다. 스펙의 `hour`대로 등록된다.
- **여러 편 예약** `tools/reserve.mjs`. `IDS`로 받은 글을 차례로 예약하고 다시 열어 표·그림·문구를 검사한다. 로그의 `ALL DONE`으로 판정한다.
- **설명 그림** `tools/gemini-image/`. `gen.mjs`(생성, `work/job.json`) → `finish.mjs <key>`(로고 제거·크기 맞춤 → `images/fig-<key>.jpg`) → 눈 검수. `applied true`면 오른쪽 아래를 확대해 보고, 자국이 남았으면 `patch-star.mjs`로 덮는다.
- **올라간 글에 그림 넣기** `tools/insert-images.mjs`. 대상·자리·캡션은 `tools/image-jobs.json`에 두고, 같은 번에 고칠 문단은 `texts`로 넣는다. 로컬 원고와 원장까지 함께 바뀐다.
- **공개 글 대조** `tools/check-live.py`. 공개된 글의 문구·그림 수·링크·고지 문체를 로컬 원고와 맞춰 본다.
- **날짜·공개 변경** `tools/reschedule-post.mjs`. `비공개→전체공개` 확인창을 자동 처리하고, 달력 날짜는 DOM 클릭으로 고른다.
- **글 본문 통째 교체** `tools/update-post.mjs`(`expectHour` 지정 가능). 원장의 글 id로 돌릴 때는 `tools/update-posts.mjs`에 `globalThis.IDS`를 넣는다. 이미 공개된 글은 `published: true`, 저장 없는 시험은 `dry: true`로 돌린다. 발행 태그는 바꾸지 않는다. 예약 목록이 길어 대상이 화면 밖이면 `scrollIntoView` 후 누르고, 자동 저장된 작성 중 내용의 불러오기 confirm을 수락한 뒤 제목이 맞을 때까지 기다린다. 제목까지 바꾸면 저장 뒤 재확인 단계가 옛 제목을 못 찾아 오류를 내지만 저장은 된 것이다. 다시 열어 확인한다.
- **문단 교체·삭제·카테고리 이동** `tools/trim-text.mjs`(`category`에 이름, `expect`에 저장 전 확인할 공개 범위·예약 시각). DOM 범위 선택은 SE ONE에 반영되지 않으므로 실제 클릭 + `Shift+←` 키 선택 후 붙여넣기/삭제한다. 교체 전 원고는 `backup-YYYYMMDD/`에 둔다.
- **저장 직후 재오픈 검증.** `create-post.mjs`·`update-post.mjs`의 재오픈 검증은 스크롤 문제로 빈 편집기를 읽을 수 있다. `trim-text.mjs`의 `trimPost({ edits: [], publishConfirm: false })`로 다시 열어 확인한다.

## 10. 편집·관리 함정

- **관리 화면은 반드시 상위 URL 안에서 저장한다.** `AdminCategoryView.naver`나 `AdminUserBasic.naver`를 단독으로 열면 저장 시 호출하는 `parent.layeredAlert.doSubmit(...)`이 없어 실패한다. 항상 `https://admin.blog.naver.com/tlwns5598/config/blog`·`/config/bloginfo`·`/skin/list` 안에서 `iframe[name=papermain]`을 조작한다.
- **네이버 통합 프로필 동기화(`#chk1`).** `/config/bloginfo`는 `notifyNaverProfile`가 기본 체크돼 있으므로 저장 전 반드시 해제한다.
- **카테고리 트리는 JS `.click()`으로 선택되지 않는다.** 실제 포인터 클릭(`mouse.click`)을 써야 하며, `구분선`은 `._categoryName` 폭이 0이라 부모 `div`를 누른다. 삭제 확인은 인라인 레이어(`.chl_ly5_inner .chl_ly_btn strong a`)다.
- **스킨·레이아웃·배너 적용.**
  - `NaverSkin.naver` 스킨 저장은 `input._skinSave`(+ 네이티브 `confirm` 2회 `acceptDialog()`), `LayoutSelect.naver` 레이아웃 아이콘(`#skinselect_01` 등) 클릭·적용(`a#doApplyConfirm`) 모두 네이티브 `confirm`이 뜬다.
  - 모바일 커버 팝업(`SimplePhotoUploadForm.naver`) 제출은 `img[name="sbtn"]` 또는 `input._btn_submit`이다.
  - `Remocon.naver`는 `#remoconLoading`이 사라지고 `#list_menu1`이 보일 때까지 기다린다. 래퍼는 `#remote_group`, 배경색 입력은 `#background_inputbox_color`, 타이틀 제목 표시는 `#chk_title_display`, 폰트·크기·색·위치는 `#titleFontBtn`·`#titleFontSizeBtn`·`#titleFontColorBtn`(`#titlefont_inputbox_color`)·`#titlePositionBtn`, 높이는 `#title_height`다. 저장은 `a.btn_submit._showConfirmLayer` + 확인 팝업(`a.button_next._submit`)이며, 상단 `적용` 버튼 자기 자신을 다시 누르지 않도록 `._showConfirmLayer`를 뺀다.
  - 팔레트 색 입력은 각 `._paletteArea`의 `setting_button`을 연 뒤 `input._inputBoxColor`에 값을 넣고 `button._changeColor`(`입력`)을 눌러야 내부 상태에 반영된다. 숨은 input에 값만 넣으면 되돌아간다.
  - **`#remote_group` 안에 `label.file_label`(텍스트 `파일 등록`)이 19개 있어 숨은 `#input_top_file`(스킨배경)을 잘못 잡기 쉽다.** 타이틀 배너는 반드시 `#titleInputFile`(`lblVis: true`)에 `setInputFiles`로 넣는다.
- **PC 타이틀 배너 `q70` 재압축.** 네이버 CDN이 PC 타이틀 이미지를 `?type=f966_600_q70`(966px·품질 70 JPEG)으로 재압축해 `bgSize: auto`로 띄운다. 배너 안에 작은 글씨·1px 격자·세밀한 선을 넣으면 고배율 모니터에서 흐려지므로, 이미지는 부드러운 추상 배경만 쓰고 제목 글자는 네이티브 벡터 폰트(`#chk_title_display`)로 표시한다.
- **SmartEditor ONE(`ego lite`).**
  - 툴바 사진 버튼은 `HTMLInputElement.prototype.click`을 잠시 가로채 동적 `<input type="file">`을 `setInputFiles`로 채운다.
  - 뷰포트 밖으로 스크롤된 기존 업로드 이미지는 SE ONE이 inline SVG 플레이스홀더로 바꾼다. 업로드 완료 판정은 전체 `img[src^="http"]` 합계가 아니라 `.se-component.se-image` 개수 증가 + 마지막 이미지의 `https:`·`complete` 확인으로 한다(`tools/create-post.mjs`).
  - 표 굵기(`fontWeight`) 검사는 숨은 편집 버튼(`"0열 선택"` 등)을 피하기 위해 `td/th .se-text-paragraph`만 순회한다.
  - `1080×1080` 대표 사진은 `button.se-resizing-toolbar-button`(`크기 변경 열기`) → 폭 입력칸에 자격증·학과·가상화폐 글 `280`, 일반 대표 썸네일 `400` + `Enter`로 줄인 뒤 가운데 정렬(`se-section-align-center`)을 켠다. 본문 이미지(`info-*`, `fig-*`)는 `targetWidth: null`로 크기 변경을 건너뛰어 원본 크기 그대로 가운데 정렬한다.
  - 네이티브 구분선은 `button[data-name="horizontal-line"]`으로 넣는다.
  - HTML 붙여넣기 때 소제목/이미지의 가운데 정렬이 아래 본문 문단에 상속된다. 저장 전 모든 `.se-text-paragraph`를 순회하며 `.se-toolbar-item-align`으로 좌/중 정렬을 전수 교정한다.
  - 연속된 표/강조 박스는 매 `table` 붙여넣기 직후 커서가 `.se-table` 밖 문단으로 나왔는지 확인한다.
  - 예약글 수정은 반드시 `/postwrite` → `예약 발행`(`button.reserve_btn__Yc1V8`) 목록에서 열어 `isAfterUpdateOnly=true`로 제자리 갱신한다.
  - 발행 패널 카테고리(`label.radio_label__zTXH0`)는 실제 `mouse.click`으로 고르고, 태그 입력 직후 `input[class*="input_date"]` 클릭 전 `#tag-input`을 blur 처리해야 달력이 열린다.
  - 그 밖의 함정은 책 블로그의 [편집기 함정](blog-07-naver-editor-pitfalls.md)과 같다.
- **예약을 풀 기능이 없다.** 네이버에는 예약 해제 기능이 없고 예약 글은 임시저장도 안 된다. 예약 목록에서 빼려면 비공개로 즉시 발행하고, 다시 내보낼 때 글 수정에서 공개 범위를 바꾼다.
- **공개 글이 0편일 때 예약 저장하면** 네이버가 `#첫글` 태그를 자동으로 앞에 붙인다.

## 11. 절차

**카테고리 추가.** `/config/blog`의 `iframe[name=papermain]`에서 실제 포인터 클릭으로 `#tree li.first-child div`(전체보기) → `img._addCategoryView` → `#category_name` 클릭 후 `Ctrl+A`·`keyboard.type` → `#theme_select_button` → 주제 label 클릭 → `.submit_button` → 네이티브 dialog `acceptDialog()`. 재접속해 트리에 `이름(0)`이 보이면 성공이다.

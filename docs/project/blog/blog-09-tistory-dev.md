# 티스토리 컴퓨터·개발 블로그 「webcodur」

블로그 [`webcodur.tistory.com`](https://webcodur.tistory.com/)의 운영 규칙·카테고리·편집 기준·시각 규격·도구를 모은다. 실제 웹 서비스를 설계·배포·운영하며 익힌 기술 스택과 실전 원리를 누구나 검색해 자기 프로젝트에 적용할 수 있는 보편적 IT 가이드로 정리한다. 현재 도달점과 다음 할 일은 [`cont-03-blog-tistory-dev.md`](../../continuous/cont-03-blog-tistory-dev.md), 글별 발행 기록은 `D:/feelandnote/blog-assets/tistory-dev/posts/_ledger.json`, 전체 편 목록은 같은 폴더의 `_manifest.json`이 쥔다.

필앤노트 책 블로그(`dmx777`)와 네이버 경제연구 블로그(`tlwns5598`)와는 별개 채널이다. **특정 서비스명·내부 경로·서버 IP·키·토큰을 노출하지 않으며 상호 링크·복붙을 하지 않는다.**

## 1. 접근 환경과 자산

**이 계정은 `ego lite`의 `Web Codur` 프로필로 접근한다.** 책 블로그 Chrome 프로필(`C:/project/_chrome-naver`)이나 경제 블로그 프로필(`feelandnote`)과 섞지 않는다. 경로·프로필 ID·작업 공간 이름과 모든 검증 임계값의 단일 원천(SSoT)은 `D:/feelandnote/blog-assets/tistory-dev/tools/config.mjs`다.

| 리소스 | 위치 · 원천 | 비고 |
|---|---|---|
| 블로그 주소 | `https://webcodur.tistory.com` | 개인 컴퓨터·개발 기술 블로그(`ORIGIN`) |
| 관리 화면 | `https://webcodur.tistory.com/manage/` | `/manage/posts/`(글 관리), `/manage/newpost/`(글쓰기), `/manage/category`(카테고리), `/manage/design/skin/edit`(스킨 편집) |
| 브라우저 · 프로필 | `ego lite` (`config.mjs`의 `EGO_PROFILE_NAME`·`EGO_PROFILE_ID`·`EGO_SPACE_NAME`) | 운용 규약은 [`res-06-ego-browser.md`](../../resource/res-06-ego-browser.md)와 `ego-browser` 스킬을 따른다 |
| 로컬 자산 · 원장 | `D:/feelandnote/blog-assets/tistory-dev/` | git 밖. `posts/`(블로그 카테고리와 동일한 영문 2단계 위계 `<대분류-slug>/<소분류-slug>/<글-slug>/` 안에 `post.md`·`post.html`·`meta.json`·표지·도표, 최상위 `_ledger.json`·`_manifest.json`), `tools/`(SSoT 설정·감사·렌더·발행 스크립트, `publish-job.json`), `skin-backup/`(스킨 HTML·CSS 백업) |

- 카카오 로그인이 풀렸거나 예약 발행 시 캡차(`dkaptcha`)가 뜨면 우회하지 않고 `task.handOff()`로 사용자에게 넘긴다.
- 한 번에 한 탭·한 작업만 실행하고, 작업이 끝나면 `task.finish({ keep: [] })`로 공간을 닫는다.

## 2. 블로그 구성

이중 분류와 특정 벤더명을 걷어낸 7개 대분류 체계로 운용한다(`CS 기초`, `프로그래밍`, `웹·앱 개발`, `데이터베이스`, `인프라·DevOps`, `개발 도구·AI`, `자격증`). 영문 폴더명과 블로그 한글 카테고리명의 대응 표는 `tools/config.mjs`의 `CATEGORY_TREE`가 쥐며, 로컬 `posts/` 폴더 위계는 모두 영문 소문자·하이픈으로 둔다(`audit-local.mjs`가 폴더 위치·`slug`·`meta.json` 카테고리 일치를 검사한다).

## 3. 편집 · 문장 · 비식별화 원칙

- **보편적이고 자연스러운 제목.** `[태그]` 말머리나 특정 프로젝트의 스크립트·옵션 나열을 빼고, 개발자가 검색할 만한 자연스러운 제목을 쓴다. URL 슬러그(`urlSlug`)는 영문 소문자와 하이픈으로 간결하게 적는다.
- **글 호흡과 구성.** `문제 배경(왜 필요한가) → 전체 구조 도표(세로형 1~2장) → 핵심 원리와 코드 요약 → 실무 주의점 2~3개` 순서로 쓴다. 자동 목차(`.book-toc #toc`)를 포함하며, 최소 소제목 수와 최소 본문 길이는 `tools/config.mjs`의 `MIN_H2_COUNT`·`MIN_HTML_CHARS`가 쥔다.
- **용어 자연 풀이.** `standalone`, `cgroup`, `mTLS`, `SSoT`, `Blue/Green`, `TWA` 같은 기술 용어가 처음 나오면 문맥 안에서 한 줄로 쉽게 풀어 준다.
- **완전 독립성과 비식별화.** 특정 서비스명, 내부 앱 이름·경로, 도메인 고유 테이블명, 실제 서버 IP, 클라우드 식별자, 연재 의존 문구(「다음 글에서는」「이전 글에서」)를 일절 넣지 않는다.
- **AI 문체·번역투 금지.** 상투구와 번역투 동사구, 원고 내 raw `<svg>` 직접 삽입을 금지한다. 금지 패턴과 검사 함수는 `tools/config.mjs`의 `FORBIDDEN_PATTERNS`·`assertBlogSafe`가 쥔다.
- **발행 페이스.** 매일 `09:00 KST` 1편씩 예약 발행을 기본으로 한다.

## 4. 비주얼 · 스킨 규격

무료 로컬 Puppeteer + `sharp` Lanczos 리샘플링과 OFL 글꼴(`tools/config.mjs`의 `FONT_DIR`)로 만든다.

- **스킨 타이포그래피.** `skin-backup/` 원본을 보존한 채 `<head>`에 `Pretendard Variable`·`JetBrains Mono`를 연결하고, 본문 가독성·소제목 강조선·목차(`.book-toc`)·코드·표 스타일을 멱등 적용한다(`tools/apply-skin.mts`).
- **대표 표지.** 최상단 1:1 정사각형 표지 PNG를 본문 가운데 정렬로 배치한다. 원본 치수와 본문 표시 폭은 `tools/config.mjs`의 `COVER_SIZE`가 쥐고, `*-cover-spec.json`에서 `tools/render-cover.mts`로 생성한다.
- **본문 세로형 도표.** 모바일 가독성에 맞춘 순수 1열 세로형 PNG를 톤드 배경 + 고대비 잉크로 그린다. 폭·최소 높이·모바일 검수 시트 폭은 `tools/config.mjs`의 `DIAGRAM_SPEC`이 쥐며, `tools/render-svg.mts`로 2× DPR 렌더 후 `*-mobile-340-sheet.png` 시트로 눈 검수한다. 업로드 시 크기 변경 없이 원본 폭 그대로 가운데 정렬한다.

## 5. 도구

모든 도구는 `D:/feelandnote/blog-assets/tistory-dev/tools/`에 둔다. 모든 스크립트는 `config.mjs`를 import해 경로·프로필·검증 기준을 공유한다.

| 도구 | 역할 | 비고 |
|---|---|---|
| `config.mjs` | 경로·블로그 주소·프로필·`CATEGORY_TREE`·금지어·치수·길이 임계값과 `scanPosts`·`findPost`·`assertBlogSafe` 단일 원천 | 모든 도구가 여기만 참조한다 |
| `node audit-local.mjs` | `posts/` 카테고리 위계·`meta.json` 일치·금지어·비식별화·AI 문체·이미지 치수·목차·H2 수·중복을 검사하고 `_manifest.json`을 갱신한다 | 0건 통과 확인 뒤 업로드한다 |
| `npx tsx render-cover.mts <spec.json>` | 1:1 대표 표지를 렌더링한다 | `COVER_SIZE`·`FONT_DIR` 사용 |
| `npx tsx render-svg.mts <spec.json>` | 본문 세로형 도표와 모바일 검수 시트를 렌더링한다 | 글자 잘림·넘침을 시트로 눈 검수한다 |
| `publish.mjs` | `publish-job.json`(`slug`, `at`)을 읽어 이미지 업로드 → HTML 입력 → 예약 발행 → 재오픈 검수 → `_ledger.json` 기록까지 수행한다 | `ego lite` 런타임에서 실행. 캡차 감지 시 즉시 `task.handOff()` |
| `verify-after-captcha.mjs` | 사용자가 캡차를 통과한 뒤 발행 목록·편집기 재오픈을 검수하고 `_ledger.json`에 기록한다 | `publish-job.json` 기준 |
| `save-draft.mjs` | `publish-job.json`(`slug`, 선택 `deleteDraftKeyword`)을 읽어 이미지 업로드와 HTML 입력 뒤 임시저장함에 저장하고 재조회 검수한다 | 단건 임시저장 경로 |
| `save-drafts-batch.mjs` | 미발행(`ready_local`) 글을 순차로 임시저장함에 일괄 적재하고 편마다 서버 재조회 검수 후 `_drafts-ledger.json`에 기록한다 | 이미 임시저장된 제목은 건너뛰고, 캡차나 연속 2회 실패 시 즉시 중단 |
| `npx tsx apply-skin.mts` | `skin-backup/` 원본을 바탕으로 글꼴·타이포그래피 CSS를 멱등 적용한다 | `SKIN_BACKUP_DIR` 사용 |

## 6. 티스토리 편집 · 발행 함정

- **예약 발행 시 `dkaptcha` 캡차.** 티스토리는 예약 발행 버튼을 누를 때 캡차가 뜰 수 있다. 자동 우회를 시도하지 않고 `Page.bringToFront` + `task.handOff()`로 사용자에게 넘긴 뒤, 통과 후 `verify-after-captcha.mjs`로 서버 저장을 검증하고 원장을 기록한다.
- **임시저장함 활용.** 임시저장 단계에서는 캡차가 뜨지 않는 경우가 많아, 여러 편을 한꺼번에 올릴 때는 `save-draft.mjs`로 임시저장함에 적재한 뒤 예약 발행만 수동으로 진행하는 편이 안정적이다.
- **「이어서 작성」 대화상자.** `/manage/newpost/` 진입 시 뜨는 이어쓰기 `confirm`은 `dismissDialog()`로 닫아 빈 편집기에서 시작한다.
- **이미지 분리 탭 업로드.** 본문 HTML 주입 전에 별도 임시 탭에서 첨부 메뉴(`#mceu_0-open` → `사진`)로 이미지를 올린 뒤 HTML 모드(`CodeMirror`)에서 생성된 `[##_Image|..._##]` 토큰을 추출해 본문의 `<!-- COVER:... -->`·`<!-- DIAGRAM:... -->` 자리에 치환한다. 표지 토큰에만 `COVER_SIZE.displayWidth`를 적용하고 도표는 원본 폭을 유지한다.
- **HTML 본문 주입.** 빈 편집기에서 HTML 모드로 전환한 뒤 `.CodeMirror`에 포커스를 맞추고 CDP `Input.insertText`로 전체 HTML을 넣는다. 저장 후에는 반드시 편집기를 다시 열어 TinyMCE 본문 길이·`.book-toc #toc`·이미지 `naturalWidth > 0`을 검증한다.

## 7. 콘텐츠 시리즈 구성

편별 제목·카테고리·폴더 위치·상태의 단일 원천은 각 글 폴더의 `meta.json`과 `audit-local.mjs`가 생성하는 `posts/_manifest.json`이다. 보편적 실전 IT 가이드 18편을 다섯 묶음으로 두고, `자격증`(`cert/`) 대분류에 리눅스마스터·정보처리기사 등 IT 자격증 연구·공부 글을 확장한다.

| 파트 | 범위 | 다루는 주제 |
|---|---|---|
| Part 1. 구조·개발 기반 | 01~02편 | pnpm 모노레포 구조 설계, 문서·코드 단일원천(SSoT) 자동 점검 |
| Part 2. 소형 Linux · Cloudflare | 03~07편 | 저사양 VPS 메모리·스왑, 방화벽·mTLS, Tunnel·HTML 캐시, 봇 제어, 무인 운영 자동화 |
| Part 3. 무중단 배포 | 08~10편 | Blue/Green 슬롯 전환, Windows→Linux 빌드 배포, 배포 후 자동 검증·롤백·선택적 퍼지 |
| Part 4. DB · 인증 · 백업 | 11~14편 | 자체 PostgreSQL + REST API 구축, DB 트리거 캐시 무효화, 조회 장애 방어, 암호화 일일 백업 |
| Part 5. Next.js · 모바일 · AI | 15~18편 | 메모리 누수·슬롯 공유 캐시, 다국어·SEO 체크리스트, PWA·Android TWA, AI 에이전트 워크플로 |

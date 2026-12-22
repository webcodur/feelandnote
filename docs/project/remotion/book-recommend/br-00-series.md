# 서재 탐방 — 시리즈 규격

인물의 추천 도서를 소개하는 영상 시리즈다. 이 문서는 데이터 흐름·에피소드 데이터·제작 절차·상태 관리를 쥔다. 윤리·표지·개발 불변 규칙은 [공통 계약](br-01-rules.md), 형식별 규격은 [허브](README.md)의 문서 지도에서 찾는다.

## 1. 데이터 흐름

콘텐츠 관계·판본 표지와 영상 원고는 원천이 다르다.

```text
DB celeb_contents → contents → content_locales.thumbnail_url
        ↓ 안정 ID                         ↓ 원본 URL
book.<locale>.json                 covers/content/<contentId>/<locale>.webp
        └─────────────────────── Remotion 렌더
```

- 콘텐츠 관계·외부 표지 URL은 DB가 원본이다. 연결·캐시 규격은 [DB 연결](br-06-db-sync.md)이 쥔다.
- 영상 원고·음성·타이밍·연출 이미지는 에피소드 폴더가 원본이다.
- 제목·저자 문자열은 영상 형식에 맞춘 표현일 수 있으므로 DB 판본명으로 자동 덮어쓰지 않는다.

```text
public/episodes/<person>/
  <locale>.json          콘텐츠 (텍스트, 메타, 이미지, tts 오버라이드)
  <locale>.timing.json   타이밍 (voiceTimings, *Duration) — 파이프라인이 만든다
    ↓
script.ts (JSON import → mergeEpisode → currentEpisode export)
    ↓
scripts/voice/2-synthesize.ts  →  tts.replace 치환맵·tts.titles 오버라이드 적용
    ↓                  --update-json이면 duration을 timing.json에 되쓴다
timing.ts (타이밍 상수 + 계산 함수)
    ↓
롱폼 legacy/BookRecommendLongLegacy.tsx · 쇼츠 BookRecommendShort.tsx · 1권 BookRecommendSolo.tsx
```

- 텍스트·TTS 오버라이드는 `<locale>.json`, duration·voiceTimings는 `<locale>.timing.json`이 원본이다.
- 타이밍 상수는 `timing.ts`가 쥔다. `toFrames`는 배치용(+15 버퍼), `toAudioFrames`는 자막용(버퍼 없음)이다.
- `script.ts`가 에피소드를 불러 `mergeEpisode(content, timing)`으로 합친다. `EPISODE_NAME`을 바꿔 에피소드를 전환한다.
- 롱폼 렌더 컴포넌트가 `legacy/` 아래 있는 사정은 [제작 함정](../remotion-90-gotchas.md#현역-롱폼-컴포넌트는-이름이-legacy다)이 쥔다.
- 에피소드 실체는 자산 보관소(`D:\feelandnote\remotion-assets\episodes`)에 있고, 작업 중인 편만 `public/episodes/`에 정션으로 건다([자산 보관소와 작업 폴더](../remotion-02-workspace.md#2-자산-보관소와-작업-폴더)). 백오피스 목록은 걸어 둔 편만 보인다.
- `sw/remotion/public/episodes/` 전체가 `.gitignore` 대상이다. ripgrep 기반 검색(Grep 도구)은 무시 파일을 건너뛰므로 에피소드 대본(`book.ko.json`·`ko.json` 등)은 경로를 직접 열거나 Bash `grep -r`로 찾는다.

## 2. 에피소드 데이터 — BookEntry

필드 원본은 `src/compositions/BookRecommend/types.ts`다. 자주 쓰는 필드만 적는다.

| 필드 | 용도 |
|------|------|
| `summary` | 요약맨: 핵심 요약 |
| `contextMain` | 나레이터: 감상 배경 (3인칭) |
| `quotePairs` | 인용문+후속맥락 배열(선택). 항목은 `{ quote, quoteSource?, quoteDuration?, after?, afterDuration? }` |
| `category` | BOOK/VIDEO/GAME/MUSIC. 생략하면 BOOK |
| `contentId` | 본 서비스 `contents.id` |
| `userContentId` | 그 인물의 `celeb_contents.id`. 필드명은 에피소드 포맷 호환으로 유지하며 감상 관계 검증에 쓴다 |
| `thumbnailSourceUrl`·`thumbnailSourceLocale` | 렌더 표지 캐시를 만든 DB 원본 URL과 locale 스냅샷 |
| `stats` | DB 통계 (celebCount, celebNames, publisher 등) |
| `titleDuration`·`summaryDuration`·`contextDuration` | 음성 길이(초). timing.json에 있다 |

## 3. 음성 파일 구조

```text
public/common/voice/ko/                          ← 공용 (한국어)
  A1-service-greeting.wav, C1-label-summary.wav, C2-label-context.wav

public/episodes/<person>/voice/<locale>/gemini/  ← 인물별 음성
  A2-service-intro.wav, A3-featured-quote.wav
  B1-celeb-intro.wav, B2-philosophy.wav, E1-outro.wav
  D01a-title.wav, D01b-summary.wav, D01c-context.wav
  D01d1-quote.wav, D01d2-after.wav
  S01-intro.wav, S02-celeb-mid.wav, S03-book-context.wav  ← 쇼츠
```

엔진별 폴더 해소와 합성 규칙은 [TTS](voice/voice-02-tts.md)가 쥔다.

## 4. 새 에피소드 제작 절차

| 단계 | 작업 | 참조 |
|------|------|------|
| 1 | **편성 확인** — 순서·라이벌 묶음·분량(10권 이하 단일, 11~20권 2편, 20권 초과 선별) | [편성](br-10-lineup.md) |
| 2 | **DB 데이터 수집** — 프로필·명언·콘텐츠·통계·스펙트럼(아래 표) | — |
| 3 | **JSON 초안** — 기존 JSON을 복사해 `public/episodes/pre-todo/<name>.json`을 쓴다 | [롱폼](br-02-longform.md) |
| 4 | **텍스트 검수** — 주어 규칙·말투·진부 표현 제거 | [롱폼](br-02-longform.md), [글쓰기](writer/README.md) |
| 5 | **ID·표지 동기화** — DB 관계 연결, DB 표지 → `covers/content/<contentId>/<locale>.webp` 캐시 | [DB 연결](br-06-db-sync.md) |
| 6 | **보이스 배정** — 해설은 Gemini `Charon`, 실제 인물은 ElevenLabs | [보이스 배정](voice/voice-03-actors.md) |
| 7 | **승격** — `pre-todo/<name>.json`을 `<name>/ko.json`으로 옮기고(`_status`에 `todo`) `script.ts`에 등록 | [에피소드 상태](#5-에피소드-상태) |
| 8 | **음성 생성** — pronounce → tts(사용자 수동·유료) → `/voice-sync <name>` | [타이밍 파이프라인](voice/voice-01-timing-pipeline.md) |
| 9 | **프리뷰** — `pnpm reboot` | — |

DB 소스:

| 데이터 | 테이블 | 주요 필드 |
|--------|--------|-----------|
| 기본 정보 | `celebs` | nickname, nickname_en, bio, avatar_url, speech_tone |
| 명언 | `celeb_dialogues` | lines→quote |
| 콘텐츠 목록 | `celeb_contents` → `contents` → `content_locales` | title, creator, thumbnail_url, review, `contents.type` |
| celebCount | `celeb_contents` 집계 | content_id별 추천 인물 수 |
| 스펙트럼 | `celeb_persona` | `persona` JSONB (philosophy 작성 참고) |

- 콘텐츠는 `type IN ('BOOK','VIDEO','GAME','MUSIC')`로 조회한다. BOOK만 거르면 다른 종류가 빠진다. BOOK이 아닌 항목은 `category`를 반드시 적는다.

## 5. 에피소드 상태

진척도는 인물 폴더 안 `_status` 파일(한 줄 plain text)이 원본이다. 폴더 위치는 그룹 축(예: `three-kingdoms/`)으로 자유롭게 쓴다.

```text
public/episodes/
  pre-todo/                초안 풀 (flat JSON, 자동 생성)
  <person>/                인물 폴더 1-depth
    _status                "todo" / "live" / "done" 중 하나
    ko.json, voice/, ...   인물 자산
  <group>/<person>/        그룹 폴더 안 인물(예: three-kingdoms/zhuge-liang/)
    _status
```

| `_status` 값 | 뜻 | 들어오는 때 |
|----------|------|------|
| `todo` | 검수 완료, voice 미생성 | 초안을 인물 폴더로 승격하고 `script.ts`에 등록할 때 |
| `live` | voice·이미지 작업 중 | voice를 만든 뒤. BO 대시보드 드롭다운으로도 바꾼다 |
| `done` | YouTube 업로드 완료 | 게시한 뒤 |
| (파일 없음) | 그룹 폴더나 비활성 분류 폴더 — 인식하지 않는다 | — |

### 영문(en) 작업 시점

en 작업은 ko가 한국어 YouTube에 올라가 썸네일·자막·이미지·내러티브 구조에 큰 수정이 없다고 확인된 뒤에만 착수한다. 미리 만들면 ko를 고칠 때마다 en을 다시 해야 한다.

- 적용 범위는 `/remo-i18n-episode`, `/remo-image-anchor-sync`의 en 동기화, en 이미지 앵커, en voice 등 모든 en 파이프라인이다.
- 그래서 `live` 단계에서 en.json의 책 수·이미지 수가 ko.json과 다른 것은 정상이다. `done` 뒤에 맞춘다.

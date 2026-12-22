# Remotion 영상·음성 제작 함정 모음

Remotion 영상 제작(서재 탐방·담화·쇼츠)과 음성 파이프라인에서 확인된 함정과 버린 방법을 모은다. 음성 합성·정렬·자막 타이밍을 다루기 전, 렌더·미리보기 성능을 진단할 때, 롱폼·카드뉴스 데이터 구조를 건드리기 전, 렌더·합성 실행 여부를 판단할 때 먼저 읽는다.

## 1. 음성 합성

### Gemini TTS는 한국어 사극체를 못 낸다

모델 버전(2.5-flash-preview·3.1-flash-tts-preview)과 무관하게 한국어 사극체(비장체·낮은 톤·결연·호통·속삭임 같은 시대극 발화)를 내지 못한다. 보이스 3종 × 사극 4사례를 prefix 방식과 3.1 inline 태그 방식으로 나란히 생성해 들어 본 결론이다. 한국어 본문에 영어 inline 태그를 넣어도 톤 전환이 미미하고, `[pause]` 태그만 길이 차이로 작동한다.

- 사극체·비장체·시대극 발화는 ElevenLabs 전용이다.
- 사극 톤을 명분으로 Gemini 3.1로 올리지 않는다. 단가만 두 배가 된다.
- 「사극 톤 더 살려 보자」에 Gemini 모델 변경·태그 튜닝을 다시 제안하지 않는다. retone 파이프라인 보강(tail padding, 수동 normalize)이나 ElevenLabs로 우회한다.
- 영어 사극풍·셰익스피어풍은 시험하지 않았다. 위 결론은 한국어에 한정된다.

### ElevenLabs v3는 문장 맨 앞 대괄호 태그가 첫 구절을 삼킨다

eleven_v3는 문장 맨 앞의 감정·톤 태그(`[속삭이듯, 슬프게] 본문...`)를 연기 지시로 읽으면서 바로 뒤 첫 구절까지 흡수해 발화에서 빠뜨린다. 한국어에서 특히 잦다. 「반지의 제왕과 책들은 제게 영웅이라면…」이 「제게 영웅이라면…」부터 나오고, 표식을 끄면 정상이다. 원인은 web-bo 서재 탐방 음성 패널이 `[감정] 본문` 꼴로 태그를 앞에 붙이는 데 있다(`features/book-recommend/components/scenario-voice/types.ts`의 `buildEleText`).

- 「ElevenLabs 생성 텍스트 앞부분이 안 들어간다」는 신고는 감정·톤 표식(페이지 기본 톤 `eleSendOpts`, 구간 톤 `segmentMeta.tags`)부터 의심한다. 텍스트 조립·route는 앞을 자르지 않는다.
- 임시 회피는 표식 끄기다. 태그를 첫 구절 뒤로 밀거나 본문과 분리하는 방식은 효과 확인에 유료 생성이 든다.

### Gemini TTS 키 로테이션

키 순회 규칙은 [TTS 문서](book-recommend/voice/voice-02-tts.md)의 「Gemini API 키 로테이션」이 쥔다. 1번 키부터 429를 거듭 맞지 않도록 최근에 성공한 키 번호를 `--start-key`로 준다. 할당량은 대체로 하루 단위로 풀리므로 고정 번호를 적어 두지 않는다.

### voice 생성에는 `--normalize`가 필수다

`--normalize`가 없으면 wav가 라우드니스 정규화되지 않아 볼륨이 들쭉날쭉하고 믹스에서 음량 차이가 드러난다.

- 롱폼: `pnpm voice -- --episode <name> --long --update-json --normalize`
- 쇼츠: `pnpm voice -- --episode <name> --shorts 1 --update-json --normalize`
- 정규화만: `pnpm voice -- --episode <name> --long --normalize` (TTS 없이 OUT_DIR wav 일괄 loudnorm)
- 타깃 값은 `sw/remotion/scripts/voice/2-synthesize/normalize.ts`가 쥔다. 원본은 `.raw/`에 자동 백업된다. ElevenLabs 엔진이면 정규화를 건너뛴다.
- 순서는 voice → normalize → whisper → analyze다.

### 파이프라인 전에 tts 오버라이드를 확인한다

TTS는 에피소드 JSON의 `tts` 오버라이드 텍스트로 음성을 만들지만 화면 자막은 `segments[].text` 원문을 보인다. 오버라이드가 있으면 화면과 음성이 어긋난다. 시작 전에 `grep "tts" episode.json`으로 유무를 보고, 있으면 화면 텍스트와의 차이를 파악해 필요하면 맞춘 뒤 진행한다.

### TTS가 텍스트를 바꿨다고 의심하지 않는다

오디오와 텍스트가 다르면 TTS 변조가 아니라 분석이 틀렸거나 잘못된 소스를 본 것이다. (1) 어떤 텍스트로 생성했는지 (2) JSON 소스가 최신인지 (3) 세그먼트 매핑이 맞는지 순서로 본다.

### 백오피스 볼륨 부스트는 청감상 효과가 없다

`packages/shared/src/bo/voice-utils/audio.ts`의 `applyGain`은 곱한 직후 DynamicsCompressorNode를 limiter로 통과시킨다. 이 강한 압축이 부스트한 신호를 바로 평탄화해 1.5배를 주든 2배를 주든 들리는 크기가 같다. RMS 측정값은 2~3 dB 올라도 인지 라우드니스는 그대로다.

- wav 음량을 실제로 키울 때는 부스트 UI를 믿지 말고 ffmpeg로 처리한다.
- 라우드니스 통일이 목적이면 `normalize.ts`의 2-pass linear loudnorm을 쓴다.
- 단순 N배 부스트는 `volume=N,alimiter=level_in=1:level_out=1:limit=0.891:attack=5:release=50`이고 1.3~1.5배를 권한다. true peak는 sample peak보다 0.5~1 dB 높게 나올 수 있다.
- 처리 전 원본은 `.raw/`나 별도 `.before-*` 폴더에 둔다.
- 근본 수정은 부스트 UI의 limiter를 풀거나(threshold 0 dB·ratio 2:1·true-peak 모드) GainNode만 쓰는 것이다. 아직 고치지 않았다.

## 2. 음성 정렬과 자막 타이밍

### 버린 정렬 방식

음성 파이프라인(`2-whisper.py`·`3-timings.ts`) 개선을 제안할 때 아래 방향은 먼저 배제한다. 숫자·한자 하이라이트·앵커·발음이 무너진 에피소드에서 차례로 시도했다가 모두 실패했다.

| 쓰지 않는 방향 | 이유 |
|---|---|
| wav2vec2 forced alignment에 원고 text 직접 전달(`whisperx.align(synth_segments, ...)`) | 한국어 모델은 원고를 타깃으로 줘도 숫자·한자·고유명사 구간이 어긋난다 |
| WAV silence 분할 + 음절 비례 분배 | 한국어 TTS 오디오에서 silence 경계 검출 자체를 믿을 수 없다 |
| ASR + diff-match-patch 단독(현행) | 부분적으로 작동하지만 숫자 literal 재구성과 시간창 압축(「1576년」이 140ms로 눌림) 버그가 남는다. 현상 유지용이다 |

남은 경로는 **ASR+diff 유지 + LLM 보정 후처리**다. LLM은 오디오를 못 듣지만 whisper text와 display_text를 대조해 오인식을 고치고 비상식적인 duration을 재분배할 수 있다. 기계적인 묘수를 더 찾지 않는다.

### sub 청크 분할은 LLM이 손으로 한다

쇼츠·롱폼 voiceTimings의 sub 청크를 글자 수 임계나 어절 묶음 알고리즘으로 일괄 분할하지 않는다. 그렇게 자르면 관형절과 피수식어(「평생 품어 온 / 단어입니다」), 고유명사(「'낯선 땅 / 이방인'으로」)가 한꺼번에 깨진다. `sub.join === text` 검증 통과는 의미 단위를 보장하지 않는다. `remo-voice-sync` 스킬의 우선순위대로 LLM이 한 문장씩 직접 쓴다.

분할 우선순위·자르지 않는 곳·검증은 [타이밍 파이프라인 「chunk」](book-recommend/voice/voice-01-timing-pipeline.md#5-chunk--의미-단위-분할)이 쥔다. 한 단위라도 어긋나면 결과 전체가 반려된다. 담화 발언 자막 덩어리(chunks)도 같은 원칙으로 수동 분할한다.

### 옛 대본 잔재 wav가 배속 산출을 오염시킨다

대본을 고친 뒤 재생성하지 않은 옛 wav가 남으면 배속 산출(`remo-voice-cps-match`)이 망가진다. `match-cps`의 wav 매칭 정규식이 멀티토막 접미사 `_\d+`(예: `D10d4_2-after.wav`)를 같은 필드로 합산하므로, 이 파일이 옛 잔재이면 짧은 현재 글자 수를 긴 wav 합으로 나눠 자/초가 절반 이하로 떨어지고 정상 음성이 ×2.0 클램프로 폭주한다. 실제 발화는 토막마다 정상 속도라 무음 문제로 오인하기 쉽다.

1. `3-transcribe.py`가 「잔존 WAV N건 — 에피소드에 해당 세그먼트 없음」을 보고하면 잔재 후보로 본다.
2. 각 wav 세그먼트 텍스트가 현재 `book.ko.json`(quote·after·contextMain)에 있는지 대조한다. 0개 매칭이면 잔재이고, 부분 매칭(뒷 문장만 없음)이면 wav가 옛 버전이라 재생성 대상이다.
3. 잔재를 현재 음원 경로에서 분리한 뒤 match-cps를 다시 산출한다. 복구본은 [작업 파일·백업 원칙](../data/README.md#1-작업-파일백업)을 따른다.

### 발화속도 통일 (`remo-voice-cps-match`)

서재 탐방 음성의 체감 발화속도(자/초)를 목표값으로 맞춘다. 호출어는 「배속 맞춰줘」「발화속도 통일」「자초 맞춰」다.

- 스크립트는 `sw/remotion/scripts/voice/match-cps.ts`(`pnpm voice:match-cps --episode <ep>`)다. 배속 r = 목표 자초 ÷ (공백 제외 글자 수 ÷ wav 실측 길이)이고, 토막은 wav를 전부 합산해 필드 평균을 맞춘다. 목표값·클램프 범위는 그 스크립트가 쥔다. 기본은 dry-run이고 `--apply`로 저장하며, 제목은 `--include-title`일 때만 넣는다.
- 결과는 `book.ko.json`의 `*PlaybackRate`(summary·contextMain·quote·after)에 저장되고 `playback-rate.ts`가 `<Audio playbackRate>`로 렌더에 반영한다. 원본 wav와 타이밍은 바뀌지 않는다.
- 자/초는 BO `ScenarioRow.tsx`에 보인다. `×N` 표시는 영상 배속이 걸린 것이고, 하단 ×2는 미리보기 전용(localStorage)이다.
- 엔진은 `voice-select.json`의 `slots[파일명] ?? default(gemini)`다.

### align 출력의 0s를 컷 묻힘으로 단정하지 않는다

`pnpm voice:align` 출력의 `imageChangeAt "..." #1 → 0s (sentence)`는 sentence 단위 매칭의 기본 대체값일 수 있다. whisper가 합성 음성을 호흡 단위로 묶어 문장 경계가 합쳐져도 sub 분할 시점이나 word-timing이 컷 전환점을 따로 잡는 경로가 있어, 로그에 0s가 찍혀도 렌더에서는 모든 컷이 정상으로 나온다.

- 실제 timing.json의 컷 시각이나 렌더 영상으로 확인한 뒤 보고한다. 확인하지 못했으면 「확인이 필요한 의심」으로만 말한다.
- 사용자가 영상에서 정상 동작을 확인했다고 하면 추가 보정을 하지 않는다.

### elon-musk 1권 모드(solo)는 쓰지 않는다

elon-musk 서재 탐방의 롱폼은 10권 본편(타이밍 키 `D01`~`D10`과 intro·philosophy·outro인 B1·B2·E1)이다. 1권 모드(`solo-B01/S**-s*`)는 버렸다. 같은 `meta.ko.timing.json`에 solo 세그먼트가 남아 `voice:align --long`·`voice:chunk` 검증에 걸리지만 렌더에 쓰이지 않으므로 그 경고는 조치하지 않는다.

## 3. 렌더와 미리보기

### 켜 둔 Studio는 모듈 경로 개편을 못 따라온다

공용 패키지 승격 등으로 import 경로가 바뀌면 떠 있던 Studio의 webpack이 옛 캐시로 새 모듈을 빈 모듈로 읽어 `export 'X' was not found in './voice-names' (module has no exports)` 류 경고를 쏟는다. ① `npx remotion bundle`(프로덕션 번들)에서 경고가 0이면 코드는 멀쩡하다 ② 새 포트로 띄운 Studio에서 경고가 사라지면 캐시 문제다 → 기존 Studio를 다시 띄운다. tsc 통과는 번들 통과를 보장하지 않으므로, shared를 엔진 번들에 처음 물릴 때는 번들 단위로 검증한다.

번들을 가볍게 만든 뒤에도 켜 둔 Studio는 옛 무거운 감시 그래프로 돈다. 저장 반영이 이상하게 느리면(새로 띄우면 수 초 → 1~2초) 재시작부터 의심한다.

### renderStill의 이미지는 Remotion `<Img>`를 쓴다

renderStill로 정지 이미지(카드뉴스 등)를 뽑을 때 이미지는 `import { Img } from 'remotion'`을 쓴다. `<Img>`는 onload까지 delayRender로 렌더를 붙잡지만 일반 `<img>`는 붙잡지 않아, 외부 URL 이미지(R2 아바타 등)가 빈 배경으로 나간다. 로컬 staticFile 이미지는 뜨고 Studio 미리보기도 멀쩡해 더 헷갈린다.

### 렌더는 public을 통째로 복사하지 않는다 — 창고 방식

렌더는 시작할 때 `public/`을 번들 폴더로 복사하는데, 이 저장소의 public은 수 GB라 반복하면 `Temp/remotion-*`이 쌓여 ENOSPC가 난다.

**`pnpm render:staged -- --series <discourse|book-person> --episode <편>`**이 렌더 직전에 그 편이 참조하는 것만 임시 폴더(`.render-stage/`, 보관소가 있으면 그 옆)에 하드링크로 모으고 `--public-dir`로 넘긴다. `--series`는 필수이고, 렌더가 끝나면 창고를 지운다(링크만 끊겨 원본은 무사하다).

- 담는 것은 그 편 폴더(발주 참고·문서·백업·합성 원본 제외) + `common/` + `fonts/` + 그 편이 실제로 재생하는 곡이다. 규칙은 `scripts/render/stage.ts` 한 곳이다.
- 창고 조립이 실패하면 통짜로 넘어가지 않고 사유를 찍고 멈춘다. 통짜로 뽑으려면 `--full-public`을 사람이 붙인다.
- 창고 안 파일은 고치지 않는다. 하드링크라 원본이 함께 바뀐다.
- Studio는 복사하지 않으므로 대상이 아니다. `render:cards` 번들도 public 전체를 Temp로 복사하므로 가끔 정리한다.

### 렌더 스크립트 stdout에 손대지 않는다

`sw/remotion/scripts/render/render-all.ts` 같은 핫패스에 `process.stdout._handle.setBlocking(true)` 같은 동기 쓰기 강제, console.log 플러시 훅, 그 밖의 stdout 동작 변경을 넣지 않는다. 성능 영향은 작지만 30분~1시간짜리 렌더의 안정성을 우선한다.

진행을 보고 싶으면 `fs.appendFileSync`로 사이드카 로그 파일에 쓰거나, 산출 디렉터리 mtime을 밖에서 보거나, 사용자가 TTY 터미널에서 직접 실행한다. 어느 쪽이든 렌더 스크립트 본체에 넣기 전에 사용자에게 묻는다.

### Studio 미리보기 렉은 추측하지 말고 프로파일부터 뜬다

「1배속도 못 돌린다」 류 신고는 코드를 훑어 추측하지 말고 프로파일을 먼저 뜬다. 영상 인코딩을 의심하기 쉽지만 실측하면 JS가 대부분인 경우가 있다. 팩션 BGM 덕킹 콜백이 매번 전 구간을 bezier easing으로 훑어 11fps까지 떨어졌다가, 단일 구간 탐색 + useMemo + React.memo로 60fps를 넘긴 선례가 있다.

측정: scratchpad에 `npm i puppeteer-core` → 실행 중인 Studio URL을 열고 스페이스로 재생 → (1) rAF 델타로 실효 fps와 `page.metrics()`로 Script·Style·Layout 분해 (2) CDP `Profiler.start/stop`으로 셀프타임 상위 함수 집계. 헤드풀 Chrome(`C:/Program Files/Google/Chrome/Application/chrome.exe`)을 쓰고, goto는 「frame detached」가 잦아 newPage 재시도 루프를 둔다.

- `<Audio volume={fn}>` 콜백은 재생 프레임마다뿐 아니라 Studio 타임라인이 음량 곡선을 그리며 구간 전체에 대해 부른다. 콜백 안에서 전 구간 배열을 돌거나 bezier easing을 남발하지 않고, 병합·정렬된 구간에서 해당 구간 하나만 계산한다.
- 콜백 참조도 memo로 고정해야 곡선 캐시가 산다.
- 컴포지션 최상위는 useCurrentFrame으로 매 프레임 다시 그려지므로 프레임과 무관한 자식(BGM 등)은 React.memo로 끊고, 컷 레이어는 화면 밖이면 내용 생성 전에 null을 돌려준다.

## 4. 데이터 구조

### 롱폼 본문 토막별 독립 설정

서재 탐방 롱폼(요약·감상배경·후속맥락)을 여러 토막으로 나누면 각 토막이 화자·음량·배속·효과음을 따로 갖는다.

- 토막 1개면 기존 단일 필드(`afterSpeaker`·`summaryGainDb` 등)를 그대로 쓴다.
- 토막 2개 이상이면 배열 필드 `*PartSpeakers`·`*PartGainDbs`·`*PartPlaybackRates`·`*PartSfxs`(after·summary·contextMain 12종)를 쓴다. 읽기 대체는 `배열?.[p] ?? 단일값`이다. 토막 인덱스 p는 `bookFieldParts(본문, *Parts)` 순서이며 음성 파일명 part 인자(`vnBookAfter(i,pi,ap)` 등)와 같다.
- 관련 파일은 `types.ts`, BO 편집기(`useLongformState`의 `updateBookPartSetting`·`updateAfterPartSetting`, `BookSection`·`QuotePairRow` footer), 렌더 `legacy/BookRecommendLongLegacy.tsx`, `playback-rate.ts`, `longform-sfx.ts`, 음성 `jobs.ts`다.
- 오디오의 물리적 `playbackRate`는 제목·인용·요약·감상배경·후속맥락의 `<Audio>` 모두에 `clampRate(...)`로 건다. 타임라인과 자막 시각만 1/r로 줄이고 오디오를 원속으로 두면 배속 구간이 뒤에서 잘린다. 배속 미설정이면 `clampRate(undefined)=1`이다.

### 영상 제작 편집기는 web-bo에 있다

가상 담화는 web-bo `/discourses`, 서재 탐방은 `/book-recommend`, 책과 사람은 `/book-person`, 랭킹은 `/rankings`에서 편집한다. remotion-bo는 없다.

- `api/[series]/cards/[name]`은 이름과 달리 서재 탐방 카드뉴스다. 디스크 파일명 `faction-cards.json`을 바꾸면 편성이 끊기므로 개명하지 않는다. 규격은 [카드뉴스](book-recommend/br-60-card-news.md)가 쥔다.
- 사진·음성 같은 로컬 자산은 `sw/remotion/` 디스크에 있다. web-bo의 로컬 자산 창구는 `sw/web-bo/.env`의 `REMOTION_LOCAL=1`이 없으면 503과 사유를 낸다.

### 현역 롱폼 컴포넌트는 이름이 legacy다

서재 탐방 롱폼은 이름이 거꾸로 붙어 있다. 실제 `-L-VID` 렌더는 `legacy/BookRecommendLongLegacy.tsx`(Root.tsx가 `BookRecommendLegacy`로 import) + `legacy/BookCardVisualLegacy.tsx` + `legacy/CinematicPanelLegacy.tsx` + `legacy/PortraitSubtitles.tsx`다.

- 이미지 앵커 매칭이나 자막 점등이 이상하면 `legacy/BookCardVisualLegacy.tsx`의 `resolveImageTransitions`를 본다. 다토막 책은 `mergePartTimings`로 병합한 타이밍을 summary·context 키에 덮어써 넘겨야 둘째 토막부터 이미지가 잡힌다.
- dead 코드는 `Root.tsx`부터 import 그래프를 BFS로 훑어 판별한다. export만 되고 composition에 안 쓰이는 경우까지 잡으려면 index.ts의 re-export도 끊고 다시 계산한다.

## 5. 환경

### web-bo 프로덕션 빌드는 webpack으로 한다

`sw/web-bo`의 `build`는 `next build --webpack`이다. Next 16 기본 빌더 Turbopack이 로컬 렌더 산출물을 fs로 훑는 관리 route를 정적 분석하며 `out/` 디렉터리를 번들 자산으로 추적해 실패한다. 현행 경로는 `@feelandnote/shared/bo/remotion-root`의 `REMOTION_ROOT`를 쓰지만 빌드 정책은 webpack으로 둔다. dev(`next dev`, turbopack)는 lazy 컴파일이라 그대로 둔다. 빌드가 `.next`를 덮으므로 떠 있던 dev 서버는 한 번 다시 띄워야 한다.

### whisperx는 Python 3.12로 실행한다

`voice:transcribe`(`scripts/voice/3-transcribe.py`)는 whisperx를 import한다. Bash의 기본 `python`은 에이전트 venv(`hermes-agent/venv`)라 whisperx가 없어 `ModuleNotFoundError`로 실패한다. whisperx는 Python312(`C:\Users\webco\AppData\Local\Programs\Python\Python312`)에만 있으므로 `py -3.12 scripts/voice/3-transcribe.py …`로 부른다. 단건 STT도 Python312의 CLI를 쓴다.

### R2 음성 파일 경로

- web-bo 원본은 `celebs/{celebId}/voice/{locale}/{fileName}.mp3`다(명언 `quote.mp3`, 대사 `g1.mp3` 등).
- remotion 영상 음성은 로컬 `public/voice/{episode-name}/` 전용이다. R2 동기화(`voice-r2.ts`·`r2-manifest.json`)는 쓰지 않는다. R2는 셀럽 아바타 같은 일반 저장소로만 쓴다.

## 6. 작업 규칙

### 렌더는 명시적으로 시킬 때만 돌린다

`pnpm render`는 사용자가 「렌더해」「돌려봐」라고 할 때만 실행한다. 「바꿔봐」「수정해」「적용해」는 코드 수정만 뜻한다. 렌더는 수 분에서 한 시간이 걸려 작업 흐름을 막으므로, 코드를 고친 뒤에는 「확인하려면 렌더할까?」라고 묻고 기다린다.

### 음성 합성·파이프라인도 요청받을 때만 돌린다

모든 음성 합성(Gemini·ElevenLabs·파이프라인)은 명시적인 요청이 있을 때만 실행한다. ElevenLabs는 LLM이 품질을 판단할 수 없어 사용자가 사이트에서 직접 듣고 고르고, Gemini도 톤을 사람이 귀로 검수하며, 합성·정렬은 시간과 키를 쓴다.

- 텍스트가 바뀌었다고 wav를 지우고 `voice:tts`를 돌리지 않는다. 「음성 재생성 필요」만 보고하고 기다린다.
- 「음원 만들어줘」「재생성 ㄱ」「voice 다시」에 `voice:tts`를, 「파이프라인 돌려줘」「/voice-sync」「sub 채워줘」에 transcribe·align·chunk를 돌린다.
- ElevenLabs 슬롯은 합성하지 않는다(`--engine elevenlabs` 금지). 감정 태그를 넣으려고 `tts.replace`를 편법으로 쓰지 않는다.
- celeb 오디오는 사용자가 「celeb-N 됐다」고 알린 뒤 후속 작업을 한다. 구버전인지 먼저 점검·경고하지 않는다.

### 쇼츠 기반 롱폼 섹션은 고치지 않는다

롱폼(ko.json) 책 섹션 가운데 images 배열이 `shorts/s1/`·`shorts/s2/` 같은 쇼츠 폴더 이미지로 주로 채워진 섹션은 쇼츠에서 끌어온 것이다. 쇼츠가 원천이라 롱폼만 고치면 어긋나므로, 이런 섹션의 텍스트(contextMain·quote·after)는 검토·수정에서 뺀다.

- 책 섹션을 보기 전에 images 배열부터 본다. `shorts/s*/` 경로가 절반 이상이면 쇼츠 기반이다.
- 비판적 검토·문장 다듬기·억지 연결 진단까지 모든 텍스트 작업이 대상이다. 「쇼츠도 같이 손봐 달라」는 지시가 있을 때만 예외다.

### 타이밍 저장이 원문을 덮지 않게 한다

VoiceTimingEditor 저장(`SyncModeContent.handleSave`)에서 토막 배열을 `segs.join(' ')`로 합쳐 원문 필드(shorts `seg.text`, books summary 등)에 다시 쓰지 않는다. 토막 분할이 `text.split(/\s+/)` 기준이라 `\n`·`\n\n`이 공백으로 뭉개지고, 원문이 git 미추적이라 되돌릴 수도 없다.

- 저장 핸들러는 `voiceTimings[secKey][i].text`(토막별 자막)만 갱신한다. 원문은 `SyncModeContent`의 「원문 텍스트」 영역에서 직접 고치고 `\n`을 그대로 둔다.
- `/\s+/`나 `split(' ')` 뒤 `join(' ')`으로 도는 함수가 원문에 닿는 순간을 막는다. `splitTextAtRatio`·`shiftWord`는 토막 자막 표시용이라 원문에 닿지 않는 한 괜찮다.

### 타이밍 저장은 상태가 아니라 ref에서 읽는다

여러 컴포넌트를 거치는 상태 전파(`onSegmentsChange` → `onEpisodeChange` → `setEpisode`)는 stale closure로 최신 데이터를 놓친다. 저장 버튼은 독립 컴포넌트(`SyncModePanel`)에서 `segmentsRef`를 직접 읽어 조립한다.

- 에피소드 JSON 같은 사용자 파일을 시험하려고 직접 고치지 않는다.
- voiceTimings의 `text` 필드는 수동 오버라이드 전용이다. 없으면 자동 문장 분할로 동작한다.

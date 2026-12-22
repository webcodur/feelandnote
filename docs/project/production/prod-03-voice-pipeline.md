# 음성 파이프라인 — 이 저장소의 배선

범용 파이프라인(단계·기법·기준값)은 [`res-11`](../../resource/res-11-voice-pipeline.md)이 쥔다. 이 문서는 이 저장소에 그것이 어떻게 연결됐는지만 둔다. 값은 아래 표의 정본 코드가 쥔다. 서재 탐방 5단계 실행은 [`voice-01`](../remotion/book-recommend/voice/voice-01-timing-pipeline.md), 음성 정리는 [`prod-04`](prod-04-voice-cleanup.md), 환경변수는 [`platform-04`](../platform/platform-04-env-vars.md), audio-bo는 [`apps-02`](../apps/apps-02-audio-bo.md)가 쥔다. 작업 자료는 [데이터 원칙](../data/README.md)대로 폐기한다.

## 1. 명령(`sw/remotion`)

```text
pnpm voice:pronounce     1. 발화 사전 등록 (1-pronounce.ts)
pnpm voice:tts           2. 합성 + 정리 + 정규화 (2-synthesize.ts, --list 로 목록)
pnpm voice:transcribe    3. whisperx 전사 (py 런처 필수)
pnpm voice:align         4. 정렬 + 안전망 (4-align.ts)
pnpm voice:chunk         5. 청크 분할/적용/--check (5-chunk.ts)
pnpm voice:match-cps     +  자/초 배속 산출 (match-cps.ts)

셀럽 대사: sw/audio-bo/scripts/celeb-dialogue-voice-*.py → web-bo/scripts/celeb/dialogue-voice-publish.ts
```

## 2. 시리즈별 배선

**서재 탐방(BookRecommend)**

- 나레이터·요약·쇼츠는 Gemini 무료 키, 실제 인물 구간은 ElevenLabs만 쓴다. Gemini `VOICE.celeb`은 폴백 전용이다. 역할 판정은 `roleForLongformKey` 같은 정책 함수가 한다.
- 기본 보이스는 Charon, 스타일 prefix는 `NARRATOR_STYLE_DEFAULT`다.
- 저장은 `public/episodes/<에피>/voice/<locale>/<engine>/…wav`, 타이밍은 같은 폴더 `*.timing.json`의 `voiceTimings`·`duration`·`subTimings`다.
- 세그먼트의 `imageChangeAt`은 텍스트 앵커에서 발화 시각으로 해소되고, 배속을 적용하면 duration과 함께 1/r로 줄어든다.

**책과 사람(book-person)**

- 나레이션은 Gemini, 인물 인용은 ElevenLabs다. 공용 엔진(`lib/gemini-engine.ts`·`lib/elevenlabs-engine.ts`)을 쓰고 잡 구성·스타일만 에피소드가 쥔다.
- ElevenLabs 인용 문장 앞에는 오디오 태그를 둔다(기본 `[deliberate]`).

**셀럽 대사 22종**

- ElevenLabs만 쓴다. 생성은 `sw/audio-bo/scripts/celeb-dialogue-voice-generate.py`다.
- 슬롯은 상황(greeting/roll call/deploy/battle win·draw·lose/clash attack/quote) × 변형 3개다. 슬롯·파일명은 shared `voice-names.ts`와 web-bo `voice-path.ts`가 쥐고, 파이썬은 생성 JSON으로 받는다.
- QC는 `celeb-dialogue-voice-qc.py`(whisper 재전사 대조)다. `low-match`는 원문 대조로 판단하고 `unmatched-tail`·`tag-spoken`은 공개 전에 해소한다.
- 발행은 `dialogue-voice-publish.ts`로 manifest 22개·voice ID·파일을 확인한 뒤 `--apply`한다. 기존 R2 음원은 `_backup`에 두고, 발행 뒤 `voice_v` 쿼리로 캐시를 끊는다.

**audio-bo 작업실**

- 인터뷰 추출(yt-dlp) → 정리(DeepFilterNet) → 전사(faster-whisper) → 학습·합성(GPT-SoVITS 실험)이다. 루트 경로는 `src/lib/paths.ts`가 쥐고 worker가 env로 주입한다. `audio-worker.ps1`은 env 없이 돌지 않는다.
- 사용자 웹에는 읽어주기 합성 경로를 두지 않는다.

## 3. 정본 상수

규칙을 바꿀 때는 정본만 고친다. 나머지는 import한다.

| 값 | 정본 | 소비자 |
|---|---|---|
| ElevenLabs 기본 설정·`EleSettings` | `packages/shared/src/bo/voice-utils/elevenlabs-defaults.json`·`engine.ts` | web-bo·remotion·audio-bo. 요청은 TS `shared/src/lib/elevenlabs-tts.ts`, Python `celeb_dialogue_voice_common.py`. v4가 지원하지 않는 style·speaker boost는 빼고 보낸다 |
| Gemini 모델·보이스 목록 | `packages/shared/src/lib/voice-policy.ts` | remotion 합성·web-bo 미리듣기·web 읽기 |
| Google 무료 키 풀 | `packages/shared/src/lib/gemini-keys.ts`(`googleFreeApiKeys`) | remotion `lib/gemini-engine.ts`·web-bo `lib/gemini-tts.ts` |
| PCM→WAV 헤더 | `packages/shared/src/lib/pcm-wav.ts` | web-bo `lib/gemini-tts.ts` |
| web-bo 미리듣기 키 순회 | `sw/web-bo/src/lib/gemini-tts.ts`(`synthesizeGeminiPreview`) | `api/[series]/voice/{gemini,gemini-v3}/preview` |
| 라우드니스 목표 | `packages/shared/src/bo/voice-normalize.ts` | remotion `2-synthesize/config.ts` |
| 정렬 신호처리·sub 청크 | `sw/remotion/scripts/voice/lib/align-core.ts` | `4-align.ts`·`5-chunk.ts` |
| 배속 클램프 | `sw/remotion/src/compositions/BookRecommend/playback-rate.ts` | `scripts/voice/match-cps.ts` |
| Gemini 합성·키 순회(스크립트) | `sw/remotion/scripts/voice/lib/gemini-engine.ts` | `2-synthesize/engines.ts`·`book-person/tts.ts`·쇼츠 `D:/feelandnote/video/tools/tts-gemini.mjs` |
| ElevenLabs 합성(스크립트) | `sw/remotion/scripts/voice/lib/elevenlabs-engine.ts` | `2-synthesize/engines.ts`·`book-person/tts.ts`·쇼츠 `D:/feelandnote/video/tools/tts-eleven.mjs` |
| 셀럽 대사 슬롯→파일명 | `packages/shared/src/bo/voice-utils/voice-names.ts`·web-bo `voice-path.ts` | `dialogue-voice-publish.ts` |
| 오디오 루트 경로 | `sw/audio-bo/src/lib/paths.ts` | `audio-worker.ps1` |
| ElevenLabs 계정 | `packages/shared/src/lib/ele-accounts.ts` | web-bo·audio-bo |
| 셀럽 voice ID | DB `celebs.voice_id_ko/en` | 언어가 다른 ID를 바꿔 쓰지 않는다 |

`sw/web-bo/src/lib/discourse-types.ts`는 씬·타입 정의를 손으로 베낀 사본이다. shared로 옮길 대상이다.

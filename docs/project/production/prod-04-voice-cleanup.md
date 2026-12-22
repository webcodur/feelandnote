# 합성 음성 정리 — 들숨 제거와 쉼 정리

TTS가 만든 음성은 경로·엔진과 상관없이 처음 생긴 자리에서 들숨을 지우고 앞·중간·뒤 쉼을 정리한다. 구현은 [`voice_cleanup.py`](../../../sw/audio-bo/scripts/voice_cleanup.py) 하나다. 파이썬은 `clean_file`을 import하고 Node는 [`@feelandnote/shared/bo/voice-cleanup`](../../../packages/shared/src/bo/voice-cleanup.ts)으로 부른다. 문턱·쉼 값은 스크립트 상수와 [`narration-cleanup-policy.json`](../../../packages/shared/src/bo/voice-utils/narration-cleanup-policy.json)이 쥔다.

## 1. 적용 규칙

- 합성 결과가 처음 생긴 자리에서만 건다. 사람이 편집기(트림·들숨 편집·간격 넓히기)로 손본 음원의 저장 창구에는 걸지 않는다. 일부러 넓힌 간격까지 줄인다.
- 새 합성 경로는 같은 모듈을 부르고 아래 표에 한 줄 더한다. 경로마다 정리 코드를 따로 두지 않는다.
- 정리가 실패하면 합성도 실패다. 파이썬(numpy)·ffmpeg·ffprobe가 필요하다.
- 길이를 기록하는 경로는 정리 뒤 길이(요약의 `seconds`)를 쓴다.
- wav 단계가 있으면 거기서 정리한다. 손실 압축을 풀어 다시 압축하면 2세대 손실이다.
- 프로필은 `reading`(내레이션·안내)과 `dialogue`(인물 대사, 쉼표 자리 기준) 둘이다. 기존 서비스 음원 일괄 정리 대상은 인물 안내(`reading`)·가상독백(`vmonologue`)·세력 개요(`description`)이고 인물 대사는 넣지 않는다.
- 쉼은 본문과 대조한 문장·문단 경계에 맞춘다. 쉼 길이로 문단을 추측하지 않는다. 짧으면 늘리고 길면 줄여 목표 총량에 맞추되, 쉼표와 문장 안 리듬은 둔다. 말끝·다음 발화를 보존할 수 없는 경계는 자르지 않는다.
- 배속을 먼저 적용하고 간격을 맞춘다. 간격 조정 뒤 다시 배속하지 않는다. 최종 음원의 타이밍·길이·해시·ETag를 함께 갱신한다.
- 발행된 음원의 원천은 DB 본문과 R2 음원·타이밍이다. 로컬 합성본·전사·검수 기록은 남기지 않는다. 재정리는 R2 자료의 본문·음원 일치를 확인해 재사용하고, 없거나 어긋날 때만 새로 전사한다.

| 경로 | 거는 자리 | 프로필 |
|---|---|---|
| 인물 안내 음성 `sw/web-bo/scripts/celeb/reading-voice.mjs` | WAV 들숨 정리 → 전사·본문 대조 → 배속 → 쉼 조정 → 검수 | reading |
| 세력 개요 음성 `sw/web-bo/scripts/faction/faction-desc-voice.mjs` | 유닛 WAV 들숨 정리 → 스티치·배속 → 쉼 조정 → 검수 | reading |
| 인물 대사 `sw/audio-bo/scripts/celeb-dialogue-voice-generate.py` | 합성 mp3 저장 직후 | dialogue |
| 가상독백 `sw/audio-bo/scripts/celeb-monologue-voice-generate.py` | 문단 mp3 들숨 정리 → 스티치·배속 → 쉼 조정 → 검수 | reading |
| 대사 끝부분 복구 `sw/audio-bo/scripts/elevenlabs-safe-tail-dialogues.py` | 안전 문구를 잘라낸 직후 | dialogue |
| web-bo 음원 만들기 `generateVoicePreview`(`sw/web-bo/src/actions/admin/voice-gen.ts`) | 미리듣기 응답 전 | dialogue |
| web-bo 서재 탐방 미리듣기 `sw/web-bo/src/app/api/[series]/voice/*/preview` | 응답 전 | Gemini reading · ElevenLabs dialogue |
| Remotion 서재 탐방 `sw/remotion/scripts/voice/2-synthesize/engines.ts` | wav 저장 직후, 정규화 전 | Gemini reading · ElevenLabs dialogue |
| Remotion 책과 사람 `sw/remotion/scripts/book-person/tts.ts` | wav 저장 직후 | reading |
| audio-bo 화자 합성 `sw/audio-bo/scripts/synthesize.py` | 모델 음성을 고른 직후, 듣기 보정 전 | reading |

기존 서비스 음원의 일괄 정리는 `sw/web-bo/scripts/voice/narration-cleanup-batch.mjs`다. 원본을 `_backup`에 두고 정리하며, 경계가 불확실하면 원본을 둔다. 단일 스레드 CPU 작업 두 개를 낮은 우선순위로 돌리고 GPU·유료 합성을 쓰지 않는다. 경계를 복원하지 못한 예외만 `--transcribe`로 Whisper 검수를 거치고, 남은 전사는 `--verified-from`으로 재사용한다.

## 2. 들숨 제거

TTS 보이스는 문장 사이마다 숨을 들이쉰다. 대사를 침범하지 않아도 결함으로 보고 지운다. 보이스의 기본 동작이라 재생성으로는 사라지지 않는다.

**탐지 순서 — 발화를 먼저 배제하고 남은 곳만 본다.** 들숨은 발화보다 100배쯤 작아서, 소리 있는 곳에서 들숨을 고르면 발화가 지워진다.

```
1. 짧은 창·홉(WINDOW·HOP)으로 RMS 엔벨로프를 만든다
2. SPEECH_RMS 이상은 발화로 확정하고 좌우 SPEECH_GUARD까지 보호구역으로 묶는다
3. 보호구역 밖에서 BREATH_FLOOR_RMS보다 큰 연속 구간을 찾는다
4. 길이가 BREATH_MIN~BREATH_MAX이고 구간 최대 RMS가 BREATH_PEAK_MAX 미만인 것만 채택한다
5. 다음 말소리와 붙어 빠진 짧은 후보는 BREATH_PEAK_MAX 이상 구간과 BREATH_SPLIT_GUARD를 빼고 다시 찾는다. 주기적인 발성이 있으면 보존한다
6. 채택한 구간을 파일 자신의 잡음 바닥(룸톤)으로 FADE만큼 교차 페이드해 채운다
```

- 들숨 구간은 잘라내지 않고 소리만 룸톤으로 바꾼다. 길이를 줄이는 것은 쉼 정리뿐이다.
- 문턱 아래의 작은 말소리와 들숨은 겹칠 수 있다. 파형·본문 대조로 검수한다. 파형 그림은 진단에만 쓰고 상시 경로에 넣지 않는다.

**쓰지 않는 방법**

| 방법 | 이유 |
|---|---|
| 전대역 스펙트럼 평탄도(SFM) | 3kHz 이하에 몰린 들숨을 고음역 0값이 가린다 |
| 대역제한 SFM·ZCR | 자음 전이구간과 구별하지 못한다 |
| Whisper 단어 타임스탬프 | 들숨을 앞 단어 안으로 뭉갠다. 위치 파악에도 못 쓴다 |
| Silero VAD 단독 | 자음·발화 개시를 잘라 후보가 남발된다 |
| 주기성 기반 프레임 게이팅 | 발화와 들숨이 섞인 구간에서 대사가 사라진다 |
| 디지털 0으로 채우기 | 받아쓰기가 무음에서 없는 끝인사를 지어내 멀쩡한 음원이 검수에서 떨어진다 |
| 길이·평균 세기만으로 채택 | 발화 문턱 아래로 잦아드는 말끝 여운까지 지워 끝 음절이 뭉개진다 |
| 직전 발화와 이어진 구간 제외 | 확인된 들숨 대부분이 발화에 붙어 있어 함께 빠진다. 작은 꼬리는 검수에서 걸린 것만 판단한다 |

## 3. 쉼 정리

쉼은 자리마다 자연스러운 길이가 달라 하나의 값으로 재지 않는다. 전사·본문 대조로 경계를 확정하고 경계 주변 파형에서 실제 발화 끝과 다음 시작 사이의 총 쉼을 맞춘다. 문단은 본문의 빈 줄로 판정한다.

| 자리 | 프로필 | 기준 |
|---|---|---|
| 쉼표 | dialogue | `PROFILES.dialogue`의 상한. 0.6초 안팎은 자연스럽고 1.2초는 길다 |
| 문장 사이 | reading | 공용 정책 `sentenceGapSeconds` |
| 문단 사이 | reading·스티치 | 공용 정책 `paragraphGapSeconds`. 양끝 여백을 포함한 총량이고, 스티치에서 모자란 만큼만 룸톤을 끼운다 |

- 앞은 발화 시작 전 `HEAD_KEEP`, 뒤는 발화 끝 뒤 `TAIL_KEEP`까지만 남긴다. 이미 짧으면 건드리지 않는다.
- 발화 판정 문턱 `VOICE_RMS`는 들숨 탐지의 발화 문턱보다 훨씬 낮게 잡아 어두운 자음까지 발화로 본다. 그 양옆 `TRIM_GUARD`는 무조건 보존하고, 쉼을 줄일 때도 구간 중앙만 덜어낸다.

## 4. 정리 전후 비교

받아쓰기 점수는 앞뒤 무음 길이만 달라져도 흔들린다. 점수가 떨어지면 들숨 채움 여부와 소리 구간 길이가 원본과 같은지 먼저 보고, 둘 다 같으면 받아쓰기 흔들림으로 판정한다.

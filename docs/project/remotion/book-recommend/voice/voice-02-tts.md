# 음성 생성 (TTS)

## 핵심 특성

- 생성한 음성은 반드시 들어 보고 자막과 대조한다. 어긋나면 TTS가 텍스트를 바꿨다고 보기 전에 생성 텍스트·소스·매핑부터 의심한다([제작 함정](../../remotion-90-gotchas.md#tts가-텍스트를-바꿨다고-의심하지-않는다)).
- 출력: PCM 24kHz 16bit mono → WAV 저장

## 음성 역할

| 역할 | Gemini 보이스 | ElevenLabs | 색상 코드 |
|------|---------------|------------|-----------|
| 롱폼·쇼츠·SOLO 해설과 요약 | `Charon` | — | `#888` / `#8bb8a8` |
| 실제 인물의 검증된 발언 | 사용 금지 | 인물별 ELE ID 필수 | `#c8a46e` |

실제 인물은 진행 인물과 조연을 가리지 않고 ELE만 쓴다. ELE ID가 없으면 음성 설정 미완료이며 Gemini로 대체하지 않는다.

## 속도와 스타일

롱폼은 속도 지시가 없다. 시청자가 유튜브 배속 기능으로 조절한다. TTS에 배속을 지시하지 않으며 합성은 원속이다. 영상 배속은 [발화속도 통일](../../remotion-90-gotchas.md#발화속도-통일-remo-voice-cps-match)이 따로 건다.

| 역할 | 기본 prefix | 비고 |
|------|-------------|------|
| 나레이터 (쇼츠·롱폼) | `편안하고 자연스럽게` | `NARRATOR_STYLE_DEFAULT` 전역 기본 |
| 요약맨 | `편안하고 자연스럽게` | 나레이터와 동일 |
| 셀럽 | `voiceStyle`만 적용 | 별도 스타일 지시 없음 |

- `NARRATOR_STYLE_DEFAULT`는 한·영 공통이지만 한국어 지시라 영문 TTS에서는 실효가 제한된다. 영문에 별도 스타일이 필요하면 `segment.style`에 영문 지시문을 넣는다(경고 로그 발생).
- 해설 스타일 오버라이드는 `episode.host.shortsSpeed` 필드(레거시 이름, 실제는 스타일 문자열)에 저장한다.
- Gemini의 스타일 지시는 `Charon` 해설에만 적용한다. ElevenLabs는 텍스트 prefix가 적용되지 않고 커스텀 보이스 자체 특성을 따른다. 인물 대사의 감정·톤은 ELE 전용 설정을 쓰며 Gemini용 `host.voiceStyle`이나 장면별 `style`로 대신하지 않는다.
- 진행 인물은 `host.voiceEngine: "elevenlabs"`와 `host.elevenlabsVoiceId`를, 조연은 `speakers[].engine: "elevenlabs"`와 `speakers[].voiceId`를 지정한다. `host.geminiVoice`, 장면별 `geminiVoice`, Gemini 화자 등록은 서재 탐방 인물 음성에 쓰지 않는다. 형식은 [`voice-03-actors.md`](voice-03-actors.md)가 쥔다.

## 짧은 문장의 특수 톤 (tail padding)

Gemini TTS는 짧고 독립적인 문장에서 style prefix를 반영하지 못하고 평상어로 돌아간다. 30~60자 이내의 독립 문장(쇼츠 `S01-hook`·`S02-intro`, 짧은 narrator 연결 구간, 롱폼 `D{NN}a-title` 등)에 사극체·비장체·낮은 톤·속삭임 같은 톤이 필요하면, 원문 **뒤**에 그 톤의 긴 서술을 붙여 생성하고 앞부분만 살린다. 절차는 `remo-voice-short-retone` 스킬이 쥔다.

- 원문 **앞**에 padding을 붙이지 않는다. whisper·diff 앵커가 첫 단어 매칭에 실패해 절단 때 첫 단어가 사라진다. 뒤에 붙이면 원문은 안전하다.
- silencedetect만으로 절단 지점을 추측하지 않는다. wav2vec2 forced alignment(`3-transcribe.py` 경로 또는 ad-hoc)로 마지막 원문 단어의 `end`를 확인하고 0.5~1.0초 여운을 더해 자른다.
- 고유어·한자어 수사를 섞지 않는다([고유어 수사와 한자어 수사](#고유어-수사와-한자어-수사)).
- 수동 절단 wav도 정석 후속 단계를 밟는다.

```bash
# 0) shorts/ko-N.json 의 tts.replace 를 실제 발화로 맞춘다 (forced alignment 정확도)
# 1) 단일 파일 normalize — normalizeAll은 shorts-N/ 하위를 못 훑으므로 normalizeWav(path)를 직접 부른다
# 2) manifest 재계산 — 다음 voice:tts가 wav를 덮어쓰지 않게 한다
pnpm voice:tts -- --episode <name> --shorts <N> --init-manifest
# 3~5) 정석 파이프라인 (--only 필수)
py -3.12 scripts/voice/3-transcribe.py --episode <name> --shorts <N> --only <seg>
pnpm voice:align -- --episode <name> --shorts <N> --only <seg> --update-json
pnpm voice:chunk -- --check -- --episode <name>
```

## 엔진 선택

| 엔진 | 플래그 | 비고 |
|------|--------|------|
| Gemini Flash TTS | `--engine gemini` (기본) | `gemini-2.5-flash-preview-tts`. `Charon` 해설 전용 |
| Gemini 3.1 TTS | `--engine gemini-v3` | `gemini-3.1-flash-tts-preview`. 200+ 오디오 태그·70+ 언어 |
| Gemini 3.8 TTS | `--engine gemini-38` | `gemini-3.8-flash-tts` (GA). 130개 언어·장문 안정성. 스타일은 `speechMetadata`로 전달되며 출력은 WAV |
| Gemini 3.8 Lite TTS | `--engine gemini-38-lite` | `gemini-3.8-flash-lite-tts` (GA). 고처리량·저비용, 3.1의 공식 후속 |
| ElevenLabs | `--engine elevenlabs` | 실제 인물 대사 전용. 인물별 ELE ID 필수 |

- **3.8은 입력 텍스트를 그대로 읽는다.** 텍스트에 `편안하고 자연스럽게:` 같은 prefix를 붙이면 그대로 낭독된다. 스타일 지시는 코드가 `speechMetadata`로 바꾸며, 파이프라인의 `seg.style`·`voiceStyles` 입력은 그대로 둔다. 모델 선택은 `voice-policy.ts`의 `MODEL_GEMINI_38`·`MODEL_GEMINI_38_LITE`, 판별은 `isGemini38Tts`가 쥔다.
- ElevenLabs는 `--engine elevenlabs`를 명시할 때만 동작한다. 모델은 `eleven_multilingual_v2`, 출력은 `pcm_24000`이다. 계정별 키 등록·기본 계정 전환은 [환경변수 룰북의 음성 합성](../../../platform/platform-04-env-vars.md#3-5-음성-합성)을 따른다.
- Gemini 실행은 해설만 만들고 인물 대사는 건너뛴다. ElevenLabs 실행은 인물 대사만 대상으로 삼고 ELE ID가 없으면 오류로 멈춘다. 해설이 인물 음색으로, 인물 대사가 Gemini 대체 음성으로 나오는 것을 막는 분리다. 실제 합성은 사람이 지시했을 때만 한다.

## 공통 음성

에피소드마다 같은 음성은 `public/voice/common/`에 한 번 만들어 재사용한다. `2-synthesize.ts`가 자동으로 건너뛰고 `makeVf`가 `voice/common/` 경로로 해소한다.

| 파일 | 텍스트 |
|------|--------|
| `A1-service-greeting.wav` | "feelandnote 서재 탐방 코너에서는..." |
| `C1-label-summary.wav` | "핵심 요약" |
| `C2-label-context.wav` | "감상경위" |

## 텍스트 작성 규칙

- 제목+저자+연도: `'히치하이커 안내서, 더글러스 애덤스, 천구백칠십구 년 집필'` — 쉼표 구분, 마침표 없음. 연도는 한글 + 「년 집필」 꼴로 TTS에 넘긴다. 화면은 `publishYear: '1979'`이면 BookCard가 `1979년 집필`로 표시한다.
- 요약·경위는 마침표로 문장을 나누고, 한 문장이 너무 길지 않게 쓴다.
- 직접 인용문은 원문 그대로, 짧게 쓴다.
- 숫자는 TTS용 한글 숫자, 자막용 아라비아 숫자다. SSML은 지원하지 않으며 순수 텍스트만 넘긴다.

## 커맨드

`--role` 필터는 `--long` 또는 `--shorts <N>` 단일 타깃 스코프와 함께 쓴다.

```bash
pnpm voice:tts -- --episode alexander-the-great --long --role celeb --force --update-json       # 롱폼 셀럽만
pnpm voice:tts -- --episode alexander-the-great --long --role narrator,summary --update-json     # 롱폼 나레이터+요약맨만
pnpm voice:tts -- --episode alexander-the-great --long --update-json                             # 롱폼 전체
pnpm voice:tts -- --engine elevenlabs --episode alexander-the-great --long --role celeb --update-json  # ElevenLabs 셀럽
```

- `--update-json`을 붙이면 생성 뒤 duration을 `<locale>.timing.json`에 기록한다. **duration만 갱신하고 단어 단위 `voiceTimings`는 건드리지 않는다.** voice만 돌리고 끝내면 wav와 voiceTimings가 어긋나 하이라이트·자막 타이밍이 꼬인다.
- **`voice:tts`로 wav를 새로 쓰면 같은 범위로 transcribe → align → chunk(3~5단계)를 반드시 다시 돌린다.** 단일 세그먼트 실험·디버깅도 같다. `--only`로 한 세그먼트만 합성했으면 뒤 단계도 같은 `--only` 범위로 돌린다. 단계 계약은 [`voice-01-timing-pipeline.md`](voice-01-timing-pipeline.md)가 쥐고, 보통 `/voice-sync <에피소드>` 한 번으로 잇는다. chunk를 건너뛰면 자막이 `splitSub()` 대체 분할로 떨어져 고유명사·관형절·보조용언이 깨진다.

## Gemini API 키 로테이션

- 무료 티어는 키당 10회/일이다. `.env`에 `GOOGLE_GENAI_API_KEY_FREE<n>` 연번으로 등록한다(상한 없음. `FREE11~19`는 비어 있고 `FREE100~`부터 AQ Auth 키). 키 풀 열거는 `packages/shared/src/lib/gemini-keys.ts`만 안다.
- 429·403(할당량·차단)과 400(만료)은 다음 키로 넘긴다. 500(서버 오류)은 같은 키로 3초 뒤, 빈 응답(no audio)은 같은 키로 2초 뒤 다시 시도한다.

## 음성 파일 경로 해소 (`makeVf`)

```text
요청 파일 → COMMON_FILES 매칭? → voice/common/{file}
         → voice-select.json slots 매칭? → voice/{ep}/{engine}/{file}
         → voice-select.json default → voice/{ep}/{default-engine}/{file}
         → voice-select 없음 → voice/{ep}/{file}
```

## 음성 타이밍 (voiceTimings)

영상의 텍스트는 음성에 맞춰 단어별로 하이라이트된다. 에피소드의 `voiceTimings`가 이 정보를 담는다. 단계·명령과 자막 분할(sub) 규칙은 [`voice-01-timing-pipeline.md`](voice-01-timing-pipeline.md)가 쥔다.

- 실행 전 텍스트 전문을 읽고 `tts.replace` 숫자 오버라이드와 `voice-select.json`을 점검한다.
- 모든 단계는 `--long` 또는 `--shorts <N>` 단일 타깃 스코프로 돌린다. 한 명령은 롱폼 전체 또는 쇼츠 1개만 처리한다. `--update-json`이 없으면 저장하지 않는다. 특정 파일만은 `--only D01c-context`, 강제 재생성은 `--force`(합성만)다.
- WhisperX가 단어별 타임스탬프를 뽑고, diff-match-patch가 인식 텍스트와 원문을 문자 단위로 대조해 타임스탬프를 원문 단어에 옮긴다. 인식이 틀려도(「인리아스로」) 타이밍은 맞으므로 원문(「일리아스 로」)에 바르게 붙는다.
- voiceTimings에 text가 있으면 `book.context` 대신 그 텍스트를 화면에 보인다. 텍스트만 바꾸고 파이프라인을 안 돌리면 화면에 옛 텍스트가 남는다.

## 라우드니스 정규화

Gemini TTS는 같은 보이스라도 텍스트 톤·길이에 따라 세그먼트 평균 음량이 들쭉날쭉하다. 짧고 강렬한 hook이 본문보다 4dB 넘게 크게 나오기도 한다. `--normalize`가 ffmpeg 2-pass linear `loudnorm`(게인만 조정, 컴프레션 없음)을 건다. 타깃 값은 `scripts/voice/2-synthesize/normalize.ts`가 쥔다.

```bash
pnpm voice:tts -- --episode <name> --long --normalize --update-json   # 신규 생성 + 생성분 정규화
pnpm voice:tts -- --episode <name> --long --normalize                 # TTS 없이 OUT_DIR wav 일괄 정규화
```

- 매니페스트 비교 결과 「변경된 텍스트 없음」이면 일괄 정규화 모드로 바뀐다. `--only`와 함께 쓰면 그 범위만 처리한다.
- ElevenLabs 엔진이면 자동으로 꺼진다(셀럽 수작업 검수 영역).
- 원본 wav는 같은 디렉터리 `.raw/`에 한 번만 백업하고 제자리에서 바꾼다. 이미 백업이 있으면 건너뛰므로 재정규화해도 원본이 남는다. 되돌릴 때는 `.raw/*.wav`를 상위 폴더로 복사한다.
- 전후 평균은 ffmpeg `volumedetect`로 잰다. 2초 미만 wav는 LUFS 측정이 부정확하다. 헤드룸이 모자라면 ffmpeg가 드물게 dynamic 모드로 넘어간다.

## 파일과 저장

WAV는 git에서 빼고 로컬 `public/voice/`에서 관리한다. 에피소드 데이터는 콘텐츠와 타이밍 두 파일로 나눈다.

| 파일 | 위치 | 내용 |
|------|------|------|
| `<locale>.json` | `episodes/<person>/` (또는 `<person>/books/<책>/`) | 텍스트·메타·이미지·tts 오버라이드 |
| `<locale>.timing.json` | 같은 곳 | `voiceTimings`와 모든 `*Duration`(narrator·host·books·shorts). 파이프라인이 만든다 |
| `2-word-timings.json` | `public/voice/<에피소드>/{locale}/` | WhisperX 단어 타임스탬프 + diff 매핑(중간 산출물) |

- `pnpm voice:tts -- --update-json`은 duration을, `pnpm voice:align -- --update-json`은 voiceTimings와 duration을 `timing.json`에 쓴다.
- `episodes/` 전체가 `.gitignore` 대상이라 ripgrep 기반 검색(Grep 도구)에서 빠진다. 직접 경로로 열거나 Bash `grep -r`로 찾는다. 경로는 `_status` 파일 체계 기준이다.

## 트러블슈팅

| 증상 | 해결 |
|------|------|
| "No module named 'whisperx'" | Python 3.12로 실행한다(`py -3.12`). 없으면 `pip install whisperx diff-match-patch` |
| "No data chunk" 에러 | MP3를 .wav로 이름만 바꾼 파일이다. WAV로 다시 변환한다 |
| TTS 재생성 후 자막이 밀림 / 텍스트를 바꿨는데 화면이 안 바뀜 | 3~5단계를 다시 돌린다 |
| 잔존 WAV로 whisper 오염 | 세그먼트 ID를 바꾼 뒤 옛 WAV를 지운다. `3-transcribe.py`가 경고한다 |
| TTS 오버라이드와 자막 불일치 | `tts.replace`는 발음 변환 전용이다. 내용은 `segments[].text`를 고친다 |
| analyze 후 기존 sub 유실 | `--long` 또는 `--shorts <N>` 단일 스코프로 돌린다. 텍스트가 같으면 sub가 이식된다 |

## TTS 오버라이드

에피소드 `<locale>.json`의 `tts` 필드로 발음을 제어한다. 오버라이드는 **발음 변환 전용**이고 내용 변경은 `segments[].text`를 직접 고친다. 텍스트 전문을 복사해 두는 방식(`tts.narrator`, `tts.books[]`)은 쓰지 않는다.

```json
{
  "tts": {
    "titles": ["일리아스, 호메로스, 기원전 팔 세기", null, "국부론, 애덤 스미스, ..."],
    "replace": { "334년": "삼백삼십사 년", "8세기": "팔 세기" }
  }
}
```

| 필드 | 설명 |
|------|------|
| `tts.titles[]` | `books[]`와 인덱스 대응. 책 제목 발음용 전문 오버라이드. `null`이면 자동 생성 |
| `tts.replace` | 전역 치환맵. 모든 텍스트 필드에 적용 (숫자 → 한글 등) |

### 숫자 매핑은 단위 명사까지 포함한다

화면은 아라비아 숫자로 두고 발음만 한글로 바꿀 때 `tts.replace` 키는 **숫자 + 단위 명사를 한 덩어리**로 등록한다(`"1,704명": "천칠백사 명"`, `"12척": "열두 척"`, `"1594년": "천오백구십사 년"`).

- `3-transcribe.py`는 `whisper → match_text → display_text` 2단계로 매핑한다. `display_words` 토큰이 `"1,704명"`처럼 단위까지 한 단어여야 diff-match-patch가 `"1,704명" ↔ "천칠백사 명"`을 DELETE·INSERT 쌍으로 처리한다. 숫자만 매핑하면 토큰 경계가 꼬여 세그먼트 `duration`이 실제 발음(2~3초)보다 훨씬 짧게(0.5~1초) 무너지고 하이라이트가 튄다.
- 단위 없는 숫자 키(`"13"`, `"305"`)는 단위 포함 키가 먼저 소비해 매칭되지 않는 죽은 키가 되므로 등록하지 않는다. `tts.replace`는 롱폼·쇼츠 공용이라 점검할 때 `shorts/*.json` 세그먼트 텍스트도 함께 찾는다.
- 파이프라인 뒤 `voiceTimings`에서 한글 10자 이상인데 1.5초 미만인 세그먼트가 있으면 단위 누락을 의심한다. 키를 단위 포함으로 바꾸고 `--only <key>`로 voice·whisper·analyze만 다시 돌리면 된다(manifest 비교로 자동 감지).

### 고유어 수사와 한자어 수사

숫자 읽기는 단위 명사와 문맥에 따라 고유어(하나, 둘, 셋…)나 한자어(일, 이, 삼…)로 갈린다. 하드코딩할 수 없으므로 본문을 읽고 정한다.

| 단위 | 수사 | 예시 |
|------|------|------|
| 척(배), 권(책), 명(소수), 번 | **고유어** | 12척→열두 척, 5권→다섯 권, 2번→두 번 |
| 년, 월, 일, 세기, 편(章), 호 | **한자어** | 1594년→천오백구십사 년, 13편→십삼 편 |
| 명(대수), 척(대수), 편(대수) | **한자어** | 1,704명→천칠백사 명, 133척→백삼십삼 |
| 비교 "A 대 B" (對) | **한자어 통일** | 13 대 133 → 십삼 대 백삼십삼, 1 대 133 → 일 대 백삼십삼 |

- 같은 단위도 문맥에 따라 다르다. 「6편으로 정리했으며」(개수)는 여섯 편, 「13편 전체를 관통합니다」(장 번호)는 십삼 편, 「5권의 책」은 다섯 권, 「제7권」은 제칠권이다.
- **같은 문장이나 이웃 문장에서 같은 숫자 개념을 고유어와 한자어로 섞지 않는다.** Gemini TTS가 앞 숫자를 단위 명사로 오해해 다른 단어를 발음한다(「열셋 대 백서른셋이」가 「열세 척이 백서른셋이」로 나온다). 비교 표현은 한자어로 통일한다.

### 한자·외국어 괄호

본문에 한국어 음차와 괄호 원문이 함께 있으면(`모야천지(母也天只)`) 괄호째 지운다(`"(母也天只)": ""`). 그대로 두면 TTS가 한자를 다시 읽어 이중 발음이 된다.

## 1권 모드(SOLO)

SOLO는 책 번호를 지정해 음성 목록 확인과 합성을 한다. 기본 해설은 `Charon`이 읽는다. 같은 흐름의 해설은 대체로 두 문단 전후를 한 음성 파일로 묶고, 같은 논지를 잇는 짧은 셋째 문단은 앞 파일에 붙이며, 인물의 실제 발언만 별도 ELE 성우 파일로 나눈다.

```bash
pnpm voice:tts -- --episode jensen-huang-ko --solo 2 --list   # 비용 없이 생성 목록과 화자 확인
pnpm voice:tts -- --episode jensen-huang-ko --solo 2          # 사용자 지시 뒤 실제 합성
```

- 파일명은 `voice/{locale}/solo-B{NN}/S{nn}-{segId}.wav`다. `voice: "actor"` 장면은 `speaker`가 가리키는 ELE 인물 음색을, `host`는 진행 인물의 ELE 음색을 쓴다. 배우 장면에 Gemini를 지정하지 않는다.
- 합성 뒤에는 일반 서재 탐방처럼 받아쓰기·정렬·의미 단위 분할을 한다. 음성이 아직 없는 장면은 글자 수로 길이를 추정한다.
- 텍스트가 확정되기 전에는 유료 합성을 하지 않는다. 장면 `id`나 순서를 바꾸면 파일명과 시각 연결이 달라지므로 원고 편집 단계에서는 본문만 고친다.

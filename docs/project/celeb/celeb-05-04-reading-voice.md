# 읽어보기 음성

인물 상세의 읽어보기 본문(한국어·영어)을 음성으로 만들어 문장 강조와 함께 서비스하는 규칙이다. 진행 상태와 다음 착수점은 [읽어보기 음성 작업](../../continuous/cont-22-celeb-tts-reading.md)이 쥔다. 들숨·쉼 정리의 공용 규칙은 [음성 정리](../production/prod-04-voice-cleanup.md), 위스퍼 자원·직렬 실행은 [Audio BO](../apps/apps-02-audio-bo.md)가 쥔다.

## 1. 등록 기준

- **문장 강조가 도는 음원만 등록한다.** 듣는 동안 읽는 문장이 차례로 켜져야 하며, 문장 타이밍이 본문과 어긋난 음원은 등록해 두지 않는다. 목표는 생성 건수가 아니라 강조가 제대로 도는 음원 수다.
- 대상은 DB에 본문이 있는 인물의 ko·en이다. inactive 인물도 포함한다.
- 한국어는 공백 제외 초당 6자 이상이다. 조금 느리면 음높이를 유지해 배속하고, 너무 느리면 재생성한다. 영어는 승인한 영어 샘플의 속도가 기준이다. 속도·인코딩·재시도 상수는 `reading-voice.mjs`가 쥔다.
- 승인 범위: Gemini Charon 한영 샘플이 승인됐고, 생성·등록·불량분 재생성은 상시 승인이다. 명시적으로 이름 붙은 무료 Gemini 키만 쓴다. 엔진 변경과 다른 엔진 조사는 하지 않는다.

## 2. 코드

모두 `sw/web-bo/scripts/celeb/` 아래다(검수만 `sw/audio-bo/scripts/`).

| 파일 | 맡는 일 |
|---|---|
| `reading-voice-batch.mjs` | 합성 → 검수·등록 → 재시도 세 단계를 한 번에 돌리고 [진행 문서](../../continuous/cont-22-celeb-tts-reading.md)의 상태 구간을 갱신한다. 단계별 동시 실행 수는 `batchStages`가 쥔다 |
| `reading-voice.mjs` | 생성·등록 본체. 합성 모델 `MODEL`, 모델 계열 표 `TTS_ENGINES`, `MP3_SETTINGS`, QC 타임아웃 `QC_TIMEOUT_MS` |
| `celeb-reading-voice-qc.py` | 로컬 Whisper 검수 |
| `reading-voice-work-queue.mjs` | 정주행(검증된 mp3 + 현재 원본·음원 기준의 등록 타이밍)이 아닌 항목만 담은 검수·등록 큐 |
| `reading-voice-timing-backfill.mjs` | 등록된 음원의 문장 타이밍만 다시 만들어 올린다(`--publish`) |
| `reading-voice-discard-unresolved.mjs` · `reading-voice-reset-discarded.mjs` | 타이밍이 안 맞는 등록분 폐기와 대기 복귀 |
| `_scratch-reading-hash-sync.mjs` | DB 본문이 바뀌어 `sourceHash`가 어긋난 항목을 격리하고 지운다(`Source changed for …` 중단 해소) |
| `_scratch-reading-held-triage.mjs` · `_scratch-reading-discard.mjs` · `_scratch-reading-queue-build.mjs` | 보류·실패 분류, 쓸 수 없는 음원 일괄 폐기, manifest 재설정 뒤 합성 큐 재구축 |

등록할 때 문장 타이밍(`celebs/{id}/voice/{ko|en}/reading.json`)을 함께 올리고, manifest에 등록분마다 타이밍 상태가 남는다.

## 3. 합성

- 모델은 `MODEL` 하나가 정한다. 모델 계열별 호출은 `TTS_ENGINES`에 나뉘어 있고, 표에 없는 모델은 즉시 오류다.
- 2.5 계열(`ENGINE_25`)은 읽기 지시문을 본문 앞에 붙이고 `audio/L16`을 받는다. 3.8 계열은 본문을 그대로 읽으므로 지시문은 `speech_metadata.style`로 보낸다 — 본문에 붙이면 지시문이 낭독돼 `unexpected-spoken-head`로 떨어진다. 응답은 WAV와 `audio/L16`을 모두 받는다.
- settings 해시는 2.5 설정을 허용 목록으로 인정해 기존 manifest·실행 폴더를 그대로 재개한다.

## 4. 검수와 정리

- 생성·검수(로컬 Whisper, 장치 자동)·등록(R2)은 한 프로세스가 차례로 맡는다. 생성된 음성은 전체 생성이 끝나기를 기다리지 않고 바로 검수·등록한다. 라인을 나누거나 한도 일부를 당일 재생성에 남기는 방식은 쓰지 않는다.
- **검수 불합격(held)·처리 실패(failed)는 그 회차에 폐기한다.** 파일을 지우고 항목을 `pending`으로 되돌려 합성 큐에 넣는다. manifest에 `held`·`failed`가 쌓이지 않는 것이 정상이다. 한도에 닿은 뒤 떨어진 음원도 같다 — 다음 회차 미생성분과 함께 다시 만든다.
- 검수 플래그는 두 계열이다. 쉼·웅얼거림 계열(`pause-repair-required`·`untranscribed-audio-head/tail`·`unexpected-spoken-head/tail`·`long-mid-sentence-pause`·`non-silent-sentence-pause`)과 원문 누락·없는 말·파형 튐 계열(`source-content-gap`·`low-match`·`unexpected-spoken-content`·`sample-jump`·`missing-source-*`)이다. 둘 다 재생성으로 보낸다.
- 검수는 라틴↔한글 차용어 표기 차이(physical↔피지컬)를 합격으로 보고, 지어낸 꼬리·실제 누락·삽입은 불합격으로 본다.
- **들숨·쉼 정리는 mp3가 아니라 채택된 attempt wav에 한다.** 등록 mp3를 풀어 다시 압축하면 2세대 손실이 생기고 `MP3_SETTINGS`와 비트레이트도 어긋난다. 정리본은 `-clean.wav`로 바꿔 끼우고 파일 이름(`-clean`·`-nbt`)으로 시도마다 한 번만 정리한다. 합성 단계의 속도 판정은 정리 전 wav로 한다.
- 이미 등록된 음원을 wav부터 다시 처리할 때는 `attempt.wav`·`wavHash`를 바꾸고 `entry.mp3`·`mp3Hash`·`finalQcHash`·`candidateMp3`와 attempt의 판정 기록(`status`·`qc`·`finalQc`·`qcScriptHash`·`processingHash`·`speed`)을 비운다. 판정 기록을 남기면 이전 판정을 재사용해 정리·검수를 건너뛴다.
- 정리 뒤에도 `untranscribed-audio-tail`이 남으면 정리로 풀리지 않으니 재생성한다. 원래 등록돼 있던 음원이 정리 뒤에만 떨어지면 서비스 중인 이전 음원으로 manifest를 되돌린다.
- R2 교체는 새 음원을 먼저 올린다. 파이프라인이 이전 파일을 `_backup/<id>/<locale>/`에 저장하므로 등록을 검증한 뒤 지운다. R2 공개 주소는 파이썬 기본 User-Agent를 403으로 막으므로 브라우저 User-Agent를 붙여 받는다.

## 5. 큐

- 합성 단계는 `--queue-file`로 받은 큐의 항목만 합성한다. `pending`으로 되돌린 항목은 반드시 합성 큐에 넣는다.
- 일상 검수·등록은 `reading-voice-work-queue.mjs`로 만든 작업 큐로 좁힌다. 등록분 재검증(R2 GET + 타이밍 PUT)이 건당 1초쯤이라 전량 순회는 manifest가 의심스럽거나 대량 폐기 직후 감사할 때만 한다.
- 큐 경로는 Windows 경로로 넘긴다. Git Bash 경로(`/c/...`)는 Node가 못 찾아 조용히 무시된다. 넘기기 전에 `--dry-run`으로 `queuedFiles`가 큐 건수와 같은지 본다.
- 로컬 파일 없는 `published` 항목은 R2를 HEAD로 확인해 살아 있으면 건너뛰고(`remote-published`), 없으면 `pending`으로 되돌린다. 이런 스텁은 검수·폐기 점검을 못 하므로 작업 큐에서 빠진다.

## 6. 회차 뒤 폐기와 복귀

- 배치가 끝나면 등록분의 문장 타이밍을 점검해 `segments < sentences`인 것과 타이밍을 만들 수 없는 것(`TIMING_REQUIRES_FINAL_MP3_QC` 등)을 내린다. 원본 대조는 active·inactive를 모두 본다. 로컬 mp3가 있는 등록분만 검사한다 — 스텁은 타이밍을 다시 만들 수 없어 건드리면 살아 있는 R2 오브젝트를 잘못 내린다.
- **폐기 뒤에는 반드시 복귀를 이어서 한다.** 폐기분은 `held`로 남고 음원이 백업으로 옮겨져 경로 필드만 남는데, 파이프라인은 이 자리를 「이미 만든 자리」로 보아 재생성하지 않는다. 복귀는 배치가 멈춘 상태에서 돌리고, 대상은 필드 유무가 아니라 음원 파일 실존으로 판정한다. 복귀 스크립트는 가장 최근 `discard-audit.json`을 집으므로 폐기 직후에 실행한다.
- 복귀와 검증이 끝나면 그 회차의 `_backup/removed-timing-unresolved-<시각>/`을 지운다.

## 7. 무료 키

- 키는 `sw/remotion/.env`와 `sw/web-bo/.env`의 `GOOGLE_GENAI_API_KEY_FREE<n>`이고, 파이프라인은 이름을 숫자 정렬한 배열로 돈다. 변수 번호에는 빈자리가 있다.
- 로그 `key-disabled`의 `keyIndex`는 배열의 0부터 세는 순번이다. 변수 이름은 `googleFreeKeyName(keyIndex + 1)`로 특정한다.
- 키 상태는 생성 호출 없이 모델 조회(`GET v1beta/models/<모델>`)로 가른다. 무효 키(`API_KEY_INVALID`)·정지 프로젝트(`CONSUMER_SUSPENDED`)는 두 파일에서 지운다. 모델 조회는 되는데 생성만 403인 키는 두 파일에서 주석 처리해 순회에서 뺀다.

## 8. 실행

- **사용자가 지시할 때만 당일 분량을 돌린다.** 사용자는 PC를 매일 끈다. 자동 예약과 한도 초기화를 기다리는 상주 프로세스를 만들지 않고 `--wait-for-quota`를 쓰지 않는다. 사용자가 그 회차에 무인 운전을 지시한 때만 감시 재기동을 두고, 작업이 끝나면 끈다.
- 한도에 닿으면 배치가 확보된 음성을 한 번 검수·등록하고 끝나며 상태 구간을 갱신한다. 다음 지시에는 미완료 생성부터 잇는다.
- 배치는 하네스 백그라운드로 띄우지 않는다. `sw/web-bo`에서 PowerShell `Start-Process`로 독립 실행하고 PID를 적어 그 PID만 끈다. 종료는 30초 폴링으로 배치 상태 파일과 PID를 본다.
- 배치는 `--all-active`로 돌아 inactive를 포함하지 않는다. inactive는 단계 명령에 `--include-inactive`를 붙여 돌린다.
- 배치의 검수·재시도 단계는 동시 실행이 높게 잡혀 있다. 개발 서버와 함께 돌릴 때는 단계 명령을 `--concurrency 3`으로 직접 실행한다.

| 중단 사유 | 대응 |
|---|---|
| `FREE_KEYS_EXHAUSTED: daily` | 정상 종료 |
| `Could not recheck current DB source` | DB 일시 장애. 바로 재시작하면 잇는다 |
| `QC regenerate: …` · `Narration spacing regenerate: …` · `QC worker exited …` | 항목 단위 오류. 재시작하면 잇는다 |
| `Source changed for …` | DB 본문이 바뀌었다. `_scratch-reading-hash-sync.mjs`로 어긋난 항목을 정리한다 |
| 중단 뒤 프로세스가 안 끝남 | QC 워커가 `QC_TIMEOUT_MS`를 기다리는 중이다. 기다리거나 python 자식을 정리한다 |

항목마다 임시 파일 뒤 교체로 체크포인트를 남기므로 강제 종료돼도 확보분은 재사용된다.

## 9. 절차

```powershell
# sw/web-bo에서
node --import tsx scripts/celeb/reading-voice-batch.mjs --status
node --import tsx scripts/celeb/reading-voice-batch.mjs

# 생성 없이 확보된 음성만 작업 큐로 검수·등록
node --import tsx scripts/celeb/reading-voice-work-queue.mjs --run $run --out "$run\reading-voice-work-queue.json"
node --import tsx scripts/celeb/reading-voice.mjs --all-active --include-inactive --locales ko,en --run $run --publish --existing-only --concurrency 3 --device auto --python $py --queue-file "$run\reading-voice-work-queue.json"

# 회차 뒤 폐기와 복귀
node --import tsx scripts/celeb/reading-voice-discard-unresolved.mjs            # 점검
node --import tsx scripts/celeb/reading-voice-discard-unresolved.mjs --discard  # R2·DB에서 내린다
node --import tsx scripts/celeb/reading-voice-reset-discarded.mjs               # 복귀 계획
node --import tsx scripts/celeb/reading-voice-reset-discarded.mjs --apply       # pending 복귀와 큐 투입
```

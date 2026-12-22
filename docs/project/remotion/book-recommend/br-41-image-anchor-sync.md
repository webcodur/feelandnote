# 이미지 앵커 동기화

에피소드 책 폴더의 이미지를 전수 분석해 ko 앵커를 붙이고 en 에피소드에 대응 앵커를 옮기는 작업의 규칙이다. 실행 순서와 보고 형식은 `remo-image-anchor-sync` 스킬이 쥔다.

## 1. 흐름

```text
images/ (N장) → 시각 분석·품질 판정(PASS/REJECT) → 본문 매칭 (field, 앵커)
  → summary·context 시작 이미지 보장 → ko 저장 → en 앵커 동기화 → 검증 보고
```

이 흐름은 **이미지 폴더 → ko → en** 단방향이다. en → ko, 이미지 생성, 이미지 재작업은 하지 않는다. 이미지 생성은 [이미지 요구사항](br-40-image-requirements.md)을 따른다.

## 2. 파일 경로

에피소드는 인물 폴더 바로 아래에 있고, **본문·이미지는 책 단위로 쪼개져 있다**. 단계(stage) 폴더는 없다.

```
sw/remotion/public/episodes/{인물}/
  meta.ko.json / meta.en.json           ← narrator·host·tts (책 본문 없음)
  meta.ko.timing.json / meta.en.timing.json
  books/{NN-책제목}/
    book.ko.json / book.en.json         ← summary·contextMain·quotePairs·images
    book.ko.timing.json / book.en.timing.json
    shorts.ko.json / shorts.en.json     ← segments·revealBg·bgm (쇼츠 있는 책만)
    shorts.ko.timing.json
    images/
      *.{jpg,jpeg,png,webp}             ← 그 책 전용 이미지
  voice/{ko|en}/{gemini|elevenlabs}/
```

- `ko.json`·`en.json` 단일 파일은 레거시 레이아웃이다. 새 편은 책 단위 파일로 쓴다.
- 실체는 자산 보관소에 있다. 작업 폴더에 없으면 먼저 건다([자산 보관소와 작업 폴더](../remotion-02-workspace.md#2-자산-보관소와-작업-폴더)).
- 이미지는 에피소드 루트가 아니라 **책 폴더마다 따로** 있다. 루트의 `images_backup/`·`images_unused/`는 대상이 아니다.

## 3. 전제 조건

- 대상 책의 `images/` 폴더에 이미지 파일이 존재한다 (파일명 자유).
- `book.ko.json`의 본문(`summary`/`contextMain`/`quotePairs[].quote`/`quotePairs[].after`)과 `shorts.ko.json`의 `segments[].text`가 확정되어 있다.
- `book.en.json`이 존재하고 번역이 완료되어 있다 (Phase B 필수).

## 4. 데이터 구조

### 4.1 롱폼 이미지 (`book.ko.json` → `images[]`)

`types.ts`의 `CinematicImage`:

```typescript
type CinematicImage = {
  file: string           // 파일명 (그 책의 images/ 기준 상대)
  field?: 'summary' | 'context' | 'quote'  // 귀속 필드
  text?: string          // 텍스트 앵커 — 이 문구가 나오는 시점에 이미지 전환
  keyword?: string       // Studio 표시용 키워드
}
```

`field` 값 셋:
- `summary` — summary 텍스트 배경
- `context` — contextMain + quotePairs[].quote + quotePairs[].after 통합 배경
- `quote` — 직접 인용 전용. 레거시 데이터는 quote 이미지가 `context`로 들어가 있을 수 있다.

### 4.2 쇼츠 이미지 (`shorts.ko.json` → `segments[].imageChangeAt[]`)

```typescript
type ImageChange = {
  t: number              // 오프셋 (초). 0으로 초기화, voice:align(4-align.ts)이 text 기반 재계산
  image: string          // episodes/... 전체 경로
  text?: string          // 텍스트 앵커
}
```

단일 객체 또는 배열 둘 다 허용한다.

### 4.3 앵커란 무엇인가 (개념 설명)

영상 렌더러는 음성과 이미지를 시간 축 위에 나란히 올린다. "이 이미지를 음성의 어느 시점에 띄울까?"를 정해야 하는데, 두 가지 방법이 있다.

| 방법 | 예 | 단점 |
|------|------|------|
| 시간(초) 직접 지정 | "12.3초에 trojan.jpg 띄워" | 음성 길이가 1초만 바뀌어도 모든 시간을 다시 계산해야 함 |
| **텍스트 앵커** | "본문에 '트로이'가 나오는 순간 trojan.jpg 띄워" | 음성 재생성·문장 수정에 자동 대응 |

이 파이프라인은 **텍스트 앵커 방식**만 쓴다. 이미지마다 본문 속 짧은 단어 하나를 "앵커"로 지정하면, 렌더러가 WhisperX로 받아쓴 음성 타이밍에서 그 단어가 발음되는 정확한 시점에 이미지를 띄운다.

### 4.4 왜 단어 1개여야 하는가

3단어 이상 어구 앵커에는 두 가지 함정이 있다.

1. **세그먼트 경계 문제**: WhisperX는 쉼표·마침표 단위로 음성 세그먼트를 자른다. "그로부터 3년 뒤 페르시아의" 같은 긴 앵커는 세그먼트 경계를 넘어가는 순간 `includes()` 매칭이 통째로 깨진다. 매칭이 깨지면 이미지가 안 뜨거나 엉뚱한 시점에 뜨는데, 폴백 때문에 오류 없이 조용히 잘못 동작한다.
2. **본문 수정 취약성**: 본문에서 단어 하나만 바꿔도 긴 앵커는 통째로 재작성해야 한다.

단어 1개 앵커는 거의 항상 단일 세그먼트 내부에 들어가고, 본문 수정에도 잘 안 깨진다.

### 4.5 앵커 규칙 (공통)

1. **문자열 매칭**: 앵커는 해당 field/segment 본문에 `includes()`로 정확히 포함되는 연속 문자열이어야 한다. 매칭 실패 시 렌더러는 해당 이미지를 skip.
2. **세그먼트 단위**: 단일 voiceTimings 세그먼트 내부에 들어가야 한다. 쉼표·마침표를 가로지르면 WhisperX 세그먼트 경계를 넘어가 매칭 실패.
3. **길이**: **단어 1~2개를 권장한다**. 단어 1개만으로 중복 가능성이 있어 모호하다면 안전하게 연속된 두 단어 정도로 묶는다. 단, 3단어 이상의 너무 긴 어구는 WhisperX 세그먼트 경계를 넘기 쉬워 매칭이 깨지므로 피한다.
4. **시작 앵커 필수**: `summary`, `context` 등 모든 field의 첫 이미지는 반드시 그 field 본문의 맨 첫 단어를 앵커로 가진다. `text` 없이 배치(= field 시작 자동 표시)는 새로 쓰지 않는다. 렌더러의 시작 정렬 안정성 때문이다. 옛 에피소드의 `text` 없는 시작 이미지와 긴 앵커는 하위 호환으로 그대로 동작하므로 다음 작업 때 정리한다.
5. **중복 단어 자동 disambiguation (occurrence-aware matching)**: 같은 단어가 본문에 여러 번 등장해도 보조 필드 없이 그냥 같은 텍스트로 적는다. 매칭 엔진은 **이미지 배열 순서가 본문 등장 순서와 일치한다**는 규약을 활용해, 같은 `(field, text)` 조합이 N번째 등장하면 본문에서도 N번째 등장 위치에 자동 매핑한다.
6. **앵커 위치 = 무조건 문장 또는 문단의 시작점**: 이미지가 문장 중간에 갑자기 바뀌는 것은 시각적으로 부적절하다. 이미지가 묘사하는 내용이 문장 중간에 나오더라도, 화면 전환은 반드시 그 문장이 시작될 때 이뤄져야 자연스럽다. 따라서 앵커 텍스트는 본문의 **새 문단 시작 단어** 또는 **새 문장 시작 단어(마침표·물음표·느낌표·줄바꿈 직후)**여야 한다. 동사나 명사라고 해서 문장 중간 단어나 콤마(,) 직후 단어를 잡는 것은 금지한다.

### 4.6 Occurrence-aware matching이 어떻게 동작하나 (시각화)

짧은 단어 앵커를 쓰면 자연스럽게 따라오는 문제: "트로이" 혹은 "이 책은"이 본문에 두 번 나오면 어느 쪽인가? 작가에게 `nth: 2` 같은 보조 필드를 적게 하면 번거롭고, 본문 수정에도 깨진다. 그래서 **이미지 배열 순서를 그대로 신뢰**하는 방식을 쓴다.

**입력 예시** (작가가 작성한 이미지 배열)
```json
"summary": "트로이 전쟁의 영웅 아킬레우스. 트로이 성벽 앞에서...",
"images": [
  { "file": "war-scene.jpg",   "field": "summary", "text": "트로이" },
  { "file": "achilles.jpg",    "field": "summary", "text": "아킬레우스" },
  { "file": "wall-scene.jpg",  "field": "summary", "text": "트로이" }
]
```

**매칭 엔진의 동작**
```
본문: "트로이 전쟁의 영웅 아킬레우스. 트로이 성벽 앞에서..."
       ↑①                   ↑              ↑②
       1번째 "트로이"        "아킬레우스"   2번째 "트로이"

이미지 배열 순회:
  [0] "트로이"     → 카운터 0 → 본문 1번째 등장 위치 ①
  [1] "아킬레우스" → 카운터 0 → 본문 1번째 등장 위치
  [2] "트로이"     → 카운터 1 → 본문 2번째 등장 위치 ②
```

**작가가 지켜야 할 단 한 가지**: 이미지 배열을 **본문 등장 순서대로** 정렬한다. 순서를 어기면 매칭도 어긋난다.

**핵심 약속**
- 작가는 보조 필드(`nth`, `before`, `after`) 일절 적지 않는다.
- 같은 단어가 N번 나오면 그냥 N번 적는다.
- 매칭 엔진이 알아서 N번째 위치에 매핑한다.
- 본문 등장 횟수가 부족하면(예: 본문엔 "트로이"가 한 번뿐인데 이미지에선 두 번 사용) `#N` 표기 경고를 낸다 → 작가가 다른 앵커로 바꾼다.
- 이 규칙은 옛 데이터에도 자동 적용된다. 같은 단어 앵커를 두 번 이상 쓴 옛 에피소드는 둘째 매칭이 첫 등장에서 둘째 등장으로 옮겨 가므로 의도대로인지 확인한다.

## 5. 품질 판정

이미지마다 장면을 묘사한 뒤 아래 8개 기준 중 하나라도 걸리면 REJECT다. 기준 원전은 [이미지 요구사항](br-40-image-requirements.md)이다.

| # | 항목 | 탈락 조건 |
|---|------|-----------|
| 1 | 시대·복식 고증 | 시대 불명/혼재, 현대 의상·소품 혼입 |
| 2 | 실사감 | 밀랍인형·CG 느낌, 균일한 샤프니스 |
| 3 | 피사계심도 | 배경까지 전체 포커스로 평면적 인상 |
| 4 | 조명 | 광원 방향 불명, 인위적인 균일 조명 |
| 5 | AI 아티팩트 | 손가락 6개, 얼굴 왜곡, 녹아내린 소품, 사시 등 |
| 6 | 텍스트 오염 | 워터마크, 위조 간판 문자, 자막 잔재 |
| 7 | 구도 집중도 | 피사체가 모호하거나 산만함 |
| 8 | 서사 연결성 | 본문에서 시각화할 장면이 전혀 보이지 않음 |

판정:
- **PASS** → ko 앵커 배치 후보.
- **REJECT** → 앵커 부착 대상 제외. 파일은 그대로 두되 탈락 사유를 보고서에 기록.
- **중복 장면**: 같은 장면을 그린 이미지가 여럿이면 가장 품질이 높은 1장만 PASS, 나머지는 REJECT("중복: 더 나은 대안 존재").

- **하드 탈락**: 명백한 AI 아티팩트(손가락 개수, 얼굴 왜곡), 시대고증 실패, 워터마크.
- **소프트 판정**: 구도·분위기·컬러그레이딩 같은 주관적 항목은 경계선에서 PASS 쪽으로 관대하게.
- **시작 이미지 보장이 하드 탈락보다 우선**한다([시작 이미지 보장](#6-시작-이미지-보장)).

## 6. 시작 이미지 보장

각 book에 대해 하드 요구사항:

- **`field: "summary"`인 이미지가 최소 1장** 존재해야 한다.
  - 첫 번째 summary 이미지는 **반드시 summary 본문 첫 단어(또는 첫 1~2 단어)를 `text` 앵커로 가진다**. `text` 없이 배치 금지.
- **`field: "context"`인 이미지가 최소 1장** 존재해야 한다.
  - 첫 번째 context 이미지는 **반드시 contextMain 본문 첫 단어(또는 첫 1~2 단어)를 `text` 앵커로 가진다**.

미달하면:

1. **조건부 승격**: 해당 field에 부합하는 REJECT 이미지를 재검토. 치명적 결함(AI 아티팩트, 시대고증 실패)이 없고 경미한 수준이면 PASS로 승격.
2. **경고 출력**: 여전히 부족하면 해당 book을 "요수동배치" 목록에 올린다. 에피소드 제작자가 이미지를 추가 생성하거나 수동 배치해야 한다.
3. ko 앵커 작업은 마치되, en 동기화에서 그 책은 건너뛸 수 있다.

## 7. en 앵커와 보호 규칙

### 7.1 en 앵커

- en 앵커는 ko 앵커 문장과 뜻이 맞는 en 문장의 **맨 첫부분(1~2단어)**이다. en 본문에 실제로 있는 단어여야 하고, 문장이 관사(the/a)나 전치사로 시작하면 포함해도 된다.
- ko 앵커가 있는 모든 항목이 대상이다. ko에 `text`가 없는 항목은 데이터 오류다.
- en 본문에 `includes()`로 맞지 않으면 최대 2회 다시 만들고, 그래도 실패하면 비우고 수동 보정 대상으로 보고한다.
- en 동기화는 항상 ko 기준으로 덮어쓴다. en만 따로 고친 내용은 없다고 본다.

### 7.2 기존 앵커와 파일 보호

- ko.json에 기존 앵커가 있으면 **기본적으로 보존**. 앵커 없는 이미지만 추가 배치.
- 전면 재작성이 필요하면 사용자에게 명시적으로 확인 (구두 승인 또는 `--force`).
- 이 작업은 이미지 파일을 **이동/삭제하지 않는다**. REJECT된 이미지도 `images/` 폴더에 그대로 남는다.
- 이미지 정리(재명명, reject 폴더 분리 등)는 별도 작업으로 처리한다.

### 7.3 분석량

멀티모달 분석은 토큰 소모가 크다. 36장이면 ko 앵커 단계만으로 context를 크게 차지하므로 50장 이상은 10~15장 단위로 나눠 분석한다.

## 8. 관련 문서

| 문서 | 내용 |
|------|------|
| [br-40-image-requirements.md](br-40-image-requirements.md) | 이미지 생성 가이드 — 프롬프트 규칙, 품질 기준 원전 |
| [br-42-shorts-image.md](br-42-shorts-image.md) | 쇼츠 이미지 전환 시스템 — imageChangeAt, 크로스페이드 |
| [br-01-rules.md](br-01-rules.md) | 불변 규칙 — 이미지 전환은 시간이 아닌 텍스트 앵커에 묶는다 |
| [voice/voice-01-timing-pipeline.md](voice/voice-01-timing-pipeline.md) | voiceTimings 생성 — text 앵커 매핑 기준 |

## 9. 관련 코드

| 파일 | 역할 |
|------|------|
| `sw/remotion/src/compositions/BookRecommend/BookRecommendShort.tsx` | 쇼츠 이미지 groups 배열 생성 (앵커 해소) |
| `sw/remotion/src/compositions/BookRecommend/sections/ShortBackgroundLayer.tsx` | 쇼츠 크로스페이드 렌더 (groups 소비) |
| `sw/remotion/src/compositions/BookRecommend/legacy/BookCardVisualLegacy.tsx` | **현역 롱폼** 렌더, `findAnchorInSection`·`estimateAnchorFrame`·`resolveImageTransitions` |
| `sw/remotion/src/compositions/BookRecommend/timing.ts` | `shortSegLayout` |
| `sw/remotion/scripts/voice/4-align.ts` | text 앵커 → voiceTimings 매핑, 쇼츠 `imageChangeAt.t` 자동 해소 |

- 롱폼 현역 렌더가 `legacy/`에 있는 사정은 [제작 함정](../remotion-90-gotchas.md#현역-롱폼-컴포넌트는-이름이-legacy다)이 쥔다. 세 앵커 함수와 `4-align.ts`의 `imageChangeAt` 매칭이 모두 occurrence counter를 쓰고 콘솔에 `#N`을 찍는다.

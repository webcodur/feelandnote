# 7. 영문본 원전 보존 검증·교정 (Translation Audit)

ko.json을 en.json으로 옮길 때 **영문 1차 사료가 있는 인용은 한국어 재번역이 아니라 원문 그대로** 들어가게 검증·교정한다. 한→영→한 왕복이 만드는 의역·재번역을 막고, 시청자가 영어권 원전과 직접 대조할 수 있게 한다. 이 문서는 KO → EN 방향만 다룬다. 영문본이 어색하면 한국어 원문부터 의심한다. 원문이 영어 발상으로 쓰였으면 옮긴 영어도 겉돈다.

## 1. 핵심 원리 세 기둥

번역 작업은 세 개의 함정을 동시에 피해야 한다.

### 1.1 기둥 1 — 번역이지만, 원문은 번역하지 마라 (역번역 차단)

함정: KO에는 이미 영문 원전(링컨 연설, 셰익스피어 대사, 성경 구절, 영시 등)을 한국어로 옮긴 텍스트가 들어 있다. 이를 그대로 영어로 옮기면 **역번역(back-translation)** 이 되어 원전과 다른 문장이 만들어진다.

원전이 영어로 존재한다면, 번역하지 않고 **원전을 찾아 그대로 가져와 박는다**. 번역 스킬이지만 핵심 작업의 절반은 "어디까지 번역하지 않을지"를 판별하는 것이다.

### 1.2 기둥 2 — 1:1 매핑 금지, 중심축만 보존하고 목표 언어 리듬으로 재구성

함정: KO와 EN은 문장 호흡과 문단 단위가 다르다. KO 문장·문단을 EN에서 1:1로 매핑하면, 의미는 통하지만 EN으로 읽었을 때 끊어지거나 늘어지거나 잡음 가득한 글이 된다. 반대 방향(en→ko)도 동일.

**원칙**: 중심축(의미·인과·순서·강조점·감정 곡선)만 보존하고, 문장 분절과 문단 호흡은 **목표 언어 리듬에 맞게 다시 짠다**. 인용문 본체(quotePairs[].quote)는 이 원칙의 예외 — 기둥 1에 따라 변형 금지.

재구성 패턴(한→영·영→한)과 예시는 [문체 재구성 참고](7-translation-style.md#1-기둥-2--재구성-패턴)에 있다.

**중심축 검증 질문**: 재구성 후 원문과 다음이 동일한가?
1. 사실 정보 (인물·날짜·장소·사건)
2. 인과 관계
3. 시간 순서
4. 강조점 (어떤 단어·구절을 시청자가 가장 무겁게 받아야 하는가)
5. 감정 곡선 (각 문단이 만드는 감정 흐름)

이 5가지가 같으면 문장 분절·문단 호흡은 자유.

### 1.3 기둥 3 — 문체 등가성: 정보 번역 ≠ 맛 번역

함정: 한문 원전·사극체·시조·교지·격언·군명·서간문 등은 한국어/한문에만 존재하고 영문 원전이 없다. 기둥 1은 적용 불가, 기둥 2는 구조만 다룬다. 이때 정보만 평이한 영어로 옮기면 **압축·대구·운율·격조·시대감이 모두 증발**해 정보 자막처럼 읽힌다.

**원칙**: 같은 무게의 영문 register/style을 찾아 입힌다. 압축·대구·평행·archaic register 같은 형식적 자질을 영어 안에서 등가물로 재현한다.

register 매칭 매트릭스·형식 자질 보존 체크리스트·적용 예시·함정은 [문체 재구성 참고](7-translation-style.md#2-기둥-3--register와-형식-자질)에 있다.

#### 맛 검증 질문

번역 후 다음을 묻는다.

1. 같은 **무게**로 들리는가? (가벼워지지 않았는가)
2. 같은 **시대 격**이 살아 있는가? (현대 구어로 미끄러지지 않았는가)
3. **압축·대구**가 살아 있는가? (단어 수 폭증 없이)
4. **칼날 같은 압축미**가 평이한 산문으로 풀어지지 않았는가?
5. 한자어·고유어의 **문화 무게**가 영어 어휘에 옮겨졌는가?

이 5가지가 충족되면 통과. 한두 개라도 빠지면 register를 한 단계 올려 재시도.

역번역이 실제로 만든 어긋남은 [문체 재구성 참고 「역번역 안티패턴」](7-translation-style.md#3-역번역-안티패턴)에 있다. 문법적으로 멀쩡하고 뜻도 통하지만 원전과 다른 문장이라, 시청자가 검색·대조하는 순간 드러난다.

### 1.4 의사결정 흐름

ko 항목을 만날 때마다 다음 질문을 던진다:

```
[1] 이 텍스트의 원래 출처가 영어로 작성되었는가?
    │
    ├─ YES (링컨 연설, 셰익스피어, 성경, 영시, 영어 회고록 등)
    │   │
    │   ├─ [2] 영문 원전을 신뢰 자료원에서 확인할 수 있는가?
    │   │   │
    │   │   ├─ YES → 원전 verbatim 사용 (기둥 1, R1·R4)
    │   │   └─ NO  → 작업 보류, 사용자에게 보고 (추측 금지)
    │   │
    │   └─ apocryphal 격언인가?
    │       └─ YES → 통용 영문 표준형 사용 (R3)
    │
    └─ NO
        │
        ├─ [3] 한문/한국어 1차 사료인가? (인물 어록·시조·교지·격언·사극체 발화·서간문)
        │   │
        │   └─ YES → 기둥 2 + 기둥 3 적용 (R2-B)
        │            Register 매칭 → 형식 자질 보존 → 맛 5질문 검증
        │
        └─ NO (한국어 작가 산문, narrator 서술 등)
            └─ 기둥 2 적용 (R2-A): 중심축 보존 자유 재구성
```

## 2. 적용 대상 파일

에피소드는 `sw/remotion/public/episodes/<인물>/` 아래에 있다(실체는 자산 보관소).

- `<인물>/meta.en.json` — narrator·host
- `<인물>/books/{NN-책제목}/book.en.json` — 책 본문 (longform)
- `<인물>/books/{NN-책제목}/shorts.en.json` — 쇼츠

`en.json` 단일 파일과 `shorts/en-*.json`은 레거시 레이아웃이다.

## 3. 적용 대상 필드

| 위치 | 검사 포인트 |
|---|---|
| `meta.en.json` → `host.featuredQuote` | KO featuredQuote의 영문 원본이 있다면 원문 사용 |
| `meta.en.json` → `host.philosophy` | 1인칭 발화 안에 인용된 사료·격언은 원문 |
| `book.en.json` → `quotePairs[].quote` | 인용 본체. 가장 핵심 |
| `book.en.json` → `quotePairs[].after` | 본문 안에 다시 인용된 한 줄(예: 성경 구절)이 있으면 원문 |
| `book.en.json` → `contextMain` | 산문 안에 끼어 있는 직접인용은 원문 |
| `meta.en.json` → `narrator.celebIntro/outro` | 인용 끼어 있을 시 원문 |
| `shorts.en.json` → `segments[].text` | 동일 원칙 적용 |

## 4. 핵심 규칙

### 4.1 R1. 영문 원전 존재 시 원문 그대로 + KO quotePair 보존

다음 분류는 무조건 영문 원본 verbatim 사용. 한국어 표현을 그대로 영어로 옮기지 않는다.

- **인물의 영어 발화·문헌**: 링컨 연설(Gettysburg, Cooper Union, Second Inaugural, Baltimore Sanitary Fair 등), 편지, 자서전, Fragment 메모
- **영문학 원전**: 셰익스피어 희곡, 영시(Poe, Byron, Whitman 등), 영문 소설(Bunyan, Defoe 등의 원문 인용)
- **영문 성경**: KJV·NIV 등 정전 번역. 인물의 시대·종파에 맞는 번역본 우선 (링컨=KJV)
- **영어로 기록된 회고록·증언**: Herndon's Lincoln, Chambrun Memoir 영문 출판본 등

ko.json의 `quotePairs`가 영문 원전이 명확한 사료라면 en.json에서도 동일 위치에 quotePair를 둔다. 산문으로 흡수해 사라지게 하지 않는다.

검증 자료원: Collected Works of Abraham Lincoln (Roy P. Basler 편) / Library of Congress Manuscripts / Folger Shakespeare Library / Poetry Foundation / Project Gutenberg / 해당 인물의 공인 아카이브

### 4.2 R2. 영문 원전이 없는 경우 — 중심축 보존 + 문체 등가 재구성

다음은 KO를 자연스러운 영어로 옮긴다. 단 **1:1 매핑 금지**. 기둥 2에 따라 중심축(의미·인과·순서·강조점·감정 곡선)을 보존하고 EN 리듬으로 다시 짠다. **추가로 기둥 3을 적용**할 항목은 register 매칭과 형식 자질 보존을 함께 수행한다.

#### R2-A. 일반 산문 (기둥 2만)

- 한국어로 작성된 에피소드 작가의 산문 (contextMain 본문, after 해설부)
- narrator 멘트 (인용 없는 일반 서술)

→ 자연스러운 EN 산문으로 재구성. 5축(사실·인과·순서·강조·감정) 검증.

#### R2-B. 문체 등가 필요 (기둥 2 + 기둥 3)

- 한국 인물의 한국어/한문 어록·발화 (이순신, 정약용, 세종, 정조 등)
- 사극체 발화 (군왕 교지·신하 상소·사극체 인용)
- 시조·가사·고려가요·한시·민요
- 사자성어·격언·금언
- 일기·서간문 (인물 1인칭 사료)
- 외국 인물이지만 한국어·기타 언어 원전 → 학술 표준 영역본 우선, 없으면 R2-B 자체 재구성

→ Register 매칭 매트릭스로 register 결정 → 형식 자질 보존 체크리스트 적용 → 맛 검증 5질문 통과 시 채택.

**검증**: 재구성 후 5축(사실·인과·순서·강조·감정) + 맛 5질문(무게·시대격·압축대구·칼날압축미·문화무게) 모두 통과.

### 4.3 R3. apocryphal 격언 처리

KO 본문이 "실제 인물 발언이 아니다"라고 명시한 격언(예: 링컨의 도끼 격언)은:

- KO에 그대로 둔다
- EN에서는 통용 영문 표준형을 사용한다 (예: "Give me six hours to chop down a tree and I will spend the first four sharpening the axe.")
- philosophy 1인칭 발화로 흡수할 때는 시제·인칭 변형 허용

### 4.4 R4. 부분 인용 시 자르되 변형 금지

긴 원문을 일부만 쓰는 것은 허용. 단, 자르는 위치는 원문 문장 경계여야 하고 단어·구두점은 변형하지 않는다.

- ✓ "Duncan is in his grave; after life's fitful fever he sleeps well; treason has done his worst." (3.2 원문 5행 가운데 처음 세 구절까지 자름)
- ✗ "Duncan is in his grave, and after life's fitful fever he sleeps well — treason cannot touch him further." (서로 다른 행을 합성·구두점 변형)

### 4.5 R5. 인용 출처 표기 정규화 (quoteSource)

| KO 표기 | EN 표기 |
|---|---|
| 게티즈버그 연설 (1863.11.19) | Gettysburg Address (Nov. 19, 1863) |
| 제2차 취임연설 (1865) | Second Inaugural Address (Mar. 4, 1865) |
| 쿠퍼 유니언 연설 (1860.2.27) | Cooper Union Address (Feb. 27, 1860) |
| 볼티모어 시민 박람회 연설 (1864.4.18) | Address at a Sanitary Fair, Baltimore (Apr. 18, 1864) |
| 노예제에 관한 단편 (1854) | Fragment on Slavery (1854) — Collected Works of Abraham Lincoln, Vol. II |
| 스크립스 자서전 (1860) | Autobiography for Scripps (1860) |
| 맥베스 3막 2장 | Macbeth, Act 3 Scene 2 |
| `마태복음 7장 1절` | `Matthew 7:1` |
| 마르키 드 샹브룅 회고록 (1865) | Marquis de Chambrun Memoir (1865) |

원칙: 단체·문서명 영문 정식 명칭 / 날짜 영문 약식(MMM. DD, YYYY) / 권·장·절 표기는 해당 영어권 표준 형식.

### 4.6 R6. 음역 밀도 상한

영문 본문에 한국어/한문 음역을 박을 때 다음 상한을 지킨다. 학술 출판물에서 음역 dense block은 일반 영미 독자에게 즉시 거부감으로 작용한다.

- **단락당 음역 ≤ 2개**: 한 문단(`\n\n`로 구분)에 음역어가 3개 이상 등장하면 dense block. 인용부호+영문 풀이로 전환한다.
- **인물(book) 단위 음역 unique ≤ 5개**: 같은 음역이 여러 번 나오면 1개로 카운트.
- **dense 처리 패턴**: 음역 대신 인용부호 안에 영문 풀이를 박는다.

#### BAD (yi-sun-sin 초기 사례)

> He reversed `jipi-jigi` (know the enemy, know yourself) into `jigi-jipi` (know yourself, know the enemy). He changed `baekjeon-bultae` (a hundred battles without peril) into `baekjeon-baekseung` (a hundred battles, a hundred victories).

→ 음역 4개. 영미 독자가 멈추고 다시 읽음.

#### GOOD

> He reversed Sun Tzu's order — 'know the enemy and know yourself' — into 'know yourself first, and then your enemy.' He turned 'a hundred battles without peril' into 'a hundred battles, a hundred victories.'

→ 음역 zero. 인용부호로 두 phrase 강조. 즉발 가독.

**예외**: 음역이 핵심 사료 키워드(예: 이순신의 『난중일기』 = `Nanjung Ilgi`)이고 본문에서 반복 호명이 필요한 경우 R7 minimal gloss로 처리한다.

### 4.7 R7. 첫 등장 minimal gloss

영미권 일반 독자가 한국사 사전 없이 읽을 수 있어야 한다. 한국 고유 용어는 episode 내 **첫 등장 시** 짧은 영문 부연을 매끄럽게 박는다(em dash·괄호·동격절).

| 카테고리 | 첫 등장 형식 | 예 |
|---|---|---|
| 60갑자 연호 | (서기 연도) 부연 | `the year of Imjin (1592)`, `Gabo year (1594)` |
| 한국 행정구역 | em dash 또는 동격절 | `Hoseo and Honam — the western and southern provinces` |
| 한국 사료명 | 음역 + 영문 풀이 | `Nanjung Ilgi` (이미 widely known)는 그대로, 덜 알려진 사료는 `Yi Chungmugong Jeonseo (Complete Works of Admiral Yi)` 형식 |
| 직책 풀어쓰기 | 첫 등장 풀어쓰기 → 이후 단축 | `Supreme Naval Commander of the Three Provinces` (첫) → `Supreme Naval Commander` (단축) |
| 지명 | 음역 + 영문 단위 | `Hansan Island`, `the strait of Uldolmok`, `Byeokpajin` (직접 음역만 — 단위 부연 어려운 경우) |

원칙: gloss는 **인용 본체에 inline**으로 박는다. quote 본체 변형이라도 학술 출판 표준은 inline gloss를 허용한다(원문 사료에 없던 부연이지만 번역 측 가독성 책임).

### 4.8 R8. 표기 단일원천 (Lexicon)

같은 인물·지명·직책·사료명이 episode 전체에서 **단일 영문 표기**로 통일되어야 한다. episode당 작업 첫 머리에 lexicon을 만들어 두고, 이후 등장 시 동일 표기 사용.

#### lexicon 정의 항목

- 인물명 (Yi Sun-sin / Won Gyun / Kim Eung-ham / An Wi / Kato Kiyomasa)
- 지명 (Hansan Island / Uldolmok / Byeokpajin / Boseong / Yeolseonru)
- 직책 (Supreme Naval Commander of the Three Provinces / Commander of the Center)
- 사료명 (Nanjung Ilgi / Yi Chungmugong Jeonseo / Cheonggu Yeongeon)
- 책명 (The Art of War / Wuzi / Classic of Poetry / Romance of the Three Kingdoms / New Tales Told by Lamplight)
- 전투명 (Battle of Myeongnyang / Battle of Hansan / Chilcheonryang)

같은 직책의 풀어쓰기/단축은 양쪽 모두 lexicon에 기재(첫 등장에 풀어쓰기, 이후 단축).

**금지**: `Hansando` vs `Hansan Isle` vs `Hansan Island` 같은 episode 내 변종 표기.

### 4.9 R9. Register Tier 일관성

한 인물의 발화는 **동일 tier**로 통일한다. 같은 인물이 같은 상황에서 archaic↔modern을 오가면 영문 비평가는 즉시 지적함.

#### Register tier 정의

| Tier | 격식 등급 | 사용처 | 어휘 표지 |
|---|---|---|---|
| **Tier A** | KJV / royal proclamation | 군왕 교지·신하 상소·서약문 | "thy servant", "Yet... there remain", "shall not", "behold" |
| **Tier B** | Semi-archaic aphoristic | 격언·군 명령·일기·논어풍 | "he who...", "shall live", "lest", "let no...", "These words speak of us" |
| **Tier C** | Modern dramatic | 분노 호령·즉발 외침·전장 호명 | "Do you wish to...", "How can you...", "your head", em dash 강조 |
| **Tier D** | Modern neutral | 일반 narrator·해설부·1인칭 산문 | 평이한 현대 영어 |

#### 적용 원칙

- **같은 인물·같은 상황 = 동일 tier**: 9월 16일 명량 호령 둘(안위·김응함)은 둘 다 Tier C로 통일.
- **같은 인물·다른 상황 = tier 차이 OK**: 8월 장계(Tier A) vs 9월 명령 연설(Tier B) vs 9월 분노 호령(Tier C)은 상황 차이로 정당화 가능.
- **혼용 금지 케이스**: 한 quote 안에서 `thou`/`you` 혼용, `hath`/`has` 혼용, `wilt`/`will` 혼용.

#### 안티패턴 (yi-sun-sin 초기 사례)

같은 9월 16일 명량 호령에서 한쪽은 `Do you wish to die` (Tier C), 다른 한쪽은 `I would have thy head` (Tier A) → 같은 분노 같은 날인데 4세기 떨어진 register. 영문학 비평가 즉시 지적.

→ 둘 다 Tier C `your head`로 통일.

## 5. 출판 게이트

영문 단행본·학술지·박물관 도록 같은 **영문 출판물 등급**을 목표로 할 때 통과해야 하는 15개 항목이다. 하나라도 ❌이면 출판할 수 없고, 고친 뒤 다시 검증한다. 실행은 `remo-write-7-translation` 스킬이 쥔다.

#### 자동 검증 (스크립트로 가능, 10개)

1~7은 영문 텍스트 품질, 8~10은 **출판 안전**(ko/en 정렬·업로드 중복·상태 정합)을 본다.

| # | 항목 | 검증 방법 | 통과 기준 |
|---|---|---|---|
| 1 | quotePair 출처 결락 | 모든 `book.*.json`의 `quotePairs[].quoteSource` 존재 확인 | 누락 quote 0건 |
| 2 | JSON 파싱 | `JSON.parse` | meta·book·shorts의 ko/en 전 파일 OK |
| 3 | image anchor 정합 | 각 image의 `text`가 본문에 존재 | NOT FOUND 0건 (longform images + shorts imageChangeAt) |
| 4 | 한자 본문 노출 | `[一-鿿]` 정규식 검사 (quote 본체·contextMain·after·summary·narrator·philosophy) | 한자 0건. quoteSource·tts.replace는 예외 허용 |
| 5 | 음역 dense | 한 단락(`\n\n` 분리) 내 음역 토큰 수 카운트. 일반 영문 합성어(twenty-six·well-known 등) 블랙리스트 제외 | ≤ 2개/단락 |
| 6 | shorts↔longform 동일 인용 일치 | 같은 quote가 양쪽에 등장 시 wording 비교 | 1자도 다르지 않음 (공백 정규화 후) |
| 7 | 50단어 초과 문장 | **필드별로** 분할(summary/contextMain/quote/after) 후 문장 단위 단어 수 검사 | 한 문장 ≤ 50단어 (필드 경계 합치지 말 것) |
| 8 | ko/en 책 정렬 | 같은 책 폴더의 `book.ko.json`과 `book.en.json`이 같은 책인지 대조. 제목은 번역돼 있어 비교 불가 → 언어 무관 신호만 쓴다. 판정 규칙은 `publication_gate/alignment_check.py`가 쥔다 | 어긋난 폴더 0건 |
| 9 | 고아 업로드 기록 | `youtube-lineup.json`의 `<slug>.uploads` 중 현재 슬롯 집합에 없는 `*-shorts-N` 색출. 슬롯 산출은 `sw/remotion/scripts/lib/episode.ts`와 같다 | 고아 기록 0건 |
| 10 | `_status` ↔ 업로드 기록 | `_status.json`과 lineup 기록 대조. `done`=게시 완료 | `done`인데 기록 0건, `todo`/`live`인데 기록 존재 — 둘 다 0건 |

#### 수동 검증 (영문 검수자 1회 패스, 5개)

| # | 항목 | 점검 포인트 | 통과 기준 |
|---|---|---|---|
| 11 | minimal gloss 누락 | 첫 등장 한국 고유 용어(60갑자·행정구역·직책·사료) 부연 여부 | R7 매트릭스 모든 카테고리 충족 |
| 12 | lexicon 일관성 | 같은 인물·지명·직책·사료의 episode 전체 단일 표기 | 변종 표기 0건. R8 lexicon 일치 |
| 13 | register tier 일관성 | 같은 인물 같은 상황 발화의 tier 통일 | 한 quote 안 혼용 0건. 같은 상황 quote 묶음 단일 tier (R9) |
| 14 | 격언·시구 wording | 영문 격언 표준(antithesis·chiasmus·meter) 부합 | 맛 5질문(무게·시대격·압축대구·칼날압축미·문화무게) 모두 충족 |
| 15 | 일반 영미 독자 가독성 | 한국사 사전 없이 1회 통독 시 이해 가능 | 모르는 용어가 부연 없이 등장 0건 |

## 6. 주의 사항

- **번역하지 말 것**: A~D 분류 항목은 원전을 가져오는 것이지 KO를 번역하는 게 아니다. 영문 검색 실패 시 작업 보류·보고.
- **E 분류는 정보 번역 금지**: 한문/한국어 1차 사료는 평이한 정보 영어로 옮기지 말 것. 반드시 register 매칭과 형식 자질 보존을 거친다. 맛 5질문 통과 못하면 register 한 단계 올려 재시도.
- **한자·한문 영문 노출 금지**: `book.en.json`·`shorts.en.json` 본문(quote·after·contextMain 등)에 한자 직접 노출 금지. quoteSource 메타 표기에서만 인물명 영문 표기와 함께 보조적으로 가능.
- **인물 이름·고유명사 표기**: 영문권 인물·기관·장소는 영문 정식 표기. 한국어 음차를 그대로 옮기지 않는다.
- **시대 일치 성경 번역**: 19세기 미국 인물 → KJV. 16세기 영국 인물 → Geneva Bible/Tyndale 등. 인물 시대에 맞춘다.
- **셰익스피어 인용**: 행 단위(line)와 구두점은 First Folio 또는 표준 학술판(Arden, Oxford, Folger) 표기 따른다.
- **부분 컷 표기**: 긴 인용을 자를 때 ellipsis(…) 대신 문장 경계에서 자연스럽게 절단. ellipsis 남발 금지.
- **승인**: 영문본을 바꾸므로 사용자 승인 뒤 한 에피소드 단위로 처리한다.

## 7. 본 작업 외 사항

- ko 파일(`meta.ko.json`·`book.ko.json`·`shorts.ko.json`)은 손대지 않는다 (영문 원전 보존은 EN 측 책임)
- 이미지·음성·타이밍 파일은 손대지 않는다
- 새 quotePair 추가 시 images 배열 동기화는 별도 작업으로 분리

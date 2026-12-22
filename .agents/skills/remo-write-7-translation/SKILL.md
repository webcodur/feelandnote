---
name: remo-write-7-translation
description: 에피소드 ko↔en 번역에서 원전 역번역, 문장 단위 직역, 사료 문체 손실을 막고 영어권 독자에게 자연스럽게 재구성한다. 롱폼과 쇼츠 영문을 함께 점검한다. /remo-write-7-translation 에피소드명으로 실행.
---

# 영문본 원전 보존 검증·교정

[번역 규격](../../../docs/project/remotion/book-recommend/writer/7-translation.md)을 먼저 읽는다. 세 기둥·규칙 R1~R9·출판 게이트 기준은 그 문서가 쥐고, 이 스킬은 실행 순서와 보고만 쥔다. 함께 읽을 문서는 [불변 규칙](../../../docs/project/remotion/book-recommend/br-01-rules.md)과 [필드별 작성 기준](../../../docs/project/remotion/book-recommend/writer/0-draft-fields.md)이다.

영문본 변경은 사용자 승인 뒤 한 에피소드 단위로 처리한다.

## 절차

### 0. 사전 자료 확인

작업 시작 전 다음을 Read tool로 읽는다.
- `episodes/<인물>/meta.ko.json`·`meta.en.json` — narrator·host
- `episodes/<인물>/books/*/book.ko.json` — 한국어 원본
- `episodes/<인물>/books/*/book.en.json` — 검증 대상 longform
- `episodes/<인물>/books/*/shorts.ko.json`·`shorts.en.json` 전체

### 1. 인용·발화 분류

`meta.ko.json`·`books/*/book.ko.json`·`books/*/shorts.ko.json`에서 다음을 모두 추출한다.

1. 모든 `quotePairs[].quote` (KO 인용)
2. `host.featuredQuote`
3. `host.philosophy` 안의 인용·격언
4. `contextMain`·`after`·`celebIntro`·`outro` 안에 직접인용으로 끼어 있는 한 줄
5. shorts `segments[].text` 중 role=celeb 또는 quoteSource 포함 segment

각 항목에 대해 분류:
- A. 인물의 영어 발화/문헌 → 기둥 1, 영문 원본 필수
- B. 영문학 원전(시·희곡·소설) → 기둥 1, 원문 필수
- C. 영문 성경 → 기둥 1, KJV/시대본 필수
- D. 영어 회고록·증언 → 기둥 1, 영문 출판본 원문 필수
- E. 한국어/한문 1차 사료 (어록·시조·교지·서간·격언) → **기둥 3 적용**, R2-B 처리
- F. 한국어 작가 산문·narrator 서술 → 기둥 2 적용, R2-A 처리
- G. apocryphal/작가 창작 → R3 또는 KO 의역 OK

### 2. 원전 텍스트 수집

A·B·C·D 항목은 신뢰 자료원에서 정확한 영문 원문을 가져온다. **추측 금지**. 출처를 메모해 두고, 원문이 확인되지 않으면 작업하지 않고 사용자에게 보고한다.

WebSearch·WebFetch로 다음 우선순위로 검증:
1. 공인 아카이브(LoC, Folger, Poetry Foundation, Gutenberg)
2. 학술 출판물·Collected Works
3. 박물관·재단 공식 사이트

### 3. en.json 대조

각 ko 항목에 대해 `book.en.json`·`shorts.en.json`·`meta.en.json`의 해당 위치를 찾아 다음을 검사:

- ❌ **누락**: KO에 있는 quotePair가 EN에서 통째로 사라짐 → 원문으로 추가
- ❌ **재번역**: EN이 KO의 한→영 직역으로 보임 → 원문으로 교체
- ⚠ **paraphrase**: 원문 어순·단어가 변형됨 → 원문에 일치
- ⚠ **구두점 변형**: 세미콜론·콤마·em dash 변형 → 원문 복원
- ⚠ **출처 표기 비표준**: quoteSource가 한글 잔존·표기 비표준 → R5 정규화
- ✓ **원문 일치**: 통과

### 4. 교정 적용

Edit tool로 `book.en.json`·`shorts.en.json`·`meta.en.json`을 직접 수정한다. 분류별로 처리:

1. **A~D 분류** (기둥 1): 정확한 영문 원문으로 quote 본체 교체/추가, 누락 시 신규 quotePair 생성
2. **E 분류** (기둥 3 + 기둥 2 = R2-B): Register 매칭 → 형식 자질 보존 → 5축 + 맛 5질문 검증 후 채택
3. **F 분류** (기둥 2 = R2-A): KO 문장·문단을 1:1로 옮기지 않고 중심축만 보존한 채 EN 리듬으로 재구성
4. **G 분류** (apocryphal): R3에 따라 통용 영문 표준형 사용
5. quoteSource는 모두 R5에 따라 정규화
6. 인용 안에 끼어 있는 한 줄(after·contextMain 산문 안의 직접인용 1행)도 분류 적용

**최종 검증**:
- A~D: 원문 verbatim 일치
- E: 5축(사실·인과·순서·강조·감정) + 맛 5질문(무게·시대격·압축대구·칼날압축미·문화무게)
- F: 5축만

### 5. 출판 게이트

자동 검증 1~10은 스크립트 한 번으로 돌린다. 인자는 인물 slug 하나이고, `meta.en.json`이 없는 ko 전용 에피소드는 대상이 아니다. 8~10은 `_status.json`과 `sw/remotion/scripts/youtube/youtube-lineup.json`을 읽기만 한다.

```text
py -3.12 sw/remotion/scripts/publication-gate.py <인물>
# 10/10 PASS(exit 0) → 자동 게이트 통과 / 그 외(exit 1) → 결함 위치 출력
```

인물의 새 음역어가 오탐으로 잡히면 스크립트의 `blacklist`에 넣는다. 수동 검증 11~15는 규격의 표대로 한 번 통독해 판정한다.

### 6. 보고

두 표로 보고한다.

1. **교정 내역**: 위치 / 분류 / 처리 전 / 처리 후 / 출처·규칙
2. **출판 게이트 결과**: 15개 항목을 ✅/❌와 비고로

15/15 ✅이면 영문 출판물 등급으로 보고한다. ❌가 하나라도 있으면 고친 뒤 모든 항목이 ✅가 될 때까지 다시 검증한다.

## 호출

- "영문본 검토", "en 번역 상태 체크", "영문 원전 보존 확인" 류 명시 요청
- "/remo-write-7-translation <에피소드명>"
- ko.json 변경 후 en.json 동기화가 필요한 시점 (사용자 명시 요청 시)

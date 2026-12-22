---
name: remo-image-anchor-sync
description: 에피소드 이미지 폴더를 전수 분석하여 품질 기준을 통과하는 이미지에 ko 앵커(file+field+text)를 자동 부착하고, 이어서 en 에피소드에 대응 앵커를 동기화한다. SUMMARY/CONTEXT 시작 이미지 1장 이상 보장. /remo-image-anchor-sync <에피소드명> 으로 실행.
---

# 이미지 앵커 동기화 (이미지 폴더 → ko → en)

실행 전 [이미지 앵커 동기화 규격](../../../docs/project/remotion/book-recommend/br-41-image-anchor-sync.md)을 읽는다. 파일 경로·앵커 규칙·품질 기준·시작 이미지 보장·en 앵커 규칙·기존 앵커 보호는 그 문서가 쥐고, 이 스킬은 실행 순서와 보고 형식만 쥔다.

책 폴더마다 Phase A → B를 돈다. 이미지도 본문도 책 단위로 쪼개져 있다.

## Phase A — ko 앵커 생성

1. **불러오기** — 대상 책의 `book.ko.json` 전문(쇼츠까지 다루면 `shorts.ko.json`도)을 읽고, 그 책의 `images/`를 `**/*.{jpg,jpeg,png,webp}`로 훑는다. 기존 앵커가 있으면 앵커 없는 이미지만 새로 배치한다.
2. **시각 분석·품질 판정** — 이미지를 하나씩 열어 주요 피사체·배경·시대와 지리 단서·행동과 감정·구도를 한 문단으로 적고, 규격의 품질 기준으로 PASS/REJECT를 가린다. 50장 이상이면 10~15장 단위로 나눠 분석하고 결과를 JSON으로 모아 합친다. 서브에이전트 병렬 분석은 사용자가 위임을 지시했을 때만 한다.
3. **본문 매칭** — PASS 이미지만 대상이다.
   - 롱폼: 장면 묘사를 `summary`·`contextMain`·`quotePairs[].quote`·`quotePairs[].after`와 대조해 field(`summary`/`context`/`quote`)를 고르고, 이미지가 등장해야 할 문장의 맨 첫 단어(중복 우려 시 2단어)를 앵커로 뽑는다. 같은 field 안에서 본문 등장 순서대로 정렬한다.
   - 쇼츠: segment `text`와 대조해 segment 주제의 대표 장면 1장을 `seg.image`로, 문장 단위 교체 이미지를 `seg.imageChangeAt[]`(text 앵커 + `t: 0`)로 둔다. `t`는 `pnpm voice:align`이 다시 계산한다.
4. **시작 이미지 보장** — 책마다 summary·context 시작 이미지를 확인하고, 모자라면 규격의 「시작 이미지 보장」대로 승격하거나 수동 배치 목록에 올린다.
5. **ko 저장** — `book.ko.json`의 `images[]`(`{ file, field, text?, keyword? }`, field 안 본문 순서)와 `shorts.ko.json`의 `segments[].image`·`imageChangeAt[]`를 쓴다. 기존 앵커가 있었으면 diff를 보여 주고 승인을 받은 뒤 저장한다. 기존 앵커가 0건이면 바로 저장한다.

## Phase B — en 앵커 동기화

1. **롱폼** — `book.ko.json`의 `images[]`를 돌며 `file`·`field`·`keyword`를 그대로 옮기고 `text`는 아래 프롬프트로 en 앵커를 만든다. ko에 `text` 없는 항목이 있으면 데이터 오류로 경고한다.
2. **쇼츠** — `seg.image`는 같은 경로로 옮기고, `seg.imageChangeAt[]`은 `image`를 옮긴 뒤 `text`를 en 앵커로 바꾸고 `t: 0`으로 둔다.
3. **검증** — en 앵커가 en 본문에 `includes()`로 맞지 않으면 바로 다시 만든다(최대 2회). 그래도 실패하면 비우고 수동 보정 대상으로 보고한다.
4. **en 저장** — `book.en.json`·`shorts.en.json`에 쓴다.

en 앵커 프롬프트:

```
ko 필드({field}) 본문:
"{ko 본문}"

ko 앵커: "{ko 앵커 텍스트}"
→ 이 앵커는 "{ko 앵커가 포함된 문장}" 에서 시작되는 이미지 전환점이다.

en 필드({field}) 본문:
"{en 본문}"

위 ko 앵커 문장과 의미적으로 동일하게 대응하는 en 텍스트의 **문장 맨 첫부분(1~2단어)**을 답하라.
규칙:
- en 본문에 실제 존재하는 단어여야 한다.
- 이미지가 문장 중간에 바뀌는 것을 막기 위해, 반드시 번역된 새 문장의 맨 첫부분(1~2단어)을 선택한다 (관사 the/a, 전치사 of/in 등 문장 시작 단어라면 포함해도 무방).
- 해당 문장부터 이미지가 바뀌므로, 화면 전환 호흡에 맞는 정확한 시작 지점이어야 한다.
- 앵커 텍스트만 출력하라 (따옴표, 설명 없이)
```

## 보고

Phase A·B를 마치면 아래 형식으로 터미널에 보고한다.

```
=== Phase A: ko 앵커 생성 ===

[이미지 품질 분석]
PASS: 28장 / REJECT: 8장
탈락 사유:
  • rejected-a.png — 손가락 6개 아티팩트
  • rejected-b.png — 시대고증 실패 (현대 시계)
  • rejected-c.png — 중복: 더 나은 대안 존재
  ...

[롱폼 배치]
Book 1: 일리아스 (images: 7)
  summary:
    #1 trojan-war.jpg → "트로이" ⭐ summary 시작
  context:
    #3 reading.png → "알렉산더에게" ⭐ context 시작
    #4 sleeping.png → "스승"
  ...

[쇼츠 배치]
seg 3 (book-context):
  image: sleeping.png
  changeAt[0]: cavalry.png → "기병"
  changeAt[1]: chest.png → "보석함"

[SUMMARY/CONTEXT 시작 이미지 보장]
✔ Book 1: summary 1장, context 1장
⚠ Book 3: context 이미지 없음 → 수동 배치 필요

=== Phase B: en 앵커 동기화 ===

Book 1: The Iliad
  #1 trojan-war.jpg ko:"트로이" → en:"Trojan" ⭐ summary 시작
  ...

[en 앵커 실패]
⚠ Book 5 context #3: 재시도 2회 실패 → 수동 보정 필요

=== 요약 ===
총 이미지: 36장
PASS 배치: 28장
REJECT: 8장
ko 앵커 신규: 12장 / 수정: 0장
en 앵커 성공: 27장 / 실패: 1장
수동 조치 대상:
  • Book 3 context 이미지
  • Book 5 context #3 en 앵커
```

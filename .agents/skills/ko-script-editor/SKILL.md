---
name: ko-script-editor
description: Korean prose and script editing for Remotion scripts, narration, essays, and UI-facing Korean text. Use when the user asks to remove 번역투, 직역체, 평론투, 과장체, 무색무취한 문장, 저품질 모델 문체, or asks to improve Korean longform/shorts scripts, translations, or blog posts while preserving already-good passages. 용어 찾아 쓰기, 재진술 제거, 통독·채점 반복 다듬기, 고전 원문 번역도 맡는다.
---

# Ko Script Editor

## Overview

Edit Korean scripts by judgment, not quota. Preserve strong passages that already work; repair only sentences that are awkward, translated, inflated, unsupported, or colorless.

## Non-Negotiables

- Do not rewrite the whole artifact just because the user asked for "all text" cleanup.
- Do not set a target amount of change. Some books may need 3 lines; some may need full rebuilding.
- Do not flatten high-stakes material into safe, bland prose. Removing exaggeration is not the same as removing importance.
- Do not replace the user's polished writing with a model-like paraphrase.
- If a passage is already strong, say so and leave it alone.
- If a passage is strong but contains one bad phrase, keep the structure and repair only that phrase.
- Before editing files, show at least one representative diagnosis and get approval unless the user explicitly asks to apply changes immediately.

## Workflow

1. Read the target text in full before judging.
2. Mark each passage as `유지`, `부분 수정`, `재작성`, `삭제 검토`, or `사실 확인`.
3. For `유지`, explain briefly why changing it would hurt.
4. For `부분 수정`, name the exact words causing the problem and propose the smallest fix.
5. For `재작성`, keep the factual spine and rebuild the passage with concrete Korean sentences.
6. Ask the user to approve the diagnosis/tone before scaling to more passages.
7. Apply edits in small batches and validate structure after each batch.

**여러 편을 다듬거나 스스로 끝까지 다듬으라는 지시를 받으면** [`references/read-and-fix-loop.md`](references/read-and-fix-loop.md)를 먼저 읽고 그 순서로 돈다. 이미 있는 용어를 찾아 쓰는 법, 경계할 번역투 버릇, 채점과 멈춤 조건이 거기 있다. 새로 찾은 버릇도 그 문서에 더한다.

**외국어 원문을 우리말로 옮길 때는** [`references/translation.md`](references/translation.md)를 먼저 읽는다. 원문 판본, 옮기는 순서, 말투와 이름을 정하는 법이 거기 있다.

## Judgment Tags

- `유지`: Natural, specific, and doing real work. Do not touch.
- `부분 수정`: Good passage with local damage such as `~을 통해`, `~라는 점`, inflated nouns, or one awkward verb.
- `재작성`: The passage depends on abstraction, critic-speak, or vague emotional summary instead of facts and actions.
- `삭제 검토`: The sentence sounds impressive but adds no information.
- `사실 확인`: The sentence may be stylistically fine but the claim needs evidence.

## Korean Sentence Rules

Prefer sentences where a person or concrete actor does something:

- Good: `머스크는 이 책을 철학책으로 꼽았다.`
- Good: `그는 인터뷰에서 답보다 질문이 중요하다고 말했다.`
- Weak: `이 책은 머스크에게 태도를 심어 주었다.`
- Weak: `이 경험은 훗날 그의 사명으로 이어졌다.`

Avoid critic-speak unless it is truly necessary and immediately grounded:

- Avoid: `태도`, `본질`, `사명`, `서사`, `구조`, `전선`, `통찰`, `구원`, `시선`, `방식`, `무게`, `의미망`.
- Avoid as defaults: `~을 통해`, `~라는 점`, `~에 있어`, `~에 대한`, `~로 하여금`, `~하게 만든다`, `~로 이어진다`, `~을 보여준다`, `~을 드러낸다`, `~을 시사한다`.
- Avoid lazy abstract subjects: `이 책은`, `이 경험은`, `그 질문은`, `그 태도는` when the sentence can name the person and action.

These are not absolute bans. Keep them only when the sentence would become less accurate without them.

## Do Not Over-Correct

When the source has genuine weight, keep the weight. For example, if Musk himself treats a book as philosophy, do not reduce it to "a funny book that helped him relax." Remove cheap words like `구원` only if the replacement preserves the book's importance.

Before changing a strong sentence, ask:

- Is the sentence already natural Korean?
- Does it contain a concrete fact, image, or action?
- Would my replacement be more accurate, or merely more model-like?
- Am I lowering the stakes because the user said "과장체"?

## Remotion JSON Rules

For book-recommend longform files:

- Edit `meta.ko.json` and `books/*/book.ko.json` only when relevant.
- Do not edit `quotePairs[].quote` unless the user explicitly asks; treat quotes as source-like text.
- If `summaryParts` exists, keep `summaryParts.join('\n\n') === summary`.
- If `contextMainParts` exists, keep `contextMainParts.join('\n\n') === contextMain`.
- Some old files use `contextParts`; preserve it if present and keep it synced with `contextMain`.
- After changing text, check image anchor text still appears in the relevant body text.
- Preserve timing files unless the user asks for voice regeneration or timing work.

## Script

Use `scripts/audit_ko_script.cjs` only as a red-flag scanner, never as an edit plan.

```bash
node <skill>/scripts/audit_ko_script.cjs <target-json-or-directory>
```

Prefer passing exact target JSON files, such as `meta.ko.json` and `books/*/book.ko.json`. Do not scan a whole book folder unless image prompts and raw material notes are also in scope; they will produce noisy hits.

Treat hits as prompts for judgment:

- A hit in a polished sentence may be a false positive.
- A non-hit sentence may still be bad.
- Do not replace a hit mechanically. First decide `유지`, `부분 수정`, `재작성`, `삭제 검토`, or `사실 확인`.

## Output Format For Diagnosis

Use this before editing:

```markdown
| 구간 | 판정 | 이유 | 처리 |
|---|---|---|---|
| ... | 유지 | ... | 손대지 않음 |
```

Then show only high-signal examples:

```markdown
원문:
...

문제:
...

수정:
...
```

If the user rejects a word, add that word or pattern to the local avoid list for the current task and re-audit the previous sample.

# feelandnote 문서 체계

문서는 에이전트가 작업 중에 찾아 읽는 현재 규칙이다. 모든 작업에 항상 적용되는 규칙은 루트 [`AGENTS.md`](../AGENTS.md), 반복 작업의 실행 순서는 스킬, 영역의 현재 규격은 이 폴더가 쥔다. 작업할 영역의 허브 README만 열고, 모든 문서를 한꺼번에 읽지 않는다.

## 1. 무엇을 어디에 두나

| 내용 | 둘 곳 |
|---|---|
| 모든 작업에 항상 적용되는 규칙 | 루트 `AGENTS.md` |
| 반복 작업의 실행 순서·명령·헬퍼 | `.agents/skills/<이름>/SKILL.md`와 그 `scripts/` |
| 영역의 현재 규칙·데이터 계약·화면 규격 | [`project/`](project/README.md), [`games/`](games/README.md) |
| 끝이 있는 남은 일 | [`todo/`](todo/README.md) |
| 대상을 바꿔 반복하는 과제의 현재 도달점 | [`continuous/`](continuous/README.md) |
| 다른 프로젝트에도 그대로 쓰는 범용 지식 | [`resource/`](resource/README.md) — 저장소 경로·DB·인물·스크립트 이름을 쓰지 않는다. `project/`가 여기를 링크하고 반대로는 링크하지 않는다 |
| 값·임계값·허용 목록 | 코드 상수. 문서는 그 경로만 적는다 |
| 경위·날짜·실측 기록·사용자 발언 | 커밋 메시지. 문서에 두지 않는다. 단 `resource/`는 바뀌는 외부 사실의 확인 시점(`26.11.21 확인`)과 실측 표기를 사실 옆에 둔다 |
| 데이터와 작업 자료 | 문서 폴더에 두지 않는다. [데이터 원칙](project/data/README.md)을 따른다 |

## 2. 쓰는 법

- **현재 규칙만 쓴다.** 이유가 필요하면 규칙 뒤에 한 구절로 붙인다. 날짜·사례·「~가 있었다」는 커밋 메시지에 쓴다.
- **버린 방법은 담당 문서에 「○○는 쓰지 않는다 — 이유」 한 줄로 둔다.** 다시 제안되지 않게 하는 데 그 한 줄이면 된다.
- **사실 하나는 한 곳에만 둔다.** 다른 곳은 링크한다. 옮기면 원래 자리를 지운다. 허브 README는 문서 목록과 한 줄 책임만 둔다.
- **규격 문서에 실행 순서를 쓰지 않는다.** 실행 순서·명령은 스킬이 쥐고 문서는 규칙을 쥔다. 스킬이 없는 작업이면 문서 끝 「절차」 절 하나에 번호 목록으로 둔다.
- **코드·검사로 막을 수 있는 규칙은 코드에 둔다.** 문서에 한 줄을 더하는 것은 같은 실수가 두 번째 나왔고 코드로 막을 수 없을 때다.
- **참조는 링크와 앵커로 한다.** 「N항」「N절」로 가리키지 않는다. 번호는 바뀐다.

## 3. 수명

- 작업 문서(`todo/`·`continuous/`)는 목표·현재 상태·다음 착수점만 둔다. 처리 기록을 쌓지 않는다. 끝나면 지우고, 남길 규칙만 담당 규격으로 옮긴다.
- 완료 보고서·회차 스냅샷·조사 원장은 남기지 않는다.
- 문서를 옮기거나 지우면 허브 README·스킬·코드 주석의 경로를 같이 고친다.

## 4. 파일명

- 현역 규격은 `<영역>-<NN>-<이름>.md`다. 영역 접두사는 폴더를 가리키고, 두 자리 번호는 탐색기 정렬 겸 읽는 순서다. 한 문서를 나누면 `<영역>-<NN>-<순서2자리>-<이름>.md`로 원래 번호를 지킨다. 인물 문서는 `celeb-<도메인2자리>-<순서2자리>-<이름>.md`다.
- 실행 순서가 있는 묶음은 그 순서 번호를 쓴다(`writer/0-draft.md`~`7-translation.md`, `games/suikoden/01`~`08`).
- 작업 문서는 `todo-<NN>-`·`cont-<NN>-`(하위 폴더는 `todo-celeb-<NN>-`·`todo-img-<NN>-`)이고, 십의 자리로 도메인을 묶는다. 에이전트 문서는 `agent-<NN>-`이다.
- 폴더마다 `README.md`가 허브다. 파일명과 제목에 날짜를 넣지 않는다.

## 5. 검사

`pnpm check:docs`가 아래를 막는다. 오류 문구에 고치는 법이 붙어 있다. `--summary`는 파일별 위반 수를 보인다.

- 규격·허브·참고 문서의 날짜와 강조 상자(굵은 글씨·경고 기호로 여는 `>` 줄), 모든 문서의 경위 서술(누가 언제 지적했는지). 예문 인용(`> 원문`)과 참고 문서의 「날짜 + 기준·확인·실측」은 막지 않는다
- git이 무시하는 로컬 산출물(DB 조회 스냅샷 등)은 문서가 아니므로 검사하지 않는다
- 절 번호 인용
- 깨진 링크·앵커·문서 경로(문서·스킬·뿌리 파일 전체)
- 허브에 걸리지 않은 문서
- 분량: 규격 300줄, 작업 문서 80줄, 허브 70줄, `AGENTS.md` 200줄·20 KiB
- 아래 「코드가 읽는 문서」 표와 실제 코드의 어긋남

## 6. 코드가 읽는 문서

아래 문서는 코드가 제목이나 본문을 그대로 읽어 쓴다. 제목 글자와 절 구성을 바꾸기 전에 읽는 쪽 코드를 확인한다.

| 문서 | 읽는 쪽 |
|---|---|
| `project/celeb/celeb-00-01-pipeline.md` | `cohort-required-batch.mjs` — 경로를 발주문에 넣는다 |
| `project/celeb/celeb-01-01-profile-facts.md` | `bio-audit-contract.mjs`, `cohort-required-batch.mjs` — 룰북으로 첨부하거나 경로를 넣는다 |
| `project/celeb/celeb-01-02-profile-intro.md` | `codex-batch.mjs`, `cohort-required-batch.mjs`, `bio-audit-contract.mjs` — 「한 줄 정의(headline) 작성 가이드」 절을 잘라 쓰거나 룰북으로 첨부한다 |
| `project/celeb/celeb-01-03-title.md` | `agy-title-ko.mjs` — 룰북으로 첨부한다 |
| `project/celeb/celeb-02-01-content-research.md` | `reading-way-argon.mjs` — 전문을 모델에 보낸다 |
| `project/celeb/celeb-02-02-content-registration.md`, `project/celeb/celeb-02-05-figure-books.md`, `project/celeb/celeb-07-01-relations.md` | `cohort-required-batch.mjs` — 경로를 발주문에 넣는다 |
| `project/celeb/celeb-02-03-content-review.md` | `reading-way-argon.mjs`, `books-verify.mjs` — 전문을 모델에 보낸다 |
| `project/celeb/celeb-05-01-reading.md` | `readings.ts` — 「집필」 절을 잘라 쓰고 해시에 넣는다 |
| `project/celeb/celeb-05-02-reading-way.md` | `reading-way-argon.mjs` — `<!-- argon -->` 구간과 전문을 모델에 보낸다 |
| `project/apps/apps-01-web-bo.md` | `cohort-required-batch.mjs` — 세력 소속 절의 경로를 발주문에 넣는다 |
| `continuous/cont-22-celeb-tts-reading.md` | `reading-voice-batch.mjs` — 표시 구간 사이에 상태를 써넣는다 |

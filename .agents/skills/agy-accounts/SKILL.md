---
name: agy-accounts
description: agy(Antigravity CLI) 작업·배치 요청, 또는 agy 쿼터 소진·계정 전환이 필요할 때 적용한다. agm이 관리하는 구글 계정 풀의 쿼터를 확인하고 전환·자동 선택·토큰 갱신·계정 추가를 처리한다. "agy로", "제미니로 생성", "쿼터 다 씀", "Individual quota reached", "계정 바꿔", "다른 계정으로" 등에 호출한다.
---

# agy 다계정 풀 (agm)

agy는 구글 계정 OAuth 로그인으로 돈다. `agm`(github.com/shyim/agm)이 계정들의 토큰을 `~/.antigravity-agent/`에 AES-256으로 암호화해 두고, 어떤 계정을 agy에 적용할지 전환을 처리한다. 배치에서 계정을 순환할 때는 [agy-rotation.mjs](../agy-antigravity/scripts/agy-rotation.mjs)를 쓴다.

실행 파일은 PATH의 `agm`이다(실물 `%USERPROFILE%\go\bin\agm.exe`). agy 호출 절차·모델 선택·쿼터 소진 감지법은 `agy-antigravity` 스킬이 쥔다.

## 착수 확인

agy 작업·배치를 시작할 때 풀 상태를 먼저 본다.

```bash
agm list
```

- `STATUS`의 `cli` 태그 = agy에 적용된 계정
- `GEM-PRO`·`GEM-FLASH`·`CLAUDE` = 계정별 모델 잔여 쿼터(%)
- 쓸 모델의 쿼터가 얕으면 시작 전에 전환한다

## 전환 절차

쿼터 소진 신호는 agy 출력의 `Individual quota reached`다(배치에서는 타임아웃 + 최신 로그의 같은 문구 — 감지는 `agy-antigravity`가 쥔다). 신호가 나면:

```bash
# 자동 — 잔량 충분한 최적 계정으로 (확인 프롬프트를 echo y로 넘긴다)
echo y | agm auto-switch --min 40

# 지정 — 계정을 골라 바꾼다
agm switch <email> --target agy
```

- **`--target agy`를 붙인다.** 생략하면 기본값 `all`로 Antigravity IDE까지 같이 바뀐다. 배치는 CLI만 바꾸면 된다.
- **`auto-switch`에는 `--target`이 없어 항상 IDE까지 바꾼다.** 배치 중에는 `agm list`에서 계정을 골라 `agm switch <email> --target agy`로 바꾼다(26.11.18에 `auto-switch`로 IDE 계정이 함께 바뀌었다).
- `auto-switch`에 `--model gemini|claude`로 해당 모델 쿼터 기준을 고를 수 있다 — CLAUDE가 0%인 계정을 피할 때 쓴다.
- **전환은 다음 `agy` 프로세스부터 먹힌다.** 배치(`agy -p` 단발 호출)는 호출마다 새 프로세스라 전환 직후 이어 돌면 된다. 떠 있는 대화형 agy는 토큰을 메모리에 쥐고 있으니 재시작이 필요하다.
- 전환 뒤 `agm list`로 `cli` 태그가 옮겼는지 확인하고 같은 명령으로 재개한다.
- **`agm list`의 잔량은 실제 소진을 늦게 반영한다.** `auto-switch`가 방금 소진된 계정을 100%로 보고 다시 고를 수 있다. 전환 뒤 짧은 agy 호출 한 번으로 통하는지 확인하고, 같은 `Individual quota reached`가 나면 다음 계정을 `agm switch <email> --target agy`로 지정해 바꾼다.

## 풀 관리

- `STATUS`에 `token-exp`가 보이면 `agm validate` — 리프레시 토큰으로 일괄 갱신한다
- CLI 순환은 Hydrogen High를 쓰며 `sw/web-bo/.env`의 `AGY_PREFERRED_ACCOUNTS`를 우선한다. 소진 뒤 AGM에 등록된 무료 계정 중 Hydrogen High가 열려 있는 계정으로 이어 간다. `AGY_EXCLUDE_ACCOUNTS`에 든 계정과 Flash만 열려 있는 계정은 건너뛴다. 다른 AGY 호출이 진행 중이면 전환을 보류한다.
- 계정 추가는 `agm login` — 뜨는 OAuth URL을 해당 구글 계정으로 완료하면 `localhost:8888` 콜백으로 등록된다. 어사이드 볼트 자동입력 활용 등 절차 상세는 `%USERPROFILE%\.antigravity-agent\SETUP.md`가 쥔다
- 계정 추가의 OAuth 동의는 **그 계정이 이미 로그인돼 있는 브라우저 세션에서 계정을 고르는 방식**으로만 한다. 로그인 안 된 프로필에서 비밀번호를 자동 입력해 통과시키지 않는다. 26.11.18에 그렇게 등록한 울트라 계정은 한 시간 뒤 리프레시 토큰이 `invalid_grant`로 취소됐고, 재로그인에 본인 확인(보안문자)이 걸렸다. 보안문자는 사용자에게 넘긴다.
- **26.11.27: `ykj5598@gmail.com`을 풀에서 지웠다**(사용자 지시: 계정 목록에서 지우고 나머지 계정을 자유롭게 쓴다). `AGY_EXCLUDE_ACCOUNTS`에도 남아 있다.
- **26.11.18 12:40: `webcodur.us001@gmail.com`은 쓰지 않는다**(사용자 지시: 계정 오류). `agm list`에 `token-exp`로 찍힌다. `AGY_EXCLUDE_ACCOUNTS`에 넣었고 `agm switch`로 고르지 않는다. 사용자가 다시 쓰라고 할 때까지 그대로 둔다.
- `Eligibility check failed`나 휴대전화 QR·셀피 본인 인증이 필요한 CLI 계정은 해당 배치에서 건너뛴다.
- 26.11.18: 울트라(20x) 계정 `webcodur.us001@gmail.com`을 풀에 추가했다(사용자 지시: 자유롭게 쓴다). `agm switch webcodur.us001@gmail.com --target agy`로 적용하면 `agy models`에 Carbon·Argon·Hydrogen이 모두 나오고, `gemini-4-carbon-high` 단발 호출이 응답했다. 등록은 Aside 프로필 `u2`(이 계정이 로그인돼 있다)에서 `agm login` 주소를 열어 계정을 고르는 것으로 끝났다 — 비밀번호 입력은 없었다. `agm login`은 등록한 계정을 곧바로 CLI에 적용하니, 다른 계정으로 돌던 배치가 있으면 끝난 뒤에 등록한다.
- 26.11.10: 울트라 계정 `webcodur.tk001@gmail.com`을 풀에 추가했다. 이 계정을 `--target agy`로 적용하면 `agy models`에 `gemini-4-argon-{high,medium,low}`와 `gemini-4-carbon-{high,medium,low}`가 나온다(26.11.11: 다른 계정에서 「No capacity available」 503이 날 때 울트라 계정으로 바꾸자 바로 응답했다). Pro 계정 대부분은 CLI 목록에 Argon이 없다. 26.11.15 18시 재점검: CLI에서 Argon·Hydrogen이 열린 계정은 Ultra 외에 famebookorg·tlwns5598·bytebodybalance 셋뿐이고(둘은 주간 한도 소진), webcodur·webcodur1~7·whdmstnv·whdmstnv1~2·feelandnote·feelnnote는 웹에서 Argon이 열려도 CLI에는 3.8 Flash만 보인다. 26.11.15 전수 실측에서 CLI Argon이 열린 계정은 Ultra 외에 `tlwns5598`·`bytebodybalance`·`famebookorg`(26.11.15 `agm login`으로 풀에 추가)이고 나머지는 무료 등급이었다. 26.11.29부터 맥북 몫 계정은 없다. `topstarpicks*`도 다른 계정과 똑같이 쓴다(사용자 지시). Pro 계정의 CLI 한도는 주간 단위라 소진되면 약 7일 뒤(`Resets in 167h`)에 풀린다. Ultra 한도는 약 2시간 단위로 풀린다. CLI와 Gemini 웹채팅의 한도는 독립이다. CLI 풀을 다 확인했으면 로그인된 웹 프로필에서 이어 간다. 웹채팅 절차는 [독서 방식 룰북](../../../docs/project/celeb/celeb-05-02-reading-way.md)이 쥔다.

## 비밀 취급

- `~/.antigravity-agent/`의 `.mk`(복호화 키)+`cloud_accounts.db`(계정 DB)는 등록 계정 전권이다. 내용을 출력·복사·커밋하지 않는다
- 이관·유출 대응은 `docs/project/platform/platform-04-env-vars.md`가 쥔다

## 형제 스킬

| 스킬 | 역할 |
|---|---|
| `agy-antigravity` | agy 호출법·모델 선택·쿼터 소진 감지 — 전환 신호의 원천 |
| `agy-accounts` | 계정 풀 확인·전환·추가 — 이 문서 |

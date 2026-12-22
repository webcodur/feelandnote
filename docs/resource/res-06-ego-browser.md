# ego 브라우저 — 크롬 프로필을 갈아타며 부리기

ego lite는 에이전트가 조종하도록 만든 Chromium 브라우저다. 사용자의 크롬 프로필을 **가져와(import)** 로그인 상태 그대로 쓰고, 스크립트는 `ego-browser nodejs`로 모델을 거치지 않고 결정적으로 돈다. API의 원천은 설치된 판이 내주는 `ego-browser skill` 출력이다(판이 바뀌면 다시 읽는다). 이 문서는 그 위에서 실측으로 얻은 운용법만 적는다. 다른 도구와 견주어 고르는 기준은 [허브](res-04-browser-chat-automation.md#2-도구-고르기), 서비스별 화면·한도는 [LLM 웹챗](res-08-llm-webchat.md)이 쥔다.

## 1. 언제 쓰나

- **로그인된 크롬 프로필을 스크립트로 부려야 할 때.** 크롬 실사용 프로필은 136판부터 원격 디버깅(CDP) 조종이 막혔다. ego가 그 프로필을 가져와 대신 조종한다.
- **여러 계정을 차례로 갈아타며 같은 일을 시킬 때.** 프로필마다 다른 계정이 로그인돼 있으니, 작업 공간만 바꾸면 로그아웃·로그인 없이 계정이 바뀐다.
- 로컬 파일을 첨부하고 결과 파일을 아무 경로에나 저장해야 할 때(Aside는 세션 폴더 안만 된다).

## 2. 실행

```bash
ego-browser nodejs <<'EOF'
const task = await taskSpace("작업 이름");
const page = task.page("p1");
await page.goto("https://example.com");
console.log(await page.snapshot());
EOF
```

- PowerShell에는 heredoc이 없다. UTF-8 `.mjs` 파일을 쓰고 `ego-browser nodejs -e "await import('file:///C:/…/round-01.mjs')"`로 부른다. 한글은 파일 안에만 둔다. 회차마다 새 파일을 쓴다(앞 파일을 고치면 지난 단계가 다시 돈다).
- 스크립트는 Node(ESM)에서 돈다. `window`·`document`는 `page.evaluate()` 안에서만 쓴다. 셸의 작업 폴더와 환경 변수를 물려받지 않으니 경로는 절대경로로, 입력값은 스크립트에 직접 적는다. Windows 경로도 슬래시로 쓴다.
- Playwright가 아니다. 목록에 없는 메서드(`locator()`·`getByRole()`·`context()`)를 짐작해 쓰지 않는다. 시그니처는 `help("page.click")`처럼 묻는다.
- 출력 끝에 `[ego-browser:notice]`가 나오면 일을 마치고 사용자 승인을 받아 `ego-browser upgrade`, 그 뒤 `ego-browser skill`을 다시 읽는다.

## 3. 프로필 — 크롬에서 가져온 사본

- `await profiles()` → `[{ id, name, isDefault }]`. **`id`는 ego 쪽 번호라 크롬의 프로필 폴더 번호와 다르다.** 실측: 크롬 「Profile 52」(이름 w4) = ego 「Profile 16」(이름 w4). 두 쪽을 맞출 때는 이름으로 맞춘다.
- 크롬 쪽 목록과 계정은 `ego-browser import list`로 본다(JSON: 폴더명·표시 이름·이메일). 가져오기는 `ego-browser import --browser chrome --profile "<크롬 폴더명>"`.
- **가져온 것은 그 시점의 사본이다.** 그 뒤 크롬에서 로그인하거나 새 프로필을 만들어도 ego에는 반영되지 않는다. 새 프로필은 다시 가져온다. ego 쪽에서 풀린 로그인은 ego 안에서 다시 로그인한다.
- `--clear-existing-profiles`는 기존 ego 프로필을 기본 프로필까지 전부 지운다. 사용자 지시 없이 쓰지 않는다.
- 무료 그림 생성 계정 풀은 영상 저장소가 쥔다. ChatGPT는 `shorts/gpt-profiles.json`, Gemini는 `shorts/gem-profiles.json`이다. 그림 전용 구글 계정 weba~webe(webcodura~webcodure@gmail.com)는 ego 「Profile 27」~「Profile 31」이고, 두 풀에 모두 들어 있다(webd는 Gemini 입력창이 뜨지 않아 Gemini 풀에서, webe는 로그인 확인 창 때문에 Suno 풀에서 뺐다).
- 한 프로필의 쿠키·캐시는 사용자 탭과 그 프로필의 모든 작업 공간이 함께 쓴다. 쿠키·저장소를 지우기 전에는 ego 스킬의 `references/clearing-state.md`를 읽는다. `Network.clearBrowserCookies`·`Network.clearBrowserCache`·`Storage.clearCookies`(범위 없이)는 **프로필 전체**를 지우고 되돌릴 수 없다. 한 사이트만 지울 때는 `Storage.clearDataForOrigin`.

## 4. 작업 공간(TaskSpace)

- `taskSpace(이름, { profileId })` — **`profileId`는 공간을 처음 만들 때만 먹는다.** 같은 이름의 공간이 이미 있으면 처음 만든 프로필로 그대로 열린다. 그래서 공간 이름에 프로필 id를 붙인다(`"<작업> Profile 16"`).
- 이어서 쓸 때는 이름으로 찾고 소유 상태에 따라 연다.

  ```js
  const entry = (await listTaskSpaces()).find((s) => s.name === name);
  const task = !entry ? await taskSpace(name, { profileId })
    : entry.ownership === "user" ? await claimTaskSpace(entry.id)
    : entry.ownership === "agentDelegatedToUser" ? await takeOverTaskSpace(entry.id)
    : await taskSpace(entry.id);
  const page = (await task.pages())[0] ?? (await task.adopt((await task.tabs())[0].page));
  ```

- 끝나면 `await task.finish({ keep: [] })`. 프로필을 바꿀 때는 앞 공간을 닫고 다음 공간을 연다. 남겨 둘 결과 화면이 있을 때만 `keep`에 넣는다.
- **공간은 성공·실패와 상관없이 닫는다(`finally`).** 사용자는 ego를 쓰지 않으므로 사용자 소유로 넘어간 공간은 쓰레기다. 탭만 닫고 끝내거나, 공간 목록을 비워(`listTaskSpaces: async () => []`) 매번 새 공간을 만들지 않는다. 「나가기」 확인이 걸린 글쓰기 탭은 확인을 끄고 닫는다. 견본은 `D:/feelandnote/blog-assets/naver-econ/tools/ego-close.mjs`의 `closeSpace`·`withClosedSpaces`다.
- 멈춘 화면을 새 공간으로 풀지 않는다. 같은 공간 안에서 복구하고, 안 되면 멈춘다(프로필을 바꾸려고 새 공간을 여는 것과 다르다).
- 비밀번호·CAPTCHA·2단계 인증처럼 사람이 할 일은 `await task.handOff()` 뒤 그 회차를 끝내고 사용자에게 알린다. 사용자가 마치면 `takeOverTaskSpace(id)`로 잇는다.

## 5. 페이지 다루기 — 주의할 점

- `page.url()`은 Promise다. `await` 없이 정규식에 넣으면 늘 실패한다(실측 버그).
- `page.evaluate(fn, arg)`는 직렬화 가능한 인자 하나만 받고 시간 초과 옵션이 없다. 오래 걸리는 일은 나눠 부른다.
- `page.waitForFunction(fn, arg, { timeout })`은 술어의 값이 아니라 `true`를 돌려준다. 인자가 없으면 `undefined`를 자리에 넣는다.
- 선택자는 정확히 하나만 맞아야 한다(스냅샷 ref `@21`, `text=…`, `loc=css:…`, 일반 CSS). 여러 개가 맞으면 실패한다 — 그럴 때는 `page.evaluate()` 안에서 골라 누른다.
- `page.setInputFiles(선택자, ["C:/…/a.jpg"])`는 **로컬 절대경로를 바로 받는다.**
- `page.fetch(url, { saveAs: "C:/…/out.jpg" })`는 그 페이지의 쿠키로 받아 파일로 저장한다. 생성 이미지 원본 회수에 쓴다. 상대 주소(`/api/auth/session`)는 그 페이지 오리진 기준이다.
- 다운로드는 `page.waitForEvent("download")`를 먼저 걸고 누른 뒤 같은 스크립트에서 `download.saveAs(절대경로)`.
- 스크린샷은 `page.screenshot({ path: "C:/…/x.png" })`(절대경로). 15초쯤 걸려 실패하면 한 번만 다시 한다.
- 스냅샷은 지금 보이는 영역만이다. 아래쪽은 `page.snapshot({ scope: "full_page" })`.

## 6. 프로필을 갈아타며 LLM 웹챗 부르기

ego의 쓸모가 가장 큰 곳이다. 프로필마다 다른 서비스 계정이 로그인돼 있으면, 한도에 걸린 계정을 두고 다음 프로필로 넘어가 같은 일을 잇는다.

```js
const POOL = ["Profile 16", "Profile 17", "Profile 18"]; // 쓸 순서(유료 계정을 앞에)
for (const profileId of POOL) {
  // 상태 파일에서 24시간 안에 한도·로그아웃이 난 프로필은 건너뛴다
  const task = await taskSpace(`chat job ${profileId}`, { profileId });
  const page = (await task.pages())[0] ?? (await task.adopt((await task.tabs())[0].page));
  await page.goto("https://chatgpt.com/", { timeout: 60000 });
  const s = await page.fetch("/api/auth/session", { timeout: 20000 });
  let who = ""; try { const j = JSON.parse(s.body); who = j.user?.id || j.user?.email || ""; } catch {}
  if (!who || /\/auth\/login/.test(await page.url())) { /* 상태 파일에 「로그인 안 됨」 */ await task.finish({ keep: [] }); continue; }
  // … 새 대화에서 보내고 받는다. 한도 문구가 뜨면 상태 파일에 적고 다음 프로필로 넘어가 같은 일을 다시 한다
  await task.finish({ keep: [] });
}
```

- **한 프로필은 한 탭에서만 쓴다.** 같은 프로필을 두 탭(두 세션)이 쓰면 입력창 임시 저장 글이 다른 탭으로 섞여 들어온다(26.11.20 확인). 병렬은 프로필을 나눠 갖고, 보내기 직전에 입력창 글을 대조한다.
- **로그인 확인은 보내기 전에 한다.** 같은 날 쓰지 않던 프로필도 로그인이 풀려 있곤 하다. 판정 기준은 서비스마다 다르다 — ChatGPT는 [res-08](res-08-llm-webchat.md#41-화면-261121-기준)의 `/api/auth/session`.
- **풀린 로그인은 이미 로그인된 구글 계정을 고르는 것까지 에이전트가 한다.** 로그인 화면의 「Google로 계속하기」 → 그 프로필에 로그인된 구글 계정 선택. 비밀번호를 물으면 멈추고 사용자에게 넘긴다.
- **넘길 사유를 셋으로 나눈다.** 한도 문구, 로그인 안 됨·대화를 못 엶, 첨부가 안 붙음 — 이 셋은 다음 프로필로 넘겨 같은 장면을 다시 한다. 그 밖의 실패(거절, 시간 초과)는 그 일만 실패로 남기고 넘기지 않는다.
- **상태 파일을 둔다.** `{ "Profile 16": { at, why } }`로 적고 24시간 건너뛴다. 여러 세션이 같은 프로필 풀을 쓰면 쓰기 전에 예약을 적고 서로 알린다. 사유 문구를 그대로 남기면 다음 판단(재설정 시각, 첨부 한도 여부)이 쉽다.
- 서비스 쪽 계정 정리(예: ChatGPT 첨부 한도를 풀려고 라이브러리·채팅을 비우기)는 [res-08](res-08-llm-webchat.md#44-계정-데이터-비우기--파일-첨부-한도-해제-261121-실측)을 따른다.

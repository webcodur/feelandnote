---
name: aside-browser
description: 로그인된 Aside 프로필을 aside CLI로 제어한다. puppeteer·CDP·curl이 Akamai 등 봇 차단으로 403(Access Denied)을 받는 사이트의 페이지 열람·DOM 추출·스크린샷, 로그인 화면 조작, Gemini 계정별 병렬 호출에 쓴다. "어사이드", "aside", "403 차단", "Access Denied 우회", "실제 브라우저로 열어", "쿠팡 상품 긁어" 요청에 적용한다.
---

# Aside 브라우저 제어

Aside는 사용자 계정으로 로그인된 실제 브라우저다. 도구 공통 운용법은 [res-05 Aside](../../../docs/resource/res-05-aside-browser.md), 다른 도구(ego·Chrome 확장)와 고르는 기준은 [브라우저 허브](../../../docs/resource/res-04-browser-chat-automation.md#2-도구-고르기), 서비스별 화면·한도는 [res-08 LLM 웹챗](../../../docs/resource/res-08-llm-webchat.md)이 쥔다. 이 스킬은 이 저장소의 계정 배치·헬퍼·레시피만 쥔다. CDP로 제어되는 puppeteer와 달리 봇 탐지를 통과한다 — `www.coupang.com` 검색·상품 상세가 puppeteer에서는 전부 403이지만 Aside에서는 정상 열리는 것을 확인했다.

작업 창을 열거나 사용자에게 로그인·CAPTCHA 직접 조작을 안내하기 전에 [Aside 제어 창과 사용자 창](../../../docs/resource/res-05-aside-browser.md#3-제어-창과-사용자-창)의 창 분리·정리, 접근 제한, 로그인 공유 확인 규칙을 따른다.

## 전제

- Aside 앱이 실행 중이어야 한다. 확인: `aside account status` → `signed in`과 프로필이 보이면 정상.
- 꺼져 있으면 `"C:\Program Files\Aside\Application\Aside.exe"`를 실행하고 몇 초 뒤 재확인한다.
- `profile is not connected to the daemon` 오류가 나면 앱에서 프로필 창을 한 번 연 뒤 재시도한다.
- CLI 경로: `C:\Users\webco\AppData\Local\Aside\CLI\current\aside.exe`. PATH에 없을 수 있으니 절대 경로로 부른다.
- **Aside에는 계정(브라우저 프로필)이 여럿이다. 로그인 문제를 풀기 전에 `aside account list`부터 본다.** 프로필마다 구글 로그인 묶음이 따로다. `aside account status`는 기본 계정 하나만 보여 주므로 이것만 보고 판단하지 않는다. 필요한 구글 계정이 로그인된 프로필을 찾아 `aside repl --account <id>`로 고른다.
  - 26.09.28 기준: `u0` = Profile 0(구글 `webcodur@gmail.com` 로그인, Search Console 도메인 속성 권한), `u1` = Profile 1(기본, 구글 계정 여러 개), `u2` = Profile 2.
  - 기본 프로필에서 권한 계정이 안 보인다고 구글 전체 로그아웃·재로그인으로 풀지 않는다. 26.09.28에 이 확인을 건너뛰고 Profile 1의 구글 계정 10개를 전부 로그아웃했다가, 이미 로그인된 `u0`를 뒤늦게 찾았다.
  - 구글 계정 목록은 `googleAccounts.list()`(google-accounts 스킬)로 본다. 이 값도 `--account`로 고른 프로필 기준이다.
  - 26.11.18: `u2`(Profile 2)에 `webcodur.us001@gmail.com`(Gemini Ultra 20x)이 로그인돼 있다. 같은 프로필에 `webcodur.tk001@gmail.com`도 있다. 구글 계정 목록은 `https://accounts.google.com/SignOutOptions`를 열어 본문의 주소를 읽으면 프로필별로 바로 나온다. `aside repl`은 `return` 값을 찍지 않으니 결과는 `console.log`로 낸다.
  - 26.11.09: `u0`의 9번에 `webcodur.tk001@gmail.com`(Gemini Ultra)을 추가했다. Argon 풀 표기는 `u0:9`다. Ultra 배지도 Pro와 같이 Argon 러너의 구독 확인을 통과한다. 26.11.11부터 Ultra 계정은 모드 메뉴에 Carbon이 있어 러너가 Carbon High를 고른다. 이름이 비슷한 8번 `webcotk001@gmail.com`은 별개 계정이다.

## 로컬 개발 화면 확인에도 1순위다

`localhost:3001` 백오피스처럼 로그인 뒤에 있는 로컬 화면도 Aside의 세션으로 바로 열린다(26.09.18 실측). Chrome 확장은 연결이 끊겨 있기 일쑤이므로, 화면을 봐야 하면 Aside부터 연다.

- `page.waitForTimeout`·`page.setViewportSize`는 없다. 대기는 `sleep(ms)`, 뷰포트는 기본 1440×900을 그대로 쓴다.
- **이동 직후 첫 `page.screenshot`은 CDP 타임아웃이 잦다.** `bringToFront()` → `sleep(1500)` 뒤 다시 찍으면 된다. 재시도 루프를 스크립트 안에 넣는다.
- 스크린샷 타임아웃이 연달아 나면 Aside 데몬이 내려갈 수 있다(`Aside isn't running`). `Start-Process "C:\Program Files\Aside\Application\Aside.exe"`로 다시 띄우고 `aside account status`로 확인한다.
- 다 보고 나면 `for (const t of [...tabs]) await closeTab(t)`로 연 탭을 닫는다.
- 프로세스를 강제 종료해 남은 탭은 다른 세션에서 `attachBrowserTab`→`closeTab`으로 닫히지 않는다. `aside --account <id> session list`에서 그 실행이 만든 `ephemeral  Aside CLI REPL` 세션을 찾아 `session delete <id>`로 지우면 그 세션의 탭이 함께 닫힌다. 다른 작업의 세션은 지우지 않는다.

## 실행 — repl만 쓴다

`aside repl "<JS>"`는 모델을 거치지 않고 브라우저에서 JS를 직접 실행한다 — **무료·결정적**. `aside exec`(자연어 위임)와 `mcp__aside__exec`는 Aside 에이전트의 모델 크레딧을 소모하므로 에이전트가 쓰지 않는다 — 무조건 repl(`aside repl` CLI 또는 `mcp__aside__repl`)로 제어한다. MCP repl 세션이 `Lifetime not alive`로 죽으면 CLI repl로 전환하고, `listBrowserTabs()`→`attachBrowserTab(targetId)`로 열린 탭에 이어 붙는다.

- 한 번의 `aside repl` 호출은 새 세션이다. 탭 오픈부터 데이터 추출까지 한 호출 안에 넣는다 — 이전 호출의 `tabs`는 이어지지 않는다. 타임아웃 120초.
- 전역 함수: `openTab(url)`, `snapshot(page, {interactive})`, `sleep(ms)`, `page.evaluate()`, `page.screenshot()`, `listBrowserTabs()`, `attachActiveBrowserTab()`. `page.waitForTimeout`은 없다 — 전역 `sleep`을 쓴다.
- 페이지 읽기는 `snapshot()`이 기본이고, 셀렉터를 아는 경우 `page.evaluate()`로 직접 뽑는다. 전체 API는 `aside guide repl`을 본다.
- CLI 호출은 마지막 식의 값을 출력하지 않는다. 읽은 값은 `console.log()`로 내보낸다. `page`는 전역 활성 탭이라 `openTab()`이 돌려준 핸들을 변수로 받아 쓰고, 다 읽으면 `closeTab()`으로 닫는다. 응답 없는 사이트에서 호출이 끝나지 않을 수 있으므로 셸에서 `timeout 100 aside repl …`처럼 상한을 건다.
- MCP로도 노출돼 있다(`mcp__aside__repl` 등). MCP 호출은 세션 간 REPL 스코프가 유지된다.

## 쿠팡 레시피 (검증됨)

```bash
# 검색 → 상품 ID·이름·가격
aside repl "const p = await openTab('https://www.coupang.com/np/search?q=' + encodeURIComponent('검색어') + '&channel=user'); await sleep(4000); const items = await p.evaluate(() => { const s=new Set(),o=[]; document.querySelectorAll('a[href*=\"/vp/products/\"]').forEach(a=>{const id=a.href.match(/products\\/(\\d+)/)?.[1]; if(!id||s.has(id))return; s.add(id); o.push({id, text:a.textContent.replace(/\\s+/g,' ').trim().slice(0,80)})}); return o.slice(0,10) }); console.log(JSON.stringify(items,null,1))"

# 상세 → 제목·가격·품절·og 메타
aside repl "const p = await openTab('https://www.coupang.com/vp/products/<ID>'); await sleep(3000); const i = await p.evaluate(() => ({ title: document.querySelector('h1.prod-title')?.textContent?.trim(), price: document.querySelector('.total-price strong')?.textContent?.trim(), ogTitle: document.querySelector('meta[property=\"og:title\"]')?.content, ogImage: document.querySelector('meta[property=\"og:image\"]')?.content, head: document.body.innerText.slice(0,400) })); console.log(JSON.stringify(i,null,1))"
```

- `li.search-product` 등 옛 검색 DOM 셀렉터는 현재 안 맞는다 — `a[href*="/vp/products/"]`로 잡는다.
- 품절 상품은 `.total-price strong`이 없다 — `body.innerText`의 가격·`일시품절` 문구로 판정한다.
- 판매 종료 상품은 정상 페이지로 열리되 "상품을 찾을 수 없습니다" 본문이 뜬다 — 차단과 구분한다.
- 도서 제휴 링크 선정 판정은 `../coupang-book-affiliate/SKILL.md`를 따른다. 이 스킬은 화면 접근 수단만 제공한다.

## ChatGPT·Grok 웹 이미지 생성

인물 이미지의 발주·검수 기준은 [대표 사진 룰북](../../../docs/project/celeb/celeb-08-02-hero-photo.md), 같은 생성 원본을 자르는 아바타 경로는 [아바타 룰북](../../../docs/project/celeb/celeb-08-01-avatar.md#6-대표-사진에서-잘라내기)을 따른다. 스튜디오 발주 전에는 룰북의 「기존 초상화의 스튜디오 사진 확장」을 읽고, 참조에서 유지할 신원 특징과 촬영에 맞게 교정할 표정·시선·방향을 구분한다.

- **인물이 바뀌면 반드시 새 Chat 대화를 시작한다.** 브라우저 작업 탭(최대 세 개)과 제어 연결은 재사용해도, 서로 다른 인물의 대화는 이어 쓰지 않는다. 참조·발주문을 첨부하기 전에 이전 인물의 메시지와 첨부가 없는 새 대화인지 확인한다. 같은 인물의 교정·회수·재개는 해당 인물의 대화에서 이어가며, 인물별 대화 URL을 기록해 재연결한다. `listBrowserTabs()`로 진행 중인 작업을 먼저 확인하고, 작업이 끝나면 자신이 연 탭만 `closeTab()`으로 닫는다.
- **같은 계정의 두 작업자는 별도 `AsideClient`·MCP 연결로 병렬 제어할 수 있다.** 두 연결의 REPL 변수와 `pwd`는 분리된다. 각 작업자는 자기 탭의 `targetId`·Page 핸들·세션 폴더를 보유하고 그 핸들로 첨부·전송·회수한다. 활성 탭을 따라 붙거나 공용 `page`를 다른 작업자에게 넘기지 않는다. 반복 제어·대기는 스크립트로 처리한다. 두 채팅의 동시 요청·원본 회수까지 검증됐으며, 더 많은 동시 작업 수로 일반화하지 않는다.
- **ChatGPT는 Chat 모드에서 얼굴 참조와 인물별 발주문 파일을 함께 첨부한다.** 실제 REPL `pwd` 아래에 파일을 준비한다. 이동 직후에는 `snapshot()`으로 입력창과 모드가 준비됐는지 확인한다. 모드 전환과 첨부를 같은 호출에서 하면 첨부가 반영되지 않을 수 있으므로 Chat 모드 선택 뒤 다음 호출에서 첨부한다. `setInputFiles()`에 여러 파일을 넘겨도 첫 파일만 붙는 경우가 있으므로 빠진 파일은 별도 호출로 추가한다. 참조 이미지와 발주문 파일이 실제 첨부 칩으로 나타나고 처리 완료·전송 버튼 활성화가 확인되면 보낸다. 이미지 뷰어를 닫은 뒤 입력창이 다시 붙을 수 있으므로 편집 지시 입력은 다음 호출에서 한다.
- 첨부 발주문의 구도·시선이 결과에 반영되지 않으면, 전송 문장에도 해당 원 발주 조건을 짧게 반복한다. 새로운 연출 조건을 덧붙이지 않는다.
- **대기와 재개는 실제 대화 상태로 판단한다.** 진행률이나 생성 중 표시의 소멸만으로 완료로 세지 않는다. `snapshot(page, {selector: 'main'})`으로 채팅 본문을 읽으면 긴 사이드바를 반복해서 읽지 않아도 된다. 스냅샷 문자열을 잘라 읽지 않는다. 파일 회수 오류는 같은 대화에서 해결하며 재생성 사유로 삼지 않는다.
- **ChatGPT가 후보 두 장을 내면 둘 다 검수하고 선택한 원본을 회수한다.** 응답의 이미지 버튼 번호와 뷰어의 이미지 번호는 편집 응답에서 다를 수 있다. 여러 뷰어가 DOM에 남기도 하므로 현재 선택한 후보를 화면과 대조하고, 마지막으로 열린 해당 뷰어 이미지의 `alt`, `complete`, `naturalWidth`, `naturalHeight`를 확인한다.
- **다운로드 파일의 이름만으로 인물을 확정하지 않는다.** 여러 ChatGPT 탭에서 다운로드 이벤트가 다른 탭의 파일을 반환한 사례가 있다. 병렬 회수에서는 선택한 뷰어 원본과 다운로드 파일을 디코딩한 픽셀 해시로 대조한다. 이 경우 선택한 뷰어의 로드된 `blob:` 이미지를 `page.evaluate()` 안에서 원래 `naturalWidth`·`naturalHeight` 크기의 canvas에 그려 `toDataURL('image/png')`로 회수한다. Base64는 REPL의 `fs.writeFile()`로 `pwd` 아래에 저장하고, 얼굴을 참조와 대조한다. 화면 캡처나 썸네일을 생성 원본 대신 쓰지 않는다.
- **Grok 원본 회수는 이미지 출처에 맞춘다.** 외부 이미지 URL은 canvas가 오염될 수 있고, 페이지 내부 `fetch`나 다운로드가 성공처럼 보여도 0바이트 파일이 남을 수 있다. 실제 열린 뷰어에서 확인한 `assets.grok.com` 원본 URL을 Aside REPL 전역의 쿠키가 유지되는 `fetch(url)`로 받아 `fs.writeFile()`로 저장한다. `page.evaluate()` 내부의 `fetch`와 구분한다. HTTP 성공·이미지 MIME·실제 바이트 수·이미지 디코딩과 픽셀 크기를 확인하고, JPEG 등 실제 형식에 맞춰 확장자를 정한다.

## Gemini 계정별 병렬 호출

계정별 동시 생성의 확인 범위와 한도 처리는 [LLM 웹챗의 Gemini 병렬 운용](../../../docs/resource/res-08-llm-webchat.md#6-gemini-계정별-병렬-운용)을 따른다. `aside account list`로 브라우저 프로필을 확인하고, 각 프로필의 `googleAccounts.list()`로 Google 계정 번호를 확인한다. **Aside의 `uN`은 브라우저 프로필이고, Gemini 주소의 `/u/<accountId>/`는 그 프로필 안의 Google 계정 번호다.** `new AsideClient({account:'uN'})`를 작업마다 따로 만들고 `https://gemini.google.com/u/<accountId>/app?hl=ko`를 자기 연결에서 연 뒤, 화면의 실제 로그인 계정을 대조한다.

같은 프로필의 다른 Google 계정도 서로 다른 연결·탭으로 운용할 수 있다. Page 핸들과 실제 `pwd` 아래의 첨부·다운로드 파일을 연결별로 보유한다. 계정 전환으로 연결을 바꿀 때는 새 `pwd`를 다시 받아 입력 파일 위치도 바꾼다. Google 계정 번호는 프로필별로 확인하며 다른 프로필에 그대로 적용하지 않는다.

`AsideClient.callRepl()`은 연결 하나 안의 호출을 직렬 처리한다. 두 작업을 병렬로 돌리려면 각각 별도 client를 만들고, 각 연결 안에서는 탭 열기 → 입력 → 전송 → 회수 순서를 지킨다. 같은 client의 호출을 `Promise.all()`로 묶는 것만으로는 병렬 제어가 되지 않는다.

## 주의

웹 모델에 작업을 맡기는 디지털 노마드는 사용자가 지시한 모델·계정·로그인 승인 범위에서 실행한다. 룰북과 입력은 파일로 첨부하고, 결과는 웹이 만든 다운로드 파일로 받아 로컬 검사기에 넘긴다. 긴 결과를 작업자 대화에 복사하지 않고 파일 경로·크기·해시·검사 오류만 보고한다.

반복 작업은 `aside mcp`의 `repl`이나 대화형 `aside repl` 연결을 유지한다. 단발 `aside repl "..."`이 끝나면 새로 연 탭도 사라지므로 긴 생성 작업에 쓰지 않는다. `fs`는 프로젝트·세션 밖의 파일을 거부할 수 있다. 호스트에서 전달 파일을 실제 `pwd`의 세션 폴더로 복사한 뒤 `setInputFiles()`로 첨부하고, 결과는 `waitForEvent('download')`와 `download.saveAs()`로 같은 세션 폴더에 저장하여 호스트가 회수한다. 웹 Claude Sonnet에서 JSON 파일 배송을 실제 확인했다. Artifact 뷰어에는 결과 전체가 노출되므로 대기 중에는 상태만 읽고 완료 뒤에도 채팅 feed·다운로드 버튼으로 범위를 좁힌다.

호출은 [`scripts/aside-client.mjs`](scripts/aside-client.mjs)의 `AsideClient`를 재사용한다. 생성자가 초기화하므로 `await client.ready`로 준비를 기다리고 `initialize()`를 다시 호출하지 않는다. 계정·연결을 바꿀 때는 호출 헬퍼도 새 client에 연결하고 전달 파일 경로를 새 REPL `pwd`에 맞춘다. 파일 첨부·대화 재개·다운로드는 [`scripts/browser-helpers.mjs`](scripts/browser-helpers.mjs), 사용자가 맡긴 계정 전환·가입은 [`scripts/auth.mjs`](scripts/auth.mjs)가 쥔다. 로그인된 구글 계정을 먼저 선택하고 Claude만 로그아웃한다. 비밀값은 로컬 메모리에서만 읽으며 보고에는 계정 번호와 성공·보류만 남긴다. 결과 파일의 신원·현재 입력 해시·실제 모델과 원문 근거 검사는 작업별 검사기가 수행한다.

**`download.saveAs()`는 복사이며 기본 다운로드 파일을 옮기지 않는다.** `download.path()`로 실제 다운로드 경로를 받고, 현재 화면 응답과 회수 파일의 일치 및 별도 작업 파일의 보존을 확인한 뒤 [`removeVerifiedDownloadCopy`](scripts/download-cleanup.mjs)로 기본 다운로드 사본을 정리한다. 이 함수는 정확한 파일 경로·별도 보존본의 동일 해시를 확인하고 Windows의 `Remove-Item -LiteralPath`로 그 파일만 지운다. 폴더 전체나 파일명 패턴으로 사용자 다운로드를 정리하지 않는다. 불일치 응답은 다른 탭의 파일일 수 있으므로 현재 작업의 원본으로 확정해 지우지 않는다.

- 사용자의 실제 프로필·로그인 세션을 쓴다. 기본은 조회·추출이며, 웹 모델에 작업 전달·계정 전환·로그인·가입 승인은 사용자가 명시적으로 맡긴 범위에서 실행한다. 주문·결제·유료 구독은 별도 명시 지시가 필요하다.

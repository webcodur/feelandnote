# 독서 방식 — 도구

[독서 방식](celeb-05-02-reading-way.md)의 실행자 처리를 돌리는 저장소 실행점이다. 판단 기준은 그 문서가 쥐고, 이 문서는 어느 도구를 어떤 순서로 부르는지만 다룬다. 현재 재개 지점과 미확정 책 후보는 [지속 과제](../../continuous/cont-11-celeb-reading-way.md)에 있다. 아래 도구는 저장소에 있는 실행점이며, 이 문서와 저장소 도구만으로 이어 갈 수 있다. export 함수를 직접 호출하는 임시 파일은 자기 작업 폴더에 두고 `sw/web-bo/.env`를 로드해 실행한다. Windows 절대경로의 모듈은 `pathToFileURL()`로 import한다.

## 웹채팅 경로

저장소 루트에서 [reading-way-web](../../../scripts/browser/reading-way-web/)의 도구를 쓴다. 작업 폴더는 `RW_WORK`, 없으면 OS 임시 폴더의 `feelandnote/rw-chrome`이며 경로는 [paths.mjs](../../../scripts/browser/reading-way-web/paths.mjs)가 쥔다. 요청 묶음·발송 JS·회수 원문·확정본·출처 사본은 이 임시 작업 위치에 둔다.

ego 브라우저에서는 `ego-pool-probe.mjs`로 프로필별 Gemini 높음 메뉴 가용 상태를, `ego-gemini-usage.mjs`로 남은 사용량과 초기화 시각을 확인해 레인에 배정할 계정을 고른다. 사용량 스크립트는 프로브 결과에서 쓸 수 있는 프로필만 읽고 결과를 작업 폴더 `ego-gemini-usage.json`에 남긴다. 새 요청을 순환하려면 [ego-gemini-pool.mjs](../../../scripts/browser/reading-way-web/ego-gemini-pool.mjs)에 `?job=<작업 JSON>`을 넘기고 JSON의 `paidProfileIds`와 `freeProfileIds`에 웹 프로필 ID를 각각 순서대로 적는다. 기존 대화는 `ego-gemini-run.mjs`에서 원래 `profileId`와 `resumeUrl`로 회수한다.

1. **요청 묶음:** `node --import tsx scripts/browser/reading-way-web/export-packets.mjs slug1,slug2`로 러너와 같은 요청 묶음을 만든다.
2. **발송:** 룰북 작성 규칙을 고쳤으면 `mk-init-A.mjs`로 `scoped/init-A.js`를 다시 만들고 Gemini 탭에서 한 번 실행해 localStorage `rwBookA`에 심는다. `mk-call-body.mjs slug`가 만든 `scoped/call-<slug>.js`를 새 대화에서 실행하면 모델·높음 확인과 전송까지 한다.
3. **회수:** 응답의 `ko`를 `web/<slug>.body.txt`로 회수해 브라우저 쪽 SHA-256과 맞춘다. 같은 대화에서 출처표를 받아 원문과 대조하고 고친 뒤 `finals/<slug>.json`(`slug`·`ko`·`sources`·`model`)을 쓴다.
4. **번역·저장:** 영어 번역을 붙여 `finals/<slug>.combined.json`을 만들고 영어 인용을 원문 표현으로 되돌린다.
   - `save.mjs slug --apply`는 빈 행에만 저장·재조회·캐시 갱신한다. 조사 미달은 `save-empty.mjs`, 공개 전환은 `publish.mjs`, 영어 번역은 `ego-en-chat.mjs`를 쓴다.
   - 값이 있는 인물의 재작성은 `overwrite-save.mjs`, 국소 교정은 `fix-body.mjs`를 쓴다.
5. **책장 대조와 보완**
   - `shelf.mjs slug`로 본문의 책을 책장과 대조하고, 빠진 책은 같은 작업 안에서 등록하거나 폐기한다. 기존 작품은 `find-work.mjs`로 찾고, 실행자가 쓴 감상배경은 `books-spec.mjs`로 반영한다([책장 보완](celeb-05-02-reading-way.md#5-책장-보완)).
   - 전체 인물의 누락 후보는 `body-gap.mjs`가 뽑는다. 제목을 눈으로만 대조하면 띄어쓰기·한 글자 차이(「인도방랑」·「감상적인 여행」)로 이미 있는 책을 없다고 보기 쉽다.
     - 『』와 《》를 둘 다 잡는다. 「사진을 올렸다」처럼 읽기 동사가 없는 문맥은 `--reading`에서 빠지므로 전체 목록도 본다.
     - 오탐: 번역 제목이 책장 한국어판 제목과 다른 경우(『타이탄』=『부의 제국 록펠러』), 책장에 영문 제목만 있는 경우, 괄호 부제·쉼표 차이, 옛 제목(『암굴왕』=『몬테크리스토 백작』). 인물 이름만 거론한 책과 남이 읽은 책은 뺀다.
   - 감상배경 보완은 `export-books2.mjs`(발송 JS) → `webrecv.mjs`(회수) → `precheck.mjs`·`match.mjs`(초벌 대조) → `mkdec.mjs`(결정 파일) → `meta.mjs`(메타 후보) → `books-step.mjs`(번역·반영 계획, `--apply`) 순서로 한다.
   - 발송 요령
     - 웹에는 약 1천 자 축약 규칙만 보낸다. 문체·영문·검수 규칙은 뒤 단계의 책별 출처 대조 검수가 쥔다. 룰북 전문을 붙이면 응답만 느려진다.
     - 한 번에 1~2권만 보낸다. 생성이 약 4분 30초를 넘으면 「오류가 발생했습니다」로 끊긴다.
     - 생성 전에 바로 끊기는 오류가 반복되면 참조 링크를 줄여 다시 보낸다. 특정 참조 주소가 즉시 실패를 낸다.
     - 새 대화에서 부른다. 답이 있는 대화는 발송 함수가 `not fresh`로 거른다. 발송 전에 높음 선택과 라벨을 확인한다.
     - 탭을 새로 열면 localStorage의 발송 함수를 다시 올린다. Gemini는 Trusted Types로 문자열 `eval`을 막으므로 `trustedTypes.createPolicy(이름, {createScript: s => s})`로 감싸 올린다.
   - 이미 연결된 책의 감상평 교체는 `replace-existing.mjs`, 국소 교정은 `fix-review.mjs`를 쓴다.
   - 실행자가 직접 쓴 감상배경은 원고 파일(`{slug, books:[{title_ko, title_en, author_ko, author_en, source_url, evidence, review_ko}]}`)과 결정 파일을 직접 만들고, 결정 파일의 `modelObservation`을 `{route:'executor', author, verifiedSources}`로 둔 뒤 `books-step.mjs`로 반영한다. `verifiedSources`에는 실행자가 직접 열어 대조한 출처만 넣고, 영어는 각 책의 `review_en`에 미리 넣는다.

## CLI 경로

같은 폴더의 도구가 작업 폴더 `W/relist`를 쓴다. 웹챗과 한도가 따로라 둘을 동시에 돌린다.

1. **호출 관리:** 모든 호출은 [agy-slot.mjs](../../../scripts/browser/reading-way-web/agy-slot.mjs)를 거친다. 동시 호출 상한(`AGYQ_MAX`)·여유 메모리 하한(`AGYQ_MIN_FREE_MB`)·기본 모델(`RW_AGY_MODEL`, `RW_MODEL`로 바꾼다)은 이 파일이 쥔다. 계정 순환(`AGY_ALLOW_SWITCH=1`)은 Hydrogen High로 고정되므로 이 파일이 거부한다. 전역 MCP 조치는 [agy-antigravity 스킬](../../../.agents/skills/agy-antigravity/SKILL.md#전역-mcp는-임시-작업-폴더로-격리되지-않는다)을 따른다.
2. **신규 본문**
   - 순서: `new-research.mjs slug,…`(웹 검색 조사, `research.json`) → `new-verify.mjs`(출처 대조, `verify.json`) → `new-apply-verify.mjs`(수정안 적용, `new.ko.txt`) → 실행자가 원고 전체를 읽고 중복 문장·끊긴 문장·주어 없는 문장을 고친다 → `new-en.mjs`(영어본, 직접 인용은 원문) → `finals/<slug>.combined.json`(`slug`·`ko`·`en`·`sources`·`model`) → `save.mjs slug --apply`.
   - 검증 단계는 출처 원문을 다시 열어 문장마다 대조한다. Neon 원고는 Helium으로, Helium 원고는 Neon으로 검증한다(`RW_MODEL`). 이 조합의 검출력은 미확인이므로 첫 묶음에서 건수를 비교한다.
   - 본문 작성 모델에는 참조 링크를 주고 직접 조사하게 하며 조사 범위는 열어 둔다. 실행자가 고른 발췌만 넘기면 문답을 이어 붙인 토막글이 된다.
   - 짧은 본문을 다시 쓸 때는 기존 저장본을 `relist/<slug>.old.txt`에 둔다. `new-research`가 사실 단서로 함께 넘기고, 저장은 `overwrite-save.mjs`로 한다.
   - 책별 감상배경은 본문 조사에서 드러난 값을 뒤 단계에서 책장으로 백필한다.
3. **책장 보완 검수:** 웹 결과(`relist/<slug>.books.json`)를 `books-verify.mjs slug`가 책마다 출처를 다시 열어 감상배경을 고치고, 확인한 `source_url`과 `drop`을 돌려준다. 실행자가 기사 본문에 책 이름이 실제로 나오는지 확인한 뒤 `mkdec-web.mjs slug <매핑 JSON>`(매핑: `route`·`webModel`·`map{제목:{content_id}|{new}}`)으로 결정 파일을 만들고 `books-step.mjs`로 반영한다.
4. **웹 결과 회수:** 응답의 「코드 복사」는 포커스를 준 뒤 실제 마우스 클릭으로 누른다. 페이지 스크립트로 누르면 클립보드가 그대로 남는다. 클립보드는 다른 작업도 쓰므로 붙여 넣기 전에 slug와 JSON 형식을 확인한다.

## Aside 러너 경로

지금은 대상 집계·확인과 위 도구가 import하는 export 함수에 쓴다.

1. **대상 선정·한국어 회수:** 저장소 루트에서 `node --import tsx scripts/browser/reading-way-argon.mjs --summary`로 현재값을 보고, `--limit 10`으로 다음 대상을 확인한다. 실제 확인한 계정을 `--pool`에 넣어 `--apply --collect-only`로 한국어만 회수한다. 본문 요청과 책장 조사는 따로 보낸다.
   - 러너는 Neon 높음을 고르고, 한도나 잠금으로 막히면 같은 대화창에서 Helium 높음으로 넘긴다. `RW_MODEL=helium`이면 처음부터 Helium만 쓴다. Pro·Ultra 계정만 `--pool`에 넣는다.
2. **회수·전체 검수:** 러너의 `submit`·`collect`를 쓴다.
   - 새 High 대화의 전체 검수는 `lane.reviewOriginal = {output, sha256}`에 회수 원본을 지정해 `submit`한다. `--resume`은 기존 요청·완료 응답의 회수용이다.
   - 완료 JSON 대신 의견만 받으면 같은 검수 대화에서 최종 JSON까지 받는다.
   - 생성 중이 아닌데 요청과 응답이 사라졌다면 실제 대화 상태를 확인한 뒤 새 High 요청으로 복구한다.
3. **무료 번역·본문 저장:** Aside에서 실제 무료 계정을 확인하고 새 Gemini 대화를 연다.
   - `readingWayTranslationPrompt(artifact.p, person)`으로 번역 요청을 만들고, 응답을 `combineReadingWayTranslation(artifact.p, translation)`으로 합친다. 이 함수가 인물과 한국어 SHA-256을 검사한다.
   - 착수 때 읽은 `person.id/slug/ko/en`을 유지한 채 `save(person, result, work, artifact.modelObservation)`와 `revalidate(person)`로 저장·재조회·캐시 갱신한다. 중간에 다른 사람이 바꾼 값은 그 값을 새 기준으로 삼는다.
4. **책장 후처리:** `--apply --books-only --only SLUG`로 별도 High 대화에서 한국어 감상경위를 받는다.
   - 범위를 지정할 때는 `person.bookScope`에 작품·작가·시리즈를 넣는다.
   - 확정한 감상경위의 영어는 별도 무료 Gemini 대화에서 받고, 원본의 책 순서와 한국어를 보존해 `review_en`만 결합한다.
   - 메타는 기존 작품부터 찾고 [등록 규칙](celeb-02-02-content-registration.md)의 카카오·OpenLibrary 경로로 직접 확인한다. ko·en 행의 존재, 같은 작품·판본인지, 소개·표지까지 확인하고, 영어 행 결손은 영어 행 자체를 세어 검사한다.
   - 본문을 저장한 인물은 이 단계까지 마친다. 끝낼 때 본문의 《》·『』 제목을 하나씩 책장과 대조해 등록하거나, 언론·영화·본인 저서처럼 대상이 아닌 이유를 확인한다. 완료는 등록한 값을 다시 읽어 확인하고 센다.
5. **관계·메타 반영:** [책장 반영기](../../../scripts/browser/reading-way-books-apply.mjs)의 `--plan ABSOLUTE_JSON`으로 미리 보고 같은 계획에 `--apply`한다.
   - `originals`에는 결합 파일의 `path/sha256`과 회수 때의 실제 `modelObservation`을, `relations`에는 `content_id/original_index/book_index`를 넣는다. 한국어 원본과 번역 결합값도 대조한다.
   - 새 작품·빠진 언어 행은 `newWorks/newLocales`로 넣는다. 기존 관계는 현재 행 비교 transaction으로 갱신한다.
   - 기존 메타 교정은 [guarded-catalog-repairs.mjs](../../../sw/web-bo/scripts/figure-books/lib/guarded-catalog-repairs.mjs)의 `captureCatalogRepairSnapshot` → `planGuardedCatalogRepairs` → `guardedCatalogRepairs`를 사용한다. 마지막 함수는 실제 쓰기다.
6. **기존 블로그 반영:** 블로그 반영을 맡은 작업은 10명마다 본인이 [네이버 편집 경로](../blog/blog-05-naver-tools.md#1-편집-자동화)를 실행한다.
   - `D:/feelandnote/blog-assets/naver-blog/posts.json`·`celeb-drafts.json`과 실제 게시·예약 목록, 내부 검색으로 대응 글을 찾는다. `readingWay.sourceHash`가 현재 DB 본문과 같으면 건너뛴다.
   - `sw/web-bo`에서 현행 인용구 목차 판형(통합 양식)의 기존 구획 본문 교체는 `node scripts/naver-blog/replace-reading-way.mjs --logs=LOG_NO --work=ABSOLUTE_DIR --apply`를 쓴다. 옛 문단 목차 판형의 추가·교체(`--replace`)·삭제(`--remove`)는 `node --import tsx scripts/naver-blog/apply-reading-way.mjs --log=LOG_NO --work=ABSOLUTE_DIR --apply`를 사용한다.
   - 브라우저 연결이 없으면 같은 편집 규칙을 Aside로 직접 수행한다.
   - 기존 글이 없으면 미반영으로 보고하고, 신규 발행은 별도 지시를 따른다.
   - 저장·재열기와 공개 본문 또는 예약 설정을 확인하고 기존 사진·링크·예약 시각을 보존한다.

## 확인과 정리

- 본문은 `/celeb/SLUG`와 `/en/celeb/SLUG`, 감상배경은 해당 책의 `/content/ID?category=book` 한영 화면에서 실제 저장값과 대조한다.
- 운영 화면(`https://feelandnote.com`) 대조는 저장소 루트에서 `node scripts/browser/reading-way-web/verify-live.mjs slug1,slug2`로 한영 SSR 본문·책장·감상배경을 DB와 일괄 확인한다.
- 완료한 원문·출처 사본·SQL·일회성 실행 파일은 [데이터 원칙](../data/README.md#1-작업-파일백업)에 따라 정리한다.

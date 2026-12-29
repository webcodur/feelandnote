# 네이버 블로그 — 편집 도구

편집 자동화 환경, 도구 표, 올라간 글을 고치는 기법. 블로그 문서 전체 지도는 [README](../../continuous/README.md)에 있다.

## 1. 편집 자동화

네이버는 글쓰기 API가 없다. 로그인된 실제 브라우저에서 SmartEditor ONE을 조작한다. 도구는 기존 Chrome이 없으면 `getBrowser({background:true})`로 같은 로그인 프로필의 headless Chrome을 쓰고, 작업 탭에 페이지 포커스 에뮬레이션을 적용한다. 창을 복원하거나 앞으로 가져오지 않는다(사용자 요청). 디버그 프로필이 로그아웃돼 있으면 [aside-browser 스킬](../../../.agents/skills/aside-browser/SKILL.md)로 로그인된 프로필의 예약 목록과 편집기를 쓴다. Chrome 확장(Claude in Chrome) 경로는 [Chrome 확장 문서](../../resource/res-07-chrome-extension.md)와 [표 편집 보조 함수](../../../sw/web-bo/scripts/naver-blog/lib/korean-table-editor.mjs)를 따른다.

## 2. 도구

본문 서식 정책(강조색·굵기)을 바꾸면 [`BODY_STYLE_VERSION`](../../../sw/web-bo/scripts/naver-blog/lib/formatted-text.mjs)을 올리고 `restyle-body.mjs --logs=all --apply`로 기존 글 전체에 반영한다. 재서식은 서비스 표기대로 문장 부호를 바꾸므로(『』→《》, 곧은 따옴표→“”‘’) 옛 초안 본문은 대조 기준이 아니다. 평문 입력 도구(`apply-editorial-changes`·`apply-review-gaps`·`apply-blurbs`)는 저장한 글에 [`restyle-after-save`](../../../sw/web-bo/scripts/naver-blog/lib/restyle-after-save.mjs)로 `restyle-body --apply`를 자동으로 이어 실행해 서식을 되돌리고, 재서식이 끝나지 않은 글이 있으면 실패로 끝난다. 입력 전에 서식 있는 HTML로 변환해 붙여넣고, 저장·재열기와 공개 PC·모바일 화면에서 강조색·볼드를 대조한다. 편집도구를 강조 구간마다 열어 적용하지 않는다.

| 명령 (`sw/web-bo`) | 역할 | 입력·출력 |
|---|---|---|
| `node scripts/naver-blog/publish-unified-new.mjs --material=<절대경로> --apply [--review]` | 검수한 신규 인물을 현재 통합 양식으로 예약·재열기 검증 | 서비스 재료·AGM–AGY 책 소개 → 실제 글 번호·공통 초안·저장 검증값. 창을 열지 않고 한 편씩 실행한다 |
| `node scripts/naver-blog/classic-translation-images.mjs --series=<시리즈> --episode=<편>` | 고전 전문번역 글의 그림을 만든다. 대표 그림 가운데에 책·번호·편 한자·이름·부제를 명조로 얹고, 롱폼 `read/cards.mjs`로 대본에서 세로 카드(목차·용어·지도·비교)를 바로 그린다 | 영상 조립을 기다리지 않는다. 영상 폴더에는 쓰지 않는다 → `<시리즈>/<편>/images/hero.png`·`cards/*.png`·`images.json`. 글 도구는 대표 그림 원본·얹을 글자·대본이 바뀌었으면 멈춘다 |
| `node scripts/naver-blog/classic-translation.mjs --series=<시리즈> --episode=<편> [--draft \| --publish=private\|public \| --update [--open=public]]` | 롱폼 대본 한 편으로 고전 전문번역 글을 만들고, `--draft`면 편집기에 넣어 대조한 뒤 「저장」(임시저장)만 누른다 | 시리즈 설정 `<ASSETS>/naver-blog/classic-translation/<시리즈>.json`(편 차례·영상 주소·임시저장·발행 기록)과 독음 표 `<시리즈>.eum.json`(원문 문장 → 독음, 원문과 글자 그대로 맞지 않으면 멈춘다) → 같은 폴더 `<시리즈>/<편>/article.json`·`preview.html`·`draft-saved.json`. 새 글은 임시저장 글 수가 하나 늘어야 끝난다. 이미 저장한 편은 대본이 바뀌었을 때만 그 임시저장본을 제목으로 불러와 덮어쓴다. `--publish`는 지금 글과 같은 임시저장본을 불러와 본문을 대조한 뒤 카테고리(책 이름)·태그·공개 범위를 골라 발행하고, 글 번호를 설정·`published.json`·글 장부(`other`·`skip`)에 적는다. 설정의 편 `at`(한국 시각 `YYYY-MM-DDTHH:M0`)이 앞날이면 그 시각에 전체공개로 예약하고, 예약 목록에서 다시 열어 시각·본문을 대조한다. 차례 링크는 이 편이 올라가는 때(`at`, 없으면 지금) 이미 열린 전체공개 편에만 걸어 아직 안 열린 글로 가는 링크를 만들지 않고, 안 열린 편에는 `at`의 공개 날짜를 적는다. 예약 글은 공개 전이라 글 주소로 열리지 않아, `--update`는 예약 목록에서 다시 열어 대조하는 것으로 끝낸다. 발행한 편은 임시저장으로 다시 쓰지 않는다. 발행한 편을 고칠 때는 `--update`로 수정 화면에서 제목·본문을 바꾸고 공개 범위·카테고리·태그가 그대로인지 저장 전후로 대조한다. `--open=public`을 함께 주면 비공개 글을 전체공개로 바꾸고 바꾼 설정을 저장 전후로 대조한다. 검토를 마친 편은 `<ASSETS>/naver-blog/classic-translation/publish-batch.sh <편>...`이 그림 → 임시저장 → 발행(예약)까지 잇고 `publish-batch.log`에 단계마다 `exit`를 남긴다. 설정의 `collection` 편은 전 편의 우리말 번역만 한 글로 모은다(원문·독음·해설은 편 글 링크로 넘긴다) |
| `node scripts/naver-blog/classic-translation-category.mjs --series=<시리즈> [--apply]` | 고전 전문번역 카테고리 「고전 전문번역」과 그 아래 책 이름 칸을 만든다. 주제분류는 「셀럽의 책추천」과 같게 맞춘다 | 시리즈 설정의 책 이름 → `--apply` 없으면 관리 화면에서만 만들어 본다. 저장하면 다시 열어 칸·주제를 확인하고, 저장 전 트리를 `<ASSETS>/naver-blog/_category-menu-before-*.json`에 남긴다 |
| `TZ=Asia/Seoul node scripts/naver-blog/publish-curated-new.mjs --material=<절대경로 0-material.json> --post=<절대경로 new-post.json> [--apply]` | 블로그에 글이 없는 기관 목록의 안내서를 새 예약 글로 저장하고 다시 열어 대조한다 | 원고는 기존 기관 글과 같은 `compileCuratedGuide`(글 번호 0). `new-post.json`의 지정 칸(`slot`)만 쓰고 차 있으면 멈춘다. 원장에 `curatedGuide`·`bodyStyle`을 기존 기관 글과 같은 형식으로 남긴다. 예약 100편 한도에 걸리면 저장되지 않는다 |
| `node scripts/naver-blog/apply-editorial-changes.mjs --plan=<OS 임시 JSON> [--apply] [--review]` | 기존 글의 문단·표 셀·제목을 개별 검수 계획대로 고친다 | 계획에는 `originalFile`(편집기에서 연 원본 스냅숏 `{post, snapshot, table, original:{state, reservation}}`, [`capture-editorial-original.mjs --log= --out=`](../../../sw/web-bo/scripts/naver-blog/capture-editorial-original.mjs)이 저장 없이 떠 둔다)과 `edits[{before, after, occurrence?, remove?}]`, 선택 `title`을 준다. 인물 수식어처럼 제목만 바뀌면 `edits`를 비우고 `title`만 준다. 본문 전체·사진·표·링크·설정·예약 보존과 저장 후 재열기를 대조한다. `title`을 바꾸면 대조 뒤 원장 제목도 바꾼다(예약 글은 원장 제목으로 다시 찾는다). 기존 초안이 있는 글은 저장 원고도 동기화한다. 평문 입력이라 감상 안 강조가 필요한 교체에는 쓰지 않는다(아래 함정 참고) |
| `node scripts/naver-blog/stamp-curated-date.mjs --date=YY.MM.DD --work=<임시 절대경로> [--only=글번호,…] [--titles=<JSON>] [--cells=<JSON>] [--apply]` | 기관 글의 제목 끝과 본문 맨 위에 확인 일자를 적는다([글 양식 「1.1 확인 일자 — 기관 글 제목 끝과 본문 맨 위」](blog-02-naver-post-format.md#11-확인-일자--기관-글-제목-끝과-본문-맨-위)) | 대상은 원장에 `curatedGuide`가 있는 글. 날짜 줄이 없으면 맨 위 링크 다음 첫 글줄을 나눠 넣고 13 크기·가운데로 맞추며, 있으면 날짜만 바꾼다. 제목의 `\| …`·`/ …`·`(최신)`·옛 날짜를 떼고 새 날짜를 붙인다(회차 연도가 든 제목은 붙이지 않는다). `--titles`(`{글번호: 제목}`)는 권수가 바뀐 글의 확정 제목, `--cells`(`{글번호: [[옛 칸, 새 칸]]}`)는 함께 고칠 표 칸이다. `--apply` 없이는 계획과 점검만 한다. 결과 `stamp-results.jsonl` |
| `node scripts/naver-blog/post-notice.mjs --draft <원고.txt>` · `--publish <원고.txt> --tags=태그,… [--category=공지사항] [--apply]` | 공지 글을 임시저장하고, 사용자가 확인한 뒤 발행한다 | 원고 첫 줄은 `제목: …`. `--draft`는 편집기에 넣고 「저장」만 누른다. `--publish`는 임시저장본을 불러와 원고와 대조하고 카테고리·태그·공유·전체 공개·「현재」를 채운 뒤 `--apply`일 때만 발행하고 원장에 `kind: other`로 적는다. 사용자가 편집기에서 고쳤으면 원고 파일도 같게 고친 뒤 돌린다 |
| `node scripts/naver-blog/replace-reviews.mjs --logs=<글번호,…> --work=<임시 작업 절대경로> [--apply]` | 인물 글의 감상 배경 구획을 현재 DB 감상으로 통째로 바꾼다 | 구획마다 뒤따르는 「작품 상세」 링크의 작품 번호로 DB 행을 짝짓고, 단락 수가 달라져도 그 구획만 교체한다. 같은 문장이 여러 구획에 있으면 구획 위치까지의 등장 순번으로 문단을 고른다. 다른 단락·서식·사진·링크·예약·발행 설정을 보존하고 저장·재열기 뒤 `bodyStyle` 지문을 갱신한다. DB 감상을 고친 같은 작업 안에서 실행한다 |
| `node scripts/naver-blog/replace-reading-way.mjs --logs=<글번호,…> --work=<절대경로> [--apply]` | 인물 글(인용구 목차 판형)의 독서 방식 구획 본문만 지금 DB 본문으로 갈아 끼운다. 본문을 비우지 않고 사진을 다시 올리지 않아 한 편 20초 안팎이다 | 독서 방식만 바뀐 글은 통째로 다시 쓰지 않고 이것을 쓴다. 옛 문단 목차 판형은 `apply-reading-way` |
| `node --env-file=.env scripts/naver-blog/patch-guide-reviews.mjs --article=<조립본 JSON 절대경로> [--apply]` | 기관 안내서 글에서 바뀐 감상 문단만 갈아 끼운다(본문을 비우지 않는다) | 조립본과 편집기의 글을 「…의 감상」~「감상 근거」 구획끼리 견준다. 감상자가 바뀐 구획(이름 줄·합친 사진·근거 링크)은 다루지 않고 통째 재작성이 필요하다고 알린다. 제목·사진·링크·예약·발행 설정이 그대로여야 저장한다 |
| `node --env-file=.env scripts/naver-blog/add-guide-reader-links.mjs --logs=<all\|글번호,…> --work=<임시 절대경로> [--apply] [--revert] [--limit=N]` | 기관 안내서 글의 「작품 상세」 바로 아래에 감상자 인물 페이지 링크(「{이름} 서재」 → `/celeb/{slug}`)를 제자리 추가(또는 `--revert` 제거)한다 | `published-pairs.json`·작업 폴더 `material.json`·DB(`celebs.slug`, `active` 확인)로 짝을 대조한다. 단일 Chrome 세션으로 순차 저장·재열기·`bodyStyle` 갱신, `results.jsonl`로 재개 안전, `<작업>/stop` 파일로 현재 글 종료 후 중단 |
| `node --import tsx scripts/naver-blog/apply-reading-way.mjs --log=<글번호> --work=<임시 작업 절대경로> --apply --review [--replace\|--remove]` | 기존 인물 글의 독서 방식을 추가·교체·삭제한다 | `--replace`는 검증 기록이 있는 기존 구획의 본문만 최신 DB로 교체한다. `--remove`는 DB 한영 값이 모두 비었을 때 목차 항목·구획·추가 구분선만 삭제한다. 새 글이나 책 소개를 생성하지 않는다 |
| `node --import tsx scripts/naver-blog/apply-reading-way-batch.mjs --targets=<확인한 대상 JSON> --work=<임시 작업 절대경로> [--replace]` | 지정한 기존 글에 독서 방식을 한 편씩 반영한다 | 저장·재열기·공개 본문을 대조한다. 대상 JSON의 `mode: "remove"`는 같은 삭제 검증을 적용한다. 실패 시 멈추고 재실행하면 검증 완료한 글은 건너뛴다 |
| `node --import tsx scripts/naver-blog/apply-person-full-list.mjs --log=<글번호> --work=<임시 작업 절대경로> [--apply] [--refresh]` · `--targets=<대상 JSON> --work=<경로> [--limit=N]` | 기존 인물 글에 「전체 감상 목록」 구획을 넣는다. `--refresh`는 이미 있는 구획의 표만 현재 서비스 책장으로 바꾼다(감상 관계 추가·삭제 뒤) | 목차 항목을 더하고 마지막 책 다음(인용구·서비스 안내 앞)에 표를 넣는다. 갱신은 구획 문구가 그대로일 때만 표를 지우고 다시 붙인다. 제목·하단 권수는 `fix-book-counts`(또는 `sync-book-counts` 일괄)로 따로 고친다. 서비스 책장과 표, 구획 밖 글자·서식·사진·링크를 저장 전후로 대조한다. 일괄은 항상 저장하며 재실행하면 완료한 글을 건너뛴다 |
| `node --import tsx scripts/naver-blog/apply-mobile-layout.mjs --log=<글번호> --work=<임시 작업 절대경로> [--apply]` · `--targets=<대상 JSON> --work=<경로>` | 기존 인물 글을 모바일 판형으로 제자리 개편한다 | 목차를 인용구로 옮기고, 책장 카드를 「목차」 라벨 아래로 넣거나 옮기고, 전체 감상 목록을 표 하나로 다시 넣고, 글자 크기를 낮춘다. 이미 바뀐 단계는 건너뛴다. 소개 책이 `min(5, 후보 수)`보다 적으면 `needs-books`로 건너뛴다 |
| `node scripts/naver-blog/restyle-curated-table.mjs --logs=<글번호,…> --work=<임시 작업 절대경로> [--apply]` | 기관 글 「전체 선정 목록」 표를 서식 표로 바꿔 붙인다 | 칸 내용·글·사진·링크·구분선·서식·예약·발행 설정을 저장 전후로 대조하고, 공개 글은 모바일 화면의 표 서식까지 확인한다. 이미 서식이 있는 표는 건너뛴다 |
| `node scripts/naver-blog/restyle-body.mjs --logs=<글번호,…\|all> --work=<임시 작업 절대경로> --apply [--review] [--limit=N] [--blurbs=<conversions.json>]` | 기존 글의 인물 안내·책 소개·독서 방식·감상 단락에 현행 인라인 강조와 굵기를 제자리 적용한다. `--blurbs`는 책 소개 문단을 교정 결과로 바꾼다 | 이미 맞는 글은 저장하지 않는다. `all`은 `bodyStyle.version`이 현행과 다른 글만 고른다. 작업 폴더에 `stop` 파일을 두면 현재 글을 마치고 멈추고, 재실행하면 처리한 글을 건너뛴다. `--review`는 저장 직전 화면을 `<작업>/<글번호>/editor-ready.png`로 찍고 같은 폴더에 `screen-reviewed` 파일이 생길 때까지 6분 기다린다(없으면 미룬다) |
| `node scripts/naver-blog/convert-blurbs-plain.mjs --intros=<절대경로 JSON> --out=<절대경로 작업 폴더> [--limit=N]` | 올라간 책 소개를 간결체로 바꾼 결과를 만든다 | AGY가 10건씩 바꾸고 별도 AGY 호출이 검수하며, 종결 어미·첫 문장·문장 수를 기계로 대조한다. 블로그는 고치지 않는다. 결과를 `restyle-body --blurbs=`로 반영한다 |
| `node scripts/naver-blog/ai-blurbs-run.mjs --work=<절대경로 작업 폴더>` | 구글 AI 모드 책 소개 교체를 준비한다: 본문 사본에서 책 소개 추출 → ego w 계정으로 구글 AI 모드 수집 → AGY 판정 → `conversions.json`·`apply-logs.txt` | 블로그는 고치지 않는다. 재실행하면 받은 책·판정한 원문은 건너뛰므로 새 글이 늘면 같은 명령으로 잇는다. 판정은 출처를 가린 X·Y 한 쌍을 두 순서로 묻고, 두 순서 모두 후보가 이기고 같은 책이며 후보 쪽 사실 어긋남이 0건일 때만 바꾼다(앞자리 편향이 커서 한 순서로 묻지 않는다). 구글 제한은 IP에 걸리므로 작업자 1개·45~75초 간격이며 오래 돌아 별도 프로세스로 띄운다. 판정 AGY 할당량이 막히면 `AGY_ALLOW_SWITCH=1 node --env-file=.env scripts/naver-blog/ai-blurbs-judge.mjs --work=…`로 계정을 바꿔 가며 돈다. 반영 전에 `judged.json`의 교체 표본을 읽고, `apply-logs.txt` 글번호로 `restyle-body --blurbs=<작업>/conversions.json --apply`를 돈 뒤 `verify-body`로 대조한다. 문장을 바꾼 글은 `restyle-body`가 원장의 `unified`를 지워 지문(`bodyStyle`)으로 검사받게 한다. 통합 원고를 다시 만들어 넣으면 소개가 옛 문장으로 돌아가므로 같은 `conversions.json`으로 반영을 다시 돈다. |
| `node --env-file=.env scripts/naver-blog/major-list.mjs [--json]` | 주요 인물 우선 명단의 인물별 상태(완료·준비·독서방식·사진·조사)와 감상 책 수·게재 글을 보인다 | 읽기만 한다. 명단 파일은 순서와 이름만 쥐고 상태는 매번 DB와 원장에서 계산한다 |
| `node --env-file=.env scripts/naver-blog/audit-db-sync.mjs [--json=<절대경로>]` | 인물 글(공개·예약)의 독서 방식·감상 배경·인물 안내를 현재 DB와 대조한다 | 읽기만 한다. 본문 사본이 기준이라 먼저 `portrait-board.mjs --bodies`를 돌린다. 블로그 표기 부호(『』→《》 등)와 공백은 비교에서 뺀다. 고칠 글번호를 종류별로 낸다([반복 정비 「1. 반복 정비 절차」](blog-06-naver-maintenance.md#1-반복-정비-절차) DB 동기화 점검) |
| `pnpm naver:audit-book-counts [--ids=…] [--public-only] [--json]` | 제목·본문 권수를 서비스 감상 도서 수와 대조한다 | 읽기만 한다. 예약 글은 예약 목록에서 연다 |
| `node scripts/naver-blog/fix-book-counts.mjs --counts=<audit JSON> --work=<임시 절대경로> [--only=글번호,…] [--apply]` | 권수가 어긋난 인물 글의 제목 「읽은 책 N권」과 하단 안내 문장을 서비스 권수로 고친다 | 입력은 `naver:audit-book-counts --json` 출력. 안내 문장이 없던 글(전권 소개)은 일반 안내 문장을 「이 글에서 소개한 N권 외에 M권…」으로 바꾼다. 전체 목록 표는 고치지 않으니 `apply-person-full-list --refresh`를 먼저 돌린다. 결과 `counts-results.jsonl` |
| `node --import tsx scripts/naver-blog/sync-book-counts.mjs --work=<임시 절대경로> [--counts=<audit JSON>] [--ids=…] [--accept=글번호,…] [--apply]` | 권수가 어긋난 인물 글의 전체 목록 표·제목·하단 권수를 한 번에 맞춘다 | 감사 → 변동 판별(진행·보류·급증 출처) → 표 교체 → 재감사 → 권수 수정 → 최종 감사. 설명 안 되는 감소는 `--accept` 없이는 건너뛴다. `--apply` 없으면 판별만 한다([반복 정비 「2. 감상이 바뀐 뒤 — 리뷰 작업 반영」](blog-06-naver-maintenance.md#2-감상이-바뀐-뒤--리뷰-작업-반영) 3단계) |
| `pnpm naver:verify-body [logNo] [--all]` | 올라간 글을 검증 기준과 **순서까지** 대조한다 | 읽기만 한다. 현행 통합 원고가 있으면 원고·사진·서식을, 없으면 `bodyStyle`의 검증 단락 지문과 본문 강조·굵기를, 둘 다 없으면 옛 초안 본문을 대조한다 |
| `pnpm naver:audit-reservations` | 실제 「예약 발행」 목록을 읽어 원장과 대조한다 | 읽기만 한다. 남은 예약·요일별 수·마지막 예약일·불일치를 `_reservations.json`에 남긴다 |
| `pnpm naver:audit-review-gaps [--json=<절대경로>]` | 공개 글의 감상 배경에서 빈 문단 없이 붙은 문단을 찾는다 | 읽기만 한다 |
| `node scripts/naver-blog/apply-review-gaps.mjs --log=글번호[,…] --work=<임시 절대경로> [--apply]` | 붙은 감상 문단 앞에 빈 문단을 넣는다 | `--apply` 없이는 자리만 센다. 첫 오류에서 멈춘다 |
| `pnpm naver:audit-titles` · `pnpm naver:audit-links [--all]` | 실제 제목의 오염·불일치, 사이트 도착 주소의 생존을 본다 | 읽기만 한다. `--all`은 예약 대기 글까지 본다 |
| `pnpm naver:link [N] [--dry] [--only=logNo]` | 기존 글 첫 줄에 링크 삽입·수리 | `link`가 `pending`·`failed`인 행. 인물 글은 `slug`, 그 밖은 `url`·`line` |
| `pnpm naver:publish [N] [--dry] [--target=경로]` · `--start=YYYY-MM-DD --dow=2,5 --time=HH:MM` | 옛 초안을 새 글로 발행·예약 | `drafts.json`의 `status: draft` → `posts.json`에 행 추가. 인물 초안은 `NB_DRAFTS=D:/feelandnote/blog-assets/naver-blog/celeb-drafts.json`. 새 통합 원고는 이 경로로 보내지 않는다 |
| `node scripts/naver-blog/reschedule-post.mjs --log=<글번호> --to="YYYY-MM-DD HH:MM" [--apply]` | 예약 글 하나의 예약 시각만 옮긴다. 끝나면 편성 화면(`portraits.html`)도 다시 만든다 | 원장에서 이미 차지된 칸이면 멈춘다. 날짜 외 발행 설정·본문을 저장 전후와 재열기에서 대조한 뒤에만 원장 `scheduledAt`을 바꾼다. 예약 실행기와 브라우저 잠금을 공유하므로 실행 중이면 끝난 뒤 돌린다 |
| `node scripts/naver-blog/reschedule-post.mjs --log=<글번호> --now [--apply]` | 예약을 풀고 지금 바로 발행한다. 발행 시각만 「현재」로 바꾸고 다른 발행 설정·본문은 저장 전에 대조한다 | 원장 `scheduledAt`을 발행 시각으로 고친다 |
| `node scripts/naver-blog/recategorize-post.mjs --log=<글번호> --to=<카테고리> [--apply]` | 올라간 글·예약 글 하나의 블로그 카테고리만 바꾼다 | `existing-editor`의 `openTarget`으로 열어 본문·다른 발행 설정을 저장 전후로 대조하고 다시 열어 확인한다. 수정 화면 주소로 바로 여는 `apply-category.mjs`는 예약 글과 통합 양식 글에서 저장이 반영되지 않는다 |
| `node scripts/naver-blog/update-store-links.mjs --log=<글번호> --work=<임시 작업 절대경로> [--apply]` | 표지 설명란의 서점 링크를 서비스 구매 경로가 지금 주는 주소로 맞춘다. 「YES24에서 보기/찾기」는 「YES24 · 쿠팡」 두 링크로 바꾸고, YES24 링크는 수수료가 붙는 애드온 주소로 옮긴다. 「작품 상세」가 작품 통합으로 지워진 번호를 가리키면 그 링크 주소를 남은 번호로 옮긴다 | 서점 주소는 설명란 뒤 「작품 상세」의 작품 번호로 서비스 구매 경로에 두 번까지 묻고, 못 받은 주소는 그대로 둔다. 지워진 번호는 DB `metadata.mergedFrom`으로 찾는다. 주소만 옮기는 링크는 편집기 링크 입력창(본문은 위 도구막대, 설명란은 사진 옆 도구막대)에서 바꿔 글자·서식을 그대로 둔다. 설명란 밖 본문·사진·링크·서식·발행 설정·예약을 저장 전후와 재열기에서 대조하고 원장 `bodyStyle` 지문과 `coupang`·`yes24`(애드온 수·나머지 수)를 적는다. 한 번에 한 글이다 |
| `node scripts/naver-blog/remove-coupang-notice.mjs --log=<글번호> --work=<임시 작업 절대경로> [--apply]` | 본문 맨 위의 쿠팡 파트너스 고지 줄을 뺀다. 설명란의 「YES24 · 쿠팡」 링크는 그대로 둔다 | 고지 끝에서 글자 수만큼 지우고 빈 줄에서 Delete를 누른다(Backspace로는 빈 칸이 남는다). 고지 밖 글자·흐름·사진·링크·문단 서식·발행 설정·예약을 저장 전후와 재열기에서 대조하고 원장 `bodyStyle` 지문과 `coupang.notice`를 고친다. 한 번에 한 글이다 |
| `node scripts/naver-blog/update-store-links-run.mjs --work=<임시 작업 절대경로> --limit=<편 수> [--mode=store\|remove-notice] [--only=글번호,…]` | `store`(기본)는 원장 `yes24`가 없는 활성 글을 `update-store-links --apply`로, `remove-notice`는 원장 `coupang.notice`가 참인 글을 `remove-coupang-notice --apply`로 한 편씩 처리한다 | 결과는 `<work>/store-run.jsonl`·`remove-run.jsonl`이며 끝난 글은 다시 돌리지 않는다. 연속 3편 실패하면 멈춘다 |
| `node scripts/naver-blog/add-celeb-categories.mjs [--rename=옛이름:새이름,…] [--apply]` | 「셀럽의 책추천」 하위 칸을 서비스 직군과 맞춘다: 이름 바꾸기, 빠진 칸 만들기, 직군 순서 정렬 | 표는 `lib/celeb-categories.mjs`의 `CELEB_CATEGORY`이며 직군 시드 `label`에서 만든다. DB에 직군이 늘면 시드에 먼저 넣고 이 도구로 칸을 만든 뒤 해당 글을 `recategorize-post`로 옮긴다. |
| `pnpm naver:delete [N] [--yes]` | 예약·발행 글 삭제 | `link: to-delete` 행. `--yes` 없으면 대상만 보여 준다 |
| `pnpm naver:preview` | 발행 대기·보류 원고를 한 파일로 모아 육안 확인 | `drafts.json`+`celeb-drafts.json` → `_preview.md` |
| `node scripts/naver-blog/repair-search.mjs --celeb-drafts [--share-links] [--apply]` · `--ids=글번호,…` | 검색·공유 설정을 점검·복구한다 | 기본은 조회. 재열기로 본문·다른 옵션·예약 시각 보존을 확인한다 |
| `node scripts/naver-blog/replace-person-photos.mjs [--log=…] [--dry] [--apply] [--dedupe] [--targets=파일] [--assets=파일]` | 인물 사진을 대표사진으로 같은 자리에서 교체한다 | 대상·자산은 `portrait-images/` 또는 `local-images/`의 `{targets,assets}.json`. `.env`를 자동 로드한다. `results.jsonl`의 `saved-and-reopened`·`deduped-and-saved`만 완료로 세므로 재실행에 안전하다. 인물 글 단독 실행 시 목차 책장 카드가 있으면 동반 교체 경고를 남긴다 |
| `node --import tsx scripts/naver-blog/replace-shelf-cards.mjs --logs=<글번호,…> --work=<임시 작업 절대경로> [--apply]` | 인물 글의 책장 카드를 현재 DB(대표사진·권수·표지)로 다시 그려 같은 자리에서 바꾼다 | 본문 사본(`bodies/`)에 의존하지 않고 `replace-person-photos --live-match`로 실제 편집기·공개 본문의 책장 카드(`revision-<글번호|0>-…_책장.png`·`shelf-card-<글번호>-…`)를 직접 식별해 교체한다. 카드 렌더가 매번 새 해시라 재실행하면 다시 바꾼다 |
| `node scripts/naver-blog/sync-person-photos.mjs --apply [--log=…] [--watch]` | 인물·기관 글을 순회하며 서비스 사진 변경을 반영한다 | 인물 글 대표사진(`portrait`) 교체 시(또는 대표사진만 먼저 바뀌고 목차 책장 카드가 옛 `revision-*_책장.png`로 남은 불일치 감지 시) `replace-shelf-cards`까지 자동 연동해 대표사진·목차사진을 함께 맞춘다(`--no-shelf-cards`로 생략 가능). `--watch`는 사용자 요청으로 중지 상태다(Windows 예약 작업 `Feelandnote-NaverPortraitSync` 비활성). 식별 불명은 저장하지 않고, 저장 후 검증 실패는 자동 처리를 중단한다 |
| `node scripts/naver-blog/migrate-institution-categories.mjs --ids=… --service=<기관 조회 JSON> --apply` | 기관 글 분류를 서비스 `curators.kind`에 맞춘다 | 본문·사진 크기·다른 발행 설정·예약 시각을 저장 전후로 대조한다 |
| `node scripts/naver-blog/repair-institution-images.mjs --replace-map=JSON` | 기관 로고를 같은 자리에서 교체한다 | 실측한 글 번호·사진 컴포넌트·원본 URL·자연크기를 지정한다. 원본 바이트를 보존한다 |
| `node scripts/naver-blog/publish-drafts.mjs --frame-only [logNo…]` · `--rewrite <logNo…>` | 사진에 액자만 두르거나 본문을 옛 초안대로 통째로 다시 쓴다 | `--frame-only`는 이미 `framed`인 글을 건너뛴다. `--rewrite`는 마지막 수단이다 |
| 옛 초안 도구: `enrich-blurbs`·`apply-blurbs`·`fix-blurb-order`·`audit-drafts`·`trim-dup-lead`·`verify-blurbs`·`repair-blurbs`·`sync-reviews`·`rename-reserved`·`hide-reserved` | 통합 양식 이전 초안 기반 글을 고친다 | 통합 양식 글에는 위 현행 도구를 쓴다. 예약 해제·삭제는 `pnpm naver:delete`를 쓴다 |

## 3. 올라간 글을 고치는 기법

**고칠 것이 작으면 수단도 작아야 한다.** 액자 하나 두르려고 본문 통째 재작성을 돌렸다가 사용자가 멈춘 적이 있다. 아래는 좁은 것부터다.

| 고칠 것 | 쓰는 것 |
|---|---|
| 문단 하나·표 셀·제목 | `apply-editorial-changes` |
| 인물 글 제목·하단 권수 | `fix-book-counts` |
| 기관 글 확인 일자 | `stamp-curated-date` |
| 감상 배경(DB 감상을 고친 뒤) | 인물 글 `replace-reviews`, 기관 글 `patch-guide-reviews` |
| 인물 전체 목록 표(관계 추가·삭제 뒤) | `sync-book-counts`(표 `apply-person-full-list --refresh` + 권수 `fix-book-counts`를 묶어 돌린다) |
| 기관 전체 목록의 작품명·저자명 | `lib/korean-table-editor.mjs` 또는 `apply-editorial-changes`의 표 셀 수정 |
| 독서 방식 | `replace-reading-way`(인용구 목차 판형), `apply-reading-way --replace`(옛 문단 목차 판형) |
| 서식·책 소개 문체 | `restyle-body` (`--blurbs`) |
| 사진에 액자 | `publish-drafts --frame-only` |
| 책을 바꿈 | 재료를 다시 만들어 `apply-unified-article` 통째 입력 |
| 본문이 망가짐(옛 초안 글) | `publish-drafts --rewrite`. **마지막 수단이다** |

- **한 벌 먼저 손으로 만든다.** 일괄 양식은 한 편을 손으로 완성해 사용자가 고친 뒤 그것을 규격으로 삼는다. 규격 없이 일괄 처리부터 돌리면 전부 같은 방식으로 틀린다.
- **검증은 「있는가」가 아니라 「순서까지 같은가」로 한다.** 있는지만 보던 검사는 다른 책의 감상이 끼어들고 라벨이 두 번 나온 글을 통과시켰다.
- **일괄 처리 뒤에는 표본을 눈으로 연다.** 단락 수·이미지 크기 같은 숫자로 먼저 거르고 실제 화면을 캡처해 본다. 숫자만으로는 액자가 두 겹인 것을 잡지 못한다.
- **위험한 편집에는 스스로 멈추는 조건을 건다.** 제목·본문 전체·사진 수·구분선·발행 설정·예약 시각을 전후와 재열기에서 대조하고, 하나라도 달라지면 첫 오류에서 멈추고 완료 표시를 남기지 않는다.
- **편집기가 lazy로 그리는 것은 크기로 판단한다.** 편집 화면 이미지 대부분은 `data:image/svg+xml` 플레이스홀더다. 플레이스홀더도 실제 크기는 반영하므로 적용 전후의 크기를 대조한다. 화면 캡처는 해당 사진으로 스크롤한 뒤 로딩이 끝나야 찍는다.
- 대량 교체는 한 편씩 저장→재열기 대조를 하고 첫 오류에서 멈춘다. 완료 기록만 재실행에서 건너뛰므로 중단 후 재개가 안전하다.
- 기관의 장문 감상은 유효한 DB 원문을 보존하고, 검수한 간접 독서 경위만 수정 원고의 `dbReviews[].reading_note`에 쓸 수 있다. 이 문장은 원문 SHA-256에 묶어 원문 변경을 감지한다. 수정 원고는 `editorial: true`, 인물 주인공은 `celeb.portrait_url`, 감상 라벨은 `dbReviews[].note_label`로 원문과 분리한다. 문단 조작과 크기는 [`editorial-editor.mjs`](../../../sw/web-bo/scripts/naver-blog/lib/editorial-editor.mjs), 공통 서식은 [`editorial-layout.mjs`](../../../sw/web-bo/scripts/naver-blog/lib/editorial-layout.mjs)가 쥔다.

크롬을 직접 띄울 때는 아래로 띄운다. 로그인 유지를 켜지 않으면 창을 닫을 때 세션이 사라진다.

```
chrome.exe --remote-debugging-port=9222 --user-data-dir=C:\project\_chrome-naver --disable-features=CalculateNativeWinOcclusion --disable-backgrounding-occluded-windows --disable-renderer-backgrounding
```

---
name: celeb-avatar-reframe
description: 이미 등록된 배경 제거 아바타의 빛 방향을 한쪽으로 맞추고 정수리·쇄골 실루엣 기준으로 다시 잘라 팩션·명단 단위로 균일하게 맞춘 뒤 R2·DB에 재등록한다. "아바타 규격 통일", "얼굴 위치 제각각", "팩션 아바타 재배치", "정수리·쇄골 맞춰", "빛 방향 통일" 요청에 사용한다. 신규 원본에서 아바타를 만드는 일은 celeb-avatar-register가 맡는다.
---

# 셀럽 아바타 재배치

눈·턱 규격에 합격한 아바타도 정수리 여백과 턱 아래 몸통 양이 제각각이면 나란히 놓았을 때 흐트러진다. 이 스킬은 등록된 아바타를 내려받아 알파 실루엣으로 정수리를, 랜드마크로 눈·턱을 재고 같은 규격으로 다시 자른 뒤 재등록한다. 규격의 뜻은 [`docs/project/celeb/celeb-08-01-avatar.md`](../../../docs/project/celeb/celeb-08-01-avatar.md) 「정규화」, 값은 `sw/web-bo/src/lib/avatar-geometry.ts`의 `AVATAR_SILHOUETTE_SPEC`·`AVATAR_LIGHT_SPEC`이 쥔다. 숫자를 여기 다시 적지 않는다. 등록·교체 배치의 마지막 단계로 `celeb-avatar-register`가 이 스킬을 호출한다.

## 책임 경계

- 크롭 계산: `avatar-geometry.ts`의 `computeCropFromSilhouette`
- 대상 내려받기(팩션·유형·증분·명단): `sw/web-bo/scripts/avatar/pull-avatars.mjs`
- 빛 방향 판정·반전: `sw/web-bo/scripts/avatar/light-unify.ts`
- 회전·기울기 분포 계측: `sw/web-bo/scripts/avatar/landmark-dump.ts`
- 재배치·대조 시트: `sw/web-bo/scripts/avatar/reframe.ts`
- 일괄 재등록: `sw/web-bo/scripts/avatar/upload-reframed.ts` (단건은 `upload-local.ts`)
- 전수 드라이버: `sw/web-bo/scripts/avatar/normalize-all.sh <REALITY> <from> <to>` — 200명 배치로 내려받기→빛→재배치→등록을 잇는다. `ONLY_FLIPPED=1`을 주면 뒤집힌 인물만 재등록한다(빛 방향만 다시 맞추는 회차용). 시트 없이 바로 올리므로 사용자가 전수 적용을 지시한 경우에만 쓴다
- 등록 후 확인: `sw/web-bo/scripts/avatar/contact-sheet.ts`

배경이 있는 입력은 `reframe.ts --nobg`로 기존 `C:\project\nobg` 배치를 호출한 뒤 재배치할 수 있다. 배경 제거만 필요하면 `nobg-cutout`을 독립 실행한다. 신원·원본 교체·신규 제작은 `celeb-avatar-register`가 맡는다.

## 절차

모두 `sw/web-bo`에서 실행한다. `<작업폴더>`는 [작업 파일·백업 원칙](../../../docs/project/data/README.md#1-작업-파일백업)에 따라 만든 이번 작업의 절대경로다. 원본은 등록 결과 검수까지 1단계 폴더에 보존한다. 전수 드라이버처럼 고정 출력 경로를 쓰는 도구도 검수 뒤 해당 작업 자료를 정리한다.

1. **내려받기.** 네 가지 조건 중 하나로 고르고 `--out`으로 작업 폴더의 `source/`를 지정한다. 파일명 `<정렬번호>-<slug>.webp`에서 뒤 단계가 slug를 읽는다.

   ```bash
   node scripts/avatar/pull-avatars.mjs --faction <팩션명|slug> --out "<작업폴더>/source" # 팩션 한 명단. 후보가 여럿이면 목록만 보여주고 멈춘다
   node scripts/avatar/pull-avatars.mjs --reality FICTION --offset 0 --limit 200 --out "<작업폴더>/source" # 유형별 전수를 200명씩. celeb_reality는 REAL·FICTION·BOTH 세 값이다
   node scripts/avatar/pull-avatars.mjs --since 2026-09-18T00:00:00Z --out "<작업폴더>/source" # 커서 이후 등록·교체분(증분 운영)
   node scripts/avatar/pull-avatars.mjs --slugs a,b,c --out "<작업폴더>/source" # 명시 명단
   ```

2. **빛 방향 통일.** 반전·좌측광 재생성의 선택은 아바타 룰북의 「정규화 → 대상과 예외」를 따른다. `light-unify.ts`는 옵션 없이 실행하면 실존 인물도 뒤집으므로, 실존 인물이 하나라도 섞인 입력에는 항상 `--skip-real`을 준다(DB slug로 된 파일명 필요). 실존 인물은 반전하지 않는다. 개별 제외나 한글 파일명은 `--exclude`에 확장자를 뺀 파일명을 준다. 재배치보다 먼저 돌린다 — 뒤집으면 부각된 쪽이 바뀐다.

   ```bash
   npx tsx scripts/avatar/light-unify.ts "<작업폴더>/source" "<작업폴더>/lit"
   ```

3. **재배치.** 대조 시트를 반드시 함께 만든다. 입력은 2단계 출력이다.

   ```bash
   npx tsx scripts/avatar/reframe.ts "<작업폴더>/lit" "<작업폴더>/reframed" --sheet
   ```

   출력 폴더는 항상 새 폴더 또는 빈 폴더여야 한다. 실패 인물의 이전 파일이 등록 대상에 섞이는 것을 막는다. 배경 제거와 재배치를 한 번에 하려면 `--nobg --sheet`를 준다. PNG·WebP를 받아 기존 nobg 배치를 한 프로세스로 실행하고, 무손실 입력 변환본과 누끼 결과는 출력 아래 `_nobg-*/`에 보존한다. `NOBG_SPEED`는 기존 nobg 설정을 따른다. 누끼 결과가 하나라도 빠지면 재배치를 중단하고, 재배치 실패·건너뜀은 `_report.json`과 종료 코드 1로 알린다. 대조 시트의 왼쪽은 입력 원본이다.

4. **시트 검수.** `_sheet-*.png`(각 쌍 왼쪽 전·오른쪽 후)를 직접 연다. 기계가 못 보는 것을 본다 — 정수리가 잘렸는가, 턱 아래에 가슴이 남았는가, 얼굴이 좌우로 밀렸는가, 확대로 뭉개졌는가. `_report.json`의 `decidedBy`·`warnings`·`upscale`로 의심 인물을 먼저 고른다.
   - `eye-line`·`min-span`: 머리숱·투구·날개 때문에 하단을 고정하고 확대해 정수리를 잘랐다. 장식·머리카락이 잘린 것은 허용, 얼굴(이마·눈썹)이 잘렸으면 불합격.
   - `source-top`: 원본에서 이미 정수리가 위에 붙어 여백을 못 만들었다. 정상.
   - `already-normalized`: 얼굴 크기·중심·눈높이·정수리·목 여유가 이미 정상이라 구도를 유지했다. 규격 크기 WebP는 재압축하지 않는다.
   - 가로 기준은 `horizontalAnchor`의 얼굴 중심에 `computeSilhouetteOffset`의 머리·장식 면적 보정을 더한다. 배합·측정 구간·이동 상한·코끝 여유는 아바타 룰북의 SSoT를 따른다. `centerLine`은 실제 턱선 중점의 위치, `visualShiftRatio`는 면적 균형으로 추가 이동한 비율이다. 의도된 이동으로 얼굴이 정중앙을 벗어날 수 있다. 원본 경계 때문에 더 밀리거나 코끝이 잘리면 실패하므로 더 넓은 원본을 사용한다.
   - `upscale` 1.3 이상: 원본이 규격보다 많이 넓었다. 뭉개짐을 확대 화면에서 확인한다.
   - 얼굴 미검출 시 도구가 검출 영상에만 회색 여백을 붙여 한 번 재시도한다. 저장 원본은 바꾸지 않는다. 재시도 뒤에도 미검출인 외눈·짐승·가면은 건너뛰며, 필요하면 사람이 관리자 크롭 창에서 자른다.
   - `실루엣 없음`이나 얼굴 미검출로 건너뛴 인물이 모피·갈기·큰 머리·모자처럼 프레임 가장자리까지 차 있는 원본이면, 28% 안팎의 투명 패딩을 붙여 다시 돌린다. 실루엣이 성립해 재배치가 되고, 미검출이던 얼굴도 살아나는 경우가 있다(2026-09-18, sinfjotli·meir-dagan 등 8명 회수).

5. **등록.** 사용자가 등록을 지시한 뒤에만 실행한다. 재배치 폴더에서 slug를 읽어 DB 인물과 대조하고 한 장씩 올린다. 문제 인물은 `--only`로 빼거나 폴더에서 치운다.

   ```bash
   npx tsx scripts/avatar/upload-reframed.ts "<작업폴더>/reframed" --dry-run
   npx tsx scripts/avatar/upload-reframed.ts "<작업폴더>/reframed"
   ```

   `celebs.avatar_url`이 바뀌면 DB 트리거가 **운영** 웹 캐시를 스스로 만료한다. 로컬 개발 서버는 대상이 아니라 옛 아바타가 남는다 — 로컬 화면으로 확인하려면 `sw/web/.env`의 `CRON_SECRET`으로 `localhost:3000/api/revalidate`에 `celebs` 태그를 한 번 던진다. stale-while-revalidate라 첫 요청은 옛값을 주고 두 번째 요청부터 새 값이 나온다. 로컬 `.env`에 Cloudflare 키가 있으면 운영 앞단 퍼지도 함께 일어나므로 보고에 적는다.

6. **확인.** 서비스에 올라간 것을 다시 받아 격자로 본다.

   ```bash
   npx tsx scripts/avatar/contact-sheet.ts --out <출력폴더> --slugs <a,b,c> --no-guides
   ```

## 보고

대상 수, 성공·건너뜀·실패, 반전 인원과 제외 사유, `decidedBy` 분포, 눈~턱 비율과 정수리 여백의 중앙값·범위, 최대 확대 배율, 직접 열어 확인한 인물과 발견 사항, 시트·폴더 링크를 적는다. 규격을 손봤다면 `AVATAR_SILHOUETTE_SPEC`의 어느 값을 왜 바꿨는지 적는다. 실패 후보를 성공처럼 적지 않는다.

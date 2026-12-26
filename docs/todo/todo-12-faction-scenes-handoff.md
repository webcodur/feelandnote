# 세력도감 주요 장면 제작 인계

사용자의 재개 지시를 받으면 이 문서부터 읽는다. 장면 원천은 DB `faction_lv2.team_images`와 R2이며, 수정 전에는 DB를 다시 읽는다.

## 1. 사용자가 정한 작업 방식

조회수가 높은 세력부터 주요 장면을 보완한다. 작업자가 시나리오·사진/공식 영상 프레임 조사·해설·검수·서비스 반영을 맡고 **같은 feelandnote 계정의 ChatGPT Dots에는 이미지 재합성만 시킨다.** 사용자 목적은 Codex 토큰 절약이다. Codex 서브에이전트로 제작을 분산하지 않는다. Dots 본체와 내부 워커를 합쳐 최대 6개로 나누라고 요청했으며, 실제 6개 동시 실행 여부를 계측한 것은 아니다. 긴 상황 설명·계획 토론을 Dots에 보내지 않는다.

실제 사진을 참조로 보내 **1:1·풀컬러·최대 원본 해상도**로 다시 만든다. 백지 생성, 단순 크롭·확대, 참조 사진 자체 등록으로 끝내지 않는다. 원본의 시선·동작·앞/뒤 방향을 보존한다. 사용자는 별도 저작권 조사 절차를 요구하지 않았으며, 그 절차를 추가해 제작을 멈추지 않는다. WW2의 ‘2천 장’ 발언은 처음 10장으로 전쟁을 다뤘다는 지적이다. 10장·34장을 완료 목표나 상한으로 삼지 않는다.

제작 기준은 [faction-image 스킬](../../.agents/skills/faction-image/SKILL.md)과 [주요 장면 룰북 — 실사 자료 기반 주요 장면](../project/production/prod-02-myth-image-captions.md#3-실사-자료-기반-장면), 브라우저 테크닉은 [ChatGPT Dots 이미지 재합성](../resource/res-08-llm-webchat.md#5-chatgpt-dots-이미지-재합성)이 SSoT다. 자료 조사는 해당 환경의 `web-search` 스킬을 읽고 wigolo 우선으로 한다.

## 2. 실제 Dots 연결

- 계정: **feelandnote@gmail.com**, 이전 컴퓨터에서 Pro와 실제 계정을 확인했다.
- [작업한 Dot ‘내 dot’](https://chatgpt.com/dots/35cd51f2-5b3c-4202-9099-635d6a05e3f9~6acf4a8b540081a28e947b1fbed94b17). 참조 ZIP과 생성 이미지·교정 대화가 여기에 남아 있다.
- [Aside 스킬](../../.agents/skills/aside-browser/SKILL.md)의 `aside account list`로 해당 컴퓨터의 프로필부터 찾는다. 이전 컴퓨터의 `u1`·탭 ID·`pwd`를 복사해 쓰지 않는다. 실제 ChatGPT 로그인 계정과 Dot 제목/주소를 확인한다. Chrome 확장으로 같은 계정에 접근해도 된다.
- 유지 연결은 저장소의 [AsideClient](../../.agents/skills/aside-browser/scripts/aside-client.mjs)를 import해 `new AsideClient({account: 확인한프로필})`, `await client.ready`, `client.callRepl(...)` 순서로 사용한다. 생성자가 초기화하므로 `initialize()`를 다시 부르지 않는다. 호스트 경로는 옮긴 저장소 위치에 맞춘다.
- `listBrowserTabs()`로 기존 탭을 확인하고 자신의 작업 탭 Page 핸들을 고정한다. 사용자가 이미지를 보고 있는 탭이나 다른 작업의 탭을 닫지 않는다. 다운로드 허용은 한 번 거절된 적이 있으나 현재 원본은 canvas 경로로 모두 회수했다. 다운로드 오류를 재생성으로 해결하지 않는다.
- 이전에 ‘무료 Dots API’라고 부른 것은 Kilo의 무료 **텍스트 모델**이었다. 네이티브 Dots가 아니었다. 그 경로·LLM7·유료 이미지 API로 대체하지 않는다.

짧은 발주 예: `첨부 3장 각각 1:1 풀컬러 최대 해상도로 재합성. 여백을 늘리지 말고 인물 중심으로 프레이밍. 원본의 얼굴·시선·몸 방향·손동작 유지. 뒤를 보고 있는 사람은 뒷모습 그대로. 주변 로고·자막만 정리. 입력명 뒤 -square를 붙인 PNG로 첨부.` 여러 장은 ZIP으로 보내고 네이티브 워커 분담을 짧게 요청한다. 회수는 정확한 `img.alt` 파일명과 로드된 원본 크기로 확인한다. 이번 실제 반환값은 **1254×1254 PNG**였다.

## 3. 현재 상태

장면 수는 DB에서 센다. 아래 세력은 모두 `scenes_complete=false`이며, 사용자 승인 전에는 완성 표시를 켜지 않는다.

| 세력 slug | 주요 장면 | Dots 재합성 | 남은 기존 이미지 |
|---|---:|---:|---:|
| `ww2` | 64 | 63 | 1 |
| `cinema` | 26 | 26 | 0 |
| `ai-pioneers` | 40 | 40 | 0 |
| `kpop-girl-groups` | 26 | 26 | 0 |
| `kpop-creators` | 26 | 26 | 0 |
| `jang-gilsan` | 21 | 21 | 0 |
| `mcu` | 49 | 35 | 14 |

## 4. 남은 일

- WW2의 기존 이미지 한 장은 「1945 · 아우슈비츠 생존자들이 구호를 받다」였다. 재합성 요청이 생성 제한으로 거절돼 유지했다. 표현을 바꿔 제한을 우회하지 않는다.
- `mcu`의 기존 이미지 14장은 재합성 대상인지 열어 보고 판단한다.
- 장면이 없는 세력은 26.12.26 기준 일곱 개다. `korean-indie-band`·`korean-broadcasters`·`western-films`·`korean-musicals`·`korean-dance-crews`·`chefs`·`mazu`이며 조회수는 모두 0이다. `published`로 거르지 않는다. 신화가 아닌 세력은 이 값이 거짓이어도 화면에 열린다.
- 장면을 갖춘 세력의 `scenes_complete`를 켤지 사용자 승인을 받는다.
- 과거 철회 스크립트나 DB 복사본을 재실행하지 않는다. 지금의 정상 교체본을 잃는다.

## 5. 반영 경로

백오피스 `/faction-scenes` 또는 `/factions/<slug>`와 [장면 편집 액션](../../sw/web-bo/src/actions/admin/faction-scenes.ts)을 쓴다. 배치가 필요해도 같은 검증·변환·경합 방지 규칙을 쓴다. 캐시는 사용자 웹 `/api/revalidate`의 factions 경로로 갱신하고 Cloudflare 성공까지 확인한다.

# 게임 문서 허브

게임 문서 목록이다. 실제 규칙은 게임별 문서가, 판정값은 코드 상수가 쥔다. 공개 상태는 [`rest-games.ts`](../../sw/web/src/constants/rest-games.ts)의 `dev` 값이 정한다.

## 1. 노출 구역

| 구역 | 게임 | 진입 | 상태 근거 |
|---|---|---|---|
| 공개 쉼터 `/rest` | 여명, 미궁, 패권, 기억 | 개별 페이지가 아니라 앵커로 진입 | [`platform-01-architecture.md`](../project/platform/platform-01-architecture.md#14-네비게이션) |
| 개발자 모드 | 트로이 전쟁, 천도, 시대의 초상, 유랑 | 쉼터 사자 그림을 연달아 다섯 번 누르면 카드가 나타나고, 다시 누르면 사라진다. 브라우저마다 기억하며 `?dev=1`로도 열린다 | [`rest-games.ts`](../../sw/web/src/constants/rest-games.ts) |
| 실험실 `/lab/games` | 교차 격자, 넷씩 넷, 근접도, 경로 잇기, 어느 쪽, 상위 다섯, 가림 해제 | 실험 구역에서만 열고 공개 쉼터에는 등록하지 않음 | [`experimental/README.md`](experimental/README.md#3-공개-경계) |

## 2. 쉼터·개발자 모드 게임

| 게임 | 문서 | 범위 |
|---|---|---|
| 여명 | 전용 문서 없음 | 카드 장면은 [`card-images.md`](card-images.md#3-1-여명-dawn--역사의-서광) |
| 미궁 | 전용 문서 없음 | 카드 장면은 [`card-images.md`](card-images.md#3-2-미궁-labyrinth--은둔한-현자-찾기) |
| 패권 | [`hegemony.md`](hegemony.md) | 게임 진행, 실제 DB 매핑, 판정 상수와 구현 진입점 |
| 기억 | 전용 문서 없음 | 규칙은 `sw/web/src/components/features/game/memory/` |
| 트로이 전쟁 | [`myth/README.md`](myth/README.md) | 신화 인물로 만든 10장 전술 RPG |
| 천도 | [`suikoden/README.md`](suikoden/README.md) | 게임 규격 목록. 코드 작업은 [`dev-guide.md`](suikoden/dev-guide.md)와 [`08-tech.md`](suikoden/08-tech.md)부터 |
| 시대의 초상 | [`portrait.md`](portrait.md) | 플레이 흐름, 공정성, 모바일·접근성, 코드 위치, 검증 한계 |
| 유랑 | [`wander.md`](wander.md) | 완주 흐름, 사건, 인물 데이터, 시대 판정, 코드 위치 |

전용 문서가 없는 게임은 조사·추론으로 문서를 채우지 않는다.

## 3. 실험 게임

공통 경계, 실험실 진입, 표본 데이터, 공개 보류 근거는 [`experimental/README.md`](experimental/README.md)가 쥔다. 구현 여부와 공개 여부를 「완료」 한 단어로 합치지 않는다.

| 키 | 게임 | 규격 문서 |
|---|---|---|
| `grid` | 교차 격자 | [`grid.md`](experimental/grid.md) |
| `groups` | 넷씩 넷 | [`groups.md`](experimental/groups.md) |
| `proximity` | 근접도 | [`proximity.md`](experimental/proximity.md) |
| `travel` | 경로 잇기 | [`travel.md`](experimental/travel.md) |
| `moreless` | 어느 쪽 | [`moreless.md`](experimental/moreless.md) |
| `topfive` | 상위 다섯 | [`topfive.md`](experimental/topfive.md) |
| `redact` | 가림 해제 | [`redact.md`](experimental/redact.md) |

## 4. 공통 문서

| 문서 | 게임 작업에서 맡는 범위 |
|---|---|
| [`card-images.md`](card-images.md) | 쉼터 카드 이미지 발주 규격, 파일 경로, 적용 현황 |
| [`figure-selection.ts`](../../sw/web/src/lib/game/figure-selection.ts) | 무작위 등장인물의 공통 연대 판별과 후보 상한. 기억·시대의 초상은 [`figure-portraits.ts`](../../sw/web/src/lib/game/figure-portraits.ts)에서 후보를 함께 조회한다 |
| [`platform-01-architecture.md`](../project/platform/platform-01-architecture.md) | `/rest` 단일 페이지·앵커, `/lab` 위치 같은 전체 라우팅 |
| [`platform-02-code-rules.md`](../project/platform/platform-02-code-rules.md) | 앱 공통 UI·상호작용 규칙 |
| [`platform-03-i18n.md`](../project/platform/platform-03-i18n.md) | 앱 공통 다국어 구조 |
| [`data/README.md`](../project/data/README.md) | 게임이 읽는 회원·콘텐츠·인물 DB의 물리 구조 |

사용자 대면 화면 문서(`project/service/`)는 게임을 다루지 않는다. 쉼터 작업은 이 허브에서 시작한다.

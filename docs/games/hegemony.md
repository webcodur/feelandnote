# 패권(Hegemony)

역사적 인물의 실제 영향력·능력치를 사용하는 AI 대전 카드 전략 게임이다. 일반 쉼터에서 공개한다. 공개 설정은 [`rest-games.ts`](../../sw/web/src/constants/rest-games.ts)가 쥔다.

## 진행

타이틀 → 인재 선발 → 주장 임명 → 대전 → 결과로 이어진다. 후보를 세 명씩 보여 주고 양측이 한 명씩 선발하며, 남은 인물은 제외한다. 먼저 뽑은 인물은 상대에게 공개되고, 나중에 뽑은 인물은 남은 둘 중 하나라는 것만 알려진다. 숨은 인물과 주장은 출전하거나 첩보에 걸릴 때 드러난다. 선발을 마치면 자신의 명단에서 주장을 임명한다.

라운드가 열리면 AI가 먼저 출전을 정하고, 첩보가 그 인물만 플레이어에게 알려 준다. 명령은 숨긴다. 플레이어가 인물과 명령을 고르면 양측 출전을 동시에 공개한다. 전투는 내정, 내정은 책략, 책략은 전투를 이긴다. 같은 명령이면 적성을 비교하며, 적성 차이에 따른 확률로 일기토가 발생한다.

전투·책략에 출전한 인물은 쉬러 간다. 내정에 출전한 인물은 손패에 남으며 쉬는 인물 하나를 복귀시킨다. 손패가 비면 양측 모두 인물과 명령을 무작위로 정해 출전한다. 주장이 손패에 있는 동안 동료 적성을 보정하며, 주장이 직접 출전하면 본인 보정이 적용된다. 천명에 맞는 명령에도 보정이 붙는다.

국력이 무너지거나 한쪽의 인물 자원이 모두 소진되면 끝난다. 결과 화면은 양측 국력을 비교한다. 라운드 상한은 없으며 공격은 후반에 격화되고 회복은 격화되지 않는다. 민심이 바닥나면 초과 피해와 반란 피해가 국력에 적용된다.

AI는 플레이어가 드러낸 것만 안다. 화면의 상대 패와 AI의 입력은 [`openInfo.ts`](../../sw/web/src/lib/game/openInfo.ts) 하나로 만들며, AI에게 플레이어 손패를 직접 넘기지 않는다. 숨은 인물은 가능한 패를 모두 놓고 계산하고, 인물이 알려져도 읽히지 않는 비율로 명령을 섞는다. 보통은 가끔 아무 명령이나 내고, 어려움은 실수하지 않으며 플레이어의 지난 군령에서 버릇을 읽는다. 특정 명령을 편애하게 만들면 그 명령을 이기는 수만 내는 필승법이 생기므로, 성향을 바꾸면 한 가지 규칙만 따르는 전략들과 대전시켜 승률을 잰다. 판단은 [`aiPlayer.ts`](../../sw/web/src/lib/game/aiPlayer.ts)가 쥔다.

국가·주장·천명 수치는 [`types.ts`](../../sw/web/src/lib/game/types.ts), 적성·격화·결산은 [`gameEngine.ts`](../../sw/web/src/lib/game/gameEngine.ts)가 쥔다.

## 데이터

[`getCelebCards.ts`](../../sw/web/src/actions/game/getCelebCards.ts)가 활성 인물의 `celeb_influence`와 `celeb_persona`를 함께 조회한다. 사망 시기와 통시성 조건을 통과한 인물만 후보가 된다. 평가가 없는 인물의 능력치를 임의 생성하지 않는다. 이름·호칭·명언은 현재 언어에 맞춰 읽는다. 대사 조회는 긴 UUID URL을 피하도록 묶어서 처리하고, 선발된 후보에게만 전체 상황 대사를 붙인다.

적성은 전투에 전략·사회 영향력과 무력, 책략에 정치·기술 영향력과 지력, 내정에 경제·문화 영향력과 통솔을 사용한다. 공식과 주장·천명 보정은 [`gameEngine.ts`](../../sw/web/src/lib/game/gameEngine.ts)가 쥔다.

## 구현 진입점

| 책임 | 경로 |
|---|---|
| 쉼터 연결 | [`RestGameGrid.tsx`](../../sw/web/src/components/features/rest/RestGameGrid.tsx) |
| 전체화면·오디오 | [`HegemonyGame.tsx`](../../sw/web/src/components/features/game/battle/HegemonyGame.tsx) |
| 단계별 화면 | [`BattleGame.tsx`](../../sw/web/src/components/features/game/battle/BattleGame.tsx) |
| 상태 전이 | [`useBattleGame.ts`](../../sw/web/src/components/features/game/battle/hooks/useBattleGame.ts) |
| 언어 문구 | [`i18n.ts`](../../sw/web/src/components/features/game/battle/i18n.ts) |

현재 쉼터는 `battle/`의 기존 UI와 게임 진행을 사용한다. `hegemony/`의 대체 구현과 이를 대상으로 한 `hegemony-browser-audit.mjs`·`game-engine-data-audit.ts`는 현재 쉼터 진입 경로를 검증하지 않는다.

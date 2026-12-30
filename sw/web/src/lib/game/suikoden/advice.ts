// 천도 — 다음 할 일: 지금 판에서 가장 값진 한 걸음을 골라 준다. 판을 바꾸지 않고 읽기만 한다

import { sortieRatio, unitPower } from './ai'
import { autoCommandTerritory, runCommand } from './commands'
import { ADVICE, BATTLE, BUILDINGS, DEV_MAX, DIFFICULTY, SIEGE } from './constants'
import { seekPlan } from './destiny'
import { factionLedger, foodPurchaseCost } from './economy'
import { neighborsOf, type TerritoryId } from './map'
import { canBuildHere, heroMaxTroops, idleOfficers, isAlliedOrTruce, marchableNeighbors, membersOf, officersAt, PLAYER_ID, rivalCapital, sortieTargets, starOf, territoriesOf } from './query'
import type { GameState, HeroState, Roster } from './types'
import { checkAttack, siegeCost, sortieCandidates, sortieFood } from './war'

export type Advice =
  | { kind: 'march'; from: TerritoryId; to: TerritoryId; ids: string[]; siege: boolean; ratio: number; final: boolean; /** 남아서 출발지를 지키는 사람 수 */ stay: number }
  | { kind: 'seek'; envoyId: string; targetId: string; gold: number; chance: number }
  | { kind: 'assign'; count: number }
  | { kind: 'next' }

/** 남은 사람만으로 이웃 세력의 침공을 버틸 수 있나 */
function safeWithout(state: GameState, roster: Roster, at: TerritoryId, gone: string[]): boolean {
  const left = structuredClone(state)
  for (const id of gone) left.heroes[id].loc = left.heroes[id].loc === at ? ('' as TerritoryId) : left.heroes[id].loc
  return neighborsOf(at).every((n) => {
    const owner = state.territories[n.id].owner
    if (!owner || owner === PLAYER_ID || isAlliedOrTruce(state, PLAYER_ID, owner)) return true
    const army = officersAt(state, n.id, owner).sort((a, b) => unitPower(state, roster, b) - unitPower(state, roster, a)).slice(0, BATTLE.maxUnits)
    return army.length === 0 || sortieRatio(left, roster, army, at) < ADVICE.holdRatio
  })
}

/** 이길 만한 싸움 하나 — 결전이 먼저, 그다음은 빈 땅, 그다음은 승산이 큰 이웃. 이길 만큼만 내보내고 나머지는 지킨다 */
function bestMarch(state: GameState, roster: Roster): Extract<Advice, { kind: 'march' }> | null {
  const f = state.factions[PLAYER_ID]
  const capital = rivalCapital(state)
  // 다른 세력이 아직 우리를 넘보지 않는 첫 시기에는 자리를 비워도 된다
  const grace = state.turn - f.foundedTurn < DIFFICULTY[state.difficulty].playerGrace - 1
  // 오래 쉴수록 조금 덜 유리한 싸움도 권한다 — 기다리기만 하다 세월을 다 보내지 않게
  const need = Math.max(ADVICE.marchFloor, ADVICE.marchRatio - (state.turn - Math.max(f.lastSortie, f.foundedTurn)) * ADVICE.patience)
  const options: (Extract<Advice, { kind: 'march' }> & { worth: number })[] = []
  for (const t of territoriesOf(state, PLAYER_ID)) {
    for (const to of sortieTargets(state, t.id)) {
      if (!checkAttack(state, PLAYER_ID, t.id, to).ok) continue
      const final = to === capital
      const dst = state.territories[to]
      const ready = sortieCandidates(state, PLAYER_ID, t.id, to).filter((h) => h.wound < 40)
        .sort((a, b) => unitPower(state, roster, b) - unitPower(state, roster, a)).slice(0, BATTLE.maxUnits)
      const siege = dst.walls >= SIEGE.minWalls && f.gold >= siegeCost(state, to) + ADVICE.reserve
      for (let n = final ? ready.length : 1; n <= ready.length; n++) {
        const army = ready.slice(0, n), ids = army.map((h) => h.id)
        const ratio = sortieRatio(state, roster, army, to, siege)
        if (ratio < need) continue
        if (f.food >= sortieFood(state, ids) * 2) options.push({ kind: 'march', from: t.id, to, ids, siege, ratio, final, stay: officersAt(state, t.id, PLAYER_ID).filter((h) => !ids.includes(h.id)).length, worth: (final ? 100 : 0) + (dst.owner ? 0 : 10) + ratio })
        break
      }
    }
  }
  options.sort((a, b) => b.worth - a.worth)
  // 떠난 자리를 곧바로 빼앗길 싸움은 권하지 않는다
  const pick = options.find((o) => o.final || grace || safeWithout(state, roster, o.from, o.ids))
  if (!pick) return null
  return { kind: 'march', from: pick.from, to: pick.to, ids: pick.ids, siege: pick.siege, ratio: pick.ratio, final: pick.final, stay: pick.stay }
}

/** 이달 사람을 보낼 만한 별 — 보낼 이와 맞이할 확률이 가장 높은 짝 */
function bestSeek(state: GameState, roster: Roster, idle: HeroState[]): Extract<Advice, { kind: 'seek' }> | null {
  const envoys = idle.map((h) => roster.byId.get(h.id)!).filter(Boolean).sort((a, b) => b.stats.charm - a.stats.charm).slice(0, 3)
  const gold = state.factions[PLAYER_ID].gold
  let top: Extract<Advice, { kind: 'seek' }> | null = null
  for (const targetId of state.destiny) {
    if (starOf(state, targetId) === null) continue
    for (const envoy of envoys) {
      const plan = seekPlan(state, roster, envoy, targetId)
      if (plan.ok && gold >= plan.gold + ADVICE.reserve && plan.chance >= ADVICE.seekChance && (!top || plan.chance > top.chance)) top = { kind: 'seek', envoyId: envoy.id, targetId, gold: plan.gold, chance: plan.chance }
    }
  }
  return top
}

/** 앞장설 부대 — 병력을 채우면 가장 셀 여섯 */
function vanguard(state: GameState, roster: Roster): HeroState[] {
  return membersOf(state, PLAYER_ID).filter((h) => h.status === 'officer' || h.status === 'lord')
    .map((hs) => ({ hs, power: unitPower(state, roster, { ...hs, troops: heroMaxTroops(roster.byId.get(hs.id)!, hs, state), training: 100, wound: 0 }) }))
    .sort((a, b) => b.power - a.power).slice(0, BATTLE.maxUnits).map((x) => x.hs)
}

const thin = (state: GameState, roster: Roster, hs: HeroState) => hs.troops < heroMaxTroops(roster.byId.get(hs.id)!, hs, state) * ADVICE.fillRate

export function adviceFor(state: GameState, roster: Roster): Advice {
  const idle = idleOfficers(state, PLAYER_ID)
  if (idle.length === 0) return { kind: 'next' }
  // 앞장설 부대가 비었으면 별을 찾기 전에 병력부터 채운다
  const weak = vanguard(state, roster).some((hs) => !hs.acted && thin(state, roster, hs))
  return bestMarch(state, roster) ?? (weak || (isLandlocked(state) && !shipyardPending(state)) ? null : bestSeek(state, roster, idle)) ?? { kind: 'assign', count: idle.length }
}

/** 사람이 몰린 땅에서 이웃한 우리 땅으로 나눠 보낸다 — 빈 땅과 얇은 땅이 먼저 떨어지지 않게 */
function spreadOut(state: GameState, roster: Roster): number {
  let moved = 0
  for (const t of territoriesOf(state, PLAYER_ID)) {
    for (const to of marchableNeighbors(state, t.id).filter((id) => state.territories[id].owner === PLAYER_ID)) {
      const here = officersAt(state, t.id, PLAYER_ID)
      const gap = here.length - officersAt(state, to, PLAYER_ID).length
      if (gap < 3) continue
      for (const hs of here.filter((h) => !h.acted && h.status === 'officer').sort((a, b) => b.troops - a.troops).slice(0, Math.floor(gap / 3))) {
        if (runCommand(state, roster, PLAYER_ID, { kind: 'move', heroId: hs.id, to }).ok) moved++
      }
    }
  }
  return moved
}

/** 우리 땅 어디서도 남의 땅으로 걸어 나갈 길이 없나 — 조선소가 있어야 바다를 건넌다 */
export function isLandlocked(state: GameState): boolean {
  const lands = territoriesOf(state, PLAYER_ID)
  return lands.length > 0 && lands.every((t) => marchableNeighbors(state, t.id).every((id) => state.territories[id].owner === PLAYER_ID))
}
const shipyardPending = (state: GameState) => territoriesOf(state, PLAYER_ID).some((t) => t.buildings.some((b) => b.type === 'shipyard'))

/** 금이 남으면 살림에 보탬이 되는 시설부터 하나 짓는다 */
function buildOne(state: GameState, roster: Roster): number {
  const f = state.factions[PLAYER_ID]
  const sail = isLandlocked(state) && !shipyardPending(state)
  for (const building of sail ? (['shipyard'] as const) : ADVICE.build) {
    if (f.gold < BUILDINGS[building].gold + (sail ? 0 : ADVICE.reserve * 2)) continue
    for (const t of territoriesOf(state, PLAYER_ID)) {
      if (!canBuildHere(t, building)) continue
      const builder = officersAt(state, t.id, PLAYER_ID).filter((h) => !h.acted).sort((a, b) => a.troops - b.troops)[0]
      if (builder && runCommand(state, roster, PLAYER_ID, { kind: 'build', heroId: builder.id, building }).ok) return 1
    }
  }
  return 0
}

/** 쉬는 사람 모두에게 땅마다 알맞은 일을 나눠 준다. 맡긴 사람 수를 돌려준다 */
export function assignIdle(state: GameState, roster: Roster): number {
  let issued = spreadOut(state, roster) + buildOne(state, roster)
  // 배를 지을 금이 모일 때까지는 돈 드는 일을 미룬다
  const saving = isLandlocked(state) && !shipyardPending(state)
  for (const hs of vanguard(state, roster)) {
    if (!saving && !hs.acted && thin(state, roster, hs) && runCommand(state, roster, PLAYER_ID, { kind: 'conscript', heroId: hs.id }).ok) issued++
  }
  // 군량이 한 해 넘게 넉넉하면 밭보다 장터에 손을 보탠다
  const f = state.factions[PLAYER_ID]
  if (!saving && f.food > ADVICE.foodPlenty * territoriesOf(state, PLAYER_ID).length) {
    for (const hs of idleOfficers(state, PLAYER_ID)) {
      if (f.gold < ADVICE.reserve) break
      if (state.territories[hs.loc].commerce < DEV_MAX && runCommand(state, roster, PLAYER_ID, { kind: 'commerce', heroId: hs.id }).ok) issued++
    }
  }
  // 매달 남는 금이 넉넉할 때만 녹봉 받을 사람을 새로 들인다
  const ledger = factionLedger(state, roster, PLAYER_ID)
  const rich = ledger.income.gold - ledger.expense.gold - foodPurchaseCost(state, ledger, PLAYER_ID) >= ADVICE.hireNet
  for (const t of territoriesOf(state, PLAYER_ID)) {
    issued += autoCommandTerritory(state, roster, PLAYER_ID, t.id, { reserve: saving ? BUILDINGS.shipyard.gold : 0, talent: rich && !saving ? { ...ADVICE.talent } : undefined })
  }
  return issued
}

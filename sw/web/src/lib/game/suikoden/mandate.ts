// 천도 — 천명과 결전. 이름이 천하에 닿으면 하늘의 뜻이 내리고, 가장 강한 세력이 패자로서 앞을 막는다.
// 패자의 도읍을 무너뜨리면 땅을 다 차지하지 않아도 이야기가 끝난다.

import { DIFFICULTY, MANDATE } from './constants'
import { pushEvent, pushLog } from './mutate'
import { factionPower, heroMaxTroops, membersOf, PLAYER_ID } from './query'
import { STAR_COUNT } from './stars'
import type { GameState, Roster } from './types'

/** 지금 가장 강한 다른 세력이 패자가 된다. 도읍에 정예를 모으고 성을 높인다 */
function crownRival(state: GameState, roster: Roster): string | null {
  const rival = Object.values(state.factions)
    .filter((f) => f.alive && !f.isPlayer)
    .map((f) => ({ f, power: factionPower(state, roster, f.id) }))
    .sort((a, b) => b.power - a.power || a.f.id.localeCompare(b.f.id))[0]?.f
  if (!rival) return null
  const guards = membersOf(state, rival.id)
    .filter((h) => h.wound < 60)
    .map((hs) => ({ hs, hero: roster.byId.get(hs.id)! }))
    .filter((x) => x.hero)
    .sort((a, b) => b.hero.stats.command + b.hero.stats.martial - a.hero.stats.command - a.hero.stats.martial)
    .slice(0, MANDATE.guards)
  for (const { hs, hero } of guards) {
    hs.loc = rival.capital
    hs.troops = Math.max(hs.troops, Math.round(heroMaxTroops(hero, hs, state) * MANDATE.troopRate))
    hs.training = Math.max(hs.training, MANDATE.training)
  }
  const capital = state.territories[rival.capital]
  capital.walls = Math.max(capital.walls, MANDATE.walls)
  const player = state.factions[PLAYER_ID]
  if (player) {
    delete player.treaties[rival.id]
    delete rival.treaties[PLAYER_ID]
    player.relations[rival.id] = rival.relations[PLAYER_ID] = -80
  }
  return rival.id
}

export function mandateReady(state: GameState): boolean {
  const player = state.factions[PLAYER_ID]
  return !!player && !state.mandate
    && (player.fame >= DIFFICULTY[state.difficulty].mandateFame || state.stats.starPeak >= STAR_COUNT)
}

/** 달마다 본다 — 조건이 차면 천명을 내린다 */
export function updateMandate(state: GameState, roster: Roster): void {
  if (!mandateReady(state)) return
  const rivalId = crownRival(state, roster)
  if (!rivalId) return
  state.mandate = { turn: state.turn, rivalId }
  // 나머지 세력은 승부를 지켜보며 물러선다
  const player = state.factions[PLAYER_ID]
  const until = state.turn + MANDATE.truceMonths
  for (const f of Object.values(state.factions)) {
    if (!f.alive || f.isPlayer || f.id === rivalId || f.treaties[PLAYER_ID]?.kind === 'alliance') continue
    f.treaties[PLAYER_ID] = { kind: 'ceasefire', until }
    player.treaties[f.id] = { kind: 'ceasefire', until }
  }
  pushEvent(state, { kind: 'mandate', factionId: rivalId, heroId: state.factions[rivalId].lordId, territory: state.factions[rivalId].capital })
  pushLog(state, 'mandate', { faction: rivalId, at: state.factions[rivalId].capital }, true)
}

/** 패자가 다른 세력에게 무너졌으면 다음으로 강한 세력이 그 자리를 잇는다 */
export function passMandate(state: GameState, roster: Roster): void {
  if (!state.mandate || state.mandate.won || state.factions[state.mandate.rivalId]?.alive) return
  const next = crownRival(state, roster)
  if (!next) return
  state.mandate.rivalId = next
  pushLog(state, 'mandate', { faction: next, at: state.factions[next].capital }, true)
}

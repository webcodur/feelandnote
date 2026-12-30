// 천도 v2 — 상태 읽기 도우미. 상태를 바꾸지 않는다.

import { BUILDING_EFFECT, BUILDINGS, calendarOf, DIFFICULTY, FAME_RANKS, GRADE_INFO, MANDATE, STAR_TIERS } from './constants'
import { neighborsOf, TERRITORY_BY_ID, TERRITORY_IDS, type TerritoryId } from './map'
import { combatValue } from './power'
import { maxTroopsOf } from './roster'
import type { BuildingType, FactionState, GameState, Hero, HeroState, Roster, TerritoryState } from './types'

export const PLAYER_ID = 'player'

/** 기록이 없으면 고향에 머무는 재야 인물로 본다 */
export function heroStateOf(state: GameState, hero: Hero): HeroState {
  return state.heroes[hero.id] ?? {
    id: hero.id,
    status: 'free',
    faction: null,
    loc: hero.home,
    troops: 0,
    training: 0,
    loyalty: 50,
    wound: 0,
    xp: 0,
    level: 1,
    acted: false,
    task: null,
    joinedTurn: 0,
  }
}

export function isFreeAt(state: GameState, hero: Hero, territory: TerritoryId): boolean {
  const hs = state.heroes[hero.id]
  if (!hs) return hero.home === territory
  return hs.status === 'free' && hs.loc === territory
}

/** 영토에 머무는 재야 인물(고향 사람 + 흘러든 사람) */
export function freeHeroesAt(state: GameState, roster: Roster, territory: TerritoryId): Hero[] {
  const list: Hero[] = []
  for (const hero of roster.byHome.get(territory) ?? []) {
    if (isFreeAt(state, hero, territory)) list.push(hero)
  }
  for (const hs of Object.values(state.heroes)) {
    if (hs.status !== 'free' || hs.loc !== territory) continue
    const hero = roster.byId.get(hs.id)
    if (hero && hero.home !== territory) list.push(hero)
  }
  return list
}

export function membersOf(state: GameState, factionId: string): HeroState[] {
  return Object.values(state.heroes).filter(
    (h) => h.faction === factionId && (h.status === 'officer' || h.status === 'lord'),
  )
}

/** 이 인물이 안고 태어난 별(없으면 null) */
export function starOf(state: GameState, heroId: string): number | null {
  const i = state.destiny.indexOf(heroId)
  return i < 0 ? null : i
}

/** 지금 플레이어 곁에 모인 별(방랑 중의 길동무 포함). 별 차례대로 */
export function activeStars(state: GameState): string[] {
  return state.destiny.filter((id) => {
    const h = state.heroes[id]
    return !!h && (h.status === 'lord' || h.status === 'officer' || h.status === 'companion') && (h.faction === PLAYER_ID || h.id === state.lordId || h.status === 'companion')
  })
}

/** 넘어선 고비의 힘 — 아직이면 1배·0 */
export function starBonus(state: GameState): { income: number; morale: number } {
  return STAR_TIERS.filter((t) => state.stats.starPeak >= t.need).at(-1) ?? { income: 1, morale: 0 }
}

/** 천명이 내린 뒤 쳐야 할 패자의 도읍 */
export function rivalCapital(state: GameState): TerritoryId | null {
  return state.mandate ? state.factions[state.mandate.rivalId]?.capital ?? null : null
}

/** 이 땅에서 플레이어가 칠 수 있는 남의 땅. 천명을 받은 군대는 패자의 도읍까지 곧장 원정한다 */
export function sortieTargets(state: GameState, from: TerritoryId): TerritoryId[] {
  const list = marchableNeighbors(state, from).filter((id) => state.territories[id].owner !== PLAYER_ID)
  const capital = rivalCapital(state)
  if (capital && state.territories[capital].owner !== PLAYER_ID && !list.includes(capital)) list.push(capital)
  return list
}

export function officersAt(state: GameState, territory: TerritoryId, factionId?: string): HeroState[] {
  return Object.values(state.heroes).filter(
    (h) => h.loc === territory && (h.status === 'officer' || h.status === 'lord')
      && (factionId === undefined || h.faction === factionId),
  )
}

export function prisonersOf(state: GameState, factionId: string): HeroState[] {
  return Object.values(state.heroes).filter((h) => h.status === 'prisoner' && h.faction === factionId)
}

export function territoriesOf(state: GameState, factionId: string): TerritoryState[] {
  return TERRITORY_IDS.map((id) => state.territories[id]).filter((t) => t.owner === factionId)
}

export function aliveFactions(state: GameState): FactionState[] {
  return Object.values(state.factions).filter((f) => f.alive)
}

export function playerFaction(state: GameState): FactionState | null {
  return state.playerFaction ? state.factions[state.playerFaction] ?? null : null
}

export function hasBuilding(t: TerritoryState, type: BuildingType): boolean {
  return t.buildings.some((b) => b.type === type && b.progress === 0)
}

/** 시설이 차지한 자리 수 */
export function usedSlots(t: TerritoryState): number {
  return t.buildings.filter((b) => b.type !== 'shipyard').length
}

export function canBuildHere(t: TerritoryState, type: BuildingType): boolean {
  if (t.buildings.some((b) => b.type === type)) return false
  // 조선소는 바닷가에 따로 서므로 자리를 차지하지 않는다 — 자리가 다 찬 섬이 갇히지 않게
  if (type !== 'shipyard' && usedSlots(t) >= t.slots) return false
  if (BUILDINGS[type].coastal && !neighborsOf(t.id).some((n) => n.sea)) return false
  return true
}

/** 군을 움직일 수 있는 이웃. 해로는 출발지에 조선소가 있어야 열린다 */
export function marchableNeighbors(state: GameState, from: TerritoryId): TerritoryId[] {
  const t = state.territories[from]
  const port = hasBuilding(t, 'shipyard')
  return neighborsOf(from).filter((n) => !n.sea || port).map((n) => n.id)
}

export function heroMaxTroops(hero: Hero, hs: HeroState, state?: GameState): number {
  let max = maxTroopsOf(hero, hs.level)
  if (state && hs.faction) {
    const t = state.territories[hs.loc]
    if (t && t.owner === hs.faction && hasBuilding(t, 'barracks')) max = Math.round(max * BUILDING_EFFECT.barracksCap)
  }
  return max
}

export function troopsAt(state: GameState, territory: TerritoryId, factionId: string): number {
  return officersAt(state, territory, factionId).reduce((sum, h) => sum + h.troops, 0)
}

export function totalTroops(state: GameState, factionId: string): number {
  return membersOf(state, factionId).reduce((sum, h) => sum + h.troops, 0)
}

/** 세력의 대략적 힘 — 외교·AI 판단용. 부대 싸움 값의 합에 영토 몫을 조금 더한다 */
export function factionPower(state: GameState, roster: Roster, factionId: string): number {
  let power = 0
  for (const hs of membersOf(state, factionId)) {
    const hero = roster.byId.get(hs.id)
    if (!hero) continue
    power += combatValue(hero.stats, hero.cls, hs.troops, hs.training, hs.wound, hs.level)
  }
  return Math.round(power + territoriesOf(state, factionId).length * 500)
}

/** 만났거나 소식을 아는 별인가 — 아니면 화면이 이름을 숨긴다 */
export function isStarKnown(state: GameState, id: string): boolean {
  return state.factions[PLAYER_ID]?.discovered[id] !== undefined || !!state.wander?.met.includes(id) || (state.heroes[id]?.faction ?? null) !== null
}

/** 달마다 주는 봉록 — 플레이어를 따르는 별은 뜻으로 모인 사이라 받지 않는다. 별을 모을수록 살림이 무너지지 않게 */
export function salaryOf(state: GameState, hero: Hero, factionId: string | null): number {
  return factionId === PLAYER_ID && starOf(state, hero.id) !== null ? 0 : GRADE_INFO[hero.grade].salary
}

export function fameRank(fame: number): number {
  let rank = 0
  FAME_RANKS.forEach((min, i) => { if (fame >= min) rank = i })
  return rank
}

export function turnLimit(state: GameState): number {
  const limit = DIFFICULTY[state.difficulty].limitYears * 12
  return state.mandate ? Math.max(limit, state.mandate.turn + MANDATE.extraMonths) : limit
}

export function calendar(state: GameState) {
  return calendarOf(state.turn)
}

export function relationOf(state: GameState, a: string, b: string): number {
  return state.factions[a]?.relations[b] ?? 0
}

export function treatyOf(state: GameState, a: string, b: string) {
  const treaty = state.factions[a]?.treaties[b]
  if (!treaty || treaty.until < state.turn) return null
  return treaty
}

export function isAlliedOrTruce(state: GameState, a: string, b: string): boolean {
  return treatyOf(state, a, b) !== null
}

export function territoryDef(id: TerritoryId) {
  return TERRITORY_BY_ID[id]
}

export function neighborOwners(state: GameState, id: TerritoryId): Set<string | null> {
  return new Set(neighborsOf(id).map((n) => state.territories[n.id].owner))
}

/** 전선 영토 — 이웃 가운데 남의 땅이 있는 곳 */
export function isFrontier(state: GameState, id: TerritoryId, factionId: string): boolean {
  return neighborsOf(id).some((n) => state.territories[n.id].owner !== factionId)
}

export function idleOfficers(state: GameState, factionId: string): HeroState[] {
  return membersOf(state, factionId).filter((h) => !h.acted)
}

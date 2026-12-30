// 천도 — 다스리는 동안 찾아오는 이야기. 고르기 전에 치를 값과 얻을 것을 모두 보여 준다.
// 값은 거느린 땅이 늘수록 커져, 넉넉해진 뒤에도 금과 군량을 쓸 자리가 된다.

import { AI_WAR } from './constants'
import { addFame, clamp, gainXp, pushEvent, pushLog } from './mutate'
import { heroMaxTroops, membersOf, PLAYER_ID, territoriesOf } from './query'
import { chance, pickWeighted, shuffleInPlace } from './rng'
import type { GameEvent, GameState, HeroState, Roster } from './types'

export type EpisodeCode = 'refugees' | 'caravan' | 'omen' | 'quarrel' | 'challenger' | 'spy' | 'feast' | 'bard'

/** 고른 뒤 바뀌는 것. gold·food의 음수가 치를 값이다 */
export interface Effect {
  gold?: number
  food?: number
  fame?: number
  order?: number
  commerce?: number
  /** 온 세력의 충성 */
  loyalty?: number
  /** 이야기의 첫째·둘째 인물의 충성 */
  first?: number
  second?: number
  /** 첫째 인물의 경험·부상·병력 */
  xp?: number
  wound?: number
  troops?: number
  /** 이웃 적이 이만큼 출진을 미룬다(달) */
  delay?: number
}
export interface EpisodeChoice {
  id: string
  /** 반드시 일어나는 일 */
  sure?: Effect
  /** 확률로 갈리는 일 */
  odds?: { win: Effect; lose: Effect }
}
interface EpisodeRule {
  weight: number
  /** 필요한 인물 수(주군 제외) */
  heroes: 0 | 1 | 2
  choices: EpisodeChoice[]
}

export const EPISODES: Record<EpisodeCode, EpisodeRule> = {
  refugees: { weight: 3, heroes: 0, choices: [{ id: 'feed', sure: { food: -500, order: 14, fame: 4 } }, { id: 'enlist', sure: { food: -150, troops: 350, order: -4 } }, { id: 'refuse', sure: { order: -8 } }] },
  caravan: { weight: 3, heroes: 0, choices: [{ id: 'invest', sure: { gold: -300 }, odds: { win: { gold: 750 }, lose: {} } }, { id: 'escort', sure: { food: -200, commerce: 30 } }, { id: 'toll', sure: { gold: 180, commerce: -15 } }] },
  omen: { weight: 2, heroes: 0, choices: [{ id: 'rite', sure: { food: -300, order: 10, loyalty: 2 } }, { id: 'boast', odds: { win: { fame: 14 }, lose: { fame: -6 } } }, { id: 'ignore', sure: {} }] },
  quarrel: { weight: 3, heroes: 2, choices: [{ id: 'first', sure: { first: 14, second: -12 } }, { id: 'second', sure: { first: -12, second: 14 } }, { id: 'reconcile', sure: { gold: -180, first: 7, second: 7 } }] },
  challenger: { weight: 2, heroes: 1, choices: [{ id: 'fight', odds: { win: { fame: 10, xp: 60 }, lose: { wound: 25, fame: -2 } } }, { id: 'pay', sure: { gold: -80 } }] },
  spy: { weight: 2, heroes: 0, choices: [{ id: 'mislead', sure: { gold: -150, delay: 4 } }, { id: 'expel', sure: { fame: 4 } }] },
  feast: { weight: 2, heroes: 0, choices: [{ id: 'grand', sure: { gold: -350, loyalty: 7, order: 4 } }, { id: 'modest', sure: { gold: -80, loyalty: 2 } }, { id: 'skip', sure: {} }] },
  bard: { weight: 2, heroes: 0, choices: [{ id: 'sponsor', sure: { gold: -150, fame: 10 } }, { id: 'listen', sure: { fame: 2 } }] },
}

const MONTHLY = 0.14
const REST = 4
/** 땅이 하나 늘 때마다 금·군량이 이만큼 커진다 */
const SCALE = 0.2
const SCALED = ['gold', 'food'] as const

/** 지금 세력의 크기에 맞춘 값 */
export function scaled(state: GameState, o: Effect): Effect {
  const k = 1 + Math.max(0, territoriesOf(state, PLAYER_ID).length - 1) * SCALE
  const next = { ...o }
  for (const key of SCALED) if (next[key]) next[key] = Math.round((next[key]! * k) / 10) * 10
  return next
}

/** 고른 일이 뜻대로 될 확률 */
export function episodeChance(event: GameEvent, choice: EpisodeChoice, roster: Roster): number {
  if (!choice.odds) return 1
  if (event.code === 'challenger') return clamp(0.5 + ((roster.byId.get(event.heroes?.[0] ?? '')?.stats.martial ?? 50) - 75) * 0.015, 0.1, 0.95)
  return event.code === 'caravan' ? 0.65 : 0.6
}

export function canChoose(state: GameState, choice: EpisodeChoice): boolean {
  const f = state.factions[PLAYER_ID]
  const cost = scaled(state, choice.sure ?? {})
  return !!f && f.gold + Math.min(0, cost.gold ?? 0) >= 0 && f.food + Math.min(0, cost.food ?? 0) >= 0
}

/** 달마다 — 몇 달에 한 번 이야기가 찾아온다 */
export function rollEpisode(state: GameState, roster: Roster): void {
  const lands = territoriesOf(state, PLAYER_ID)
  if (lands.length === 0 || state.events.some((e) => e.kind === 'episode' && (!e.resolved || state.turn - e.turn < REST)) || !chance(state, MONTHLY)) return
  const officers = membersOf(state, PLAYER_ID).filter((h) => h.status === 'officer')
  const seen = new Set(state.events.filter((e) => e.kind === 'episode').map((e) => e.code))
  const codes = (Object.keys(EPISODES) as EpisodeCode[]).filter((c) => officers.length >= EPISODES[c].heroes && !seen.has(c))
  const code = pickWeighted(state, codes, (c) => EPISODES[c].weight)
  if (!code) return
  const martial = (h: HeroState) => roster.byId.get(h.id)?.stats.martial ?? 0
  const cast = code === 'challenger' ? [...officers].sort((a, b) => martial(b) - martial(a)) : shuffleInPlace(state, [...officers])
  pushEvent(state, { kind: 'episode', code, territory: state.factions[PLAYER_ID].capital, heroes: cast.slice(0, EPISODES[code].heroes).map((h) => h.id) })
}

function apply(state: GameState, roster: Roster, event: GameEvent, o: Effect): void {
  const f = state.factions[PLAYER_ID]
  const land = state.territories[f.capital]
  f.gold = Math.max(0, f.gold + (o.gold ?? 0))
  f.food = Math.max(0, f.food + (o.food ?? 0))
  if (o.fame) addFame(state, PLAYER_ID, o.fame)
  if (o.order) land.order = clamp(land.order + o.order, 0, 100)
  if (o.commerce) land.commerce = Math.max(0, land.commerce + o.commerce)
  if (o.loyalty) for (const h of membersOf(state, PLAYER_ID)) if (h.status === 'officer') h.loyalty = clamp(h.loyalty + o.loyalty, 0, 100)
  const cast = (event.heroes ?? []).map((id) => state.heroes[id]).filter((h) => h?.faction === PLAYER_ID)
  if (cast[0] && o.first) cast[0].loyalty = clamp(cast[0].loyalty + o.first, 0, 100)
  if (cast[1] && o.second) cast[1].loyalty = clamp(cast[1].loyalty + o.second, 0, 100)
  if (cast[0] && o.xp) gainXp(state, cast[0], o.xp)
  if (cast[0] && o.wound) cast[0].wound = clamp(cast[0].wound + o.wound, 0, 90)
  const lord = roster.byId.get(state.lordId)
  const ls = state.heroes[state.lordId]
  if (o.troops && lord && ls) ls.troops = Math.max(ls.troops, Math.min(heroMaxTroops(lord, ls, state), ls.troops + o.troops))
  if (o.delay) for (const other of Object.values(state.factions)) if (other.alive && !other.isPlayer) other.lastSortie = Math.max(other.lastSortie, state.turn + o.delay - AI_WAR.sortieRest)
}

/** 이야기에 답한다. 확률로 갈리는 일은 event.amount에 됐는지(1) 안 됐는지(0)를 남긴다 */
export function answerEpisode(state: GameState, roster: Roster, event: GameEvent, choiceId: string): boolean {
  const choice = EPISODES[event.code as EpisodeCode]?.choices.find((c) => c.id === choiceId)
  if (!choice || !canChoose(state, choice)) return false
  apply(state, roster, event, scaled(state, choice.sure ?? {}))
  if (choice.odds) {
    const won = chance(state, episodeChance(event, choice, roster))
    event.amount = won ? 1 : 0
    apply(state, roster, event, scaled(state, won ? choice.odds.win : choice.odds.lose))
  }
  pushLog(state, 'episode', { episode: event.code!, choice: choiceId, result: event.amount ?? -1, at: event.territory! }, true)
  return true
}

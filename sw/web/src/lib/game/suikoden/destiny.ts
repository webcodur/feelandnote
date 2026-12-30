// 천도 — 운명의 108성. 판마다 108명이 별을 안고 천하에 흩어진다. 그들을 찾아 모으는 것이 이 게임의 뼈대다.
// destiny[i]는 i번째 별의 주인. 0번(천괴성)은 언제나 플레이어의 주군이다.

import { GRADE_INFO, RECRUIT, SEEK, STAR_TIERS } from './constants'
import { neighborsOf, TERRITORY_IDS, type TerritoryId } from './map'
import { addFame, clamp, gainXp, joinFaction, pushEvent, pushLog } from './mutate'
import { activeStars, heroStateOf, isAlliedOrTruce, PLAYER_ID, starOf, territoriesOf } from './query'
import { chance, pickWeighted, shuffleInPlace } from './rng'
import { sameEra } from './roster'
import { HEAVENLY_COUNT, STAR_COUNT } from './stars'
import type { GameState, Grade, Hero, Roster } from './types'

const HEAVENLY_GRADES: Grade[] = ['SS', 'S', 'A']
const EARTHLY_GRADES: Grade[] = ['A', 'B', 'C']
/** 한 땅에 별이 몰리지 않게 두는 상한. 주군의 고향은 처음 모을 별이 있도록 넉넉히 둔다 */
const PER_LAND = 3
const HOME_STARS = 4

/** 별의 주인 정하기 — 천강성은 이름난 인물, 지살성은 그다음에서 고르되 온 땅에 고루 뿌린다 */
export function drawDestiny(state: GameState, roster: Roster): string[] {
  const lord = roster.byId.get(state.lordId)!
  const taken = new Set<string>([lord.id, ...Object.values(state.factions).map((f) => f.lordId)])
  const count = new Map<TerritoryId, number>()
  const locOf = (h: Hero) => heroStateOf(state, h).loc
  const byLand = new Map<TerritoryId, Hero[]>()
  for (const h of roster.heroes) {
    if (taken.has(h.id)) continue
    const at = locOf(h)
    if (!byLand.has(at)) byLand.set(at, [])
    byLand.get(at)!.push(h)
  }
  const draw = (at: TerritoryId, grades: Grade[] | null): Hero | null => {
    const pool = (byLand.get(at) ?? []).filter((h) => !taken.has(h.id) && (!grades || grades.includes(h.grade)))
    const hero = pickWeighted(state, pool, (h) => 0.3 + h.renown)
    if (!hero) return null
    taken.add(hero.id)
    count.set(at, (count.get(at) ?? 0) + 1)
    return hero
  }
  const fill = (into: Hero[], need: number, grades: Grade[] | null, cap: number) => {
    for (let progress = true; into.length < need && progress;) {
      progress = false
      for (const at of shuffleInPlace(state, TERRITORY_IDS.slice())) {
        if (into.length >= need) break
        if ((count.get(at) ?? 0) >= cap) continue
        const hero = draw(at, grades)
        if (hero) { into.push(hero); progress = true }
      }
    }
  }
  const heavenly: Hero[] = []
  const earthly: Hero[] = []
  for (let i = 0; i < HOME_STARS; i++) {
    const hero = draw(lord.home, EARTHLY_GRADES)
    if (hero) earthly.push(hero)
  }
  fill(heavenly, HEAVENLY_COUNT - 1, HEAVENLY_GRADES, PER_LAND)
  fill(earthly, STAR_COUNT - HEAVENLY_COUNT, EARTHLY_GRADES, PER_LAND)
  // 명부가 작아 자리가 남으면 등급과 상한을 풀어 마저 채운다
  fill(heavenly, HEAVENLY_COUNT - 1, null, Infinity)
  fill(earthly, STAR_COUNT - HEAVENLY_COUNT, null, Infinity)
  const strong = (a: Hero, b: Hero) => b.score - a.score || a.id.localeCompare(b.id)
  return [lord, ...heavenly.sort(strong), ...earthly.sort(strong)].map((h) => h.id)
}

/** 모인 별이 늘면 명성이 오르고, 고비마다 잔치와 함께 세력이 강해진다 */
export function updateStars(state: GameState): void {
  if (!state.factions[PLAYER_ID]) return
  const now = activeStars(state).length
  const before = state.stats.starPeak
  if (now <= before) return
  state.stats.starPeak = now
  addFame(state, PLAYER_ID, (now - before) * SEEK.fame)
  for (const tier of STAR_TIERS) {
    if (before >= tier.need || now < tier.need) continue
    addFame(state, PLAYER_ID, tier.fame)
    pushEvent(state, { kind: 'stars', amount: tier.need })
    pushLog(state, 'stars', { amount: tier.need }, true)
  }
}

/** 우리 땅에서 그곳까지 몇 고을을 지나는가 */
function distanceFromUs(state: GameState, to: TerritoryId): number {
  const dist = new Map<TerritoryId, number>(territoriesOf(state, PLAYER_ID).map((t) => [t.id, 0]))
  const queue = [...dist.keys()]
  for (let i = 0; i < queue.length; i++) {
    if (queue[i] === to) break
    for (const n of neighborsOf(queue[i])) if (!dist.has(n.id)) { dist.set(n.id, dist.get(queue[i])! + 1); queue.push(n.id) }
  }
  return dist.get(to) ?? 9
}

export interface SeekPlan { ok: boolean; code: string; gold: number; chance: number; wait: number }

/** 별을 찾아 사람을 보내기 전에 보여 줄 값과 승산 */
export function seekPlan(state: GameState, roster: Roster, envoy: Hero | null, targetId: string): SeekPlan {
  const f = state.factions[PLAYER_ID]
  const target = roster.byId.get(targetId)
  const plan: SeekPlan = { ok: false, code: 'invalid_officer', gold: 0, chance: 0, wait: 0 }
  if (!f || !target || starOf(state, targetId) === null) return plan
  const hs = heroStateOf(state, target)
  plan.gold = SEEK.gold + distanceFromUs(state, hs.loc) * SEEK.goldPerStep
  if (hs.faction === PLAYER_ID) return { ...plan, code: 'target_not_free' }
  if (hs.status !== 'free' && hs.status !== 'officer') return { ...plan, code: 'star_locked' }
  if (hs.faction && isAlliedOrTruce(state, PLAYER_ID, hs.faction)) return { ...plan, code: 'treaty' }
  const lord = roster.byId.get(state.lordId)
  let p = RECRUIT.base + RECRUIT.star + ((envoy?.stats.charm ?? 50) - 50) * RECRUIT.charm + (f.fame / 1000) * RECRUIT.fame - GRADE_INFO[target.grade].recruitResist
  if (lord?.nat === target.nat) p += RECRUIT.sameNation
  if (lord && sameEra(lord, target)) p += RECRUIT.sameEra
  if (envoy?.prof === target.prof) p += RECRUIT.sameProfession
  // 남의 세력에 몸담은 별은 충성이 깊을수록 돌아서기 어렵다
  if (hs.status === 'officer') p = p * 0.6 - hs.loyalty * 0.002
  plan.chance = clamp(p, RECRUIT.min, RECRUIT.max)
  plan.wait = Math.max(0, (f.discovered[targetId] ?? 0) - state.turn)
  if (state.lastSeek === state.turn) return { ...plan, code: 'seek_done' }
  if (plan.wait > 0) return { ...plan, code: 'target_cooldown' }
  if (!envoy) return plan
  const es = state.heroes[envoy.id]
  if (!es || es.faction !== PLAYER_ID || (es.status !== 'officer' && es.status !== 'lord')) return plan
  if (es.acted) return { ...plan, code: 'already_acted' }
  if (f.gold < plan.gold) return { ...plan, code: 'not_enough_gold' }
  return { ...plan, ok: true, code: 'ok' }
}

/** 별을 찾아 사람을 보낸다(한 달에 한 번). 실패해도 그 별이 누구인지는 알게 된다 */
export function seekStar(state: GameState, roster: Roster, envoyId: string, targetId: string): { ok: boolean; code: string; params?: Record<string, string | number>; heroId?: string } {
  if (state.outcome || state.phase !== 'strategy' || state.battle) return { ok: false, code: 'invalid_officer' }
  const envoy = roster.byId.get(envoyId) ?? null
  const plan = seekPlan(state, roster, envoy, targetId)
  if (!plan.ok || !envoy) return { ok: false, code: plan.code, params: { turns: plan.wait } }
  const f = state.factions[PLAYER_ID]
  const target = roster.byId.get(targetId)!
  const es = state.heroes[envoyId]
  f.gold -= plan.gold
  state.lastSeek = state.turn
  es.acted = true
  es.task = 'recruit'
  gainXp(state, es, SEEK.xp)
  const former = heroStateOf(state, target).faction
  if (chance(state, plan.chance)) {
    joinFaction(state, roster, target, PLAYER_ID, { loc: es.loc, troopRate: 0.3 })
    state.stats.recruited += 1
    if (former && state.factions[former]) {
      const rel = clamp((state.factions[former].relations[PLAYER_ID] ?? 0) - SEEK.poachAnger, -100, 100)
      state.factions[former].relations[PLAYER_ID] = rel
      f.relations[former] = rel
    }
    updateStars(state)
    pushLog(state, 'star_joined', { hero: targetId }, true)
    return { ok: true, code: 'recruit_ok', params: { target: targetId }, heroId: targetId }
  }
  f.discovered[targetId] = state.turn + RECRUIT.cooldown
  return { ok: true, code: 'recruit_fail', params: { target: targetId }, heroId: targetId }
}

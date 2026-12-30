import assert from 'node:assert/strict'
import test from 'node:test'
import { createGame, createPlayerFaction } from './world'
import { buildRoster } from './roster'
import { TERRITORIES, TERRITORY_IDS, neighborsOf } from './map'
import { applyAction, availableActions, createBattle, autoResolve, chooseAction, forecast, foresee, stepAuto, threatsTo, nextActor, startDuel, autoDuel, closeDuel, unitById } from './battle'
import { checkOutcome } from './mutate'
import { adviceFor, assignIdle } from './advice'
import { salaryOf } from './query'
import { endTurn, pendingBlocking } from './turn'
import { runCommand } from './commands'
import { wanderSearch, wanderMove, wanderRaise, wanderResolve } from './wander'
import { saveGame, loadGame, readSaveMeta, clearSave } from './save'
import { resolveEvent } from './events'
import { canChoose, EPISODES, rollEpisode, type EpisodeCode } from './episodes'
import { diplomacyChance, runDiplomacy } from './diplomacy'
import type { GameState, Roster, RosterRow } from './types'
import { DIFFICULTY, STAR_TIERS, STAT_KEYS, WANDER } from './constants'
import { seekPlan, seekStar, updateStars } from './destiny'
import { updateMandate } from './mandate'
import { activeStars, membersOf, rivalCapital, sortieTargets, turnLimit } from './query'
import { checkAttack, finishBattle, launchPlayerAttack } from './war'
import { joinFaction } from './mutate'

function fixtureRoster(): Roster {
  const rows: RosterRow[] = TERRITORY_IDS.flatMap((id, i) => [0, 1, 2].map(j => [
    `test-${id}-${j}`, `Officer ${i}-${j}`, '', j === 1 ? 'scientist' : 'commander', '', 1, 1000 + i, 1080 + i, null,
    STAT_KEYS.map((_, k) => k < 4 ? 60 + (i + j * 7) % 35 : k < 12 ? 70 : 0), 50, 'R', 0, 100,
  ] as RosterRow))
  const roster = buildRoster(rows, '')
  for (const [i, hero] of roster.heroes.entries()) hero.home = TERRITORY_IDS[Math.floor(i / 3)]
  roster.byHome = new Map(TERRITORY_IDS.map(id => [id, roster.heroes.filter(h => h.home === id)]))
  return roster
}
function start(seed = 1234) {
  const roster = fixtureRoster(), state = createGame(roster, { lordId: roster.heroes[0].id, difficulty: 'normal', seed })
  return { roster, state }
}
function raise(state: GameState, roster: Roster) { createPlayerFaction(state, roster, state.wander!.loc) }

test('a seeded realm has every territory, living factions, and deterministic initial state', () => {
  const a = start(), b = start()
  assert.deepEqual(a.state, b.state)
  assert.equal(Object.keys(a.state.territories).length, TERRITORIES.length)
  assert.ok(Object.values(a.state.factions).length > 0)
  for (const faction of Object.values(a.state.factions)) {
    assert.equal(a.state.territories[faction.capital].owner, faction.id)
    assert.equal(a.state.heroes[faction.lordId].faction, faction.id)
  }
})
test('wandering, founding and a development command preserve coherent state', () => {
  const { roster, state } = start()
  const destination = neighborsOf(state.wander!.loc).find(n => !n.sea)!
  const traveled = wanderMove(state, roster, destination.id)
  assert.notEqual(traveled, state)
  assert.equal(state.turn, 0)
  assert.equal(traveled.turn, 1)
  assert.equal(traveled.wander!.loc, destination.id)
  if (traveled.wander!.encounter) {
    const resolved = wanderResolve(traveled, roster, 'leave')
    assert.equal(resolved.wander!.encounter!.resolved, true)
  }
  raise(state, roster)
  assert.equal(state.phase, 'strategy')
  assert.equal(state.playerFaction, 'player')
  const hs = state.heroes[state.lordId], at = state.territories[hs.loc]
  const before = at.farm
  const result = runCommand(state, roster, 'player', { kind: 'farm', heroId: hs.id })
  assert.equal(result.ok, true)
  assert.ok(at.farm > before)
  assert.equal(runCommand(state, roster, 'player', { kind: 'farm', heroId: hs.id }).ok, false)
})
test('unresolved decisions block a month and visitor acceptance is applied once', () => {
  const { roster, state } = start(); raise(state, roster)
  const at = state.heroes[state.lordId].loc, visitor = roster.heroes.find(hero => hero.home !== at && !state.heroes[hero.id])!
  assert.notEqual(visitor.home, at)
  state.events.push({ id: 900, turn: state.turn, resolved: false, kind: 'visitor', heroId: visitor.id, territory: at })
  assert.equal(endTurn(state, roster), state)
  const next = resolveEvent(state, roster, 900, 'accept')
  assert.equal(next.heroes[visitor.id].faction, 'player')
  assert.equal(next.heroes[visitor.id].loc, at)
  assert.equal(pendingBlocking(next).length, 0)
  assert.equal(resolveEvent(next, roster, 900, 'accept'), next)
})
test('automatic battles and duels terminate with finite, nonnegative troop state', () => {
  const { roster, state } = start(); raise(state, roster)
  const target = TERRITORY_IDS.find(id => !state.territories[id].owner)!
  const battle = createBattle(state, roster, { territory: target, from: state.heroes[state.lordId].loc, attacker: 'player', defender: null, attackerIds: [state.lordId], playerSide: 'attacker', kind: 'invasion' })
  const a = battle.units.find(u => u.side === 'attacker')!, b = battle.units.find(u => u.side === 'defender')!
  battle.duel = startDuel(state, a, b, 'a')
  autoDuel(battle, state); assert.equal(battle.duel?.done, true)
  closeDuel(battle); assert.equal(battle.duel, null)
  autoResolve(battle, state)
  assert.ok(battle.result)
  for (const unit of battle.units) assert.ok(Number.isFinite(unit.troops) && unit.troops >= 0)
})
test('the forecast shown before a strike always contains the strike that follows', () => {
  const { roster, state } = start(4242)
  let seen = 0
  for (let round = 0; round < 12; round++) {
    const heroes = Object.values(state.heroes).filter((h) => h.troops > 100).slice(round * 2, round * 2 + 12).map((h) => h.id)
    if (heroes.length < 4) break
    const half = heroes.length >> 1
    const b = createBattle(state, roster, { territory: TERRITORY_IDS[round], from: null, attacker: null, defender: null, attackerIds: heroes.slice(0, half), defenderIds: heroes.slice(half), playerSide: null, kind: 'invasion' })
    for (let step = 0; step < 200 && !b.result; step++) {
      const actor = nextActor(b)
      if (!actor) break
      const action = chooseAction(b, state, actor)
      const target = action.target ? unitById(b, action.target) : undefined
      const kind = action.kind === 'attack' || action.kind === 'skill' ? action.kind : null
      const usable = !!kind && !!target && !actor.statuses.confused && availableActions(b, actor)[kind].includes(target)
      const f = usable ? forecast(b, actor, target!, kind!) : null
      const before = target?.troops ?? 0
      const troops = new Map(b.units.map((u) => [u.heroId, u.troops]))
      const fx = b.fxSeq
      applyAction(b, state, action)
      if (b.duel) { autoDuel(b, state); if (b.duel) closeDuel(b) }
      if (!f || b.fxSeq === fx) continue
      seen++
      // 화면에 뜨는 부대별 숫자는 실제로 줄어든 병력과 같다(되받은 몫 포함)
      if (action.kind === 'attack') for (const [id, n] of Object.entries(b.fx?.hits ?? {})) assert.equal(troops.get(id)! - unitById(b, id)!.troops, n)
      if (b.fx?.skill === 'fire') assert.deepEqual(Object.keys(b.fx.hits!).sort(), [...b.fx.targets].sort())
      const change = Math.abs(unitById(b, target!.heroId)!.troops - before)
      const top = f.crit > 0 ? Math.ceil(f.max * 1.5) + 1 : f.max
      assert.ok(change >= f.min - 1 && change <= Math.min(top, before + f.max) + 1, `${kind} ${actor.skill}: ${change} not in ${f.min}~${top}`)
    }
  }
  assert.ok(seen > 30, `only ${seen} strikes checked`)
})

test('what the screen says a unit will do is what it does', () => {
  const { roster, state } = start(77)
  const heroes = Object.values(state.heroes).filter((h) => h.troops > 100).slice(0, 12).map((h) => h.id)
  const b = createBattle(state, roster, { territory: TERRITORY_IDS[0], from: null, attacker: null, defender: null, attackerIds: heroes.slice(0, 6), defenderIds: heroes.slice(6), playerSide: null, kind: 'invasion' })
  let struck = 0
  for (let step = 0; step < 300 && !b.result; step++) {
    const actor = nextActor(b)!
    const plan = foresee(b, actor)
    const before = state.rngState
    const warned = [...threatsTo(b, actor.side === 'attacker' ? 'defender' : 'attacker')].filter(([, list]) => list.some((x) => x.from === actor.heroId)).map(([id]) => id)
    assert.equal(state.rngState, before)
    stepAuto(b, state)
    if (b.duel) { autoDuel(b, state); if (b.duel) closeDuel(b); continue }
    if (plan.kind !== 'attack' || !warned.length) continue
    assert.equal(b.fx?.actor, actor.heroId)
    assert.deepEqual(b.fx?.targets, warned)
    struck++
  }
  assert.ok(struck > 5)
})

test('every episode choice changes only what it promised and never blocks the month', () => {
  const { roster, state } = start(9); raise(state, roster)
  state.phase = 'strategy'
  const officers = roster.heroes.filter((h) => !state.heroes[h.id]).slice(0, 2)
  for (const h of officers) state.heroes[h.id] = { ...state.heroes[state.lordId], id: h.id, status: 'officer', loyalty: 60 }
  for (const [code, rule] of Object.entries(EPISODES)) for (const choice of rule.choices) {
    const g = structuredClone(state)
    g.events = [{ id: 1, turn: g.turn, resolved: false, kind: 'episode', code, territory: g.factions.player.capital, heroes: officers.slice(0, rule.heroes).map((h) => h.id) }]
    assert.equal(pendingBlocking(g).length, 1)
    const poor = structuredClone(g); poor.factions.player.gold = 0; poor.factions.player.food = 0
    const pays = (choice.sure?.gold ?? 0) < 0 || (choice.sure?.food ?? 0) < 0
    assert.equal(canChoose(poor, choice), !pays)
    const next = resolveEvent(g, roster, 1, `ep:${choice.id}`)
    assert.equal(pendingBlocking(next).length, 0, `${code}/${choice.id}`)
    if (!choice.odds) {
      assert.equal(next.factions.player.gold - g.factions.player.gold, choice.sure?.gold ?? 0)
      assert.equal(next.factions.player.food - g.factions.player.food, choice.sure?.food ?? 0)
    }
  }
  let seen = 0
  for (let i = 0; i < 200; i++) { state.turn += 1; rollEpisode(state, roster); for (const e of state.events) if (!e.resolved && e.kind === 'episode') { e.resolved = true; seen++ } ; state.events = state.events.filter((e) => state.turn - e.turn < 12) }
  assert.ok(seen > 8 && seen < 45, `${seen} episodes in 200 months`)
})

test('diplomatic orders spend an officer action and gifts transfer only their stated cost', () => {
  const { roster, state } = start(); raise(state, roster)
  const target = Object.values(state.factions).find(f => !f.isPlayer)!
  const before = state.factions.player.gold, theirBefore = target.gold
  const hero = roster.byId.get(state.lordId)!
  assert.equal(diplomacyChance(state, roster, hero, target.id, 'gift'), 1)
  const result = runDiplomacy(state, roster, hero.id, target.id, 'gift')
  assert.equal(result.ok, true)
  assert.equal(before - state.factions.player.gold, target.gold - theirBefore)
  assert.equal(runDiplomacy(state, roster, hero.id, target.id, 'gift').ok, false)
})
test('defeat, unification and time limit resolve immediately', () => {
  for (const kind of ['fallen', 'unified', 'timeout'] as const) {
    const { roster, state } = start(); raise(state, roster)
    if (kind === 'fallen') state.stats.exiles = DIFFICULTY[state.difficulty].comebacks
    if (kind === 'fallen') for (const t of Object.values(state.territories)) if (t.owner === 'player') t.owner = null
    if (kind === 'unified') for (const faction of Object.values(state.factions)) if (!faction.isPlayer) faction.alive = false
    if (kind === 'timeout') state.turn = DIFFICULTY[state.difficulty].limitYears * 12
    assert.equal(checkOutcome(state)?.kind, kind)
    assert.equal(state.phase, 'result')
  }
})
test('autosave restores the exact RNG and rejects malformed or obsolete save data', () => {
  const values = new Map<string, string>()
  const storage: Storage = { get length() { return values.size }, clear: () => values.clear(), getItem: k => values.get(k) ?? null, setItem: (k, v) => { values.set(k, v) }, removeItem: k => { values.delete(k) }, key: i => [...values.keys()][i] ?? null }
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window')
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage: storage } })
  try {
    const { roster, state } = start()
    assert.equal(saveGame(state), true)
    assert.deepEqual(loadGame(roster), state)
    assert.equal(readSaveMeta()?.lordId, state.lordId)
    const [key] = values.keys(); values.set(key, '{broken')
    assert.equal(loadGame(roster), null); assert.equal(readSaveMeta(), null)
    values.set(key, JSON.stringify({ ...state, version: 1 }))
    assert.equal(loadGame(roster), null)
    values.set(key, JSON.stringify({ ...state, phase: 'battle', battle: { units: [null] } }))
    assert.equal(loadGame(roster), null)
    storage.setItem = () => { throw new Error('Storage quota exceeded') }
    assert.equal(saveGame(state), false)
    clearSave(); assert.equal(values.size, 0)
  } finally {
    if (original) Object.defineProperty(globalThis, 'window', original)
    else Reflect.deleteProperty(globalThis, 'window')
  }
})

test('multiple seeded campaigns reach an ending without unresolved event loops or invalid numbers', () => {
  const roster = fixtureRoster()
  for (const difficulty of ['easy', 'normal', 'hard'] as const) for (const seed of [1, 42, 2026]) {
    let state = createGame(roster, { lordId: roster.heroes[0].id, difficulty, seed })
    raise(state, roster)
    let steps = 0
    const limit = DIFFICULTY[difficulty].limitYears * 12
    const initialAiLands = Object.values(state.territories).filter(t => t.owner && t.owner !== 'player').length
    let maxAiLands = initialAiLands
    while (!state.outcome && steps++ <= limit + 200) {
      for (let decisions = 0; decisions < 100; decisions++) {
        const event = state.events.find(e => !e.resolved)
        if (!event || state.outcome) break
        const choice = event.kind === 'invaded' ? 'auto' : event.kind === 'visitor' ? 'accept' : event.kind === 'proposal' ? 'decline' : event.kind === 'discontent' ? 'persuade' : event.kind === 'episode' ? `ep:${EPISODES[event.code as EpisodeCode].choices.find((c) => canChoose(state, c))!.id}` as const : 'ok'
        const next = resolveEvent(state, roster, event.id, choice)
        assert.notEqual(next, state, `Event stuck: ${difficulty}/${seed}/${event.kind}`)
        state = next
      }
      if (state.outcome) break
      if (state.phase === 'wander') {
        // 마지막 땅을 잃고 다시 나선 길 — 잠시 떠돌다 설 수 있는 곳에서 깃발을 세운다
        const raised = wanderRaise(state, roster)
        state = raised !== state ? raised : wanderMove(state, roster, neighborsOf(state.wander!.loc).find(n => !n.sea)?.id ?? neighborsOf(state.wander!.loc)[0].id)
        continue
      }
      const next = endTurn(state, roster)
      assert.equal(next.turn, state.turn + 1)
      state = next
      maxAiLands = Math.max(maxAiLands, Object.values(state.territories).filter(t => t.owner && t.owner !== 'player').length)
      for (const territory of Object.values(state.territories)) for (const key of ['population', 'farm', 'commerce', 'walls', 'order', 'militia'] as const) assert.ok(Number.isFinite(territory[key]) && territory[key] >= 0, key)
      for (const hero of Object.values(state.heroes)) assert.ok(Number.isFinite(hero.troops) && hero.troops >= 0)
    }
    assert.ok(state.outcome, `${difficulty}/${seed} never ended`)
    assert.ok(maxAiLands > initialAiLands, `${difficulty}/${seed}: AI never expanded`)
    assert.equal(state.phase, 'result')
    assert.equal(runCommand(state, roster, 'player', { kind: 'farm', heroId: state.lordId }).ok, false)
  }
})

test('destiny scatters 108 distinct stars and never hands one to a rival lord', () => {
  const { roster, state } = start()
  assert.equal(state.destiny.length, 108)
  assert.equal(new Set(state.destiny).size, 108)
  assert.equal(state.destiny[0], state.lordId)
  for (const id of state.destiny) assert.ok(roster.byId.has(id))
  const lords = new Set(Object.values(state.factions).map(f => f.lordId))
  assert.ok(state.destiny.every(id => !lords.has(id)))
  assert.deepEqual(activeStars(state), [state.lordId])
})
test('seeking a star costs gold once a month, and gathered stars raise fame and tiers only once', () => {
  const { roster, state } = start(); raise(state, roster)
  const envoy = roster.byId.get(state.lordId)!
  const free = state.destiny.filter(id => (state.heroes[id]?.status ?? 'free') === 'free')
  const plan = seekPlan(state, roster, envoy, free[0]), gold = state.factions.player.gold
  assert.equal(plan.ok, true)
  assert.equal(seekStar(state, roster, envoy.id, free[0]).ok, true)
  assert.equal(state.factions.player.gold, gold - plan.gold)
  state.heroes[envoy.id].acted = false
  assert.equal(seekStar(state, roster, envoy.id, free[1]).code, 'seek_done')
  assert.equal(seekPlan(state, roster, envoy, roster.heroes.find(h => !state.destiny.includes(h.id))!.id).ok, false)
  for (const id of free.slice(1, STAR_TIERS[0].need + 1)) joinFaction(state, roster, roster.byId.get(id)!, 'player', { loc: state.heroes[state.lordId].loc })
  updateStars(state)
  const fame = state.factions.player.fame
  assert.equal(state.events.filter(e => e.kind === 'stars').length, 1)
  updateStars(state)
  assert.equal(state.factions.player.fame, fame)
})
test('losing the last land sends the lord wandering with companions until comebacks run out', () => {
  const { roster, state } = start(); raise(state, roster)
  const at = state.heroes[state.lordId].loc
  for (const hero of roster.heroes.filter(h => !state.heroes[h.id]).slice(0, 7)) joinFaction(state, roster, hero, 'player', { loc: at })
  state.territories[at].owner = null
  assert.equal(checkOutcome(state), null)
  assert.equal(state.phase, 'wander')
  assert.equal(state.playerFaction, null)
  assert.equal(state.factions.player, undefined)
  assert.equal(state.wander!.party.length, 5)
  assert.equal(membersOf(state, 'player').length, 0)
  assert.equal(state.territories[state.wander!.loc].owner, null)
  const again = wanderRaise(state, roster)
  assert.equal(again.phase, 'strategy')
  assert.equal(membersOf(again, 'player').length, 6)
  again.stats.exiles = DIFFICULTY[again.difficulty].comebacks
  for (const t of Object.values(again.territories)) if (t.owner === 'player') t.owner = null
  assert.equal(checkOutcome(again)?.kind, 'fallen')
})
test('the mandate names a rival, opens a direct march on its capital, and taking it wins', () => {
  const { roster, state } = start(); raise(state, roster)
  updateMandate(state, roster); assert.equal(state.mandate, null)
  const before = turnLimit(state)
  state.turn = before - 1
  state.factions.player.fame = DIFFICULTY[state.difficulty].mandateFame
  updateMandate(state, roster)
  const capital = rivalCapital(state)!, from = state.heroes[state.lordId].loc
  assert.ok(capital && turnLimit(state) > before)
  assert.ok(sortieTargets(state, from).includes(capital))
  assert.equal(checkAttack(state, 'player', from, capital).ok, true)
  state.heroes[state.lordId].acted = false
  assert.equal(launchPlayerAttack(state, roster, from, capital, [state.lordId]).ok, true)
  state.battle!.result = 'attacker'
  finishBattle(state, roster)
  assert.equal(state.outcome?.kind, 'mandate')
})
test('commanding a defense returns to the strategy phase so the month can go on', () => {
  const { roster, state } = start(); raise(state, roster)
  const at = state.heroes[state.lordId].loc
  const enemy = Object.values(state.factions).find(f => !f.isPlayer)!
  const force = membersOf(state, enemy.id).slice(0, 2).map(h => h.id)
  state.events.push({ id: 901, turn: state.turn, resolved: false, kind: 'invaded', factionId: enemy.id, territory: at, from: enemy.capital, attackers: force })
  const fought = resolveEvent(state, roster, 901, 'command')
  assert.ok(fought.battle)
  fought.battle!.result = 'defender'
  finishBattle(fought, roster)
  assert.equal(fought.phase, 'strategy')
  for (const e of fought.events) e.resolved = true
  assert.equal(endTurn(fought, roster).turn, fought.turn + 1)
})
test('the first month always brings a person, and dry months never run past the cap', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const { roster, state } = start(seed)
    let s = wanderSearch(state, roster), dry = 0
    assert.equal(s.wander!.encounter!.kind, 'hero')
    for (let i = 0; i < 12; i++) {
      s = wanderSearch(s, roster)
      const e = s.wander!.encounter!
      dry = e.kind === 'hero' || e.kind === 'rumor' ? 0 : dry + 1
      if (s.wander!.met.length < 3) assert.ok(dry <= WANDER.dryMax)
    }
  }
})
test('advice is always something the engine accepts, and stars draw no salary', () => {
  const { roster, state } = start(77); raise(state, roster)
  let s = state
  for (let i = 0; i < 24; i++) {
    const a = adviceFor(s, roster)
    if (a.kind === 'march') {
      const d = structuredClone(s)
      assert.equal(launchPlayerAttack(d, roster, a.from, a.to, a.ids, a.siege).ok, true)
    } else if (a.kind === 'seek') {
      const before = s.factions.player.gold
      assert.equal(seekStar(s, roster, a.envoyId, a.targetId).ok, true)
      assert.equal(s.factions.player.gold, before - a.gold)
    }
    assignIdle(s, roster)
    for (const e of s.events) e.resolved = true
    s = endTurn(s, roster)
    if (s.phase !== 'strategy') break
  }
  for (const id of activeStars(s)) assert.equal(salaryOf(s, roster.byId.get(id)!, 'player'), 0)
})

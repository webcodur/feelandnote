/*
  천도 v2 — 출진 채비. 출발지·부대를 고르고 우리 전력과 적 수비력을 견준다.
*/
'use client'

import { useMemo, useState } from 'react'
import { Check, Link2, Swords } from 'lucide-react'
import { armyPower, armyStrength, defensePower, defenseStrength, sortieRatio, unitPower } from '@/lib/game/suikoden/ai'
import { isBonded } from '@/lib/game/suikoden/battle'
import { roundsToBreak } from '@/lib/game/suikoden/power'
import { BATTLE, CLASSES, SIEGE } from '@/lib/game/suikoden/constants'
import { type TerritoryId } from '@/lib/game/suikoden/map'
import { heroMaxTroops, officersAt, PLAYER_ID, rivalCapital, sortieTargets } from '@/lib/game/suikoden/query'
import type { GameState } from '@/lib/game/suikoden/types'
import { checkAttack, siegeCost, sortieCandidates, sortieFood } from '@/lib/game/suikoden/war'
import { makeNames, useCheondo } from '../context'
import { num } from '../i18n'
import { Chip, GameButton, Heading, Meter, PanelBody, PanelFoot, PanelTitle, Rail } from '../ui/Frame'
import { ClassBadge, GradeBadge, Portrait } from '../ui/HeroBits'
import { Modal } from '../ui/Overlay'
import { INK } from '../ui/theme'

interface SortiePanelProps {
  game: GameState
  target: TerritoryId | null
  from: TerritoryId | null
  /** 다음 할 일이 골라 준 부대 */
  preset?: { ids: string[]; siege: boolean } | null
  onClose: () => void
  onLaunch: (from: TerritoryId, target: TerritoryId, ids: string[], siege: boolean) => void
}

/** 결전에는 온 땅의 무장이 후보라 수백 명이 될 수 있다 — 강한 순으로 이만큼만 보인다 */
const READY_SHOWN = 36

export default function SortiePanel(props: SortiePanelProps) {
  return (
    <Modal open={!!props.target} onClose={props.onClose} width={680}>
      {props.target && <SortieBody key={`${props.target}-${props.from}`} {...props} target={props.target} />}
    </Modal>
  )
}

function SortieBody({ game, target: initialTarget, from: initialFrom, preset, onClose, onLaunch }: SortiePanelProps & { target: TerritoryId }) {
  const { T, locale, roster, sfx } = useCheondo()
  const names = useMemo(() => makeNames(roster, locale, T, game), [roster, locale, T, game])
  const [target, setTarget] = useState<TerritoryId>(initialTarget)
  const sources = useMemo(() => Object.values(game.territories)
    .filter((t) => t.owner === PLAYER_ID && sortieTargets(game, t.id).includes(target))
    .map((t) => t.id), [game, target])
  const [from, setFrom] = useState<TerritoryId | null>(initialFrom && sources.includes(initialFrom) ? initialFrom : sources[0] ?? null)
  const targets = useMemo(() => (from ? sortieTargets(game, from) : []), [game, from])
  const ready = useMemo(() => (from ? sortieCandidates(game, PLAYER_ID, from, target) : [])
    .map((hs) => ({ hs, hero: roster.byId.get(hs.id)! }))
    .filter((x) => x.hero)
    .sort((a, b) => unitPower(game, roster, b.hs) - unitPower(game, roster, a.hs))
    .slice(0, READY_SHOWN), [game, from, target, roster])
  const [picked, setPicked] = useState<string[]>(() => preset?.ids ?? ready.slice(0, BATTLE.maxUnits).map((x) => x.hs.id))
  const check = from ? checkAttack(game, PLAYER_ID, from, target) : { ok: false, code: 'not_own_territory' }
  const army = picked.map((id) => game.heroes[id]).filter(Boolean)
  const ours = armyPower(game, roster, army)
  const gold = game.factions[PLAYER_ID].gold
  const machineCost = siegeCost(game, target)
  const machineUseful = game.territories[target].walls >= SIEGE.minWalls
  const [wantSiege, setWantSiege] = useState(preset?.siege ?? false)
  const siege = wantSiege && machineUseful && gold >= machineCost
  const theirs = defensePower(game, roster, target, siege)
  const ratio = army.length > 0 ? sortieRatio(game, roster, army, target, siege) : 0
  // 소모전으로는 밀리지 않아도 제한 합 안에 성을 떨어뜨리지 못할 만큼 치는 힘이 약한가
  const slowBreak = army.length > 0 && roundsToBreak(armyStrength(game, roster, army), defenseStrength(game, roster, target, siege)) > BATTLE.effectiveRounds * 1.15
  // 헤드리스 대조(.artifacts 보정)로 비 1.05 언저리가 승률 7할쯤이다
  const advantage = ratio < 0.85 ? 0 : ratio < 1.05 ? 1 : ratio < 1.5 ? 2 : 3
  const food = sortieFood(game, picked)
  const foodOk = game.factions[PLAYER_ID].food >= food
  const toggle = (id: string) => {
    sfx('pick')
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= BATTLE.maxUnits ? p : [...p, id]))
  }
  const owner = game.territories[target].owner
  const error = !check.ok ? T.sortie.errors[check.code] : picked.length === 0 ? T.sortie.errors.no_units : !foodOk ? T.sortie.errors.not_enough_food : null
  // 이긴 부대는 새 땅에 눌러앉는다 — 출발지가 비면 쉽게 떨어진다
  const leavesEmpty = !!from && picked.length > 0 && officersAt(game, from, PLAYER_ID).every((h) => picked.includes(h.id))

  return (
    <>
      <PanelTitle title={T.sortie.title} sub={`${from ? names.territory(from) : '—'} → ${names.territory(target)} · ${owner ? names.faction(owner) : T.neutral}`} />
      <PanelBody>
        {/* 고를 것이 하나뿐이면 제목 줄(출발 → 목표)이 이미 말해 주므로 줄을 세우지 않는다 */}
        {(sources.length > 1 || targets.length > 1) && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-1.5">
            <span className="w-11 shrink-0 text-xs font-medium text-cd-sub">{T.sortie.from}</span>
            <Rail className="min-w-0 flex-1 gap-1.5" label={T.sortie.from}>
            {sources.map((id) => (
              <Chip
                key={id}
                active={from === id}
                onClick={() => {
                  setFrom(id)
                  setPicked(sortieCandidates(game, PLAYER_ID, id, target)
                    .sort((a, b) => unitPower(game, roster, b) - unitPower(game, roster, a))
                    .slice(0, BATTLE.maxUnits).map((h) => h.id))
                }}
              >
                {names.territory(id)}
              </Chip>
            ))}
            </Rail>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-11 shrink-0 text-xs font-medium text-cd-sub">{T.sortie.to}</span>
            <Rail className="min-w-0 flex-1 gap-1.5" label={T.sortie.to}>
            {targets.map((id) => <Chip key={id} active={target === id} onClick={() => {
              setTarget(id)
              // 결전은 온 땅에서, 여느 출진은 출발지에서만 — 목표를 바꾸면 부대를 다시 고른다
              if (from) setPicked(sortieCandidates(game, PLAYER_ID, from, id).sort((a, b) => unitPower(game, roster, b) - unitPower(game, roster, a)).slice(0, BATTLE.maxUnits).map((h) => h.id))
            }}>{names.territory(id)}</Chip>)}
            </Rail>
          </div>
        </div>
        )}

        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-control border border-cd-line bg-black/20 p-3">
          <div>
            <p className="text-xs text-cd-sub">{T.sortie.ourPower}</p>
            <p className="text-xl font-bold tabular-nums text-cd-jade">{num(locale, ours)}</p>
          </div>
          <span className={`rounded-full border px-3 py-1 text-sm font-semibold ${advantage >= 2 ? 'border-cd-jade bg-cd-jade/15 text-cd-jade-text' : advantage === 0 ? 'border-cd-seal bg-cd-seal/20 text-cd-seal-text' : 'border-cd-line-strong bg-cd-gold/10 text-cd-gold-bright'}`}>
            {T.sortie.advantage[advantage]}
          </span>
          <div className="text-right">
            <p className="text-xs text-cd-sub">{T.sortie.enemyPower}</p>
            <p className="text-xl font-bold tabular-nums text-cd-seal-bright">{num(locale, theirs)}</p>
          </div>
          {/* 막대는 승산 비를 그린다 — 가운데를 넘으면 유리 */}
          <div className="relative col-span-3 flex h-2 overflow-hidden rounded-full" aria-hidden>
            <div className="transition-[width] duration-300 ease-out" style={{ width: `${(ratio / (1 + ratio)) * 100}%`, background: INK.jade }} />
            <div className="flex-1" style={{ background: INK.seal }} />
            <span className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-cd-panel" />
          </div>
          {slowBreak && <p className="col-span-3 text-sm leading-snug text-cd-warn">{T.sortie.slowBreak}</p>}
        </div>

        {target === rivalCapital(game) && <p className="text-sm font-bold leading-relaxed text-cd-gold-bright">{T.sortie.expedition}</p>}

        <div>
          <Heading className="mb-1.5" right={<span className={`text-xs tabular-nums ${foodOk ? 'text-cd-sub' : 'text-cd-seal-bright'}`}>{T.sortie.supply(food)}</span>}>{T.sortie.pick(picked.length, BATTLE.maxUnits)}</Heading>
          {/* 휴대폰도 두 칸 — 여섯 부대가 한 화면에 들어오게 */}
          <div className="grid grid-cols-2 gap-1.5">
            {ready.length === 0 && <p className="col-span-2 text-sm text-cd-mute">{T.sortie.noSource}</p>}
            {ready.map(({ hs, hero }) => {
              const on = picked.includes(hs.id)
              const max = heroMaxTroops(hero, hs, game)
              // 고른 사람 가운데 인연 있는 이 — 아직 안 고른 사람에게도 띄워 함께 데려갈지 보게 한다
              const friend = picked.map((id) => roster.byId.get(id)).find((x) => x && isBonded(hero, x))
              return (
                <button
                  key={hs.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(hs.id)}
                  className={`relative flex min-w-0 items-center gap-2 rounded-control border p-1.5 text-left sm:gap-2.5 sm:pr-2.5 ${on ? 'border-cd-gold-bright bg-cd-gold/15 hover:bg-cd-gold/25' : 'border-cd-hair bg-white/[0.02] hover:border-cd-gold hover:bg-cd-gold/[0.08]'}`}
                >
                  <span className="relative shrink-0">
                    <Portrait hero={hero} size={44} ring={on} />
                    {on && <span className="absolute -bottom-1 -right-1 grid size-5 place-items-center rounded-full bg-cd-gold-bright text-cd-ink" aria-hidden><Check size={14} strokeWidth={3} /></span>}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-center gap-1"><span className="min-w-0 truncate text-sm font-bold text-cd-text">{hero.name}</span><GradeBadge grade={hero.grade} className="shrink-0" /><ClassBadge cls={hero.cls} className="shrink-0 max-sm:hidden" /></span>
                    <span className="flex items-center gap-2 text-xs text-cd-sub">
                      {/* 휴대폰은 이름 줄이 좁아 병과 표지를 이 줄로 내린다 */}
                      <span>{CLASSES[hero.cls].row === 0 ? T.battle.front : T.battle.back}</span>
                      <span className="tabular-nums">{num(locale, hs.troops)}</span>
                      {friend && <span className="ml-auto flex shrink-0 items-center gap-0.5 font-bold text-cd-jade-text" title={T.sortie.bond(friend.name)}><Link2 size={14} aria-hidden /><span className="max-sm:sr-only">{T.battle.forecast.factors.bond}</span></span>}
                    </span>
                    <Meter value={hs.troops} max={max} color={INK.jade} height={4} className="mt-1" />
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {machineUseful && (
          <label className={`flex items-center gap-2.5 rounded-control border px-3 py-2 min-h-14 ${gold >= machineCost ? 'cursor-pointer hover:border-cd-gold hover:bg-cd-gold/[0.08]' : 'cursor-not-allowed opacity-50'} ${siege ? 'border-cd-gold-bright bg-cd-gold/15' : 'border-cd-hair bg-white/[0.02]'}`}>
            <input type="checkbox" checked={siege} disabled={gold < machineCost} onChange={(e) => { sfx('pick'); setWantSiege(e.target.checked) }} className="size-5 shrink-0 accent-cd-gold" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-cd-text">{T.sortie.siege}</span>
              <span className="block text-xs leading-snug text-cd-sub">{T.sortie.siegeDesc(game.territories[target].walls, Math.round(game.territories[target].walls * SIEGE.wallsLeft))}</span>
            </span>
            <span className="shrink-0 text-sm font-bold tabular-nums" style={{ color: gold >= machineCost ? INK.goldBright : INK.sealBright }}>{T.sortie.siegeCost(machineCost)}</span>
          </label>
        )}

      </PanelBody>
      <PanelFoot>
        {/* 결정에 걸리는 말은 버튼 곁에 — 부대 목록이 길어도 보인다 */}
        {(error || (leavesEmpty && from)) && (
          <p role="status" className={`w-full text-sm leading-snug sm:w-auto sm:flex-1 ${error ? 'text-cd-seal-bright' : 'text-cd-warn'}`}>{error ?? (from ? T.sortie.leavesEmpty(names.territory(from)) : '')}</p>
        )}
        <GameButton variant="quiet" onClick={onClose}>{T.cancel}</GameButton>
        <GameButton variant="danger" blocked={error ?? null} onClick={() => from && onLaunch(from, target, picked, siege)}>
          <Swords size={18} aria-hidden />{T.sortie.start}
        </GameButton>
      </PanelFoot>
    </>
  )
}

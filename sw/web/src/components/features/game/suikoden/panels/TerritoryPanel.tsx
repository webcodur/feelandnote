/*
  천도 v2 — 영토 살피기. 우리 땅이면 무장에게 일을 맡기고, 남의 땅이면 형편을 보고 출진·외교로 잇는다.
  명령을 누르면 맡길 무장 목록이 나오고, 무장마다 기대치를 보여 준다. 여러 명에게 잇달아 맡길 수 있다.
*/
'use client'

import { MapPin } from 'lucide-react'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ArrowLeft, Beer, Castle, Coins, Crown, Drama, Gift, GraduationCap, Hammer, HandHeart, Handshake, Landmark, MoveRight,
  Search, ShieldAlert, Ship, Sprout, Store, Swords, Target, Tent, UserCheck, UserPlus, UsersRound, Wheat, X,
} from 'lucide-react'
import { defensePower } from '@/lib/game/suikoden/ai'
import { pickDefenders } from '@/lib/game/suikoden/battle'
import {
  canRecruitByFame, previewGain, recruitChance, runCommand, searchChance, type Command, type CommandResult, type DevTask,
} from '@/lib/game/suikoden/commands'
import { BUILDINGS, COMMANDS, DEV_MAX, GRADE_INFO, BUILDING_EFFECT, LOYALTY } from '@/lib/game/suikoden/constants'
import { isSeaRoute, neighborsOf, REGIONS, TERRITORY_BY_ID, type TerritoryId } from '@/lib/game/suikoden/map'
import {
  canBuildHere, freeHeroesAt, hasBuilding, heroMaxTroops, marchableNeighbors, officersAt, PLAYER_ID, sortieTargets, starOf, usedSlots,
} from '@/lib/game/suikoden/query'
import { territoryIncome } from '@/lib/game/suikoden/turn'
import type { BuildingType, GameState, Hero, HeroState } from '@/lib/game/suikoden/types'
import { sortieCandidates } from '@/lib/game/suikoden/war'
import { makeNames, useCheondo } from '../context'
import { num } from '../i18n'
import { Chip, CommandTile, GameButton, Heading, IconButton, Meter, Seal, Toggle } from '../ui/Frame'
import { isLayerOpen } from '../ui/layers'
import { territoryArt } from '../ui/art'
import { ClassBadge, GradeBadge, Portrait, StarBadge } from '../ui/HeroBits'
import { INK } from '../ui/theme'
import { resultToast } from './resultText'

export type Act = (fn: (draft: GameState) => CommandResult) => CommandResult

interface TerritoryPanelProps {
  game: GameState
  territory: TerritoryId
  act: Act
  onSortie: (target: TerritoryId, from?: TerritoryId) => void
  onDiplomacy: (factionId: string) => void
  onClose: () => void
}

export const BUILDING_ICON: Record<BuildingType, ReactNode> = {
  farmland: <Wheat size={16} />, market: <Store size={16} />, barracks: <Tent size={16} />, fortress: <Castle size={16} />,
  tavern: <Beer size={16} />, academy: <GraduationCap size={16} />, temple: <Landmark size={16} />, theater: <Drama size={16} />, shipyard: <Ship size={16} />,
}

type Mode =
  | { kind: 'dev'; task: DevTask }
  | { kind: 'search' }
  | { kind: 'recruit' }
  | { kind: 'move' }
  | { kind: 'build' }
  | { kind: 'reward' }
  | null

export default function TerritoryPanel({ game, territory, act, onSortie, onDiplomacy, onClose }: TerritoryPanelProps) {
  const { T, locale, roster } = useCheondo()
  const t = game.territories[territory]
  const def = TERRITORY_BY_ID[territory]
  const names = useMemo(() => makeNames(roster, locale, T, game), [roster, locale, T, game])
  const owner = t.owner ? game.factions[t.owner] : null
  const isMine = t.owner === PLAYER_ID
  const isCapital = !!owner && owner.capital === territory
  const banner = territoryArt(territory, 'banner')
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative flex shrink-0 items-start gap-3 overflow-hidden border-b px-4 py-3" style={{ borderColor: INK.line, minHeight: banner ? 96 : undefined }}>
        {banner && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img key={banner} src={banner} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full object-cover" style={{ opacity: 0.55 }} loading="lazy" decoding="async" />
            <span aria-hidden className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(90deg, rgba(13,15,19,0.96) 0%, rgba(13,15,19,0.75) 45%, rgba(13,15,19,0.35) 100%), linear-gradient(0deg, rgba(13,15,19,0.9), transparent 60%)' }} />
          </>
        )}
        {owner ? <Seal color={owner.color} text={roster.byId.get(owner.lordId)?.name ?? '?'} size={34} className="relative" /> : <span className="relative grid size-[34px] place-items-center rounded-control border text-sm font-bold" style={{ borderColor: INK.line, color: INK.mute, background: 'rgba(13,15,19,0.8)' }} aria-hidden><MapPin size={18} /></span>}
        <div className="relative min-w-0 flex-1">
          <Heading>{REGIONS[def.region][locale]}{isCapital ? ` · ${T.territory.capital}` : ''}</Heading>
          <h2 className="truncate text-xl font-bold leading-tight text-cd-text">{names.territory(territory)}</h2>
          <p className="truncate text-sm text-cd-sub">{owner ? (isMine ? T.ours : names.faction(owner.id)) : T.neutral}</p>
        </div>
        <IconButton label={T.close} onClick={onClose} className="relative -mr-2 -mt-1 bg-cd-panel/60"><X size={18} /></IconButton>
      </div>
      {/* 휴대폰 아래 가장자리(홈 표시줄)에 마지막 줄이 붙지 않게 조금 띄운다 */}
      <div className="min-h-0 flex-1 overflow-y-auto max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {isMine ? (
          <OwnTerritory key={territory} game={game} territory={territory} act={act} onSortie={onSortie} names={names} />
        ) : (
          <ForeignTerritory game={game} territory={territory} onSortie={onSortie} onDiplomacy={onDiplomacy} names={names} />
        )}
      </div>
    </div>
  )
}

// ── 공용 조각 ──

function StatCell({ label, value, max, color, hint }: { label: string; value: number; max?: number; color?: string; hint?: string }) {
  const { locale } = useCheondo()
  return (
    <div className="rounded-control border border-cd-hair bg-white/[0.025] px-2.5 py-2" title={hint}>
      <div className="flex items-baseline justify-between gap-1">
        <span className="shrink-0 text-xs text-cd-sub">{label}</span>
        <span className="truncate text-sm font-semibold tabular-nums text-cd-text">{num(locale, value)}</span>
      </div>
      {max !== undefined && <Meter value={value} max={max} color={color} className="mt-1.5" height={4} />}
    </div>
  )
}

function OfficerRow({ hero, hs, right, onClick, dim, lead, actLabel }: { hero: Hero; hs: HeroState; right?: ReactNode; onClick?: () => void; dim?: boolean; /** 이름 앞에 붙는 작은 표지 */ lead?: ReactNode; actLabel?: string }) {
  const { T, locale, openHero } = useCheondo()
  return (
    <div className={`flex items-center gap-1 rounded-control border border-cd-hair bg-white/[0.02] pr-1.5 ${dim ? 'opacity-60' : ''} has-[button[data-row]:hover]:border-cd-gold/70 has-[button[data-row]:hover]:bg-cd-gold/[0.08]`}>
      <button type="button" onClick={() => openHero(hero.id)} className="grid size-13 shrink-0 place-items-center rounded-control hover:brightness-125" aria-label={hero.name} title={hero.name}>
        <Portrait hero={hero} size={40} ring={hs.status === 'lord'} />
      </button>
      <button type="button" data-row onClick={onClick ?? (() => openHero(hero.id))} aria-label={actLabel} className="min-w-0 flex-1 self-stretch rounded-control py-1.5 text-left">
        <span className="flex items-center gap-1.5">
          {lead}
          <span className="truncate text-sm font-semibold text-cd-text">{hero.name}</span>
          <GradeBadge grade={hero.grade} />
          <ClassBadge cls={hero.cls} className="shrink-0" />
        </span>
        <span className="mt-0.5 flex items-center gap-2 whitespace-nowrap text-xs tabular-nums text-cd-sub">
          <span>{T.officer.troops} {num(locale, hs.troops)}</span>
          {hs.status !== 'lord' && <span className={hs.loyalty < 40 ? 'text-cd-seal-bright' : undefined}>{T.officer.loyalty} {hs.loyalty}</span>}
          {hs.wound > 0 && <span className="text-cd-seal-bright">{T.officer.wound} {hs.wound}</span>}
        </span>
      </button>
      {right}
    </div>
  )
}

// ── 우리 땅 ──

/** 그 사람만의 사정이라 다음 사람으로 넘어가면 되는 거절 */
const PERSONAL_STOPS = new Set(['troops_full', 'training_max', 'no_troops', 'already_acted'])

function OwnTerritory({ game, territory, act, onSortie, names }: { game: GameState; territory: TerritoryId; act: Act; onSortie: (target: TerritoryId, from?: TerritoryId) => void; names: ReturnType<typeof makeNames> }) {
  const { T, roster, toast, sfx } = useCheondo()
  const [mode, setMode] = useState<Mode>(null)
  const t = game.territories[territory]
  const f = game.factions[PLAYER_ID]
  const income = territoryIncome(game, t)
  const officers = officersAt(game, territory, PLAYER_ID)
    .map((hs) => ({ hs, hero: roster.byId.get(hs.id)! }))
    .filter((x) => x.hero)
    .sort((a, b) => Number(a.hs.acted) - Number(b.hs.acted) || (a.hs.status === 'lord' ? -1 : 0) || b.hs.troops - a.hs.troops)
  const idle = officers.filter((o) => !o.hs.acted)
  const natives = roster.byHome.get(territory)?.length ?? 0
  const free = freeHeroesAt(game, roster, territory)
  const known = free.filter((h) => f.discovered[h.id] !== undefined)
  const hiddenLeft = free.length - known.length
  const wallsCap = hasBuilding(t, 'fortress') ? DEV_MAX + BUILDING_EFFECT.fortressWalls : DEV_MAX
  const enemyNeighbors = marchableNeighbors(game, territory).filter((id) => game.territories[id].owner !== PLAYER_ID)
  // 뭍으로는 더 나아갈 곳이 없고 바다 건너에만 남의 땅이 있다 — 조선소가 길을 연다는 걸 알려 준다
  const seaOnly = enemyNeighbors.length === 0 && !hasBuilding(t, 'shipyard')
    && neighborsOf(territory).some((n) => n.sea && game.territories[n.id].owner !== PLAYER_ID)

  const run = (cmd: Command) => {
    const r = act((draft) => runCommand(draft, roster, PLAYER_ID, cmd))
    const msg = resultToast(T, names, r)
    toast(msg.text, msg.tone)
    sfx(r.ok ? (cmd.kind === 'recruit' && r.code === 'recruit_ok' ? 'confirm' : cmd.kind === 'search' && r.found?.length ? 'reveal' : 'click') : 'lose')
    return r
  }

  /** 여러 사람에게 한꺼번에 — 한도에 닿거나 금·군량이 떨어지면 거기서 멈춘다 */
  const runAll = (task: DevTask | 'search', heroIds: string[]) => {
    let done = 0
    let found = 0
    let stop = 'default'
    act((draft) => {
      for (const heroId of heroIds) {
        if (task === 'search' && freeHeroesAt(draft, roster, territory).every((h) => draft.factions[PLAYER_ID].discovered[h.id] !== undefined)) break
        const r = runCommand(draft, roster, PLAYER_ID, task === 'search' ? { kind: 'search', heroId } : { kind: task, heroId })
        if (r.ok) { done++; found += r.found?.length ?? 0; continue }
        stop = r.code
        if (!PERSONAL_STOPS.has(r.code)) break
      }
      return { ok: done > 0, code: stop }
    })
    if (done === 0) { toast(T.toast.errors[stop] ?? T.toast.errors.default, 'bad'); sfx('lose'); return }
    toast(task === 'search' ? `${T.commands.allDone(T.commands.search, done)} ${found > 0 ? T.commands.allFound(found) : T.toast.search_none}` : T.commands.allDone(T.commands[task], done), 'good')
    sfx(found > 0 ? 'reveal' : 'confirm')
  }
  const leavePicker = useCallback(() => setMode(null), [])

  if (mode) {
    return (
      <CommandPicker
        game={game}
        territory={territory}
        mode={mode}
        idle={idle}
        known={known}
        onRun={run}
        onRunAll={runAll}
        onBack={leavePicker}
        names={names}
      />
    )
  }

  const err = T.toast.errors
  const noIdle = idle.length === 0
  const rewardable = officers.some((o) => o.hs.status === 'officer')
  const lacks = (gold: number, food: number) => (f.gold < gold ? err.not_enough_gold : f.food < food ? err.not_enough_food : null)
  /** 지금 이 명령을 못 내리는 까닭. 없으면 null */
  const why = (kind: DevTask | 'search' | 'recruit' | 'move' | 'build' | 'reward'): string | null => {
    if (kind === 'reward') return rewardable ? lacks(LOYALTY.rewardGold, 0) : T.commands.noReward
    if (kind === 'search' && hiddenLeft === 0) return T.territory.noTalent
    if (kind === 'recruit' && known.length === 0) return T.commands.noKnown
    if (kind === 'build' && !(Object.keys(BUILDINGS) as BuildingType[]).some((b) => canBuildHere(t, b))) return err.cannot_build
    if ((kind === 'farm' || kind === 'commerce') && t[kind] >= DEV_MAX) return err.dev_max
    if (kind === 'walls' && t.walls >= wallsCap) return err.dev_max
    if (kind === 'relief' && t.order >= 100) return err.order_max
    if (noIdle) return T.commands.none
    return kind === 'move' || kind === 'build' ? null : lacks(COMMANDS[kind].gold, 'food' in COMMANDS[kind] ? COMMANDS[kind].food : 0)
  }
  const cmd = (kind: DevTask | 'search' | 'recruit' | 'move' | 'build' | 'reward', icon: ReactNode) => (
    <CommandTile
      key={kind}
      icon={icon}
      label={T.commands[kind]}
      title={T.commands.desc[kind]}
      blocked={why(kind)}
      onClick={() => { sfx('click'); setMode(kind === 'search' || kind === 'recruit' || kind === 'move' || kind === 'build' || kind === 'reward' ? { kind } as Mode : { kind: 'dev', task: kind }) }}
    />
  )

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="grid grid-cols-3 gap-1.5">
        <StatCell label={T.territory.population} value={t.population} />
        <StatCell label={T.territory.order} value={t.order} max={100} color={t.order < 40 ? INK.seal : INK.jade} />
        <StatCell label={T.territory.walls} value={t.walls} max={wallsCap} color={INK.walls} />
        <StatCell label={T.territory.farm} value={t.farm} max={DEV_MAX} color={INK.farm} />
        <StatCell label={T.territory.commerce} value={t.commerce} max={DEV_MAX} color={INK.gold} />
        <div className="rounded-control border border-cd-hair bg-white/[0.025] px-2.5 py-2">
          <div className="text-xs text-cd-sub">{T.territory.income}</div>
          <div className="flex items-center gap-2 text-sm font-semibold tabular-nums text-cd-text">
            <span className="flex items-center gap-1"><Coins size={12} style={{ color: INK.gold }} />{income.gold}</span>
            <span className="flex items-center gap-1"><Wheat size={12} style={{ color: INK.farm }} />{income.food}</span>
          </div>
        </div>
      </div>

      {t.threat && (
        <div className="flex items-center gap-2 rounded-control border border-cd-seal/60 bg-cd-seal/15 py-1.5 pl-3 pr-1.5 text-sm text-cd-seal-text">
          <ShieldAlert size={18} className="shrink-0" aria-hidden />
          <span className="flex-1 font-semibold">{T.threats[t.threat.type]} · {T.territory.threat} {t.threat.power}</span>
          <GameButton size="sm" variant="danger" blocked={why('subdue')} onClick={() => setMode({ kind: 'dev', task: 'subdue' })}>{T.commands.subdue}</GameButton>
        </div>
      )}

      {/* 시설 */}
      <section>
        <Heading className="mb-1.5">{T.territory.buildings} {usedSlots(t)} / {t.slots}</Heading>
        <div className="flex flex-wrap gap-1.5">
          {t.buildings.map((b) => (
            <span key={b.type} className={`flex h-9 items-center gap-1.5 rounded-control border px-2.5 text-sm font-medium ${b.progress > 0 ? 'border-dashed border-cd-line text-cd-sub' : 'border-cd-line bg-cd-gold/[0.08] text-cd-text'}`} title={T.buildingDesc[b.type]}>
              <span className={b.progress > 0 ? 'text-cd-mute' : 'text-cd-gold'} aria-hidden>{BUILDING_ICON[b.type]}</span>
              {T.buildings[b.type]}
              {b.progress > 0 && <span className="text-xs text-cd-warn">{T.territory.months(b.progress)}</span>}
            </span>
          ))}
          {/* 빈 터는 몇 자리든 할 일이 같다 — 버튼 하나로 */}
          {t.slots > usedSlots(t) && (
            <GameButton size="sm" blocked={why('build')} onClick={() => setMode({ kind: 'build' })} className="border-dashed">
              <Hammer size={16} aria-hidden />{T.territory.emptySlot} {t.slots - usedSlots(t)}
            </GameButton>
          )}
        </div>
        {seaOnly && (
          <p className="mt-2 flex items-start gap-1.5 text-sm leading-snug text-cd-gold-bright">
            <Ship size={16} className="mt-0.5 shrink-0" aria-hidden />{T.territory.seaOnly}
          </p>
        )}
      </section>

      {/* 명령 */}
      <section className="flex flex-col gap-1.5">
        <Heading right={<Toggle on={t.delegate} onChange={(on) => run({ kind: 'delegate', territory, on })} title={t.delegate ? T.territory.delegateOn : T.territory.delegateOff}>{T.territory.delegate}</Toggle>}>
          {T.commands.groups.develop} · {T.commands.groups.military} · {T.commands.groups.people}
        </Heading>
        <div className="grid grid-cols-4 gap-1.5">
          {cmd('farm', <Sprout size={18} />)}
          {cmd('commerce', <Coins size={18} />)}
          {cmd('walls', <Castle size={18} />)}
          {cmd('relief', <HandHeart size={18} />)}
          {cmd('conscript', <UserPlus size={18} />)}
          {cmd('train', <Target size={18} />)}
          {cmd('build', <Hammer size={18} />)}
          <CommandTile
            danger
            icon={<Swords size={18} />}
            label={T.commands.sortie}
            title={T.commands.desc.sortie}
            blocked={enemyNeighbors.length > 0 ? null : seaOnly ? err.need_shipyard : T.sortie.noSource}
            onClick={() => { sfx('click'); onSortie(enemyNeighbors[0], territory) }}
          />
          {cmd('search', <Search size={18} />)}
          {cmd('recruit', <UserCheck size={18} />)}
          {cmd('reward', <Gift size={18} />)}
          {cmd('move', <MoveRight size={18} />)}
        </div>
      </section>

      {/* 무장 */}
      <section>
        <Heading className="mb-1.5">{T.territory.officers} {officers.length} · {T.hud.idle(idle.length)}</Heading>
        {officers.length === 0 ? (
          <p className="text-sm text-cd-mute">{T.territory.noOfficers}</p>
        ) : (
          <div className="flex flex-col gap-1">
            {officers.map(({ hs, hero }) => (
              <OfficerRow
                key={hs.id}
                hero={hero}
                hs={hs}
                dim={hs.acted}
                right={
                  <span className="flex shrink-0 items-center">
                    <span className={`whitespace-nowrap text-xs font-medium ${hs.acted ? 'text-cd-mute' : 'text-cd-jade'}`}>{hs.acted ? (hs.task ? T.officer.tasks[hs.task] : '—') : T.officer.ready}</span>
                    {t.governor === hs.id ? (
                      <span className="grid size-9 place-items-center text-cd-gold-bright pointer-coarse:size-11" title={T.territory.governor}><Crown size={18} fill="currentColor" aria-label={T.territory.governor} /></span>
                    ) : (
                      <IconButton dense label={`${hero.name} — ${T.commands.governor}`} title={T.territory.governorHint} onClick={() => run({ kind: 'governor', territory, target: hs.id })} className="text-cd-mute"><Crown size={18} /></IconButton>
                    )}
                  </span>
                }
              />
            ))}
          </div>
        )}
      </section>

      {/* 재야 인재 */}
      <section>
        <Heading className="mb-1.5">{T.territory.talent}</Heading>
        <p className="mb-2 text-sm text-cd-sub">{T.territory.known(known.length, natives)} · {hiddenLeft > 0 ? T.territory.unknownTalent : T.territory.noTalent}</p>
        <div className="flex flex-wrap gap-1.5">
          {known.slice(0, 24).map((h) => (
            <TalentChip key={h.id} hero={h} game={game} onRecruit={() => setMode({ kind: 'recruit' })} />
          ))}
        </div>
      </section>
    </div>
  )
}

function TalentChip({ hero, game, onRecruit }: { hero: Hero; game: GameState; onRecruit: () => void }) {
  const { openHero } = useCheondo()
  const f = game.factions[PLAYER_ID]
  const cooling = (f.discovered[hero.id] ?? 0) > game.turn
  const fameOk = canRecruitByFame(game, PLAYER_ID, hero)
  return (
    <button
      type="button"
      onClick={() => (fameOk && !cooling ? onRecruit() : openHero(hero.id))}
      title={hero.name}
      className={`flex h-9 items-center gap-1.5 rounded-control border border-cd-hair bg-white/[0.02] pl-1 pr-2 text-sm font-medium hover:border-cd-gold hover:bg-cd-gold/10 pointer-coarse:h-11 ${fameOk && !cooling ? 'text-cd-text' : 'text-cd-mute'}`}
    >
      <Portrait hero={hero} size={28} dim={!fameOk || cooling} />
      <span className="max-w-[6.5rem] truncate">{hero.name}</span>
      <GradeBadge grade={hero.grade} />
      <StarBadge index={starOf(game, hero.id)} />
    </button>
  )
}

// ── 명령 고르기 ──

interface PickerProps {
  game: GameState
  territory: TerritoryId
  mode: NonNullable<Mode>
  idle: { hs: HeroState; hero: Hero }[]
  known: Hero[]
  onRun: (cmd: Command) => CommandResult
  /** 고른 차례대로 여러 사람에게 같은 일을 맡긴다 */
  onRunAll: (task: DevTask | 'search', heroIds: string[]) => void
  onBack: () => void
  names: ReturnType<typeof makeNames>
}

function CommandPicker({ game, territory, mode, idle, known, onRun, onRunAll, onBack, names }: PickerProps) {
  const { T, locale, roster, openHero } = useCheondo()
  const [dest, setDest] = useState<TerritoryId | null>(null)
  // 명령 버튼까지 서랍을 내려 둔 채 들어오면 그 스크롤이 남아 헤더가 가려진다 → 들어올 때 맨 위로
  const topRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { topRef.current?.closest('.overflow-y-auto')?.scrollTo({ top: 0 }) }, [])
  const f = game.factions[PLAYER_ID]
  const t = game.territories[territory]
  const title = mode.kind === 'dev' ? T.commands[mode.task] : T.commands[mode.kind]
  const descKey = mode.kind === 'dev' ? mode.task : mode.kind
  const cost = mode.kind === 'dev'
    ? T.commands.cost(COMMANDS[mode.task].gold, COMMANDS[mode.task].food)
    : mode.kind === 'search' ? T.commands.cost(COMMANDS.search.gold, 0)
      : mode.kind === 'recruit' ? T.commands.cost(COMMANDS.recruit.gold, 0)
        : mode.kind === 'reward' ? T.commands.cost(LOYALTY.rewardGold, 0) : ''

  // 무장 목록이 길어 내려도 뒤로 가기·비용이 보이게 헤더를 붙여 둔다
  const header = (
    <div ref={topRef} className="sticky top-0 z-10 flex items-center gap-1 border-b border-cd-line bg-cd-panel py-1.5 pl-1.5 pr-4">
      <IconButton label={`${T.back} (Esc)`} onClick={onBack}><ArrowLeft size={20} /></IconButton>
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline gap-2 text-base font-bold text-cd-text">{title}{cost && <span className="truncate text-xs font-medium text-cd-sub">{cost}</span>}</p>
        <p className="truncate text-xs text-cd-sub">{T.commands.desc[descKey]}</p>
      </div>
      <span className="flex shrink-0 items-center gap-1 text-sm font-semibold tabular-nums text-cd-gold-bright" title={T.hud.gold}><Coins size={14} aria-hidden />{num(locale, f.gold)}</span>
    </div>
  )
  // Esc는 판을 닫기 전에 명령 고르기부터 한 단계 물린다
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || isLayerOpen()) return
      e.preventDefault()
      e.stopPropagation()
      onBack()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onBack])

  if (mode.kind === 'build') {
    const builder = idle.slice().sort((a, b) => Number(b.hero.cls === 'artisan') - Number(a.hero.cls === 'artisan'))[0]
    return (
      <div>
        {header}
        <div className="flex flex-col gap-1.5 p-3">
          <p className="text-sm text-cd-sub">{builder ? <>{T.commands.pickOfficer} · <b className="font-semibold text-cd-text">{builder.hero.name}</b></> : T.commands.none}</p>
          {(Object.keys(BUILDINGS) as BuildingType[]).map((type) => {
            const b = BUILDINGS[type]
            const ok = canBuildHere(t, type) && !!builder && f.gold >= b.gold
            const months = Math.max(1, b.months - (builder?.hero.cls === 'artisan' ? 1 : 0))
            return (
              <button
                key={type}
                type="button"
                disabled={!ok}
                onClick={() => { if (builder) { onRun({ kind: 'build', heroId: builder.hs.id, building: type }); onBack() } }}
                className="flex items-center gap-3 rounded-control border border-cd-hair bg-white/[0.02] p-2 pr-3 text-left enabled:hover:border-cd-gold enabled:hover:bg-cd-gold/10 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-control bg-cd-gold/10 text-cd-gold" aria-hidden>{BUILDING_ICON[type]}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-cd-text">{T.buildings[type]}</span>
                  <span className="block text-xs leading-snug text-cd-sub">{T.buildingDesc[type]}</span>
                </span>
                <span className="shrink-0 text-right text-xs tabular-nums"><span className={f.gold < b.gold ? 'text-cd-seal-bright' : 'text-cd-gold-bright'}>{T.commands.cost(b.gold, 0)}</span><br /><span className="text-cd-sub">{T.territory.months(months)}</span></span>
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  if (mode.kind === 'recruit') {
    const recruiter = idle.slice().sort((a, b) => b.hero.stats.charm - a.hero.stats.charm)[0]
    return (
      <div>
        {header}
        <div className="flex flex-col gap-1.5 p-3">
          {recruiter ? <p className="text-sm text-cd-sub">{T.commands.pickOfficer} · <b className="font-semibold text-cd-text">{recruiter.hero.name}</b> ({T.abilities.charm} {recruiter.hero.stats.charm})</p> : <p className="text-sm text-cd-mute">{T.commands.none}</p>}
          {known.length === 0 && <p className="text-sm text-cd-mute">{T.territory.noTalent}</p>}
          {known.map((h) => {
            const fameOk = canRecruitByFame(game, PLAYER_ID, h)
            const cooling = (f.discovered[h.id] ?? 0) > game.turn
            const p = recruiter ? recruitChance(game, roster, PLAYER_ID, recruiter.hero, h) : 0
            return (
              <div key={h.id} className="flex items-center gap-2 rounded-control border border-cd-hair bg-white/[0.02] py-1.5 pl-1.5 pr-2">
                <button type="button" onClick={() => openHero(h.id)} aria-label={h.name} title={h.name} className="shrink-0 rounded-control hover:brightness-125"><Portrait hero={h} size={44} /></button>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5"><span className="truncate text-sm font-bold text-cd-text">{h.name}</span><GradeBadge grade={h.grade} /><StarBadge index={starOf(game, h.id)} /><ClassBadge cls={h.cls} /></p>
                  <p className="truncate text-xs text-cd-sub">{h.title}</p>
                </div>
                {!fameOk ? (
                  <span className="text-right text-xs leading-tight text-cd-seal-bright">{T.toast.errors.fame_low}<br />{T.hud.fame} {GRADE_INFO[h.grade].fameReq}</span>
                ) : cooling ? (
                  <span className="text-xs text-cd-mute">{T.toast.errors.target_cooldown}</span>
                ) : (
                  <GameButton size="sm" variant="primary" disabled={!recruiter} onClick={() => recruiter && onRun({ kind: 'recruit', heroId: recruiter.hs.id, target: h.id })}>
                    {T.commands.recruit} {Math.round(p * 100)}%
                  </GameButton>
                )}
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  if (mode.kind === 'move') {
    const dests = marchableNeighbors(game, territory).filter((id) => game.territories[id].owner === PLAYER_ID)
    return (
      <div>
        {header}
        <div className="flex flex-col gap-2 p-3">
          <Heading>{T.commands.pickDest}</Heading>
          <div className="flex flex-wrap gap-1.5">
            {dests.length === 0 && <p className="text-sm text-cd-mute">{T.toast.errors.not_adjacent}</p>}
            {dests.map((id) => <Chip key={id} active={dest === id} onClick={() => setDest(id)}>{names.territory(id)}</Chip>)}
          </div>
          {dest && (
            <div className="flex flex-col gap-1">
              <Heading>{T.commands.pickOfficer}</Heading>
              {idle.map(({ hs, hero }) => (
                <OfficerRow key={hs.id} hero={hero} hs={hs} onClick={() => onRun({ kind: 'move', heroId: hs.id, to: dest })} right={<GameButton size="sm" onClick={() => onRun({ kind: 'move', heroId: hs.id, to: dest })}><MoveRight size={16} aria-hidden />{names.territory(dest)}</GameButton>} />
              ))}
            </div>
          )}
        </div>
      </div>
    )
  }

  if (mode.kind === 'reward') {
    const list = officersAt(game, territory, PLAYER_ID).filter((h) => h.status === 'officer').map((hs) => ({ hs, hero: roster.byId.get(hs.id)! })).sort((a, b) => a.hs.loyalty - b.hs.loyalty)
    return (
      <div>
        {header}
        <div className="flex flex-col gap-1 p-3">
          {list.map(({ hs, hero }) => (
            <OfficerRow key={hs.id} hero={hero} hs={hs} right={<GameButton size="sm" blocked={hs.loyalty >= 100 ? T.toast.errors.loyalty_max : f.gold < LOYALTY.rewardGold ? T.toast.errors.not_enough_gold : null} onClick={() => onRun({ kind: 'reward', target: hs.id })}><Gift size={16} aria-hidden />{T.commands.reward}</GameButton>} />
          ))}
        </div>
      </div>
    )
  }

  // 내정·군사·탐색 — 무장 고르기
  const task = mode.kind === 'dev' ? mode.task : 'search'
  const scored = idle.map((o) => ({
    ...o,
    score: task === 'search' ? Math.round(searchChance(game, o.hero, territory) * 100) : previewGain(game, roster, o.hs.id, task),
  })).sort((a, b) => b.score - a.score)
  return (
    <div>
      {header}
      <div className="flex flex-col gap-1 p-3">
        <Heading
          className="mb-1 min-h-9"
          right={scored.length > 1 && task !== 'subdue' && <GameButton size="sm" onClick={() => onRunAll(task, scored.map((o) => o.hs.id))}><UsersRound size={16} aria-hidden />{T.commands.all(scored.length)}</GameButton>}
        >
          {T.commands.pickOfficer}
        </Heading>
        {scored.length === 0 && <p className="text-sm text-cd-mute">{T.commands.none}</p>}
        {scored.map(({ hs, hero, score }) => {
          const label = task === 'search' || task === 'subdue' ? T.commands.chance(score / 100) : task === 'conscript' ? `+${num(locale, score)}` : T.commands.expect(score)
          const disabled = task === 'conscript' && hs.troops >= heroMaxTroops(hero, hs, game)
          return (
            <OfficerRow
              key={hs.id}
              hero={hero}
              hs={hs}
              onClick={disabled ? undefined : () => onRun(task === 'search' ? { kind: 'search', heroId: hs.id } : { kind: task, heroId: hs.id })}
              right={
                <GameButton size="sm" variant="primary" blocked={disabled ? T.toast.errors.troops_full : null} className="tabular-nums" onClick={() => onRun(task === 'search' ? { kind: 'search', heroId: hs.id } : { kind: task, heroId: hs.id })}>
                  {label}
                </GameButton>
              }
            />
          )
        })}
      </div>
    </div>
  )
}

// ── 남의 땅 ──

function ForeignTerritory({ game, territory, onSortie, onDiplomacy, names }: { game: GameState; territory: TerritoryId; onSortie: (target: TerritoryId, from?: TerritoryId) => void; onDiplomacy: (factionId: string) => void; names: ReturnType<typeof makeNames> }) {
  const { T, locale, roster, openHero } = useCheondo()
  const t = game.territories[territory]
  const owner = t.owner ? game.factions[t.owner] : null
  const defense = Math.round(defensePower(game, roster, territory))
  const stationed = owner ? officersAt(game, territory, owner.id).map((hs) => roster.byId.get(hs.id)!).filter(Boolean) : []
  const defenders = !owner ? pickDefenders(game, roster, territory, null).map((id) => roster.byId.get(id)!).filter(Boolean) : []
  const natives = roster.byHome.get(territory)?.length ?? 0
  const sources = game.playerFaction
    ? Object.values(game.territories).filter((src) => src.owner === PLAYER_ID && sortieTargets(game, src.id).includes(territory))
    : []
  const readySource = sources.find((src) => sortieCandidates(game, PLAYER_ID, src.id, territory).length > 0)
  // 바닷길로만 닿는데 조선소가 없어 못 가는 경우 — 어디에 지으면 되는지 짚어 준다
  const portNeeded = game.playerFaction && sources.length === 0
    ? Object.values(game.territories).find((src) => src.owner === PLAYER_ID && isSeaRoute(src.id, territory) && !hasBuilding(src, 'shipyard'))
    : undefined
  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="grid grid-cols-3 gap-1.5">
        <StatCell label={T.territory.population} value={t.population} />
        <StatCell label={T.territory.walls} value={t.walls} max={DEV_MAX} color={INK.walls} />
        {owner ? <StatCell label={T.territory.order} value={t.order} max={100} color={INK.jade} /> : <StatCell label={T.territory.militia} value={t.militia} />}
      </div>
      <div className="flex items-center justify-between rounded-control border border-cd-hair bg-white/[0.025] px-3 py-2">
        <span className="text-sm text-cd-sub">{T.territory.defense}</span>
        <span className="text-base font-bold tabular-nums text-cd-text">{num(locale, defense)}</span>
      </div>
      {owner && (
        <section>
          <Heading className="mb-1.5">{T.territory.officers} {stationed.length}</Heading>
          <div className="flex flex-wrap gap-1.5">
            {stationed.slice(0, 18).map((h) => (
              <button key={h.id} type="button" onClick={() => openHero(h.id)} title={h.name} aria-label={h.name} className="rounded-control hover:brightness-125"><Portrait hero={h} size={44} ring={owner.lordId === h.id} /></button>
            ))}
          </div>
        </section>
      )}
      {!owner && defenders.length > 0 && (
        <section>
          <Heading className="mb-1.5">{T.territory.defending} {defenders.length}</Heading>
          <div className="flex flex-col gap-1">
            {defenders.map((h) => (
              <button key={h.id} type="button" onClick={() => openHero(h.id)} className="flex min-h-11 items-center gap-2 rounded-control border border-cd-hair bg-white/[0.02] px-1.5 py-1 text-left hover:border-cd-gold hover:bg-cd-gold/10">
                <Portrait hero={h} size={36} />
                <span className="truncate text-sm font-bold text-cd-text">{h.name}</span>
                <GradeBadge grade={h.grade} />
                <ClassBadge cls={h.cls} />
              </button>
            ))}
          </div>
        </section>
      )}
      <p className="text-sm text-cd-sub">{T.territory.nativeCount(natives)}</p>
      <div className="flex flex-col gap-2">
        {game.playerFaction && (
          <GameButton variant="danger" blocked={readySource ? null : portNeeded ? T.sortie.needShipyard(names.territory(portNeeded.id)) : T.sortie.noSource} onClick={() => readySource && onSortie(territory, readySource.id)} className="w-full">
            <Swords size={18} aria-hidden />{T.commands.sortie}
          </GameButton>
        )}
        {!readySource && game.playerFaction && (
          <p className={`text-sm leading-snug ${portNeeded ? 'text-cd-gold-bright' : 'text-cd-sub'}`}>
            {portNeeded ? T.sortie.needShipyard(names.territory(portNeeded.id)) : T.sortie.noSource}
          </p>
        )}
        {owner && game.playerFaction && (
          <GameButton onClick={() => onDiplomacy(owner.id)} className="w-full"><Handshake size={18} aria-hidden />{T.hud.diplomacy}</GameButton>
        )}
      </div>
    </div>
  )
}

/*
  천도 v2 — 전략 국면. 지도가 판의 중심이고, 땅을 누르면 오른쪽에서 그 땅을 다스린다.
  달을 넘기면 AI 세력이 움직이고 결산 쪽지가 뜬다.
*/
'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { BookOpen, ChevronsRight, Crosshair, Handshake, Hourglass, ScrollText } from 'lucide-react'
import type { CommandResult } from '@/lib/game/suikoden/commands'
import { adviceFor, assignIdle, isLandlocked } from '@/lib/game/suikoden/advice'
import { countIdle } from '@/lib/game/suikoden/commands'
import { calendarOf } from '@/lib/game/suikoden/constants'
import { seekStar } from '@/lib/game/suikoden/destiny'
import { resolveEvent, resolvePrisoner, type EventChoice } from '@/lib/game/suikoden/events'
import { type TerritoryId } from '@/lib/game/suikoden/map'
import { heroStateOf, isStarKnown, officersAt, PLAYER_ID, territoriesOf } from '@/lib/game/suikoden/query'
import { endTurn, factionLedger, foodOutlook, foodPurchaseCost, pendingBlocking } from '@/lib/game/suikoden/turn'
import type { GameState } from '@/lib/game/suikoden/types'
import { launchPlayerAttack } from '@/lib/game/suikoden/war'
import { makeNames, useCheondo } from '../context'
import { useWide } from '../hooks/useWide'
import { starMarkers, WorldMap, type MapMarker } from '../map/WorldMap'
import AdviceCard from '../panels/AdviceCard'
import { ChronicleModal, TurnReportCard } from '../panels/Chronicle'
import DiplomacyPanel from '../panels/DiplomacyPanel'
import EventModal, { nextEvent } from '../panels/EventModal'
import GoalBar from '../panels/GoalBar'
import { resultToast } from '../panels/resultText'
import RosterPanel from '../panels/RosterPanel'
import SortiePanel from '../panels/SortiePanel'
import TerritoryPanel, { type Act } from '../panels/TerritoryPanel'
import TopBar from '../panels/TopBar'
import { episodeText } from '../story'
import { IconButton, Kbd, Panel } from '../ui/Frame'
import { isShortcut } from '../ui/layers'

interface StrategyScreenProps {
  game: GameState
  setGame: (s: GameState) => void
  onMenu: () => void
}

export default function StrategyScreen({ game, setGame, onMenu }: StrategyScreenProps) {
  const { roster, T, locale, sfx, toast } = useCheondo()
  const player = game.factions[PLAYER_ID]
  const wide = useWide()
  // 싸움이 끝나 이 화면으로 돌아오면(전투 화면과 갈아 끼워져 새로 선다) 방금 싸운 땅을 비춘다. 아니면 도읍
  const [home] = useState<TerritoryId | null>(() => lastBattleSite(game) ?? player?.capital ?? null)
  // 넓은 화면은 그 땅의 판을 곁에 펼쳐 둔다. 휴대폰은 판이 지도 아래 절반을 덮고 달 넘기기 버튼까지 가리므로 눌러야 연다
  const [selected, setSelected] = useState<TerritoryId | null>(wide ? home : null)
  const [focus, setFocus] = useState<TerritoryId | null>(home)
  const [sortie, setSortie] = useState<{ target: TerritoryId; from: TerritoryId | null; preset?: { ids: string[]; siege: boolean } } | null>(null)
  const [panel, setPanel] = useState<'roster' | 'diplomacy' | 'chronicle' | null>(null)
  const [diploFocus, setDiploFocus] = useState<string | null>(null)
  const [reportTurn, setReportTurn] = useState<number | null>(null)
  const names = useMemo(() => makeNames(roster, locale, T, game), [roster, locale, T, game])

  const act: Act = useCallback((fn: (draft: GameState) => CommandResult) => {
    const draft = structuredClone(game)
    const r = fn(draft)
    if (r.ok) setGame(draft)
    return r
  }, [game, setGame])

  const ledger = useMemo(() => (player ? factionLedger(game, roster, PLAYER_ID) : null), [game, roster, player])
  const food = useMemo(() => (player ? foodOutlook(game, roster, PLAYER_ID) : null), [game, roster, player])
  const idle = countIdle(game, PLAYER_ID)
  // 다 맡기고도 남은 사람(다친 이·금 부족)만 있으면 같은 권유를 되풀이하지 않는다
  const [assignedTurn, setAssignedTurn] = useState(-1)
  const advice = useMemo(() => {
    const a = adviceFor(game, roster)
    return a.kind === 'assign' && assignedTurn === game.turn ? { kind: 'next' as const } : a
  }, [game, roster, assignedTurn])
  const blocking = pendingBlocking(game)
  const event = nextEvent(game)
  const myLands = useMemo(() => territoriesOf(game, PLAYER_ID), [game])

  const markers: MapMarker[] = useMemo(() => {
    const list: MapMarker[] = []
    // 한 땅에 침공이 둘 이상 겹쳐도(여러 세력·여러 물결) 싸움 표지는 하나
    const invaded = new Set<TerritoryId>()
    for (const e of game.events) if (!e.resolved && e.kind === 'invaded' && e.territory) invaded.add(e.territory)
    for (const territory of invaded) list.push({ territory, kind: 'battle' })
    list.push(...starMarkers(game, roster))
    // 지키는 무장이 없는 우리 땅
    for (const t of myLands) if (officersAt(game, t.id, PLAYER_ID).length === 0) list.push({ territory: t.id, kind: 'empty' })
    return list
  }, [game, roster, myLands])

  const openRoster = () => setPanel('roster')
  const openDiplomacy = () => { setDiploFocus(null); setPanel('diplomacy') }
  const openChronicle = () => setPanel('chronicle')

  const doEndTurn = useCallback(() => {
    if (blocking.length > 0) { sfx('lose'); return }
    const next = endTurn(game, roster)
    if (next === game) return
    sfx('confirm')
    setGame(next)
    setReportTurn(next.turn)
  }, [blocking.length, game, roster, setGame, sfx])

  const onResolve = useCallback((eventId: number, choice: EventChoice) => {
    const ev = game.events.find((e) => e.id === eventId)
    const next = resolveEvent(game, roster, eventId, choice)
    setGame(next)
    if (next === game) return
    if (ev?.kind === 'episode') {
      // 확률로 갈린 일은 어떻게 끝났는지 알려 준다
      const done = next.events.find((e) => e.id === eventId)
      const end = done?.amount === undefined ? null : episodeText(locale, ev.code ?? '', (ev.heroes ?? []).map(names.hero))?.end(choice.slice(3), done.amount === 1)
      if (end) toast(end, done?.amount === 1 ? 'good' : 'bad')
      sfx(done?.amount === 0 ? 'lose' : 'confirm')
      return
    }
    // 맡겨서 그 자리에서 결판난 수비전은 결과를 알려 준다
    if (ev?.kind === 'invaded' && ev.territory && !next.battle) {
      const held = next.territories[ev.territory].owner === PLAYER_ID
      const place = names.territory(ev.territory)
      toast(held ? T.battle.held(place) : T.battle.lost(place), held ? 'good' : 'bad')
      sfx(held ? 'win' : 'lose')
    } else {
      sfx(choice === 'command' ? 'deploy' : 'click')
    }
  }, [game, roster, setGame, sfx, toast, names, T, locale])

  const onPrisoner = useCallback((heroId: string, action: 'recruit' | 'release' | 'keep') => {
    const { state, result } = resolvePrisoner(game, roster, heroId, action)
    setGame(state)
    sfx(result === 'joined' ? 'confirm' : result === 'refused' ? 'lose' : 'click')
    return result
  }, [game, roster, setGame, sfx])

  const seek = useCallback((envoyId: string, targetId: string) => {
    const r = act((draft) => seekStar(draft, roster, envoyId, targetId))
    const msg = resultToast(T, names, r)
    toast(msg.text, msg.tone)
    sfx(r.code === 'recruit_ok' ? 'confirm' : 'lose')
  }, [act, roster, T, names, toast, sfx])

  const locate = useCallback((at: TerritoryId) => {
    setPanel(null)
    setSelected(at)
    setFocus(at)
  }, [])

  const assignAll = useCallback(() => {
    const draft = structuredClone(game)
    assignIdle(draft, roster)
    toast(T.advice.assigned(countIdle(game, PLAYER_ID) - countIdle(draft, PLAYER_ID)), 'good')
    sfx('confirm')
    setAssignedTurn(game.turn)
    setGame(draft)
  }, [game, roster, setGame, sfx, toast, T])

  const launch = useCallback((from: TerritoryId, target: TerritoryId, ids: string[], siege: boolean) => {
    const draft = structuredClone(game)
    const r = launchPlayerAttack(draft, roster, from, target, ids, siege)
    if (!r.ok) { toast(T.sortie.errors[r.code] ?? T.toast.errors.default, 'bad'); return }
    sfx('deploy')
    setSortie(null)
    setGame(draft)
  }, [game, roster, setGame, sfx, toast, T])

  const cycleIdle = useCallback(() => {
    const withIdle = myLands.filter((t) => Object.values(game.heroes).some((h) => h.faction === PLAYER_ID && h.loc === t.id && !h.acted && (h.status === 'officer' || h.status === 'lord')))
    if (withIdle.length === 0) return
    const i = selected ? withIdle.findIndex((t) => t.id === selected) : -1
    const next = withIdle[(i + 1) % withIdle.length].id
    setSelected(next)
    setFocus(next)
  }, [myLands, game.heroes, selected])

  // 단축키
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isShortcut(e)) return
      const k = e.key.toLowerCase()
      if (k === 'r') { e.preventDefault(); setPanel('roster') }
      else if (k === 'd') { e.preventDefault(); setDiploFocus(null); setPanel('diplomacy') }
      else if (k === 'l') { e.preventDefault(); setPanel('chronicle') }
      else if (k === 'e') { e.preventDefault(); doEndTurn() }
      else if (k === 'n') { e.preventDefault(); cycleIdle() }
      else if (k === 'escape') { e.preventDefault(); if (selected) setSelected(null); else onMenu() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [doEndTurn, cycleIdle, selected, onMenu])

  const showReport = reportTurn === game.turn && !!game.report

  return (
    <div className="absolute inset-0 flex flex-col">
      <TopBar
        game={game}
        // 휴대폰은 엄지가 닿는 아랫줄에 같은 버튼을 둔다
        onRoster={wide ? openRoster : undefined}
        onDiplomacy={wide ? openDiplomacy : undefined}
        onChronicle={wide ? openChronicle : undefined}
        onMenu={onMenu}
        netGold={ledger ? ledger.income.gold - ledger.expense.gold - foodPurchaseCost(game, ledger, PLAYER_ID) : undefined}
        netFood={ledger ? ledger.income.food - ledger.expense.food : undefined}
        food={food}
      />
      <div className="relative min-h-0 flex-1">
        <WorldMap
          className="absolute inset-0"
          state={game}
          selected={selected}
          onSelect={(id) => { sfx('pick'); setSelected(id) }}
          focus={focus}
          markers={markers}
          inset={selected ? (wide ? { right: 412 } : { bottom: '62%' }) : undefined}
          emptyLabel={T.territory.unguarded}
          labelOf={(id) => names.territory(id)}
          zoomClassName="left-3 bottom-3 max-md:hidden"
          ownerName={(owner) => (owner ? (owner === PLAYER_ID ? T.ours : names.faction(owner)) : T.neutral)}
        />

        <GoalBar game={game} onStars={() => setPanel('roster')} onRival={locate} className="absolute left-2 top-2 md:left-3 md:top-3" />

        <AdviceCard
          advice={advice}
          names={names}
          starKnown={advice.kind === 'seek' && isStarKnown(game, advice.targetId)}
          starAt={advice.kind === 'seek' ? heroStateOf(game, roster.byId.get(advice.targetId)!).loc : null}
          landlocked={advice.kind === 'assign' && isLandlocked(game)}
          className={`absolute left-2 md:left-3 md:top-[3.75rem] max-md:bottom-[5.25rem] max-md:right-2 ${selected ? 'max-md:hidden' : ''}`}
          onMarch={(a) => { setFocus(a.to); setSortie({ target: a.to, from: a.from, preset: { ids: a.ids, siege: a.siege } }) }}
          onSeek={(a) => seek(a.envoyId, a.targetId)}
          onAssign={assignAll}
          onNext={doEndTurn}
        />

        {/* 오른쪽 — 영토 */}
        {selected && (
          <Panel
            as="aside"
            // flex 열이어야 안쪽 목록이 max-h 안에서 줄어들어 스크롤된다(그냥 블록이면 h-full이 풀리지 않아 아래가 잘린 채 닿지 않았다)
            className="cheondo-drawer absolute bottom-0 left-0 right-0 flex max-h-[62%] flex-col overflow-hidden max-md:rounded-b-none md:bottom-auto md:left-auto md:right-3 md:top-3 md:max-h-[calc(100%-6.5rem)] md:w-[400px]"
          >
            <TerritoryPanel
              game={game}
              territory={selected}
              act={act}
              onSortie={(target, from) => setSortie({ target, from: from ?? null })}
              onDiplomacy={(id) => { setDiploFocus(id); setPanel('diplomacy') }}
              onClose={() => setSelected(null)}
            />
          </Panel>
        )}

        {/* 왼쪽 아래 — 결산 */}
        {/* 휴대폰은 아래 서랍·달 넘기기 버튼과 겹치지 않게 지도 위쪽에 띄운다(넓은 화면은 왼쪽 아래) */}
        {showReport && (
          <div className="absolute inset-x-2 top-15 z-10 max-h-[36dvh] overflow-y-auto md:bottom-16 md:left-3 md:right-auto md:top-auto md:max-h-none md:overflow-visible">
            <TurnReportCard game={game} onClose={() => setReportTurn(null)} />
          </div>
        )}

        {/* 아랫줄 — 쉬는 사람 찾기와 달 넘기기. 휴대폰은 명부·외교·연대기도 여기 둔다 */}
        <div className={`absolute bottom-0 right-0 flex items-stretch gap-2 p-3 max-md:left-0 max-md:border-t max-md:border-cd-line max-md:bg-cd-bg/95 max-md:p-2 max-md:pb-[max(0.5rem,env(safe-area-inset-bottom))] ${selected ? 'max-md:hidden' : ''}`}>
          {!wide && (
            <div className="flex flex-1 items-center justify-between">
              <IconButton label={T.hud.roster} onClick={openRoster}><BookOpen size={20} /></IconButton>
              <IconButton label={T.hud.diplomacy} onClick={openDiplomacy}><Handshake size={20} /></IconButton>
              <IconButton label={T.hud.chronicle} onClick={openChronicle}><ScrollText size={20} /></IconButton>
            </div>
          )}
          <button
            type="button"
            onClick={cycleIdle}
            disabled={idle === 0}
            aria-label={T.hud.idle(idle)}
            title={`${T.hud.idle(idle)} (N)`}
            className="flex h-14 min-w-14 items-center justify-center gap-2 rounded-control border border-cd-line bg-cd-bg/90 px-3 text-sm font-medium text-cd-text enabled:hover:border-cd-gold enabled:hover:bg-cd-raised enabled:hover:text-cd-gold-bright disabled:opacity-45 md:self-end"
          >
            <Crosshair size={18} className="shrink-0 text-cd-gold" aria-hidden />
            <span className="max-md:hidden">{T.hud.idle(idle)}</span><span className="tabular-nums md:hidden">{idle}</span>
            <Kbd className="max-md:hidden">N</Kbd>
          </button>
          <button
            type="button"
            onClick={doEndTurn}
            className={`flex h-14 items-center gap-3 rounded-control border-2 px-4 text-left md:px-5 ${blocking.length > 0 ? 'border-cd-seal bg-cd-seal/30 text-cd-seal-text hover:bg-cd-seal/45' : 'border-cd-gold bg-cd-gold text-cd-ink hover:border-cd-gold-bright hover:bg-cd-gold-bright'}`}
          >
            {blocking.length > 0 ? <Hourglass size={20} aria-hidden /> : <ChevronsRight size={22} aria-hidden />}
            <span className="whitespace-nowrap">
              <span className="block text-base font-bold leading-5">{blocking.length > 0 ? T.hud.pending(blocking.length) : T.hud.endTurn}</span>
              <span className="block text-xs font-medium leading-4 max-md:hidden">{blocking.length > 0 ? T.hud.resolveFirst : T.hud.toMonth(calendarOf(game.turn + 1).month)}</span>
              <span className="block text-xs font-medium leading-4 tabular-nums md:hidden">{T.hud.toMonth(calendarOf(game.turn + 1).month)}</span>
            </span>
            <Kbd onLight={blocking.length === 0} className="max-md:hidden">E</Kbd>
          </button>
        </div>
      </div>

      <SortiePanel game={game} target={sortie?.target ?? null} from={sortie?.from ?? null} preset={sortie?.preset} onClose={() => setSortie(null)} onLaunch={launch} />
      <RosterPanel open={panel === 'roster'} game={game} onClose={() => setPanel(null)} onPrisoner={onPrisoner} onSeek={seek} onLocate={locate} />
      <DiplomacyPanel open={panel === 'diplomacy'} game={game} focus={diploFocus} act={act} onClose={() => setPanel(null)} />
      <ChronicleModal open={panel === 'chronicle'} game={game} onClose={() => setPanel(null)} />
      <EventModal game={game} event={event} onResolve={onResolve} onPrisoner={onPrisoner} />
    </div>
  )
}

/** 이달 우리가 낀 마지막 싸움터 — 전투를 마치고 돌아왔을 때 그 자리를 비춰 다음 물결을 이어 치기 쉽게 한다 */
const BATTLE_LOG_CODES = new Set(['conquer', 'conquer_neutral', 'repelled'])
function lastBattleSite(game: GameState): TerritoryId | null {
  for (let i = game.log.length - 1; i >= 0; i--) {
    const e = game.log[i]
    if (e.turn !== game.turn) break
    if (e.mine && BATTLE_LOG_CODES.has(e.code) && typeof e.params.at === 'string' && e.params.at in game.territories) return e.params.at as TerritoryId
  }
  return null
}

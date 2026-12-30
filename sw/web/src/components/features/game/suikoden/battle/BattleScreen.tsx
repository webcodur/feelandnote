/*
  천도 v2 — 합전. 양 진영 앞줄·뒷줄 세 칸씩. 위에는 행동 순서, 아래에는 지금 차례인 부대의 명령.
  적 차례와 자동 전투는 저절로 흐르고, 배속을 바꿀 수 있다. 일기토는 따로 겨룬다.
*/
'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FastForward, Flag, Play, Shield, Sparkles, Swords, Zap } from 'lucide-react'
import {
  autoDuel, availableActions, applyAction, closeDuel, duelRound, forecast, isPlayerTurn, nextActor, refuseDuel, retreat, stepAuto, swapPositions, threatsTo, timeline, unitById,
} from '@/lib/game/suikoden/battle'
import type { Forecast } from '@/lib/game/suikoden/battle'
import { SKILL_TARGET } from '@/lib/game/suikoden/constants'
import { PLAYER_ID } from '@/lib/game/suikoden/query'
import type { BattleSide, BattleState, BattleUnit, DuelMove, GameState } from '@/lib/game/suikoden/types'
import { finishBattle } from '@/lib/game/suikoden/war'
import { makeNames, useCheondo } from '../context'
import { pickLine, useLines } from '../hooks/useCheondoData'
import { formatBattleLog, num } from '../i18n'
import { battlefieldArt } from '../ui/art'
import { GameButton, Kbd, MusicSlot, Panel, PanelBody, PanelFoot, PanelTitle, Rail } from '../ui/Frame'
import { isShortcut, useLayer } from '../ui/layers'
import { useWide } from '../hooks/useWide'
import { Portrait } from '../ui/HeroBits'
import { SceneBanner } from '../ui/Scene'
import { Modal } from '../ui/Overlay'
import { alpha, INK } from '../ui/theme'
import { BattleStage, ForecastPanel } from './BattleStage'
import DuelOverlay from './DuelOverlay'
import { CARD_SIZE, MilitiaFace, TroopBar, UnitCard } from './UnitCard'

interface BattleScreenProps {
  game: GameState
  setGame: (s: GameState) => void
}

type Pending = { kind: 'attack' | 'skill' | 'duel' } | null

/** 컷인이 지나가는 시간 — ui/styles.ts의 cheondo-cut-first와 같이 바꾼다 */
const CUT_MS = 650
const NO_THREATS: ReturnType<typeof threatsTo> = new Map()
const STEP_MS = { 1: 850, 2: 430, 3: 190 } as const

export default function BattleScreen({ game, setGame }: BattleScreenProps) {
  const { roster, T, locale, sfx, voice, toast, openHero } = useCheondo()
  const b = game.battle!
  const names = useMemo(() => makeNames(roster, locale, T, game), [roster, locale, T, game])
  const scene = battlefieldArt(b.territory)
  // 빠른 진행에서는 컷인을 건너뛴다. 컷인이 있으면 칼자국과 숫자는 그 뒤에 나온다
  const showCut = !!b.fx && game.settings.battleSpeed === 1 && !!(b.fx.skill || b.fx.kind === 'crit' || b.fx.kind === 'duel')
  const playerSide: BattleSide | null = b.playerSide
  const [started, setStarted] = useState(() => b.log.length > 0 || !playerSide)
  const [swapFrom, setSwapFrom] = useState<string | null>(null)
  const [pending, setPending] = useState<Pending>(null)
  /** 가리킨 부대 */
  const [pointed, setPointed] = useState<string | null>(null)
  /** 지금 마우스가 올라간 부대 — 윗줄 순서와 부대 카드가 서로를 밝힌다 */
  const [hovered, setHovered] = useState<string | null>(null)
  const [confirmRetreat, setConfirmRetreat] = useState(false)
  const [hiddenBark, setHiddenBark] = useState(0)
  const wide = useWide('stage')
  const speed = game.settings.battleSpeed
  const auto = game.settings.autoBattle
  const heroIds = useMemo(() => b.units.filter((u) => !u.militia).map((u) => u.heroId), [b.units])
  const lines = useLines(heroIds.slice(0, 12))

  // 기술·일기토·회심의 일격이 나오면 그 부대가 외친다
  const fxNow = b.fx
  const barkLines = fxNow ? lines[fxNow.actor] : null
  const barkSource = useMemo(() => {
    if (!fxNow || !(fxNow.kind === 'skill' || fxNow.kind === 'duel' || fxNow.kind === 'buff' || fxNow.kind === 'crit')) return null
    const line = pickLine(barkLines, 'clash', fxNow.id)
    return line ? { id: fxNow.id, heroId: fxNow.actor, text: line.text, variant: line.variant } : null
  }, [fxNow, barkLines])

  const actor = nextActor(b)
  const myTurn = started && isPlayerTurn(b) && !auto
  const actions = actor && myTurn ? availableActions(b, actor) : null
  // 따로 고르지 않으면 공격 — 적을 바로 누르면 친다
  const mode: Pending = pending ?? (actions && actions.attack.length > 0 ? { kind: 'attack' } : null)

  const mutate = useCallback((fn: (draft: GameState) => void) => {
    const draft = structuredClone(game)
    fn(draft)
    setGame(draft)
  }, [game, setGame])

  // 자동 진행 — 적 차례, 자동 전투, 결투가 끝난 뒤
  useEffect(() => {
    if (!started || b.result) return
    if (b.duel) {
      if (b.duel.done) {
        const id = window.setTimeout(() => mutate((d) => closeDuel(d.battle!)), 1400)
        return () => window.clearTimeout(id)
      }
      if (auto) {
        const id = window.setTimeout(() => mutate((d) => autoDuel(d.battle!, d)), 500)
        return () => window.clearTimeout(id)
      }
      return
    }
    if (myTurn) return
    const id = window.setTimeout(() => mutate((d) => stepAuto(d.battle!, d)), STEP_MS[speed] + (showCut ? CUT_MS : 0))
    return () => window.clearTimeout(id)
  }, [started, b.result, b.duel, myTurn, speed, auto, mutate, b.fxSeq, showCut])

  // 효과음·외침
  const lastFx = useRef(0)
  useEffect(() => {
    const fx = b.fx
    if (!fx || fx.id === lastFx.current) return
    lastFx.current = fx.id
    if (fx.kind === 'hit') sfx('slash')
    else if (fx.kind === 'crit') sfx('assault')
    else if (fx.kind === 'skill') sfx(fx.skill === 'fire' || fx.skill === 'confuse' ? 'stratagem' : 'clang')
    else if (fx.kind === 'heal' || fx.kind === 'buff') sfx('govern')
    else if (fx.kind === 'duel') sfx('clang')
    if (barkSource) {
      const hero = roster.byId.get(barkSource.heroId)
      if (hero && unitById(b, barkSource.heroId)?.side === playerSide) voice(hero, 'clash', barkSource.variant)
    }
  }, [b.fx, b, sfx, roster, voice, playerSide, barkSource])

  // 외침은 1.8초 뒤 걷힌다 — 걷는 일만 타이머가 하고, 무엇을 외칠지는 그릴 때 정한다
  useEffect(() => {
    if (!barkSource) return
    const id = window.setTimeout(() => setHiddenBark(barkSource.id), 1800)
    return () => window.clearTimeout(id)
  }, [barkSource])

  // 우리 쪽 대장 — 군주가 나왔으면 군주, 아니면 가장 이름난 부대. 싸움을 열고 닫는 말을 맡는다
  const lead = useMemo(() => {
    if (!playerSide) return null
    const ours = b.units.filter((u) => u.side === playerSide && !u.militia)
    const top = ours.find((u) => u.isLord) ?? ours.sort((x, y) => (roster.byId.get(y.heroId)?.score ?? 0) - (roster.byId.get(x.heroId)?.score ?? 0))[0]
    return top ? roster.byId.get(top.heroId) ?? null : null
  }, [b.units, playerSide, roster])
  const [opening, setOpening] = useState<{ id: number; heroId: string; text: string; variant: number } | null>(null)
  const begin = () => {
    sfx('start')
    setStarted(true)
    setSwapFrom(null)
    const line = lead ? pickLine(lines[lead.id], 'deploy', b.territory.length + game.turn) : null
    if (lead && line) {
      setOpening({ id: -1, heroId: lead.id, text: line.text, variant: line.variant })
      voice(lead, 'deploy', line.variant)
      window.setTimeout(() => setOpening(null), 2400)
    }
  }
  const bark = barkSource && barkSource.id !== hiddenBark ? barkSource : opening

  // 끝나면 대장이 이긴 말·진 말을 남긴다
  const won = playerSide && b.result ? b.result === playerSide : null
  const closing = lead && won !== null ? pickLine(lines[lead.id], won ? 'win' : 'lose', game.turn) : null

  // 결과 소리
  const resultPlayed = useRef(false)
  useEffect(() => {
    if (!b.result || resultPlayed.current) return
    resultPlayed.current = true
    sfx(won === false ? 'lose' : 'win')
    if (lead && closing && won !== null) voice(lead, won ? 'win' : 'lose', closing.variant)
  }, [b.result, won, sfx, lead, closing, voice])

  /** 방금 친 시각 — 이어 누른 손이 인물 정보 창을 열지 않게 잠깐 흘려보낸다 */
  const actedAt = useRef(-Infinity)
  const act = (kind: 'attack' | 'skill' | 'duel' | 'guard', target?: string) => {
    if (!actor) return
    setPending(null)
    mutate((d) => applyAction(d.battle!, d, { kind, actor: actor.heroId, target }))
  }

  const skillMode = actor ? SKILL_TARGET[actor.skill] : null

  const onUnitClick = (u: BattleUnit, touch: boolean, at: number) => {
    if (!started) {
      if (u.side !== playerSide) return
      if (!swapFrom) { setSwapFrom(u.heroId); sfx('pick'); return }
      if (swapFrom === u.heroId) { setSwapFrom(null); return }
      const from = swapFrom
      mutate((d) => {
        const a = unitById(d.battle!, from)!
        swapPositions(d.battle!, u.heroId, a.row, a.col)
        swapPositions(d.battle!, from, u.row, u.col)
      })
      setSwapFrom(null)
      sfx('click')
      return
    }
    if (mode && targetable.has(u.heroId)) {
      // 손가락은 가리킬 수 없으니 첫 번에는 겨누기만 해 예상을 보인다
      if (touch && aimedUnit?.heroId !== u.heroId) { setPointed(u.heroId); sfx('pick'); return }
      actedAt.current = at
      act(mode.kind, u.heroId)
      return
    }
    if (myTurn && mode && (u.side !== playerSide || pending)) {
      toast(mode.kind === 'skill' && skillMode === 'ally' ? T.battle.pickAlly : u.side === playerSide ? T.battle.pickTarget : T.battle.outOfReach, 'bad')
      return
    }
    if (!u.militia && at - actedAt.current > 700) openHero(u.heroId)
  }

  // 여섯 칸 남짓이라 그릴 때마다 새로 셈한다(actions가 매번 새로 나오므로 기억해 둘 까닭이 없다)
  const targetList = !mode || !actions ? [] : mode.kind === 'attack' ? actions.attack : mode.kind === 'skill' ? actions.skill : actions.duel
  const targetable = new Set(targetList.map((u) => u.heroId))

  // 겨눔 — 가리킨 적이 칠 수 있는 적이면 그 적, 아니면 가장 크게 무너뜨릴 적
  const strike = mode?.kind === 'attack' || mode?.kind === 'skill' ? mode.kind : null
  const previews = new Map(actor && strike ? targetList.flatMap((u) => { const f = forecast(b, actor, u, strike); return f ? [[u.heroId, f] as const] : [] }) : [])
  const best = [...targetList].sort((x, y) => (previews.get(y.heroId)?.max ?? 0) / y.troops - (previews.get(x.heroId)?.max ?? 0) / x.troops)[0] ?? null
  const aimedUnit = targetList.find((u) => u.heroId === pointed) ?? best
  // 화공은 겨눈 적과 같은 줄에 선 부대를 모두 친다
  const caught = new Set(aimedUnit && strike === 'skill' && actor?.skill === 'fire' ? targetList.filter((u) => u.row === aimedUnit.row).map((u) => u.heroId) : [])
  const shown = caught.size > 0 ? new Map([...previews].filter(([id]) => caught.has(id))) : previews
  const aimedForecast = aimedUnit ? previews.get(aimedUnit.heroId) ?? null : null

  const setSetting = (patch: Partial<GameState['settings']>) => mutate((d) => { d.settings = { ...d.settings, ...patch } })

  const order = timeline(b, 12)
  // 내 차례에는 적이 다음에 누구를 칠지 미리 보인다 — 막을지, 먼저 칠지 고르는 단서다
  const threats = playerSide && !b.result && (!started || myTurn) ? threatsTo(b, playerSide) : NO_THREATS
  const turnNo = (id: string) => { const i = order.findIndex((o) => o.heroId === id); return i < 0 ? null : i + 1 }
  const nameOf = (id: string) => {
    if (id.startsWith('militia:')) return `${T.battle.militia} ${Number(id.split(':')[2]) + 1}`
    return names.hero(id)
  }
  const sideLabel = (side: BattleSide) => {
    const fid = side === 'attacker' ? b.attacker : b.defender
    if (!fid) return T.neutral
    return fid === PLAYER_ID ? T.battle.ours : names.faction(fid)
  }
  const leftSide: BattleSide = playerSide ?? 'attacker'
  const rightSide: BattleSide = leftSide === 'attacker' ? 'defender' : 'attacker'

  // 대치창 — 내 차례에는 나와 겨눈 적, 그 밖에는 방금 부딪친 두 부대(없으면 다음 차례)
  const clash = myTurn && actor ? [actor, aimedUnit] : b.fx ? [unitById(b, b.fx.actor), ...b.fx.targets.map((id) => unitById(b, id))] : [actor]
  const faceOf = (side: BattleSide) => clash.find((u) => u?.side === side) ?? null

  const onSkill = () => {
    if (!actor || !actions?.skillReady) return
    if (skillMode === 'allies' || skillMode === 'self') act('skill')
    else toggle('skill')
  }

  const skillBlocked = !actor || !actions ? null
    : !actions.skillReady ? T.battle.cooldown(actor.cooldown)
      : skillMode !== 'allies' && skillMode !== 'self' && actions.skill.length === 0 ? T.battle.outOfReach : null
  const toggle = (kind: 'attack' | 'skill' | 'duel') => { sfx('click'); setPending(pending?.kind === kind ? null : { kind }) }
  const toggleAuto = () => { setPending(null); setSetting({ autoBattle: !auto }) }
  const cycleSpeed = () => setSetting({ battleSpeed: ((speed % 3) + 1) as 1 | 2 | 3 })

  // 단축키 — 1 공격 2 기술 3 일기토 4 방어, A 자동, S 속도, Esc 고르던 명령 거두기
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isShortcut(e) || b.duel || b.result) return
      const k = e.key.toLowerCase()
      if (k === 'escape') {
        if (!pending && !swapFrom) return
        e.stopPropagation()
        setPending(null)
        setSwapFrom(null)
      } else if (k === 'a' && playerSide) toggleAuto()
      else if (k === 's' && playerSide) cycleSpeed()
      else if (!actions) return
      else if (k === '1' && actions.attack.length > 0) toggle('attack')
      else if (k === '2' && !skillBlocked) onSkill()
      else if (k === '3' && actions.duel.length > 0) toggle('duel')
      else if (k === '4') act('guard')
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })

  const commands = actor && actions ? (
    <div className="grid auto-cols-fr grid-flow-col gap-1.5 md:flex md:gap-2">
      <ActionButton icon={<Swords size={18} />} hotkey="1" label={T.battle.attack} active={mode?.kind === 'attack'} blocked={actions.attack.length === 0 ? T.battle.outOfReach : null} onClick={() => toggle('attack')} />
      <ActionButton icon={<Sparkles size={18} />} hotkey="2" label={T.battle.skills[actor.skill]} active={mode?.kind === 'skill'} blocked={skillBlocked} onClick={onSkill} hint={actions.skillReady ? undefined : T.battle.cooldown(actor.cooldown)} title={T.battle.skillDesc[actor.skill]} />
      {actions.duel.length > 0 && <ActionButton icon={<Zap size={18} />} hotkey="3" label={T.battle.duel} active={mode?.kind === 'duel'} onClick={() => toggle('duel')} />}
      <ActionButton icon={<Shield size={18} />} hotkey="4" label={T.battle.guard} onClick={() => act('guard')} />
    </div>
  ) : null

  const recentLog = b.log.slice(-4)
  const lastLog = b.log.length > 0 ? b.log[b.log.length - 1] : null

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden" style={{ background: `radial-gradient(ellipse at 50% 55%, ${INK.raised} 0%, ${INK.bg} 60%)` }}>
      {/* 싸우는 땅의 풍경 — 부대 카드가 읽히도록 흐리고 어둡게 깐다 */}
      {scene && (
        <>
          {/* 크게 키우면(transform) 넘친 만큼 화면이 밀려 윗줄이 잘린다 — 제자리 크기로만 깐다 */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={scene} alt="" aria-hidden decoding="async" className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover" style={{ opacity: 0.85 }} />
          <span aria-hidden className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(5,5,6,0.7) 0%, rgba(5,5,6,0.2) 30%, rgba(5,5,6,0.25) 65%, rgba(5,5,6,0.85) 100%)' }} />
        </>
      )}
      {/* 윗줄 */}
      {/* 넓은 화면: 사기 · 땅과 합 · 사기 · 버튼이 한 줄. 휴대폰: 첫 줄에 두 사기 막대를 반씩, 둘째 줄에 땅과 합(왼쪽)·버튼(오른쪽) */}
      <header className="relative z-10 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-cd-line bg-cd-bg/90 px-3 py-1.5 sm:px-4">
        <MoraleBar label={sideLabel(leftSide)} value={b.morale[leftSide]} color={leftSide === playerSide ? INK.jade : INK.gold} />
        <div className="text-center leading-tight max-sm:order-1 max-sm:min-w-0 max-sm:flex-1 max-sm:basis-0 max-sm:text-left">
          <p className="min-w-0 truncate text-xs font-medium text-cd-gold">{names.territory(b.territory)}</p>
          <p className="whitespace-nowrap text-sm font-semibold tabular-nums text-cd-text">{T.battle.round(b.round, b.maxRounds)}</p>
        </div>
        <MoraleBar label={sideLabel(rightSide)} value={b.morale[rightSide]} color={INK.sealBright} right />
        <div className="ml-auto flex shrink-0 items-center gap-1 max-sm:order-2">
          {playerSide && (
            <>
              <GameButton size="sm" variant={auto ? 'jade' : 'ghost'} onClick={toggleAuto} aria-pressed={auto} title={`${T.battle.auto} (A)`} className="max-sm:gap-1 max-sm:px-2"><Play size={16} aria-hidden /><span className="max-sm:hidden">{T.battle.auto}</span><span className="sm:hidden">{T.battle.autoShort}</span><Kbd>A</Kbd></GameButton>
              <GameButton size="sm" onClick={cycleSpeed} title={`${T.battle.speed} (S)`} aria-label={`${T.battle.speed} ${speed}`} className="tabular-nums max-sm:gap-1 max-sm:px-2"><FastForward size={16} aria-hidden />×{speed}</GameButton>
              <GameButton size="sm" variant="danger" disabled={!!b.result} onClick={() => setConfirmRetreat(true)} className="max-sm:gap-1 max-sm:px-2"><Flag size={16} aria-hidden />{T.battle.retreat}</GameButton>
            </>
          )}
          <MusicSlot />
        </div>
      </header>

      {/* 행동 순서 */}
      <Rail className="relative z-10 shrink-0 gap-2 px-3 py-1.5 sm:px-4" label={T.battle.turnOrder}>
        {order.map((o, i) => {
          const u = unitById(b, o.heroId)
          const hero = roster.byId.get(o.heroId) ?? null
          const mine = o.side === playerSide
          return (
            <div key={`${o.heroId}-${i}`} className={`relative flex shrink-0 flex-col items-center gap-1 ${hovered === o.heroId ? 'brightness-150' : ''}`} title={nameOf(o.heroId)} onPointerEnter={() => { setPointed(o.heroId); setHovered(o.heroId) }} onPointerLeave={() => setHovered(null)}>
              <div className={i === 0 ? 'cheondo-turn' : ''} style={{ borderRadius: 6, boxShadow: i === 0 ? undefined : `0 0 0 ${hovered === o.heroId ? 3 : 2}px ${hovered === o.heroId ? INK.goldBright : mine ? alpha(INK.jade, 0.8) : alpha(INK.seal, 0.8)}` }}>
                {u?.militia ? <MilitiaFace size={i === 0 ? 44 : 36} /> : <Portrait hero={hero} size={i === 0 ? 44 : 36} />}
              </div>
              <span className="absolute left-0 top-0 grid h-4 min-w-4 place-items-center rounded-br-[4px] rounded-tl-[6px] bg-black/80 px-0.5 text-xs font-bold leading-none tabular-nums" style={{ color: mine ? INK.jadeText : INK.sealText }}>{i + 1}</span>
              {u && <TroopBar value={u.troops} max={u.maxTroops} color={mine ? INK.jade : INK.sealBright} height={4} />}
            </div>
          )
        })}
        {actor && (
          // 싸움 전(진형 짜기)에는 누가 먼저 나서는지 알려 준다 — 앞자리를 누구에게 맡길지 고르는 단서다
          <span className="ml-1 shrink-0 whitespace-nowrap text-sm font-medium" style={{ color: myTurn || (!started && actor.side === playerSide) ? INK.goldBright : INK.sub }}>
            {!started ? T.battle.firstMove(nameOf(actor.heroId)) : myTurn ? T.battle.wait(nameOf(actor.heroId)) : b.result ? '' : auto && actor.side === playerSide ? T.battle.auto : T.battle.enemyTurn}
          </span>
        )}
      </Rail>

      {/* 외침·전황 한 줄 — 부대 카드를 덮지 않도록 제 자리를 늘 비워 둔다. 좁은 화면은 아래 전황 줄이 없어 마지막 일을 여기 적는다 */}
      <div className="relative z-10 flex h-10 shrink-0 items-center justify-center px-3 text-center lg:landscape:hidden" aria-live="polite">
        {bark ? (
          <p key={`bark-${bark.id}`} className="cheondo-rise line-clamp-2 text-sm font-semibold leading-snug text-cd-text">
            <span className="mr-1.5 text-sm font-bold" style={{ color: unitById(b, bark.heroId)?.side === playerSide ? INK.goldBright : INK.sealBright }}>{nameOf(bark.heroId)}</span>
            「{bark.text}」
          </p>
        ) : lastLog ? (
          <p className="line-clamp-2 text-sm leading-snug md:hidden text-cd-sub">{formatBattleLog(locale, lastLog, nameOf)}</p>
        ) : null}
      </div>

      {/* 전장 */}
      {/* 가로로 넓은 화면(md 이상 가로 방향)은 두 진영이 좌우로, 그 밖(휴대폰·세로로 든 태블릿)은 위아래로 마주 본다 */}
      <div data-cut={showCut || undefined} className="relative z-0 flex min-h-0 flex-1 flex-col-reverse items-center justify-center gap-2 px-2 sm:gap-3 sm:px-6 md:landscape:flex-row md:landscape:gap-6 lg:landscape:gap-12">
        {/* 바닥 — 두 진영 사이에 금빛 길 */}
        <div className="pointer-events-none absolute inset-x-0 top-1/2 hidden h-[62%] -translate-y-1/2 md:landscape:block" aria-hidden style={{ background: 'radial-gradient(ellipse 60% 50% at 50% 50%, rgba(212,175,55,0.07), transparent 70%)' }} />
        <Formation battle={b} side={leftSide} mirrored={false} onUnit={onUnitClick} targetable={targetable} actorId={actor?.heroId ?? null} swapFrom={swapFrom} nameOf={nameOf} aimedId={aimedUnit?.heroId ?? null} previews={shown} onAim={setPointed} arranging={!started} hovered={hovered} onHover={setHovered} turnNo={turnNo} caught={caught} threats={threats} />
        {/* 두 진영의 경계 — 좌우로 마주 보면 세로 금선, 위아래로 마주 보면 가로 금선. 가운데 검 표지 */}
        <div className="relative my-2.5 h-px w-[min(100%,26rem)] shrink-0 md:portrait:w-[min(100%,40rem)] md:landscape:my-0 md:landscape:h-auto md:landscape:w-px md:landscape:self-stretch lg:landscape:opacity-60" aria-hidden>
          <span className="absolute inset-0 bg-[linear-gradient(90deg,transparent,rgba(212,175,55,0.4),transparent)] md:landscape:bg-[linear-gradient(transparent,rgba(212,175,55,0.3),transparent)]" />
          <span className="absolute left-1/2 top-1/2 grid h-6 w-6 -translate-x-1/2 -translate-y-1/2 rotate-45 place-items-center rounded-[4px] border md:landscape:h-12 md:landscape:w-12" style={{ borderColor: INK.lineStrong, background: INK.bg }}>
            <Swords size={18} className="h-3 w-3 -rotate-45 md:landscape:h-[18px] md:landscape:w-[18px] text-cd-gold" />
          </span>
        </div>
        <Formation battle={b} side={rightSide} mirrored onUnit={onUnitClick} targetable={targetable} actorId={actor?.heroId ?? null} swapFrom={null} nameOf={nameOf} aimedId={aimedUnit?.heroId ?? null} previews={shown} onAim={setPointed} arranging={!started} hovered={hovered} onHover={setHovered} turnNo={turnNo} caught={caught} threats={threats} />

        {b.fx && showCut && <CutIn key={`fx-${b.fx.id}`} battle={b} mine={unitById(b, b.fx.actor)?.side === playerSide} name={nameOf(b.fx.actor)} />}
      </div>

      {/* 아랫줄 — 명령 */}
      {/* 싸움이 시작되면 휴대폰 아랫줄 높이를 내 차례 높이로 묶어 차례가 바뀔 때마다 전장이 들썩이지 않게 한다 */}
      <footer className={`relative z-10 flex flex-col justify-center gap-2 border-t border-cd-line bg-cd-bg/95 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-4 lg:landscape:px-0 lg:landscape:py-0 ${started ? 'max-md:min-h-[114px]' : 'lg:landscape:px-4! lg:landscape:py-3!'}`}>
        {!started ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="flex-1 text-sm text-cd-sub"><b className="font-semibold text-cd-gold-bright">{T.battle.placement}</b> · {T.battle.placementHint}</p>
            <GameButton autoFocus variant="primary" size="lg" onClick={begin} className="max-sm:w-full"><Swords size={18} aria-hidden />{T.battle.begin}</GameButton>
          </div>
        ) : wide ? (
          <BattleStage left={faceOf(leftSide)} right={faceOf(rightSide)} actor={myTurn ? actor : null} aim={aimedUnit && aimedForecast ? { target: aimedUnit, forecast: aimedForecast } : null} bark={bark} nameOf={nameOf}>
            {myTurn && actor && actions ? (
              <>
                <p className="max-w-full truncate text-sm font-semibold text-cd-gold-bright">{mode?.kind === 'skill' ? T.battle.skillDesc[actor.skill] : T.battle.pickTarget}</p>
                {commands}
                {aimedUnit && aimedForecast ? <ForecastPanel forecast={aimedForecast} target={aimedUnit} row={caught.size} toward={aimedUnit.side === leftSide ? 'left' : 'right'} /> : <p className="truncate text-sm text-cd-sub">{T.battle.skillDesc[actor.skill]}</p>}
              </>
            ) : (
              <>
                <p className="text-sm text-cd-sub">{b.result ? '' : `${auto ? T.battle.auto : T.battle.enemyTurn}…`}</p>
                {lastLog && <p className="line-clamp-2 text-lg font-bold text-cd-text">{formatBattleLog(locale, lastLog, nameOf)}</p>}
                <p className="line-clamp-1 text-xs text-cd-sub">{recentLog.slice(-3, -1).map((l) => formatBattleLog(locale, l, nameOf)).join('   ')}</p>
              </>
            )}
          </BattleStage>
        ) : myTurn && actor && actions ? (
          // 휴대폰: 윗줄에 누구 차례인지와 기술 설명, 아랫줄에 명령 버튼을 한 폭으로 나눠 세운다
          <div className="flex flex-col gap-2 md:flex-row md:items-center">
            <div className="flex min-w-0 items-center gap-2 md:shrink-0 md:pr-2">
              <Portrait hero={roster.byId.get(actor.heroId) ?? null} size={40} ring />
              <div className="min-w-0 shrink-0 leading-tight">
                <p className="truncate text-sm font-bold text-cd-text">{nameOf(actor.heroId)}</p>
                <p className="text-xs" style={{ color: mode ? INK.goldBright : INK.sub }}>{mode ? (mode.kind === 'skill' && skillMode === 'ally' ? T.battle.tapAlly : T.battle.tapTarget) : T.classes[actor.cls]}</p>
              </div>
              <div className="ml-1 min-w-0 flex-1 border-l border-cd-line pl-2 md:hidden">
                {aimedUnit && aimedForecast ? <ForecastPanel forecast={aimedForecast} target={aimedUnit} row={caught.size} /> : <p className="line-clamp-2 text-xs leading-snug text-cd-sub"><b className="text-cd-gold-bright">{T.battle.skills[actor.skill]}</b> {T.battle.skillDesc[actor.skill]}</p>}
              </div>
            </div>
            {commands}
            <div className="ml-auto hidden min-w-0 md:block">{aimedUnit && aimedForecast && <ForecastPanel forecast={aimedForecast} target={aimedUnit} row={caught.size} />}</div>
          </div>
        ) : (
          <p className="h-9 text-sm leading-9 text-cd-sub">{b.result ? '' : `${auto ? T.battle.auto : T.battle.enemyTurn}…`}</p>
        )}
        <ul className="hidden gap-4 overflow-hidden text-xs md:flex lg:landscape:hidden" aria-live="polite">
          {recentLog.map((l, i) => (
            <li key={`${b.log.length - recentLog.length + i}`} className="truncate" style={{ color: i === recentLog.length - 1 ? INK.text : INK.sub }}>{formatBattleLog(locale, l, nameOf)}</li>
          ))}
        </ul>
      </footer>

      {/* 일기토 */}
      {b.duel && <DuelOverlay battle={b} nameOf={nameOf} onMove={(m: DuelMove) => mutate((d) => duelRound(d.battle!, d, m))} onRefuse={() => mutate((d) => refuseDuel(d.battle!))} onClose={() => mutate((d) => closeDuel(d.battle!))} />}

      {/* 결과 */}
      {b.result && <BattleResult battle={b} onContinue={() => mutate((d) => { finishBattle(d, roster) })} placeName={names.territory(b.territory)} speaker={closing && lead ? { name: lead.name, text: closing.text } : null} />}

      <Modal open={confirmRetreat} onClose={() => setConfirmRetreat(false)} width={400}>
        <PanelTitle title={T.battle.retreat} />
        <PanelBody><p className="text-sm text-cd-text">{T.battle.retreatConfirm}</p></PanelBody>
        <PanelFoot>
            <GameButton data-autofocus onClick={() => setConfirmRetreat(false)}>{T.cancel}</GameButton>
            <GameButton variant="danger" onClick={() => { setConfirmRetreat(false); if (playerSide) mutate((d) => retreat(d.battle!, playerSide)) }}><Flag size={18} aria-hidden />{T.battle.retreat}</GameButton>
        </PanelFoot>
      </Modal>
    </div>
  )
}

function MoraleBar({ label, value, color, right }: { label: string; value: number; color: string; right?: boolean }) {
  const { T } = useCheondo()
  return (
    // 휴대폰은 두 막대가 첫 줄을 반씩 나눠 갖는다(사이 간격 gap-x-3보다 조금 더 빼 소수점 반올림에도 줄이 넘치지 않게)
    <div className={`flex w-[min(34vw,260px)] flex-col gap-1 max-sm:w-[calc(50%-0.5rem)] ${right ? 'items-end text-right max-sm:ml-auto' : ''}`}>
      <span className="flex w-full items-baseline justify-between gap-2 text-xs">
        <span className="truncate font-semibold" style={{ color: INK.text, order: right ? 2 : 1 }}>{label}</span>
        <span className="shrink-0 tabular-nums" style={{ color: INK.sub, order: right ? 1 : 2 }}>{T.battle.morale} {Math.round(value)}</span>
      </span>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.09]" style={{ transform: right ? 'scaleX(-1)' : undefined }}>
        <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: color }} />
      </div>
    </div>
  )
}

function ActionButton({ icon, label, onClick, active, blocked, hint, title, hotkey }: { icon: React.ReactNode; label: string; onClick: () => void; active?: boolean; blocked?: string | null; hint?: string; title?: string; hotkey: string }) {
  return (
    // 휴대폰은 버튼 폭이 좁아 덧말(재사용까지·뒷줄 위력)을 이름 아래로 내린다
    <GameButton onClick={onClick} blocked={blocked} title={title} aria-pressed={active} variant={active ? 'primary' : 'ghost'} className="min-w-0 max-md:h-12 max-md:gap-1.5 max-md:px-1">
      <span aria-hidden className="shrink-0">{icon}</span>
      <span className="flex min-w-0 flex-col items-start leading-tight md:flex-row md:items-baseline md:gap-2">
        <span className="max-w-full truncate">{label}</span>
        {hint && <span className="max-w-full truncate text-xs font-normal">{hint}</span>}
      </span>
      <Kbd onLight={active} className="max-md:hidden">{hotkey}</Kbd>
    </GameButton>
  )
}

/**
 * 한 진영 — 앞줄이 가운데를 향한다.
 * 넓은 화면은 좌우로 마주 보고(줄이 세로), 좁은 화면은 위아래로 마주 본다(줄이 가로, 적이 위).
 * 줄 순서는 넓은 화면 기준으로 두고 좁은 화면에서는 flex-col-reverse로 뒤집는다.
 */
function Formation({ battle, side, mirrored, onUnit, targetable, actorId, swapFrom, nameOf, aimedId, previews, onAim, arranging, hovered, onHover, turnNo, caught, threats }: {
  battle: BattleState; side: BattleSide; mirrored: boolean; onUnit: (u: BattleUnit, touch: boolean, at: number) => void; targetable: Set<string>; actorId: string | null; swapFrom: string | null; nameOf: (id: string) => string
  hovered: string | null; onHover: (id: string | null) => void; turnNo: (id: string) => number | null; caught: Set<string>; threats: ReturnType<typeof threatsTo>
  aimedId: string | null; previews: Map<string, Forecast>; onAim: (id: string) => void; arranging: boolean
}) {
  const ordered = mirrored ? [0, 1] as const : [1, 0] as const
  return (
    <div className="flex flex-col-reverse items-center justify-center gap-1.5 sm:gap-3 md:landscape:flex-row">
      {ordered.map((row) => (
        <div key={row} className="flex flex-row gap-1.5 sm:gap-2.5 md:landscape:flex-col">
          {[0, 1, 2].map((col) => {
            const u = battle.units.find((x) => x.side === side && x.row === row && x.col === col)
            return u ? (
              <UnitCard key={u.heroId} unit={u} battle={battle} name={nameOf(u.heroId)} onClick={(touch, at) => onUnit(u, touch, at)} onAim={() => onAim(u.heroId)} onHover={(on) => onHover(on ? u.heroId : null)} hovered={hovered === u.heroId} turnNo={turnNo(u.heroId)} caught={caught.has(u.heroId)} threats={threats.get(u.heroId) ?? null} plotting={plotting(threats, u.heroId, hovered)} targetable={targetable.has(u.heroId)} aimed={aimedId === u.heroId} acting={actorId === u.heroId} swapping={swapFrom === u.heroId} preview={previews.get(u.heroId) ?? null} />
            ) : (
              // 빈 자리는 진형을 짤 때만 보인다
              <div key={`${row}-${col}`} className={`${CARD_SIZE} rounded-control ${arranging ? 'border border-dashed border-cd-hair bg-black/20' : ''}`} />
            )
          })}
        </div>
      ))}
    </div>
  )
}

/** 기술·회심·일기토가 터질 때 두 진영 사이를 가르는 띠. 쓴 사람의 눈매와 기술 이름을 크게 보인다 */
function CutIn({ battle, mine, name }: { battle: BattleState; mine: boolean; name: string }) {
  const { roster, T } = useCheondo()
  const fx = battle.fx!
  const hero = roster.byId.get(fx.actor) ?? null
  const color = mine ? INK.goldBright : INK.sealBright
  const label = fx.kind === 'duel' ? T.battle.duel : fx.skill ? T.battle.skills[fx.skill] : T.battle.forecast.crit
  return (
    <div className="pointer-events-none absolute inset-x-0 top-1/2 z-20 -translate-y-1/2" aria-hidden>
      <div className={`cheondo-cutin mx-auto flex h-20 w-full max-w-3xl items-stretch overflow-hidden sm:h-28 ${mine ? '' : 'flex-row-reverse [--from:40px]'}`} style={{ clipPath: 'polygon(5% 0, 100% 0, 95% 100%, 0 100%)', background: `linear-gradient(${mine ? 90 : 270}deg, rgba(8,8,10,0.96) 40%, ${alpha(color, 0.42)})`, boxShadow: `inset 0 2px 0 ${color}, inset 0 -2px 0 ${color}` }}>
        {hero && <Portrait hero={hero} size={280} fluid rounded="none" priority className="h-full w-[42%] shrink-0 [&>img]:object-[50%_40%]" />}
        <div className={`flex min-w-0 flex-1 flex-col justify-center gap-0.5 px-5 ${mine ? '' : 'items-end text-right'}`}>
          <span className="max-w-full truncate text-sm font-bold text-cd-text sm:text-base">{name}</span>
          <span className="whitespace-nowrap text-3xl font-black leading-none sm:text-5xl" style={{ color }}>{label}</span>
        </div>
      </div>
    </div>
  )
}

/** 가리킨 부대를 노리는 적인가 */
function plotting(threats: ReturnType<typeof threatsTo>, foe: string, hovered: string | null): boolean {
  return !!hovered && !!threats.get(hovered)?.some((x) => x.from === foe)
}

function BattleResult({ battle, onContinue, placeName, speaker }: { battle: BattleState; onContinue: () => void; placeName: string; speaker: { name: string; text: string } | null }) {
  const { T, locale, roster } = useCheondo()
  const boxRef = useRef<HTMLDivElement>(null)
  useLayer(true, boxRef)
  const playerSide: BattleSide = battle.playerSide ?? (battle.attacker === PLAYER_ID ? 'attacker' : 'defender')
  const won = battle.result === playerSide
  const enemySide: BattleSide = playerSide === 'attacker' ? 'defender' : 'attacker'
  const losses = (side: BattleSide) => battle.units.filter((u) => u.side === side).reduce((s, u) => s + Math.max(0, u.startTroops - u.troops), 0)
  const title = won ? T.battle.victory : T.battle.defeat
  // 으뜸 공 — 우리 부대 가운데 가장 많이 무너뜨린 사람
  const ace = battle.units.filter((u) => u.side === playerSide && !u.militia && u.dealt > 0).sort((x, y) => y.dealt - x.dealt)[0]
  const aceHero = ace ? roster.byId.get(ace.heroId) ?? null : null
  const tn = placeName
  const detail = playerSide === 'attacker' ? (won ? T.battle.conquered(tn) : T.battle.failed(tn)) : (won ? T.battle.held(tn) : T.battle.lost(tn))
  return (
    <div ref={boxRef} data-layer role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} className="absolute inset-0 z-30 grid place-items-center overflow-y-auto bg-black/75 p-4 outline-none">
      <Panel className="w-full max-w-lg overflow-hidden cheondo-rise">
        <SceneBanner scene={won ? 'siege' : 'fallen'} className="h-36 sm:h-44">
          <h2 className="cheondo-stamp text-5xl font-black tracking-tight [text-shadow:0_2px_16px_rgba(0,0,0,0.9)]" style={{ color: won ? INK.goldBright : INK.sealText }}>{title}</h2>
        </SceneBanner>
        <div className="flex flex-col items-center gap-3 p-6 pt-3 text-center">
          <p className="text-sm text-cd-text">{detail}</p>
          {speaker && (
            <figure className="w-full border-y px-2 py-2.5 border-cd-line">
              <blockquote className="text-sm leading-relaxed text-cd-text">「{speaker.text}」</blockquote>
              <figcaption className="mt-1 text-xs font-semibold text-cd-gold">{speaker.name}</figcaption>
            </figure>
          )}
          {/* 공격에 실패해도 수비군이 잃은 병력은 이달 안에 돌아오지 않는다 — 다음 물결로 이어 치는 길을 알려 준다 */}
          {/* 주인 없는 땅의 토박이는 다음 싸움에 다시 온전히 나오므로 세력 땅에서만 알린다 */}
          {!won && playerSide === 'attacker' && !!battle.defender && losses(enemySide) > 0 && (
            <p className="text-sm leading-relaxed text-cd-gold-bright">{T.battle.waveHint}</p>
          )}
          {aceHero && (
            <div className="flex w-full items-center gap-3 rounded-control border border-cd-line bg-cd-gold/10 p-2.5 text-left">
              <Portrait hero={aceHero} size={72} ring />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-cd-gold">{T.battle.ace}</p>
                <p className="truncate text-base font-bold text-cd-text">{aceHero.name}</p>
                <p className="text-sm tabular-nums text-cd-sub">{T.battle.aceDealt(num(locale, Math.round(ace.dealt)))}</p>
              </div>
            </div>
          )}
          <div className="grid w-full grid-cols-2 gap-2 text-sm">
            <div className="rounded-control border border-cd-hair bg-white/[0.025] px-2 py-2">
              <p className="text-xs text-cd-sub">{T.battle.lossesOurs}</p>
              <p className="text-base font-bold tabular-nums text-cd-text">{num(locale, losses(playerSide))}</p>
            </div>
            <div className="rounded-control border border-cd-hair bg-white/[0.025] px-2 py-2">
              <p className="text-xs text-cd-sub">{T.battle.lossesEnemy}</p>
              <p className="text-base font-bold tabular-nums text-cd-text">{num(locale, losses(enemySide))}</p>
            </div>
          </div>
          <GameButton data-autofocus variant="primary" size="lg" onClick={onContinue} className="mt-1 w-full">{T.battle.continue}</GameButton>
        </div>
      </Panel>
    </div>
  )
}

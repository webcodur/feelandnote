/*
  천도 v2 — 부대 카드. 얼굴이 칸을 가득 채우고, 이름과 병력은 아래에 얹는다.
  칠 수 있는 적은 병력 막대에 잃을 몫이 미리 붉게 빠져 보인다.
*/
'use client'

import { useRef } from 'react'
import { Building2, Crosshair, Crown, X } from 'lucide-react'
import type { Forecast, Threat } from '@/lib/game/suikoden/battle'
import { CLASSES } from '@/lib/game/suikoden/constants'
import type { BattleState, BattleUnit } from '@/lib/game/suikoden/types'
import { useCheondo } from '../context'
import { num } from '../i18n'
import { GradeBadge, Portrait } from '../ui/HeroBits'
import { alpha, INK } from '../ui/theme'

/**
 * 부대 칸 크기 — 빈 칸과 부대 카드가 같이 쓴다. 넓은 화면일수록 크게.
 * 휴대폰은 네 줄(적 두 줄·우리 두 줄)이 화면 높이를 나눠 갖는다: 윗줄·순서·외침·아랫줄·경계선(약 392px)을 뺀 높이의 4분의 1.
 * 세로로 든 태블릿도 네 줄로 쌓이므로 같은 셈으로 키운다.
 * 넓은 화면은 세 줄이 윗줄·순서·대치창(약 370px)을 뺀 높이를 나눠 갖고, 폭은 얼굴이 잘리지 않게 높이의 1.25배로 묶는다.
 */
export const CARD_SIZE = 'h-[clamp(76px,calc((100dvh_-_392px)/4),128px)] w-[min(124px,calc((100vw_-_28px)/3))] sm:h-[104px] sm:w-[148px] md:portrait:h-[clamp(104px,calc((100dvh_-_400px)/4),156px)] md:portrait:w-[min(220px,calc((100vw_-_72px)/3))] lg:landscape:h-[clamp(104px,calc((100dvh_-_370px)/3),212px)] lg:landscape:w-[clamp(140px,calc((100dvh_-_370px)*0.42),265px)]'

const SHADOW = '[text-shadow:0_1px_3px_rgba(0,0,0,0.95)]'

export function MilitiaFace({ size, className }: { size: number; className?: string }) {
  return <span className={`grid place-items-center bg-cd-raised text-cd-gold-dim ${className ?? ''}`} style={{ width: className ? undefined : size, height: className ? undefined : size, borderRadius: className ? undefined : 6 }} aria-hidden><Building2 size={size * 0.5} /></span>
}

/** 병력 막대 — 잃을 몫(loss)을 빗금으로 덜어 보인다. 되찾을 몫이면 gain으로 늘려 보인다 */
export function TroopBar({ value, max, color, loss = 0, gain = 0, flip, height = 6 }: { value: number; max: number; color: string; loss?: number; gain?: number; flip?: boolean; height?: number }) {
  const pct = (n: number) => `${Math.max(0, Math.min(100, (n / Math.max(1, max)) * 100))}%`
  const kept = Math.max(0, value - loss)
  return (
    <span className="relative block w-full overflow-hidden rounded-full bg-black/60" style={{ height, transform: flip ? 'scaleX(-1)' : undefined, boxShadow: `0 0 0 1px ${INK.hair}` }}>
      {loss > 0 && <span className="cheondo-breathe absolute inset-y-0 left-0" style={{ width: pct(value), background: INK.goldBright }} />}
      {gain > 0 && <span className="cheondo-breathe absolute inset-y-0 left-0" style={{ width: pct(value + gain), background: INK.jadeText }} />}
      <span className="absolute inset-y-0 left-0 transition-[width] duration-300 ease-out" style={{ width: pct(kept), background: color }} />
    </span>
  )
}

interface UnitCardProps {
  unit: BattleUnit
  battle: BattleState
  name: string
  /** touch — 손가락으로 눌렀는지. 가리킬 수 없는 기기는 먼저 겨누고 다시 눌러 친다 */
  onClick: (touch: boolean, at: number) => void
  onAim: () => void
  onHover: (on: boolean) => void
  /** 몇 번째로 움직이는지 — 윗줄 행동 순서의 번호 */
  turnNo: number | null
  /** 윗줄에서 이 부대를 가리키고 있다 */
  hovered: boolean
  /** 겨눈 적과 함께 맞는다(한 줄을 치는 기술) */
  caught: boolean
  /** 이 부대를 노리는 적들과 줄 피해 */
  threats: Threat[] | null
  /** 가리킨 우리 부대를 노리는 적이다 */
  plotting: boolean
  targetable: boolean
  aimed: boolean
  acting: boolean
  swapping: boolean
  /** 이 부대를 겨눌 때의 예상 */
  preview: Forecast | null
}

export function UnitCard({ unit, battle, name, onClick, onAim, onHover, turnNo, hovered, caught, threats, plotting, targetable, aimed, acting, swapping, preview }: UnitCardProps) {
  const { roster, T, locale } = useCheondo()
  const hero = unit.militia ? null : roster.byId.get(unit.heroId) ?? null
  const fx = battle.fx
  const onMe = !!fx && fx.targets.includes(unit.heroId)
  const hitMe = onMe && (fx.kind === 'hit' || fx.kind === 'crit' || fx.kind === 'skill' || fx.kind === 'debuff')
  const healMe = onMe && (fx.kind === 'heal' || fx.kind === 'buff')
  const struck = !!fx && fx.actor === unit.heroId && !onMe
  const amount = fx?.hits?.[unit.heroId] ?? (onMe && fx.amount && fx.targets.length === 1 && fx.kind !== 'buff' ? fx.amount : null)
  const lunge = struck && !!fx.hits
  const touch = useRef(false)
  const mine = battle.playerSide ? unit.side === battle.playerSide : unit.side === 'attacker'
  const side = mine ? INK.jade : INK.sealBright
  const cls = CLASSES[unit.cls]
  const mid = preview ? Math.round((preview.min + preview.max) / 2) : 0
  const kills = !!preview && !preview.heal && preview.min >= unit.troops
  const lit = acting || aimed || caught || hovered
  const danger = threats ? threats.reduce((sum, x) => sum + (x.min + x.max) / 2, 0) : 0
  const edge = plotting ? INK.sealBright : lit ? INK.goldBright : swapping ? INK.jade : alpha(side, 0.55)
  return (
    <button
      type="button"
      onPointerDown={(e) => { touch.current = e.pointerType !== 'mouse' }}
      onClick={(e) => { onClick(e.detail > 0 && touch.current, e.timeStamp) }}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') { onAim(); onHover(true) } }}
      onPointerLeave={() => onHover(false)}
      onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) onAim() }}
      disabled={unit.routed}
      aria-label={name}
      className={`group relative ${CARD_SIZE} rounded-control text-left enabled:hover:brightness-125 ${targetable ? 'cursor-crosshair' : ''} ${acting ? 'cheondo-turn' : ''}`}
      style={{ opacity: unit.routed ? 0.3 : 1, filter: unit.routed ? 'grayscale(1)' : undefined }}
    >
      <span key={hitMe || lunge ? fx!.id : 'still'} className={`absolute inset-0 overflow-hidden rounded-control bg-cd-panel ${hitMe ? 'cheondo-shake' : lunge ? `cheondo-lunge ${mine ? '[--lx:0px] [--ly:-16px] md:landscape:[--lx:22px] md:landscape:[--ly:0px]' : '[--lx:0px] [--ly:16px] md:landscape:[--lx:-22px] md:landscape:[--ly:0px]'}` : ''}`}>
        {unit.militia
          ? <MilitiaFace size={72} className="absolute inset-0" />
          : <Portrait hero={hero} size={180} fluid rounded="none" className="absolute! inset-0 [&>img]:object-[50%_22%]" priority />}
        <span aria-hidden className="absolute inset-0" style={{ background: `linear-gradient(0deg, rgba(8,8,10,0.96) 0%, rgba(8,8,10,0.78) 30%, rgba(8,8,10,0) 62%), linear-gradient(180deg, rgba(8,8,10,0.55) 0%, rgba(8,8,10,0) 28%)` }} />
        {/* 진영 띠 — 색만으로 편을 알아본다 */}
        <span aria-hidden className="absolute inset-y-0 w-1" style={{ background: side, [mine ? 'left' : 'right']: 0 }} />
        {targetable && <span aria-hidden className="absolute inset-0 bg-cd-gold/15 group-hover:bg-cd-gold/30" />}
        {swapping && <span aria-hidden className="absolute inset-0 bg-cd-jade/25" />}
        <span aria-hidden className="absolute inset-0 rounded-control" style={{ boxShadow: `inset 0 0 0 ${lit ? 2 : 1}px ${edge}` }} />

        <span className="absolute inset-x-2.5 top-1.5 flex items-center gap-1">
          {!unit.militia && <GradeBadge grade={unit.grade} className="h-4 min-w-5 text-xs" />}
          {unit.isLord && <Crown size={14} className="text-cd-gold-bright" aria-hidden />}
          <span className={`truncate text-xs font-bold max-sm:hidden ${SHADOW}`} style={{ color: cls.color }}>{T.classes[unit.cls]}</span>
          {turnNo !== null && !unit.routed && <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-[4px] bg-black/70 px-1 text-xs font-bold tabular-nums" style={{ color: mine ? INK.jadeText : INK.sealText }}>{turnNo}</span>}
        </span>

        <span className="absolute inset-x-2.5 bottom-1.5 flex flex-col gap-0.5">
          <span className="flex flex-wrap gap-0.5">
            {threats && !unit.routed && (
              <span className="flex items-center gap-0.5 rounded-[4px] bg-cd-seal/90 px-1 text-xs font-bold leading-4 tabular-nums text-cd-text" title={T.battle.threat(threats.length, num(locale, danger))}>
                <Crosshair size={12} aria-hidden />{threats.length > 1 ? `${threats.length} · ` : ''}−{num(locale, Math.min(unit.troops, danger))}
              </span>
            )}
            {Object.entries(unit.statuses).map(([s, left]) => (
              <span key={s} className="rounded-[4px] px-1 text-xs font-medium leading-4 text-cd-text" style={{ background: s === 'confused' || s === 'weakened' ? 'rgba(200,69,45,0.8)' : 'rgba(35,120,108,0.85)' }}>{T.battle.statuses[s as keyof typeof T.battle.statuses]}{(left ?? 0) > 1 && ` ${left}`}</span>
            ))}
          </span>
          <span className={`line-clamp-2 break-keep text-sm font-bold leading-tight text-cd-text ${name.length > 14 ? '' : 'lg:landscape:text-base'} ${SHADOW}`}>{name}</span>
          <span className={`flex items-baseline justify-between gap-1 text-xs font-bold tabular-nums lg:landscape:text-sm ${SHADOW}`}>
            <span style={{ color: mine ? INK.jadeText : INK.sealText }}>{num(locale, unit.troops)}</span>
            {preview && (kills
              ? <span className="text-cd-gold-bright">{T.battle.kill}</span>
              : <span style={{ color: preview.heal ? INK.jadeText : INK.goldBright }}>{preview.heal ? '+' : '−'}{num(locale, mid)}</span>)}
          </span>
          <TroopBar value={unit.troops} max={unit.maxTroops} color={side} loss={preview && !preview.heal ? mid : 0} gain={preview?.heal ? mid : 0} height={5} />
        </span>
      </span>
      {hitMe && <span key={`f${fx.id}`} className="cheondo-flash pointer-events-none absolute inset-0 rounded-control" style={{ background: fx.skill === 'fire' ? 'linear-gradient(0deg, rgba(255,120,30,0.95), rgba(255,190,80,0.5) 60%, transparent)' : fx.kind === 'crit' ? 'rgba(255,220,150,0.6)' : 'rgba(226,88,60,0.5)' }} />}
      {healMe && <span key={`h${fx.id}`} className="cheondo-flash pointer-events-none absolute inset-0 rounded-control" style={{ background: 'rgba(63,185,165,0.4)' }} />}
      {hitMe && fx.skill !== 'fire' && fx.skill !== 'confuse' && (
        <svg key={`s${fx.id}`} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="cheondo-slash pointer-events-none absolute -inset-2 z-10 h-[calc(100%+1rem)] w-[calc(100%+1rem)]" style={{ transform: mine ? 'scaleX(-1)' : undefined }}>
          <path d="M8 12 Q62 30 92 90" pathLength={100} fill="none" stroke="#fff6dc" strokeWidth={5} strokeLinecap="round" />
          {fx.kind !== 'hit' && <path d="M90 14 Q46 40 12 88" pathLength={100} fill="none" stroke={INK.goldBright} strokeWidth={5} strokeLinecap="round" />}
        </svg>
      )}
      {amount !== null && amount > 0 && (
        <span key={`n${fx!.id}`} className={`cheondo-float pointer-events-none absolute left-1/2 top-1/4 z-10 whitespace-nowrap font-bold tabular-nums ${struck ? 'text-xl' : fx!.kind === 'crit' ? 'text-4xl' : 'text-3xl'}`} style={{ color: healMe ? INK.jadeText : struck ? INK.sealText : fx!.kind === 'crit' ? INK.goldBright : INK.text, textShadow: '0 0 6px #000, 0 2px 0 #000' }}>
          {healMe ? '+' : '−'}{num(locale, amount)}
        </span>
      )}
      {unit.routed && <span className="pointer-events-none absolute right-2 top-1.5 text-cd-seal"><X size={20} aria-hidden /></span>}
    </button>
  )
}

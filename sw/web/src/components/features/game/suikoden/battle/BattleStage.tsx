/*
  천도 v2 — 대치창(넓은 화면). 왼쪽에 우리 부대, 오른쪽에 적을 크게 세워 맞댄다.
  내 차례에는 겨눈 적과 예상 피해를, 그 밖에는 방금 부딪친 두 부대를 보인다. 대사는 말한 쪽 머리 위 말풍선에 띄운다.
*/
'use client'

import type { ReactNode } from 'react'
import type { Forecast } from '@/lib/game/suikoden/battle'
import { CLASSES } from '@/lib/game/suikoden/constants'
import type { BattleUnit } from '@/lib/game/suikoden/types'
import { useCheondo } from '../context'
import { num } from '../i18n'
import { GradeBadge, Portrait } from '../ui/HeroBits'
import { alpha, INK } from '../ui/theme'
import { MilitiaFace, TroopBar } from './UnitCard'

interface BattleStageProps {
  left: BattleUnit | null
  right: BattleUnit | null
  /** 겨눈 부대와 그 예상 */
  aim: { target: BattleUnit; forecast: Forecast } | null
  /** 겨누는 쪽이 되받을 몫을 보일 부대 */
  actor: BattleUnit | null
  bark: { id: number; heroId: string; text: string } | null
  nameOf: (id: string) => string
  children: ReactNode
}

export function BattleStage({ left, right, aim, actor, bark, nameOf, children }: BattleStageProps) {
  const lossOf = (u: BattleUnit | null) => {
    if (!u || !aim) return { loss: 0, gain: 0 }
    const mid = Math.round((aim.forecast.min + aim.forecast.max) / 2)
    if (u.heroId === aim.target.heroId) return aim.forecast.heal ? { loss: 0, gain: mid } : { loss: mid, gain: 0 }
    return u.heroId === actor?.heroId ? { loss: aim.forecast.back, gain: 0 } : { loss: 0, gain: 0 }
  }
  const barkOf = (u: BattleUnit | null) => (u && bark?.heroId === u.heroId ? bark : null)
  return (
    <div className="grid h-[150px] grid-cols-[minmax(0,1fr)_minmax(27rem,34rem)_minmax(0,1fr)] items-stretch gap-4">
      <Corner unit={left} side="left" {...lossOf(left)} bark={barkOf(left)} nameOf={nameOf} />
      <div className="flex min-w-0 flex-col items-center justify-center gap-1.5 py-1.5 text-center">{children}</div>
      <Corner unit={right} side="right" {...lossOf(right)} bark={barkOf(right)} nameOf={nameOf} />
    </div>
  )
}

function Corner({ unit, side, loss, gain, bark, nameOf }: { unit: BattleUnit | null; side: 'left' | 'right'; loss: number; gain: number; bark: { id: number; text: string } | null; nameOf: (id: string) => string }) {
  const { roster, T, locale } = useCheondo()
  const right = side === 'right'
  if (!unit) return <div />
  const hero = unit.militia ? null : roster.byId.get(unit.heroId) ?? null
  const color = right ? INK.sealBright : INK.jade
  const fade = `linear-gradient(${right ? 270 : 90}deg, #000 62%, transparent 100%)`
  return (
    <div className={`relative flex min-w-0 items-end gap-3 ${right ? 'flex-row-reverse text-right' : ''}`}>
      {/* 얼굴은 창 위로 솟는다 */}
      <div key={unit.heroId} className="cheondo-rise relative -mt-10 h-[172px] w-[172px] shrink-0 self-end max-xl:h-[132px] max-xl:w-[120px]" style={{ maskImage: fade, WebkitMaskImage: fade }}>
        {unit.militia ? <MilitiaFace size={120} className="h-full w-full" /> : <Portrait hero={hero} size={172} fluid rounded="none" className="h-full w-full [&>img]:object-[50%_15%]" priority />}
      </div>
      <div className="flex min-w-0 max-w-[300px] flex-1 flex-col gap-1 pb-3">
        <p className={`flex min-w-0 items-center gap-1.5 ${right ? 'flex-row-reverse' : ''}`}>
          <span className="truncate text-lg font-bold text-cd-text">{nameOf(unit.heroId)}</span>
          {!unit.militia && <GradeBadge grade={unit.grade} />}
        </p>
        <p className="text-xs font-semibold" style={{ color: CLASSES[unit.cls].color }}>{T.classes[unit.cls]} · {unit.row === 0 ? T.battle.front : T.battle.back}</p>
        <TroopBar value={unit.troops} max={unit.maxTroops} color={color} loss={loss} gain={gain} flip={right} height={10} />
        <p className={`flex items-baseline gap-1.5 text-sm tabular-nums ${right ? 'flex-row-reverse' : ''}`}>
          <b className="text-cd-text">{num(locale, unit.troops)}</b>
          {(loss > 0 || gain > 0) && <><span className="text-cd-sub" aria-hidden>{right ? '←' : '→'}</span><b style={{ color: gain > 0 ? INK.jadeText : INK.goldBright }}>{num(locale, Math.max(0, unit.troops - loss + gain))}</b></>}
          <span className="text-xs text-cd-sub">/ {num(locale, unit.maxTroops)}</span>
        </p>
      </div>
      {bark && (
        <p key={bark.id} className={`cheondo-rise pointer-events-none absolute bottom-full mb-12 w-max max-w-[min(20rem,13.5vw)] rounded-card border bg-cd-text px-4 py-2.5 text-left text-base font-semibold leading-snug text-cd-ink shadow-[0_6px_24px_rgba(0,0,0,0.6)] ${right ? 'right-4' : 'left-4'}`} style={{ borderColor: color }}>
          {bark.text}
          <span aria-hidden className={`absolute -bottom-2 h-4 w-4 rotate-45 border-b border-r bg-cd-text ${right ? 'right-12' : 'left-12'}`} style={{ borderColor: color }} />
        </p>
      )}
    </div>
  )
}

/**
 * 겨눈 적에게 일어날 일. 피해를 가장 크게 두고, 곁에 회심·되받을 몫과 피해가 그만큼인 까닭을 적는다.
 * 넓은 화면은 치는 쪽에서 맞는 쪽을 가리키는 화살 모양 판에 담는다(toward).
 */
export function ForecastPanel({ forecast, target, row, toward }: { forecast: Forecast; target: BattleUnit; /** 함께 맞는 부대 수(한 줄을 치는 기술) */ row: number; toward?: 'left' | 'right' }) {
  const { T, locale } = useCheondo()
  const F = T.battle.forecast
  const kills = !forecast.heal && forecast.min >= target.troops
  const range = forecast.min === forecast.max ? num(locale, forecast.min) : `${num(locale, forecast.min)}~${num(locale, forecast.max)}`
  const side: { key: string; label: string; value: string; color: string }[] = []
  if (row > 1) side.push({ key: 'row', label: F.row(row), value: '', color: INK.text })
  if (forecast.crit > 0) side.push({ key: 'crit', label: F.crit, value: `${Math.round(forecast.crit * 100)}%`, color: INK.text })
  if (forecast.confuse > 0) side.push({ key: 'conf', label: T.battle.statuses.confused, value: `${Math.round(forecast.confuse * 100)}%`, color: INK.text })
  if (forecast.back > 0) side.push({ key: 'back', label: F.back, value: `−${num(locale, forecast.back)}`, color: INK.sealText })
  const tone = forecast.heal ? INK.jade : INK.gold
  const shape = toward === 'right' ? 'polygon(0 0, calc(100% - 22px) 0, 100% 50%, calc(100% - 22px) 100%, 0 100%)' : toward === 'left' ? 'polygon(22px 0, 100% 0, 100% 100%, 22px 100%, 0 50%)' : undefined
  return (
    <div
      className={`flex min-w-0 items-center gap-3 text-left ${toward ? `w-full justify-center py-1 ${toward === 'right' ? 'pl-3 pr-8' : 'pl-8 pr-3'}` : ''}`}
      style={toward ? { clipPath: shape, background: `linear-gradient(${toward === 'right' ? 90 : 270}deg, ${alpha(tone, 0.06)}, ${alpha(tone, 0.34)})` } : undefined}
    >
      <p className="shrink-0 whitespace-nowrap leading-none">
        <span className="mr-1.5 text-xs text-cd-sub max-sm:block max-sm:pb-0.5">{forecast.heal ? F.heal : F.damage}</span>
        <b className="text-lg tabular-nums sm:text-2xl" style={{ color: forecast.heal ? INK.jadeText : INK.goldBright }}>{kills ? T.battle.kill : range}</b>
      </p>
      <div className="min-w-0 text-xs leading-snug text-cd-sub">
        {side.length > 0 && <p className="flex flex-wrap gap-x-2.5">{side.map((x) => <span key={x.key} className="whitespace-nowrap">{x.label} {x.value && <b className="tabular-nums" style={{ color: x.color }}>{x.value}</b>}</span>)}</p>}
        {forecast.factors.length > 0 && <p className="flex flex-wrap gap-x-2.5">{forecast.factors.map((x) => <span key={x.key} className="whitespace-nowrap">{F.factors[x.key]} <b className="tabular-nums" style={{ color: x.pct > 0 ? INK.jadeText : INK.sealText }}>{x.pct > 0 ? '+' : '−'}{Math.abs(x.pct)}%</b></span>)}</p>}
      </div>
    </div>
  )
}

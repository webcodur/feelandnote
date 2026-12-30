/*
  천도 — 다음 할 일. 지금 가장 값진 한 걸음과 그 까닭을 한 장으로 보여 주고, 버튼 하나로 하게 한다.
  접으면 등불 단추만 남는다(판을 넘어 기억한다).
*/
'use client'

import { useState } from 'react'
import { ChevronsRight, Lightbulb, Star, Swords, Users, X } from 'lucide-react'
import type { Advice } from '@/lib/game/suikoden/advice'
import { useCheondo } from '../context'
import { num, type NameLookup } from '../i18n'
import { GameButton, IconButton, Panel } from '../ui/Frame'

const HIDE_KEY = 'feelandnote-cheondo-advice-hidden'
const readHidden = () => { try { return localStorage.getItem(HIDE_KEY) === '1' } catch { return false } }

interface AdviceCardProps {
  advice: Advice
  names: NameLookup
  landlocked: boolean
  /** 부를 별을 이미 아는가, 어디 머무는가 */
  starKnown: boolean
  starAt: string | null
  className?: string
  onMarch: (a: Extract<Advice, { kind: 'march' }>) => void
  onSeek: (a: Extract<Advice, { kind: 'seek' }>) => void
  onAssign: () => void
  onNext: () => void
}

export default function AdviceCard({ advice, names, landlocked, starKnown, starAt, className, onMarch, onSeek, onAssign, onNext }: AdviceCardProps) {
  const { T, locale } = useCheondo()
  const [hidden, setHidden] = useState(readHidden)
  const toggle = (next: boolean) => {
    setHidden(next)
    try { localStorage.setItem(HIDE_KEY, next ? '1' : '0') } catch { /* 저장소가 막혀도 이번 판에서는 접힌다 */ }
  }
  if (hidden) {
    return <div className={className}><IconButton label={T.advice.show} onClick={() => toggle(false)} className="border border-cd-line bg-cd-bg/90"><Lightbulb size={18} /></IconButton></div>
  }
  const t = T.advice
  const view = advice.kind === 'march'
    ? { icon: <Swords size={16} aria-hidden />, title: t.march(names.territory(advice.to)), why: advice.final ? t.finalWhy : t.marchWhy(names.territory(advice.from), advice.ids.length, T.sortie.advantage[advice.ratio < 1.5 ? 2 : 3], advice.stay), go: t.marchGo, run: () => onMarch(advice) }
    : advice.kind === 'seek'
      ? { icon: <Star size={16} aria-hidden />, title: t.seek(starKnown ? names.hero(advice.targetId) : null, starAt ? names.territory(starAt) : ''), why: t.seekWhy(names.hero(advice.envoyId), num(locale, advice.gold), Math.round(advice.chance * 100)), go: t.seekGo, run: () => onSeek(advice) }
      : advice.kind === 'assign'
        ? { icon: <Users size={16} aria-hidden />, title: t.assign(advice.count), why: landlocked ? t.sailWhy : t.assignWhy, go: t.assignGo, run: onAssign }
        : { icon: <ChevronsRight size={16} aria-hidden />, title: t.next, why: t.nextWhy, go: T.hud.endTurn, run: onNext }
  return (
    <Panel as="section" className={`md:w-[320px] ${className ?? ''}`}>
      <div className="flex flex-col gap-1 p-3" aria-live="polite">
        <div className="-mt-1.5 flex items-center gap-1.5">
          <Lightbulb size={14} className="text-cd-gold" aria-hidden />
          <span className="flex-1 text-xs font-semibold text-cd-gold">{t.title}</span>
          <IconButton dense label={t.hide} onClick={() => toggle(true)} className="-mr-2"><X size={16} /></IconButton>
        </div>
        <p className="text-base font-bold leading-snug text-cd-text">{view.title}</p>
        <p className="text-sm leading-snug text-cd-sub">{view.why}</p>
        <GameButton variant="primary" onClick={view.run} className="mt-1.5 w-full">{view.icon}{view.go}</GameButton>
      </div>
    </Panel>
  )
}

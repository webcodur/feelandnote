/*
  천도 v2 — 제목 화면. 양산박 물가를 그린 캔버스 위에 붓글씨 같은 제호와 차림표.
*/
'use client'

import { History, Plus, Star, BookOpen, LogOut, type LucideIcon } from 'lucide-react'

import { useEffect, useRef, useState } from 'react'
import WindsOfLiangshanBackground from '@/components/lab/WindsOfLiangshanBackground'
import { calendarOf } from '@/lib/game/suikoden/constants'
import type { SaveMeta } from '@/lib/game/suikoden/save'
import { useCheondo } from '../context'
import { num } from '../i18n'
import { MusicSlot } from '../ui/Frame'
import { isLayerOpen } from '../ui/layers'
import { Portrait } from '../ui/HeroBits'

interface TitleScreenProps {
  saveMeta: SaveMeta | null
  onContinue: () => void
  onNew: () => void
  onCodex: () => void
  onHowTo: () => void
  onExit: () => void
}

interface MenuItem {
  key: string
  icon: LucideIcon
  label: string
  sub: string
  onClick: () => void
  primary?: boolean
  lordId?: string
}

export default function TitleScreen({ saveMeta, onContinue, onNew, onCodex, onHowTo, onExit }: TitleScreenProps) {
  const { T, roster, locale, sfx } = useCheondo()
  const [shown, setShown] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true))
    return () => cancelAnimationFrame(id)
  }, [])

  const items: MenuItem[] = []
  if (saveMeta) {
    const lord = roster.byId.get(saveMeta.lordId)
    const { year, month } = calendarOf(saveMeta.turn)
    items.push({
      key: 'continue', icon: History, label: T.title.continue, primary: true, lordId: saveMeta.lordId,
      sub: T.title.continueSub(lord?.name ?? '—', T.date(year, month), saveMeta.phase === 'wander' ? 0 : saveMeta.territories),
      onClick: onContinue,
    })
  }
  items.push(
    { key: 'new', icon: Plus, label: T.title.newGame, sub: T.title.newGameSub, onClick: onNew, primary: !saveMeta },
    { key: 'codex', icon: Star, label: T.title.codex, sub: T.title.codexSub, onClick: onCodex },
    { key: 'howto', icon: BookOpen, label: T.title.howTo, sub: T.title.howToSub, onClick: onHowTo },
    { key: 'exit', icon: LogOut, label: T.exit, sub: T.title.exitSub, onClick: onExit },
  )

  // 위아래 화살표로 차림표를 오간다
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isLayerOpen() || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return
      const buttons = Array.from(listRef.current?.querySelectorAll('button') ?? [])
      if (buttons.length === 0) return
      e.preventDefault()
      const i = buttons.indexOf(document.activeElement as HTMLButtonElement)
      const next = e.key === 'ArrowDown' ? (i + 1) % buttons.length : (i - 1 + buttons.length) % buttons.length
      buttons[i < 0 ? 0 : next].focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="absolute inset-0 overflow-hidden">
      <div className="absolute inset-0"><WindsOfLiangshanBackground /></div>
      <div className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(90deg, rgba(5,7,9,0.88) 0%, rgba(5,7,9,0.55) 38%, rgba(5,7,9,0.15) 62%, rgba(5,7,9,0.55) 100%)' }} />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40" style={{ background: 'linear-gradient(0deg, rgba(5,7,9,0.85), transparent)' }} />
      <MusicSlot className="absolute right-3 top-3 z-10" />

      <div className="relative flex h-full flex-col justify-between gap-8 overflow-y-auto px-6 py-8 sm:px-12 sm:py-12 lg:flex-row lg:items-center lg:px-20">
        {/* 제호 */}
        <div
          className="flex items-start gap-5"
          style={{ opacity: shown ? 1 : 0, transform: shown ? 'none' : 'translateY(8px)', transition: 'opacity 900ms ease-out, transform 900ms ease-out' }}
        >
          <div className="flex flex-col gap-3 pt-3 sm:pt-6">
            <h1 className="text-5xl font-bold leading-tight sm:text-7xl text-cd-text">{T.appName}</h1>
            <p className="text-sm font-medium text-cd-gold">{T.appEn}</p>
            <p className="max-w-[15rem] text-sm leading-relaxed sm:text-base text-cd-text">{T.tagline}</p>
            <p className="mt-2 inline-flex w-fit items-center gap-2 rounded-full border border-cd-line bg-cd-bg/70 px-3 py-1 text-xs text-cd-sub">
              <Star size={12} className="text-cd-gold" aria-hidden />
              {T.rosterCount(num(locale, roster.heroes.length))}
            </p>
          </div>
        </div>

        {/* 차림표 */}
        <div
          ref={listRef}
          className="flex w-full max-w-md flex-col gap-2 self-end lg:self-center"
          style={{ opacity: shown ? 1 : 0, transition: 'opacity 900ms ease-out 250ms' }}
        >
          {items.map((item) => {
            const Icon = item.icon
            const lord = item.lordId ? roster.byId.get(item.lordId) ?? null : null
            return (
              <button
                key={item.key}
                type="button"
                autoFocus={item.primary}
                onClick={() => { sfx(item.key === 'exit' ? 'click' : 'confirm'); item.onClick() }}
                className={`group flex min-h-16 items-center gap-4 rounded-control border px-4 py-2.5 text-left ${item.primary ? 'border-cd-gold bg-cd-gold/20 hover:border-cd-gold-bright hover:bg-cd-gold/35' : 'border-cd-hair bg-cd-bg/70 hover:border-cd-gold hover:bg-cd-raised'}`}
              >
                <span
                  aria-hidden
                  className={`grid size-10 shrink-0 place-items-center ${item.primary ? 'text-cd-gold-bright' : 'text-cd-sub group-hover:text-cd-gold-bright'}`}
                >
                  <Icon size={22} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block text-base font-bold ${item.primary ? 'text-cd-gold-bright' : 'text-cd-text group-hover:text-cd-gold-bright'}`}>{item.label}</span>
                  <span className="block truncate text-sm text-cd-sub">{item.sub}</span>
                </span>
                {lord && <Portrait hero={lord} size={40} ring priority />}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

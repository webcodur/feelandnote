/*
  천도 v2 — 성도(星圖). 판을 넘어 쌓인 만남과 함께함을 한눈에.
  아직 모르는 사람은 실루엣으로 둔다 — 누가 있는지 궁금하게.
*/
'use client'

import { useDeferredValue, useMemo, useState } from 'react'
import { ArrowLeft, Crown } from 'lucide-react'
import { readCodex } from '@/lib/game/suikoden/codex'
import { starLabel } from '@/lib/game/suikoden/stars'
import { useCheondo } from '../context'
import { num } from '../i18n'
import { useWide } from '../hooks/useWide'
import { IconButton, MusicSlot, SearchBox, Segmented } from '../ui/Frame'
import { GradeBadge, Portrait } from '../ui/HeroBits'
import { INK } from '../ui/theme'
import { VirtualGrid } from '../ui/VirtualGrid'

type Filter = 'all' | 'met' | 'joined'

export default function CodexScreen({ onBack }: { onBack: () => void }) {
  const { roster, T, locale, openHero } = useCheondo()
  const [codex] = useState(() => readCodex())
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const q = useDeferredValue(query).trim().toLowerCase()

  const counts = useMemo(() => {
    let met = 0
    let joined = 0
    for (const e of Object.values(codex)) {
      if (e.level >= 1) met++
      if (e.level >= 2) joined++
    }
    return { met, joined }
  }, [codex])

  const list = useMemo(() => {
    const items = roster.heroes.filter((h) => {
      const e = codex[h.id]
      if (filter === 'met' && !e) return false
      if (filter === 'joined' && (!e || e.level < 2)) return false
      if (q) {
        if (!e) return false
        if (!h.name.toLowerCase().includes(q) && !h.title.toLowerCase().includes(q)) return false
      }
      return true
    })
    return items.sort((a, b) => (codex[b.id]?.level ?? 0) - (codex[a.id]?.level ?? 0) || b.score - a.score)
  }, [roster, codex, filter, q])

  const progress = T.codex.progress(num(locale, counts.met), num(locale, counts.joined), num(locale, roster.heroes.length))
  // 5천 명 넘는 도감이라 휴대폰은 얼굴을 줄여 한 줄에 넷씩 담는다
  const wide = useWide()
  const face = wide ? 76 : 60

  return (
    <div className="absolute inset-0 flex flex-col" style={{ background: `radial-gradient(ellipse at 50% -10%, ${INK.raised} 0%, ${INK.bg} 60%)` }}>
      {/* 휴대폰은 설명 대신 모은 수를 제목 아래에 두고, 뒤로는 화살표만 둔다 */}
      <header className="flex shrink-0 items-center gap-2 border-b border-cd-line px-1.5 py-1.5 sm:gap-3 sm:px-4">
        <IconButton label={T.back} onClick={onBack}><ArrowLeft size={20} /></IconButton>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold text-cd-text">{T.codex.title}</h2>
          <p className="truncate text-sm max-sm:hidden text-cd-sub">{T.codex.desc}</p>
          <p className="truncate text-sm font-medium tabular-nums sm:hidden text-cd-text">{progress}</p>
        </div>
        <p className="hidden shrink-0 text-sm font-medium tabular-nums sm:block text-cd-text">{progress}</p>
        <MusicSlot />
      </header>
      <div className="flex shrink-0 flex-wrap items-center gap-2 px-4 py-3 sm:px-6">
        <Segmented
          label={T.codex.title}
          value={filter}
          onChange={setFilter}
          options={[{ key: 'all', label: T.codex.filterAll }, { key: 'met', label: T.codex.filterMet }, { key: 'joined', label: T.codex.filterJoined }]}
          className="max-sm:w-full"
        />
        <SearchBox value={query} onChange={setQuery} placeholder={T.select.search} clearLabel={T.clear} className="w-full sm:ml-auto sm:w-60" />
      </div>
      <div className="relative mx-4 mb-4 h-1.5 shrink-0 overflow-hidden rounded-full bg-white/[0.09] sm:mx-6" aria-hidden>
        <div className="absolute inset-y-0 left-0" style={{ width: `${(counts.met / roster.heroes.length) * 100}%`, background: INK.goldDim }} />
        <div className="absolute inset-y-0 left-0" style={{ width: `${(counts.joined / roster.heroes.length) * 100}%`, background: INK.goldBright }} />
      </div>
      <VirtualGrid
        className="min-h-0 flex-1 px-4 pb-6 sm:px-6"
        items={list}
        minWidth={wide ? 112 : 76}
        rowHeight={wide ? 150 : 122}
        gap={wide ? 10 : 6}
        resetKey={`${filter}|${q}`}
        getKey={(h) => h.id}
        render={(h) => {
          const e = codex[h.id]
          const known = !!e
          const star = e?.star !== undefined ? starLabel(e.star, locale) : null
          return (
            <button
              type="button"
              disabled={!known}
              onClick={() => openHero(h.id)}
              className={`flex h-full w-full flex-col items-center gap-1.5 rounded-control border p-1.5 text-center md:p-2 ${known ? 'border-cd-hair bg-white/[0.03] hover:border-cd-gold hover:bg-cd-gold/[0.08]' : 'border-white/[0.04] bg-black/20'}`}
            >
              <span className="relative">
                {known ? (
                  <Portrait hero={h} size={face} dim={e.level < 2} ring={e.level >= 2} priority />
                ) : (
                  <span className="grid place-items-center rounded-control bg-cd-bg text-2xl font-bold text-cd-line-strong" style={{ width: face, height: face }} aria-hidden>?</span>
                )}
                {e?.lord ? <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-cd-seal text-cd-text" title={T.codex.lordTimes(e.lord)}><Crown size={12} aria-hidden /></span> : null}
              </span>
              <span className="w-full truncate text-sm font-semibold" style={{ color: known ? INK.text : INK.mute }}>{known ? h.name : T.codex.unknown}</span>
              {known ? (
                <span className="flex items-center gap-1">
                  <GradeBadge grade={h.grade} />
                  {star && <span className="text-xs font-medium text-cd-gold">{star.text}</span>}
                </span>
              ) : <span className="h-[18px]" />}
            </button>
          )
        }}
      />
    </div>
  )
}

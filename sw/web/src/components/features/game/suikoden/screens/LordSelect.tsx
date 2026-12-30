/*
  천도 v2 — 주군 고르기. 공개 인물 전원이 후보다. 찾기·거르기·정렬, 오른쪽에 자세히.
*/
'use client'

import { useDeferredValue, useMemo, useState } from 'react'
import { ArrowLeft, ChevronDown, Crown, Dices, SlidersHorizontal, X } from 'lucide-react'
import { DIFFICULTY, GRADES, START, VIRTUE_KEYS, DISPOSITION_KEYS, CLASSES } from '@/lib/game/suikoden/constants'
import { readCodex } from '@/lib/game/suikoden/codex'
import { flagEmoji, REGIONS, TERRITORY_BY_ID, type RegionId } from '@/lib/game/suikoden/map'
import { lordScore, maxTroopsOf } from '@/lib/game/suikoden/roster'
import type { Difficulty, Grade, Hero, HeroClass } from '@/lib/game/suikoden/types'
import { useCheondo } from '../context'
import { eraOf, formatYear, num } from '../i18n'
import { useWide } from '../hooks/useWide'
import { Chip, GameButton, IconButton, MusicSlot, Panel, PanelBody, PanelFoot, PanelTitle, Rail, SearchBox, Segmented, SelectBox } from '../ui/Frame'
import { AbilityRadar, ClassBadge, DispositionRow, GradeBadge, Portrait, StatRow } from '../ui/HeroBits'
import { Modal } from '../ui/Overlay'
import { INK } from '../ui/theme'
import { VirtualGrid } from '../ui/VirtualGrid'

type Era = ReturnType<typeof eraOf>
type SortKey = 'grade' | 'renown' | 'name'

interface LordSelectProps {
  onBack: () => void
  onStart: (lordId: string, difficulty: Difficulty) => void
}

const CLASS_ORDER: HeroClass[] = ['general', 'strategist', 'official', 'saint', 'artist', 'artisan', 'ranger']
const ERA_ORDER: Era[] = ['ancient', 'medieval', 'early', 'modern', 'contemporary']
const REGION_ORDER = Object.keys(REGIONS) as RegionId[]

export default function LordSelect({ onBack, onStart }: LordSelectProps) {
  const { roster, T, locale, sfx } = useCheondo()
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const [grade, setGrade] = useState<Grade | null>(null)
  const [cls, setCls] = useState<HeroClass | null>(null)
  const [region, setRegion] = useState<RegionId | null>(null)
  const [era, setEra] = useState<Era | null>(null)
  const [reality, setReality] = useState<'real' | 'fiction' | null>(null)
  const [sort, setSort] = useState<SortKey>('grade')
  const [difficulty, setDifficulty] = useState<Difficulty>(() => (Object.values(readCodex()).some((e) => e.lord) ? 'normal' : 'easy'))
  const [pickedId, setPickedId] = useState<string | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [filterOpen, setFilterOpen] = useState(false)
  const wide = useWide()

  const featured = useMemo(() => roster.heroes
    .filter((h) => h.grade === 'SS' || h.grade === 'S')
    .sort((a, b) => (lordScore(b) + b.renown * 30) - (lordScore(a) + a.renown * 30))
    .slice(0, 14), [roster])

  const list = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase()
    const filtered = roster.heroes.filter((h) => {
      if (grade && h.grade !== grade) return false
      if (cls && h.cls !== cls) return false
      if (region && TERRITORY_BY_ID[h.home].region !== region) return false
      if (era && eraOf(h.birth) !== era) return false
      if (reality === 'real' && h.reality === 'fiction') return false
      if (reality === 'fiction' && h.reality === 'real') return false
      if (q && !h.name.toLowerCase().includes(q) && !h.title.toLowerCase().includes(q)) return false
      return true
    })
    const collator = new Intl.Collator(locale === 'en' ? 'en' : 'ko')
    filtered.sort((a, b) => {
      if (sort === 'name') return collator.compare(a.name, b.name)
      if (sort === 'renown') return b.renown - a.renown || b.score - a.score
      return b.score - a.score || b.renown - a.renown
    })
    return filtered
  }, [roster, deferredQuery, grade, cls, region, era, reality, sort, locale])

  const picked = pickedId ? roster.byId.get(pickedId) ?? null : null
  const asideHero = picked ?? featured[0] ?? null
  const pick = (id: string) => { sfx('pick'); setPickedId(id); setSheetOpen(true) }
  const randomPick = () => {
    const pool = list.length > 0 ? list : roster.heroes
    pick(pool[Math.floor(Math.random() * pool.length)].id)
  }
  const resetKey = [deferredQuery, grade, cls, region, era, reality, sort].join('|')

  const filterCount = [grade, cls, region, era, reality].filter(Boolean).length
  const resetFilters = () => { setGrade(null); setCls(null); setRegion(null); setEra(null); setReality(null) }
  const filters = (
    <div className="flex flex-col gap-1.5 max-md:gap-4">
      <FilterRow label={T.select.grade} wrap={!wide}>
        <Chip active={!grade} onClick={() => setGrade(null)}>{T.select.all}</Chip>
        {GRADES.map((g) => <Chip key={g} active={grade === g} onClick={() => setGrade(grade === g ? null : g)}>{g}</Chip>)}
      </FilterRow>
      <FilterRow label={T.select.cls} wrap={!wide}>
        <Chip active={!cls} onClick={() => setCls(null)}>{T.select.all}</Chip>
        {CLASS_ORDER.map((c) => <Chip key={c} active={cls === c} onClick={() => setCls(cls === c ? null : c)}>{T.classes[c]}</Chip>)}
      </FilterRow>
      <FilterRow label={T.select.region} wrap={!wide}>
        <Chip active={!region} onClick={() => setRegion(null)}>{T.select.all}</Chip>
        {REGION_ORDER.map((r) => <Chip key={r} active={region === r} onClick={() => setRegion(region === r ? null : r)}>{REGIONS[r][locale]}</Chip>)}
      </FilterRow>
      <FilterRow label={T.select.era} wrap={!wide}>
        <Chip active={!era} onClick={() => setEra(null)}>{T.select.all}</Chip>
        {ERA_ORDER.map((e) => <Chip key={e} active={era === e} onClick={() => setEra(era === e ? null : e)}>{T.eras[e]}</Chip>)}
      </FilterRow>
      <FilterRow label={T.select.reality} wrap={!wide}>
        <Chip active={!reality} onClick={() => setReality(null)}>{T.select.all}</Chip>
        <Chip active={reality === 'real'} onClick={() => setReality(reality === 'real' ? null : 'real')}>{T.select.real}</Chip>
        <Chip active={reality === 'fiction'} onClick={() => setReality(reality === 'fiction' ? null : 'fiction')}>{T.select.fiction}</Chip>
      </FilterRow>
    </div>
  )

  return (
    <div className="absolute inset-0 flex flex-col" style={{ background: `radial-gradient(ellipse at 20% 0%, ${INK.raised} 0%, ${INK.bg} 55%)` }}>
      {/* 머리 */}
      <header className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b border-cd-line px-1.5 py-1.5 sm:gap-x-3 sm:px-4">
        <IconButton label={T.back} onClick={onBack}><ArrowLeft size={20} /></IconButton>
        <div className="min-w-0 flex-1">
          <h2 className="line-clamp-2 text-base font-bold leading-tight text-cd-text sm:text-lg">{T.select.title}</h2>
          <p className="truncate text-sm text-cd-sub max-sm:hidden">{T.select.subtitle(num(locale, roster.heroes.length))}</p>
        </div>
        <span className="hidden text-xs text-cd-sub lg:inline">{T.select.diffDesc(DIFFICULTY[difficulty].aiFactions, DIFFICULTY[difficulty].limitYears, DIFFICULTY[difficulty].comebacks)}</span>
        <Segmented
          label={T.select.difficulty}
          value={difficulty}
          onChange={setDifficulty}
          options={(Object.keys(DIFFICULTY) as Difficulty[]).map((d) => ({ key: d, label: T.difficulty[d], title: T.select.diffDesc(DIFFICULTY[d].aiFactions, DIFFICULTY[d].limitYears, DIFFICULTY[d].comebacks) }))}
          className="max-sm:[&>button]:px-2"
        />
        <MusicSlot />
      </header>

      <div className="flex min-h-0 flex-1">
        {/* 목록 */}
        <div className="flex min-w-0 flex-1 flex-col gap-3 px-3 py-3 sm:px-6">
          {/* 이름난 주군 */}
          <div className="flex shrink-0 items-center gap-3">
          <span className="shrink-0 text-xs font-semibold text-cd-gold max-sm:sr-only">{T.select.featured}</span>
          <Rail className="min-w-0 flex-1 gap-2" label={T.select.featured}>
            {featured.map((h, i) => (
              <button
                key={h.id}
                type="button"
                onClick={() => pick(h.id)}
                title={h.name}
                aria-label={h.name}
                // 넓은 화면은 아무도 고르지 않았을 때 첫 사람을 펼쳐 두므로 그 사람을 표시해 둔다
                className={`shrink-0 snap-start rounded-full p-0.5 ${pickedId === h.id ? 'bg-cd-gold-bright' : !pickedId && i === 0 ? 'bg-white/10 hover:bg-cd-gold xl:bg-cd-gold-bright' : 'bg-white/10 hover:bg-cd-gold'}`}
              >
                <Portrait hero={h} size={40} rounded="full" />
              </button>
            ))}
          </Rail>
          </div>

          {/* 찾기·거르기 — 휴대폰은 거르기를 버튼 하나로 접는다 */}
          <div className="flex flex-wrap items-center gap-2">
            <SearchBox value={query} onChange={setQuery} placeholder={T.select.search} clearLabel={T.clear} className="flex-1 max-sm:basis-full sm:max-w-xs" />
            {!wide && <GameButton size="sm" variant={filterCount > 0 ? 'primary' : 'ghost'} onClick={() => setFilterOpen(true)}><SlidersHorizontal size={16} aria-hidden />{T.select.filter}{filterCount > 0 ? ` ${filterCount}` : ''}</GameButton>}
            <SelectBox label={T.select.sort} value={sort} onChange={setSort} options={[['grade', T.select.sortGrade], ['renown', T.select.sortRenown], ['name', T.select.sortName]]} />
            <GameButton size="sm" onClick={randomPick} aria-label={T.select.random} title={T.select.random}><Dices size={16} aria-hidden /><span className="max-sm:hidden">{T.select.random}</span></GameButton>
            <span className="ml-auto flex items-center gap-1 text-sm tabular-nums text-cd-sub">
              {wide && filterCount > 0 && <GameButton size="sm" variant="quiet" onClick={resetFilters}><X size={16} aria-hidden />{T.select.reset}</GameButton>}
              {T.select.count(num(locale, list.length))}
            </span>
          </div>
          {wide && filters}

          {list.length === 0 ? (
            <div className="grid flex-1 place-content-center justify-items-center gap-3 text-sm text-cd-sub">{T.select.empty}<GameButton size="sm" onClick={() => { setQuery(''); resetFilters() }}>{T.select.reset}</GameButton></div>
          ) : (
            <VirtualGrid
              className="min-h-0 flex-1 pr-1"
              items={list}
              minWidth={232}
              rowHeight={78}
              gap={8}
              resetKey={resetKey}
              getKey={(h) => h.id}
              render={(h) => <HeroCard hero={h} active={h.id === pickedId} onPick={() => pick(h.id)} />}
            />
          )}
        </div>

        {/* 자세히 — 넓은 화면. 아직 고르지 않았으면 이름난 주군 첫 사람을 펼쳐 두어 빈 판으로 두지 않는다 */}
        <aside className="hidden w-[380px] shrink-0 border-l xl:block border-cd-line">
          {asideHero ? <LordDetail hero={asideHero} difficulty={difficulty} onStart={() => onStart(asideHero.id, difficulty)} /> : <EmptyDetail />}
        </aside>
      </div>

      {/* 자세히 — 좁은 화면은 아래 서랍 */}
      {picked && (
        <div
          className={`absolute inset-x-0 bottom-0 z-20 max-h-[82dvh] overflow-y-auto overscroll-contain rounded-t-panel border-t border-cd-line-strong bg-cd-panel transition-transform duration-[260ms] ease-out xl:hidden ${sheetOpen ? '' : 'translate-y-[calc(100%-4rem)]'}`}
        >
          <button type="button" onClick={() => setSheetOpen((v) => !v)} aria-expanded={sheetOpen} className="sticky top-0 z-10 flex h-16 w-full items-center gap-3 border-b border-cd-hair bg-cd-panel px-4 text-left hover:bg-cd-raised">
            <Portrait hero={picked} size={36} ring />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold text-cd-text">{picked.name}</span>
              <span className="block truncate text-xs text-cd-sub">{T.select.picked}</span>
            </span>
            <ChevronDown size={20} className={`shrink-0 text-cd-sub ${sheetOpen ? '' : 'rotate-180'}`} aria-hidden />
          </button>
          <LordDetail hero={picked} difficulty={difficulty} onStart={() => onStart(picked.id, difficulty)} compact />
        </div>
      )}

      <Modal open={filterOpen && !wide} onClose={() => setFilterOpen(false)} width={480} label={T.select.filter}>
        <PanelTitle title={T.select.filter} />
        <PanelBody>{filters}</PanelBody>
        <PanelFoot>
          <GameButton variant="quiet" onClick={resetFilters}>{T.select.reset}</GameButton>
          <GameButton variant="primary" onClick={() => setFilterOpen(false)}>{T.select.see(list.length)}</GameButton>
        </PanelFoot>
      </Modal>
    </div>
  )
}

function FilterRow({ label, wrap, children }: { label: string; /** 창 안에서는 줄을 바꿔 다 펼친다 */ wrap?: boolean; children: React.ReactNode }) {
  if (wrap) {
    return (
      <div>
        <p className="mb-2 text-xs font-semibold text-cd-gold">{label}</p>
        <div className="flex flex-wrap gap-2">{children}</div>
      </div>
    )
  }
  return (
    <div className="flex items-center gap-2">
      <span className="w-10 shrink-0 text-xs font-medium text-cd-sub">{label}</span>
      <Rail className="min-w-0 flex-1 gap-1.5" label={label}>{children}</Rail>
    </div>
  )
}

function HeroCard({ hero, active, onPick }: { hero: Hero; active: boolean; onPick: () => void }) {
  const { T, locale } = useCheondo()
  const flag = flagEmoji(hero.nat)
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={active}
      className={`flex h-full w-full items-center gap-3 rounded-control border px-2.5 text-left ${active ? 'border-cd-gold-bright bg-cd-gold/15' : 'border-cd-hair bg-white/[0.025] hover:border-cd-gold hover:bg-cd-gold/[0.08]'}`}
    >
      <Portrait hero={hero} size={56} ring={active} priority />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className={`truncate text-sm font-bold ${active ? 'text-cd-gold-bright' : 'text-cd-text'}`}>{hero.name}</span>
          <GradeBadge grade={hero.grade} />
        </span>
        <span className="block truncate text-xs text-cd-sub">{hero.title || '\u00a0'}</span>
        <span className="mt-0.5 flex items-center gap-1.5 text-xs text-cd-sub">
          <ClassBadge cls={hero.cls} label={T.classes[hero.cls]} />
          <span aria-hidden>·</span>
          <span className="truncate">{flag} {TERRITORY_BY_ID[hero.home][locale]}</span>
        </span>
      </span>
    </button>
  )
}

function EmptyDetail() {
  const { T } = useCheondo()
  return (
    <div className="grid h-full place-items-center p-8 text-center text-sm text-cd-sub">
      <div>
        <div className="mx-auto mb-3 grid h-16 w-16 place-items-center rounded-control border text-3xl font-bold border-cd-line text-cd-gold-dim" aria-hidden><Crown size={30} /></div>
        {T.select.title}
      </div>
    </div>
  )
}

function LordDetail({ hero, difficulty, onStart, compact }: { hero: Hero; difficulty: Difficulty; onStart: () => void; compact?: boolean }) {
  const { T, locale, roster } = useCheondo()
  const home = TERRITORY_BY_ID[hero.home]
  const natives = (roster.byHome.get(hero.home)?.length ?? 1) - 1
  const s = hero.stats
  return (
    <div className={`flex flex-col gap-4 ${compact ? 'px-4 pt-4' : 'h-full overflow-y-auto p-5'}`}>
      <div className="flex gap-4">
        <Portrait hero={hero} size={compact ? 104 : 132} ring priority />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <GradeBadge grade={hero.grade} />
            <ClassBadge cls={hero.cls} label={T.classes[hero.cls]} />
          </div>
          <h3 className="mt-1.5 text-xl font-bold leading-tight text-cd-text">{hero.name}</h3>
          <p className="mt-0.5 text-sm leading-snug text-cd-sub">{hero.title}</p>
          <p className="mt-2 text-sm text-cd-sub">
            {flagEmoji(hero.nat)} {formatYear(locale, hero.birth)}{hero.death !== null ? ` – ${formatYear(locale, hero.death)}` : ''}
          </p>
        </div>
      </div>
      <p className="text-sm leading-relaxed text-cd-sub">{T.classDesc[hero.cls]}</p>
      <Panel className="flex items-center justify-center py-2">
        <AbilityRadar stats={{ command: s.command, martial: s.martial, intellect: s.intellect, charm: s.charm }} labels={T.abilities} size={compact ? 180 : 200} color={CLASSES[hero.cls].color} />
      </Panel>
      {hero.derived && <p className="text-xs text-cd-sub">※ {T.select.derived}</p>}
      <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
        {VIRTUE_KEYS.map((k) => <StatRow key={k} label={T.virtues[k]} value={s[k]} color={INK.gold} labelWidth={locale === 'en' ? '4.75rem' : '2.5rem'} />)}
      </div>
      <div className="flex flex-col gap-1.5">
        {DISPOSITION_KEYS.map((k) => <DispositionRow key={k} left={T.dispositions[k][0]} right={T.dispositions[k][1]} value={s[k]} labelWidth={locale === 'en' ? '5rem' : '3rem'} />)}
      </div>
      <dl className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-control border border-cd-hair bg-white/[0.025] px-2 py-2">
          <dt className="text-xs text-cd-sub">{T.select.home}</dt>
          <dd className="truncate text-sm font-bold text-cd-text">{home[locale]}</dd>
          <dd className="text-xs text-cd-sub">{T.select.natives(natives)}</dd>
        </div>
        <div className="rounded-control border border-cd-hair bg-white/[0.025] px-2 py-2">
          <dt className="text-xs text-cd-sub">{T.select.startFame}</dt>
          <dd className="text-sm font-bold tabular-nums text-cd-text">{Math.round(START.fameByGrade[hero.grade] * START.wanderFameRate)}</dd>
        </div>
        <div className="rounded-control border border-cd-hair bg-white/[0.025] px-2 py-2">
          <dt className="text-xs text-cd-sub">{T.sheet.maxTroops}</dt>
          <dd className="text-sm font-bold tabular-nums text-cd-text">{num(locale, maxTroopsOf(hero))}</dd>
        </div>
      </dl>
      {/* 좁은 화면 서랍은 길어서 시작 버튼을 아래에 붙여 둔다 */}
      <div className={compact ? 'sticky bottom-0 -mx-4 flex flex-col gap-1.5 border-t border-cd-line bg-cd-panel px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3' : 'sticky -bottom-5 -mx-5 -mb-5 mt-auto flex flex-col gap-1.5 border-t border-cd-line bg-cd-bg p-5'}>
        <GameButton variant="primary" size="lg" onClick={onStart} className="w-full">
          {T.select.start}
        </GameButton>
        <p className="text-center text-xs text-cd-sub">{T.difficulty[difficulty]} · {T.select.diffDesc(DIFFICULTY[difficulty].aiFactions, DIFFICULTY[difficulty].limitYears, DIFFICULTY[difficulty].comebacks)}</p>
      </div>
    </div>
  )
}

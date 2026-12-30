/*
  천도 v2 — 성명록(星名錄). 108성 성도판과 전체 무장 표, 옥에 갇힌 포로.
*/
'use client'

import { useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { starLabel } from '@/lib/game/suikoden/stars'
import { activeStars, heroMaxTroops, membersOf, PLAYER_ID, prisonersOf, starOf } from '@/lib/game/suikoden/query'
import type { TerritoryId } from '@/lib/game/suikoden/map'
import type { GameState, Hero, HeroState } from '@/lib/game/suikoden/types'
import { prisonerRecruitChance } from '@/lib/game/suikoden/war'
import { makeNames, useCheondo } from '../context'
import { num } from '../i18n'
import { GameButton, Meter, PanelTitle, Segmented, SelectBox } from '../ui/Frame'
import { ClassBadge, GradeBadge, Portrait } from '../ui/HeroBits'
import { Modal } from '../ui/Overlay'
import { INK } from '../ui/theme'
import StarBoard from './StarBoard'

type Tab = 'stars' | 'list' | 'prisoners'
type SortKey = 'star' | 'grade' | 'troops' | 'loyalty' | 'command' | 'martial' | 'intellect' | 'charm'

interface RosterPanelProps {
  open: boolean
  game: GameState
  onClose: () => void
  onPrisoner: (heroId: string, action: 'recruit' | 'release') => string
  onSeek: (envoyId: string, targetId: string) => void
  onLocate: (at: TerritoryId) => void
}

export default function RosterPanel({ open, game, onClose, onPrisoner, onSeek, onLocate }: RosterPanelProps) {
  const { T } = useCheondo()
  const f = game.factions[PLAYER_ID]
  return (
    <Modal open={open} onClose={onClose} width={1040} label={T.roster.title}>
      <PanelTitle title={T.roster.title} sub={f ? T.roster.filled(activeStars(game).length) : ''} />
      {open && f && <RosterBody game={game} onPrisoner={onPrisoner} onSeek={onSeek} onLocate={onLocate} />}
    </Modal>
  )
}

function RosterBody({ game, onPrisoner, onSeek, onLocate }: Omit<RosterPanelProps, 'open' | 'onClose'>) {
  const { T, roster, locale, openHero } = useCheondo()
  const [tab, setTab] = useState<Tab>('stars')
  const [sort, setSort] = useState<SortKey>('star')
  const [results, setResults] = useState<Record<string, string>>({})
  const names = useMemo(() => makeNames(roster, locale, T, game), [roster, locale, T, game])
  const members = useMemo(() => membersOf(game, PLAYER_ID).map((hs) => ({ hs, hero: roster.byId.get(hs.id)! })).filter((x) => x.hero), [game, roster])
  const prisoners = useMemo(() => prisonersOf(game, PLAYER_ID).map((hs) => ({ hs, hero: roster.byId.get(hs.id)! })).filter((x) => x.hero), [game, roster])
  const sorted = useMemo(() => {
    const list = members.slice()
    list.sort((a, b) => {
      switch (sort) {
        case 'star': return (starOf(game, a.hs.id) ?? 999) - (starOf(game, b.hs.id) ?? 999)
        case 'grade': return b.hero.score - a.hero.score
        case 'troops': return b.hs.troops - a.hs.troops
        case 'loyalty': return a.hs.loyalty - b.hs.loyalty
        default: return b.hero.stats[sort] - a.hero.stats[sort]
      }
    })
    return list
  }, [members, sort, game])
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b border-cd-line px-3 py-2 sm:px-4">
        <Segmented
          label={T.roster.title}
          value={tab}
          onChange={setTab}
          options={[
            { key: 'stars', label: T.roster.starsView },
            { key: 'list', label: `${T.roster.listView} ${members.length}` },
            { key: 'prisoners', label: `${T.roster.prisoners} ${prisoners.length}` },
          ]}
          className="max-sm:w-full max-sm:[&>button]:px-1"
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
        {tab === 'stars' && <StarBoard game={game} onSeek={onSeek} onLocate={onLocate} />}
        {tab === 'list' && (
          <div className="flex flex-col gap-1 md:hidden">
            {/* 좁은 화면 — 옆으로 밀어 보는 표 대신 무장마다 두 줄. 정렬은 고르개로 */}
            <SelectBox label={T.roster.sortBy} value={sort} onChange={setSort} options={SORT_OPTIONS.map((key) => [key, `${T.roster.sortBy} · ${sortLabel(T, key)}`])} className="mb-1 w-full" />
            {sorted.map(({ hs, hero }) => <CompactRow key={hs.id} game={game} hs={hs} hero={hero} names={names} />)}
          </div>
        )}
        {tab === 'list' && (
          <div className="hidden md:block">
            <table className="w-full border-collapse text-sm">
              <thead className="sticky -top-3 z-10 bg-cd-panel sm:-top-4">
                <tr className="text-cd-sub">
                  {([['star', T.roster.col.star], ['grade', T.roster.col.name], ['grade', T.roster.col.cls], ['command', T.abilities.command], ['martial', T.abilities.martial], ['intellect', T.abilities.intellect], ['charm', T.abilities.charm], ['troops', T.roster.col.troops], ['loyalty', T.roster.col.loyalty]] as [SortKey, string][]).map(([key, label], i) => (
                    <th key={`${key}-${i}`} aria-sort={sort === key ? 'descending' : undefined} className="text-left font-medium">
                      <button type="button" onClick={() => setSort(key)} className={`flex h-9 w-full items-center gap-0.5 rounded-control px-2 hover:bg-white/[0.06] hover:text-cd-text ${sort === key ? 'text-cd-gold-bright' : ''}`}>{label}{sort === key && <ChevronDown size={14} aria-hidden />}</button>
                    </th>
                  ))}
                  <th className="px-2 text-left font-medium">{T.roster.col.loc}</th>
                  <th className="px-2 text-left font-medium">{T.roster.col.task}</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map(({ hs, hero }) => <Row key={hs.id} hs={hs} hero={hero} game={game} names={names} />)}
              </tbody>
            </table>
          </div>
        )}
        {tab === 'prisoners' && (
          <div className="flex flex-col gap-1.5">
            {prisoners.length === 0 && <p className="text-sm text-cd-mute">{T.roster.empty}</p>}
            {prisoners.map(({ hs, hero }) => {
              const done = results[hs.id]
              return (
                <div key={hs.id} className="flex items-center gap-3 rounded-control border px-2 py-2 border-cd-hair">
                  <button type="button" onClick={() => openHero(hero.id)} aria-label={hero.name} className="rounded-control hover:brightness-125"><Portrait hero={hero} size={44} /></button>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5"><span className="truncate text-sm font-bold text-cd-text">{hero.name}</span><GradeBadge grade={hero.grade} /><ClassBadge cls={hero.cls} /></p>
                    <p className="truncate text-xs text-cd-sub">{names.territory(hs.loc)} · {hs.formerFaction ? names.faction(hs.formerFaction) : T.unaffiliated}</p>
                  </div>
                  {done ? (
                    <span className="text-sm font-bold" style={{ color: done === 'joined' ? INK.jade : INK.sub }}>{T.events[done as 'joined' | 'refused' | 'released' | 'kept']}</span>
                  ) : (
                    <div className="flex gap-1">
                      <GameButton size="sm" variant="primary" onClick={() => setResults((r) => ({ ...r, [hs.id]: onPrisoner(hs.id, 'recruit') }))}>{T.events.recruitTry(prisonerRecruitChance(game, roster, PLAYER_ID, hero, hs))}</GameButton>
                      <GameButton size="sm" onClick={() => setResults((r) => ({ ...r, [hs.id]: onPrisoner(hs.id, 'release') }))}>{T.events.free}</GameButton>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

const SORT_OPTIONS: SortKey[] = ['star', 'grade', 'command', 'martial', 'intellect', 'charm', 'troops', 'loyalty']

function sortLabel(T: ReturnType<typeof useCheondo>['T'], key: SortKey): string {
  if (key === 'star') return T.roster.col.star
  if (key === 'grade') return T.roster.col.grade
  if (key === 'troops') return T.roster.col.troops
  if (key === 'loyalty') return T.roster.col.loyalty
  return T.abilities[key]
}

/** 좁은 화면용 한 사람 — 이름·등급·병과 / 능력 넷 / 병력·충성·있는 곳·이번 달 */
function CompactRow({ game, hs, hero, names }: { game: GameState; hs: HeroState; hero: Hero; names: ReturnType<typeof makeNames> }) {
  const { T, locale, openHero } = useCheondo()
  const star = starLabel(starOf(game, hs.id) ?? -1, locale)
  const s = hero.stats
  return (
    <button type="button" onClick={() => openHero(hero.id)} className="flex items-center gap-2.5 rounded-control border border-cd-hair bg-white/[0.02] px-2 py-1.5 text-left hover:border-cd-gold hover:bg-cd-gold/[0.08]">
      <Portrait hero={hero} size={40} ring={hs.status === 'lord'} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          {star && <span className="shrink-0 text-xs font-bold text-cd-gold">{star.text}</span>}
          <span className="truncate text-sm font-bold text-cd-text">{hero.name}</span>
          <GradeBadge grade={hero.grade} />
          <ClassBadge cls={hero.cls} />
        </span>
        <span className="block truncate text-xs tabular-nums text-cd-sub">
          {T.abilityShort.command}{s.command} · {T.abilityShort.martial}{s.martial} · {T.abilityShort.intellect}{s.intellect} · {T.abilityShort.charm}{s.charm}
        </span>
        <span className="flex items-center gap-2 text-xs tabular-nums text-cd-sub">
          <span>{T.officer.troops} {num(locale, hs.troops)}</span>
          {hs.status !== 'lord' && <span style={{ color: hs.loyalty < 40 ? INK.sealBright : INK.sub }}>{T.officer.loyalty} {hs.loyalty}</span>}
          <span className="truncate">{names.territory(hs.loc)}</span>
          <span className="ml-auto shrink-0 font-semibold" style={{ color: hs.acted ? INK.mute : INK.jade }}>{hs.acted ? (hs.task ? T.officer.tasks[hs.task] : '—') : T.officer.ready}</span>
        </span>
      </span>
    </button>
  )
}

function Row({ hs, hero, game, names }: { hs: HeroState; hero: Hero; game: GameState; names: ReturnType<typeof makeNames> }) {
  const { T, locale, openHero } = useCheondo()
  const star = starLabel(starOf(game, hs.id) ?? -1, locale)
  const max = heroMaxTroops(hero, hs, game)
  return (
    <tr className="border-t hover:bg-white/[0.03] border-cd-hair">
      <td className="px-2 py-1.5 text-xs font-bold text-cd-gold">{star?.text ?? ''}</td>
      <td className="px-2 py-1.5">
        <button type="button" onClick={() => openHero(hero.id)} className="group flex items-center gap-2 text-left">
          <Portrait hero={hero} size={32} ring={hs.status === 'lord'} />
          <span className="whitespace-nowrap font-semibold text-cd-text group-hover:text-cd-gold-bright">{hero.name}</span>
          <GradeBadge grade={hero.grade} />
        </button>
      </td>
      <td className="px-2 py-1.5"><ClassBadge cls={hero.cls} label={T.classes[hero.cls]} /></td>
      <td className="px-2 py-1.5 tabular-nums text-cd-text">{hero.stats.command}</td>
      <td className="px-2 py-1.5 tabular-nums text-cd-text">{hero.stats.martial}</td>
      <td className="px-2 py-1.5 tabular-nums text-cd-text">{hero.stats.intellect}</td>
      <td className="px-2 py-1.5 tabular-nums text-cd-text">{hero.stats.charm}</td>
      <td className="w-32 px-2 py-1.5">
        <div className="tabular-nums text-cd-text">{num(locale, hs.troops)}</div>
        <Meter value={hs.troops} max={max} color={INK.jade} height={4} />
      </td>
      <td className="px-2 py-1.5 tabular-nums" style={{ color: hs.loyalty < 40 ? INK.sealBright : INK.text }}>{hs.status === 'lord' ? '—' : hs.loyalty}</td>
      <td className="px-2 py-1.5 text-cd-sub">{names.territory(hs.loc)}</td>
      <td className="px-2 py-1.5" style={{ color: hs.acted ? INK.sub : INK.jade }}>{hs.acted ? (hs.task ? T.officer.tasks[hs.task] : '—') : T.officer.ready}</td>
    </tr>
  )
}

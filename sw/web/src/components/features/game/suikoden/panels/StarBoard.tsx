/*
  천도 — 성도판. 운명의 108명이 어디 있는지 보고, 아직 오지 않은 별에게 사람을 보낸다.
  만나 보지 못한 별은 이름을 숨기고 머무는 땅만 알려 준다.
*/
'use client'

import { useMemo, useState } from 'react'
import { MapPin, Send, Star } from 'lucide-react'
import { STAR_TIERS } from '@/lib/game/suikoden/constants'
import { seekPlan } from '@/lib/game/suikoden/destiny'
import type { TerritoryId } from '@/lib/game/suikoden/map'
import { activeStars, heroStateOf, idleOfficers, PLAYER_ID, isStarKnown } from '@/lib/game/suikoden/query'
import { HEAVENLY_COUNT, STAR_COUNT, starLabel } from '@/lib/game/suikoden/stars'
import type { GameState, Hero, HeroState } from '@/lib/game/suikoden/types'
import { makeNames, useCheondo } from '../context'
import { num } from '../i18n'
import { GameButton, Heading, Meter } from '../ui/Frame'
import { ClassBadge, GradeBadge, Portrait } from '../ui/HeroBits'
import { INK } from '../ui/theme'

interface StarBoardProps {
  game: GameState
  /** 사람 보내기. 없으면(방랑 중) 보기만 한다 */
  onSeek?: (envoyId: string, targetId: string) => void
  onLocate?: (at: TerritoryId) => void
}

interface Slot { i: number; hero: Hero; hs: HeroState; here: boolean; known: boolean }

export default function StarBoard({ game, onSeek, onLocate }: StarBoardProps) {
  const { T, roster, locale } = useCheondo()
  const gathered = useMemo(() => new Set(activeStars(game)), [game])
  const slots = useMemo<Slot[]>(() => game.destiny.flatMap((id, i) => {
    const hero = roster.byId.get(id)
    if (!hero) return []
    const hs = heroStateOf(game, hero)
    const known = isStarKnown(game, id)
    return [{ i, hero, hs, here: gathered.has(id), known }]
  }), [game, roster, gathered])
  const [picked, setPicked] = useState<number | null>(null)
  const next = STAR_TIERS.find((t) => gathered.size < t.need)
  const slot = picked === null ? null : slots.find((s) => s.i === picked) ?? null
  const groups: [string, number, number][] = [[T.stars.heavenly, 0, HEAVENLY_COUNT], [T.stars.earthly, HEAVENLY_COUNT, STAR_COUNT]]
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 rounded-control border border-cd-line bg-cd-gold/[0.06] p-3">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-sm font-bold text-cd-gold-bright">{T.roster.filled(gathered.size)}</span>
          {next && <span className="text-right text-xs text-cd-sub">{T.stars.next(next.need, Math.round((next.income - 1) * 100), next.morale)}</span>}
        </div>
        <Meter value={gathered.size} max={next?.need ?? STAR_COUNT} />
        <p className="text-sm leading-snug text-cd-sub">{onSeek ? T.stars.guide : T.stars.guideWander}</p>
      </div>
      {slot && <StarDetail key={slot.i} slot={slot} game={game} onSeek={onSeek} onLocate={onLocate} />}
      {groups.map(([label, from, to]) => (
        <section key={label}>
          <Heading className="mb-2" right={<span className="text-xs tabular-nums text-cd-sub">{slots.filter((s) => s.i >= from && s.i < to && s.here).length} / {to - from}</span>}>{label}</Heading>
          <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-9 lg:grid-cols-12">
            {slots.filter((s) => s.i >= from && s.i < to).map((s) => {
              // 영어 별 이름은 칸보다 길어 번호로 적는다(고르면 위 칸에 온 이름이 뜬다)
              const star = locale === 'en' ? `No. ${s.i + 1}` : starLabel(s.i, locale)?.text ?? ''
              return (
                <button
                  key={s.i}
                  type="button"
                  aria-pressed={picked === s.i}
                  onClick={() => setPicked(picked === s.i ? null : s.i)}
                  className={`flex min-w-0 flex-col items-center gap-1 rounded-control border px-0.5 py-1.5 hover:border-cd-gold-bright hover:bg-cd-gold/15 ${picked === s.i ? 'border-cd-gold-bright bg-cd-gold/20' : s.here ? 'border-cd-gold/50 bg-cd-gold/[0.08]' : 'border-cd-hair bg-black/20'}`}
                >
                  {s.here || s.known
                    ? <Portrait hero={s.hero} size={48} dim={!s.here} />
                    : <span className="grid h-12 w-12 place-items-center text-cd-gold-dim"><Star size={18} aria-hidden /></span>}
                  <span className="w-full truncate text-center text-xs font-semibold leading-tight" style={{ color: s.here ? INK.goldBright : INK.sub }}>{star}</span>
                  <span className="line-clamp-2 w-full break-keep text-center text-xs leading-tight" style={{ color: s.here ? INK.text : INK.sub }}>{s.here || s.known ? s.hero.name : T.stars.unknown}</span>
                </button>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}

function StarDetail({ slot, game, onSeek, onLocate }: { slot: Slot } & StarBoardProps) {
  const { T, roster, locale, openHero } = useCheondo()
  const names = useMemo(() => makeNames(roster, locale, T, game), [roster, locale, T, game])
  const { hero, hs, here, known } = slot
  const place = names.territory(hs.loc)
  // 매력 높은 사람이 말도 잘 통한다 — 쉬는 사람 가운데 가장 승산이 큰 이를 보낸다
  const envoy = useMemo(() => {
    if (!onSeek || here) return null
    return idleOfficers(game, PLAYER_ID)
      .map((o) => roster.byId.get(o.id))
      .filter((h): h is Hero => !!h)
      .sort((a, b) => seekPlan(game, roster, b, hero.id).chance - seekPlan(game, roster, a, hero.id).chance)[0] ?? null
  }, [onSeek, here, game, roster, hero.id])
  const plan = onSeek && !here ? seekPlan(game, roster, envoy, hero.id) : null
  const reason = !plan ? null : plan.code === 'target_cooldown' ? T.stars.wait(plan.wait) : !envoy ? T.stars.noEnvoy : T.toast.errors[plan.code] ?? T.toast.errors.default
  const where = here ? T.stars.with
    : hs.status === 'prisoner' ? T.stars.captive(place)
      : hs.faction ? T.stars.serving(names.faction(hs.faction), place) : T.stars.at(place)
  return (
    <div className="sticky -top-3 z-10 shadow-[0_12px_24px_-12px_rgba(0,0,0,0.9)] sm:-top-4 flex flex-col gap-3 rounded-control border border-cd-line-strong bg-cd-raised p-3 sm:flex-row sm:items-center" aria-live="polite">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {here || known
          ? <button type="button" onClick={() => openHero(hero.id)} className="shrink-0 hover:brightness-125" aria-label={hero.name}><Portrait hero={hero} size={56} ring /></button>
          : <span className="grid h-14 w-14 shrink-0 place-items-center rounded-control border border-cd-line text-cd-gold"><Star size={24} aria-hidden /></span>}
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-cd-text">
            <span className="text-cd-gold-bright">{starLabel(slot.i, locale)?.text}</span>
            {here || known ? hero.name : T.stars.unknown}
            <GradeBadge grade={hero.grade} /><ClassBadge cls={hero.cls} />
          </p>
          <p className="text-sm text-cd-sub">{where}</p>
        </div>
      </div>
      {!here && (
        <div className="flex flex-wrap items-center gap-2">
          {onLocate && <GameButton size="sm" onClick={() => onLocate(hs.loc)}><MapPin size={16} aria-hidden />{T.stars.locate}</GameButton>}
          {onSeek && plan && (
            <div className="flex flex-col gap-1">
              <GameButton size="sm" variant="primary" blocked={plan.ok && envoy ? null : reason} onClick={() => envoy && onSeek(envoy.id, hero.id)}>
                <Send size={16} aria-hidden />{T.stars.seek(num(locale, plan.gold), Math.round(plan.chance * 100))}
              </GameButton>
              <span className="text-xs" style={{ color: plan.ok ? INK.sub : INK.sealBright }}>
                {plan.ok && envoy ? T.stars.envoy(envoy.name) : reason}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

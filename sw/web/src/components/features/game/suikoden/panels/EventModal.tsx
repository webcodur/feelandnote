/*
  천도 v2 — 사건 두루마리. 달을 넘기기 전에 답해야 하는 일과 알림을 하나씩 띄운다.
*/
'use client'

import { useMemo, useState } from 'react'
import { Swords, Handshake } from 'lucide-react'
import { LOYALTY, STAR_TIERS } from '@/lib/game/suikoden/constants'
import { canChoose, EPISODES, episodeChance, scaled, type EpisodeCode } from '@/lib/game/suikoden/episodes'
import type { EventChoice } from '@/lib/game/suikoden/events'
import { officersAt, PLAYER_ID, starOf, turnLimit } from '@/lib/game/suikoden/query'
import type { GameEvent, GameState } from '@/lib/game/suikoden/types'
import { prisonerRecruitChance } from '@/lib/game/suikoden/war'
import { sortieRatio } from '@/lib/game/suikoden/ai'
import { pickDefenders } from '@/lib/game/suikoden/battle'
import { makeNames, useCheondo } from '../context'
import { pickLine, useLines } from '../hooks/useCheondoData'
import { GameButton, PanelBody, PanelFoot, PanelTitle, Seal } from '../ui/Frame'
import { ClassBadge, GradeBadge, Portrait, StarBadge } from '../ui/HeroBits'
import { Modal } from '../ui/Overlay'
import { SceneBanner } from '../ui/Scene'
import { INK } from '../ui/theme'
import { effectLine, episodeText, type SceneKey } from '../story'

const SHOWN = new Set(['invaded', 'visitor', 'discontent', 'proposal', 'prisoners', 'defected', 'faction_fell', 'stars', 'mandate', 'episode'])
const SCENE_OF: Partial<Record<GameEvent['kind'], SceneKey>> = {
  invaded: 'invaded', visitor: 'visitor', discontent: 'discontent', proposal: 'proposal', prisoners: 'prisoners', defected: 'discontent', faction_fell: 'fallen', stars: 'feast', mandate: 'mandate',
}

export function nextEvent(game: GameState): GameEvent | null {
  return game.events.find((e) => !e.resolved && SHOWN.has(e.kind)) ?? null
}

interface EventModalProps {
  game: GameState
  event: GameEvent | null
  onResolve: (eventId: number, choice: EventChoice) => void
  onPrisoner: (heroId: string, action: 'recruit' | 'release' | 'keep') => string
}

export default function EventModal({ game, event, onResolve, onPrisoner }: EventModalProps) {
  return (
    <Modal open={!!event} locked width={600}>
      {event && SCENE_OF[event.kind] && <SceneBanner key={`scene-${event.id}`} scene={SCENE_OF[event.kind]!} />}
      {event && <EventBody key={event.id} game={game} event={event} onResolve={onResolve} onPrisoner={onPrisoner} />}
    </Modal>
  )
}

function HeroCard({ id, star = null }: { id: string; star?: number | null }) {
  const { roster, T, openHero } = useCheondo()
  const hero = roster.byId.get(id)
  const lines = useLines([id])
  const greet = pickLine(lines[id], 'greeting', id.charCodeAt(1))
  if (!hero) return null
  return (
    <div className="flex gap-3">
      <button type="button" onClick={() => openHero(id)} aria-label={hero.name} className="shrink-0 self-start rounded-control hover:brightness-125"><Portrait hero={hero} size={88} ring /></button>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5"><GradeBadge grade={hero.grade} /><ClassBadge cls={hero.cls} label={T.classes[hero.cls]} /><StarBadge index={star} /></div>
        <p className="mt-1 text-lg font-bold text-cd-text">{hero.name}</p>
        <p className="text-sm text-cd-sub">{hero.title}</p>
        {greet && <p className="mt-2 text-sm leading-relaxed text-cd-text">「{greet.text}」</p>}
      </div>
    </div>
  )
}

function EventBody({ game, event, onResolve, onPrisoner }: Omit<EventModalProps, 'event'> & { event: GameEvent }) {
  const { T, roster, locale, openHero } = useCheondo()
  const names = useMemo(() => makeNames(roster, locale, T, game), [roster, locale, T, game])
  const [results, setResults] = useState<Record<string, string>>({})
  const resolve = (choice: EventChoice) => onResolve(event.id, choice)
  const settle = (id: string, action: 'recruit' | 'release') => {
    const result = onPrisoner(id, action)
    setResults((r) => ({ ...r, [id]: result }))
  }

  switch (event.kind) {
    case 'invaded': {
      const attackers = (event.attackers ?? []).map((id) => roster.byId.get(id)).filter(Boolean)
      const defenders = event.territory ? officersAt(game, event.territory, PLAYER_ID).map((hs) => roster.byId.get(hs.id)).filter(Boolean) : []
      const faction = event.factionId ? game.factions[event.factionId] : null
      const fighters = event.territory ? pickDefenders(game, roster, event.territory, PLAYER_ID) : []
      // 적의 승산 비로 본 수비 형세
      const threat = event.territory && fighters.length > 0
        ? sortieRatio(game, roster, (event.attackers ?? []).map((id) => game.heroes[id]).filter(Boolean), event.territory, event.siege)
        : null
      const outlook = threat === null ? 3 : threat < 0.85 ? 0 : threat < 1.05 ? 1 : threat < 1.5 ? 2 : 3
      return (
        <>
          <PanelTitle title={T.events.invadedTitle} sub={event.territory ? names.territory(event.territory) : ''} />
          <PanelBody>
            <div className="flex items-center gap-3">
              {faction && <Seal color={faction.color} text={roster.byId.get(faction.lordId)?.name ?? ''} size={40} />}
              <p className="text-base font-bold leading-snug text-cd-text">{T.events.invaded(names.faction(event.factionId ?? ''), names.territory(event.territory ?? ''))}</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="mb-1.5 text-xs font-semibold text-cd-seal-bright">{T.events.invadedCount(attackers.length)}</p>
                <div className="flex flex-wrap gap-1">{attackers.map((h) => <button key={h!.id} type="button" onClick={() => openHero(h!.id)} title={h!.name} aria-label={h!.name} className="rounded-control hover:brightness-125"><Portrait hero={h!} size={44} /></button>)}</div>
              </div>
              <div>
                <p className="mb-1.5 text-xs font-semibold text-cd-jade">{T.battle.ours} {defenders.length}</p>
                <div className="flex flex-wrap gap-1">{defenders.slice(0, 12).map((h) => <button key={h!.id} type="button" onClick={() => openHero(h!.id)} title={h!.name} aria-label={h!.name} className="rounded-control hover:brightness-125"><Portrait hero={h!} size={44} /></button>)}</div>
              </div>
            </div>
            {fighters.length === 0 ? (
              <p className="rounded-control border border-cd-seal/60 bg-cd-seal/15 px-3 py-2 text-sm leading-relaxed text-cd-seal-text">
                {T.events.noDefenders(names.territory(event.territory ?? ''))}
              </p>
            ) : (
              <p className="text-sm font-bold" style={{ color: outlook <= 1 ? INK.jade : outlook === 2 ? INK.warn : INK.sealBright }}>
                {T.events.outlookLabel} · {T.events.outlook[outlook]}
              </p>
            )}
          </PanelBody>
          <PanelFoot>
              {fighters.length === 0 ? (
                <GameButton variant="danger" onClick={() => resolve('auto')}>{T.events.yield}</GameButton>
              ) : (
                <>
                  <GameButton onClick={() => resolve('auto')}>{T.events.auto}</GameButton>
                  <GameButton variant="danger" onClick={() => resolve('command')}><Swords size={18} aria-hidden />{T.events.command}</GameButton>
                </>
              )}
            </PanelFoot>
        </>
      )
    }
    case 'visitor':
      return (
        <>
          <PanelTitle title={T.events.visitorTitle} sub={event.territory ? names.territory(event.territory) : ''} />
          <PanelBody>
            <p className="text-sm text-cd-sub">{T.events.visitor(names.territory(event.territory ?? ''))}</p>
            {event.heroId && <HeroCard id={event.heroId} star={starOf(game, event.heroId)} />}
          </PanelBody>
          <PanelFoot>
              <GameButton variant="quiet" onClick={() => resolve('decline')}>{T.events.decline}</GameButton>
              <GameButton variant="primary" onClick={() => resolve('accept')}>{T.events.welcome}</GameButton>
            </PanelFoot>
        </>
      )
    case 'discontent': {
      const hs = event.heroId ? game.heroes[event.heroId] : null
      return (
        <>
          <PanelTitle title={T.events.discontentTitle} />
          <PanelBody>
            {event.heroId && <HeroCard id={event.heroId} />}
            <p className="text-sm text-cd-text">{T.events.discontent(hs?.loyalty ?? 0)}</p>
          </PanelBody>
          <PanelFoot>
              <GameButton variant="quiet" onClick={() => resolve('release')}>{T.events.release}</GameButton>
              <GameButton onClick={() => resolve('persuade')}>{T.events.persuade}</GameButton>
              <GameButton variant="primary" blocked={(game.factions[PLAYER_ID]?.gold ?? 0) < LOYALTY.rewardGold ? T.toast.errors.not_enough_gold : null} onClick={() => resolve('reward')}>{T.events.reward}</GameButton>
            </PanelFoot>
        </>
      )
    }
    case 'proposal': {
      const faction = event.factionId ? game.factions[event.factionId] : null
      const lord = faction ? roster.byId.get(faction.lordId) : null
      const alliance = event.code === 'alliance'
      return (
        <>
          <PanelTitle title={alliance ? T.events.proposalAlliance : T.events.proposalCeasefire} sub={faction ? names.faction(faction.id) : ''} />
          <PanelBody>
            <div className="flex items-center gap-3">
              {lord && <Portrait hero={lord} size={64} ring />}
              <p className="text-sm leading-relaxed text-cd-text">
                {alliance ? T.events.alliance(names.faction(event.factionId ?? '')) : T.events.ceasefire(names.faction(event.factionId ?? ''), event.amount ?? 0)}
              </p>
            </div>
          </PanelBody>
          <PanelFoot>
              <GameButton variant="quiet" onClick={() => resolve('decline')}>{T.events.refuseOffer}</GameButton>
              <GameButton variant="jade" onClick={() => resolve('accept')}><Handshake size={18} aria-hidden />{T.events.accept}</GameButton>
            </PanelFoot>
        </>
      )
    }
    case 'prisoners': {
      const list = (event.prisoners ?? []).filter((id) => game.heroes[id])
      return (
        <>
          <PanelTitle title={T.events.prisonersTitle} sub={T.events.prisoners} />
          <PanelBody className="gap-2">
            {list.map((id) => {
              const hero = roster.byId.get(id)!
              const hs = game.heroes[id]
              const done = results[id]
              const p = hs && hs.status === 'prisoner' ? prisonerRecruitChance(game, roster, PLAYER_ID, hero, hs) : 0
              return (
                <div key={id} className="flex items-center gap-3 rounded-control border px-2 py-2 border-cd-hair">
                  <button type="button" onClick={() => openHero(id)} aria-label={hero.name} className="shrink-0 rounded-control hover:brightness-125"><Portrait hero={hero} size={44} /></button>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5"><span className="truncate text-sm font-bold text-cd-text">{hero.name}</span><GradeBadge grade={hero.grade} /><StarBadge index={starOf(game, id)} /></p>
                    <p className="truncate text-xs text-cd-sub">{hs?.formerFaction ? names.faction(hs.formerFaction) : T.unaffiliated}</p>
                  </div>
                  {done ? (
                    <span className="text-sm font-bold" style={{ color: done === 'joined' ? INK.jade : INK.sub }}>{T.events[done as 'joined' | 'refused' | 'released' | 'kept']}</span>
                  ) : hs?.status === 'prisoner' ? (
                    <div className="flex flex-wrap justify-end gap-1">
                      {/* 처분(판을 바꾸는 일)은 누를 때 한 번만 — 상태 갱신 함수 안에서 부르면 그리는 도중에 판이 바뀌고, 개발 모드에서는 두 번 굴린다 */}
                      <GameButton size="sm" variant="primary" onClick={() => settle(id, 'recruit')}>{T.events.recruitTry(p)}</GameButton>
                      <GameButton size="sm" onClick={() => settle(id, 'release')}>{T.events.free}</GameButton>
                    </div>
                  ) : null}
                </div>
              )
            })}
          </PanelBody>
          <PanelFoot><GameButton data-autofocus variant="primary" onClick={() => resolve('ok')}>{T.ok}</GameButton></PanelFoot>
        </>
      )
    }
    case 'defected': {
      const gone = event.heroes?.length ? event.heroes : event.heroId ? [event.heroId] : []
      return (
        <>
          <PanelTitle title={gone.length > 1 ? T.events.defectedMany(gone.length) : T.events.defectedTitle} />
          <PanelBody>
            {gone.length === 1 && <HeroCard id={gone[0]} />}
            {gone.length > 1 && (
              <ul className="flex max-h-64 flex-wrap gap-2 overflow-y-auto">
                {gone.map((id) => {
                  const h = roster.byId.get(id)
                  return h ? (
                    <li key={id} className="flex w-[8.5rem] items-center gap-2 rounded-control border px-2 py-1.5 border-cd-line">
                      <Portrait hero={h} size={28} />
                      <span className="truncate text-sm font-semibold text-cd-text">{h.name}</span>
                    </li>
                  ) : null
                })}
              </ul>
            )}
            <p className="text-sm text-cd-sub">{T.events.defected}</p>
          </PanelBody>
          <PanelFoot><GameButton data-autofocus variant="primary" onClick={() => resolve('ok')}>{T.ok}</GameButton></PanelFoot>
        </>
      )
    }
    case 'faction_fell': {
      const lord = event.heroId ? roster.byId.get(event.heroId) : null
      return (
        <>
          <PanelTitle title={T.events.fellTitle} />
          <PanelBody>
            <div className="flex items-center gap-3">
              {lord && <Portrait hero={lord} size={64} dim />}
              <p className="text-sm text-cd-text">{T.events.fell(lord ? T.faction(lord.name) : '')}</p>
            </div>
          </PanelBody>
          <PanelFoot><GameButton data-autofocus variant="primary" onClick={() => resolve('ok')}>{T.ok}</GameButton></PanelFoot>
        </>
      )
    }
    case 'stars': {
      const tier = STAR_TIERS.find((x) => x.need === event.amount) ?? STAR_TIERS[0]
      return (
        <>
          <PanelTitle title={T.events.starsTitle(tier.need)} />
          <PanelBody className="items-center py-6 text-center">
            <p className="cheondo-stamp text-5xl font-bold text-cd-gold-bright">{tier.need}</p>
            <p className="text-sm leading-relaxed text-cd-text">{T.events.stars[tier.need]}</p>
            <p className="text-sm text-cd-sub">{T.events.starsGain(Math.round((tier.income - 1) * 100), tier.morale, tier.fame)}</p>
          </PanelBody>
          <PanelFoot><GameButton data-autofocus variant="primary" onClick={() => resolve('ok')}>{T.ok}</GameButton></PanelFoot>
        </>
      )
    }
    case 'mandate': {
      const lord = event.heroId ? roster.byId.get(event.heroId) : null
      const player = roster.byId.get(game.lordId)
      const rival = names.faction(event.factionId ?? '')
      const place = names.territory(event.territory ?? '')
      return (
        <>
          <PanelTitle title={T.events.mandateTitle} />
          <PanelBody className="items-center text-center">
            <div className="flex items-center gap-4">
              {player && <Portrait hero={player} size={88} ring />}
              <Swords size={28} style={{ color: INK.sealBright }} aria-hidden />
              {lord && <Portrait hero={lord} size={88} ring />}
            </div>
            <p className="text-sm leading-relaxed text-cd-text">{T.events.mandate(rival)}</p>
            <p className="text-sm font-bold leading-relaxed text-cd-gold-bright">{T.events.mandateGoal(place, turnLimit(game) - game.turn)}</p>
          </PanelBody>
          <PanelFoot><GameButton data-autofocus variant="primary" onClick={() => resolve('ok')}>{T.events.mandateOk}</GameButton></PanelFoot>
        </>
      )
    }
    case 'episode': {
      const cast = (event.heroes ?? []).map((id) => names.hero(id))
      const story = episodeText(locale, event.code ?? '', cast)
      const rule = EPISODES[event.code as EpisodeCode]
      if (!story || !rule) return null
      return (
        <>
          <SceneBanner scene={story.scene} />
          <PanelTitle title={story.title} sub={event.territory ? names.territory(event.territory) : ''} />
          <PanelBody>
            <div className="flex items-start gap-3">
              {(event.heroes ?? []).map((id) => { const h = roster.byId.get(id); return h ? <button key={id} type="button" onClick={() => openHero(id)} aria-label={h.name} className="shrink-0 rounded-control hover:brightness-125"><Portrait hero={h} size={72} ring /></button> : null })}
              <p className="text-sm leading-relaxed text-cd-text">{story.body}</p>
            </div>
            <div className="flex flex-col gap-2">
              {rule.choices.map((c) => {
                const sure = effectLine(locale, scaled(game, c.sure ?? {}), cast)
                const win = c.odds && effectLine(locale, scaled(game, c.odds.win), cast)
                const lose = c.odds && effectLine(locale, scaled(game, c.odds.lose), cast)
                const poor = !canChoose(game, c)
                return (
                  <button
                    key={c.id}
                    type="button"
                    disabled={poor}
                    onClick={() => resolve(`ep:${c.id}`)}
                    className="group rounded-control border border-cd-line bg-white/[0.03] px-4 py-2.5 text-left enabled:hover:border-cd-gold-bright enabled:hover:bg-cd-gold/20 disabled:opacity-50"
                  >
                    <span className="block text-base font-bold text-cd-text group-enabled:group-hover:text-cd-gold-bright">{story.choice(c.id)}</span>
                    {(poor ? [T.story.short] : [sure || (c.odds ? '' : T.story.nothing), win && `${T.story.odds(episodeChance(event, c, roster))} ${win}`, lose && `${T.story.otherwise} ${lose}`]).filter(Boolean).map((line) => (
                      <span key={line as string} className="block text-sm leading-snug text-cd-sub">{line}</span>
                    ))}
                  </button>
                )
              })}
            </div>
          </PanelBody>
        </>
      )
    }
    default:
      return (
        <div className="flex justify-end p-4"><GameButton data-autofocus variant="primary" onClick={() => resolve('ok')}>{T.ok}</GameButton></div>
      )
  }
}

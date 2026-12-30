/*
  천도 v2 — 방랑. 군주가 길동무를 모으며 떠돌다 빈 땅에 깃발을 세운다.
  지도에서 이웃 땅을 눌러 떠나고, 머문 곳에서는 수소문한다. 한 번 움직일 때마다 한 달이 흐른다.
*/
'use client'

import { useMemo, useState } from 'react'
import { Anchor, Flag, Footprints, MapPin, Search, Sparkles, UserMinus, UserPlus, UsersRound, X } from 'lucide-react'
import { DIFFICULTY, FAME_GAIN, START, WANDER } from '@/lib/game/suikoden/constants'
import { flagEmoji, isSeaRoute, neighborsOf, REGIONS, TERRITORY_BY_ID, type TerritoryId } from '@/lib/game/suikoden/map'
import { freeHeroesAt, starOf } from '@/lib/game/suikoden/query'
import type { Encounter, GameState } from '@/lib/game/suikoden/types'
import {
  banditWinChance, canRaiseHere, partyPower, wanderMove, wanderPart, wanderRaise, wanderRecruitChance, wanderResolve, wanderSearch, type WanderChoice,
} from '@/lib/game/suikoden/wander'
import { makeNames, useCheondo } from '../context'
import { pickLine, useLines } from '../hooks/useCheondoData'
import { encounterTitle, num } from '../i18n'
import { useWide } from '../hooks/useWide'
import { starMarkers, WorldMap, type MapMarker } from '../map/WorldMap'
import GoalBar from '../panels/GoalBar'
import StarBoard from '../panels/StarBoard'
import TopBar from '../panels/TopBar'
import { GameButton, Heading, IconButton, Panel, PanelBody, PanelFoot, PanelTitle } from '../ui/Frame'
import { ClassBadge, GradeBadge, Portrait, StarBadge } from '../ui/HeroBits'
import { Modal } from '../ui/Overlay'
import { meetLine, sceneSrc } from '../story'
import { INK } from '../ui/theme'

interface WanderScreenProps {
  game: GameState
  setGame: (s: GameState) => void
  onMenu: () => void
}

export default function WanderScreen({ game, setGame, onMenu }: WanderScreenProps) {
  const { roster, T, locale, sfx, voice, openHero } = useCheondo()
  const w = game.wander!
  const lord = roster.byId.get(game.lordId)!
  const [selected, setSelected] = useState<TerritoryId | null>(null)
  const [confirmRaise, setConfirmRaise] = useState(false)
  const [dismissed, setDismissed] = useState<number>(-1)
  const [starsOpen, setStarsOpen] = useState(false)
  const [partyOpen, setPartyOpen] = useState(false)
  const [exileSeen, setExileSeen] = useState(false)
  const names = useMemo(() => makeNames(roster, locale, T, game), [roster, locale, T, game])
  const neighbors = useMemo(() => new Set(neighborsOf(w.loc).map((n) => n.id)), [w.loc])
  const here = game.territories[w.loc]
  const locals = useMemo(() => freeHeroesAt(game, roster, w.loc).length, [game, roster, w.loc])
  const raise = canRaiseHere(game)
  const raiseHint = raise.ok
    ? (raise.code === 'uprising' ? T.wander.uprisingSub : T.wander.raiseSub)
    : (raise.code === 'capital' ? T.wander.capitalBlocked : T.wander.occupied)
  const enc = w.encounter
  const encHero = enc?.heroId ? roster.byId.get(enc.heroId) ?? null : null
  const lines = useLines([encHero?.id])
  const greet = encHero ? pickLine(lines[encHero.id], 'greeting', game.turn) : null
  const showEncounter = enc && dismissed !== game.turn
  const mine = partyPower(game, roster)
  const encSub = !enc ? null
    : enc.kind === 'bandits' ? T.wander.enc.banditsSub(enc.power ?? 0, mine, banditWinChance(game, roster, enc.power ?? 0))
      : enc.kind === 'merchant' ? T.wander.enc.merchantSub(banditWinChance(game, roster, enc.power ?? 0))
        : enc.kind === 'village' ? T.wander.enc.villageSub(WANDER.villageGold, FAME_GAIN.wanderVillage)
          : enc.kind === 'shrine' ? T.wander.enc.shrineSub(WANDER.shrineGold, WANDER.shrineFame)
            : enc.kind === 'rumor' && enc.rumorHeroId ? T.wander.enc.rumorSub : null
  // 소문·점괘로 알게 된 인물의 자리
  const lead = w.lead ?? null
  const leadHero = lead ? roster.byId.get(lead.heroId) ?? null : null

  const wide = useWide()
  const markers = useMemo<MapMarker[]>(() => {
    const list: MapMarker[] = [{ territory: w.loc, kind: 'party', avatar: lord.avatar, name: lord.name }]
    list.push(...starMarkers(game, roster))
    if (lead && lead.at !== w.loc) list.push({ territory: lead.at, kind: 'lead', name: leadHero?.name })
    return list
  }, [game, roster, w.loc, lord.avatar, lord.name, lead, leadHero?.name])

  const travelTo = selected && neighbors.has(selected) ? selected : null
  const sea = travelTo ? isSeaRoute(w.loc, travelTo) : false

  const go = (to: TerritoryId) => {
    const next = wanderMove(game, roster, to)
    if (next === game) return
    sfx('deploy')
    setSelected(null)
    setGame(next)
  }
  const search = () => { sfx('click'); setGame(wanderSearch(game, roster)) }
  const resolve = (choice: WanderChoice) => {
    const next = wanderResolve(game, roster, choice)
    const res = next.wander?.encounter?.result
    if (res === 'joined') { sfx('confirm'); if (encHero && greet) voice(encHero, 'greeting', greet.variant) }
    else if (res === 'won') sfx('win')
    else if (res === 'lost' || res === 'refused') sfx('lose')
    else sfx('click')
    setGame(next)
  }
  const doRaise = () => {
    sfx('start')
    setConfirmRaise(false)
    setGame(wanderRaise(game, roster))
  }

  const travelOwner = travelTo ? game.territories[travelTo].owner : null
  const travelCard = travelTo && (
    <>
      <div className="flex items-baseline gap-2">
        <p className="truncate text-lg font-bold text-cd-text">{names.territory(travelTo)}</p>
        <p className="shrink-0 text-xs text-cd-gold">{REGIONS[TERRITORY_BY_ID[travelTo].region][locale]}</p>
      </div>
      <p className="flex flex-wrap items-center gap-x-3 text-sm text-cd-sub">
        {travelOwner ? names.faction(travelOwner) : T.neutral}
        {sea && <span className="flex items-center gap-1 text-cd-sea"><Anchor size={14} aria-hidden />{T.wander.seaFare(WANDER.seaFare)}</span>}
      </p>
      {lead?.at === travelTo && leadHero && <p className="flex items-center gap-1.5 text-sm text-cd-gold-bright"><Sparkles size={14} aria-hidden />{leadHero.name} — {T.wander.leadHere}</p>}
      <GameButton variant="primary" onClick={() => go(travelTo)} blocked={sea && w.gold < WANDER.seaFare ? T.toast.errors.not_enough_gold : null} className="mt-1 w-full">
        <Footprints size={18} aria-hidden />{T.wander.go(names.territory(travelTo))}
      </GameButton>
    </>
  )

  return (
    <div className="absolute inset-0 flex flex-col">
      <TopBar game={game} onMenu={onMenu} />
      <div className="relative min-h-0 flex-1">
        <WorldMap
          className="absolute inset-0"
          state={game}
          selected={selected ?? w.loc}
          onSelect={(id) => { sfx('pick'); setSelected(id) }}
          targets={neighbors}
          markers={markers}
          focus={w.loc}
          home={w.loc}
          inset={wide ? { left: 310 } : undefined}
          zoomClassName="bottom-3 right-3 max-md:hidden"
          labelOf={(id) => names.territory(id)}
          ownerName={(owner) => (owner ? names.faction(owner) : T.neutral)}
        />

        <GoalBar game={game} onStars={() => setStarsOpen(true)} className="absolute left-2 top-2 md:left-[316px] md:top-3" />

        {/* 왼쪽 — 일행 */}
        <Panel as="aside" className="absolute left-3 top-3 hidden w-[292px] md:block">
          <PanelTitle title={T.wander.title} sub={T.wander.turns(w.turns)} />
          <div className="flex flex-col gap-3 p-3">
            <button type="button" onClick={() => openHero(lord.id)} className="flex items-center gap-3 rounded-control border border-cd-hair bg-white/[0.02] p-2 text-left hover:border-cd-gold hover:bg-cd-gold/[0.08]">
              <Portrait hero={lord} size={52} ring />
              <span className="min-w-0">
                <span className="flex items-center gap-1.5"><span className="truncate text-sm font-bold text-cd-text">{lord.name}</span><GradeBadge grade={lord.grade} /></span>
                <ClassBadge cls={lord.cls} label={T.classes[lord.cls]} />
              </span>
            </button>
            <div>
              <Heading className="mb-1.5" right={w.party.length > 0 && <GameButton size="sm" variant="quiet" onClick={() => setPartyOpen(true)} className="-my-2 -mr-2">{T.wander.partyView}</GameButton>}>{T.wander.party} {w.party.length} / {WANDER.partyMax}</Heading>
              <div className="grid grid-cols-5 gap-1.5">
                {Array.from({ length: WANDER.partyMax }, (_, i) => {
                  const h = w.party[i] ? roster.byId.get(w.party[i]) : null
                  return h ? (
                    <button key={h.id} type="button" onClick={() => openHero(h.id)} title={h.name} aria-label={h.name} className="rounded-control hover:brightness-125">
                      <Portrait hero={h} size={48} ring />
                    </button>
                  ) : (
                    <div key={i} className="grid size-12 place-items-center rounded-control border border-dashed border-cd-line text-cd-mute" title={T.wander.slot}><UserPlus size={16} aria-label={T.wander.slot} /></div>
                  )
                })}
              </div>
            </div>
            <div className="border-t pt-3 border-cd-line">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-cd-gold"><MapPin size={14} aria-hidden />{T.wander.here}</p>
              <p className="mt-1 text-base font-bold text-cd-text">{names.territory(w.loc)}</p>
              <p className="text-sm text-cd-sub">{here.owner ? names.faction(here.owner) : T.neutral} · {T.wander.locals(locals)}</p>
              {leadHero && lead && <p className="mt-1.5 text-sm font-semibold leading-snug text-cd-gold-bright">{T.wander.enc.lead(leadHero.name, names.territory(lead.at))}</p>}
            </div>
            <div className="flex flex-col gap-2">
              <GameButton onClick={search} className="h-14 w-full justify-start gap-3 text-left">
                <Search size={20} className="shrink-0" aria-hidden /><span className="min-w-0"><span className="block">{T.wander.search}</span><span className="block truncate text-xs font-normal text-cd-sub">{T.wander.searchSub}</span></span>
              </GameButton>
              <GameButton variant={raise.ok ? 'primary' : 'ghost'} blocked={raise.ok ? null : raiseHint} onClick={() => setConfirmRaise(true)} className="h-14 w-full justify-start gap-3 text-left">
                <Flag size={20} className="shrink-0" aria-hidden /><span className="min-w-0"><span className="block">{T.wander.raise}</span><span className="block truncate text-xs font-normal">{raiseHint}</span></span>
              </GameButton>
            </div>
            <p className="text-sm leading-snug text-cd-sub">{T.wander.moveHint}</p>
          </div>
        </Panel>

        {/* 떠날 곳 — 휴대폰은 아래 판 안에 같은 내용을 넣는다 */}
        {wide && travelTo && (
          <Panel className="cheondo-rise absolute right-3 top-3 w-[272px]">
            <div className="flex flex-col gap-2 p-4">{travelCard}</div>
          </Panel>
        )}

        {/* 만남 */}
        {showEncounter && enc && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:p-3 md:pb-5">
            <Panel key={enc.resolved ? 'done' : 'ask'} className="cheondo-rise pointer-events-auto w-full max-w-3xl">
              {/* 좁은 화면은 얼굴·표지를 줄여 글 칸을 넓힌다 */}
              <div className="flex gap-3 p-3 md:gap-4 md:p-4">
                {encHero ? (
                  <button type="button" onClick={() => openHero(encHero.id)} aria-label={encHero.name} className="shrink-0 self-start rounded-control hover:brightness-125">
                    <Portrait hero={encHero} size={168} fluid className="h-16 w-16 md:h-[168px] md:w-[168px]" ring priority />
                  </button>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={enc.kind} src={sceneSrc(enc.kind === 'hero' ? 'quiet' : enc.kind)} alt="" decoding="async" draggable={false} onError={(e) => { e.currentTarget.hidden = true }} className="h-16 w-16 shrink-0 self-start rounded-control border border-cd-line object-cover md:h-[168px] md:w-[252px]" />
                )}
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  {encHero ? (
                    <>
                      <div className="flex flex-wrap items-center gap-2">
                        <GradeBadge grade={encHero.grade} />
                        <ClassBadge cls={encHero.cls} label={T.classes[encHero.cls]} />
                        <StarBadge index={starOf(game, encHero.id)} />
                        <span className="text-xs text-cd-sub">{flagEmoji(encHero.nat)} {TERRITORY_BY_ID[encHero.home][locale]}</span>
                      </div>
                      <p className="text-base font-bold text-cd-text">{T.wander.enc.hero(encHero.name)}</p>
                      <p className="text-sm text-cd-sub">{encHero.title}</p>
                      {greet && <p className="text-sm leading-relaxed text-cd-text">「{greet.text}」</p>}
                    </>
                  ) : enc.kind === 'rumor' && enc.rumorHeroId ? (
                    <p className="text-base font-bold text-cd-text">{T.wander.enc.rumor(names.hero(enc.rumorHeroId), names.territory(enc.rumorAt ?? w.loc))}</p>
                  ) : (
                    <p className="text-base font-bold text-cd-text">{encounterTitle(locale, enc.kind) || T.wander.enc.quiet}</p>
                  )}
                  {!enc.resolved && !encHero && meetLine(locale, enc.kind, game.turn) && <p className="text-sm leading-relaxed text-cd-text">{meetLine(locale, enc.kind, game.turn)}</p>}
                  {/* 고르기 전에 무엇을 걸고 무엇을 얻는지 보여 준다 */}
                  {!enc.resolved && encSub && <p className="text-sm leading-snug text-cd-sub">{encSub}</p>}
                  {enc.resolved ? (
                    <div className="mt-auto flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                      <p className="flex-1 text-sm font-semibold leading-snug" style={{ color: GOOD_RESULTS.has(enc.result ?? '') ? INK.jade : BAD_RESULTS.has(enc.result ?? '') ? INK.sealBright : INK.sub }}>
                        {resultText(T, enc, encHero?.name ?? '', names.territory, names.hero)}
                      </p>
                      <GameButton autoFocus variant="primary" onClick={() => setDismissed(game.turn)} className="max-sm:w-full">{T.wander.enc.ok}</GameButton>
                    </div>
                  ) : (
                    <div className="mt-auto flex flex-wrap gap-2 max-sm:-ml-[76px] max-sm:pt-3 max-sm:[&>button]:flex-1">
                      {enc.kind === 'hero' && encHero && (
                        <>
                          <GameButton variant="primary" blocked={w.party.length >= WANDER.partyMax ? T.wander.enc.full : null} onClick={() => resolve('invite')}>
                            {w.party.length >= WANDER.partyMax ? T.wander.enc.full : T.wander.enc.invite(wanderRecruitChance(game, roster, encHero))}
                          </GameButton>
                          <GameButton onClick={() => resolve('talk')}>{T.wander.enc.talk}</GameButton>
                          <GameButton variant="quiet" onClick={() => resolve('leave')}>{T.wander.enc.leave}</GameButton>
                        </>
                      )}
                      {enc.kind === 'bandits' && (
                        <>
                          <GameButton variant="danger" onClick={() => resolve('fight')}>{T.wander.enc.fight}</GameButton>
                          <GameButton onClick={() => resolve('pay')}>{T.wander.enc.pay(Math.min(w.gold, enc.gold ?? 0))}</GameButton>
                          <GameButton variant="quiet" onClick={() => resolve('flee')}>{T.wander.enc.flee}</GameButton>
                        </>
                      )}
                      {enc.kind === 'merchant' && (
                        <>
                          <GameButton variant="primary" onClick={() => resolve('escort')}>{T.wander.enc.escort(enc.gold ?? 0)}</GameButton>
                          <GameButton variant="quiet" onClick={() => resolve('decline')}>{T.wander.enc.decline}</GameButton>
                        </>
                      )}
                      {enc.kind === 'village' && (
                        <>
                          <GameButton variant="primary" blocked={w.gold < WANDER.villageGold ? T.toast.errors.not_enough_gold : null} onClick={() => resolve('help')}>{T.wander.enc.help}</GameButton>
                          <GameButton variant="quiet" onClick={() => resolve('leave')}>{T.wander.enc.leave}</GameButton>
                        </>
                      )}
                      {enc.kind === 'shrine' && (
                        <>
                          <GameButton variant="primary" blocked={w.gold < WANDER.shrineGold ? T.toast.errors.not_enough_gold : null} onClick={() => resolve('divine')}>{T.wander.enc.divine}</GameButton>
                          <GameButton onClick={() => resolve('rest')}>{T.wander.enc.rest}</GameButton>
                        </>
                      )}
                      {(enc.kind === 'rumor' || enc.kind === 'quiet') && <GameButton onClick={() => resolve('ok')}>{T.wander.enc.ok}</GameButton>}
                    </div>
                  )}
                </div>
              </div>
            </Panel>
          </div>
        )}

        {/* 좁은 화면 — 넓은 화면 왼쪽 판의 요점(머무는 곳·일행·찾아갈 인물)과 조작을 한 판에 */}
        {!wide && !showEncounter && (
          <div className="absolute inset-x-0 bottom-0 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
            <Panel className="flex flex-col gap-2 p-3">
              {travelTo ? (
                <div className="relative flex flex-col gap-1">
                  <IconButton label={T.close} onClick={() => setSelected(null)} className="absolute -right-2 -top-2 z-10"><X size={18} /></IconButton>
                  {travelCard}
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="flex items-baseline gap-1.5"><span className="truncate text-base font-bold text-cd-text">{names.territory(w.loc)}</span><span className="shrink-0 text-xs text-cd-sub">{here.owner ? names.faction(here.owner) : T.neutral}</span></p>
                      <p className="truncate text-xs text-cd-sub">{T.wander.locals(locals)}</p>
                    </div>
                    <button type="button" onClick={() => setPartyOpen(true)} aria-label={T.wander.partyView} className="flex h-11 shrink-0 items-center gap-2 rounded-control border border-cd-hair pl-1.5 pr-2.5 text-sm font-medium tabular-nums text-cd-text">
                      <span className="flex -space-x-2">
                        {[lord.id, ...w.party].slice(0, 3).map((id) => { const h = roster.byId.get(id); return h ? <Portrait key={id} hero={h} size={32} rounded="full" ring={id === lord.id} /> : null })}
                      </span>
                      <UsersRound size={16} className="text-cd-gold" aria-hidden />{w.party.length}/{WANDER.partyMax}
                    </button>
                  </div>
                  {leadHero && lead && <p className="text-sm leading-snug text-cd-gold-bright">{T.wander.enc.lead(leadHero.name, names.territory(lead.at))}</p>}
                  <div className="flex gap-2">
                    <GameButton onClick={search} className="flex-1"><Search size={18} aria-hidden />{T.wander.search}</GameButton>
                    <GameButton variant={raise.ok ? 'primary' : 'ghost'} blocked={raise.ok ? null : raiseHint} onClick={() => setConfirmRaise(true)} className="flex-1"><Flag size={18} aria-hidden />{T.wander.raise}</GameButton>
                  </div>
                </>
              )}
            </Panel>
          </div>
        )}
      </div>

      <PartyModal game={game} open={partyOpen} onClose={() => setPartyOpen(false)} onPart={(id) => { sfx('click'); setGame(wanderPart(game, id)) }} />

      <Modal open={starsOpen} onClose={() => setStarsOpen(false)} width={1040} label={T.stars.title}>
        <PanelTitle title={T.stars.title} />
        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
          {starsOpen && <StarBoard game={game} onLocate={(at) => { setStarsOpen(false); setSelected(at) }} />}
        </div>
      </Modal>

      {/* 마지막 땅을 잃고 다시 나선 길 */}
      <Modal open={!!w.exiledFrom && w.turns === 0 && !exileSeen} onClose={() => setExileSeen(true)} width={480}>
        <PanelTitle title={T.wander.exileTitle} />
        <PanelBody>
          <div className="flex flex-wrap gap-2">
            {[lord.id, ...w.party].map((id) => { const h = roster.byId.get(id); return h ? <Portrait key={id} hero={h} size={52} ring={id === lord.id} /> : null })}
          </div>
          <p className="text-sm leading-relaxed text-cd-text">{T.wander.exile(names.territory(w.exiledFrom ?? w.loc), names.territory(w.loc), w.party.length)}</p>
          <p className="text-sm text-cd-sub">{T.wander.exileLeft(DIFFICULTY[game.difficulty].comebacks - game.stats.exiles)}</p>
        </PanelBody>
        <PanelFoot><GameButton data-autofocus variant="primary" onClick={() => setExileSeen(true)}>{T.wander.exileOk}</GameButton></PanelFoot>
      </Modal>

      <Modal open={confirmRaise} onClose={() => setConfirmRaise(false)} width={440}>
        <PanelTitle title={T.wander.raise} />
        <PanelBody>
          <p className="text-sm leading-relaxed text-cd-text">
            {raise.code === 'uprising' && here.owner
              ? T.wander.uprisingConfirm(names.territory(w.loc), names.faction(here.owner))
              : T.wander.raiseConfirm(names.territory(w.loc))}
          </p>
          <div className="flex flex-wrap gap-2">
            {[lord.id, ...w.party].map((id) => { const h = roster.byId.get(id); return h ? <Portrait key={id} hero={h} size={48} ring={id === lord.id} /> : null })}
          </div>
          <p className="text-sm leading-relaxed text-cd-sub">{T.wander.raiseGain(num(locale, w.gold + START.playerRaiseGold), num(locale, START.playerRaiseFood))}</p>
          {w.party.length < 3 && <p className="text-sm leading-relaxed text-cd-warn">{T.wander.raiseFew}</p>}
          {neighborsOf(w.loc).every((x) => x.sea) && <p className="text-sm leading-relaxed text-cd-warn">{T.wander.raiseIsland}</p>}
        </PanelBody>
        <PanelFoot>
            <GameButton variant="quiet" onClick={() => setConfirmRaise(false)}>{T.cancel}</GameButton>
            <GameButton data-autofocus variant="primary" onClick={doRaise}><Flag size={18} aria-hidden />{T.wander.raise}</GameButton>
        </PanelFoot>
      </Modal>
    </div>
  )
}

/** 일행 살피기 — 헤어지기는 되돌릴 수 없어 두 번 눌러야 한다 */
function PartyModal({ game, open, onClose, onPart }: { game: GameState; open: boolean; onClose: () => void; onPart: (id: string) => void }) {
  const { T, roster, openHero } = useCheondo()
  const [asking, setAsking] = useState<string | null>(null)
  const party = game.wander?.party ?? []
  const close = () => { setAsking(null); onClose() }
  return (
    <Modal open={open} onClose={close} width={460} label={T.wander.party}>
      <PanelTitle title={`${T.wander.party} ${party.length} / ${WANDER.partyMax}`} />
      <PanelBody className="gap-2">
        {party.length === 0 && <p className="py-6 text-center text-sm text-cd-sub">{T.wander.noParty}</p>}
        {party.map((id) => {
          const h = roster.byId.get(id)
          if (!h) return null
          return (
            <div key={id} className="flex items-center gap-2 rounded-control border border-cd-hair bg-white/[0.02] pr-2 has-[button[data-row]:hover]:border-cd-gold">
              <button type="button" data-row onClick={() => openHero(id)} className="flex min-w-0 flex-1 items-center gap-3 rounded-control p-2 text-left">
                <Portrait hero={h} size={48} />
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5"><span className="truncate text-sm font-semibold text-cd-text">{h.name}</span><GradeBadge grade={h.grade} /><StarBadge index={starOf(game, id)} /></span>
                  <span className="block truncate text-xs text-cd-sub">{h.title}</span>
                </span>
              </button>
              {asking === id
                ? <GameButton size="sm" variant="danger" onClick={() => { setAsking(null); onPart(id) }}>{T.wander.partSure}</GameButton>
                : <GameButton size="sm" variant="quiet" onClick={() => setAsking(id)}><UserMinus size={16} aria-hidden />{T.wander.part}</GameButton>}
            </div>
          )
        })}
      </PanelBody>
    </Modal>
  )
}

function resultText(T: ReturnType<typeof useCheondo>['T'], enc: Encounter, name: string, place: (id: TerritoryId) => string, heroName: (id: string) => string): string {
  const e = T.wander.enc
  const gold = enc.gold ?? 0
  switch (enc.result) {
    case 'joined': return e.joined(name)
    case 'refused': return e.refused
    case 'talked': return e.talked
    case 'won': return e.won(gold)
    case 'lost': return e.lost(enc.loss ?? 0)
    case 'paid': return e.paid
    case 'fled': return e.fled
    case 'helped': return enc.kind === 'village' ? e.villageDone : e.helped
    case 'defended': return e.defended(gold)
    case 'robbed': return e.robbed(enc.loss ?? 0)
    case 'rested': return e.rested
    case 'foretold': return enc.rumorHeroId && enc.rumorAt ? e.foretold(heroName(enc.rumorHeroId), place(enc.rumorAt)) : e.rested
    default: return e.ignored
  }
}

const GOOD_RESULTS = new Set(['joined', 'won', 'defended', 'helped', 'foretold'])
const BAD_RESULTS = new Set(['lost', 'robbed', 'refused'])

/*
  천도 v2 — 판의 끝. 통일·패망·시간 초과와 걸어온 길, 모인 별.
*/
'use client'

import { Trophy, FlagOff, Clock } from 'lucide-react'

import { useMemo } from 'react'
import { activeStars, PLAYER_ID, membersOf } from '@/lib/game/suikoden/query'
import { STAR_COUNT } from '@/lib/game/suikoden/stars'
import type { GameState } from '@/lib/game/suikoden/types'
import { useCheondo } from '../context'
import { num } from '../i18n'
import { GameButton, Heading, MusicSlot, Panel } from '../ui/Frame'
import { Portrait } from '../ui/HeroBits'
import { SceneBackdrop } from '../ui/Scene'
import { alpha, INK } from '../ui/theme'

export default function ResultScreen({ game, onTitle }: { game: GameState; onTitle: () => void }) {
  const { T, roster, locale, openHero } = useCheondo()
  const outcome = game.outcome!
  const lord = roster.byId.get(game.lordId)
  const f = game.factions[PLAYER_ID]
  const stars = useMemo(() => activeStars(game).map((id) => roster.byId.get(id)!).filter(Boolean), [game, roster])
  const members = f ? membersOf(game, PLAYER_ID).length : 0
  const title = outcome.kind === 'unified' ? T.result.unified : outcome.kind === 'mandate' ? T.result.mandate : outcome.kind === 'fallen' ? T.result.fallen : T.result.timeout
  const desc = outcome.kind === 'unified' ? T.result.unifiedDesc : outcome.kind === 'mandate' ? T.result.mandateDesc : outcome.kind === 'fallen' ? T.result.fallenDesc : T.result.timeoutDesc
  const win = outcome.kind === 'unified' || outcome.kind === 'mandate'
  const stats: [string, string][] = [
    [T.result.stats.turns, T.result.months(game.turn)],
    [T.result.stats.lands, num(locale, game.stats.maxTerritories)],
    [T.result.stats.won, num(locale, game.stats.battlesWon)],
    [T.result.stats.lost, num(locale, game.stats.battlesLost)],
    [T.result.stats.recruited, num(locale, game.stats.recruited)],
    [T.result.stats.stars, `${stars.length} / ${STAR_COUNT}`],
  ]
  return (
    <div className="absolute inset-0 overflow-y-auto" style={{ background: win ? `radial-gradient(ellipse at 50% 0%, ${alpha(INK.gold, 0.25)} 0%, transparent 60%)` : `radial-gradient(ellipse at 50% 0%, ${alpha(INK.seal, 0.14)} 0%, transparent 60%)` }}>
      <SceneBackdrop scene={win ? 'win' : outcome.kind === 'fallen' ? 'fallen' : 'timeout'} shade="linear-gradient(180deg, rgba(5,5,6,0.45) 0%, rgba(5,5,6,0.7) 45%, rgba(5,5,6,0.92) 100%)" />
      <MusicSlot className="absolute right-3 top-3 z-10" />
      <div className="relative mx-auto flex max-w-4xl flex-col items-center gap-4 px-4 py-6 sm:gap-6 sm:py-10">
        <span className="cheondo-stamp grid size-20 place-items-center rounded-panel sm:size-24" style={{ background: win ? INK.seal : INK.raised, color: win ? INK.text : INK.sub }}>{win ? <Trophy size={40} aria-hidden /> : outcome.kind === 'fallen' ? <FlagOff size={40} aria-hidden /> : <Clock size={40} aria-hidden />}</span>
        <h1 className="text-4xl font-bold" style={{ color: win ? INK.goldBright : INK.text }}>{title}</h1>
        <p className="break-keep text-center text-base text-cd-sub">{desc}</p>
        {lord && (
          <div className="flex items-center gap-3">
            <Portrait hero={lord} size={72} ring />
            <div>
              <p className="text-lg font-bold text-cd-text">{T.faction(lord.name)}</p>
              <p className="text-sm text-cd-sub">{T.hud.officers} {members}</p>
            </div>
          </div>
        )}
        <Panel className="grid w-full grid-cols-2 gap-px sm:grid-cols-3">
          {stats.map(([label, value]) => (
            <div key={label} className="flex flex-col items-center gap-1 p-3 sm:p-4">
              <span className="text-xs text-cd-sub">{label}</span>
              <span className="text-xl font-bold tabular-nums text-cd-text">{value}</span>
            </div>
          ))}
        </Panel>
        {/* 다음 할 일은 첫 화면 안에 — 별 명단은 그 아래로 내려 본다 */}
        <GameButton variant="primary" size="lg" onClick={onTitle} autoFocus>{T.result.again}</GameButton>
        {stars.length > 0 && (
          <div className="w-full">
            <Heading className="mb-2 justify-center">{T.roster.title}</Heading>
            <div className="flex flex-wrap justify-center gap-1.5">
              {stars.slice(0, STAR_COUNT).map((h) => (
                <button key={h.id} type="button" onClick={() => openHero(h.id)} title={h.name} aria-label={h.name} className="rounded-control hover:brightness-125"><Portrait hero={h} size={44} /></button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

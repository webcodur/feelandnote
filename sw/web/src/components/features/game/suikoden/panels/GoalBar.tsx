/*
  천도 — 지금 무엇을 향해 가는지 한 줄로. 별 모으기와 천명, 천명이 내린 뒤에는 패자와의 결전.
*/
'use client'

import { Crown, Star, Swords } from 'lucide-react'
import { DIFFICULTY, STAR_TIERS } from '@/lib/game/suikoden/constants'
import type { TerritoryId } from '@/lib/game/suikoden/map'
import { activeStars, PLAYER_ID, rivalCapital, turnLimit } from '@/lib/game/suikoden/query'
import { STAR_COUNT } from '@/lib/game/suikoden/stars'
import type { GameState } from '@/lib/game/suikoden/types'
import { makeNames, useCheondo } from '../context'

const BOX = 'relative flex h-9 min-w-0 items-center gap-1.5 overflow-hidden rounded-control border bg-cd-bg/90 px-3 text-sm font-medium text-cd-text hover:border-cd-gold-bright hover:bg-cd-raised hover:text-cd-gold-bright pointer-coarse:h-11'

/** 칸 아랫변에 깔리는 진행 줄 */
function Progress({ rate }: { rate: number }) {
  return <span aria-hidden className="absolute bottom-0 left-0 h-0.5 bg-cd-gold" style={{ width: `${Math.min(1, rate) * 100}%` }} />
}

export default function GoalBar({ game, onStars, onRival, className }: { game: GameState; onStars: () => void; onRival?: (at: TerritoryId) => void; className?: string }) {
  const { T, roster, locale } = useCheondo()
  const names = makeNames(roster, locale, T, game)
  const stars = activeStars(game).length
  const tier = STAR_TIERS.find((t) => stars < t.need)?.need ?? STAR_COUNT
  const capital = rivalCapital(game)
  const fame = game.factions[PLAYER_ID]?.fame ?? game.wander?.fame ?? 0
  const need = DIFFICULTY[game.difficulty].mandateFame
  return (
    <div className={`flex max-w-[calc(100%-1rem)] flex-wrap gap-1.5 ${className ?? ''}`}>
      <button type="button" onClick={onStars} className={`${BOX} border-cd-line`} title={T.stars.open}>
        <Star size={14} className="shrink-0 text-cd-gold" aria-hidden />{T.goal.stars(stars, tier)}
        <Progress rate={stars / tier} />
      </button>
      {capital && game.mandate ? (
        <button type="button" onClick={() => onRival?.(capital)} className={`${BOX} max-w-full border-cd-seal`} title={T.stars.locate}>
          <Swords size={14} className="shrink-0 text-cd-seal-bright" aria-hidden />
          <span className="truncate">{T.goal.rival(names.faction(game.mandate.rivalId), names.territory(capital))}</span>
          <span className="shrink-0 text-cd-sub">{T.goal.left(turnLimit(game) - game.turn)}</span>
        </button>
      ) : (
        <button type="button" onClick={onStars} className={`${BOX} border-cd-line`} title={T.goal.mandateHint}>
          <Crown size={14} className="shrink-0 text-cd-gold" aria-hidden />{T.goal.mandate(fame, need)}
          <Progress rate={fame / need} />
        </button>
      )}
    </div>
  )
}

/*
  천도 v2 — 일기토. 두 장수가 마주 서서 공격·방어·필살 가운데 하나를 고른다.
  상대가 내뱉는 말에 다음 수가 비친다(열에 일곱은 참말이다).
*/
'use client'

import { useEffect, useRef, useState } from 'react'
import { Shield, Swords, Zap } from 'lucide-react'
import type { BattleState, DuelMove } from '@/lib/game/suikoden/types'
import { unitById } from '@/lib/game/suikoden/battle'
import { useCheondo } from '../context'
import { GameButton, Kbd, Meter } from '../ui/Frame'
import { Portrait } from '../ui/HeroBits'
import { useLayer } from '../ui/layers'
import { SceneBackdrop } from '../ui/Scene'
import { INK } from '../ui/theme'

interface DuelOverlayProps {
  battle: BattleState
  nameOf: (id: string) => string
  onMove: (move: DuelMove) => void
  onRefuse: () => void
  onClose: () => void
}

const MOVES: DuelMove[] = ['attack', 'guard', 'desperate']
const MOVE_ICON: Record<DuelMove, React.ReactNode> = {
  attack: <Swords size={20} />,
  guard: <Shield size={20} />,
  desperate: <Zap size={20} />,
}

export default function DuelOverlay({ battle, nameOf, onMove, onRefuse }: DuelOverlayProps) {
  const { T, roster, sfx } = useCheondo()
  const duel = battle.duel!
  const [accepted, setAccepted] = useState(duel.player !== 'b' || duel.rounds.length > 0)
  const mine = duel.player === 'b' ? duel.b : duel.a
  const theirs = duel.player === 'b' ? duel.a : duel.b
  const left = duel.player ? mine : duel.a
  const right = duel.player ? theirs : duel.b
  const hp = (id: string) => (id === duel.a ? [duel.hpA, duel.maxA] : [duel.hpB, duel.maxB])
  const last = duel.rounds[duel.rounds.length - 1]
  const hintLines = T.duel.hints[duel.hint]
  const hintText = hintLines[duel.rounds.length % hintLines.length]
  const playerTurn = !!duel.player && !duel.done && accepted
  const incoming = duel.player === 'b' && !accepted
  const leftUnit = unitById(battle, left)
  const rightUnit = unitById(battle, right)

  const move = (m: DuelMove) => { sfx('clang'); onMove(m) }
  const boxRef = useRef<HTMLDivElement>(null)
  useLayer(true, boxRef)
  // 단축키 1·2·3
  useEffect(() => {
    if (!playerTurn) return
    const onKey = (e: KeyboardEvent) => {
      const m = MOVES[Number(e.key) - 1]
      if (!m || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      e.preventDefault()
      move(m)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div ref={boxRef} tabIndex={-1} data-layer aria-modal="true" className="absolute inset-0 z-40 flex flex-col items-center gap-3 overflow-y-auto p-4 outline-none sm:gap-4 [&>*:not(:first-child)]:relative [&>:last-child]:mb-auto [&>:nth-child(2)]:mt-auto" style={{ background: 'radial-gradient(ellipse at center, rgba(40,14,8,0.94) 0%, rgba(4,4,6,0.97) 70%)' }} role="dialog" aria-label={T.duel.title}>
      <SceneBackdrop scene="duel" shade="radial-gradient(ellipse at 50% 60%, rgba(8,4,4,0.55) 0%, rgba(4,4,6,0.88) 75%)" />
      <p className="cheondo-stamp text-3xl font-bold tracking-tight sm:text-5xl" style={{ color: INK.sealBright }}>{T.duel.title}</p>
      <div className="flex w-full max-w-5xl items-center justify-between gap-3">
        {[left, right].map((id, i) => {
          const [cur, max] = hp(id)
          const hero = roster.byId.get(id) ?? null
          const u = i === 0 ? leftUnit : rightUnit
          const hitThisRound = last && ((id === duel.a && last.dmgA > 0) || (id === duel.b && last.dmgB > 0))
          return (
            <div key={id} className={`flex w-[44%] flex-col items-center gap-2 ${i === 1 ? 'items-center' : ''}`}>
              {/* 두 얼굴은 화면 높이에 맞춰 크게 — 맞은 쪽이 흔들리고 붉게 번쩍인다 */}
              <div key={`${id}-${duel.rounds.length}`} className={`relative aspect-square w-[min(100%,38dvh)] ${hitThisRound ? 'cheondo-shake' : ''}`} style={{ boxShadow: `0 0 0 2px ${i === 0 && duel.player ? INK.jade : INK.sealBright}, 0 12px 40px rgba(0,0,0,0.7)`, borderRadius: 8 }}>
                <Portrait hero={hero} size={340} fluid priority className="h-full w-full" />
                {hitThisRound && <span aria-hidden className="cheondo-flash pointer-events-none absolute inset-0 rounded-control bg-cd-seal" />}
                {hitThisRound && <span className="cheondo-float pointer-events-none absolute left-1/2 top-1/3 text-4xl font-black tabular-nums text-cd-text [text-shadow:0_0_8px_#000,0_2px_0_#000]">−{Math.round(id === duel.a ? last.dmgA : last.dmgB)}</span>}
              </div>
              <p className="relative z-10 mt-1 text-center text-lg font-bold text-cd-text sm:text-xl">{nameOf(id)}</p>
              <p className="text-xs text-cd-sub">{T.abilities.martial} {u?.stats.martial ?? 0}</p>
              <Meter value={cur} max={max} color={i === 0 && duel.player ? INK.jade : INK.sealBright} height={8} />
              <p className="text-sm font-medium tabular-nums text-cd-text">{Math.round(cur)} / {max}</p>
            </div>
          )
        })}
      </div>

      {last && (
        <p className="text-base font-semibold text-cd-text">
          {T.duel.round(duel.rounds.length)} · {T.duel.moves[duel.player === 'b' ? last.b : last.a]} vs {T.duel.moves[duel.player === 'b' ? last.a : last.b]}
        </p>
      )}

      {duel.done ? (
        <p className="cheondo-rise text-xl font-bold text-cd-gold-bright">{duel.winner ? T.duel.win(nameOf(duel.winner)) : T.duel.draw}</p>
      ) : incoming ? (
        <div className="flex flex-col items-center gap-3">
          <p className="text-base font-bold text-cd-text">{T.duel.incoming(nameOf(duel.a))}</p>
          <div className="flex gap-2">
            <GameButton variant="quiet" onClick={onRefuse}>{T.duel.refuse}</GameButton>
            <GameButton autoFocus variant="danger" onClick={() => { sfx('clang'); setAccepted(true) }}><Swords size={18} aria-hidden />{T.duel.accept}</GameButton>
          </div>
        </div>
      ) : playerTurn ? (
        <div className="flex flex-col items-center gap-3">
          <div className="relative rounded-card border border-cd-seal bg-cd-bg px-5 py-3 text-center">
            <p className="text-xs font-medium text-cd-seal-bright">{nameOf(theirs)}</p>
            <p className="text-lg font-bold text-cd-text">「{hintText}」</p>
          </div>
          <p className="max-w-xl text-center text-sm leading-snug text-cd-sub">{T.duel.read}<br />{T.duel.rule}</p>
          <div className="flex gap-2">
            {MOVES.map((m, i) => (
              <button
                key={m}
                type="button"
                onClick={() => move(m)}
                className="relative flex h-16 w-26 flex-col items-center justify-center gap-1 rounded-control border border-cd-line-strong bg-cd-panel text-sm font-semibold text-cd-text hover:border-cd-gold-bright hover:bg-cd-gold/25 hover:text-cd-gold-bright sm:w-32"
              >
                <span className="text-cd-gold" aria-hidden>{MOVE_ICON[m]}</span>{T.duel.moves[m]}<Kbd className="absolute right-1.5 top-1.5">{i + 1}</Kbd>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <p className="text-sm text-cd-sub">{T.duel.challenge(nameOf(duel.a), nameOf(duel.b))}</p>
      )}
    </div>
  )
}

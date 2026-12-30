/*
  천도 v2 — 기록: 한 달 결산 쪽지와 전체 연대기
*/
'use client'

import { useMemo } from 'react'
import { X } from 'lucide-react'
import { calendarOf } from '@/lib/game/suikoden/constants'
import type { GameState, LogEntry } from '@/lib/game/suikoden/types'
import { makeNames, useCheondo } from '../context'
import { formatLog, num } from '../i18n'
import { IconButton, Panel, PanelBody, PanelTitle } from '../ui/Frame'
import { Modal } from '../ui/Overlay'
import { INK } from '../ui/theme'

const BAD = new Set(['conquer', 'defected', 'unpaid', 'starving', 'food_bought', 'drought', 'flood', 'plague', 'locusts', 'threat', 'invaded', 'captured_turned', 'exile', 'treaty_broken', 'subdue_fail', 'persuade_fail'])
const GOOD = new Set(['conquer_neutral', 'recruit_ok', 'visitor_joined', 'prisoner_joined', 'prisoner_rescued', 'alliance_ok', 'ceasefire_ok', 'surrender_ok', 'fame_rank', 'stars', 'star_joined', 'mandate', 'bumper', 'festival', 'harvest', 'build_done', 'subdue_ok', 'repelled', 'raise', 'volunteers', 'wander_joined'])

function toneOf(e: LogEntry): string {
  if (BAD.has(e.code)) return INK.sealBright
  if (GOOD.has(e.code)) return INK.jade
  return INK.sub
}

/** 달을 넘긴 직후 잠깐 보이는 결산 */
export function TurnReportCard({ game, onClose }: { game: GameState; onClose: () => void }) {
  const { T, roster, locale } = useCheondo()
  const names = useMemo(() => makeNames(roster, locale, T, game), [roster, locale, T, game])
  const r = game.report
  if (!r) return null
  const { year, month } = calendarOf(r.turn)
  const net = { gold: r.income.gold - r.expense.gold, food: r.income.food - r.expense.food }
  const entries = r.entries.slice(-6)
  return (
    <Panel className="w-[min(92vw,340px)] cheondo-rise">
      <div className="flex items-center gap-2 border-b px-3 py-2 border-cd-line">
        <span className="flex-1 text-sm font-bold text-cd-text">{T.report.title(T.date(year, month))}</span>
        <IconButton dense label={T.close} onClick={onClose} className="-mr-2"><X size={16} /></IconButton>
      </div>
      <div className="flex flex-col gap-2 p-3">
        {game.playerFaction && (
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-control border border-cd-hair bg-white/[0.025] px-2.5 py-1.5">
              <span className="text-cd-sub">{T.hud.gold}</span>
              <p className="font-bold tabular-nums" style={{ color: net.gold >= 0 ? INK.jade : INK.sealBright }}>{net.gold >= 0 ? '+' : ''}{num(locale, net.gold)}</p>
            </div>
            <div className="rounded-control border border-cd-hair bg-white/[0.025] px-2.5 py-1.5">
              <span className="text-cd-sub">{T.hud.food}</span>
              <p className="font-bold tabular-nums" style={{ color: net.food >= 0 ? INK.jade : INK.sealBright }}>{net.food >= 0 ? '+' : ''}{num(locale, net.food)}</p>
            </div>
          </div>
        )}
        {entries.length === 0 ? (
          <p className="text-sm text-cd-sub">{T.report.quiet}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {entries.map((e, i) => (
              <li key={i} className="flex gap-2 text-sm leading-snug">
                <span aria-hidden className="mt-[7px] size-1.5 shrink-0 rounded-full" style={{ background: toneOf(e) }} />
                <span className="text-cd-text">{formatLog(locale, e, names)}</span>
              </li>
            ))}
            {r.entries.length > entries.length && <li className="text-xs text-cd-sub">{T.report.more(r.entries.length - entries.length)}</li>}
          </ul>
        )}
      </div>
    </Panel>
  )
}

export function ChronicleModal({ open, game, onClose }: { open: boolean; game: GameState; onClose: () => void }) {
  const { T, roster, locale } = useCheondo()
  const names = useMemo(() => makeNames(roster, locale, T, game), [roster, locale, T, game])
  const groups = useMemo(() => {
    const byTurn = new Map<number, LogEntry[]>()
    for (const e of game.log.slice().reverse()) {
      if (!byTurn.has(e.turn)) byTurn.set(e.turn, [])
      byTurn.get(e.turn)!.push(e)
    }
    return [...byTurn.entries()]
  }, [game.log])
  return (
    <Modal open={open} onClose={onClose} width={640} label={T.hud.chronicle}>
      <PanelTitle title={T.hud.chronicle} />
      <PanelBody>
        {groups.map(([turn, entries]) => {
          const { year, month } = calendarOf(turn)
          return (
            <section key={turn}>
              <h3 className="sticky -top-4 z-10 -mx-1 mb-1 bg-cd-panel px-1 py-1.5 text-xs font-semibold text-cd-gold sm:-top-5">{T.date(year, month)}</h3>
              <ul className="flex flex-col gap-1">
                {entries.map((e, i) => (
                  <li key={i} className="flex gap-2 text-sm leading-snug">
                    <span aria-hidden className="mt-[7px] size-1.5 shrink-0 rounded-full" style={{ background: toneOf(e) }} />
                    <span style={{ color: e.mine ? INK.text : INK.sub }}>{formatLog(locale, e, names)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </PanelBody>
    </Modal>
  )
}

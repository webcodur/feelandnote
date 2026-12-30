/*
  천도 v2 — 윗줄: 세력 도장, 날짜, 자원, 메뉴 버튼. 고전 전략게임의 상단 정보줄을 얇게.
*/
'use client'

import type { ReactNode } from 'react'
import { Coins, Flag, Menu, ScrollText, Star, Users, Wheat, Handshake, BookOpen } from 'lucide-react'
import { calendarOf } from '@/lib/game/suikoden/constants'
import { fameRank, membersOf, territoriesOf, turnLimit } from '@/lib/game/suikoden/query'
import type { FoodOutlook } from '@/lib/game/suikoden/economy'
import type { GameState } from '@/lib/game/suikoden/types'
import { useCheondo } from '../context'
import { num } from '../i18n'
import { Kbd, MusicSlot, Seal } from '../ui/Frame'
import { INK } from '../ui/theme'

interface TopBarProps {
  game: GameState
  onRoster?: () => void
  onDiplomacy?: () => void
  onChronicle?: () => void
  onMenu: () => void
  netGold?: number
  netFood?: number
  /** 한 해 평균으로 본 군량 형편 — 금으로 사들여 버티는지, 병사가 흩어지기까지 몇 달인지 */
  food?: FoodOutlook | null
}

function Resource({ icon, label, value, delta, title, className }: { icon: ReactNode; label: string; value: string; delta?: number; title?: string; className?: string }) {
  return (
    <div className={`flex shrink-0 items-center gap-1.5 px-1.5 sm:px-2 ${className ?? ''}`} title={title ?? label}>
      <span style={{ color: INK.gold }} aria-hidden>{icon}</span>
      <span className="sr-only">{label}</span>
      {/* 휴대폰은 폭이 모자라 이달 증감을 값 아래 둘째 줄로 내린다 */}
      <span className="flex flex-col leading-none sm:flex-row sm:items-baseline sm:gap-1.5">
        <span className="text-sm font-semibold tabular-nums text-cd-text">{value}</span>
        {delta !== undefined && delta !== 0 && (
          <span className="text-xs font-medium tabular-nums max-sm:mt-0.5" style={{ color: delta > 0 ? INK.jade : INK.sealBright }}>{delta > 0 ? '+' : ''}{delta}</span>
        )}
      </span>
    </div>
  )
}

function BarButton({ icon, label, hotkey, onClick }: { icon: ReactNode; label: string; hotkey?: string; onClick?: () => void }) {
  if (!onClick) return null
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-control px-2 text-sm font-medium text-cd-sub hover:bg-white/[0.08] hover:text-cd-gold-bright"
      aria-label={label}
      title={hotkey ? `${label} (${hotkey})` : label}
    >
      {icon}
      <span className="hidden lg:inline">{label}</span>
      {hotkey && <span className="hidden xl:inline"><Kbd>{hotkey}</Kbd></span>}
    </button>
  )
}

export default function TopBar({ game, onRoster, onDiplomacy, onChronicle, onMenu, netGold, netFood, food }: TopBarProps) {
  const { T, roster, locale } = useCheondo()
  const lord = roster.byId.get(game.lordId)
  const { year, month, season } = calendarOf(game.turn)
  const f = game.playerFaction ? game.factions[game.playerFaction] : null
  const left = turnLimit(game) - game.turn
  const lands = f ? territoriesOf(game, f.id).length : 0
  const members = f ? membersOf(game, f.id).length : (game.wander?.party.length ?? 0) + 1
  const fame = f ? f.fame : game.wander?.fame ?? 0
  const gold = f ? f.gold : game.wander?.gold ?? 0
  return (
    <header className="relative z-10 flex h-14 shrink-0 items-center gap-2 border-b border-cd-line bg-cd-bg px-2 sm:px-3">
      <div className="flex min-w-0 shrink-0 items-center gap-2">
        {/* 아주 좁은 휴대폰(380px 미만)은 도장까지 접어 자원과 버튼을 한 줄에 지킨다 */}
        <Seal color={f?.color ?? INK.goldDim} text={lord?.name ?? '?'} size={28} className="max-[380px]:hidden" />
        {/* 좁은 화면에서는 도장만 두고 자원 칸에 자리를 내준다 */}
        <div className="hidden min-w-0 leading-tight sm:block">
          <p className="truncate text-sm font-bold text-cd-text">{f ? T.faction(lord?.name ?? '') : `${lord?.name ?? ''} · ${T.hud.wander}`}</p>
          <p className="truncate text-xs font-semibold text-cd-gold">{T.fameRanks[fameRank(fame)]}</p>
        </div>
      </div>
      <div className="mx-1 hidden h-6 w-px bg-white/10 sm:block" />
      {/* 휴대폰은 자원 칸에 자리를 내주려고 날짜와 남은 세월을 두 줄로 쌓는다 */}
      <div className="flex min-w-0 items-baseline gap-2 max-sm:flex-col max-sm:gap-0 max-sm:leading-tight">
        <span className="shrink-0 whitespace-nowrap text-sm font-semibold text-cd-text">{T.date(year, month)}</span>
        <span className="shrink-0 text-xs font-semibold max-sm:hidden text-cd-sub">{T.seasons[season]}</span>
        <span className="truncate text-xs text-cd-sub max-sm:max-w-full">{T.hud.limit(left)}</span>
      </div>
      {/* 군량 경고까지 붙어 폭이 모자라면 자원 칸만 옆으로 밀어 보고, 오른쪽 버튼 줄은 제자리를 지킨다.
          세력을 세운 뒤 태블릿(1024px 미만)은 금·군량·경고만 — 명성·무장·영토까지 두면 768px에서 숫자가 잘렸다 */}
      <div className="scrollbar-hide ml-auto flex min-w-0 items-center overflow-x-auto">

        <Resource icon={<Coins size={14} />} label={T.hud.gold} value={num(locale, gold)} delta={netGold} />
        {f && <Resource icon={<Wheat size={14} />} label={T.hud.food} value={num(locale, f.food)} delta={netFood} />}
        {/* 태블릿 이하(1024px 미만)는 짧은 꼴(「3달치」「매입 38」)로 — 긴 설명은 넓은 화면과 title에. 768px에서 긴 꼴이 잘렸다 */}
        {f && food?.kind === 'danger' && food.months <= 6 && (
          <span
            role="status"
            title={T.hud.foodWarn}
            className="mr-1 shrink-0 whitespace-nowrap rounded-control border px-1.5 py-0.5 text-xs font-medium border-cd-seal/70 bg-cd-seal/20 text-cd-seal-text"

          >
            <span className="max-lg:hidden">{T.hud.foodLeft(food.months)}</span>
            <span className="lg:hidden">{T.hud.foodLeftShort(food.months)}</span>
          </span>
        )}
        {f && food?.kind === 'buying' && (
          <span
            title={T.hud.foodBuyingWarn}
            className="mr-1 shrink-0 whitespace-nowrap rounded-control border px-1.5 py-0.5 text-xs font-medium border-cd-line-strong bg-cd-gold/15 text-cd-gold-bright"

          >
            <span className="max-lg:hidden">{T.hud.foodBuying(num(locale, food.goldPerMonth))}</span>
            <span className="lg:hidden">{T.hud.foodBuyingShort(num(locale, food.goldPerMonth))}</span>
          </span>
        )}
        <Resource icon={<Star size={14} />} label={T.hud.fame} value={num(locale, fame)} className={f ? 'max-lg:hidden' : 'max-sm:hidden'} />
        <Resource icon={<Users size={14} />} label={T.hud.officers} value={num(locale, members)} className={f ? 'max-lg:hidden' : 'max-md:hidden'} />
        {f && <Resource icon={<Flag size={14} />} label={T.hud.lands} value={num(locale, lands)} className="max-lg:hidden" />}
      </div>
      <div className="mx-1 hidden h-6 w-px bg-white/10 md:block" />
      <nav className="flex shrink-0 items-center">
        <BarButton icon={<BookOpen size={18} />} label={T.hud.roster} hotkey="R" onClick={onRoster} />
        <BarButton icon={<Handshake size={18} />} label={T.hud.diplomacy} hotkey="D" onClick={onDiplomacy} />
        <BarButton icon={<ScrollText size={18} />} label={T.hud.chronicle} hotkey="L" onClick={onChronicle} />
        <MusicSlot />
        <BarButton icon={<Menu size={18} />} label={T.menu} hotkey="Esc" onClick={onMenu} />
      </nav>
    </header>
  )
}

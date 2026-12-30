/*
  천도 — 공용 조작 부품. 크기·모서리·반응을 여기서만 정한다.
  - 크기: 손가락으로 쓰는 기기는 모두 44px(size-11) 이상, 마우스를 쓰는 넓은 화면만 촘촘하게 36px까지 줄인다.
  - 반응: hover는 색이 즉시, 누름은 styles.ts의 공통 규칙이 즉시 어둡게 한다. 포커스 표시도 거기서 한 벌로 준다.
  - 막힌 명령은 죽은 버튼으로 두지 않는다. blocked에 까닭을 넘기면 흐리게 보이되 누르면 까닭을 알려 준다.
*/
'use client'

import { useContext, type ButtonHTMLAttributes, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { ChevronDown, Search, X } from 'lucide-react'
import { setGameMusicTabSlot } from '@/components/layout/musicPlayerSlots'
import { useMouseDragScroll } from '@/hooks/useMouseDragScroll'
import { cn } from '@/lib/utils'
import { CheondoContext } from '../context'
import { INK } from './theme'

interface PanelProps {
  children: ReactNode
  className?: string
  style?: CSSProperties
  as?: 'div' | 'section' | 'aside'
}

export function Panel({ children, className, style, as = 'div' }: PanelProps) {
  const Tag = as
  return (
    <Tag className={cn('relative rounded-panel border border-cd-line bg-cd-panel shadow-[0_20px_50px_-20px_rgba(0,0,0,0.9)]', className)} style={style}>
      {children}
    </Tag>
  )
}

type Variant = 'primary' | 'ghost' | 'danger' | 'quiet' | 'jade'

const VARIANT: Record<Variant, string> = {
  primary: 'border-cd-gold bg-cd-gold text-cd-ink enabled:not-aria-disabled:hover:border-cd-gold-bright enabled:not-aria-disabled:hover:bg-cd-gold-bright',
  ghost: 'border-cd-line bg-white/[0.04] text-cd-text enabled:not-aria-disabled:hover:border-cd-gold enabled:not-aria-disabled:hover:bg-cd-gold/10 enabled:not-aria-disabled:hover:text-cd-gold-bright',
  danger: 'border-cd-seal/70 bg-cd-seal/20 text-cd-seal-text enabled:not-aria-disabled:hover:border-cd-seal-bright enabled:not-aria-disabled:hover:bg-cd-seal/40',
  quiet: 'border-transparent bg-transparent text-cd-sub enabled:not-aria-disabled:hover:bg-white/[0.06] enabled:not-aria-disabled:hover:text-cd-gold-bright',
  jade: 'border-cd-jade/60 bg-cd-jade/15 text-cd-jade-text enabled:not-aria-disabled:hover:border-cd-jade enabled:not-aria-disabled:hover:bg-cd-jade/30',
}

const SIZE = {
  sm: 'h-9 px-3 text-sm pointer-coarse:h-11',
  md: 'h-11 px-4 text-sm',
  lg: 'h-12 px-6 text-base',
}

/** 막힌 조작을 눌렀을 때 — 할 일을 하지 않고 까닭을 알린다 */
function useBlocked(blocked: string | null | undefined, onClick?: (e: MouseEvent<HTMLButtonElement>) => void) {
  const ctx = useContext(CheondoContext)
  return {
    'aria-disabled': blocked ? true : undefined,
    onClick: blocked ? () => { ctx?.sfx('lose'); ctx?.toast(blocked, 'bad') } : onClick,
  }
}

interface GameButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: keyof typeof SIZE
  /** 지금 누를 수 없는 까닭. 있으면 흐리게 보이고, 누르면 이 말을 띄운다 */
  blocked?: string | null
}

export function GameButton({ variant = 'ghost', size = 'md', className, children, blocked, onClick, title, ...rest }: GameButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      {...useBlocked(blocked, onClick)}
      title={blocked ?? title}
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-control border font-medium',
        'disabled:cursor-not-allowed disabled:opacity-45 aria-disabled:cursor-not-allowed aria-disabled:opacity-45',
        SIZE[size],
        VARIANT[variant],
        className,
      )}
    >
      {children}
    </button>
  )
}

/** 그림만 있는 버튼. 이름은 화면 읽기와 풍선말이 쓴다 */
export function IconButton({ label, className, children, dense, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; /** 마우스를 쓰는 화면에서 36px로 줄인다 */ dense?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...rest}
      className={cn('grid shrink-0 place-items-center rounded-control text-cd-sub hover:bg-white/[0.08] hover:text-cd-gold-bright', dense ? 'size-9 pointer-coarse:size-11' : 'size-11', className)}
    >
      {children}
    </button>
  )
}

/** 명령 칸 — 그림과 이름을 세로로. 영토 명령판이 쓴다 */
export function CommandTile({ icon, label, onClick, blocked, title, danger }: { icon: ReactNode; label: string; onClick: () => void; blocked?: string | null; title?: string; danger?: boolean }) {
  return (
    <button
      type="button"
      {...useBlocked(blocked, onClick)}
      title={blocked ? `${label} — ${blocked}` : title}
      className={cn(
        'group flex h-15 min-w-0 flex-col items-center justify-center gap-1 rounded-control border px-1 text-sm font-medium aria-disabled:cursor-not-allowed aria-disabled:opacity-40',
        danger
          ? 'border-cd-seal/50 bg-cd-seal/15 text-cd-seal-text not-aria-disabled:hover:border-cd-seal-bright not-aria-disabled:hover:bg-cd-seal/35'
          : 'border-cd-hair bg-white/[0.035] text-cd-text not-aria-disabled:hover:border-cd-gold not-aria-disabled:hover:bg-cd-gold/10 not-aria-disabled:hover:text-cd-gold-bright',
      )}
    >
      <span className={danger ? 'text-cd-seal-bright' : 'text-cd-gold'} aria-hidden>{icon}</span>
      <span className="max-w-full truncate">{label}</span>
    </button>
  )
}

/** 판 제목 줄. 창에서는 오른쪽 위 닫기 버튼 자리를 비워 둔다 */
export function PanelTitle({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return (
    <div className="flex min-h-14 shrink-0 items-center gap-3 border-b border-cd-line py-2 pl-4 pr-14 sm:pl-5">
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-base font-bold text-cd-text">{title}</h2>
        {sub && <p className="truncate text-xs text-cd-sub">{sub}</p>}
      </div>
      {right}
    </div>
  )
}

/** 창 안쪽 — 넘치면 여기만 스크롤한다 */
export function PanelBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain p-4 sm:p-5', className)}>{children}</div>
}

/** 창 아랫줄 — 내용이 길어도 결정 버튼은 늘 보인다. 휴대폰은 버튼이 폭을 나눠 갖는다 */
export function PanelFoot({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-cd-line bg-black/25 px-4 py-3 max-sm:[&>button]:flex-1 sm:px-5', className)}>{children}</div>
}

/** 구획 이름. 오른쪽에 수치나 작은 조작을 둔다 */
export function Heading({ children, right, className }: { children: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex min-h-5 items-center justify-between gap-2', className)}>
      <h3 className="text-xs font-semibold text-cd-gold">{children}</h3>
      {right}
    </div>
  )
}

/** 가로 막대 — 값/최대 */
export function Meter({ value, max, color = INK.gold, className, height = 6 }: { value: number; max: number; color?: string; className?: string; height?: number }) {
  const rate = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0
  return (
    <div className={cn('relative w-full overflow-hidden rounded-full bg-white/[0.09]', className)} style={{ height }}>
      <div className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-300 ease-out" style={{ width: `${rate * 100}%`, background: color }} />
    </div>
  )
}

/** 인주 도장 — 세력 표지 */
export function Seal({ color, text, size = 28, className }: { color: string; text: string; size?: number; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn('inline-grid shrink-0 place-items-center rounded-control font-bold leading-none text-cd-ink', className)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.5), background: color, boxShadow: 'inset 0 0 0 2px rgba(0,0,0,0.22)' }}
    >
      {text.slice(0, 1)}
    </span>
  )
}

/** 단축키 표지. 자판이 없는 기기에서는 숨는다 */
export function Kbd({ children, onLight, className }: { children: ReactNode; onLight?: boolean; className?: string }) {
  return (
    <kbd className={cn('inline-grid h-5 min-w-5 place-items-center rounded-[4px] border px-1 font-sans text-xs font-medium leading-none pointer-coarse:hidden', onLight ? 'border-cd-ink/35 text-cd-ink' : 'border-white/20 text-cd-sub', className)}>
      {children}
    </kbd>
  )
}

/** 고르는 칩 */
export function Chip({ active, onClick, children, className, title }: { active?: boolean; onClick?: () => void; children: ReactNode; className?: string; title?: string }) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'inline-flex h-8 shrink-0 snap-start items-center gap-1 whitespace-nowrap rounded-full border px-3 text-sm font-medium pointer-coarse:h-11 pointer-coarse:px-4',
        active
          ? 'border-cd-gold bg-cd-gold/20 text-cd-gold-bright hover:bg-cd-gold/30'
          : 'border-cd-hair bg-white/[0.035] text-cd-sub hover:border-cd-gold/70 hover:text-cd-text',
        className,
      )}
    >
      {children}
    </button>
  )
}

/** 하나만 고르는 묶음 — 난이도·보기 전환. 좌우 화살표로도 옮긴다 */
export function Segmented<K extends string>({ options, value, onChange, label, className }: { options: { key: K; label: ReactNode; title?: string }[]; value: K; onChange: (key: K) => void; label: string; className?: string }) {
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const i = (options.findIndex((o) => o.key === value) + step + options.length) % options.length
    onChange(options[i].key)
    e.currentTarget.querySelectorAll<HTMLButtonElement>('button')[i]?.focus()
  }
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={onKey} className={cn('flex shrink-0 gap-0.5 rounded-control border border-cd-hair bg-black/30 p-0.5', className)}>
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          role="radio"
          aria-checked={value === o.key}
          tabIndex={value === o.key ? 0 : -1}
          title={o.title}
          onClick={() => onChange(o.key)}
          className={cn('h-8 flex-1 whitespace-nowrap rounded-[4px] px-3 text-sm font-medium pointer-coarse:h-10', value === o.key ? 'bg-cd-gold text-cd-ink' : 'text-cd-sub hover:bg-white/[0.08] hover:text-cd-text')}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** 켜고 끄는 스위치 */
export function Toggle({ on, onChange, children, title, className }: { on: boolean; onChange: (on: boolean) => void; children: ReactNode; title?: string; className?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      title={title}
      onClick={() => onChange(!on)}
      className={cn('group -my-2 inline-flex h-9 items-center gap-2 rounded-control px-2 text-sm font-medium hover:bg-white/[0.06] pointer-coarse:h-11', on ? 'text-cd-jade' : 'text-cd-sub hover:text-cd-text', className)}
    >
      {children}
      <span aria-hidden className={cn('relative h-5 w-9 rounded-full border', on ? 'border-cd-jade bg-cd-jade/40' : 'border-white/25 bg-black/40 group-hover:border-white/50')}>
        <span className={cn('absolute left-0.5 top-0.5 size-3.5 rounded-full transition-transform duration-150', on ? 'translate-x-4 bg-cd-jade-text' : 'bg-cd-sub')} />
      </span>
    </button>
  )
}

/** 고르개 — 목록은 기기의 기본 창을 쓴다 */
export function SelectBox<K extends string>({ value, onChange, options, label, className }: { value: K; onChange: (v: K) => void; options: [K, string][]; label: string; className?: string }) {
  return (
    <span className={cn('relative inline-flex shrink-0', className)}>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as K)}
        aria-label={label}
        className="h-9 w-full cursor-pointer appearance-none rounded-control border border-cd-line bg-cd-panel pl-3 pr-8 text-sm font-medium text-cd-text hover:border-cd-gold pointer-coarse:h-11 pointer-coarse:text-base"
      >
        {options.map(([k, text]) => <option key={k} value={k}>{text}</option>)}
      </select>
      <ChevronDown size={16} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-cd-sub" aria-hidden />
    </span>
  )
}

/** 이름 찾기 칸 — 적은 말은 X로 한 번에 지운다 */
export function SearchBox({ value, onChange, placeholder, clearLabel, className }: { value: string; onChange: (v: string) => void; placeholder: string; clearLabel: string; className?: string }) {
  return (
    <label className={cn('flex h-9 items-center gap-2 rounded-control border border-cd-line bg-white/[0.04] pl-3 pr-1 focus-within:border-cd-gold-bright hover:border-cd-gold pointer-coarse:h-11', className)}>
      <Search size={16} className="shrink-0 text-cd-sub" aria-hidden />
      {/* 휴대폰은 16px보다 작은 입력 칸에 들어가면 화면을 저절로 키운다 */}
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        // Esc는 화면을 떠나기 전에 적던 말부터 지운다
        onKeyDown={(e) => { if (e.key === 'Escape' && value) { e.preventDefault(); e.stopPropagation(); onChange('') } }}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-full min-w-0 flex-1 bg-transparent text-sm text-cd-text outline-none placeholder:text-cd-mute pointer-coarse:text-base"
      />
      {value && <IconButton label={clearLabel} onClick={() => onChange('')} className="size-7 pointer-coarse:size-9"><X size={16} /></IconButton>}
    </label>
  )
}

/** 옆으로 밀어 보는 한 줄. 터치는 기본 스크롤, 마우스는 끌기 */
export function Rail({ children, className, label }: { children: ReactNode; className?: string; label?: string }) {
  const { ref, cursorClassName, dragProps } = useMouseDragScroll()
  return (
    <div ref={ref} {...dragProps} aria-label={label} className={cn('scrollbar-hide flex select-none items-center overflow-x-auto overscroll-x-contain pointer-coarse:snap-x', cursorClassName, className)}>
      {children}
    </div>
  )
}

/**
 * 사이트 음악 재생기 버튼이 들어올 헤더 칸. 칸이 없으면 버튼이 게임 화면 위에 떠서 내용을 가린다.
 * 한 화면에 하나만 둔다. 재생기가 없는 자리에서는 빈 칸이라 숨는다(empty).
 */
export function MusicSlot({ className }: { className?: string }) {
  return (
    <span
      ref={setGameMusicTabSlot}
      data-music-slot
      className={cn('grid size-11 shrink-0 place-items-center rounded-control text-cd-sub empty:hidden hover:bg-white/[0.08] hover:text-cd-gold-bright', className)}
    />
  )
}

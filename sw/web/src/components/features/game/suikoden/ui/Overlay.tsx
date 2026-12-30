/*
  천도 v2 — 겹쳐 뜨는 것들: 대화상자, 알림 줄, 창 가장자리 서랍
  대화상자·서랍은 공간이 열리는 전환이라 애니메이션을 쓴다.
*/
'use client'

import { useContext, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { MODAL_MAX_HEIGHT } from '@/components/ui/modalLayout'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { CheondoContext } from '../context'
import { IconButton, Panel } from './Frame'
import { useLayer } from './layers'

interface ModalProps {
  open: boolean
  onClose?: () => void
  children: ReactNode
  width?: number
  className?: string
  /** 바깥을 눌러도 닫히지 않게 */
  locked?: boolean
  label?: string
}

export function Modal({ open, onClose, children, width = 560, className, locked, label }: ModalProps) {
  const boxRef = useRef<HTMLDivElement>(null)
  // 명부를 받기 전에도 그려질 수 있어 useCheondo()처럼 던지지 않는 쪽으로 읽는다
  const closeLabel = useContext(CheondoContext)?.T.close
  useLayer(open, boxRef, locked ? undefined : onClose)
  if (!open) return null
  // 열릴 때의 연출은 CSS 키프레임(cheondo-modal-dim/box)이 맡는다 — 상태로 두 번 그리지 않는다
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={label}
      data-layer
      onMouseDown={(e) => { if (!locked && e.target === e.currentTarget) onClose?.() }}
      className="cheondo-modal-dim absolute inset-0 z-40 flex items-center justify-center p-3 sm:p-6"
    >
      <div
        ref={boxRef}
        tabIndex={-1}
        className={cn('cheondo-modal-box max-h-full w-full outline-none', className)}
        style={{ maxWidth: width, '--modal-max-height': MODAL_MAX_HEIGHT } as CSSProperties}
      >
        {/* 제목과 아랫줄은 붙박이고 PanelBody만 스크롤한다 */}
        <Panel className="flex flex-col overflow-hidden" style={{ maxHeight: MODAL_MAX_HEIGHT }}>
          {children}
          {onClose && !locked && <IconButton label={closeLabel ?? ''} onClick={onClose} className="absolute right-1.5 top-1.5 z-20 bg-cd-panel/80"><X size={18} /></IconButton>}
        </Panel>
      </div>
    </div>
  )
}

export interface Toast {
  id: number
  text: string
  tone: 'good' | 'bad' | 'info'
}

const TOAST_TONE: Record<Toast['tone'], { box: string; dot: string }> = {
  good: { box: 'border-cd-jade/60 text-cd-text', dot: 'bg-cd-jade' },
  bad: { box: 'border-cd-seal/70 text-cd-seal-text', dot: 'bg-cd-seal-bright' },
  info: { box: 'border-cd-line-strong text-cd-text', dot: 'bg-cd-gold' },
}

export function ToastStack({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="pointer-events-none absolute left-1/2 top-16 z-50 flex w-[min(92vw,420px)] -translate-x-1/2 flex-col items-center gap-2" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cn('cheondo-toast flex items-center gap-2.5 rounded-control border bg-cd-raised px-4 py-2.5 text-sm font-medium shadow-lg', TOAST_TONE[t.tone].box)}
        >
          <span aria-hidden className={cn('size-2 shrink-0 rounded-full', TOAST_TONE[t.tone].dot)} />
          {t.text}
        </div>
      ))}
    </div>
  )
}

/** 알림 줄 관리 */
export function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([])
  const seq = useRef(0)
  const push = (text: string, tone: Toast['tone'] = 'info') => {
    const id = ++seq.current
    setToasts((prev) => [...prev.filter((x) => x.text !== text).slice(-2), { id, text, tone }])
    window.setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), Math.min(5200, 2200 + text.length * 45))
  }
  return { toasts, push }
}

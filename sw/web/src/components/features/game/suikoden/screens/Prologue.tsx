/*
  천도 — 새 판을 여는 이야기 세 장. 아무 데나 누르거나 자판을 치면 다음 장으로 넘어간다.
*/
'use client'

import { useEffect, useRef, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { useCheondo } from '../context'
import { prologue, sceneSrc } from '../story'
import { GameButton } from '../ui/Frame'
import { useLayer } from '../ui/layers'
import { SceneBackdrop } from '../ui/Scene'

export default function Prologue({ lordName, onDone }: { lordName: string; onDone: () => void }) {
  const { T, locale, sfx } = useCheondo()
  const pages = prologue(locale, lordName)
  const [page, setPage] = useState(0)
  const boxRef = useRef<HTMLDivElement>(null)
  useLayer(true, boxRef, onDone)
  const next = () => { sfx('click'); if (page + 1 < pages.length) setPage(page + 1); else onDone() }
  // 다음 장 그림을 미리 받는다
  useEffect(() => { for (const p of prologue(locale, '')) new Image().src = sceneSrc(p.scene) }, [locale])
  return (
    <div ref={boxRef} data-layer role="dialog" aria-modal="true" aria-label={T.appName} tabIndex={-1} className="absolute inset-0 z-50 bg-black outline-none">
      <SceneBackdrop scene={pages[page].scene} shade="linear-gradient(180deg, rgba(5,5,6,0.35) 0%, transparent 30%, transparent 50%, rgba(5,5,6,0.92) 100%)" />
      <button type="button" data-autofocus onClick={next} aria-label={T.story.next} className="absolute inset-0 flex flex-col items-center justify-end gap-6 px-6 pb-[max(3rem,env(safe-area-inset-bottom))] text-center sm:pb-16">
        <span key={page} className="cheondo-rise max-w-2xl text-lg font-semibold leading-relaxed text-cd-text [text-shadow:0_1px_6px_#000] sm:text-2xl sm:leading-relaxed" aria-live="polite">{pages[page].text}</span>
        <span className="flex items-center gap-2 text-sm text-cd-gold-bright">
          {pages.map((_, i) => <span key={i} className={`size-2 rounded-full ${i === page ? 'bg-cd-gold-bright' : 'bg-white/30'}`} aria-hidden />)}
          <ChevronRight size={18} aria-hidden />
        </span>
      </button>
      <GameButton variant="quiet" size="sm" onClick={onDone} className="absolute right-3 top-3">{T.story.skip}</GameButton>
    </div>
  )
}

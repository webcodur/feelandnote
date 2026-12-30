/*
  천도 — 장면 그림. 창 머리에 가로로 깔고 아래를 창 바탕색으로 녹인다. children은 그림 위에 얹는 제목이다. 그림이 없으면 제목만 남는다.
*/
'use client'

import { useState } from 'react'
import { sceneSrc, type SceneKey } from '../story'
import { INK } from './theme'

export function SceneBanner({ scene, className = 'h-40 sm:h-52', children }: { scene: SceneKey; className?: string; children?: React.ReactNode }) {
  const [failed, setFailed] = useState(false)
  if (failed) return children ? <div className="flex justify-center pt-6">{children}</div> : null
  return (
    <div className={`relative w-full shrink-0 overflow-hidden ${className}`} aria-hidden={children ? undefined : true}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={sceneSrc(scene)} alt="" decoding="async" draggable={false} onError={() => setFailed(true)} className="cheondo-pan h-full w-full select-none object-cover" />
      <span className="absolute inset-0" style={{ background: `linear-gradient(180deg, transparent 55%, ${INK.panel} 100%)` }} />
      {children && <div className="absolute inset-x-0 bottom-2 flex justify-center">{children}</div>}
    </div>
  )
}

/** 화면을 가득 채우는 장면 */
export function SceneBackdrop({ scene, shade }: { scene: SceneKey; shade: string }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img key={scene} src={sceneSrc(scene)} alt="" decoding="async" draggable={false} className="cheondo-pan h-full w-full select-none object-cover" />
      <span className="absolute inset-0" style={{ background: shade }} />
    </div>
  )
}

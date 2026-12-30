/*
  천도 v2 — 화면이 넓은지. md는 지도 초점을 창에 가리지 않는 곳으로 옮길 때, stage는 전투 대치창을 세울 때 쓴다.
*/
'use client'

import { useCallback, useSyncExternalStore } from 'react'

const QUERY = { md: '(min-width: 768px)', stage: '(min-width: 1024px) and (orientation: landscape)' } as const

export function useWide(kind: keyof typeof QUERY = 'md'): boolean {
  const query = QUERY[kind]
  const subscribe = useCallback((onChange: () => void) => {
    const media = window.matchMedia(query)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [query])
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => true)
}

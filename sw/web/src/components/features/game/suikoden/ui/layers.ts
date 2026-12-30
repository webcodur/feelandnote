/*
  천도 — 겹쳐 뜬 창의 순서. 맨 위 창만 Esc를 받고, 창이 하나라도 떠 있으면 뒤 화면의 단축키는 쉰다.
  각 창이 따로 Esc를 들으면 인물 창과 그 아래 명부가 한 번에 닫히고, 창 뒤에서 달이 넘어간다.
*/
'use client'

import { useEffect, useRef, type RefObject } from 'react'

const stack: symbol[] = []

export function isLayerOpen(): boolean {
  return stack.length > 0
}

/** 화면 단축키가 이 입력을 받아도 되는가 */
export function isShortcut(e: KeyboardEvent): boolean {
  if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey || isLayerOpen()) return false
  const el = e.target as HTMLElement | null
  return !el || !/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)
}

/**
 * 창 하나를 순서에 올린다. 열리면 data-autofocus가 붙은 조작(없으면 창 자체)으로 포커스를 옮기고, 닫히면 있던 자리로 돌려준다.
 * onEscape가 없으면 Esc를 막지 않고 흘려보낸다.
 */
export function useLayer(open: boolean, boxRef: RefObject<HTMLElement | null>, onEscape?: () => void) {
  const escape = useRef(onEscape)
  useEffect(() => { escape.current = onEscape })
  useEffect(() => {
    if (!open) return
    const id = Symbol('layer')
    const before = document.activeElement
    stack.push(id)
    const box = boxRef.current
    ;(box?.querySelector<HTMLElement>('[data-autofocus]') ?? box)?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || stack.at(-1) !== id || !escape.current) return
      e.preventDefault()
      e.stopImmediatePropagation()
      escape.current()
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      stack.splice(stack.indexOf(id), 1)
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true })
    }
  }, [open, boxRef])
}

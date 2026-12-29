'use client'

import { useEffect, useState } from 'react'
import { getBookIntroductionEntry, type BookIntroductionEntry } from '@/actions/contents/fetchBookMetadata'
import type { BookIntroductionReference } from '@/lib/utils/book-description'
import { isBookIntroductionSource } from '@feelandnote/content-search/book-introduction-contract'

// 같은 화면의 중복 카드와 빠른 판본 전환은 요청 하나를 공유한다. 실패는 재시도할 수 있게 지운다.
const requests = new Map<string, Promise<BookIntroductionEntry | null>>()

function requestIntroduction(reference: BookIntroductionReference, locale: string): Promise<BookIntroductionEntry | null> {
  const { isbn, source, sourceUrl, storedText } = reference
  const key = JSON.stringify([locale, isbn, source, sourceUrl, storedText])
  const existing = requests.get(key)
  if (existing) return existing
  const request = getBookIntroductionEntry(isbn, locale, source, sourceUrl, storedText).then((entry) => {
    if (!entry?.description) requests.delete(key)
    return entry
  }).catch((error: unknown) => {
    requests.delete(key)
    throw error
  })
  requests.set(key, request)
  if (requests.size > 100) requests.delete(requests.keys().next().value!)
  return request
}

export function prefetchBookIntroduction(reference: BookIntroductionReference | null | undefined, locale: string, initialDescription?: string | null) {
  if (!reference?.source || (initialDescription && !isBookIntroductionSource(initialDescription) && reference.storedText === undefined)) return
  void requestIntroduction(reference, locale).catch(() => {})
}

export function useBookIntroduction(
  reference: BookIntroductionReference | null | undefined,
  locale: string,
  initialDescription?: string | null,
  deferUntilVisible = false,
) {
  const [element, setElement] = useState<HTMLElement | null>(null)
  const [visible, setVisible] = useState(!deferUntilVisible)
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{
    key: string
    description: string | null
    attribution: BookIntroductionEntry['attribution'] | null
    failed: boolean
  } | null>(null)
  const isbn = reference?.isbn ?? null
  const source = reference?.source ?? null
  const sourceUrl = reference?.sourceUrl ?? null
  const storedText = reference?.storedText
  const key = JSON.stringify([locale, isbn, source, sourceUrl, storedText])
  const initialText = isBookIntroductionSource(initialDescription) ? null : initialDescription

  useEffect(() => {
    if (!deferUntilVisible || !element) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true)
        observer.disconnect()
      }
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [deferUntilVisible, element])

  useEffect(() => {
    if (!visible || !source || (initialText && storedText === undefined)) return
    let active = true
    requestIntroduction({ isbn, source, sourceUrl, storedText }, locale).then(
      (entry) => {
        if (active) setResult({ key, description: entry?.description ?? null, attribution: entry?.attribution ?? null, failed: false })
      },
      () => {
        if (active) setResult({ key, description: null, attribution: null, failed: true })
      },
    )
    return () => { active = false }
  }, [isbn, source, sourceUrl, storedText, locale, key, visible, initialText, attempt])

  const current = result?.key === key ? result : null
  return {
    ref: setElement,
    description: current?.description || initialText || null,
    attribution: current?.attribution ?? null,
    loading: visible && Boolean(source) && !initialText && current === null,
    pending: Boolean(source) && !initialText && current === null,
    failed: current?.failed ?? false,
    retry: () => { setResult(null); setAttempt((value) => value + 1) },
  }
}

'use client'

import { useEffect, useRef, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import AnimatedHeight from '@/components/ui/AnimatedHeight'
import slab from '@/components/shared/BookShelf/BookShelfSlab.module.css'
import HomeGraph from './HomeGraph'
import { HOME_PERSON_SEEN_STORAGE_KEY } from './config'
import { useHomePersonRotation } from './useHomePersonRotation'
import type { HomeGraphData } from './types'
import styles from './HomePersonRotation.module.css'

const MAX_SEEN_SLUGS = 300

function readSeenSlugs(): string[] {
  try {
    const raw = window.sessionStorage.getItem(HOME_PERSON_SEEN_STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === 'string' && value.length > 0).slice(-MAX_SEEN_SLUGS) : []
  } catch { return [] }
}

function writeSeenSlugs(slugs: ReadonlySet<string>) {
  try { window.sessionStorage.setItem(HOME_PERSON_SEEN_STORAGE_KEY, JSON.stringify([...slugs].slice(-MAX_SEEN_SLUGS))) } catch { /* Storage can be unavailable. */ }
}

export type HomeDeckLoader = (locale: string, excludeSlugs?: readonly string[]) => Promise<HomeGraphData[]>

export default function HomePersonRotation({ people, loadMoreDeck }: { people: HomeGraphData[]; loadMoreDeck?: HomeDeckLoader }) {
  const locale = useLocale()
  const t = useTranslations('home.landing.graph')
  const [deck, setDeck] = useState<HomeGraphData[]>(people)
  const [shuffling, setShuffling] = useState(false)
  const [shuffleError, setShuffleError] = useState(false)
  const seenSlugsRef = useRef<Set<string>>(new Set(people.map(item => item.person.slug)))
  const { ref, index, move, reset, interact } = useHomePersonRotation(deck.length)
  const data = deck[index] ?? deck[0]

  useEffect(() => {
    const merged = new Set([...readSeenSlugs(), ...seenSlugsRef.current])
    seenSlugsRef.current = merged
    writeSeenSlugs(merged)
  }, [])

  function navigate(direction: -1 | 1) {
    move(direction)
    requestAnimationFrame(() => ref.current?.querySelector<HTMLButtonElement>(`[data-person-direction="${direction}"]`)?.focus({ preventScroll: true }))
  }

  async function handleShuffle() {
    if (!loadMoreDeck || shuffling) return
    setShuffling(true)
    setShuffleError(false)
    try {
      const next = await loadMoreDeck(locale, [...seenSlugsRef.current])
      if (!next.length) {
        setShuffleError(true)
        return
      }
      const nextSlugs = next.map(item => item.person.slug)
      const allSeen = nextSlugs.every(slug => seenSlugsRef.current.has(slug))
      const updated = allSeen ? new Set(nextSlugs) : new Set([...seenSlugsRef.current, ...nextSlugs])
      seenSlugsRef.current = updated
      writeSeenSlugs(updated)
      setDeck(next)
      reset()
    } catch (error) {
      console.error('[home] 새 인물 뽑기 실패', error)
      setShuffleError(true)
    } finally {
      setShuffling(false)
    }
  }

  return <div ref={ref} className={styles.container} data-home-rotation data-person={data.person.slug}>
    <AnimatedHeight>
      <div className={styles.stage} onClickCapture={interact} onFocusCapture={interact}>
        <div key={data.person.id} data-person-stage>
          <HomeGraph data={data} onNavigate={deck.length > 1 ? navigate : undefined} />
        </div>
      </div>
    </AnimatedHeight>
    {(loadMoreDeck || deck.length > 1) && <div className={`${slab.surround} ${styles.toolbar}`} data-home-rotation-toolbar>
      {deck.length > 1 && <span className={styles.counter} data-home-person-counter aria-hidden>
        {t('personPosition', { current: index + 1, total: deck.length })}
      </span>}
      {loadMoreDeck && <button type="button" className={styles.shuffleButton} onClick={handleShuffle} disabled={shuffling} aria-busy={shuffling} data-home-shuffle>
        <RefreshCw size={15} className={shuffling ? styles.spinning : undefined} aria-hidden />
        <span>{shuffling ? t('shufflingPeople') : t('shufflePeople')}</span>
      </button>}
    </div>}
    {shuffleError && <p className={styles.shuffleError} role="alert" data-home-shuffle-error>{t('shuffleFailed')}</p>}
    <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">{data.person.name}</span>
  </div>
}

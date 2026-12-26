'use client'

import { ArrowLeft, ArrowRight, Menu } from 'lucide-react'
import CreatorNames from '@/components/shared/content/creatorLink/CreatorNames'
import { TitleNoticeBadges } from '@/components/ui/ProvisionalTitleBadge'
import { getEditionAvailabilityBadge, isTranslatedTitleBadge, type TitleBadge } from '@/lib/utils/content-locale'
import styles from './BookShelfSlab.module.css'

interface HeadingProps { title: string; creator?: string | null; badge?: TitleBadge | null }
interface ListControl { label: string; isOpen?: boolean; indexId?: string; onToggle: () => void }

/** 금색으로 새긴 제목. 누르면 전체 목록이 열린다. */
function SlabTitle({ title, list, testId }: { title: string; list?: ListControl; testId: string }) {
  const text = <span className={styles.title}>{title}</span>
  return <h3 data-testid={testId} title={title} className="break-keep text-xl font-black leading-tight sm:text-2xl md:text-3xl">
    {!list && text}
    {list && <button type="button" onClick={list.onToggle} aria-label={`${title} · ${list.label}`} title={list.label} aria-haspopup="dialog" aria-expanded={list.isOpen}
      aria-controls={list.isOpen ? list.indexId : undefined} data-testid="slab-title-list"
      className={`${styles.titleButton} cursor-pointer text-inherit outline-none focus-visible:ring-2 focus-visible:ring-accent`}>
      {text}<Menu size={16} aria-hidden className="ms-2 inline align-middle text-accent opacity-60" />
    </button>}
  </h3>
}

/** 지은이 줄. 가번역·절판 표시는 이 줄 끝에 붙여 제목 영역의 줄 수를 늘리지 않는다. */
function CreatorLine({ creator, badge, className }: { creator?: string | null; badge?: TitleBadge | null; className: string }) {
  const noticed = isTranslatedTitleBadge(badge) || Boolean(badge && getEditionAvailabilityBadge(badge) === 'out-of-print')
  if (!creator && !noticed) return null
  return <div data-slab-creator className={`${className} flex max-w-full items-center gap-1 text-sm font-semibold leading-6 text-text-secondary sm:text-base`}>
    {creator && <p title={creator} className={`min-w-0 ${noticed ? 'truncate' : ''}`}><CreatorNames text={creator} /></p>}
    {noticed && <span className="-my-2.5 flex shrink-0 items-center"><TitleNoticeBadges badge={badge} /></span>}
  </div>
}

/** 표지 오른쪽에 새기는 작품 제목과 지은이. */
export default function BookShelfSlabHeading({ title, creator, badge, list }: HeadingProps & { list?: ListControl }) {
  return (
    <header className="min-w-0">
      <SlabTitle title={title} list={list} testId="bookshelf-selected-title" />
      <CreatorLine creator={creator?.replace(/\^/g, ', ')} badge={badge} className="mt-2" />
    </header>
  )
}

interface PlaqueProps extends HeadingProps {
  previousLabel: string; nextLabel: string; disabled: boolean
  onPrevious: () => void; onNext: () => void
  list?: ListControl
}

/** 책 고르는 줄이 없는 감상 책장의 명판. 제목을 누르면 목록이, 양 끝을 누르면 앞뒤 작품이 열린다. */
export function BookShelfSlabPlaque({ title, creator, badge, previousLabel, nextLabel, disabled, onPrevious, onNext, list }: PlaqueProps) {
  const arrowClass = 'flex w-11 shrink-0 cursor-pointer items-center justify-center text-text-secondary outline-none hover:bg-accent/10 hover:text-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent disabled:cursor-default disabled:opacity-40'
  return (
    <div className={`${styles.plaque} flex items-stretch gap-1`}>
      <button type="button" aria-label={previousLabel} disabled={disabled} onClick={onPrevious} data-testid="expand-header-prev" className={arrowClass}><ArrowLeft size={20} aria-hidden /></button>
      <div className="min-w-0 flex-1" aria-live="polite">
        <SlabTitle title={title} list={list} testId="expand-selected-title" />
        <CreatorLine creator={creator} badge={badge} className="mt-1.5 justify-center" />
        <span className={styles.ornament} aria-hidden><span /></span>
      </div>
      <button type="button" aria-label={nextLabel} disabled={disabled} onClick={onNext} data-testid="expand-header-next" className={arrowClass}><ArrowRight size={20} aria-hidden /></button>
    </div>
  )
}

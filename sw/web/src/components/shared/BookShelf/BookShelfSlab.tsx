'use client'

import { useEffect, type ReactNode } from 'react'
import { BookOpenText } from 'lucide-react'
import { useTranslations } from 'next-intl'
import ContentCover from '@/components/ui/ContentCover'
import { useMouseDragScroll } from '@/hooks/useMouseDragScroll'
import type { BookShelfBook } from './types'
import styles from './BookShelfSlab.module.css'

interface Props {
  children: ReactNode
  /** 명판에 새기는 책장 설명 */
  inscription?: string
  picker?: { books: BookShelfBook[]; selectedId: string; onSelect: (id: string) => void}
}

/** 돌판 책장의 바깥 틀. 명판과 책 고르는 줄 아래에 고른 책의 상세를 끼운다. */
export default function BookShelfSlab({ children, inscription, picker }: Props) {
  return (
    <div className={styles.slab} data-bookshelf-slab>
      <div className={styles.inner}>
        {inscription && <div className={styles.plaque}>
          <p className="break-keep text-sm leading-6 text-text-secondary">{inscription}</p>
          <span className={styles.ornament} aria-hidden><span /></span>
        </div>}
        {picker && picker.books.length > 1 && <BookPicker {...picker} />}
        {children}
      </div>
    </div>
  )
}

function BookPicker({ books, selectedId, onSelect }: NonNullable<Props['picker']>) {
  const t = useTranslations('celebPage')
  const { ref, cursorClassName, stopGlide, dragProps } = useMouseDragScroll()

  /* 고른 책을 줄 가운데로 데려온다. 목록 창에서 골라도 같다. 페이지는 움직이지 않게 가로 위치만 옮긴다. */
  useEffect(() => {
    const rail = ref.current
    const book = rail?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!rail || !book) return
    stopGlide()
    const start = book.getBoundingClientRect().left - rail.getBoundingClientRect().left
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    rail.scrollTo({ left: rail.scrollLeft + start - (rail.clientWidth - book.offsetWidth) / 2, behavior })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 고른 책이 바뀔 때만 줄을 맞춘다
  }, [selectedId])

  return (
    <div className={styles.picker}>
      <div ref={ref} {...dragProps} role="group" aria-label={t('sourceWorkPickerLabel')} data-bookshelf-picker
        className={`flex gap-2 overflow-x-auto [scrollbar-width:thin] pointer-coarse:[scrollbar-width:none] overscroll-x-contain select-none pointer-coarse:snap-x ${cursorClassName}`}>
        {books.map((book) => (
          <button key={book.id} type="button" aria-pressed={book.id === selectedId} aria-label={t('sourceWorkSelect', { title: book.title })}
            onClick={() => onSelect(book.id)}
            className={`${styles.book} group grid w-[178px] shrink-0 cursor-pointer snap-center grid-cols-[40px_minmax(0,1fr)] items-start gap-2 sm:w-[190px] sm:grid-cols-[42px_minmax(0,1fr)] sm:gap-2.5 p-2 text-start outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent`}>
            <span className="relative h-[56px] overflow-hidden border border-line sm:h-[58px] bg-bg-secondary">
              <ContentCover src={book.thumbnailUrl} alt="" sizes="42px" className="object-cover"
                fallback={<BookOpenText size={18} className="absolute inset-0 m-auto text-accent" aria-hidden />} />
            </span>
            <span className="min-w-0">
              <span className={`line-clamp-2 text-[15px] font-black leading-[1.25] group-hover:text-accent ${book.id === selectedId ? styles.title : 'text-text-primary'}`}>{book.title}</span>
              {book.creator && <span className="mt-1 block truncate text-sm font-medium leading-5 text-text-secondary">{book.creator.replace(/\^/g, ', ')}</span>}
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

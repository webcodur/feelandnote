'use client'

/**
 * 주제책 — 서비스 「이 세력의 책」·「이 신화의 책」에서 주제 표식이 붙는 책. 저장은 faction_lv2.theme_book_ids다.
 * 이미 등록된 책만 고른다. 새 책 등록은 콘텐츠 화면이 맡는다.
 */

import { useState } from 'react'
import { Plus, Search, X } from 'lucide-react'
import { searchThemeBooks, setThemeBooks, type ThemeBook } from '@/actions/admin/factions/theme-books'
import { MYTH_BUTTON, MYTH_CARD, MYTH_INPUT } from '@/components/myths/styles'

export function ThemeBookPanel({ lv2Id, initialBooks }: { lv2Id: string; initialBooks: ThemeBook[] }) {
  const [saved, setSaved] = useState(initialBooks)
  const [books, setBooks] = useState(initialBooks)
  const [query, setQuery] = useState('')
  /** null이면 아직 찾지 않은 상태 */
  const [found, setFound] = useState<ThemeBook[] | null>(null)
  const [busy, setBusy] = useState(false)
  const changed = books.length !== saved.length || books.some((book, i) => book.id !== saved[i].id)

  const search = async () => {
    setBusy(true)
    try {
      setFound(await searchThemeBooks(query))
    } catch {
      alert('책을 찾지 못했습니다. 잠시 뒤 다시 시도해 주세요.')
    } finally {
      setBusy(false)
    }
  }

  const save = async () => {
    setBusy(true)
    try {
      const result = await setThemeBooks(lv2Id, books.map(book => book.id))
      if (!result.success) return alert(result.error ?? '주제책을 저장하지 못했습니다.')
      setSaved(books)
    } catch {
      alert('주제책을 저장하지 못했습니다.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={MYTH_CARD}>
      <header className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="text-base font-semibold text-text-primary">
          주제책 <span className="text-sm font-normal text-text-tertiary">{books.length}</span>
        </h2>
        <p className="text-xs text-text-tertiary">세력·신화 화면의 책 목록에서 이 주제를 다루는 책으로 표시됩니다.</p>
      </header>

      <ul className="space-y-1.5">
        {books.map(book => (
          <li key={book.id} className="flex items-center gap-2.5 rounded-lg bg-bg-secondary/30 p-2.5">
            <p className="min-w-0 flex-1 truncate text-sm font-medium text-text-primary">
              {book.title}
              {book.creator && <span className="ms-2 text-xs font-normal text-text-tertiary">{book.creator}</span>}
            </p>
            <button type="button" onClick={() => setBooks(books.filter(b => b.id !== book.id))} title="주제책에서 빼기" className="shrink-0 rounded p-1 text-text-tertiary hover:text-red-500">
              <X className="size-4" />
            </button>
          </li>
        ))}
        {books.length === 0 && (
          <li className="rounded-lg border border-dashed border-border px-3 py-2 text-xs text-text-tertiary">아직 없습니다.</li>
        )}
      </ul>

      <div className="mt-3 flex gap-2">
        <input
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing && query.trim() && !busy) search() }}
          placeholder="등록된 책 제목으로 찾기"
          aria-label="주제책 검색"
          className={`${MYTH_INPUT} flex-1 text-sm`}
        />
        <button type="button" onClick={search} disabled={!query.trim() || busy} className={MYTH_BUTTON}>
          <Search className="size-4" />
          찾기
        </button>
      </div>

      {found && (
        <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto">
          {found.filter(book => !books.some(b => b.id === book.id)).map(book => (
            <li key={book.id}>
              <button type="button" onClick={() => setBooks([...books, book])} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-start text-sm text-text-secondary hover:bg-bg-secondary hover:text-text-primary">
                <Plus className="size-4 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{book.title}</span>
                {book.creator && <span className="max-w-[40%] shrink-0 truncate text-xs text-text-tertiary">{book.creator}</span>}
              </button>
            </li>
          ))}
          {found.length === 0 && <li className="px-2.5 py-2 text-xs text-text-tertiary">맞는 책이 없습니다.</li>}
        </ul>
      )}

      <div className="mt-3 flex justify-end">
        <button type="button" onClick={save} disabled={!changed || busy} className={MYTH_BUTTON}>저장</button>
      </div>
    </section>
  )
}

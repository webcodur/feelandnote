'use server'

import { cache } from 'react'
import { unstable_cache } from 'next/cache'
import { fetchBookIntroduction } from '@feelandnote/content-search/book-introduction'
import { isBookIntroductionSource, type BookIntroductionSource } from '@feelandnote/content-search/book-introduction-contract'
import { LIST_REVALIDATE, STATIC_REVALIDATE } from '@/lib/cache'
import { normalizeBookIsbn } from '@/lib/utils/book-description'
import { pickIntroForLocale } from '@/lib/utils/content-locale-text'
import { isDeveloperMode } from '@/lib/developer-mode'
import { getDeveloperIntroductionLayout } from '@/lib/books/developerBookIntroductionLayout'
import { coalesceCacheQuery } from '@/lib/cacheQuery'

const EMPTY_INTRODUCTION = 'Book introduction unavailable'

// 선택된 출처만 조회한다. 인자 전체가 캐시 키이므로 같은 ISBN의 다른 출처와 섞이지 않는다.
const readIntroduction = cache(unstable_cache(
  async (isbn: string | null, locale: 'ko' | 'en', source: BookIntroductionSource, sourceUrl: string | null) => {
    const result = await fetchBookIntroduction({ isbn, locale, source, sourceUrl })
    const description = pickIntroForLocale(locale, [result.description])
    // 빈 응답은 외부 조회 실패일 수 있으므로 장기 캐시에 저장하지 않는다.
    if (!description) throw new Error(EMPTY_INTRODUCTION)
    return description
  },
  ['book-introduction-selected-source-v3'],
  { revalidate: STATIC_REVALIDATE },
))

// 빈 소개는 목록 수명만큼만 기억한다. 7일 캐시에 굳히지 않으면서, 소개가 없는 책 때문에
// 렌더마다 외부 공급처를 다시 부르지 않게 한다. 조회 실패(예외)는 기억하지 않는다.
const readIntroductionOrEmpty = cache(unstable_cache(
  async (isbn: string | null, locale: 'ko' | 'en', source: BookIntroductionSource, sourceUrl: string | null) => {
    try {
      return await readIntroduction(isbn, locale, source, sourceUrl)
    } catch (error) {
      if (error instanceof Error && error.message === EMPTY_INTRODUCTION) return null
      throw error
    }
  },
  ['book-introduction-empty-window-v1'],
  { revalidate: LIST_REVALIDATE },
))

export async function getBookIntroduction(
  isbn: string | null | undefined,
  locale: string,
  source: BookIntroductionSource,
  sourceUrl?: string | null,
  storedText?: string,
): Promise<string | null> {
  if (!isBookIntroductionSource(source)) return null
  const language = locale === 'en' ? 'en' : 'ko'
  if ((language === 'en') !== (source === 'OPEN')) return null
  const normalizedIsbn = normalizeBookIsbn(isbn)
  const description = isDeveloperMode() && storedText !== undefined
    ? pickIntroForLocale(language, [storedText])
    : await coalesceCacheQuery(JSON.stringify(['book-introduction', normalizedIsbn, language, source, sourceUrl ?? null]),
        () => readIntroductionOrEmpty(normalizedIsbn, language, source, sourceUrl ?? null))
  return isDeveloperMode() && language === 'ko' && normalizedIsbn && description
    ? getDeveloperIntroductionLayout(normalizedIsbn, description)
    : description
}

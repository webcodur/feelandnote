'use server'
import { getPublicUserContents } from '@/actions/contents/getUserContents'
import { findAffiliateLink } from '@/actions/home/affiliateLinks'
import { figureBookToShelfBook, type BookShelfBook } from '@/components/shared/BookShelf/types'
import { isBookPurchaseAvailable, sortByEditionAvailability } from '@/lib/books/bookShelf'
import { getCelebReferenceBooks, type CelebReferenceBooks } from './getCelebReferenceBooks'
import { blockedBookEditionReason, excludedBookWorkReason } from '@feelandnote/content-search/book-edition-policy'

/** 가상독백 책장. 상세의 분류를 유지하면서 공개 도서 감상을 추가한다. */

export type CelebBookShelf = CelebReferenceBooks & { readBooks: BookShelfBook[] }

const httpsUrl = (value: unknown) => (typeof value === 'string' && value.startsWith('https://') ? value : '')

/** 등장·집필·직군·소속 자료와 감상 도서를 같은 책장에 표시하되 분류는 보존한다. */
export async function getCelebBookShelf(
  celebId: string,
  locale: string = 'ko',
): Promise<CelebBookShelf> {
  const [reference, readRecords] = await Promise.all([
    getCelebReferenceBooks(celebId, locale),
    getPublicUserContents({ userId: celebId, type: 'BOOK', limit: 500 }, locale),
  ])
  const appeared = reference.appeared.filter(book => book.type === 'BOOK')
  const authored = reference.authored.filter(book => book.type === 'BOOK')
  const related = new Map([...appeared, ...authored].map(book => [book.id, figureBookToShelfBook(book)]))
  const read: BookShelfBook[] = readRecords.items.flatMap((record): BookShelfBook[] => {
    // 감상 원행은 보존하고, 작품 검수가 제외한 책만 이 책장 결과에서 뺀다.
    if (excludedBookWorkReason({ contentId: record.content_id, metadata: record.content.metadata })) return []
    // 리뷰 전문은 고른 책만 읽는다. 책장 응답에 모든 감상문을 중복해서 싣지 않는다.
    const readingRecord = { ...record, public_record: null }
    const existing = related.get(record.content_id)
    if (existing) return [{ ...existing, readingRecord }]
    if (record.content.bookLocale && blockedBookEditionReason({ ...record.content.bookLocale, contentId: record.content_id })) return []
    const titleBadge = record.content.title_badge ?? null
    const purchasable = isBookPurchaseAvailable({ titleBadge })
    const platform = locale === 'en' ? 'amazon' : 'coupang'
    const link = purchasable ? findAffiliateLink(record.content.affiliate_url, platform) : undefined
    const url = purchasable ? httpsUrl(record.content.affiliate_url) : ''
    return [{
      id: record.content_id,
      title: record.content.title,
      creator: record.content.creator,
      thumbnailUrl: record.content.thumbnail_url,
      editions: [],
      isbn: purchasable ? (locale === 'en' ? record.content.isbn_en : record.content.isbn_ko) : null,
      affiliateLinks: link ? [link] : url ? [{ platform, url }] : [],
      titleBadge,
      bookPurchaseBlocked: !purchasable,
      readingRecord,
    }]
  })
  return { ...reference, appeared, authored, readBooks: sortByEditionAvailability(read) }
}

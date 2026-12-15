import type { AffiliateBook } from '@/actions/home/getAffiliateBooks'
import { pickPurchaseEdition, type FigureBookEdition } from '@/actions/figure-books/figureBookLocale'
import { findAffiliateLink } from '@/actions/home/affiliateLinks'
import { getEnglishBookAmazonUrl } from './amazonBookSearch'
import { flattenLocales, resolveBookDisplayBadge, type ContentLocaleRow, type TitleBadge } from '@/lib/utils/content-locale'
import { getThemeBookTextScope } from '@/lib/figure-books/themeBooks'
import { blockedBookEditionReason, excludedBookWorkReason } from '@feelandnote/content-search/book-edition-policy'
import { toIsbn13 } from '@feelandnote/content-search/book-isbn'

/** 확인된 요청 언어판이면서 절판이 아닌 도서만 구매·제휴 노출 대상으로 본다. */
export function isBookPurchaseAvailable(book: { titleBadge?: TitleBadge | null }): boolean {
  return book.titleBadge == null
}

/** @deprecated 구매·제휴 가능 여부 판정은 isBookPurchaseAvailable을 사용한다. */
export const isBookShelfAvailable = isBookPurchaseAvailable

/** 리뷰·책장 공통 정렬: 확인된 언어판을 앞에, 미번역·절판 도서를 뒤에 둔다(안정 정렬). */
export function sortByEditionAvailability<T extends { titleBadge?: TitleBadge | null }>(books: readonly T[]): T[] {
  const available: T[] = []
  const unavailable: T[] = []
  for (const book of books) {
    if (book.titleBadge == null) available.push(book)
    else unavailable.push(book)
  }
  return [...available, ...unavailable]
}

/** 개인·신화·세력이 공유하는 작품별 대표 판본 선택과 노출 판정(리뷰와 동일한 미번역·절판 SSoT). */
export function resolveBookShelfBook(
  content: { id: string; type: string; metadata?: unknown; content_locales: ContentLocaleRow[] | null },
  editions: FigureBookEdition[],
  locale: string,
  themeSlug?: string,
  allowLocaleEditionFallback = true,
): AffiliateBook | null {
  if (content.type !== 'BOOK') return null
  if (excludedBookWorkReason({ contentId: content.id, metadata: content.metadata })) return null
  const flat = flattenLocales(content.content_locales, locale, 'BOOK')
  const exactLocale = content.content_locales?.find(row => row.locale === locale)
  const hadCatalogEditions = editions.length > 0
  const localeExcluded = exactLocale && blockedBookEditionReason({ ...exactLocale, contentId: content.id })
  const excludedIsbn = localeExcluded && exactLocale?.isbn ? toIsbn13(exactLocale.isbn) : null
  editions = editions.filter(edition => !blockedBookEditionReason({ ...edition, contentId: content.id, locale: edition.locale ?? locale })
    && !(excludedIsbn && edition.isbn && toIsbn13(edition.isbn) === excludedIsbn))
  const textScope = getThemeBookTextScope(content.id, themeSlug)
  const edition = (textScope && editions.find((edition) => edition.textScope === textScope)) || pickPurchaseEdition(editions, locale)
  // 카탈로그 판본이나 요청 언어 카드가 데이터 오류(비도서·오귀속·중간 권)로 차단된 경우는 되살리지 않는다.
  if (!edition && (hadCatalogEditions || localeExcluded)) return null
  const titleBadge = resolveBookDisplayBadge(flat.title_badge, Boolean(edition))
  if (!edition && !allowLocaleEditionFallback && !titleBadge) return null
  if (!edition && !titleBadge && !exactLocale) return null
  const title = (titleBadge ? flat.title : edition?.title || flat.title) || ''
  if (!title.trim()) return null
  const creator = (titleBadge ? flat.creator : edition?.creator ?? flat.creator)
  const affiliateLinks = edition ? edition.affiliateLinks : flat.affiliate_url
  const url = titleBadge ? '' : locale === 'en'
    ? getEnglishBookAmazonUrl({ title, creator, url: edition?.purchaseUrl ?? findAffiliateLink(affiliateLinks, 'amazon')?.url })
    : edition?.purchaseUrl ?? findAffiliateLink(affiliateLinks, 'coupang')?.url ?? ''
  return {
    contentId: content.id,
    editionId: titleBadge ? undefined : edition?.id,
    title,
    creator: creator ?? undefined,
    thumbnail: (titleBadge ? flat.thumbnail_url : edition ? edition.thumbnailUrl : flat.thumbnail_url) || undefined,
    isbn: (titleBadge ? undefined : edition ? edition.isbn : locale === 'en' ? flat.isbn_en : flat.isbn_ko) || undefined,
    url,
    titleBadge,
    metadata: content.metadata as AffiliateBook['metadata'],
    sources: edition ? edition.sources : exactLocale?.sources,
    editionKind: edition?.editionKind,
    textScope: edition?.textScope,
    publisher: titleBadge ? undefined : (edition ? edition.publisher : exactLocale?.publisher),
    releaseDate: titleBadge ? undefined : edition?.releaseDate,
  }
}

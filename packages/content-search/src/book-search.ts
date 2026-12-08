import { getKakaoBookByIsbn, searchBooks as searchKakaoBooks, type KakaoBookSearchResult } from './kakao-books'
import { getYes24BookByIsbn, searchYes24Books, type Yes24BookSearchResult } from './yes24-books'
import { searchOpenLibraryBooks } from './openlibrary-search'
import { koBookSource, type BookSearchLanguage, type KoBookSource } from './book-search-language'

export type KoBookSearchResult = KakaoBookSearchResult | Yes24BookSearchResult

/** 한국어판 검색. 카카오 기간에도 카카오가 실패하면 YES24로 답한다 */
export async function searchKoBooks(query: string, page = 1): Promise<{ items: KoBookSearchResult[]; total: number; hasMore: boolean }> {
  if (koBookSource() === 'yes24_book') return searchYes24Books(query, page)
  try { return await searchKakaoBooks(query, page) }
  catch (error) {
    if (!process.env.YES24_API_KEY?.trim()) throw error
    return searchYes24Books(query, page)
  }
}

/** 고른 검색 결과의 공급처에서 같은 ISBN을 다시 확인한다. 공급처를 섞으면 제목·저자 표기가 달라 대조가 어긋난다 */
export function getKoBookByIsbn(isbn: string, source: KoBookSource = koBookSource()): Promise<KoBookSearchResult | null> {
  return source === 'yes24_book' ? getYes24BookByIsbn(isbn) : getKakaoBookByIsbn(isbn)
}

export async function searchBookCatalog(query: string, language: BookSearchLanguage, page = 1) {
  if (!query.trim()) return { items: [], total: 0, hasMore: false }
  if (language !== 'ko' && language !== 'en') throw new Error('Unsupported book search language')
  return language === 'en' ? searchOpenLibraryBooks(query, page) : searchKoBooks(query, page)
}

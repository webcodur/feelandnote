export const BOOK_SEARCH_LANGUAGES = ['ko', 'en'] as const
export type BookSearchLanguage = typeof BOOK_SEARCH_LANGUAGES[number]

/**
 * 한국어판 도서 공급처 SSOT. 카카오(다음) 책 검색은 27.04.02 00:00 KST에 끝난다.
 * 그 뒤에는 YES24가 검색·ISBN 확인·소개를 맡는다. 기한이 바뀌면 이 값만 고친다.
 * 상세: docs/project/platform/platform-05-external-services.md 「종료 일정과 대체 후보」
 */
export const KAKAO_BOOK_API_END_AT = Date.parse('2027-04-02T00:00:00+09:00')
export const KO_BOOK_SOURCES = ['kakao_book', 'yes24_book'] as const
export type KoBookSource = typeof KO_BOOK_SOURCES[number]

export function koBookSource(now = Date.now()): KoBookSource {
  return now < KAKAO_BOOK_API_END_AT ? 'kakao_book' : 'yes24_book'
}

export function isKoBookSource(value: unknown): value is KoBookSource {
  return typeof value === 'string' && (KO_BOOK_SOURCES as readonly string[]).includes(value)
}

const PROVIDERS = {
  kakao_book: { source: 'kakao_book', label: 'Kakao', url: 'https://developers.kakao.com/docs/latest/ko/daum-search/dev-guide#search-book' },
  yes24_book: { source: 'yes24_book', label: '예스24', url: 'https://www.yes24.com' },
  openlibrary: { source: 'openlibrary', label: 'Open Library', url: 'https://openlibrary.org/dev/docs/api/search' },
} as const

/** 검색 화면의 「제공」 표기. 한국어판은 지금 쓰는 공급처를 따른다 */
export function bookSearchProvider(language: BookSearchLanguage, now = Date.now()) {
  return PROVIDERS[language === 'en' ? 'openlibrary' : koBookSource(now)]
}

export function getBookSearchLanguage(value: string | null | undefined): BookSearchLanguage {
  return value === 'en' ? 'en' : 'ko'
}

/** Keep the selected edition language when opening a result from a different UI locale. */
export function getSearchContentHref(id: string, category: string, language?: BookSearchLanguage): string {
  const params = new URLSearchParams({ category })
  if (category === 'book' && language) params.set('bookLanguage', language)
  return `/content/${encodeURIComponent(id)}?${params}`
}

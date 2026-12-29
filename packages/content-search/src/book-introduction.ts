import {
  getDaumMobileDetailUrl,
  KAKAO_CONTENTS_CUT_LENGTH,
  getKakaoBookByIsbn,
  toIsbn13,
} from '@feelandnote/content-search/kakao-books'
import { getOpenLibraryBookIntroduction, getOpenLibraryBookUrl } from '@feelandnote/content-search/openlibrary'
import { getYes24BookByIsbn } from '@feelandnote/content-search/yes24-books'
import { koBookSource } from '@feelandnote/content-search/book-search-language'
import {
  isBookIntroductionSource,
  isNonBookIntroduction,
  sanitizeBookIntroduction,
  type BookIntroductionSource,
} from '@feelandnote/content-search/book-introduction-contract'

export interface BookIntroduction {
  source: BookIntroductionSource | null
  sourceUrl: string | null
  description: string | null
}

const EMPTY: BookIntroduction = { source: null, sourceUrl: null, description: null }

export function forLocale(description: string | null | undefined, locale: 'ko' | 'en'): string | null {
  const text = sanitizeBookIntroduction(description, locale)
  if (!text) return null
  if (isNonBookIntroduction(text)) return null
  const hangul = text.match(/\p{Script=Hangul}/gu)?.length ?? 0
  const latin = text.match(/\p{Script=Latin}/gu)?.length ?? 0
  // 서명·인용 한두 단어가 아니라 본문의 주 언어를 확인한다.
  if (locale === 'ko') return hangul > 0 && hangul >= latin ? text : null
  if (hangul > 0 || !latin || /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Cyrillic}\p{Script=Arabic}]/u.test(text)) return null
  // 판본의 eng 표식이 있어도 소개 본문은 다른 언어나 쪽수·판형일 수 있다.
  // 라틴 문자만으로 프랑스어·스페인어 등을 영어라고 판단하지 않는다.
  const englishWords = new Set(text.toLowerCase().match(/\b(?:the|and|of|to|is|are|was|were|with|for|from|this|that|his|her|its|book|novel|story)\b/g) ?? [])
  if (englishWords.size < 2) return null
  return text
}

/** 잘림 길이에 닿은 카카오 소개는 마지막으로 끝난 문장까지만 쓴다. 끝난 문장이 없거나 너무 짧아지면 그대로 둔다. */
export function trimKakaoContents(text: string | null): string | null {
  if (!text || text.length < KAKAO_CONTENTS_CUT_LENGTH) return text
  // 『오늘부터 우리는!!』처럼 작품명 괄호 안의 부호에서 끊지 않도록 괄호 짝이 맞는 자리만 쓴다.
  const balanced = (head: string) => [['『', '』'], ['「', '」'], ['《', '》'], ['〈', '〉'], ['(', ')'], ['[', ']']]
    .every(([open, close]) => head.split(open).length === head.split(close).length)
  for (const end of [...text.matchAll(/[.!?。…]+["'”’)\]]*(?=\s|$)/g)].reverse()) {
    const trimmed = text.slice(0, end.index! + end[0].length).trim()
    if (trimmed.length < 40) break
    if (balanced(trimmed)) return trimmed
  }
  return text
}

function kakaoSourceUrl(isbn: string): string {
  return `https://dapi.kakao.com/v3/search/book?target=isbn&query=${isbn}`
}

function isbnFromKakaoUrl(raw: string): string | null {
  const url = new URL(raw)
  if (url.origin !== 'https://dapi.kakao.com' || url.username || url.password || url.port
    || url.pathname !== '/v3/search/book' || url.searchParams.get('target') !== 'isbn') {
    throw new Error('Invalid Kakao book URL')
  }
  return toIsbn13(url.searchParams.get('query') ?? '')
}

/** YES24 소개는 저장하지 않고 같은 ISBN 상품에서 매번 다시 읽는다(약관: 상품 정보 저장 금지). */
async function yes24Introduction(isbn: string | null, locale: 'ko'): Promise<BookIntroduction> {
  const book = isbn ? await getYes24BookByIsbn(isbn) : null
  return { source: 'YES24', sourceUrl: book?.metadata.link ?? null, description: forLocale(book?.metadata.description, locale) }
}

async function kakaoIntroduction(isbn: string, locale: 'ko'): Promise<BookIntroduction | null> {
  const book = await getKakaoBookByIsbn(isbn)
  if (!book) return null
  const description = trimKakaoContents(forLocale(book.metadata.description, locale))
  return { source: 'KAKAO', sourceUrl: kakaoSourceUrl(isbn), description }
}

/** YES24 전문을 먼저 조회하고, 없거나 실패하면 종료 전(27.04.02)까지 카카오 API로 보완한다. */
async function yes24ThenKakaoIntroduction(
  isbn: string | null,
  locale: 'ko',
  requestedSource: BookIntroductionSource | null,
): Promise<BookIntroduction> {
  if (!isbn) return { ...EMPTY, source: requestedSource }
  let attempted = false
  let lastError: unknown = null

  if (process.env.YES24_API_KEY?.trim()) {
    attempted = true
    try {
      const yes24 = await yes24Introduction(isbn, locale)
      if (yes24.description) return yes24
    } catch (error) {
      lastError = error
    }
  }

  if (koBookSource() === 'kakao_book') {
    try {
      const kakao = await kakaoIntroduction(isbn, locale)
      attempted = true
      if (kakao?.description) return kakao
      lastError = null
    } catch (error) {
      const missingKakaoKey = error instanceof Error && error.message.includes('KAKAO_REST_API_KEY')
      if (!attempted || !missingKakaoKey) {
        attempted = true
        lastError = error
      }
    }
  }

  if (lastError) throw lastError
  if (!requestedSource) return { ...EMPTY }
  return { source: process.env.YES24_API_KEY?.trim() ? 'YES24' : requestedSource, sourceUrl: null, description: null }
}

/** 최초에는 유효한 소개를 골라 출처를 반환하고, 출처가 있으면 그곳만 다시 조회한다. */
export async function fetchBookIntroduction(input: {
  isbn?: string | null
  locale: 'ko' | 'en'
  source?: BookIntroductionSource | null
  sourceUrl?: string | null
}): Promise<BookIntroduction> {
  const { source, locale } = input
  if (source != null && !isBookIntroductionSource(source)) throw new Error('Invalid book introduction source')
  if (locale !== 'ko' && locale !== 'en') throw new Error('Invalid book introduction locale')
  if ((locale === 'ko' && source === 'OPEN') || (locale === 'en' && source && source !== 'OPEN')) {
    return { source, sourceUrl: null, description: null }
  }

  if (locale === 'en') {
    const sourceUrl = input.sourceUrl && getOpenLibraryBookUrl(input.sourceUrl)
    if (input.sourceUrl && !sourceUrl) throw new Error('Invalid OpenLibrary book URL')
    const isbn = toIsbn13(input.isbn ?? '')
    if (isbn && sourceUrl && new URL(sourceUrl).pathname.startsWith('/isbn/')) {
      const urlIsbn = toIsbn13(new URL(sourceUrl).pathname.slice('/isbn/'.length))
      if (urlIsbn !== isbn) throw new Error('OpenLibrary source ISBN does not match the selected book')
    }
    const result = await getOpenLibraryBookIntroduction({ isbn: input.isbn, sourceUrl: sourceUrl || null })
    const confirmedEnglish = result?.languages.includes('/languages/eng') ?? false
    const english = !result?.languages.length || confirmedEnglish
    const description = english ? forLocale(result?.description, 'en') : null
    if (!description && !source) return { ...EMPTY }
    return { source: 'OPEN', sourceUrl: result?.sourceUrl ?? sourceUrl ?? null, description }
  }

  let isbn = toIsbn13(input.isbn ?? '')
  if (source === 'KAKAO' && input.sourceUrl) {
    const sourceIsbn = isbnFromKakaoUrl(input.sourceUrl)
    if (isbn && sourceIsbn !== isbn) throw new Error('Kakao source ISBN does not match the selected book')
    isbn = isbn ?? sourceIsbn
  }
  if (source === 'DAUM' && input.sourceUrl) {
    const validatedDaumUrl = getDaumMobileDetailUrl(input.sourceUrl)
    if (!validatedDaumUrl) throw new Error('Invalid Daum book URL')
    const urlIsbn = toIsbn13(new URL(validatedDaumUrl).searchParams.get('q') ?? '')
    if (isbn && urlIsbn && isbn !== urlIsbn) throw new Error('Daum source ISBN does not match the selected book')
    isbn = isbn ?? urlIsbn
  }
  // 카카오 API가 끝나면 새 등록과 기존 KAKAO·DAUM 표식 소개는 모두 같은 ISBN의 YES24 소개로 답한다.
  if (source === 'YES24' || koBookSource() === 'yes24_book') {
    const result = await yes24Introduction(isbn, locale)
    return result.description || source ? result : { ...EMPTY }
  }
  // 다음 모바일 웹(m.search.daum.net)은 상시 403 차단이라 거치지 않고 YES24 전문 → 카카오 API 순으로 읽는다.
  if (source === 'DAUM' || !source) {
    return yes24ThenKakaoIntroduction(isbn, locale, source ?? null)
  }
  if (!isbn) return { ...EMPTY, source }

  try {
    const kakao = await kakaoIntroduction(isbn, locale)
    if (!kakao) return { source: 'KAKAO', sourceUrl: kakaoSourceUrl(isbn), description: null }
    return kakao
  } catch (error) {
    if (process.env.YES24_API_KEY?.trim()) {
      return yes24Introduction(isbn, locale)
    }
    throw error
  }
}

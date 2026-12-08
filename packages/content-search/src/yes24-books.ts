// YES24 Open API 도서 래퍼 — 카카오(다음) 책 검색이 끝나면 한국어판 검색·ISBN 확인을 맡는다.
// 공급처 전환 시점은 book-search-language.ts의 koBookSource()가 쥔다.
// 약관: 상품 정보·이미지를 자체 도서 DB로 쌓지 않는다. 소개는 'YES24' 표식만 저장하고 화면에서 다시 조회하며,
// 표지는 상품번호로 만든 YES24 이미지 주소를 그대로 불러온다(이미지 자체를 받아 두지 않는다).
// 상세: docs/project/platform/platform-05-external-services.md 「종료 일정과 대체 후보」

import { toIsbn13 } from './book-isbn'
import { decodeHtmlEntities } from './html-entities'
import { normalizeKakaoBookCreator, normalizeKakaoBookTitle, type KakaoBookSearchResult } from './kakao-books'

const API = 'https://apis.yes24.com/v1/goods'
const REQUEST_TIMEOUT_MS = 8000
const PAGE_SIZE = 20
/** 책으로 받는 goodsType. 달력·음반 등은 버린다 */
const BOOK_GOODS_TYPES = ['도서', '국내도서', '만화']
/** creator에 넣는 역할. 번역·감수·각색·해설은 원저자가 아니다 */
const AUTHOR_ROLES = /^(?:저|공저|저자|원저|원작|글|그림|글그림|글,그림|글·그림|편|편저|엮음)$/u
const TRANSLATOR_ROLES = /^(?:역|공역|옮김|번역)$/u

export type Yes24BookSearchResult = Omit<KakaoBookSearchResult, 'externalSource'> & { externalSource: 'yes24_book' }

interface Yes24Item {
  itemId?: unknown; title?: unknown; author?: unknown; publisher?: unknown; isbn13?: unknown
  publishDate?: unknown; itemStatus?: unknown; goodsType?: unknown; link?: unknown
  contentDetail?: { bookIntroduction?: unknown } | null
}

const text = (value: unknown) => typeof value === 'string' ? decodeHtmlEntities(value.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim() : ''

/** 「헤르만 헤세 저/전영애 역」 → 원저자·역자. 역할 표기가 붙어 오는 「유리타역」도 가른다 */
export function parseYes24Author(raw: string): { creator: string; translators: string[] } {
  const authors: string[] = [], translators: string[] = []
  for (const part of raw.split('/').map(p => p.trim()).filter(Boolean)) {
    const match = part.match(/^(.*?)\s*(글그림|글,그림|글·그림|[^\s,]+)$/u)
    const [names, role] = match && (AUTHOR_ROLES.test(match[2]) || TRANSLATOR_ROLES.test(match[2])) ? [match[1], match[2]]
      : part.match(/^(.*\S)(역|옮김)$/u)?.slice(1) ?? [part, '']
    const list = names.split(',').map(n => n.replace(/\s+외$/u, '').trim()).filter(Boolean)
    if (TRANSLATOR_ROLES.test(role)) translators.push(...list)
    else if (AUTHOR_ROLES.test(role)) authors.push(...list)
  }
  return { creator: normalizeKakaoBookCreator(authors, translators), translators }
}

/** 소개 HTML을 화면 규약(\n 줄, \n\n 문단)의 평문으로 바꾼다 */
export function yes24IntroductionText(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const result = decodeHtmlEntities(value.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li)>/gi, '\n').replace(/<[^>]+>/g, ''))
    .replace(/\r\n?/g, '\n').replace(/[^\S\n]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim()
  return result || null
}

function toResult(item: Yes24Item): Yes24BookSearchResult | null {
  const itemId = Number(item.itemId)
  const isbn = toIsbn13(text(item.isbn13))
  if (!Number.isSafeInteger(itemId) || itemId <= 0 || !isbn || !BOOK_GOODS_TYPES.includes(text(item.goodsType))) return null
  const { creator, translators } = parseYes24Author(text(item.author))
  const date = text(item.publishDate)
  const link = `https://www.yes24.com/product/goods/${itemId}`
  return {
    externalId: isbn,
    externalSource: 'yes24_book',
    category: 'book',
    title: normalizeKakaoBookTitle(text(item.title), creator),
    creator,
    coverImageUrl: `https://image.yes24.com/goods/${itemId}/XL`,
    metadata: {
      publisher: text(item.publisher),
      publishDate: /^\d{8}$/.test(date) ? `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}` : '',
      isbn,
      genre: '',
      description: yes24IntroductionText(item.contentDetail?.bookIntroduction) ?? '',
      link,
      salesStatus: text(item.itemStatus),
      translators,
    },
  }
}

async function request(path: 'itemList' | 'itemDetail', params: Record<string, string>) {
  const key = process.env.YES24_API_KEY?.trim()
  if (!key) throw new Error('YES24 API 키가 설정되지 않았습니다. .env 파일에 YES24_API_KEY를 설정해주세요.')
  const response = await fetch(`${API}/${path}?${new URLSearchParams(params)}`, {
    headers: { Accept: 'application/json', 'X-Api-Key': key },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    redirect: 'error',
  })
  if (response.status === 404) return { items: [] as Yes24Item[], total: 0 }
  // 오류 본문·요청 헤더에는 키가 섞일 수 있어 상태 코드만 남긴다.
  if (!response.ok) throw new Error(`YES24 도서 API 오류: ${response.status}`)
  const body = await response.json() as { success?: boolean; data?: { items?: Yes24Item[]; totalCount?: number } }
  if (body.success !== true || !Array.isArray(body.data?.items)) throw new Error('YES24 도서 API 응답 오류')
  return { items: body.data.items, total: Number(body.data.totalCount) || body.data.items.length }
}

/** 도서 검색. ISBN 하나뿐인 검색어도 그대로 넘긴다 — YES24 검색은 ISBN으로도 같은 상품을 찾는다 */
export async function searchYes24Books(query: string, page = 1) {
  const safePage = Math.min(Math.max(page, 1), 50)
  const { items, total } = await request('itemList', {
    query: query.trim().replace(/\s*[-–—]\s*/g, ' '), category: 'BOOK', page: String(safePage), pageSize: String(PAGE_SIZE),
  })
  return {
    items: items.map(toResult).filter((book): book is Yes24BookSearchResult => !!book),
    total,
    hasMore: safePage * PAGE_SIZE < total && safePage < 50,
  }
}

/** 같은 ISBN의 상품만 소개와 함께 조회한다. 없으면 null */
export async function getYes24BookByIsbn(isbn: string): Promise<Yes24BookSearchResult | null> {
  const compact = toIsbn13(isbn)
  if (!compact) return null
  const { items } = await request('itemDetail', { searchType: 'ISBN13', query: compact, detail: 'Y' })
  return items.map(toResult).find(book => book?.metadata.isbn === compact) ?? null
}

// 카카오(다음) 도서 검색 API 래퍼 — BOOK 메타의 유일한 한국어 출처
//
// 네이버 도서 검색 API가 2026-07-31자로 종료되어(공지 32564) 그 자리를 대신하며,
// 네이버 래퍼와 그 전용 스크립트는 전량 제거했다.
// 상세: docs/project/platform/platform-05-external-services.md 「외부 콘텐츠 검색 API」

import { ISBN13_PATTERN, toIsbn13 } from './book-isbn'
import { decodeHtmlEntities } from './html-entities'
export { toIsbn13 } from './book-isbn'

const KAKAO_REST_API_KEY = process.env.KAKAO_REST_API_KEY
const KAKAO_BOOK_API_URL = 'https://dapi.kakao.com/v3/search/book'
const REQUEST_TIMEOUT_MS = 5000
/** 카카오 contents는 약 250자에서 문장 중간이 잘린다. 이 길이 이상이면 전문이라고 믿지 않고 다음 상세를 확인한다. */
export const KAKAO_CONTENTS_CUT_LENGTH = 240
const DAUM_ADULT_NOTICE = '성인인증이 필요합니다.'

interface KakaoBook {
  title: string
  contents: string
  url: string
  isbn: string // "ISBN10 ISBN13" 공백 구분. 한쪽만 있는 경우도 있다
  datetime: string // ISO 8601
  authors: string[]
  publisher: string
  translators: string[]
  price: number
  sale_price: number
  thumbnail: string
  status: string // 정상판매 / 품절 / 절판 등. 빈 문자열도 온다
}

interface KakaoSearchResponse {
  documents: KakaoBook[]
  meta: {
    total_count: number
    pageable_count: number
    is_end: boolean
  }
}

export interface KakaoBookSearchResult {
  externalId: string
  externalSource: 'kakao_book'
  category: 'book'
  title: string
  creator: string
  coverImageUrl: string | null
  metadata: {
    publisher: string
    publishDate: string
    isbn: string
    genre: string
    description: string
    link: string
    /** 정상판매 / 품절 / 절판 등. 서점 실재 확인에 쓴다 */
    salesStatus: string
    /** 번역서의 역자 목록 — 같은 번역 재출간과 다른 번역을 가르는 근거다 */
    translators: string[]
  }
}

export interface KakaoBookIsbnLookup {
  book: KakaoBookSearchResult
  /** 다음 책 상세의 소개. 출판사 원문 전체임을 보장하지 않으며, 상세를 못 받으면 null이다. */
  fullDescription: string | null
}

// "8954655971 9788954655972" → 13자리 우선
export function pickKakaoBookIsbn(raw: string): string {
  const candidates = (raw || '').split(/\s+/).filter(Boolean)
  const isbn13 = candidates.find(c => ISBN13_PATTERN.test(c) && toIsbn13(c))
  // 국내 공급처의 내부 판매 코드와 함께 온 10자리 값은 979 ISBN의 앞자리
  // 누락일 수 있다. 이를 978 ISBN으로 만들지 않고 공식 ISBN 조회를 요구한다.
  if (!isbn13 && candidates.some(c => /^\d{13}$/u.test(c))) return ''
  return isbn13 || candidates.map(toIsbn13).find(Boolean) || ''
}

// 검색어가 ISBN 하나로만 이루어졌는지 (10자리 또는 13자리)
function isIsbnQuery(query: string): boolean {
  const compact = query.replace(/[\s-]/g, '')
  return /^\d{9}[\dXx]$/.test(compact) || ISBN13_PATTERN.test(compact)
}

// 카카오 썸네일은 R120x174로 작다. fname에 담긴 원본 주소를 꺼내 고화질을 쓴다.
export function normalizeKakaoBookCoverUrl(thumbnail: string): string | null {
  if (!thumbnail) return null

  const fname = new URL(thumbnail).searchParams.get('fname')
  if (!fname) return thumbnail

  try {
    const origin = new URL(fname)
    // 원본은 http로 오는 경우가 많다. next/image·CSP를 고려해 https로 승격
    origin.protocol = 'https:'
    return origin.toString()
  } catch {
    return thumbnail
  }
}

function formatPubDate(datetime: string): string {
  if (!datetime) return ''
  return datetime.slice(0, 10) // 2019-04-17T00:00:00.000+09:00 → 2019-04-17
}

function normalizeCreatorName(name: string): string {
  return decodeHtmlEntities(name)
    .trim()
    .replace(/[?？]+$/u, '')
    .replace(/\s*\([^)]*[A-Za-z][^)]*\)\s*$/u, '')
    .replace(/^([가-힣·.\s]+?)\s+[A-Za-z][A-Za-zÀ-ÖØ-öø-ÿ.'’\-\s]+$/u, '$1')
    .trim()
}

// 원저자만 creator에 담는다. 저자 누락을 번역자로 메우지 않는다.
export function normalizeKakaoBookCreator(authors: string[], translators: string[]): string {
  void translators // 호출부 호환을 유지하되 번역자는 원저자 후보로 쓰지 않는다.
  const normalizedAuthors = (authors || [])
    .map(normalizeCreatorName)
    .filter(Boolean)
    .filter((name, index, names) => names.indexOf(name) === index)
  const written = normalizedAuthors.join(', ')
  if (written) return written
  return ''
}

// 본제목만 추출 (부제목 분리)
export function normalizeKakaoBookTitle(title: string, creator = ''): string {
  let mainTitle = decodeHtmlEntities(title)
  const sameCreator = (value: string) => !!creator && value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '') === creator.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
  // 일부 데이터는 한국어 제목 뒤에 원제와 저자를 한 덩어리로 붙인다.
  mainTitle = mainTitle.replace(/\s+(?:_|[|｜])\s+[A-Za-z][\s\S]*?\s+by\s+[A-Za-z][\s\S]*$/iu, '')
  mainTitle = mainTitle.replace(/(?<=[가-힣])\.\s*[A-Za-z][\s\S]*?,?\s+by\s+[A-Za-z][\s\S]*$/iu, '')
  const withKoreanCreator = mainTitle.match(/^(.+?)[,，]\s*([가-힣·.\s]{2,}):\s*[A-Za-z][\s\S]*$/u)
  if (withKoreanCreator && sameCreator(withKoreanCreator[2])) mainTitle = withKoreanCreator[1]
  const withEnglishCreator = mainTitle.match(/^(.+?)\.\s+([A-Z][a-zÀ-ÖØ-öø-ÿ.'’\-]+(?:\s+[A-Z][a-zÀ-ÖØ-öø-ÿ.'’\-]+)+)$/u)
  if (withEnglishCreator && sameCreator(withEnglishCreator[2])) mainTitle = withEnglishCreator[1]
  // 장정 표기만 뗀다. 권수·축약·합본·학습서와 부제는 작품 범위 대조에 필요하다.
  mainTitle = mainTitle.replace(/\s*\((?:양장본(?:\s+Hardcover)?|Hardcover|Paperback|반양장|무선제본)\)\s*$/iu, '')
  return mainTitle.trim()
}

/*
  카카오 contents는 개행 없이 공백 런으로 줄바꿈을 표기한다 — 2~3칸이 줄급, 4칸 이상이 덩어리급이다.
  화면 규약(\n = 붙는 줄, \n\n = 문단)에 맞춰 복원하고, 큰 간격은 표식(\n\n\n)으로 남긴다.
*/
export function normalizeKakaoContents(contents: string): string {
  return decodeHtmlEntities(contents.replace(/<[^>]+>/g, ' '))
    .replace(/\r\n?/g, '\n')
    .replace(/[^\S\n]{4,}/g, '\n\n\n')
    .replace(/[^\S\n]{2,3}/g, '\n')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .trim()
}

// 카카오 응답에 저자가 아예 비어 있는 판본 가운데, 서점 서지와 같은 간행본의 다른 권으로 저자를 확인한 판본만 적는다.
// ISBN13과 다음 책 ID가 모두 맞고 저자 목록이 비어 있을 때만 채운다. 다른 저자가 적힌 응답은 바꾸지 않는다.
const REVIEWED_MISSING_AUTHORS: Readonly<Record<string, { bookId: string; creator: string }>> = {
  // 소설 공자 1 (시간여행, 2019). 같은 간행본 2권의 카카오 응답과 YES24 1권 서지가 모두 우쾌제 저다.
  // https://www.yes24.com/Product/Goods/70931877 · https://www.yes24.com/Product/Goods/75446308
  '9791185346922': { bookId: '4903206', creator: '우쾌제' },
  // 아래 다섯 판본은 같은 ISBN13의 YES24 상품 서지로 저자를 확인했다(26.11.09). 번역자는 넣지 않는다.
  // 팁 프롬 더 탑 (디플롯, 2026) https://www.yes24.com/product/goods/180948324
  '9791193591499': { bookId: '7152433', creator: '켄 양, 클리퍼드 피어슨, 라그다 알하얄리' },
  // 세계사 만물관 (윌북, 2022) https://www.yes24.com/product/goods/112255790
  '9791155815090': { bookId: '6151145', creator: '피에르 싱가라벨루, 실뱅 브네르' },
  // 십대부터 읽는 천자문에 담긴 과학 (바퀴달린집, 2026) https://www.yes24.com/product/goods/183810918
  '9791199779600': { bookId: '7186532', creator: '신규진' },
  // 흔한햄 1 (위즈덤하우스, 2024) https://www.yes24.com/product/goods/128849991
  '9791171712052': { bookId: '6679754', creator: '잇선' },
  // 고사성어 이야기 조나라 편 1: 한단학보 (이담북스, 2018) https://www.yes24.com/product/goods/61305249
  '9788926882993': { bookId: '444664', creator: '저우궁신' },
  // 신의 탑 1 (영컴, 2019) https://www.yes24.com/product/goods/82131193 (26.11.10)
  '9791190153171': { bookId: '5124236', creator: 'SIU' },
  // 추기경 김수환 (가톨릭출판사, 2025) 회고록 개정판. YES24 서지는 「김수환 저/조한건 감수」다(26.11.11).
  // https://www.yes24.com/product/goods/163307429
  '9788932119809': { bookId: '7068136', creator: '김수환' },
  // 아래 네 판본은 같은 ISBN13의 YES24 상품 서지로 저자를 확인했다(26.11.22). 번역자는 넣지 않는다.
  // 화산귀환 1 (에이템포미디어, 2023) 「STUDIO LICO 글그림/비가 원저」 https://www.yes24.com/product/goods/116963008
  '9791169630436': { bookId: '6265208', creator: 'STUDIO LICO, 비가' },
  // GOGO 몬스터 (문학동네, 2025) 「마츠모토 타이요 글,그림/천강원 역」 https://www.yes24.com/product/goods/153611939
  '9791141611361': { bookId: '7021228', creator: '마츠모토 타이요' },
  // 시동 1 (더오리진, 2019) 「조금산 글,그림」 https://www.yes24.com/product/goods/84188399
  '9788950984328': { bookId: '5141938', creator: '조금산' },
  // 외계인 인터뷰 (아이커넥, 2013) 「로렌스 R. 스펜서 편/유리타역」 https://www.yes24.com/product/goods/11268008
  '9788996671022': { bookId: '1464865', creator: '로렌스 R. 스펜서' },
}

function reviewedMissingAuthor(isbn: string, url: string): string {
  const review = REVIEWED_MISSING_AUTHORS[isbn]
  if (!review) return ''
  try { return new URL(url).searchParams.get('bookId') === review.bookId ? review.creator : '' } catch { return '' }
}

function toResult(book: KakaoBook): KakaoBookSearchResult {
  const isbn = pickKakaoBookIsbn(book.isbn)
  const creator = normalizeKakaoBookCreator(book.authors, book.translators)
    || (book.authors?.length ? '' : reviewedMissingAuthor(isbn, book.url))

  return {
    externalId: isbn || book.url,
    externalSource: 'kakao_book',
    category: 'book',
    title: normalizeKakaoBookTitle(book.title, creator),
    creator,
    coverImageUrl: normalizeKakaoBookCoverUrl(book.thumbnail),
    metadata: {
      publisher: book.publisher,
      publishDate: formatPubDate(book.datetime),
      isbn,
      genre: '',
      description: normalizeKakaoContents(book.contents),
      link: book.url,
      salesStatus: book.status,
      translators: book.translators,
    },
  }
}

/** 다음 모바일 책 상세의 소개 본문을 일반 텍스트로 복원한다. */
export function parseDaumBookDescription(html: string): string | null {
  const match = html.match(
    /<div[^>]+class=["'][^"']*\binfo_desc\b[^"']*["'][^>]*>[\s\S]*?<p[^>]+class=["'][^"']*\bdesc\b[^"']*["'][^>]*>([\s\S]*?)<\/p>/i,
  )
  if (!match?.[1]) return null

  const text = decodeHtmlEntities(
    match[1]
      .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<a[^>]+class=["'][^"']*\bmore_comm2\b[^"']*["'][^>]*>[\s\S]*?<\/a>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    // <br> 넷 이상의 큰 간격은 덩어리 경계 표식(\n\n\n)으로 남긴다 — \n\n으로 접으면 문단 경계와 시 구절이 구별되지 않는다
    .replace(/\n{4,}/g, '\n\n\n')
    .trim()

  // 성인 도서는 소개 자리에 인증 안내를 내려 준다. 소개 누락과 같게 다룬다.
  return text && text !== DAUM_ADULT_NOTICE ? text : null
}

export function getDaumMobileDetailUrl(bookUrl: string): string | null {
  try {
    const source = new URL(bookUrl)
    if (source.protocol !== 'https:' || source.username || source.password || source.port
      || !['search.daum.net', 'm.search.daum.net'].includes(source.hostname)
      || source.pathname !== '/search') return null
    const bookId = source.searchParams.get('bookId')
    if (!bookId || !/^\d+$/.test(bookId)) return null

    const detail = new URL('https://m.search.daum.net/search')
    detail.searchParams.set('w', 'bookpage')
    detail.searchParams.set('bookId', bookId)
    detail.searchParams.set('tab', 'introduction')
    detail.searchParams.set('q', source.searchParams.get('q') ?? '')
    return detail.toString()
  } catch {
    return null
  }
}

/** 지정한 다음 책 상세만 조회한다. 장애는 정상적인 소개 누락과 구별한다. */
export async function fetchDaumBookDescription(bookUrl: string): Promise<string | null> {
  const detailUrl = getDaumMobileDetailUrl(bookUrl)
  if (!detailUrl) throw new Error('Invalid Daum book URL')

  const response = await fetch(detailUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    redirect: 'error',
  })
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`Daum book HTTP error: ${response.status}`)
  const html = await response.text()
  // 다음은 차단 안내도 HTTP 200으로 보내므로 정상적인 소개 누락과 구별한다.
  if (/location\.replace\(\s*["']https:\/\/captcha\.search\.daum\.net\/show\?/i.test(html)) {
    throw new Error('Daum book lookup blocked by CAPTCHA')
  }
  return parseDaumBookDescription(html)
}

async function fetchFullBookDescription(bookUrl: string): Promise<string | null> {
  try {
    return await fetchDaumBookDescription(bookUrl)
  } catch {
    return null
  }
}

async function fetchBooks(params: URLSearchParams): Promise<{
  items: KakaoBookSearchResult[]
  total: number
  hasMore: boolean
}> {
  const response = await fetch(`${KAKAO_BOOK_API_URL}?${params}`, {
    headers: { Authorization: `KakaoAK ${KAKAO_REST_API_KEY!}` },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    redirect: 'error',
  })

  if (!response.ok) {
    throw new Error(`카카오 도서 API 오류: ${response.status}`)
  }

  const data: KakaoSearchResponse = await response.json()
  const documents = data.documents || []

  return {
    items: documents.map(toResult),
    total: data.meta?.total_count ?? documents.length,
    hasMore: !(data.meta?.is_end ?? true),
  }
}

/**
 * 도서 검색.
 *
 * 검색어가 ISBN 하나뿐이면 ISBN 지정 검색으로 전환한다.
 * (콘텐츠 상세·메타 재조회가 ISBN을 그대로 넘기므로 정확도가 올라간다)
 */
export async function searchBooks(
  query: string,
  page: number = 1
): Promise<{
  items: KakaoBookSearchResult[]
  total: number
  hasMore: boolean
}> {
  if (!KAKAO_REST_API_KEY) {
    throw new Error('카카오 API 키가 설정되지 않았습니다. .env 파일에 KAKAO_REST_API_KEY를 설정해주세요.')
  }

  const size = 20
  // 카카오는 page 1~50만 허용한다
  const safePage = Math.min(Math.max(page, 1), 50)

  if (isIsbnQuery(query)) {
    return fetchBooks(
      new URLSearchParams({
        query: query.replace(/[\s-]/g, ''),
        target: 'isbn',
        size: String(size),
        page: String(safePage),
      })
    )
  }

  // "제목 - 저자" 형식은 하이픈을 공백으로 바꿔 통합 질의한다
  const normalizedQuery = query.trim().replace(/\s*[-–—]\s*/g, ' ')

  return fetchBooks(
    new URLSearchParams({
      query: normalizedQuery,
      size: String(size),
      page: String(safePage),
      sort: 'accuracy',
    })
  )
}

/** 카카오 검색 API에서 같은 ISBN의 책만 조회한다. 다음 상세에는 접속하지 않는다. */
export async function getKakaoBookByIsbn(
  isbn: string,
): Promise<KakaoBookSearchResult | null> {
  const compact = toIsbn13(isbn)
  if (!compact) return null

  const result = await searchBooks(compact, 1)
  const book = result.items.find(
    book => toIsbn13(book.metadata.isbn) === compact || toIsbn13(book.externalId) === compact,
  )
  return book ?? null
}

/** ISBN으로 같은 출판본을 조회하고, 다음 상세에서 받은 소개도 함께 돌려준다. */
export async function getBookByIsbnWithFullDescription(
  isbn: string,
): Promise<KakaoBookIsbnLookup | null> {
  const book = await getKakaoBookByIsbn(isbn)
  if (!book) return null

  const fullDescription = await fetchFullBookDescription(book.metadata.link)
  if (!fullDescription || fullDescription.length <= book.metadata.description.length) {
    return { book, fullDescription }
  }

  return {
    fullDescription,
    book: {
      ...book,
      metadata: {
        ...book.metadata,
        description: fullDescription,
      },
    },
  }
}

/** ISBN으로 단건 조회. 없으면 null */
export async function getBookByIsbn(isbn: string): Promise<KakaoBookSearchResult | null> {
  return (await getBookByIsbnWithFullDescription(isbn))?.book ?? null
}

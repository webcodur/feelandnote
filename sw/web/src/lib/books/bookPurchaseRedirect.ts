import { AFFILIATE_PLATFORMS, type AffiliateLink } from '@/constants/affiliatePlatforms'
import { normalizePurchaseIsbn } from './yes24Purchase'

export interface BookPurchaseRecord {
  contentId: string
  type: string
  locale: string
  editionId?: number
  isbn?: string | null
  title?: string | null
  creator?: string | null
}

export const BOOK_PURCHASE_REDIRECT_HEADERS = {
  'Cache-Control': 'private, no-store, max-age=0',
  'X-Robots-Tag': 'noindex, nofollow',
} as const

export function getBookPurchaseFallback(contentId: string): string {
  return `/content/${encodeURIComponent(contentId)}?category=book`
}

function yes24Search(record: BookPurchaseRecord): string {
  const isbn = normalizePurchaseIsbn(record.isbn)
  const query = isbn ?? [record.title, record.creator].filter(value => typeof value === 'string' && value.trim()).join(' ').trim()
  if (!query) return getBookPurchaseFallback(record.contentId)
  // Same official search path used by constants/platformLinks.ts; encode title/author safely.
  const url = new URL('https://www.yes24.com/Product/Search')
  url.search = new URLSearchParams({ domain: 'BOOK', query }).toString()
  return url.href
}

/** 링크프라이스 매체 추적 ID — 링크에 항상 드러나는 공개 값이라 상수로 둔다. 머천트 kbbook(인터넷교보문고) 자동승인 완료 */
export const LINKPRICE_TRACKING_ID = 'A100707726'

/** 쿠팡 파트너스 추적 ID — 파트너스 링크의 lptag에 실리는 공개 값이다(2026-12-09 최종 승인) */
export const COUPANG_PARTNERS_ID = 'AF1873107'
/** 쿠팡 파트너스의 검색 경유지. 여기를 거쳐야 쿠팡이 클릭을 기록하고 24시간 추적 쿠키를 심는다 */
const COUPANG_SEARCH_GATEWAY = '/re/AFFSRP'

type LinkPriceMerchant = 'kbbook'

/** 링크프라이스 딥링크 — tu가 최종 목적지. 딥링크는 AC가 만들어 준 형식 그대로다 */
export function linkPriceUrl(merchant: LinkPriceMerchant, destination: string): string {
  const url = new URL('https://linkmoa.kr/click.php')
  url.search = new URLSearchParams({ m: merchant, a: LINKPRICE_TRACKING_ID, l: '9999', l_cd1: '3', l_cd2: '0', tu: destination }).toString()
  return url.href
}

/** 예스24 애드온이 단 제휴 주소인가 — apis.yes24.com/a/<userKey>/goods/<상품번호> 형태만 수수료가 붙는다 */
export function isYes24AffiliateUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' && parsed.hostname === 'apis.yes24.com' && parsed.pathname.startsWith('/a/')
  } catch { return false }
}

/** 우리가 만든 링크프라이스 경유 주소인가 — 제휴 링크 표시(sponsored) 판별에 쓴다 */
export function isLinkPriceUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' && parsed.hostname === 'linkmoa.kr' && parsed.pathname === '/click.php'
      && parsed.searchParams.get('a') === LINKPRICE_TRACKING_ID
  } catch { return false }
}

/** 교보문고 상품 주소는 자체 상품번호(S…)라 ISBN으로 못 만든다.
    barcode 인자를 단 detailViewKor 주소가 서점 서버에서 같은 ISBN의 상품 페이지로 넘겨준다.
    만들어진 주소는 링크프라이스 딥링크로 감싸 수수료가 잡히게 한다(최대 3.5%, 인정 1일, 앱 제외). */
export function kyoboBookLink(record: Pick<BookPurchaseRecord, 'isbn' | 'title' | 'creator'>): AffiliateLink | null {
  const isbn = normalizePurchaseIsbn(record.isbn)
  if (isbn) {
    const url = new URL('https://www.kyobobook.co.kr/product/detailViewKor.laf')
    url.search = new URLSearchParams({ ejkGb: 'KOR', mallGb: 'KOR', barcode: isbn }).toString()
    return { platform: 'kyobo', url: linkPriceUrl('kbbook', url.href) }
  }
  const query = [record.title, record.creator].filter(value => typeof value === 'string' && value.trim()).join(' ').trim()
  if (!query) return null
  // Same official search path used by constants/platformLinks.ts.
  const url = new URL('https://search.kyobobook.co.kr/search')
  url.search = new URLSearchParams({ keyword: query }).toString()
  return { platform: 'kyobo', url: linkPriceUrl('kbbook', url.href), linkKind: 'search' }
}

/** 우리 추적 ID가 실린 쿠팡 파트너스 주소인가 — 제휴 링크 표시(sponsored) 판별에 쓴다 */
export function isCoupangPartnersUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' && parsed.hostname === 'link.coupang.com' && parsed.pathname === COUPANG_SEARCH_GATEWAY && parsed.searchParams.get('lptag') === COUPANG_PARTNERS_ID
  } catch { return false }
}

/** 쿠팡 상품 주소는 자체 상품번호라 ISBN으로 못 만든다 — ISBN·제목 검색 페이지로 잇는다.
    파트너스 검색 경유지(link.coupang.com/re/AFFSRP)에 추적 ID와 검색어를 실어 보낸다. 책마다 단축 링크를 따로 만들지 않아도 된다.
    쿠팡 검색 주소(www.coupang.com/np/search)에 lptag를 직접 붙이면 경유지를 건너뛰어 쿠팡이 클릭을 기록할 자리가 없다. */
export function coupangBookLink(record: Pick<BookPurchaseRecord, 'isbn' | 'title' | 'creator'>): AffiliateLink | null {
  // 쿠팡은 ISBN 숫자를 상품 검색어로 못 알아보는 책이 많아 「검색결과가 없습니다」로 끝난다(2026-12-09 확인).
  // 제목과 첫 저자로 찾고, 제목이 없을 때만 ISBN을 쓴다. 제목만 넣으면 「인플루엔서」→독감 키트, 「클린 코드」→곰팡이 제거제처럼
  // 같은 낱말의 다른 상품이 맨 위에 뜬다. 저자를 붙이면 쿠팡에 있는 책은 맨 위로 온다(2026-12-12 여덟 권 비교).
  // 저자는 첫 사람만 쓴다 — 공저자를 다 넣으면 후보가 좁아진다. 경유지는 도서 분류 지정값(component)을 버리므로 검색어로만 좁힐 수 있다.
  const title = typeof record.title === 'string' ? record.title.trim() : ''
  const author = typeof record.creator === 'string' ? record.creator.split(/[,;·/|]| 외 | 등 /)[0].trim() : ''
  const query = title ? [title, author].filter(Boolean).join(' ') : normalizePurchaseIsbn(record.isbn)
  if (!query) return null
  const url = new URL(COUPANG_SEARCH_GATEWAY, 'https://link.coupang.com')
  url.search = new URLSearchParams({ lptag: COUPANG_PARTNERS_ID, pageKey: query }).toString()
  return { platform: 'coupang', url: url.href, linkKind: 'search' }
}

/** 알라딘은 수익 계약이 없다 — TTB·링크프라이스가 열리기 전까지 서점 선택지로만 세우는 일반 링크다.
    저장 ISBN은 서점이 상품 페이지로 넘겨주는 wproduct 주소로, 없으면 제목·저자 검색으로 잇는다 */
export function aladinBookLink(record: Pick<BookPurchaseRecord, 'isbn' | 'title' | 'creator'>): AffiliateLink | null {
  const isbn = normalizePurchaseIsbn(record.isbn)
  if (isbn) {
    const url = new URL('https://www.aladin.co.kr/shop/wproduct.aspx')
    url.search = new URLSearchParams({ ISBN: isbn }).toString()
    return { platform: 'aladin', url: url.href }
  }
  const query = [record.title, record.creator].filter(value => typeof value === 'string' && value.trim()).join(' ').trim()
  if (!query) return null
  const url = new URL('https://www.aladin.co.kr/search/wsearchresult.aspx')
  url.search = new URLSearchParams({ SearchTarget: 'Book', SearchWord: query }).toString()
  return { platform: 'aladin', url: url.href, linkKind: 'search' }
}

/** 소속이 어긋난 기록은 null — 다른 판본을 대신 파는 폴백은 두지 않는다 */
function usableKoBookRecord(
  contentId: string,
  editionId: number | undefined,
  record: BookPurchaseRecord | null,
): record is BookPurchaseRecord {
  return Boolean(record) && record!.contentId === contentId && record!.type === 'BOOK'
    && record!.locale === 'ko' && record!.editionId === editionId
}

/** Return null for mismatched ownership; never buy a different edition as a fallback. */
export async function resolveBookPurchaseRedirect(
  contentId: string,
  editionId: number | undefined,
  record: BookPurchaseRecord | null,
  getYes24: () => Promise<AffiliateLink | null>,
): Promise<string | null> {
  if (!usableKoBookRecord(contentId, editionId, record)) return null
  try {
    const yes24 = await getYes24()
    if (yes24?.platform === 'yes24') return yes24.url // The ISBN lookup validates the exact YES24 product URL.
  } catch { /* The same seller's search remains usable when its API is unavailable. */ }
  return yes24Search(record)
}

/** 교보문고는 별도 상품 조회 API가 없다 — 저장 ISBN은 바코드 상품 주소로, 없으면 제목·저자 검색으로 잇는다 */
export function resolveKyoboPurchaseRedirect(
  contentId: string,
  editionId: number | undefined,
  record: BookPurchaseRecord | null,
): string | null {
  if (!usableKoBookRecord(contentId, editionId, record)) return null
  return kyoboBookLink(record)?.url ?? getBookPurchaseFallback(contentId)
}

/** 쿠팡은 추적 ID가 실린 파트너스 검색 주소로 잇는다 */
export function resolveCoupangPurchaseRedirect(
  contentId: string,
  editionId: number | undefined,
  record: BookPurchaseRecord | null,
): string | null {
  if (!usableKoBookRecord(contentId, editionId, record)) return null
  return coupangBookLink(record)?.url ?? getBookPurchaseFallback(contentId)
}

/** 알라딘은 제휴가 없어 경유도 일반 링크로 끝난다 — 나중에 제휴가 붙으면 같은 경유가 갈아탄다 */
export function resolveAladinPurchaseRedirect(
  contentId: string,
  editionId: number | undefined,
  record: BookPurchaseRecord | null,
): string | null {
  if (!usableKoBookRecord(contentId, editionId, record)) return null
  return aladinBookLink(record)?.url ?? getBookPurchaseFallback(contentId)
}

/** 플랫폼 이름 대신 실제 추적 주소를 확인한다. 풀지 않은 주소는 비제휴라고 단정하지 않는다. */
export function purchaseAffiliation(link: AffiliateLink): 'affiliate' | 'ordinary' | 'unknown' {
  if (isYes24AffiliateUrl(link.url) || isLinkPriceUrl(link.url) || isCoupangPartnersUrl(link.url)) return 'affiliate'
  try {
    const url = new URL(link.url, 'https://feelandnote.local')
    if (link.url.startsWith('/api/books/purchase/')) {
      const seller = url.searchParams.get('seller') ?? 'yes24'
      if (seller === 'amazon') return 'affiliate'
      if (seller === 'kyobo' || seller === 'coupang') return 'affiliate'
      return seller === 'yes24' ? 'unknown' : 'ordinary'
    }
    if (link.platform === 'amazon') {
      if (/^(www\.)?amazon\.com$/.test(url.hostname) && url.searchParams.get('tag') === AFFILIATE_PLATFORMS.amazon.tag) return 'affiliate'
      if (url.hostname === 'amzn.to' || url.searchParams.has('tag')) return 'unknown'
    }
    if (link.platform === 'coupang' && url.hostname === 'link.coupang.com') return 'unknown'
    return 'ordinary'
  } catch { return 'unknown' }
}

export function isAffiliatePurchaseLink(link: AffiliateLink): boolean {
  return purchaseAffiliation(link) === 'affiliate'
}

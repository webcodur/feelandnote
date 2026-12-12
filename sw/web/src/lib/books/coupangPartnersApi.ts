import { createHmac } from 'node:crypto'

/** 쿠팡 파트너스 Open API의 상품 검색. 키는 서버 환경 변수에만 둔다(docs/project/platform/platform-04-env-vars.md). */
const API_ORIGIN = 'https://api-gateway.coupang.com'
const SEARCH_PATH = '/v2/providers/affiliate_open_api/apis/openapi/v1/products/search'
const FOUND_TTL = 24 * 60 * 60 * 1000
/** 못 찾았거나 호출이 실패한 책은 한 시간 뒤에 다시 묻는다. 그동안은 검색 결과 페이지로 보낸다. */
const MISSING_TTL = 60 * 60 * 1000
const TIMEOUT = 2500

export interface CoupangProduct { productName?: unknown; categoryName?: unknown; productUrl?: unknown }

const cache = new Map<string, { url: string | null; expires: number }>()
const compact = (value: string) => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

/** 검색 결과에서 그 책의 낱권 상품 하나를 고른다.
    쿠팡에 없는 책을 찾으면 API가 베개·과자 같은 무관한 추천 상품을 돌려주므로, 도서 분류이고 상품명에 제목이 들어 있을 때만 받는다.
    묶음·중고·원서는 다른 물건이라 거른다. */
export function pickCoupangBookProduct(products: CoupangProduct[], title: string): string | null {
  const wanted = compact(title)
  if (!wanted) return null
  for (const product of products) {
    const { productName: name, categoryName: category, productUrl: url } = product
    if (typeof name !== 'string' || typeof category !== 'string' || typeof url !== 'string') continue
    if (!category.includes('도서') || !compact(name).includes(wanted)) continue
    if (/세트|전\s*\d+\s*권|\+|중고|영문도서|원서/.test(name)) continue
    try {
      const parsed = new URL(url)
      if (parsed.protocol === 'https:' && parsed.hostname === 'link.coupang.com') return parsed.href
    } catch { /* 다음 상품을 본다 */ }
  }
  return null
}

/** 제목과 첫 저자로 쿠팡 상품을 찾아 수수료가 잡히는 상품 페이지 주소를 돌려준다. 키가 없거나 못 찾으면 null이다. */
export async function findCoupangBookProduct(record: { title?: string | null; creator?: string | null }): Promise<string | null> {
  const accessKey = process.env.COUPANG_PARTNERS_ACCESS_KEY
  const secretKey = process.env.COUPANG_PARTNERS_SECRET_KEY
  const title = record.title?.trim()
  if (!accessKey || !secretKey || !title) return null
  const author = record.creator?.split(/[,;·/|]| 외 | 등 /)[0].trim()
  const keyword = [title, author].filter(Boolean).join(' ').slice(0, 50)
  const cached = cache.get(keyword)
  if (cached && cached.expires > Date.now()) return cached.url
  let url: string | null = null
  try {
    const query = `keyword=${encodeURIComponent(keyword)}&limit=10`
    const signedDate = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z').slice(2)
    const signature = createHmac('sha256', secretKey).update(`${signedDate}GET${SEARCH_PATH}${query}`).digest('hex')
    const response = await fetch(`${API_ORIGIN}${SEARCH_PATH}?${query}`, {
      headers: { Authorization: `CEA algorithm=HmacSHA256, access-key=${accessKey}, signed-date=${signedDate}, signature=${signature}` },
      signal: AbortSignal.timeout(TIMEOUT), cache: 'no-store',
    })
    const body = response.ok ? await response.json() as { data?: { productData?: CoupangProduct[] } } : null
    url = pickCoupangBookProduct(body?.data?.productData ?? [], title)
  } catch { /* 검색 결과 페이지로 보낸다 */ }
  cache.set(keyword, { url, expires: Date.now() + (url ? FOUND_TTL : MISSING_TTL) })
  return url
}

import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import ts from 'typescript'
import * as redirects from './bookPurchaseRedirect'
import { isYes24PurchaseRequest } from './yes24Purchase'
import { getBookPurchaseHref } from './bookPurchaseHref'
import { aladinBookLink, BOOK_PURCHASE_REDIRECT_HEADERS, coupangBookLink, isAffiliatePurchaseLink, kyoboBookLink, resolveAladinPurchaseRedirect, resolveBookPurchaseRedirect, resolveCoupangPurchaseRedirect, resolveKyoboPurchaseRedirect, type BookPurchaseRecord } from './bookPurchaseRedirect'

const id = 'c53aab37-7ed8-42b6-9f06-929b8825c006'
const record: BookPurchaseRecord = { contentId: id, type: 'BOOK', locale: 'ko' }
const yes24 = { platform: 'yes24' as const, url: 'https://www.yes24.com/product/goods/123' }

test('purchase href keeps edition identity and response must never be cached or indexed', () => {
  assert.equal(getBookPurchaseHref(id), `/api/books/purchase/${id}`)
  assert.equal(getBookPurchaseHref(id, 23), `/api/books/purchase/${id}?editionId=23`)
  assert.equal(getBookPurchaseHref(id, 23, 'yes24'), `/api/books/purchase/${id}?editionId=23&seller=yes24`)
  assert.equal(getBookPurchaseHref(id, undefined, 'yes24'), `/api/books/purchase/${id}?seller=yes24`)
  assert.equal(getBookPurchaseHref(id, 23, 'kyobo'), `/api/books/purchase/${id}?editionId=23&seller=kyobo`)
  assert.equal(getBookPurchaseHref(id, 23, 'coupang'), `/api/books/purchase/${id}?editionId=23&seller=coupang`)
  assert.equal(getBookPurchaseHref(id, 23, 'aladin'), `/api/books/purchase/${id}?editionId=23&seller=aladin`)
  assert.match(BOOK_PURCHASE_REDIRECT_HEADERS['Cache-Control'], /no-store/)
  assert.equal(BOOK_PURCHASE_REDIRECT_HEADERS['X-Robots-Tag'], 'noindex, nofollow')
})
test('YES24-specific links never redirect to Coupang when the API is unavailable', async () => {
  const withIsbn = { ...record, isbn: '9788966260959', title: '클린 코드', creator: '로버트 마틴' }
  const available = await resolveBookPurchaseRedirect(id, undefined, withIsbn, async () => yes24)
  assert.equal(available, yes24.url)
  for (const lookup of [async () => null, async () => { throw new Error('Unavailable') }]) {
    const target = new URL((await resolveBookPurchaseRedirect(id, undefined, withIsbn, lookup))!)
    assert.equal(target.hostname, 'www.yes24.com')
    assert.equal(target.pathname, '/Product/Search')
    assert.equal(target.searchParams.get('query'), '9788966260959')
  }
  const noIsbn = { ...record, title: '기억 & 기록', creator: '작가 이름' }
  const target = new URL((await resolveBookPurchaseRedirect(id, undefined, noIsbn, async () => null))!)
  assert.equal(target.searchParams.get('query'), '기억 & 기록 작가 이름')
  assert.equal(target.searchParams.size, 2)
})
test('absence of stored Korean ISBN and title returns the content instead of guessing an edition', async () => {
  assert.equal(await resolveBookPurchaseRedirect(id, undefined, record, async () => null), `/content/${id}?category=book`)
})
test('wrong content, language, type, or edition cannot use another edition as fallback', async () => {
  for (const changed of [null, { ...record, contentId: 'other' }, { ...record, locale: 'en' }, { ...record, type: 'VIDEO' }, { ...record, editionId: 2 }]) {
    let called = false
    assert.equal(await resolveBookPurchaseRedirect(id, undefined, changed, async () => { called = true; return yes24 }), null)
    assert.equal(called, false)
    assert.equal(resolveKyoboPurchaseRedirect(id, undefined, changed), null)
  }
  assert.equal(await resolveBookPurchaseRedirect(id, 2, record, async () => yes24), null)
  assert.equal(await resolveBookPurchaseRedirect(id, 2, { ...record, editionId: 2 }, async () => null), `/content/${id}?category=book`)
  assert.equal(resolveKyoboPurchaseRedirect(id, 2, record), null)
})

test('kyobo link wraps the bookstore barcode product URL in the LinkPrice gateway, else title search', () => {
  const product = kyoboBookLink({ isbn: '9788966260959', title: '클린 코드' })!
  const gateway = new URL(product.url)
  assert.equal(gateway.hostname, 'linkmoa.kr')
  assert.equal(gateway.pathname, '/click.php')
  assert.equal(gateway.searchParams.get('m'), 'kbbook')
  assert.equal(gateway.searchParams.get('a'), 'A100707726')
  const productUrl = new URL(gateway.searchParams.get('tu')!)
  assert.equal(productUrl.hostname, 'www.kyobobook.co.kr')
  assert.equal(productUrl.pathname, '/product/detailViewKor.laf')
  assert.equal(productUrl.searchParams.get('barcode'), '9788966260959')
  assert.equal(product.linkKind, undefined)
  const searched = kyoboBookLink({ title: '기억 & 기록', creator: '작가 이름' })!
  const searchUrl = new URL(new URL(searched.url).searchParams.get('tu')!)
  assert.equal(searchUrl.hostname, 'search.kyobobook.co.kr')
  assert.equal(searchUrl.searchParams.get('keyword'), '기억 & 기록 작가 이름')
  assert.equal(searched.linkKind, 'search')
  assert.equal(kyoboBookLink({}), null)
  assert.equal(kyoboBookLink({ isbn: 'invalid-isbn' }), null)
})

test('coupang link is a search URL carrying the Partners tracking id', () => {
  const withIsbn = coupangBookLink({ isbn: '9788966260959', title: '클린 코드' })!
  const searched = coupangBookLink({ title: '기억 & 기록', creator: '작가 이름' })!
  assert.equal(withIsbn.linkKind, 'search')
  const url = new URL(withIsbn.url)
  assert.equal(url.hostname, 'link.coupang.com')
  assert.equal(url.pathname, '/re/AFFSRP')
  // 쿠팡은 ISBN 숫자를 못 알아보는 책이 있어 제목과 첫 저자로 찾는다.
  assert.equal(url.searchParams.get('pageKey'), '클린 코드')
  assert.equal(url.searchParams.get('lptag'), 'AF1873107')
  assert.equal(new URL(searched.url).searchParams.get('pageKey'), '기억 & 기록 작가 이름')
  // 공저자는 첫 사람만 붙인다.
  assert.equal(new URL(coupangBookLink({ title: '인플루엔서', creator: '조셉 그레니, 케리 패터슨' })!.url).searchParams.get('pageKey'), '인플루엔서 조셉 그레니')
  assert.equal(new URL(searched.url).searchParams.get('lptag'), 'AF1873107')
  assert.equal(new URL(coupangBookLink({ isbn: '9788966260959' })!.url).searchParams.get('pageKey'), '9788966260959')
  assert.equal(coupangBookLink({}), null)
})

test('aladin link resolves ISBN to the bookstore product page, else title search', () => {
  const product = aladinBookLink({ isbn: '9788966260959', title: '클린 코드' })!
  const productUrl = new URL(product.url)
  assert.equal(productUrl.hostname, 'www.aladin.co.kr')
  assert.equal(productUrl.pathname, '/shop/wproduct.aspx')
  assert.equal(productUrl.searchParams.get('ISBN'), '9788966260959')
  assert.equal(product.linkKind, undefined)
  const searched = aladinBookLink({ title: '기억 & 기록', creator: '작가 이름' })!
  const searchUrl = new URL(searched.url)
  assert.equal(searchUrl.hostname, 'www.aladin.co.kr')
  assert.equal(searchUrl.pathname, '/search/wsearchresult.aspx')
  assert.equal(searchUrl.searchParams.get('SearchWord'), '기억 & 기록 작가 이름')
  assert.equal(searched.linkKind, 'search')
  assert.equal(aladinBookLink({}), null)
})

test('coupang redirect reaches the Partners search page', () => {
  const withIsbn = { ...record, editionId: 2, isbn: '9791158881931', title: 'HHhH' }
  const target = resolveCoupangPurchaseRedirect(id, 2, withIsbn)!
  const url = new URL(target)
  assert.equal(url.hostname, 'link.coupang.com')
  assert.equal(url.pathname, '/re/AFFSRP')
  assert.equal(url.searchParams.get('pageKey'), 'HHhH')
  assert.equal(url.searchParams.get('lptag'), 'AF1873107')
  assert.equal(resolveCoupangPurchaseRedirect(id, undefined, { ...record, contentId: 'other' }), null)
  assert.equal(resolveCoupangPurchaseRedirect(id, undefined, record), `/content/${id}?category=book`)
})

test('aladin redirect resolves the stored ISBN to the product page without a commission', () => {
  const withIsbn = { ...record, editionId: 2, isbn: '9791158881931', title: 'HHhH' }
  const target = new URL(resolveAladinPurchaseRedirect(id, 2, withIsbn)!)
  assert.equal(target.hostname, 'www.aladin.co.kr')
  assert.equal(target.searchParams.get('ISBN'), '9791158881931')
  assert.equal(resolveAladinPurchaseRedirect(id, undefined, { ...record, contentId: 'other' }), null)
  assert.equal(resolveAladinPurchaseRedirect(id, undefined, record), `/content/${id}?category=book`)
})

test('affiliate flag follows the actual commission, not the store name', () => {
  assert.equal(isAffiliatePurchaseLink({ platform: 'kyobo', url: 'https://linkmoa.kr/click.php?m=kbbook&a=A100707726' }), true)
  assert.equal(isAffiliatePurchaseLink({ platform: 'amazon', url: 'https://www.amazon.com/s?k=x' }), false)
  assert.equal(isAffiliatePurchaseLink({ platform: 'amazon', url: 'https://www.amazon.com/s?k=x&tag=feelandnote-20' }), true)
  assert.equal(isAffiliatePurchaseLink({ platform: 'kyobo', url: 'https://product.kyobobook.co.kr/detail/S000001' }), false)
  assert.equal(isAffiliatePurchaseLink({ platform: 'kyobo', url: '/api/books/purchase/abc?seller=kyobo' }), true)
  assert.equal(isAffiliatePurchaseLink({ platform: 'yes24', url: 'https://apis.yes24.com/a/key/goods/1' }), true)
  assert.equal(isAffiliatePurchaseLink({ platform: 'yes24', url: 'https://www.yes24.com/Product/Search?query=x' }), false)
  const coupangSearch = coupangBookLink({ isbn: '9791158881931' })!
  assert.equal(isAffiliatePurchaseLink(coupangSearch), true)
  assert.equal(isAffiliatePurchaseLink({ platform: 'coupang', url: 'https://www.coupang.com/np/search?q=x' }), false)
  assert.equal(isAffiliatePurchaseLink({ platform: 'coupang', url: '/api/books/purchase/abc?seller=coupang' }), true)
  assert.equal(isAffiliatePurchaseLink(aladinBookLink({ isbn: '9791158881931' })!), false)
  assert.equal(isAffiliatePurchaseLink({ platform: 'aladin', url: 'https://www.aladin.co.kr/shop/wproduct.aspx?ISBN=1' }), false)
})

test('kyobo redirect uses the stored edition ISBN and falls back to the content page without identifiers', () => {
  const withIsbn = { ...record, editionId: 2, isbn: '9791158881931', title: 'HHhH' }
  const target = new URL(resolveKyoboPurchaseRedirect(id, 2, withIsbn)!)
  assert.equal(target.hostname, 'linkmoa.kr')
  assert.equal(new URL(target.searchParams.get('tu')!).searchParams.get('barcode'), '9791158881931')
  assert.equal(resolveKyoboPurchaseRedirect(id, undefined, record), `/content/${id}?category=book`)
})

const compiled = ts.transpileModule(readFileSync(new URL('../../app/api/books/purchase/[contentId]/route.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText
function routeFixture() {
  const rows: Record<string, unknown> = {
    contents: { id, type: 'BOOK' },
    content_locales: { content_id: id, locale: 'ko', isbn: '9788966260959', title: '클린 코드' },
    figure_book_editions: { id: 2, content_id: id, locale: 'ko', isbn: '9791158881931', title: 'HHhH' },
  }
  const queries: { table: string; filters: Record<string, unknown> }[] = []
  const mocks: Record<string, unknown> = {
    '@/lib/books/bookPurchaseRedirect': redirects,
    '@/lib/books/yes24Purchase': { isYes24PurchaseRequest },
    '@/actions/contents/getYes24PurchaseLink': { getYes24PurchaseLink: async () => null },
    '@/lib/db/static': { createStaticClient: () => ({ from: (table: string) => {
      const query = { table, filters: {} as Record<string, unknown> }
      queries.push(query)
      const result = () => ({ data: rows[table], error: null })
      const builder = { select: () => builder, eq: (key: string, value: unknown) => { query.filters[key] = value; return builder },
        maybeSingle: async () => result(), then: (resolve: (value: ReturnType<typeof result>) => unknown) => Promise.resolve(result()).then(resolve) }
      return builder
    } }) },
  }
  const loaded = { exports: {} as { GET: (request: Request, context: { params: Promise<{ contentId: string }> }) => Promise<Response> } }
  const require = createRequire(import.meta.url)
  new Function('require', 'module', 'exports', compiled)((key: string) => mocks[key] ?? require(key), loaded, loaded.exports)
  return { rows, queries, read: (query = '', contentId = id) => loaded.exports.GET(new Request(`http://localhost:3000/api/books/purchase/${contentId}${query}`), { params: Promise.resolve({ contentId }) }) }
}
test('GET rejects invalid UUID, duplicate edition, unsafe integer, and external URL parameters before DB calls', async () => {
  const f = routeFixture()
  assert.equal((await f.read('', 'isbn-not-content-id')).status, 400)
  for (const query of ['?editionId=0', '?editionId=-1', '?editionId=1.5', '?editionId=9007199254740992', '?editionId=1&editionId=2', '?url=https://evil.test', '?seller=evil', '?seller=yes24&seller=yes24']) {
    assert.equal((await f.read(query)).status, 400)
  }
  assert.equal(f.queries.length, 0)
})
test('GET seller=yes24 searches only the requested Korean edition without loading Coupang products', async () => {
  const f = routeFixture()
  const response = await f.read('?editionId=2&seller=yes24')
  assert.equal(response.status, 307)
  const location = new URL(response.headers.get('location')!)
  assert.equal(location.hostname, 'www.yes24.com')
  assert.equal(location.searchParams.get('query'), '9791158881931')
  assert.equal(f.queries.some(query => query.table === 'figure_book_purchase_options'), false)
  f.rows.figure_book_editions = { id: 2, content_id: 'other-content', locale: 'ko', isbn: '9791158881931' }
  assert.equal((await f.read('?editionId=2&seller=yes24')).status, 400)
})
test('GET seller=kyobo resolves the stored ISBN to the LinkPrice Kyobo URL without the YES24 API', async () => {
  const f = routeFixture()
  const response = await f.read('?seller=kyobo')
  assert.equal(response.status, 307)
  const location = new URL(response.headers.get('location')!)
  assert.equal(location.hostname, 'linkmoa.kr')
  assert.equal(location.searchParams.get('m'), 'kbbook')
  const destination = new URL(location.searchParams.get('tu')!)
  assert.equal(destination.hostname, 'www.kyobobook.co.kr')
  assert.equal(destination.pathname, '/product/detailViewKor.laf')
  assert.equal(destination.searchParams.get('barcode'), '9788966260959')
  const edition = await f.read('?editionId=2&seller=kyobo')
  assert.equal(new URL(new URL(edition.headers.get('location')!).searchParams.get('tu')!).searchParams.get('barcode'), '9791158881931')
  f.rows.figure_book_editions = { id: 2, content_id: 'other-content', locale: 'ko', isbn: '9791158881931' }
  assert.equal((await f.read('?editionId=2&seller=kyobo')).status, 400)
})
test('GET seller=coupang resolves to the Partners search page', async () => {
  const f = routeFixture()
  const response = await f.read('?seller=coupang')
  assert.equal(response.status, 307)
  const location = new URL(response.headers.get('location')!, 'http://localhost')
  assert.equal(location.hostname, 'link.coupang.com')
  assert.equal(location.pathname, '/re/AFFSRP')
  assert.equal(location.searchParams.get('pageKey'), '클린 코드')
  assert.equal(location.searchParams.get('lptag'), 'AF1873107')
  f.rows.figure_book_editions = { id: 2, content_id: 'other-content', locale: 'ko', isbn: '9791158881931' }
  assert.equal((await f.read('?editionId=2&seller=coupang')).status, 400)
})
test('GET seller=aladin resolves the stored ISBN to the plain bookstore product page', async () => {
  const f = routeFixture()
  const response = await f.read('?seller=aladin')
  assert.equal(response.status, 307)
  const location = new URL(response.headers.get('location')!)
  assert.equal(location.hostname, 'www.aladin.co.kr')
  assert.equal(location.pathname, '/shop/wproduct.aspx')
  assert.equal(location.searchParams.get('ISBN'), '9788966260959')
  const edition = await f.read('?editionId=2&seller=aladin')
  assert.equal(new URL(edition.headers.get('location')!).searchParams.get('ISBN'), '9791158881931')
  f.rows.figure_book_editions = { id: 2, content_id: 'other-content', locale: 'ko', isbn: '9791158881931' }
  assert.equal((await f.read('?editionId=2&seller=aladin')).status, 400)
})
test('GET uses exact stored edition filters, returns non-indexable no-store 307, and rejects ownership mismatch', async () => {
  const f = routeFixture()
  const result = await f.read('?editionId=2')
  assert.equal(result.status, 307)
  assert.equal(new URL(result.headers.get('location')!).hostname, 'www.yes24.com')
  assert.equal(new URL(result.headers.get('location')!).searchParams.get('query'), '9791158881931')
  assert.match(result.headers.get('cache-control')!, /no-store/)
  assert.equal(result.headers.get('x-robots-tag'), 'noindex, nofollow')
  assert.deepEqual(f.queries.find(query => query.table === 'figure_book_editions')?.filters, { id: 2, content_id: id, locale: 'ko' })
  f.rows.figure_book_editions = { id: 2, content_id: 'other-content', locale: 'ko' }
  assert.equal((await f.read('?editionId=2')).status, 400)
})

test('coupang product pick accepts only a single copy of the same book', async () => {
  const { pickCoupangBookProduct } = await import('./coupangPartnersApi')
  const link = (id: number) => `https://link.coupang.com/re/AFFSDP?lptag=AF1873107&pageKey=${id}`
  const book = { productName: '인플루엔서 : 조용하게 세상을 움직이는 사람들 김영사', categoryName: '도서/음반', productUrl: link(1) }
  // 쿠팡에 없는 책을 찾으면 무관한 추천 상품이 온다.
  assert.equal(pickCoupangBookProduct([{ productName: 'VERVEO 고밀도 쾌적도 호텔 베개', categoryName: '가구/홈인테리어', productUrl: link(2) }], '언리즈너블'), null)
  assert.equal(pickCoupangBookProduct([{ productName: '인플루엔서 방한모자', categoryName: '패션잡화', productUrl: link(3) }, book], '인플루엔서'), link(1))
  assert.equal(pickCoupangBookProduct([{ productName: '[전2권] 시추에이티드 + 그릿 세트', categoryName: '도서/음반', productUrl: link(4) },
    { productName: '그릿 GRIT', categoryName: '도서/음반', productUrl: link(5) }], '그릿'), link(5))
  assert.equal(pickCoupangBookProduct([{ ...book, productUrl: 'https://evil.example/a' }], '인플루엔서'), null)
  assert.equal(pickCoupangBookProduct([{ productName: '총균쇠 김영사', categoryName: '도서/음반', productUrl: link(6) }], '총, 균, 쇠'), link(6))
  assert.equal(pickCoupangBookProduct([book], ''), null)
})

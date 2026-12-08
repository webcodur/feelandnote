import assert from 'node:assert/strict'
import test from 'node:test'
import { KAKAO_BOOK_API_END_AT, koBookSource, bookSearchProvider } from './book-search-language'
import { parseYes24Author, yes24IntroductionText } from './yes24-books'

process.env.KAKAO_REST_API_KEY = 'test-only-placeholder'
process.env.YES24_API_KEY = 'test-only-placeholder'
const { searchKoBooks, getKoBookByIsbn } = await import('./book-search')

const item = {
  itemId: 23030284, title: '사피엔스', author: '유발 하라리 저/조현욱 역/이태수 감수', publisher: '김영사',
  isbn13: '9788934972464', publishDate: '20151123', itemStatus: '판매중', goodsType: '도서',
  link: 'https://www.yes24.com/product/goods/23030284', contentDetail: { bookIntroduction: '<b>인류</b>의 역사<br/>둘째 줄' },
}
const calendar = { ...item, itemId: 1, isbn13: '8809529018907', title: '탁상달력' }
const yes24 = (items: unknown[]) => Response.json({ success: true, data: { items, totalCount: 45 } })

test('provider switches to YES24 at the Kakao end time', () => {
  assert.equal(koBookSource(KAKAO_BOOK_API_END_AT - 1), 'kakao_book')
  assert.equal(koBookSource(KAKAO_BOOK_API_END_AT), 'yes24_book')
  assert.equal(bookSearchProvider('ko', KAKAO_BOOK_API_END_AT).label, '예스24')
  assert.equal(bookSearchProvider('en', KAKAO_BOOK_API_END_AT).source, 'openlibrary')
})

test('author string keeps original authors and separates translators', () => {
  assert.deepEqual(parseYes24Author('유발 하라리 저/조현욱 역/이태수 감수'), { creator: '유발 하라리', translators: ['조현욱'] })
  assert.deepEqual(parseYes24Author('STUDIO LICO 글그림/비가 원저'), { creator: 'STUDIO LICO, 비가', translators: [] })
  assert.deepEqual(parseYes24Author('로렌스 R. 스펜서 편/유리타역'), { creator: '로렌스 R. 스펜서', translators: ['유리타'] })
  assert.deepEqual(parseYes24Author('켄 양, 클리퍼드 피어슨 저'), { creator: '켄 양, 클리퍼드 피어슨', translators: [] })
  assert.equal(parseYes24Author('마츠모토 타이요 글,그림/천강원 역').creator, '마츠모토 타이요')
})

test('introduction html becomes plain text', () => {
  assert.equal(yes24IntroductionText('<b>인류</b>의 역사<br/>둘째 줄'), '인류의 역사\n둘째 줄')
  assert.equal(yes24IntroductionText('  '), null)
})

test('Kakao failure falls back to YES24 search; non-book goods are dropped', async t => {
  t.mock.method(globalThis, 'fetch', async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const url = new URL(String(input))
    if (url.hostname === 'dapi.kakao.com') return new Response('gone', { status: 401 })
    assert.equal(url.pathname, '/v1/goods/itemList')
    assert.equal(new Headers(init?.headers).get('X-Api-Key'), 'test-only-placeholder')
    return yes24([item, calendar])
  })
  const result = await searchKoBooks('사피엔스')
  assert.equal(result.items.length, 1)
  const [book] = result.items
  assert.equal(book.externalSource, 'yes24_book')
  assert.equal(book.externalId, '9788934972464')
  assert.equal(book.creator, '유발 하라리')
  assert.equal(book.coverImageUrl, 'https://image.yes24.com/goods/23030284/XL')
  assert.equal(book.metadata.publishDate, '2015-11-23')
  assert.equal(result.hasMore, true)
})

test('ISBN lookup stays on the selected provider and returns the introduction', async t => {
  t.mock.method(globalThis, 'fetch', async (input: Parameters<typeof fetch>[0]) => {
    const url = new URL(String(input))
    assert.equal(url.pathname, '/v1/goods/itemDetail')
    assert.equal(url.searchParams.get('detail'), 'Y')
    return yes24([item])
  })
  const book = await getKoBookByIsbn('9788934972464', 'yes24_book')
  assert.equal(book?.metadata.description, '인류의 역사\n둘째 줄')
  assert.equal(await getKoBookByIsbn('9788937460449', 'yes24_book'), null)
})

test('YES24 marker re-reads the introduction from the same ISBN product', async t => {
  const { fetchBookIntroduction } = await import('./book-introduction')
  t.mock.method(globalThis, 'fetch', async () => yes24([item]))
  assert.deepEqual(await fetchBookIntroduction({ isbn: '9788934972464', locale: 'ko', source: 'YES24' }), {
    source: 'YES24', sourceUrl: 'https://www.yes24.com/product/goods/23030284', description: '인류의 역사\n둘째 줄',
  })
})

import assert from 'node:assert/strict'
import test, { before } from 'node:test'
import {
  BOOK_INTRODUCTION_SOURCES,
  isBookIntroductionSource,
  isNonBookIntroduction,
  nonBookIntroductionReason,
  sanitizeBookIntroduction,
} from './book-introduction-contract'

let introductions: typeof import('./book-introduction')
before(async () => {
  const previousKey = process.env.KAKAO_REST_API_KEY
  process.env.KAKAO_REST_API_KEY = 'test-key'
  try {
    introductions = await import('./book-introduction')
  } finally {
    if (previousKey === undefined) delete process.env.KAKAO_REST_API_KEY
    else process.env.KAKAO_REST_API_KEY = previousKey
  }
})

const ISBN = '9788994228341'
const DAUM = `https://m.search.daum.net/search?w=bookpage&bookId=123&tab=introduction&q=${ISBN}`

function kakaoResponse(description = '짧은 한국어 소개입니다.', isbn = ISBN) {
  return Response.json({
    documents: [{
      title: '책 제목', contents: description, isbn,
      url: DAUM, authors: ['저자'], translators: [], publisher: '출판사',
      datetime: '', thumbnail: '', status: '정상판매',
    }],
    meta: { total_count: 1, is_end: true },
  })
}

function yes24Response(description: string | null, isbn = ISBN) {
  return Response.json({
    success: true,
    data: {
      items: description === null ? [] : [{
        itemId: 991122, title: '책 제목', author: '저자 저', publisher: '출판사',
        isbn13: isbn, publishDate: '20240101', itemStatus: '판매중', goodsType: '도서',
        link: 'https://www.yes24.com/product/goods/991122',
        contentDetail: { bookIntroduction: description },
      }],
      totalCount: description === null ? 0 : 1,
    },
  })
}

test('브라우저 계약은 허용된 네 출처만 인식한다', () => {
  assert.deepEqual(BOOK_INTRODUCTION_SOURCES, ['KAKAO', 'DAUM', 'OPEN', 'YES24'])
  for (const source of BOOK_INTRODUCTION_SOURCES) assert.equal(isBookIntroductionSource(source), true)
  for (const value of ['PUBLISHER', 'kakao', '', null, {}, 1]) assert.equal(isBookIntroductionSource(value), false)
})

test('자동 한국어 선정은 다음 웹을 거치지 않고 YES24 전문을 우선 선택한다', async (t) => {
  const prevYes24 = process.env.YES24_API_KEY
  process.env.YES24_API_KEY = 'test-yes24-key'
  const calls: string[] = []
  try {
    t.mock.method(globalThis, 'fetch', async (url: Parameters<typeof fetch>[0]) => {
      const target = String(url)
      calls.push(target)
      assert.doesNotMatch(target, /daum\.net/)
      if (target.includes('apis.yes24.com')) {
        return yes24Response('예스24에서 가져온 긴 한국어 책 소개입니다. 마지막 문장까지 읽을 수 있습니다.')
      }
      throw new Error(`unexpected url: ${target}`)
    })
    const result = await introductions.fetchBookIntroduction({ isbn: '8994228349', locale: 'ko' })
    assert.equal(result.source, 'YES24')
    assert.equal(result.sourceUrl, 'https://www.yes24.com/product/goods/991122')
    assert.match(result.description!, /마지막 문장/)
    assert.equal(calls.length, 1)
  } finally {
    if (prevYes24 === undefined) delete process.env.YES24_API_KEY
    else process.env.YES24_API_KEY = prevYes24
  }
})

test('KAKAO 지정은 다음에 접속하지 않는다', async (t) => {
  const calls: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: Parameters<typeof fetch>[0]) => {
    calls.push(String(url))
    assert.match(String(url), /^https:\/\/dapi\.kakao\.com\//)
    return kakaoResponse()
  })
  const result = await introductions.fetchBookIntroduction({ isbn: ISBN, locale: 'ko', source: 'KAKAO' })
  assert.equal(result.source, 'KAKAO')
  assert.equal(result.description, '짧은 한국어 소개입니다.')
  assert.equal(calls.length, 1)
  assert.equal(new URL(result.sourceUrl!).searchParams.get('query'), ISBN)
})

test('DAUM 표식은 다음 웹을 거치지 않고 YES24 전문 → 카카오 API 순으로 조회한다', async (t) => {
  const prevYes24 = process.env.YES24_API_KEY
  process.env.YES24_API_KEY = 'test-yes24-key'
  try {
    const calls: string[] = []
    let yes24Body: string | null = '예스24에서 가져온 전문 한국어 소개입니다.'
    let kakaoBody = '카카오에서 보완한 한국어 소개입니다.'
    t.mock.method(globalThis, 'fetch', async (url: Parameters<typeof fetch>[0]) => {
      const target = String(url)
      calls.push(target)
      assert.doesNotMatch(target, /daum\.net/)
      if (target.includes('apis.yes24.com')) return yes24Response(yes24Body)
      if (target.includes('dapi.kakao.com')) return kakaoResponse(kakaoBody)
      throw new Error(`unexpected url: ${target}`)
    })

    // 1. YES24가 있으면 다음 웹·카카오 모두 건드리지 않고 YES24 전문과 상품 링크를 돌려준다
    const fromYes24 = await introductions.fetchBookIntroduction({ locale: 'ko', source: 'DAUM', sourceUrl: DAUM })
    assert.deepEqual(fromYes24, {
      source: 'YES24',
      sourceUrl: 'https://www.yes24.com/product/goods/991122',
      description: '예스24에서 가져온 전문 한국어 소개입니다.',
    })
    assert.equal(calls.length, 1)

    // 2. YES24에 없으면 종료 전(27.04.02)까지 카카오 API로 보완한다
    yes24Body = null
    const fromKakao = await introductions.fetchBookIntroduction({ isbn: ISBN, locale: 'ko', source: 'DAUM', sourceUrl: DAUM })
    assert.equal(fromKakao.source, 'KAKAO')
    assert.equal(fromKakao.description, '카카오에서 보완한 한국어 소개입니다.')
    assert.equal(new URL(fromKakao.sourceUrl!).searchParams.get('query'), ISBN)

    // 3. YES24·카카오 모두 정상 응답이지만 소개가 없으면 예외 대신 빈 소개를 돌려준다
    kakaoBody = ''
    const emptyBoth = await introductions.fetchBookIntroduction({ isbn: ISBN, locale: 'ko', source: 'DAUM', sourceUrl: DAUM })
    assert.equal(emptyBoth.description, null)

    // 4. ISBN이 전혀 없으면 외부 호출 없이 빈 소개를 돌려준다
    calls.length = 0
    const noIsbnDaum = 'https://m.search.daum.net/search?w=bookpage&bookId=123&tab=introduction&q=%EC%B1%85'
    const noIsbn = await introductions.fetchBookIntroduction({ locale: 'ko', source: 'DAUM', sourceUrl: noIsbnDaum })
    assert.equal(noIsbn.description, null)
    assert.equal(calls.length, 0)
  } finally {
    if (prevYes24 === undefined) delete process.env.YES24_API_KEY
    else process.env.YES24_API_KEY = prevYes24
  }
})

test('YES24 장애 시 카카오 API로 보완하고, 양쪽 모두 실패하면 장애를 전달한다', async (t) => {
  const prevYes24 = process.env.YES24_API_KEY
  process.env.YES24_API_KEY = 'test-yes24-key'
  try {
    let kakaoFails = false
    t.mock.method(globalThis, 'fetch', async (url: Parameters<typeof fetch>[0]) => {
      const target = String(url)
      if (target.includes('apis.yes24.com')) return new Response('', { status: 503 })
      if (target.includes('dapi.kakao.com')) return kakaoFails ? new Response('', { status: 502 }) : kakaoResponse()
      throw new Error(`unexpected url: ${target}`)
    })
    const recovered = await introductions.fetchBookIntroduction({ isbn: ISBN, locale: 'ko', source: 'DAUM', sourceUrl: DAUM })
    assert.equal(recovered.source, 'KAKAO')
    assert.equal(recovered.description, '짧은 한국어 소개입니다.')

    kakaoFails = true
    await assert.rejects(
      introductions.fetchBookIntroduction({ isbn: ISBN, locale: 'ko', source: 'DAUM', sourceUrl: DAUM }),
      /502/,
    )
  } finally {
    if (prevYes24 === undefined) delete process.env.YES24_API_KEY
    else process.env.YES24_API_KEY = prevYes24
  }
})

test('KAKAO 지정 실패 시 YES24 키가 있으면 YES24 전문으로 대체한다', async (t) => {
  const prevYes24 = process.env.YES24_API_KEY
  process.env.YES24_API_KEY = 'test-yes24-key'
  try {
    t.mock.method(globalThis, 'fetch', async (url: Parameters<typeof fetch>[0]) => {
      const target = String(url)
      if (target.includes('dapi.kakao.com')) return new Response('', { status: 503 })
      if (target.includes('apis.yes24.com')) return yes24Response('예스24 자동 대체 소개입니다.')
      throw new Error(`unexpected url: ${target}`)
    })
    const kakaoFallback = await introductions.fetchBookIntroduction({ isbn: ISBN, locale: 'ko', source: 'KAKAO' })
    assert.equal(kakaoFallback.source, 'YES24')
    assert.equal(kakaoFallback.description, '예스24 자동 대체 소개입니다.')
  } finally {
    if (prevYes24 === undefined) delete process.env.YES24_API_KEY
    else process.env.YES24_API_KEY = prevYes24
  }
})

test('잘림 길이에 닿은 카카오 소개는 마지막 문장 끝까지만 쓴다', () => {
  const cut = '첫 문장입니다. '.repeat(30) + '둘째 문장은 중간에서 잘'
  assert.equal(introductions.trimKakaoContents(cut), '첫 문장입니다. '.repeat(30).trim())
  assert.equal(introductions.trimKakaoContents('짧은 소개는 문장 중간이어도 그대로'), '짧은 소개는 문장 중간이어도 그대로')
  const noEnd = '끝나는 문장 부호가 없는 긴 소개 '.repeat(20)
  assert.equal(introductions.trimKakaoContents(noEnd), noEnd)
  const title = '앞 문장입니다. '.repeat(25) + '『오늘부터 우리는!! 1』 애장판으로 다시 만나는'
  assert.equal(introductions.trimKakaoContents(title), '앞 문장입니다. '.repeat(25).trim())
})

test('카카오 출처를 고정한 조회도 잘린 꼬리를 내보내지 않는다', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => kakaoResponse('완결된 문장입니다. '.repeat(25) + '잘린 꼬리'))
  const result = await introductions.fetchBookIntroduction({ isbn: ISBN, locale: 'ko', source: 'KAKAO' })
  assert.equal(result.description, '완결된 문장입니다. '.repeat(25).trim())
})

test('YES24 영문 본문과 비소개는 한국어 소개로 채택하지 않고 카카오로 보완한다', async (t) => {
  const prevYes24 = process.env.YES24_API_KEY
  process.env.YES24_API_KEY = 'test-yes24-key'
  try {
    t.mock.method(globalThis, 'fetch', async (url: Parameters<typeof fetch>[0]) => String(url).includes('apis.yes24.com')
      ? yes24Response('This is a very long English introduction that must not replace the Korean description.')
      : kakaoResponse())
    assert.equal((await introductions.fetchBookIntroduction({ isbn: ISBN, locale: 'ko' })).source, 'KAKAO')
  } finally {
    if (prevYes24 === undefined) delete process.env.YES24_API_KEY
    else process.env.YES24_API_KEY = prevYes24
  }
})

test('동일 ISBN 결과가 없으면 다른 책의 소개를 조회하거나 선택하지 않는다', async (t) => {
  const prevYes24 = process.env.YES24_API_KEY
  delete process.env.YES24_API_KEY
  try {
    const fetchMock = t.mock.method(globalThis, 'fetch', async () => kakaoResponse('다른 책의 소개', '9788970446653'))
    assert.deepEqual(await introductions.fetchBookIntroduction({ isbn: ISBN, locale: 'ko' }), {
      source: null, sourceUrl: null, description: null,
    })
    assert.equal(fetchMock.mock.callCount(), 1)
  } finally {
    if (prevYes24 === undefined) delete process.env.YES24_API_KEY
    else process.env.YES24_API_KEY = prevYes24
  }
})

test('자동 영문 선정은 OpenLibrary의 실제 작품 소개 주소를 반환하고 재조회에 재사용한다', async (t) => {
  const calls: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: Parameters<typeof fetch>[0]) => {
    calls.push(String(url))
    return String(url).includes('/isbn/')
      ? Response.json({title:'Same Book',authors:[{key:'/authors/OL1A'}], works: [{ key: '/works/OL1W' }], languages: [{ key: '/languages/eng' }] })
      : Response.json({title:'Same Book',authors:[{author:{key:'/authors/OL1A'}}],description: 'This is an English description of the book.' })
  })
  const selected = await introductions.fetchBookIntroduction({ isbn: '9780140328721', locale: 'en' })
  assert.equal(selected.source, 'OPEN')
  assert.equal(selected.sourceUrl, 'https://openlibrary.org/works/OL1W')
  calls.length = 0
  const repeated = await introductions.fetchBookIntroduction({ source: 'OPEN', sourceUrl: selected.sourceUrl, locale: 'en' })
  assert.equal(repeated.description, selected.description)
  assert.deepEqual(calls, ['https://openlibrary.org/works/OL1W.json'])
})

test('OpenLibrary의 한글 소개와 명시된 비영어 자료는 영문 소개로 채택하지 않는다', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => Response.json({ description: '이것은 한국어 소개입니다.' }))
  assert.equal((await introductions.fetchBookIntroduction({ isbn: '9780140328721', locale: 'en' })).source, null)
  fetchMock.mock.mockImplementation(async () => Response.json({ description: 'Une description du livre.', languages: [{ key: '/languages/fre' }] }))
  assert.equal((await introductions.fetchBookIntroduction({ isbn: '9780140328721', locale: 'en' })).source, null)
  fetchMock.mock.mockImplementation(async () => Response.json({ description: 'Une description du livre.' }))
  assert.equal((await introductions.fetchBookIntroduction({ isbn: '9780140328721', locale: 'en' })).source, null)
})

test('OpenLibrary의 eng 표식도 프랑스어 본문과 쪽수·판형을 소개로 통과시키지 않는다', async (t) => {
  let description = 'Une description du livre.'
  t.mock.method(globalThis, 'fetch', async () => Response.json({
    description, languages: [{ key: '/languages/eng' }],
  }))
  for (const invalid of ['Une description du livre.', '223 pages ;20 cm']) {
    description = invalid
    assert.deepEqual(await introductions.fetchBookIntroduction({ isbn: '9780140328721', locale: 'en' }), {
      source: null, sourceUrl: null, description: null,
    })
    const fixed = await introductions.fetchBookIntroduction({ locale: 'en', source: 'OPEN', sourceUrl: 'https://openlibrary.org/works/OL1W' })
    assert.equal(fixed.description, null)
    assert.equal(fixed.source, 'OPEN')
    assert.equal(fixed.sourceUrl, 'https://openlibrary.org/works/OL1W')
  }
  description = 'This is a story of friendship and adventure.'
  assert.equal((await introductions.fetchBookIntroduction({ isbn: '9780140328721', locale: 'en' })).description, description)
})

test('영문 판본에서 작품 소개로 이동할 때도 본문 언어를 검사한다', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url: Parameters<typeof fetch>[0]) => String(url).includes('/isbn/')
    ? Response.json({ works: [{ key: '/works/OL1W' }], languages: [{ key: '/languages/eng' }] })
    : Response.json({ description: 'Une description du livre.' }))
  assert.deepEqual(await introductions.fetchBookIntroduction({ isbn: '9780140328721', locale: 'en' }), {
    source: null, sourceUrl: null, description: null,
  })
})

test('출처와 화면 언어가 다르면 외부에 요청하지 않는다', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => { throw new Error('unexpected fetch') })
  assert.equal((await introductions.fetchBookIntroduction({ isbn: ISBN, locale: 'en', source: 'DAUM' })).description, null)
  assert.equal((await introductions.fetchBookIntroduction({ isbn: ISBN, locale: 'ko', source: 'OPEN' })).description, null)
  assert.equal(fetchMock.mock.callCount(), 0)
})

test('외부 주소의 호스트·경로·사용자정보와 저장 주소의 ISBN 불일치를 거부한다', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => { throw new Error('unexpected fetch') })
  for (const sourceUrl of ['http://127.0.0.1/search?bookId=1', 'https://search.daum.net.evil.test/search?bookId=1', 'https://search.daum.net/admin?bookId=1', 'https://user@search.daum.net/search?bookId=1']) {
    await assert.rejects(introductions.fetchBookIntroduction({ locale: 'ko', source: 'DAUM', sourceUrl }), /Invalid/)
  }
  await assert.rejects(introductions.fetchBookIntroduction({ locale: 'en', source: 'OPEN', sourceUrl: 'https://openlibrary.org/account' }), /Invalid/)
  await assert.rejects(introductions.fetchBookIntroduction({ isbn: '9788970446653', locale: 'ko', source: 'DAUM', sourceUrl: DAUM }), /ISBN/)
  await assert.rejects(introductions.fetchBookIntroduction({ isbn: ISBN, locale: 'ko', source: 'KAKAO', sourceUrl: 'https://dapi.kakao.com/v3/search/book?target=isbn&query=9788970446653' }), /ISBN/)
  assert.equal(fetchMock.mock.callCount(), 0)
})

test('OpenLibrary 리다이렉트는 동일 호스트의 책 경로만 따라간다', async (t) => {
  const calls: string[] = []
  const fetchMock = t.mock.method(globalThis, 'fetch', async (url: Parameters<typeof fetch>[0], options?: Parameters<typeof fetch>[1]) => {
    calls.push(String(url))
    assert.equal(options?.redirect, 'manual')
    return String(url).includes('/isbn/')
      ? new Response('', { status: 302, headers: { location: '/books/OL123M.json' } })
      : Response.json({ description: 'This is an English description.' })
  })
  assert.equal((await introductions.fetchBookIntroduction({ isbn: '9780140328721', locale: 'en' })).sourceUrl, 'https://openlibrary.org/books/OL123M')
  assert.equal(calls.length, 2)
  fetchMock.mock.mockImplementation(async () => new Response('', { status: 302, headers: { location: 'http://127.0.0.1/private' } }))
  await assert.rejects(introductions.fetchBookIntroduction({ isbn: '9780140328721', locale: 'en' }), /redirect/)
})

test('고정 출처의 404는 소개 누락이며 HTTP 장애와 구별한다', async (t) => {
  const prevYes24 = process.env.YES24_API_KEY
  process.env.YES24_API_KEY = 'test-yes24-key'
  try {
    const fetchMock = t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 404 }))
    assert.deepEqual(await introductions.fetchBookIntroduction({ isbn: ISBN, locale: 'ko', source: 'YES24' }), {
      source: 'YES24', sourceUrl: null, description: null,
    })
    assert.equal((await introductions.fetchBookIntroduction({ locale: 'en', source: 'OPEN', sourceUrl: 'https://openlibrary.org/works/OL1W' })).description, null)
    fetchMock.mock.mockImplementation(async () => Response.json({}))
    assert.equal((await introductions.fetchBookIntroduction({ locale: 'en', source: 'OPEN', sourceUrl: 'https://openlibrary.org/works/OL1W' })).description, null)
    fetchMock.mock.mockImplementation(async () => new Response('', { status: 429 }))
    await assert.rejects(introductions.fetchBookIntroduction({ locale: 'en', source: 'OPEN', sourceUrl: 'https://openlibrary.org/works/OL1W' }), /429/)
  } finally {
    if (prevYes24 === undefined) delete process.env.YES24_API_KEY
    else process.env.YES24_API_KEY = prevYes24
  }
})

test('비소개 SSoT 규칙은 복각본·발췌·서지규격·형식문구·제목반복을 걸러내고 정상 소개는 통과시킨다', () => {
  assert.equal(nonBookIntroductionReason('This work has been selected by scholars as being culturally important and is part of the knowledge base.'), 'reprint_boilerplate')
  assert.equal(nonBookIntroductionReason('Unlike some other reproductions of classic texts (1) We have not used OCR(Optical Character Recognition).'), 'reprint_boilerplate')
  assert.equal(nonBookIntroductionReason('본 출판물은 오탈자를 유발하는 광학 문자 인식(OCR) 기술을 사용하지 않았습니다.'), 'reprint_boilerplate')
  assert.equal(nonBookIntroductionReason('This collection of literature attempts to compile many of the classic works that have stood the test of time.'), 'reprint_boilerplate')
  assert.equal(nonBookIntroductionReason('누구나 부담 없이 즐길 수 있도록 매력적인 판형과 저렴하고 합리적인 가격으로 선보이고자 기획된 문학 선집이다.'), 'reprint_boilerplate')
  assert.equal(nonBookIntroductionReason('This is a new release of the original 1929 edition.'), 'reprint_boilerplate')
  assert.equal(nonBookIntroductionReason('1929년 오리지널 판본을 새롭게 복간한 판본입니다.'), 'reprint_boilerplate')
  assert.equal(nonBookIntroductionReason('▶《 지식을만드는지식 천줄읽기》 는 오리지널 고전에 대한 통찰의 책읽기입니다.'), 'reprint_boilerplate')
  assert.equal(nonBookIntroductionReason('[지식을만드는지식 천줄읽기]는 오리지널 고전에 대한 통찰의 책읽기이다.'), 'reprint_boilerplate')
  assert.equal(nonBookIntroductionReason('The Jisineul Mandeuneun Jisisik Cheonjul Ilkgi series is insightful reading of original classics.'), 'reprint_boilerplate')
  assert.equal(nonBookIntroductionReason('The Jisigeul Mandeuneun Jisik Cheonjul Ilkgi (Reading a Thousand Lines) series is insightful book-reading of original classics.'), 'reprint_boilerplate')
  assert.equal(nonBookIntroductionReason('이 미니미니북은 pvc 커버 키링 형태로 제작되어 가방에 달아 활용 가능하다.'), 'reprint_boilerplate')
  assert.equal(nonBookIntroductionReason('Book digitized by Google from the library of the New York Public Library and uploaded to the Internet Archive by user tpb.'), 'reprint_boilerplate')
  assert.equal(nonBookIntroductionReason('개역개정판 성경 - PUR 무선제본 방식을 사용하여 잘 펼쳐집니다.'), 'reprint_boilerplate')
  assert.equal(nonBookIntroductionReason('이 전자책은 한국출판문화산업진흥원KPIPA의 〈2023년 전자책 제작 지원 사업〉 선정작입니다.'), 'reprint_boilerplate')
  assert.equal(nonBookIntroductionReason('Reproduction of the original. The Antigonos publishing house specialises in the publication of reprints of historical books.'), 'reprint_boilerplate')
  assert.equal(nonBookIntroductionReason('This historic book may have numerous typos and missing text. Purchasers can download a free scanned copy.'), 'reprint_boilerplate')
  assert.equal(nonBookIntroductionReason('Trieste Publishing has a massive catalogue of classic book titles. Our aim is to provide readers with reproductions.'), 'reprint_boilerplate')
  assert.equal(nonBookIntroductionReason('First Published in 2000. Routledge is an imprint of Taylor & Francis, an informa company.'), 'reprint_boilerplate')
  assert.equal(nonBookIntroductionReason('* 위즈덤커넥트의 AI가 풀어쓴 하버드 클래식 총서에 속한 도서입니다.'), 'reprint_boilerplate')
  assert.equal(nonBookIntroductionReason('이 제3판에는 제임스 맥길브레이가 21세기를 위해 이 저작을 맥락화한, 새로 특별히 집필한 서문이 수록되어 있다.'), 'reprint_boilerplate')
  assert.equal(nonBookIntroductionReason('이 책의 내용과 구성, 집필 배경을 알려 주는 자료는 현재 공개된 문헌과 서지 정보에서 찾을 수 없다. 현재 확인되는 것은 제목과 지은이뿐이다.'), 'generic_template')
  assert.equal(nonBookIntroductionReason('『우주만화』. 고전들을 젊고 새로운 얼굴로 재구성한 전집「열린책들 세계문학」시리즈.'), 'generic_template')
  assert.equal(nonBookIntroductionReason('Contains:\n\n[Dubliners](https://openlibrary.org/works/OL86329W)'), 'catalog_stub')
  assert.equal(nonBookIntroductionReason('수록 내용:\n\n- 위니-더-푸\n- 푸 코너의 집'), 'catalog_stub')
  assert.equal(nonBookIntroductionReason('이 책은 소설이다. 한국어판으로 번역·소개되어 국내 독자도 원작의 내용을 접할 수 있다. 도서관과 문학 총서를 통해 오랫동안 읽혀 온 작품이다.'), 'generic_template')
  assert.equal(nonBookIntroductionReason('Issued in Korean translation, the work is available to domestic readers in their own language. It has remained in circulation through library collections and anthologies.'), 'generic_template')
  assert.equal(nonBookIntroductionReason('이 책은 일반 독자층을 대상으로 한 책으로, 전문적인 내용을 비전공인 일반 독자들도 쉽게 이해할 수 있도록 풀어쓴 교양 도서이다.'), 'generic_template')
  assert.equal(nonBookIntroductionReason('▶ 한국사에 관한 내용을 담은 전문서적입니다.'), 'generic_template')
  assert.equal(nonBookIntroductionReason('▶ 이 책은 핀테크 시대를 다룬 이론서입니다.'), 'generic_template')
  assert.equal(nonBookIntroductionReason('이 책은 심리학을 다룬 이론서이다. 기초적이고 전반적인 내용을 학습할 수 있도록 구성하였다.'), 'generic_template')
  assert.equal(nonBookIntroductionReason('This book is a theoretical work on topology. Readers can learn the basic and general contents of topology.'), 'generic_template')
  assert.equal(nonBookIntroductionReason('▶ This is a specialized book containing content on Korean history.'), 'generic_template')
  assert.equal(nonBookIntroductionReason('희곡작품집. 지문과 대사, 독백 등 희곡의 모든 요소를 고스란히 담았다.'), 'generic_template')
  assert.equal(nonBookIntroductionReason('스레숄드 에디션스(Threshold Editions) 도서. 모든 독자를 위한 책이다.'), 'generic_template')
  assert.equal(nonBookIntroductionReason('other title: The Ugly Little Boy'), 'catalog_stub')
  assert.equal(nonBookIntroductionReason('Revision of the author\'s thesis (Ph. D.)--University of London, 1973.'), 'catalog_stub')
  assert.equal(nonBookIntroductionReason('Also contains The War in Heaven, Angel\'s Monologue by Joseph Chaikin.'), 'catalog_stub')
  assert.equal(nonBookIntroductionReason('174 p. ; 19 cm'), 'physical_dimensions')
  assert.equal(nonBookIntroductionReason('vii, 138 p. : 26 cm. +'), 'physical_dimensions')
  assert.equal(nonBookIntroductionReason('Excerpt: "There was a ball in the old Pentland house..."'), 'raw_excerpt')
  assert.equal(nonBookIntroductionReason('요하네스 브람스', '요하네스 브람스'), 'title_echo')
  assert.equal(isNonBookIntroduction('플라톤이 소크라테스의 마지막 날을 그린 철학 대화편이다.', '파이돈'), false)
  assert.equal(isNonBookIntroduction('In Barcelona in 1945, Daniel discovers a novel in the Cemetery of Forgotten Books.', 'The Shadow of the Wind'), false)
  assert.equal(introductions.forLocale('이 책은 일반 독자들을 대상으로 집필한 소설이다.', 'ko'), null)
  assert.equal(introductions.forLocale('This work has been selected by scholars as being culturally important.', 'en'), null)
  assert.equal(introductions.forLocale('짧은 한국어 소개입니다.', 'ko'), '짧은 한국어 소개입니다.')
})

test('sanitizeBookIntroduction은 국문·영문 출판 홍보 띠지를 걷어내고 정상 본문은 보존한다', () => {
  assert.equal(
    sanitizeBookIntroduction(
      '★ 2015년 퓰리처상 논픽션 부문 수상작\n★ 새로운 번역, 이화여대 최재천 석좌교수 감수\n\n인류세와 지구 생태계 위기를 다룬 과학 논픽션이다.',
      'ko',
    ),
    '인류세와 지구 생태계 위기를 다룬 과학 논픽션이다.',
  )
  assert.equal(
    sanitizeBookIntroduction(
      '◆ 출간 90년, 가치투자의 바이블!\n◆ 워런 버핏 추천 서문!\n\n가치투자의 고전적 분석 틀을 제시한 책이다.',
      'ko',
    ),
    '가치투자의 고전적 분석 틀을 제시한 책이다.',
  )
  assert.equal(
    sanitizeBookIntroduction(
      '1988년 등단한 시인의 첫 시집으로 도시의 풍경을 담았다.\n\n▶ 민음의 시 26권 재출간!\n20여 년 동안 한국 현대시의 흐름을 이끌어 온 시리즈다.',
      'ko',
    ),
    '1988년 등단한 시인의 첫 시집으로 도시의 풍경을 담았다.',
  )
  assert.equal(
    sanitizeBookIntroduction(
      '★ 전 세계 창작자들의 대표 필독서 ★ 아마존 초장기 베스트셀러 “당신은 원래 창조적인 존재였다. 다만 잠시 잊었을 뿐이다.”',
      'ko',
    ),
    '“당신은 원래 창조적인 존재였다. 다만 잠시 잊었을 뿐이다.”',
  )
  assert.equal(
    sanitizeBookIntroduction(
      '매일 빈둥거리며 살아가는 주인공 카이지가 빚에 휘말리며 도박에 뛰어든다.\n※ 고화질 이미지(1080*1560) 제공 도서입니다.',
      'ko',
    ),
    '매일 빈둥거리며 살아가는 주인공 카이지가 빚에 휘말리며 도박에 뛰어든다.',
  )
  assert.equal(
    sanitizeBookIntroduction(
      'NEW YORK TIMES BESTSELLER • A NEW YORK TIMES NOTABLE BOOK • A gripping account of modern history.',
      'en',
    ),
    'A gripping account of modern history.',
  )
  assert.equal(
    sanitizeBookIntroduction(
      '#1 NEW YORK TIMES BESTSELLER GOODREADS CHOICE AWARD WINNER FOR MYSTERY/THRILLER An addictive novel of suspense and memory.',
      'en',
    ),
    'An addictive novel of suspense and memory.',
  )
  assert.equal(
    sanitizeBookIntroduction(
      '* OPRAH’S BOOK CLUB PICK * INSTANT NEW YORK TIMES BESTSELLER * NAMED A BEST BOOK OF 2024 BY TIME MAGAZINE, THE NEW YORKER * A quiet story of return.',
      'en',
    ),
    'A quiet story of return.',
  )
  const cleanKo = '『모비 딕』은 에이해브 선장이 흰 고래를 쫓는 항해를 그린 소설이다.'
  assert.equal(sanitizeBookIntroduction(cleanKo, 'ko'), cleanKo)
  assert.equal(
    introductions.forLocale('★ 노벨연구소 선정 100대 문학\n\n인간 본성과 신앙의 갈등을 그린 도스토옙스키의 장편소설이다.', 'ko'),
    '인간 본성과 신앙의 갈등을 그린 도스토옙스키의 장편소설이다.',
  )
})

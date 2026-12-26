import assert from 'node:assert/strict'
import test from 'node:test'
import {
  extractFromBodyHtml,
  extractFromCuratedArticleOps,
  planBlogIntroSyncForBook,
  selectBestBlogIntros,
  validateBlogIntroForService,
} from './sync-blog-book-introductions-lib.mjs'

const CLEAN_INTRO =
  '《정의란 무엇인가》는 일상 속 딜레마를 통해 올바른 사회의 기준을 묻는 대중 철학서이다. 저자는 행복의 극대화를 추구하는 공리주의와 개인의 선택을 중시하는 자유주의의 한계를 살핀다. 아리스토텔레스의 미덕과 공동체주의 관점을 끌어와 시민적 책임을 논의한다. 다양한 현실 사례를 바탕으로 공정한 분배와 정의의 의미를 돌아보게 한다.'

test('validateBlogIntroForService rejects polite endings, short text, noise, and expands contracted copula on first sentence', () => {
  assert.equal(validateBlogIntroForService(CLEAN_INTRO).ok, true)
  assert.equal(validateBlogIntroForService('이 책은 훌륭한 철학서입니다. '.repeat(6)).ok, false)
  assert.equal(validateBlogIntroForService('짧은 문장이다.').ok, false)
  assert.equal(validateBlogIntroForService(`${CLEAN_INTRO} https://example.com`).ok, false)
  const contracted = '일상 속 딜레마를 통해 올바른 사회의 기준을 묻는 철학서다. 저자는 공리주의와 자유주의의 한계를 살핀다. 아리스토텔레스의 미덕과 공동체주의 관점을 끌어와 시민적 책임을 논의한다. 다양한 현실 사례를 통해 공정한 분배와 정의의 의미를 돌아보게 한다.'
  const res = validateBlogIntroForService(contracted)
  assert.equal(res.ok, true)
  assert.match(res.text, /^일상 속 딜레마를 통해 올바른 사회의 기준을 묻는 철학서이다\./)
})

test('extractFromCuratedArticleOps isolates each book intro without leaking across adjacent books', () => {
  const cid1 = '11111111-1111-4111-8111-111111111111'
  const cid2 = '22222222-2222-4222-8222-222222222222'
  const ops = [
    { kind: 'text', text: '1. 『첫 번째 책』', role: 'heading', align: 'center' },
    { kind: 'image', url: 'https://example.com/1.jpg' },
    { kind: 'text', text: CLEAN_INTRO, role: 'body', align: 'left', color: '#222222' },
    { kind: 'text', text: '감상 원문이다.', role: 'body', align: 'left', color: '#1b5e20' },
    { kind: 'link', text: '작품 상세', href: `https://feelandnote.com/content/${cid1}?category=book` },
    { kind: 'text', text: '2. 『두 번째 책』', role: 'heading', align: 'center' },
    { kind: 'image', url: 'https://example.com/2.jpg' },
    { kind: 'text', text: '두 번째 책의 고유한 소개 문단이다. 사건과 인물을 중심으로 작품의 주제를 설명한다. 역사적 배경과 갈등이 이어지며 독자에게 새로운 시선을 건넨다. 끝까지 긴장을 유지하며 인간 내면을 탐구한다.', role: 'body', align: 'left', color: '#222222' },
    { kind: 'link', text: '작품 상세', href: `https://feelandnote.com/content/${cid2}?category=book` },
  ]
  const extracted = extractFromCuratedArticleOps(ops, 'test')
  assert.equal(extracted.length, 2)
  assert.equal(extracted[0].content_id, cid1)
  assert.equal(extracted[0].text, CLEAN_INTRO)
  assert.equal(extracted[1].content_id, cid2)
  assert.ok(!extracted[1].text.includes('정의란 무엇인가'))
})

test('selectBestBlogIntros blocks duplicate text assigned to different content IDs', () => {
  const { chosen, rejected } = selectBestBlogIntros([
    { content_id: 'a', title: '책 A', text: CLEAN_INTRO, source: 'bodies', origin: '1' },
    { content_id: 'b', title: '책 B', text: CLEAN_INTRO, source: 'bodies', origin: '2' },
  ])
  assert.equal(chosen.size, 0)
  assert.equal(rejected.length, 2)
})

test('extractFromBodyHtml maps book intro via content link', () => {
  const cid = '33333333-3333-4333-8333-333333333333'
  const html = `
    <p style="font-size:16px;text-align:center">01 · 『정의란 무엇인가』</p>
    <p style="font-size:13px;text-align:center">책 소개</p>
    <p style="font-size:15px;text-align:left">${CLEAN_INTRO}</p>
    <p style="font-size:13px;text-align:right"><a href="https://feelandnote.com/content/${cid}?category=book">작품 상세</a></p>
    <hr>
  `
  const items = extractFromBodyHtml(html, { logNo: '999' })
  assert.equal(items.length, 1)
  assert.equal(items[0].content_id, cid)
  assert.equal(items[0].text, CLEAN_INTRO)
})

test('planBlogIntroSyncForBook updates empty/DAUM/KAKAO rows and matching ISBN editions while preserving existing text by default', () => {
  const base = {
    content_id: 'book-1', locale: 'ko', title: '정의란 무엇인가', creator: '마이클 샌델',
    publisher: '와이즈베리', isbn: '9788937834790', description: 'DAUM',
    sources: { primary: 'kakao_book', description: 'https://m.search.daum.net/search?w=bookpage&bookId=1', introMissing: true },
  }
  const sameEd = { ...base, id: 101 }
  const otherEd = { ...base, id: 102, isbn: '9788937834999', description: 'DAUM' }
  const plan = planBlogIntroSyncForBook({ localeRow: base, editions: [sameEd, otherEd], blogIntro: { text: CLEAN_INTRO } })
  assert.equal(plan.changes.length, 2)
  assert.equal(plan.changes[0].table, 'content_locales')
  assert.equal(plan.changes[0].sources.description, base.sources.description)
  assert.equal(plan.changes[0].sources.description_method, 'research')
  assert.equal(plan.changes[0].sources.description_source_locale, 'ko')
  assert.equal('introMissing' in plan.changes[0].sources, false)
  assert.equal(plan.changes[1].before.id, 101)

  // Already-filled stored text is skipped unless allowReplace=true
  const filled = { ...base, description: '이미 있는 소개다.' }
  assert.equal(planBlogIntroSyncForBook({ localeRow: filled, editions: [], blogIntro: { text: CLEAN_INTRO } }).changes.length, 0)
  assert.equal(planBlogIntroSyncForBook({ localeRow: filled, editions: [], blogIntro: { text: CLEAN_INTRO }, allowReplace: true }).changes.length, 1)
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { isBookPurchaseAvailable, resolveBookShelfBook, sortByEditionAvailability } from './bookShelf'
import type { FigureBookEdition } from '@/actions/figure-books/figureBookLocale'
import type { ContentLocaleRow } from '@/lib/utils/content-locale'

const edition: FigureBookEdition = {
  id: 1, title: '확인된 판본', creator: '저자', description: null, isbn: '9791139721973',
  publisher: null, thumbnailUrl: null, releaseDate: null, editionKind: null,
  textScope: null, sortOrder: 0, platform: null, purchaseUrl: null,
}
const content = (rows: ContentLocaleRow[]) => ({ id: 'work', type: 'BOOK', content_locales: rows })
const row = (locale: string, sources: unknown = { primary: 'kakao_book' }): ContentLocaleRow => ({
  locale, title: '작품 제목', creator: '저자', thumbnail_url: null, sources,
})

test('다른 언어의 판본이나 표시용 번역 제목은 리뷰와 동일하게 미번역 배지를 달아 노출하고 구매 링크는 비운다', () => {
  const noEn = resolveBookShelfBook(content([row('ko')]), [], 'en')
  assert.equal(noEn?.titleBadge, 'no-en')
  assert.equal(noEn?.url, '')
  assert.equal(isBookPurchaseAvailable(noEn!), false)
  const translated = resolveBookShelfBook(content([row('en', { primary: 'none', title: 'translated' })]), [], 'en')
  assert.equal(translated?.titleBadge, 'no-en-translated')
  assert.equal(translated?.url, '')
  assert.equal(isBookPurchaseAvailable(translated!), false)
})

test('등록된 실제 언어판은 표시용 제목의 번역본 없음 판정을 바로잡는다', () => {
  const book = resolveBookShelfBook(content([row('en', { primary: 'none', title: 'original' })]), [edition], 'en')
  assert.equal(book?.titleBadge, null)
  assert.equal(book?.editionId, 1)
  assert.equal(book?.title, edition.title)
  assert.match(book?.url ?? '', /amazon\.com/)
})

test('절판 표식은 판본·제휴 링크가 남아 있어도 절판 배지를 유지하고 구매 링크를 비운다', () => {
  const out = row('ko', { primary: 'kakao_book', availability: 'out_of_print' })
  out.affiliate_url = [{ platform: 'coupang', url: 'https://link.coupang.com/a/old' }]
  const book = resolveBookShelfBook(content([out]), [edition], 'ko')
  assert.equal(book?.titleBadge, 'out-of-print')
  assert.equal(book?.editionId, undefined)
  assert.equal(book?.url, '')
  assert.equal(isBookPurchaseAvailable(book!), false)
})

test('확인된 언어판을 앞에 두고 미번역·절판 도서를 뒤에 안정 정렬한다', () => {
  const ordered = sortByEditionAvailability([
    { id: 'untranslated-1', titleBadge: 'no-ko' as const },
    { id: 'available-1', titleBadge: null },
    { id: 'out-of-print', titleBadge: 'out-of-print' as const },
    { id: 'available-2', titleBadge: null },
  ])
  assert.deepEqual(ordered.map(item => item.id), ['available-1', 'available-2', 'untranslated-1', 'out-of-print'])
})

test('카탈로그 밖 감상 도서는 확인된 locale과 ISBN으로 카드화한다', () => {
  const locale = { ...row('ko'), isbn: '9791139721973' }
  assert.equal(resolveBookShelfBook(content([locale]), [], 'ko')?.isbn, locale.isbn)
})

test('시작권이 없어 제외된 카탈로그 판본을 locale의 중간 권 ISBN·표지·상품으로 되살리지 않는다', () => {
  const middle = { ...row('ko'), isbn: '9791127402228', thumbnail_url: 'https://example.com/vol41.jpg',
    affiliate_url: [{ platform: 'coupang', url: 'https://link.coupang.com/a/vol41' }] }
  assert.equal(resolveBookShelfBook(content([middle]), [], 'ko', undefined, false), null)
  assert.equal(resolveBookShelfBook(content([middle]), [edition], 'ko', undefined, false)?.editionId, 1)
})

const selectedTitle = 'Green Eggs and Ham'
const selectedSources = { primary: 'openlibrary', edition_selection_evidence: [{
  method: 'independent_selection_review', isbn: '9781524773458', locale: 'en', edition_title: selectedTitle,
  reason: 'non_reading_product', source_url: 'https://publisher.example/books/magnetic-play',
  explanation: 'Publisher confirms this ISBN is a magnetic play activity book intended for young children.',
}] }
test('카탈로그에서 제외한 판본은 보존된 감상·언어 카드로 책장에 다시 노출하지 않는다', () => {
  const excluded = { ...row('en', selectedSources), title: selectedTitle, isbn: '9781524773458', description: 'The stored original introduction.' }
  const saved = { ...content([excluded]), celeb_contents: [{ id: 'protected-review', content_id: 'work', review: 'Keep this original reading record.' }] }
  const before = structuredClone(saved)
  assert.equal(resolveBookShelfBook(saved, [], 'en'), null)
  assert.deepEqual(saved, before)
})
test('독립 판정된 아동 전용 창작물은 책장 연결을 보존하면서 locale fallback 노출을 막는다', () => {
  const title='꼬마 토끼 조지의 언덕',isbn='9788949170244'
  const sources={primary:'kakao_book',edition_selection_evidence:[{method:'independent_selection_review',
    isbn,locale:'ko',edition_title:title,reason:'non_reading_product',source_url:'https://publisher.example/childrens-fiction',
    explanation:'Publisher confirms the exact ISBN is original fiction written specifically for elementary-school children.'}]}
  const saved={...content([{...row('ko',sources),title,isbn}]),curated_list_items:[{id:'protected-item',note:'Keep original curator note'}]}
  const before=structuredClone(saved)
  assert.equal(resolveBookShelfBook(saved,[],'ko'),null)
  assert.deepEqual(saved,before)
  assert.ok(resolveBookShelfBook(content([{...row('ko'),title,isbn}]),[],'ko'))
})

test('오귀속 상품은 잘못 붙은 작품에서만 제외하고 정상 원작의 같은 ISBN은 안내한다', () => {
  const title='The Poppy War',isbn='9780008455194'
  const sources={primary:'openlibrary',edition_selection_evidence:[{method:'independent_selection_review',content_id:'work',
    isbn,locale:'en',edition_title:title,reason:'wrong_work',source_url:'https://publisher.example/exact-isbn',
    explanation:'The exact ISBN belongs to another novel and author, not the original work owning this shelf entry.'}]}
  const original=content([{...row('en',sources),title,isbn}]),before=structuredClone(original)
  assert.equal(resolveBookShelfBook(original,[],'en'),null)
  assert.deepEqual(original,before)
  assert.equal(resolveBookShelfBook({...original,id:'actual-poppy-war'},[],'en')?.isbn,isbn)
})
test('작품에 귀속된 오등록 판정은 기존 기록을 보존하며 카탈로그 밖 언어 카드로 되살리지 않는다',()=>{
 const title='삼국지 조조 천하 꿈 펼친 모신 무장들',isbn='9791130321561'
 const sources={primary:'kakao_book',edition_selection_evidence:[{method:'independent_selection_review',content_id:'work',
  isbn,locale:'ko',edition_title:title,reason:'wrong_work',source_url:'https://www.pybook.co.kr/mall/goods/detail?goodsno=9328',
  explanation:'The operator explicitly excluded this actual publisher edition from the service shelf; it is not misclassified as abridged.'}]}
 const saved={...content([{...row('ko',sources),title,isbn}]),commerce_events:[{id:'purchase-click',content_id:'work'}]}
 const before=structuredClone(saved)
 assert.equal(resolveBookShelfBook(saved,[],'ko'),null)
 assert.deepEqual(saved,before)
 assert.equal(resolveBookShelfBook({...saved,id:'another-original'},[],'ko')?.isbn,isbn)
 assert.ok(resolveBookShelfBook(content([{...row('ko'),title,isbn}]),[],'ko'))
})

test('학습용 리더·축약본은 선정 권장사항일 뿐 등록된 책의 노출을 막지 않는다', () => {
  for (const title of ['Penguin Readers Level 3: Elon Musk', 'Oxford Bookworms 1', '마리 퀴리(요약본)']) {
    assert.equal(resolveBookShelfBook(content([{ ...row('en'), title, isbn: '9781524773458' }]), [], 'en')?.title, title)
  }
  const source = { primary: 'openlibrary', provider_scope_description: 'Penguin Reader, Level 5 (2300 words)' }
  assert.equal(resolveBookShelfBook(content([{ ...row('en', source), title: 'Doctor Zhivago' }]), [], 'en')?.title, 'Doctor Zhivago')
  for (const reason of ['children_picture', 'children_only', 'graded_reader', 'abridged', 'editorial_exclusion']) {
    const sources = { ...selectedSources, edition_selection_evidence: [{ ...selectedSources.edition_selection_evidence[0], reason }] }
    assert.equal(resolveBookShelfBook(content([{ ...row('en', sources), title: selectedTitle, isbn: '9781524773458' }]), [], 'en')?.title, selectedTitle, reason)
  }
})
test('다른 ISBN 정규 판본을 선정 제외 근거가 붙은 언어 카드 때문에 막지 않는다', () => {
  const excluded = { ...row('en', selectedSources), title: selectedTitle, isbn: '9781524773458' }
  const normal = { ...edition, locale: 'en' as const, title: selectedTitle, isbn: '9780394800165' }
  const book = resolveBookShelfBook(content([excluded]), [normal], 'en')
  assert.equal(book?.editionId, normal.id)
  assert.equal(book?.isbn, normal.isbn)
  assert.equal(book?.title, normal.title)
  assert.equal(book?.sources, undefined, '다른 ISBN의 선정 근거를 정상 판본으로 옮기지 않는다')
})

test('선택한 정상 판본에 구매·ISBN이 없으면 제외 locale의 상품과 서지를 빌리지 않는다', () => {
  const excluded = { ...row('ko', { ...selectedSources, edition_selection_evidence: [{ ...selectedSources.edition_selection_evidence[0], locale: 'ko' }] }),
    title: selectedTitle, isbn: '9781524773458', affiliate_url: [{ platform: 'coupang', url: 'https://link.coupang.com/a/excluded' }], thumbnail_url: 'https://example.com/excluded-cover' }
  const normal = { ...edition, locale: 'ko' as const, title: '확인된 다른 판본', isbn: null, thumbnailUrl: null }
  const book = resolveBookShelfBook(content([excluded]), [normal], 'ko')
  assert.equal(book?.editionId, normal.id)
  assert.equal(book?.isbn, undefined)
  assert.equal(book?.thumbnail, undefined)
  assert.equal(book?.url, '')
})
test('ISBN·제목이 다른 근거와 불완전한 출처는 정상 언어 카드 노출을 바꾸지 않는다', () => {
  const proof = selectedSources.edition_selection_evidence[0]
  for (const changed of [{ isbn: '9780394800165' }, { locale: 'ko' }, { edition_title: 'Another Book' }, { explanation: '' }, { source_url: 'https://openlibrary.org/books/OL1M' }]) {
    const sources = { primary: 'openlibrary', edition_selection_evidence: [{ ...proof, ...changed }] }
    assert.ok(resolveBookShelfBook(content([{ ...row('en', sources), title: selectedTitle, isbn: '9781524773458' }]), [], 'en'))
  }
  for (const title of ['An Illustrated History of Art', 'Picture Books: An Adult Literary Study']) {
    assert.equal(resolveBookShelfBook(content([{ ...row('en'), title, isbn: '9781524773458' }]), [], 'en')?.title, title)
  }
})

const workSelection = { figureBook: { workTitle: '어린이를 위한 창작 그림책', workCreator: '확인된 작가', workIdentity: 'original/picture-book',
  workSelectionEvidence: [{ method: 'independent_work_selection_review', content_id: 'work', work_title: '어린이를 위한 창작 그림책',
    work_creator: '확인된 작가', work_identity: 'original/picture-book', reason: 'non_reading_product',
    source_url: 'https://publisher.example/original-picture-book', explanation: '실제 출판사 소개와 본문을 대조하여 유아 전용 창작 그림책임을 확인했다.' }] } }

test('ISBN 없는 그림책도 확정한 작품 선정 근거로 제외하며 기존 기록은 보존한다', () => {
  const saved = { ...content([row('ko'), row('en')]), metadata: workSelection,
    celeb_contents: [{ review: '기존 감상' }], member_contents: [{ id: 'member-record' }], curated_list_items: [{ note: '기관 선정' }] }
  const before = structuredClone(saved)
  for (const locale of ['ko', 'en']) {
    assert.equal(resolveBookShelfBook(saved, [], locale), null)
    assert.equal(resolveBookShelfBook(saved, [{ ...edition, isbn: null }], locale), null)
  }
  assert.deepEqual(saved, before)
})

test('작품 정체성이 바뀌거나 불완전한 작품 근거는 정상 책을 제외하지 않는다', () => {
  const figure = workSelection.figureBook
  for (const changed of [{ workTitle: '다른 실제 작품' }, { workCreator: '다른 작가' }, { workIdentity: 'original/other' }]) {
    assert.ok(resolveBookShelfBook({ ...content([row('ko')]), metadata: { figureBook: { ...figure, ...changed } } }, [], 'ko'))
  }
  const proof = figure.workSelectionEvidence[0]
  for (const changed of [{ content_id: 'other-work' }, { source_url: 'https://openlibrary.org/works/OL1W' }, { explanation: '' }]) {
    assert.ok(resolveBookShelfBook({ ...content([row('ko')]), metadata: { figureBook: { ...figure, workSelectionEvidence: [{ ...proof, ...changed }] } } }, [], 'ko'))
  }
  assert.ok(resolveBookShelfBook({ ...content([row('ko')]), id: 'another-work', metadata: workSelection }, [], 'ko'))
})

test('locale에만 남은 검증된 ISBN 제외 근거는 동일 상품 판본으로 우회하지 않는다', () => {
  const excluded = { ...row('en', selectedSources), title: selectedTitle, isbn: '9781524773458' }
  const sameProduct = { ...edition, locale: 'en' as const, title: selectedTitle, isbn: excluded.isbn }
  assert.equal(resolveBookShelfBook(content([excluded]), [sameProduct], 'en'), null)
  const stale = { ...excluded, title: '현재 제목이 바뀐 정상 판본' }
  assert.equal(resolveBookShelfBook(content([stale]), [sameProduct], 'en')?.editionId, sameProduct.id)
})

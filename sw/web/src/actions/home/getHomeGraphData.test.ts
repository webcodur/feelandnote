import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import ts from 'typescript'
import type { HomeGraphData } from '@/components/features/home/introduction/types'
import type { ContentType } from '@/types/database'

const require = createRequire(import.meta.url)

function fixture(emptyLocal = false, media: ContentType = 'BOOK', validSlugs?: string[], professionOnlySlugs: string[] = []) {
  const countries: Record<string, string> = { local1: 'KR', american: 'US', local2: 'KR', local3: 'KR', american2: 'US', japanese: 'JP', french: 'FR', british: 'GB' }
  const realityFilters: unknown[] = []
  const requestedMedia: string[] = []
  const professions: string[] = []
  const excludedCalls: unknown[] = []
  const directory = Object.keys(countries).map(slug => ({ id: slug, slug, nationality: countries[slug] }))
  const mocks: Record<string, unknown> = {
    '@/lib/cache': { STATIC_REVALIDATE: 1, cachedList: (_tag: string, _keys: string[], load: () => unknown) => load(), throwOnQueryError() {} },
    './getHomePeople': {
      getHomeShowcasePeople: async (excludeSlugs?: readonly string[]) => {
        excludedCalls.push(excludeSlugs)
        const excluded = new Set(excludeSlugs ?? [])
        return [...directory.filter(p => !excluded.has(p.slug)), ...directory.filter(p => excluded.has(p.slug))]
      },
    },
    '@/lib/db/static': { createStaticClient: () => ({ from() {
      let slug = ''
      const query = {
        select: () => query,
        eq(field: string, value: string) { if (field === 'slug') slug = value; return query },
        in(_field: string, values: unknown) { realityFilters.push(values); return query },
        async maybeSingle() { return { data: countries[slug] ? { id: slug, slug, nickname: slug, avatar_url: 'avatar', nationality: countries[slug], profession: professionOnlySlugs.includes(slug) ? 'writer' : 'scientist' } : null, error: null } },
      }
      return query
    } }) },
    '@/actions/contents/getUserContents': { getPublicUserContents: async ({ userId, type }: { userId: string; type: string }) => { requestedMedia.push(type); return ({
      total: 1,
      items: type === media && !(emptyLocal && userId === 'local1') && !professionOnlySlugs.includes(userId) && (!validSlugs || validSlugs.includes(userId)) ? [{
        content_id: userId + '-book', source_url: 'https://source.test/evidence',
        public_record: { content_preview: '감상', content_preview_en: 'Review' },
        content: { type: media, title: 'Work', thumbnail_url: 'cover', bookLocale: { title: 'Book', thumbnail_url: 'cover' } },
      }] : [],
    }) } },
    '@/actions/figure-books/getFigureBookPresentations': { getFigureBookPresentationsForCeleb: async () => [] },
    '@/actions/celebs/getCelebFactionBooks': { getCelebFactionBooks: async () => [] },
    '@/actions/books/getProfessionBooks': { getProfessionBooks: async (profession: string) => {
      professions.push(profession)
      return profession === 'writer' ? [{ contentId: 'prof-book', title: 'Career Book', creator: 'Author', thumbnail: 'cover', description: 'Desc', titleBadge: null, professionCategory: 'about' }] : []
    } },
    '@/lib/celeb/authoredBooks': { getDisplayFigureBookGroups: () => ({ appeared: [], authored: [] }) },
    '@/lib/books/bookShelf': { isBookPurchaseAvailable: () => true, isBookShelfAvailable: () => true },
    '@feelandnote/content-search/book-edition-policy': { blockedBookEditionReason: () => null },
  }
  const source = ts.transpileModule(readFileSync(new URL('./getHomeGraphData.ts', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const loaded = { exports: {} as { getHomeGraphDeck: (locale: string, excludeSlugs?: readonly string[]) => Promise<HomeGraphData[]> } }
  new Function('require', 'module', 'exports', source)((id: string) => mocks[id] ?? require(id), loaded, loaded.exports)
  return { get: loaded.exports.getHomeGraphDeck, realityFilters, requestedMedia, professions, excludedCalls }
}

test('the unified home section keeps the ranked order and carries both category rows', async () => {
  const f = fixture()
  const deck = await f.get('ko')
  assert.deepEqual(deck.map(data => data.person.slug), ['local1', 'american', 'local2', 'local3', 'american2'])
  assert.ok(deck.every(data => data.branches.some(branch => branch.items.length)))
  assert.ok(deck.every(data => data.branches.some(branch => !branch.items.length)), 'Missing media or relations must not discard an otherwise useful person')
  assert.ok(deck.every(data => JSON.stringify(data.branches.map(branch => branch.key)) === JSON.stringify(['BOOK', 'VIDEO', 'MUSIC', 'GAME', 'appearance', 'authored', 'affiliation', 'profession'])))
  assert.ok(f.professions.every(value => value === 'scientist') && f.professions.length === 5, 'Profession books follow each person profession')
  assert.ok(f.realityFilters.every(values => JSON.stringify(values) === '["REAL","BOTH"]'))
})

test('an empty local profile is skipped while filling five candidates', async () => {
  const deck = await fixture(true).get('en')
  assert.equal(deck.length, 5)
  assert.ok(deck.some(data => data.person.slug === 'local2'))
  assert.ok(deck.some(data => data.person.nationality === 'US'))
  assert.equal(deck.some(data => data.person.slug === 'local1'), false)
})

test('a person with one available medium stays eligible and carries all eight categories in the same bookshelf', async () => {
  for (const media of ['BOOK', 'MUSIC', 'VIDEO', 'GAME'] as const) {
    const f = fixture(false, media)
    const deck = await f.get('ko')
    assert.deepEqual(deck.map(data => data.person.nationality), ['KR', 'US', 'KR', 'KR', 'US'])
    assert.ok(deck.every(data => data.branches.length === 8 && data.branches.filter(branch => branch.items.length).length === 1
      && data.branches.find(branch => branch.key === media)?.items.every(item => item.text && item.sourceUrl)))
    assert.deepEqual([...new Set(f.requestedMedia)], ['BOOK', 'VIDEO', 'MUSIC', 'GAME'])
  }
})

test('direct appreciations take precedence over profession-only candidates and excludeSlugs are forwarded', async () => {
  const f = fixture(false, 'BOOK', undefined, ['local1'])
  const deck = await f.get('ko', ['american'])
  assert.deepEqual(f.excludedCalls, [['american']])
  assert.equal(deck.length, 5)
  assert.equal(deck.some(data => data.person.slug === 'local1'), false, 'Profession-only candidates stay behind people with direct appreciations')
  assert.equal(deck.some(data => data.person.slug === 'american'), false, 'Excluded slugs are skipped while unseen candidates exist')
})

test('later candidates fill the person list when earlier ones have no displayable appreciation', async () => {
  const f = fixture(false, 'GAME', ['japanese', 'french', 'british'])
  const deck = await f.get('ko')
  assert.deepEqual(deck.map(data => data.person.nationality), ['JP', 'FR', 'GB'])
  assert.ok(deck.every(data => data.branches.find(branch => branch.key === 'GAME')?.items[0].sourceUrl))
})

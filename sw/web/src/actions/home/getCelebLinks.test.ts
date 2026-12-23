import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import ts from 'typescript'

const require = createRequire(import.meta.url)

function load(file: URL, mocks: Record<string, unknown>) {
  const compiled = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText
  const loaded = { exports: {} as Record<string, (...args: never[]) => Promise<unknown>> }
  new Function('require', 'module', 'exports', compiled)(
    (id: string) => mocks[id] ?? require(id), loaded, loaded.exports,
  )
  return loaded.exports
}

test('home figure links load trending figures with one public query and no enrichment reads', async () => {
  const calls: { name: string; args: Record<string, unknown>; select?: string; ids?: string[] }[] = []
  const rows = [{ id: 'figure-a', slug: 'figure-a', nickname: '이름', nickname_en: 'Name', avatar_url: null, title: '직함', title_en: 'Title', content_count: 12, nationality: 'US' }]
  const match = { id: 'figure-a', trendTitle: '검색어', rank: 1, volume: 5000, started: '2026-12-01T00:00:00Z' }
  const db = {
    rpc: (name: string, args: Record<string, unknown>) => {
      const call = { name, args, select: undefined as string | undefined, ids: undefined as string[] | undefined }
      calls.push(call)
      return {
        select: (columns: string) => { call.select = columns; return { in: (_key: string, ids: string[]) => { call.ids = ids; return Promise.resolve({ data: rows, error: null }) } } },
        then: (resolve: (value: unknown) => void) => resolve({ data: name === 'count_celebs_filtered' ? 1 : rows, error: null }),
      }
    },
    from: () => { throw new Error('The link grid must not wait for unrelated profile enrichment') },
  }
  const actions = load(new URL('./getCelebs.ts', import.meta.url), {
    'next/cache': { unstable_cache: (fn: unknown) => fn },
    '@/lib/db/static': { createStaticClient: () => db },
    '@/lib/celeb/celebNameSearchIndex': { findCelebsByName: () => { throw new Error('The link grid does not search by name') } },
    '@/lib/trends/countryTrending': { getCountryTrendingPeople: async (country: string) => {
      assert.equal(country, 'US', 'the remembered country must select the trends')
      return { available: true, matches: [match] }
    } },
    '@/lib/db/server': { createClient: () => { throw new Error('The link grid has no viewer state') } },
  })
  const home = load(new URL('../../components/features/home/HomeFigureLinks.tsx', import.meta.url), {
    'next/headers': { cookies: async () => ({ get: () => ({ value: 'US' }) }), headers: async () => ({ get: () => 'KR' }) },
    'next-intl/server': { getTranslations: async () => (key: string) => key },
    '@/actions/home': actions,
    '@/actions/home/getCelebs': actions,
    '@/components/features/celeb/FigureLinkGrid': { default: () => null },
  })
  const result = await home.default() as { props: { figures: unknown[] } } | null
  assert.ok(result, 'the figure grid should render without any enrichment queries')
  assert.deepEqual(result.props.figures, rows.map(row => ({ ...row,
    trendMatch: { title: '검색어', rank: 1, country: 'US', volume: 5000, started: '2026-12-01T00:00:00Z' } })))
  assert.equal(calls.length, 1)
  assert.equal(calls[0].name, 'get_celebs_sorted')
  assert.deepEqual(calls[0].ids, ['figure-a'])
  assert.equal(calls[0].args.p_min_content_count, 1)
  assert.equal(calls[0].args.p_sort_by, 'content_count')
  assert.equal(calls[0].args.p_include_inactive, false)
  assert.deepEqual(calls[0].args.p_celeb_realities, ['REAL', 'BOTH'])
  assert.ok(calls[0].select?.includes('nickname_en'))
  assert.ok(calls[0].select?.includes('title_en'))
  assert.equal(calls[0].select?.includes('bio'), false)
})

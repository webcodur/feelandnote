import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import ts from 'typescript'

const require = createRequire(import.meta.url)
const person = (id: string, nationality: string, overrides: Partial<{ birth_date: string | null; death_date: string | null; profession: string; total_score: number; content_count: number }> = {}) => ({
  id,
  slug: id,
  nickname: id,
  avatar_url: 'avatar',
  nationality,
  profession: overrides.profession ?? 'entrepreneur',
  total_score: overrides.total_score ?? (nationality === 'US' ? 45 : 30),
  content_count: overrides.content_count ?? 5,
  birth_date: overrides.birth_date === undefined ? '1970-01-01' : overrides.birth_date,
  death_date: overrides.death_date === undefined ? null : overrides.death_date,
})

const rows = [
  person('kr1', 'KR', { total_score: 32 }),
  person('kr2', 'KR', { total_score: 25 }),
  person('kr3', 'KR', { total_score: 22 }),
  person('jp1', 'JP', { total_score: 35 }),
  person('us1', 'US', { total_score: 45 }),
  person('us2', 'US', { total_score: 42 }),
  person('kr-empty', 'KR', { content_count: 0 }),
  person('sejong-the-great', 'KR', { birth_date: '1397-05-15', death_date: '1450-03-30', profession: 'politician', total_score: 70 }),
  person('kr-minor-ancient', 'KR', { birth_date: '1500-01-01', death_date: '1560-01-01', profession: 'author', total_score: 45 }),
  person('xi-jinping', 'CN', { profession: 'politician', total_score: 48 }),
  person('barack-obama', 'US', { profession: 'politician', total_score: 40 }),
  person('dalai-lama', 'IN', { profession: 'leader', total_score: 47 }),
  person('adolf-hitler', 'DE', { birth_date: '1889-04-20', death_date: '1945-04-30', profession: 'politician', total_score: 68 }),
  person('ross-ulbricht', 'US', { profession: 'entrepreneur', total_score: 35 }),
]

test('home people exclude blocked groups, qualify contemporary 30+ and historical 60+, and localize discovery', async () => {
  const queries: Record<string, unknown>[] = []
  const cache = new Map<string, unknown>()
  const mocks: Record<string, unknown> = {
    '@/lib/cache': {
      LIST_REVALIDATE: 3600,
      async cachedList(_tag: string, key: string[], load: () => unknown) {
        const id = JSON.stringify(key)
        if (!cache.has(id)) cache.set(id, await load())
        return cache.get(id)
      },
    },
    '@/lib/db/static': { createStaticClient: () => ({ rpc(_name: string, args: Record<string, unknown>) {
      queries.push(args)
      return { select: () => ({ order: (field: string) => {
        assert.equal(field, 'id')
        return { range: async () => ({ data: args.p_content_type
          ? (args.p_content_type === 'BOOK' ? rows : []).map(row => ({ id: row.id }))
          : [...rows.filter(row => row.content_count >= Number(args.p_min_content_count)), person('unrated', 'US', { total_score: 0 })], error: null }) }
      } }) }
    } }) },
  }
  const source = ts.transpileModule(readFileSync(new URL('./getHomePeople.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  type ResultRow = (typeof rows)[number] & { contemporary: boolean; category_count: number }
  const loaded = { exports: {} as {
    getHomeShowcasePeople: (excludeSlugs?: readonly string[]) => Promise<ResultRow[]>
    getHomeDiscoveryPeople: (country: string | null) => Promise<ResultRow[]>
  } }
  new Function('require', 'module', 'exports', source)((id: string) => mocks[id] ?? require(id), loaded, loaded.exports)
  const { getHomeShowcasePeople: showcase, getHomeDiscoveryPeople: discovery } = loaded.exports

  const korean = await discovery('kr')
  assert.deepEqual(korean.slice(0, 3).map(row => row.nationality), ['KR', 'KR', 'KR'])
  assert.equal(korean.some(row => row.id === 'kr-empty'), false, 'Discovery card still requires owned content')
  assert.equal(korean.some(row => row.id === 'unrated'), false)
  for (const blocked of ['xi-jinping', 'barack-obama', 'dalai-lama', 'adolf-hitler', 'ross-ulbricht']) {
    assert.equal(korean.some(row => row.slug === blocked), false, `Discovery must exclude ${blocked}`)
  }
  assert.ok(korean.slice(-2).every(row => !row.contemporary), 'Historical people stay behind every contemporary candidate')
  assert.ok(korean.every(row => !('birth_date' in row)))
  assert.deepEqual((await discovery('JP')).slice(0, 3).map(row => row.nationality), ['JP', 'US', 'US'], 'Other countries only fill missing local slots')
  assert.deepEqual((await discovery('US')).slice(0, 2).map(row => row.nationality), ['US', 'US'])

  const books = await showcase()
  const primaryIds = new Set(['kr1', 'jp1', 'us1', 'us2', 'sejong-the-great'])
  assert.deepEqual(new Set(books.slice(0, 5).map(row => row.id)), primaryIds, 'Showcase leads with contemporary 30+ and historical 60+')
  assert.ok(books.findIndex(row => row.id === 'kr2') >= 5)
  assert.ok(books.findIndex(row => row.id === 'kr-minor-ancient') >= 5)
  for (const blocked of ['xi-jinping', 'barack-obama', 'dalai-lama', 'adolf-hitler', 'ross-ulbricht', 'kr-empty']) {
    assert.equal(books.some(row => row.slug === blocked), false, `Showcase must exclude ${blocked}`)
  }

  const nextDraw = await showcase(['us1', 'us2'])
  assert.deepEqual(new Set(nextDraw.slice(0, 3).map(row => row.id)), new Set(['kr1', 'jp1', 'sejong-the-great']), 'Unseen primary candidates precede already-seen slugs')
  assert.deepEqual(new Set(nextDraw.slice(3, 5).map(row => row.id)), new Set(['us1', 'us2']), 'Seen primary candidates still precede fallback candidates')

  assert.equal(queries.length, 5, 'Discovery and showcases share the same qualified candidates')
  assert.deepEqual(queries.map(query => query.p_content_type), [undefined, 'BOOK', 'VIDEO', 'MUSIC', 'GAME'])
  assert.ok(queries.every(query => query.p_limit === null && query.p_sort_by === 'influence'))
  assert.ok(queries.every(query => query.p_include_inactive === false))
  assert.equal(queries[0].p_min_content_count, 5)
  assert.ok(queries.every(query => JSON.stringify(query.p_celeb_realities) === '["REAL","BOTH"]'))
})

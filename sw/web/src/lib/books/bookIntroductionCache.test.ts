import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

function loadFunction(path: string, name: string, modules: Record<string, unknown>) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8') + `\nexports.subject = ${name};`
  const exports: Record<string, unknown> = {}
  runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports, require: (id: string) => {
    if (!(id in modules)) throw new Error(`Unexpected dependency: ${id}`)
    return modules[id]
  } })
  return exports.subject as (...args: unknown[]) => Promise<string | null>
}

test('browser retries empty and rejected introductions, while sharing pending and successful reads', async () => {
  let calls = 0
  const entry = { description: 'Recovered introduction', attribution: { provider: 'yes24', url: 'https://www.yes24.com/product/goods/1', translated: false } }
  const read = loadFunction('../../hooks/useBookIntroduction.ts', 'requestIntroduction', {
    react: {},
    '@/actions/contents/fetchBookMetadata': { getBookIntroductionEntry: async () => {
      calls++
      if (calls === 1) return null
      if (calls === 2) throw new Error('Provider temporarily unavailable')
      return entry
    } },
    '@feelandnote/content-search/book-introduction-contract': {},
  })
  const reference = { isbn: '9788991290464', source: 'DAUM', sourceUrl: 'https://example.test/book' }
  const first = read(reference, 'ko')
  assert.equal(first, read(reference, 'ko'))
  assert.equal(await first, null)
  await assert.rejects(read(reference, 'ko'), /temporarily unavailable/)
  assert.deepEqual(await read(reference, 'ko'), entry)
  assert.deepEqual(await read(reference, 'ko'), entry)
  assert.equal(calls, 3)
})

test('server cache does not retain empty or failed provider reads and separates selected sources', async () => {
  let calls = 0
  const saved = new Map<string, unknown>()
  const read = loadFunction('../../actions/contents/fetchBookMetadata.ts', 'readIntroduction', {
    react: { cache: (fn: unknown) => fn },
    'next/cache': { unstable_cache: (fn: (...args: unknown[]) => Promise<unknown>) => async (...args: unknown[]) => {
      const key = JSON.stringify(args)
      if (saved.has(key)) return saved.get(key)
      const value = await fn(...args)
      saved.set(key, value)
      return value
    } },
    '@feelandnote/content-search/book-introduction': { fetchBookIntroduction: async () => {
      calls++
      if (calls === 1) return { description: null }
      if (calls === 2) throw new Error('Provider temporarily unavailable')
      return { source: 'YES24', sourceUrl: 'https://www.yes24.com/product/goods/1', description: 'Recovered introduction' }
    } },
    '@feelandnote/content-search/book-introduction-contract': {},
    '@/lib/cache': { STATIC_REVALIDATE: 604800, LIST_REVALIDATE: 3600 },
    '@/lib/utils/book-description': {
      bookIntroductionAttributionForSource: (source: string, sourceUrl: string | null) => ({
        provider: source === 'YES24' ? 'yes24' : 'daum',
        url: sourceUrl,
        translated: false,
      }),
    },
    '@/lib/utils/content-locale-text': { pickIntroForLocale: (_: unknown, values: unknown[]) => values[0] },
    '@/lib/developer-mode': {},
    '@/lib/books/developerBookIntroductionLayout': {},
    '@/lib/cacheQuery': {},
  })
  const args = ['9788991290464', 'ko', 'DAUM', 'https://example.test/book']
  await assert.rejects(read(...args), /introduction unavailable/)
  assert.equal(saved.size, 0)
  await assert.rejects(read(...args), /temporarily unavailable/)
  assert.equal(saved.size, 0)
  const expected = {
    description: 'Recovered introduction',
    attribution: { provider: 'yes24', url: 'https://www.yes24.com/product/goods/1', translated: false },
  }
  assert.deepEqual(structuredClone(await read(...args)), expected)
  assert.deepEqual(structuredClone(await read(...args)), expected)
  assert.equal(calls, 3)
  await read(args[0], args[1], 'KAKAO', 'https://example.test/other')
  assert.equal(calls, 4)
})

test('server remembers an empty introduction in the short window but never a failed read', async () => {
  const saved = new Map<string, { value: unknown, revalidate: number }>()
  let calls = 0
  let next: 'empty' | 'fail' | 'text' = 'empty'
  const read = loadFunction('../../actions/contents/fetchBookMetadata.ts', 'readIntroductionOrEmpty', {
    react: { cache: (fn: unknown) => fn },
    'next/cache': { unstable_cache: (fn: (...args: unknown[]) => Promise<unknown>, keyParts: string[], options: { revalidate: number }) => async (...args: unknown[]) => {
      const key = JSON.stringify([keyParts, args])
      if (saved.has(key)) return saved.get(key)!.value
      const value = await fn(...args)
      saved.set(key, { value, revalidate: options.revalidate })
      return value
    } },
    '@feelandnote/content-search/book-introduction': { fetchBookIntroduction: async () => {
      calls++
      if (next === 'fail') throw new Error('Provider temporarily unavailable')
      return { source: 'OPEN', sourceUrl: 'https://openlibrary.org/works/OL1W', description: next === 'text' ? 'Introduction' : null }
    } },
    '@feelandnote/content-search/book-introduction-contract': {},
    '@/lib/cache': { STATIC_REVALIDATE: 604800, LIST_REVALIDATE: 3600 },
    '@/lib/utils/book-description': {
      bookIntroductionAttributionForSource: (_source: string, sourceUrl: string | null) => ({
        provider: 'openlibrary',
        url: sourceUrl,
        translated: false,
      }),
    },
    '@/lib/utils/content-locale-text': { pickIntroForLocale: (_: unknown, values: unknown[]) => values[0] },
    '@/lib/developer-mode': {},
    '@/lib/books/developerBookIntroductionLayout': {},
    '@/lib/cacheQuery': {},
  })

  const empty = ['9780060008765', 'en', 'OPEN', null]
  assert.equal(await read(...empty), null)
  assert.equal(await read(...empty), null)
  assert.equal(calls, 1)
  assert.deepEqual([...saved.values()].map(entry => entry.revalidate), [3600])

  next = 'fail'
  const failing = ['9780000000002', 'en', 'OPEN', null]
  await assert.rejects(read(...failing), /temporarily unavailable/)
  await assert.rejects(read(...failing), /temporarily unavailable/)
  assert.equal(calls, 3)
  assert.equal(saved.size, 1)

  next = 'text'
  assert.deepEqual(structuredClone(await read('9780000000019', 'en', 'OPEN', null)), {
    description: 'Introduction',
    attribution: { provider: 'openlibrary', url: 'https://openlibrary.org/works/OL1W', translated: false },
  })
  assert.equal(calls, 4)
})

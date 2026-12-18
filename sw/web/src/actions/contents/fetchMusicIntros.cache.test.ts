import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

test('music intros that time out are remembered empty in the short window, never in the 7-day cache', async () => {
  const saved = new Map<string, { value: unknown, revalidate: number }>()
  let wikipediaCalls = 0
  let timeout = true
  const exports: Record<string, unknown> = {}
  const source = readFileSync(new URL('./fetchMusicIntros.ts', import.meta.url), 'utf8')
  runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports, AbortSignal, require: (id: string) => ({
    'next/cache': { unstable_cache: (fn: (...args: unknown[]) => Promise<unknown>, keyParts: string[], options: { revalidate: number }) =>
      async (...args: unknown[]) => {
        const key = JSON.stringify([keyParts, args])
        if (saved.has(key)) return saved.get(key)!.value
        const value = await fn(...args)
        saved.set(key, { value, revalidate: options.revalidate })
        return value
      } },
    '@feelandnote/content-search/lastfm': { isLastfmEnabled: () => false },
    '@feelandnote/content-search/wikipedia': { MUSIC_INTRO_BUDGET_MS: 3000, getMusicIntro: async () => {
      wikipediaCalls++
      if (timeout) throw new Error('This operation was aborted')
      return { text: 'A song by the artist.', url: 'https://en.wikipedia.org/wiki/Song' }
    } },
    '@/lib/cache': { STATIC_REVALIDATE: 604800, LIST_REVALIDATE: 3600 },
    '@/lib/cacheQuery': { coalesceCacheQuery: (_key: string, read: () => Promise<unknown>) => read() },
  } as Record<string, unknown>)[id] })
  const fetchMusicIntros = exports.fetchMusicIntros as (unit: string, names: Record<string, string>, locale: string) => Promise<unknown[]>

  const slow = { enTitle: 'Slow Song', enArtist: 'Artist' }
  assert.equal(JSON.stringify(await fetchMusicIntros('track', slow, 'en')), '[]')
  assert.equal(JSON.stringify(await fetchMusicIntros('track', slow, 'en')), '[]')
  assert.equal(wikipediaCalls, 1)
  assert.deepEqual([...saved.values()].map(entry => entry.revalidate), [3600])

  timeout = false
  const found = await fetchMusicIntros('track', { enTitle: 'Song', enArtist: 'Artist' }, 'en')
  assert.equal(found.length, 1)
  assert.deepEqual([...saved.values()].map(entry => entry.revalidate).sort(), [3600, 3600, 604800].sort())
})

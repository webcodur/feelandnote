import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import ts from 'typescript'

function loadVisitor() {
  const jar = new Map<string, string>()
  const store = {
    get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined),
    set: (name: string, value: string) => { jar.set(name, value) },
  }
  const source = readFileSync(new URL('./engagement-visitor.ts', import.meta.url), 'utf8')
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const loaded = { exports: {} as { getEngagementVisitor: (persist: boolean) => Promise<string> } }
  const requireMock = (name: string) => {
    if (name === 'server-only') return {}
    if (name === 'next/headers') return { cookies: async () => store }
    if (name === 'node:crypto') return process.getBuiltinModule('node:crypto')
    throw new Error(`Unexpected module: ${name}`)
  }
  new Function('require', 'module', 'exports', compiled)(requireMock, loaded, loaded.exports)
  return { visitor: loaded.exports.getEngagementVisitor, jar }
}

test('읽기만 하는 요청은 쿠키를 심지 않고, 좋아요를 누를 때 심은 방문자를 이후 읽기가 알아본다', async (t) => {
  const before = process.env.DB_SECRET_KEY
  process.env.DB_SECRET_KEY = 'test-only'
  t.after(() => {
    if (before === undefined) delete process.env.DB_SECRET_KEY
    else process.env.DB_SECRET_KEY = before
  })
  const { visitor, jar } = loadVisitor()

  assert.match(await visitor(false), /^[0-9a-f]{64}$/)
  assert.equal(jar.size, 0, '읽기에서 쿠키를 쓰면 Next가 화면 전체를 다시 내려보낸다')

  const liked = await visitor(true)
  assert.equal(jar.size, 1)
  assert.equal(await visitor(false), liked)
})

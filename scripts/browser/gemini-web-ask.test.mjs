import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { buildGeminiWebJob, loadProfilesFromFile, parseProfilesList } from './gemini-web-ask.mjs'

test('builds a generic text job without reading-way instructions or sends log', () => {
  const job = buildGeminiWebJob({
    slug: 'shorts polish/ddl',
    prompt: '문장을 다듬어 줘',
    profiles: ['Profile 26', 'Profile 4', 'Profile 26'],
    model: 'neon-mid',
    out: 'tmp/out.md',
  })
  assert.equal(job.slug, 'shorts-polish-ddl')
  assert.equal(job.outputMode, 'text')
  assert.equal(job.rawPrompt, true)
  assert.equal(job.askSources, false)
  assert.equal(job.checkWebBlocked, false)
  assert.equal(job.sendsLog, null)
  assert.deepEqual(job.paidProfileIds, ['Profile 26', 'Profile 4'])
  assert.equal(job.prompt, '문장을 다듬어 줘')
  assert.equal(job.timeoutMs, 360000)
})

test('validates required inputs, format, and model', () => {
  assert.throws(() => buildGeminiWebJob({ profiles: ['Profile 26'] }), /prompt or promptFile/)
  assert.throws(() => buildGeminiWebJob({ prompt: 'a', promptFile: 'b', profiles: ['Profile 26'] }), /only one/)
  assert.throws(() => buildGeminiWebJob({ prompt: 'a', profiles: [] }), /--profile/)
  assert.throws(() => buildGeminiWebJob({ prompt: 'a', profiles: ['Profile 26'], format: 'xml' }), /Invalid format/)
  assert.throws(() => buildGeminiWebJob({ prompt: 'a', profiles: ['Profile 26'], model: 'carbon' }), /Invalid model/)
})

test('loads deduplicated profiles from use or paid/free arrays with exclusions', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'gem-ask-test-'))
  try {
    const f1 = path.join(dir, 'use.json')
    await fs.writeFile(f1, JSON.stringify({ use: ['Profile 26', 'Profile 4', 'Profile 7', 'Profile 26'] }))
    assert.deepEqual(await loadProfilesFromFile(f1, { exclude: ['Profile 7'] }), ['Profile 26', 'Profile 4'])
    const f2 = path.join(dir, 'pool.json')
    await fs.writeFile(f2, JSON.stringify({ paidProfileIds: ['Profile 26'], freeProfileIds: ['Profile 26', 'Profile 10'] }))
    assert.deepEqual(await loadProfilesFromFile(f2), ['Profile 26', 'Profile 10'])
    assert.deepEqual(parseProfilesList(' Profile 26, Profile 4, Profile 26 '), ['Profile 26', 'Profile 4'])
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
})

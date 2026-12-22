import assert from 'node:assert/strict'
import test from 'node:test'
import { runWebPool } from './ego-gemini-pool.mjs'

test('tries the web-only paid profiles before free and deduplicates entries', async () => {
  const attempted = []
  const result = await runWebPool({ paidProfileIds: ['paid-a', 'paid-b'], freeProfileIds: ['paid-a', 'free-a'] }, async profile => {
    attempted.push(profile)
    return { res: { ok: profile === 'free-a', why: 'limit_reached' } }
  })
  assert.equal(result.res.ok, true)
  assert.deepEqual(attempted, ['paid-a', 'paid-b', 'free-a'])
})

test('stops on a browser verification prompt and pins resumed chats to their profile', async () => {
  const attempted = []
  const verify = async profile => {
    attempted.push(profile)
    return { res: { ok: false, why: 'captcha_sorry' } }
  }
  await runWebPool({ paidProfileIds: ['paid-a'], freeProfileIds: ['free-a'] }, verify)
  await assert.rejects(runWebPool({ resumeUrl: 'saved-chat', freeProfileIds: ['free-a'] }, verify), /original profileId/)
  await runWebPool({ resumeUrl: 'saved-chat', profileId: 'original', paidProfileIds: ['paid-a'] }, verify)
  assert.deepEqual(attempted, ['paid-a', 'original'])
})

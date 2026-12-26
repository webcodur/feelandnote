import assert from 'node:assert/strict'
import test from 'node:test'
import { RequestTimeoutError, withTimeout } from './withTimeout'

test('제때 온 응답과 원래 오류는 그대로 돌려준다', async () => {
  assert.equal(await withTimeout(Promise.resolve(1), 50), 1)
  await assert.rejects(withTimeout(Promise.reject(new Error('원래 오류')), 50), /원래 오류/)
})

test('응답이 끝내 오지 않으면 시간 초과로 끝낸다', async () => {
  await assert.rejects(withTimeout(new Promise(() => {}), 20), RequestTimeoutError)
})

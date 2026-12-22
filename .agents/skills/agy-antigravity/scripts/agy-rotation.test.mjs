import assert from 'node:assert/strict'
import test from 'node:test'
import { agyCall, AGY_TEXT_MODEL as high } from './agy-call.mjs'
import { createAgyRotation } from './agy-rotation.mjs'

const flash = 'gemini-3.8-flash-high'
const quota = () => Object.assign(new Error('Individual quota reached'), { quotaExhausted: true })

function pool({ allowSwitch = true, invoke }) {
  let active = 'pro-a@example.test'
  const rows = ['free-a', 'pro-a', 'excluded', 'pro-b', 'free-b', 'free-c'].map(id => `${id}@example.test`)
  const switched = []
  const calls = []
  const run = createAgyRotation({
    allowSwitch,
    accounts: () => rows.map(email => ({ email, active: email === active })),
    settings: () => ({ preferred: [rows[1], rows[3]], excluded: new Set([rows[2]]) }),
    models: () => active.startsWith('free-a') ? flash : high,
    selectAccount: email => { switched.push(email); active = email },
    invoke: (prompt, { model }) => {
      calls.push([active, model, prompt])
      return invoke(active, prompt)
    },
  })
  return { run, switched, calls }
}

test('tries each Pro account before free and only invokes Hydrogen High', async () => {
  const { run, switched, calls } = pool({ invoke: email => {
    if (email.startsWith('pro')) throw quota()
    if (email.startsWith('free-b')) throw Object.assign(new Error('timeout'), { accountIneligible: true })
    return 'OK'
  } })
  let actualModel
  assert.equal(await run('first', { model: flash, onModel: model => { actualModel = model } }), 'OK')
  assert.equal(actualModel, high)
  assert.equal(await run('second'), 'OK')
  assert.deepEqual(switched, ['pro-b@example.test', 'free-a@example.test', 'free-b@example.test', 'free-c@example.test'])
  assert.deepEqual(calls.map(([email, model]) => [email, model]), [
    ['pro-a@example.test', high], ['pro-b@example.test', high], ['free-b@example.test', high],
    ['free-c@example.test', high], ['free-c@example.test', high],
  ])
})

test('rejects an explicit Flash request before launching the text CLI', () => {
  assert.throws(() => agyCall('fixture', { model: flash }), /Flash/)
})

test('waits for a concurrent request to finish before switching', async () => {
  const slow = Promise.withResolvers()
  const started = Promise.withResolvers()
  const { run, switched } = pool({ invoke: (email, prompt) => {
    if (prompt === 'slow') { started.resolve(); return slow.promise }
    if (email.startsWith('pro-a')) throw quota()
    return 'pro-b used'
  } })
  const pending = run('slow')
  await started.promise
  const next = run('next')
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(switched, [])
  slow.resolve('first finished')
  assert.deepEqual(await Promise.all([pending, next]), ['first finished', 'pro-b used'])
  assert.deepEqual(switched, ['pro-b@example.test'])
})

test('keeps the current account when switching is disabled', async () => {
  const { run, switched } = pool({ allowSwitch: false, invoke: () => { throw quota() } })
  await assert.rejects(run('next'), { code: 'AGY_POOL_EXHAUSTED' })
  assert.deepEqual(switched, [])
})

test('reports exhaustion after checking every eligible free account', async () => {
  const { run, calls } = pool({ invoke: () => { throw quota() } })
  await assert.rejects(run('next'), { code: 'AGY_POOL_EXHAUSTED' })
  assert.equal(calls.length, 4)
})

test('keeps server capacity errors on the current account', async () => {
  const { run, switched } = pool({ invoke: () => { throw new Error('503: model not available due to high traffic') } })
  await assert.rejects(run('next'), /high traffic/)
  assert.deepEqual(switched, [])
})

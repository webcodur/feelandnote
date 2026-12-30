import assert from 'node:assert/strict'
import test from 'node:test'
import { GEMINI_PACE, planTurn } from './gemini-accounts.mjs'
const T = 1e12

test('같은 계정은 정한 간격을 두고, 다른 계정도 겹치지 않는다', () => {
  const a = planTurn({}, 'A', T, 0)
  assert.equal(a.wait, 0)
  assert.equal(planTurn(a.state, 'A', T, 0).wait, GEMINI_PACE.gapMs[0])
  const b = planTurn(a.state, 'B', T, 0)
  assert.equal(b.wait, GEMINI_PACE.apartMs)
  assert.equal(planTurn(b.state, 'C', T, 0).wait, 2 * GEMINI_PACE.apartMs)
})

test('하루 몫을 다 쓴 계정은 24시간이 지나야 다시 쓴다', () => {
  let state = {}, now = T
  for (let i = 0; i < GEMINI_PACE.perDay; i++) { const p = planTurn(state, 'A', now, 1); state = p.state; now += p.wait }
  assert.equal(planTurn(state, 'A', now).why, 'limit_reached')
  assert.equal(planTurn(state, 'B', now).why, undefined)
  assert.equal(planTurn(state, 'A', now + 24 * 3600e3 + 1).why, undefined)
})

test('쉬는 계정은 그 계정만, 정책 제한은 모든 계정을 멈춘다', () => {
  const rest = { rest: { A: T + 1 } }
  assert.equal(planTurn(rest, 'A', T).why, 'limit_reached')
  assert.equal(planTurn(rest, 'B', T).wait, 0)
  assert.equal(planTurn({ stop: { id: 'A' } }, 'B', T).why, 'policy_stop')
})

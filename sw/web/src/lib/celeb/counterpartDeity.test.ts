import assert from 'node:assert/strict'
import test from 'node:test'
import { findCounterpartDeity } from './counterpartDeity'

const person = (id: string, nationality: string, publication_status = 'active') =>
  ({ id, slug: id, nickname: id, nickname_en: id, nationality, publication_status })
const row = (from: ReturnType<typeof person>, to: ReturnType<typeof person>, rel_type = 'counterpart') => ({ from, to, rel_type })

test('저장 방향과 무관하게 상대 문화권의 이름을 고른다', () => {
  const rows = [row(person('jupiter', 'IT'), person('zeus', 'GR'))]
  assert.equal(findCounterpartDeity(rows, 'jupiter')?.slug, 'zeus')
  assert.equal(findCounterpartDeity(rows, 'jupiter')?.culture, 'greek')
  assert.equal(findCounterpartDeity(rows, 'zeus')?.culture, 'roman')
})

test('사람끼리의 맞상대, 비공개 상대, 다른 관계는 이름표로 쓰지 않는다', () => {
  assert.equal(findCounterpartDeity([row(person('putin', 'RU'), person('burns', 'US'))], 'putin'), null)
  assert.equal(findCounterpartDeity([row(person('jupiter', 'IT'), person('zeus', 'GR', 'draft'))], 'jupiter'), null)
  assert.equal(findCounterpartDeity([row(person('jupiter', 'IT'), person('zeus', 'GR'), 'rival')], 'jupiter'), null)
})

import assert from 'node:assert/strict'
import test from 'node:test'
import {
  HOME_DISCOVERY_COUNT,
  HOME_PEOPLE_COUNT,
  homePersonWeight,
  isHomeExcludedPerson,
  isHomePersonContemporary,
  isHomeShowcasePerson,
  orderHomePeople,
  sampleHomePeople,
} from './homePeople'

const people = [
  { id: 'kr1', country: 'KR' }, { id: 'kr2', country: 'KR' }, { id: 'us1', country: 'US' },
  { id: 'us2', country: 'US' }, { id: 'jp', country: 'JP' }, { id: 'kr1', country: 'KR' },
]
const choose = (country: string | null) =>
  orderHomePeople(people, country, person => person.id, person => person.country).slice(0, HOME_DISCOVERY_COUNT).map(person => person.id)

test('home discovery places visitors’ country first, then US, then remaining countries without duplicates', () => {
  assert.deepEqual(choose('KR'), ['kr1', 'kr2', 'us1'])
  assert.deepEqual(choose('JP'), ['jp', 'us1', 'us2'])
  assert.deepEqual(choose('US'), ['us1', 'us2', 'kr1'])
  assert.equal(orderHomePeople(people, 'KR', person => person.id, person => person.country).length, 5)
})

test('missing visitor country preserves the incoming random order without forcing US', () => {
  assert.deepEqual(choose(null), ['kr1', 'kr2', 'us1'])
  assert.deepEqual(choose('IS'), ['us1', 'us2', 'kr1'])
  assert.deepEqual(orderHomePeople([], 'KR', String, () => null), [])
})

test('gentle weights keep multi-category boost bounded at 1.45x', () => {
  assert.equal(homePersonWeight({ category_count: 1 }), 1)
  assert.ok(Math.abs(homePersonWeight({ category_count: 2 }) - 1.15) < 1e-9)
  assert.ok(Math.abs(homePersonWeight({ category_count: 3 }) - 1.3) < 1e-9)
  assert.ok(Math.abs(homePersonWeight({ category_count: 4 }) - 1.45) < 1e-9)
  assert.ok(homePersonWeight({ category_count: 4 }) < 1.5)
})

test('random sampling puts unseen slugs ahead of already-seen slugs and cycles cleanly when exhausted', () => {
  const pool = Array.from({ length: 10 }, (_, index) => ({ id: String(index), slug: `p-${index}`, category_count: (index % 4) + 1 }))
  let state = 123456789
  const rng = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 0x100000000
  }
  const first = sampleHomePeople(pool, { random: rng }).slice(0, HOME_PEOPLE_COUNT).map(p => p.slug)
  const second = sampleHomePeople(pool, { excludeSlugs: first, random: rng }).slice(0, HOME_PEOPLE_COUNT).map(p => p.slug)
  assert.equal(first.length, HOME_PEOPLE_COUNT)
  assert.equal(second.length, HOME_PEOPLE_COUNT)
  assert.equal(second.some(slug => first.includes(slug)), false, 'Unseen candidates fill the next reset first')
  const third = sampleHomePeople(pool, { excludeSlugs: [...first, ...second], random: rng })
  assert.equal(third.length, pool.length, 'Exhausting the pool still returns the full pool in a fresh order')
})

test('showcase qualification admits contemporary 30+ and historical 60+, excluding politicians, leaders, dictators and felons', () => {
  assert.equal(isHomeShowcasePerson({ slug: 'jensen-huang', profession: 'entrepreneur', contemporary: true, total_score: 30 }), true)
  assert.equal(isHomeShowcasePerson({ slug: 'minor-contemporary', profession: 'entrepreneur', contemporary: true, total_score: 29 }), false)
  assert.equal(isHomeShowcasePerson({ slug: 'aristotle', profession: 'humanities_scholar', contemporary: false, total_score: 77 }), true)
  assert.equal(isHomeShowcasePerson({ slug: 'sejong-the-great', profession: 'politician', contemporary: false, total_score: 70 }), true)
  assert.equal(isHomeShowcasePerson({ slug: 'mid-historical', profession: 'author', contemporary: false, total_score: 59 }), false)

  assert.equal(isHomeExcludedPerson({ slug: 'xi-jinping', profession: 'politician', contemporary: true }), true)
  assert.equal(isHomeExcludedPerson({ slug: 'barack-obama', profession: 'politician', contemporary: true }), true)
  assert.equal(isHomeExcludedPerson({ slug: 'donald-trump', profession: 'politician', contemporary: true }), true)
  assert.equal(isHomeExcludedPerson({ slug: 'dalai-lama', profession: 'leader', contemporary: true }), true)
  assert.equal(isHomeExcludedPerson({ slug: 'jesus', profession: 'leader', contemporary: false }), true)
  assert.equal(isHomeExcludedPerson({ slug: 'adolf-hitler', profession: 'politician', contemporary: false }), true)
  assert.equal(isHomeExcludedPerson({ slug: 'joseph-stalin', profession: 'politician', contemporary: false }), true)
  assert.equal(isHomeExcludedPerson({ slug: 'mao-zedong', profession: 'politician', contemporary: false }), true)
  assert.equal(isHomeExcludedPerson({ slug: 'subcomandante-marcos', profession: 'commander', contemporary: true }), true)
  assert.equal(isHomeExcludedPerson({ slug: 'ross-ulbricht', profession: 'entrepreneur', contemporary: true }), true)
  assert.equal(isHomeShowcasePerson({ slug: 'xi-jinping', profession: 'politician', contemporary: true, total_score: 48 }), false)
  assert.equal(isHomeShowcasePerson({ slug: 'adolf-hitler', profession: 'politician', contemporary: false, total_score: 68 }), false)
})

test('contemporary people were born from 1900 and are alive', () => {
  assert.equal(isHomePersonContemporary('1971-06-28', null), true)
  assert.equal(isHomePersonContemporary('1955-02-24', '2011-10-05'), false)
  assert.equal(isHomePersonContemporary('1879-03-14', ''), false)
  assert.equal(isHomePersonContemporary('-384', null), false)
  assert.equal(isHomePersonContemporary(null, null), false)
})

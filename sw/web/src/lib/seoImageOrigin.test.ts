import assert from 'node:assert/strict'
import test from 'node:test'

import { assertPublicImageHost, isAllowedSeoImageUrl, normalizeSeoImageUrl } from './seoImageOrigin'

test('allows public HTTPS cover hosts, including publisher and bookstore CDNs', () => {
  for (const value of [
    'https://covers.openlibrary.org/b/id/123-L.jpg',
    'https://ia801234.us.archive.org/view_archive.php?archive=/example.zip',
    'https://assets.feelandnote.com/celebs/example/avatar.webp',
    'https://images-na.ssl-images-amazon.com/images/I/41abc.jpg',
    'https://cdn.shopify.com/s/files/1/cover.jpg',
    'https://images.penguinrandomhouse.com/cover/9780143127741',
  ]) {
    assert.equal(isAllowedSeoImageUrl(new URL(value)), true, value)
  }
})

test('rejects insecure, local, literal-address and credentialed URLs', () => {
  for (const value of [
    'http://archive.org/download/example.jpg',
    'https://localhost/cover.jpg',
    'https://intranet/cover.jpg',
    'https://printer.local/cover.jpg',
    'https://metadata.internal/cover.jpg',
    'https://127.0.0.1/cover.jpg',
    'https://10.0.0.5/cover.jpg',
    'https://[::1]/cover.jpg',
    'https://user:password@t1.daumcdn.net/cover.jpg',
    'https://t1.daumcdn.net:8080/cover.jpg',
  ]) {
    assert.equal(isAllowedSeoImageUrl(new URL(value)), false, value)
  }
})

test('names that resolve to local or private addresses are refused', async () => {
  const resolver = (addresses: string[]) => async () => addresses.map((address) => ({ address, family: address.includes(':') ? 6 : 4 }))
  await assertPublicImageHost('cdn.example.com', resolver(['93.184.216.34', '2606:2800:220:1::248']))
  for (const addresses of [['10.0.0.178'], ['93.184.216.34', '127.0.0.1'], ['169.254.169.254'], ['::ffff:127.0.0.1'], ['fd00::1'], []]) {
    await assert.rejects(assertPublicImageHost('rebind.example.com', resolver(addresses)), /허용되지 않은 이미지 호스트/, addresses.join(','))
  }
})

test('legacy HTTP covers upgrade to HTTPS unless the host is local', () => {
  for (const host of ['t1.daumcdn.net', 'books.google.com']) {
    const normalized = normalizeSeoImageUrl(new URL(`http://${host}/cover.jpg`))
    assert.equal(normalized.href, `https://${host}/cover.jpg`)
    assert.equal(isAllowedSeoImageUrl(normalized), true)
  }
  for (const source of [
    'http://127.0.0.1/cover.jpg',
    'http://user:password@t1.daumcdn.net/cover.jpg',
    'http://t1.daumcdn.net:8080/cover.jpg',
  ]) {
    assert.equal(normalizeSeoImageUrl(new URL(source)).href, source)
    assert.equal(isAllowedSeoImageUrl(normalizeSeoImageUrl(new URL(source))), false)
  }
})

test('Kakao originals must still pass the origin policy after conversion', () => {
  const wrap = (source: string) => new URL('https://search1.kakaocdn.net/thumb/?fname=' + encodeURIComponent(source))
  assert.equal(normalizeSeoImageUrl(wrap('http://t1.daumcdn.net/book.jpg')).href, 'https://t1.daumcdn.net/book.jpg')
  for (const source of ['http://127.0.0.1/private', 'https://user:password@t1.daumcdn.net/book.jpg', 'not a URL']) {
    const wrapper = wrap(source)
    assert.equal(normalizeSeoImageUrl(wrapper).href, wrapper.href)
    assert.equal(isAllowedSeoImageUrl(normalizeSeoImageUrl(wrapper)), false)
  }
  const unrelated = new URL('https://attacker.example/?fname=https://t1.daumcdn.net/book.jpg')
  assert.equal(normalizeSeoImageUrl(unrelated).href, unrelated.href)
})

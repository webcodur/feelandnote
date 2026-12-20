import { lookup } from 'node:dns/promises'
import { BlockList, isIP } from 'node:net'
import { normalizeKakaoBookCoverUrl } from '@feelandnote/content-search/kakao-books'

// 표지는 출판사·서점 어디서든 온다. 공개 HTTPS 이미지는 받고, 로컬·내부망으로 가는 주소만 막는다.
const LOCAL_HOST_SUFFIXES = ['.localhost', '.local', '.internal', '.lan', '.home.arpa']

const NON_PUBLIC_ADDRESSES = new BlockList()
for (const [network, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3],
] as const) NON_PUBLIC_ADDRESSES.addSubnet(network, prefix, 'ipv4')
NON_PUBLIC_ADDRESSES.addAddress('::', 'ipv6')
NON_PUBLIC_ADDRESSES.addAddress('::1', 'ipv6')
for (const [network, prefix] of [['fc00::', 7], ['fe80::', 10], ['ff00::', 8]] as const) {
  NON_PUBLIC_ADDRESSES.addSubnet(network, prefix, 'ipv6')
}

export function isAllowedSeoImageUrl(url: URL): boolean {
  if (url.protocol !== 'https:') return false
  if (url.username || url.password || url.port) return false

  const hostname = url.hostname.toLowerCase().replace(/\.$/, '')
  if (isIP(hostname.replace(/^\[|\]$/g, ''))) return false
  if (!hostname.includes('.') || LOCAL_HOST_SUFFIXES.some((suffix) => hostname.endsWith(suffix))) return false
  // 카카오 썸네일 감싸개는 normalizeSeoImageUrl이 원본으로 푼 주소로만 받는다
  return hostname !== 'search1.kakaocdn.net'
}

type ResolveHost = (hostname: string, options: { all: true; verbatim: true }) => Promise<{ address: string; family: number }[]>

/** 공개 이름이 내부 주소를 가리켜 서버 안쪽으로 들어오는 요청을 막는다. 리다이렉트마다 다시 확인한다 */
export async function assertPublicImageHost(hostname: string, resolve: ResolveHost = lookup): Promise<void> {
  const addresses = await resolve(hostname, { all: true, verbatim: true })
  const blocked = addresses.length === 0 || addresses.some(({ address, family }) =>
    NON_PUBLIC_ADDRESSES.check(address, family === 6 ? 'ipv6' : 'ipv4'))
  if (blocked) throw new Error(`허용되지 않은 이미지 호스트: ${hostname}`)
}

/** Read legacy cover URLs through the same conversion used at collection time. */
export function normalizeSeoImageUrl(url: URL): URL {
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port) return url

  if (url.hostname === 'search1.kakaocdn.net') {
    try {
      const source = normalizeKakaoBookCoverUrl(url.href)
      if (!source) return url
      const original = new URL(source)
      // Unwrapping a URL must never point the fetch at a local or private host.
      return isAllowedSeoImageUrl(original) ? original : url
    } catch {
      return url
    }
  }

  if (url.protocol === 'http:') {
    const secure = new URL(url.href)
    secure.protocol = 'https:'
    if (isAllowedSeoImageUrl(secure)) return secure
  }
  return url
}

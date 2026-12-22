// 블로그 책 표지 설명란의 서점 링크(「YES24 · 쿠팡」).
// 규칙: docs/project/blog/blog-02-naver-post-format.md 「1.2 본문 규칙」.
import fs from 'node:fs';

// 쿠팡 파트너스 고지 문장. 서비스 화면과 같은 문장이다(sw/web/messages/ko/content.json content.purchase.partnersNotice). 블로그 고지의 문구·모양은 미정이라 지금은 remove-coupang-notice.mjs가 예전 고지를 찾는 데만 쓴다.
const messages = JSON.parse(fs.readFileSync(new URL('../../../../web/messages/ko/content.json', import.meta.url), 'utf8'));
export const COUPANG_NOTICE = messages.content.purchase.partnersNotice;

export const STORE_LABEL = Object.freeze({ yes24: 'YES24', coupang: '쿠팡' });
export const STORE_SEPARATOR = ' · ';
export const STORE_CAPTION = STORE_LABEL.yes24 + STORE_SEPARATOR + STORE_LABEL.coupang;
// 쿠팡 링크를 붙이기 전의 설명란 문구(검색·상품).
export const YES24_ONLY_CAPTION = /^YES24에서 (보기|찾기)$/;

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const run = inner => `<span style="font-weight:700;"><strong>${inner}</strong></span>`;

/** 설명란에 붙여 넣을 한 문단. 두 링크 모두 굵게, 가운데 정렬 */
export function storeCaptionHtml(yes24Href, coupangHref) {
  return `<p style="text-align:center;">${run(`<a href="${esc(yes24Href)}">${STORE_LABEL.yes24}</a>`)}${run(STORE_SEPARATOR)}${run(`<a href="${esc(coupangHref)}">${STORE_LABEL.coupang}</a>`)}</p>`;
}

/** 설명란 두 링크 [{text, href}] — 편집기 원고(unified-article.mjs)의 cover-caption 링크 묶음 */
export const storeLinks = (yes24Href, coupangHref) => [{ text: STORE_LABEL.yes24, href: yes24Href }, { text: STORE_LABEL.coupang, href: coupangHref }];

/** 쿠팡 파트너스 상품·검색 경유지 주소인가 */
export function isCoupangHref(value) {
  let url;try { url = new URL(value); } catch { return false; }
  return url.protocol === 'https:' && url.hostname === 'link.coupang.com' && /^\/re\/AFFS(DP|RP)$/.test(url.pathname) && !!url.searchParams.get('lptag');
}

/** 서비스 구매 경로가 주는 쿠팡 주소. 상품이 있으면 상품 페이지, 없으면 파트너스 검색 경유지다. 두 번까지 묻는다 */
export async function serviceCoupang(contentId, { fetcher = fetch, wait = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await wait(3000);
    const res = await fetcher(`https://feelandnote.com/api/books/purchase/${contentId}?locale=ko&seller=coupang`, { redirect: 'manual', signal: AbortSignal.timeout(20000) });
    const location = res.headers.get('location');
    if (!location) continue;
    const url = new URL(location, 'https://feelandnote.com');
    if (isCoupangHref(url.href)) return url.href;
  }
  return null;
}

/** YES24 주소의 종류. 수수료는 애드온 주소(apis.yes24.com/a/<회원키>/goods/<상품번호>)에만 붙고 일반 상품·검색 주소에는 없다(docs/project/operations/ops-03-affiliate-commerce.md) */
export function yes24LinkKind(value) {
  let url;try { url = new URL(value); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  if (url.hostname === 'apis.yes24.com') return /^\/a\/[A-Za-z0-9_-]{1,200}\/goods\/\d+$/.test(url.pathname) && !url.search && !url.hash ? 'addon' : null;
  if (!(url.hostname === 'yes24.com' || url.hostname.endsWith('.yes24.com'))) return null;
  if (/^\/Product\/Goods\/\d+\/?$/i.test(url.pathname)) return 'product';
  if (/^\/Product\/Search\/?$/i.test(url.pathname)) return 'search';
  return null;
}

/** 서비스 구매 경로가 주는 YES24 애드온 주소. 상품이 없거나 애드온이 아니면 null. 첫 응답은 낡은 캐시일 수 있어 두 번까지 묻는다 */
export async function serviceYes24(contentId, { fetcher = fetch, wait = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await wait(3000);
    const res = await fetcher(`https://feelandnote.com/api/books/purchase/${contentId}?locale=ko&seller=yes24`, { redirect: 'manual', signal: AbortSignal.timeout(20000) });
    const location = res.headers.get('location');
    if (!location) continue;
    const url = new URL(location, 'https://feelandnote.com');
    if (yes24LinkKind(url.href) === 'addon') return url.href;
  }
  return null;
}

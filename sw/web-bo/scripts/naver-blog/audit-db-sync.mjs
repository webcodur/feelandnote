// 올라간 인물 글(공개·예약)의 독서 방식·감상 배경·인물 안내를 현재 DB와 대조한다. 블로그·DB는 읽기만 한다.
// 기준은 본문 사본(bodies/<글번호>.html)이다. 먼저 `portrait-board.mjs --bodies`로 사본을 새로 받는다.
// 실행(sw/web-bo): node --env-file=.env scripts/naver-blog/audit-db-sync.mjs [--json=<절대경로>]
// 결과의 readingWay·reviews 글번호는 replace-reading-way·replace-reviews의 --logs로, guide는 apply-editorial-changes로 고친다.
import { createClient } from '@feelandnote/db';
import fs from 'node:fs';
import { ASSETS } from '../blog-assets.mjs';
import { reviewSections, reviewParagraphs } from './replace-reviews.mjs';

const B = ASSETS + '/naver-blog';
const posts = JSON.parse(fs.readFileSync(B + '/posts.json', 'utf8'));
const db = createClient(process.env.NEXT_PUBLIC_DB_API_URL, process.env.DB_SECRET_KEY);
const slugOf = p => p.slug ?? (p.target || '').replace('/celeb/', '');
const active = posts.filter(p => p.kind === 'celeb' && ['ok', 'check'].includes(p.link) && slugOf(p));
const decode = s => s.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/​/g, '').trim();
// 블로그는 서비스 표기로 부호를 바꿔 싣는다(『』→《》, 곧은 따옴표→“”‘’). 부호와 공백은 비교에서 뺀다.
const norm = s => s.replace(/[​\s"'“”‘’「」『』《》〈〉<>*]+/g, '');
const paragraphs = s => (s ?? '').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean);
const page = async q => { const out = []; for (let f = 0; ; f += 1000) { const { data, error } = await q().range(f, f + 999); if (error) throw error; out.push(...data); if (data.length < 1000) return out; } };

const slugs = [...new Set(active.map(slugOf))], celebs = [];
for (let i = 0; i < slugs.length; i += 100) { const { data, error } = await db.from('celebs').select('id,slug,reading_way').in('slug', slugs.slice(i, i + 100)); if (error) throw error; celebs.push(...data); }
const bySlug = new Map(celebs.map(c => [c.slug, c])), ids = celebs.map(c => c.id), reviews = [], guides = [];
for (let i = 0; i < ids.length; i += 50) {
  reviews.push(...await page(() => db.from('celeb_contents').select('celeb_id,content_id,review').in('celeb_id', ids.slice(i, i + 50))));
  const { data, error } = await db.from('celeb_explanations').select('profile_id,plain_text').in('profile_id', ids.slice(i, i + 50)); if (error) throw error; guides.push(...data);
}
const review = new Map(reviews.map(r => [r.celeb_id + ':' + r.content_id, r.review])), guide = new Map(guides.map(g => [g.profile_id, g.plain_text]));

const found = { readingWay: [], reviews: [], guide: [], missingBody: [] };
for (const p of active) {
  const c = bySlug.get(slugOf(p)); if (!c) continue;
  const file = `${B}/bodies/${p.logNo}.html`;
  if (!fs.existsSync(file)) { found.missingBody.push(p.logNo); continue; }
  const html = fs.readFileSync(file, 'utf8'), at = p.scheduledAt ?? '';
  const texts = [...html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map(m => decode(m[1])).filter(Boolean);
  const links = [...html.matchAll(/<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map(m => ({ href: decode(m[1]), text: decode(m[2]) }));
  // 독서 방식: 마지막 「독서 방식」 머리 줄부터 첫 책 제목(「01 · 」) 앞까지.
  const head = texts.lastIndexOf('독서 방식'), have = [];
  if (head >= 0) for (let k = head + 1; k < texts.length && !/^\d{2} · /.test(texts[k]) && texts[k] !== '전체 감상 목록'; k++) have.push(norm(texts[k]));
  const want = paragraphs(c.reading_way).map(norm);
  if (JSON.stringify(have) !== JSON.stringify(want)) found.readingWay.push({ logNo: p.logNo, slug: c.slug, at, blog: have.length, db: want.length });
  // 감상 배경: 작품 링크가 있으면 작품별로, 예약 글 사본처럼 링크가 없으면 그 인물의 DB 감상 중 같은 것이 있는지 본다.
  const stale = [];
  try {
    for (const s of reviewSections(texts, links)) {
      let r = review.get(c.id + ':' + s.contentId);
      // 병합된 작품의 옛 id는 서비스가 새 id로 영구 이동한다(replace-reviews와 같은 방식으로 따라간다).
      if (r == null) { const res = await fetch(`https://feelandnote.com/content/${s.contentId}`, { redirect: 'manual' }); const moved = [301, 308].includes(res.status) ? res.headers.get('location')?.match(/\/content\/([^/?#]+)/)?.[1] : null; r = moved ? review.get(c.id + ':' + moved) : null; }
      if (r == null) stale.push(s.contentId + ' (DB 감상 없음)'); else if (JSON.stringify(reviewParagraphs(r).map(norm)) !== JSON.stringify(s.paragraphs.map(norm))) stale.push(s.contentId);
    }
  } catch (e) {
    if (!/work links differ/.test(e.message)) throw e;
    const mine = new Set(reviews.filter(r => r.celeb_id === c.id && r.review).map(r => JSON.stringify(reviewParagraphs(r.review).map(norm))));
    texts.forEach((t, i) => { if (t !== '감상 배경') return; const end = texts.findIndex((x, j) => j > i && ['감상 근거', '감상 근거 · 원문', '작품 상세'].includes(x)); if (!mine.has(JSON.stringify(texts.slice(i + 1, end).map(norm)))) stale.push('구획 ' + i + ': ' + texts[i + 1]?.slice(0, 30)); });
  }
  if (stale.length) found.reviews.push({ logNo: p.logNo, slug: c.slug, at, sections: stale });
  const g = paragraphs(guide.get(c.id)).flatMap(x => x.split(/\n+/)).map(x => x.trim()).filter(Boolean), set = new Set(texts.map(norm));
  const missing = g.filter(x => !set.has(norm(x)));
  if (missing.length) found.guide.push({ logNo: p.logNo, slug: c.slug, at, missing });
}
const json = process.argv.find(a => a.startsWith('--json='))?.slice(7);
if (json) fs.writeFileSync(json, JSON.stringify(found, null, 1));
console.log(JSON.stringify({ checked: active.length, readingWay: found.readingWay.length, reviews: found.reviews.length, guide: found.guide.length, missingBody: found.missingBody.length }));
for (const k of ['readingWay', 'reviews', 'guide']) if (found[k].length) console.log(k + ': ' + found[k].map(r => r.logNo).join(','));

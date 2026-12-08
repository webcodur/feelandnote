// 주요 인물 우선 명단(blog-assets/naver-blog/publish-major.txt)의 진행 상태를 계산해 보인다. 읽기만 한다.
// node --env-file=.env scripts/naver-blog/major-list.mjs [--json]   (sw/web-bo에서)
// 상태: 완료(공개·예약 글 있음) / 준비(감상 책 1권 이상·독서 방식·대표사진 있음) / 독서방식(독서 방식 먼저) / 사진(대표사진 먼저) / 조사(감상 책 0권) / 없음(DB에 slug 없음)
// 게재 판정은 원장 slug, 없으면 제목의 「 이름의 」로 한다(옛 글은 slug가 비어 있다).
import fs from 'node:fs';
import path from 'node:path';
import {createClient} from '@feelandnote/db';
import {ASSETS} from '../blog-assets.mjs';

const dir = path.join(ASSETS, 'naver-blog');
const rows = fs.readFileSync(path.join(dir, 'publish-major.txt'), 'utf8').split(/\r?\n/);
const posts = JSON.parse(fs.readFileSync(path.join(dir, 'posts.json'), 'utf8')).filter(p => p.kind === 'celeb' && !['deleted', 'replaced', 'skip'].includes(p.link));
const db = createClient(process.env.NEXT_PUBLIC_DB_API_URL, process.env.DB_SECRET_KEY);

const list = [];
let section = '';
for (const line of rows) {
  if (line.startsWith('## ')) { section = line.slice(3); continue; }
  if (!line.trim() || line.startsWith('#')) continue;
  const [slug, ...name] = line.trim().split(/\s+/);
  list.push({section, slug, name: name.join(' ')});
}
const {data: celebs, error} = await db.from('celebs').select('id,slug,nickname,reading_way,portrait_url').in('slug', list.map(r => r.slug));
if (error) throw Error(JSON.stringify(error));
for (const row of list) {
  const c = celebs.find(x => x.slug === row.slug);
  if (!c) { row.status = '없음'; continue; }
  const {data: counts, error: e} = await db.rpc('get_celeb_type_counts', {p_celeb_id: c.id});
  if (e) throw Error(JSON.stringify(e));
  row.books = counts.find(x => x.content_type === 'BOOK')?.total ?? 0;
  const post = posts.find(p => p.slug === row.slug) ?? posts.find(p => !p.slug && p.title.includes(` ${c.nickname}의 `));
  row.post = post ? `${post.logNo} ${post.scheduledAt ?? post.date ?? ''}`.trim() : null;
  row.status = row.post ? '완료' : !row.books ? '조사' : !c.reading_way?.trim() ? '독서방식' : !c.portrait_url ? '사진' : '준비';
}
if (process.argv.includes('--json')) console.log(JSON.stringify(list, null, 1));
else {
  let last = '';
  for (const r of list) {
    if (r.section !== last) { console.log(`\n## ${r.section}`); last = r.section; }
    console.log([r.status.padEnd(4), r.slug.padEnd(20), r.name, r.books !== undefined ? `책 ${r.books}` : '', r.post ?? ''].filter(Boolean).join('  '));
  }
  const count = s => list.filter(r => r.status === s).length;
  console.log(`\n준비 ${count('준비')} · 독서방식 ${count('독서방식')} · 사진 ${count('사진')} · 조사 ${count('조사')} · 완료 ${count('완료')} · 없음 ${count('없음')}`);
}

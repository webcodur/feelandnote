// 서비스 책장과 권수가 어긋난 인물 글의 「전체 감상 목록」 표·제목·하단 권수를 한 번에 맞춘다.
// node --import tsx scripts/naver-blog/sync-book-counts.mjs --work=<임시 절대경로> [--counts=<audit JSON>] [--ids=logNo,…] [--accept=logNo,…] [--apply]
// 1. 감사: --counts가 없으면 audit-book-counts --json을 돌린다.
// 2. 변동 판별: 본문 사본(bodies/<글번호>.html)의 표와 현재 서비스 책장을 견준다.
//    - 늘어난 글, 중복 행만 빠진 감소 → 진행.
//    - 중복이 아닌 책이 빠진 감소, 본문 사본에 표가 없는 감소 → --accept에 글번호가 있어야 진행(의도한 정리인지 먼저 확인).
//    - 50권 넘게 늘어난 글은 추가분 출처 도메인 분포를 보인다(일괄 수집 확인용).
// 3. --apply: apply-person-full-list --refresh(표 교체·없으면 삽입) → 재감사 → fix-book-counts → 최종 감사.
// --apply 없이 돌리면 판별 결과만 보이고 아무것도 저장하지 않는다.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createClient} from '../../../../packages/db/src/index.mjs';
import {ASSETS} from '../blog-assets.mjs';
import {personFullListFor} from './apply-person-full-list.mjs';

const arg = name => process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const list = name => arg(name)?.split(',').filter(Boolean) ?? [];
const WORK = arg('work'), COUNTS = arg('counts'), IDS = list('ids'), ACCEPT = new Set(list('accept')), APPLY = process.argv.includes('--apply');
const BULK_INCREASE = 50;
if (!WORK || !path.isAbsolute(WORK)) throw Error('--work=<절대경로>가 필요하다');
if (process.argv.slice(2).some(a => !/^--(work|counts|ids|accept)=/.test(a) && a !== '--apply')) throw Error('알 수 없는 인자다');
fs.mkdirSync(WORK, {recursive: true});

const CWD = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const script = name => path.join(CWD, 'scripts/naver-blog', name);
const node = (args, capture) => {
  try { return execFileSync(process.execPath, args, {cwd: CWD, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', capture ? 'pipe' : 'inherit', 'inherit']}); }
  catch (error) { if (capture && error.stdout) return error.stdout; throw error; } // 감사는 불일치가 있으면 종료 코드 1로 끝난다
};
const audit = (ids, file) => {
  const out = node([script('audit-book-counts.mjs'), ...(ids.length ? [`--ids=${ids.join(',')}`] : []), '--json'], true);
  fs.writeFileSync(file, out);
  return JSON.parse(out);
};

process.loadEnvFile(path.join(CWD, '.env'));
const db = createClient(process.env.NEXT_PUBLIC_DB_API_URL, process.env.DB_SECRET_KEY);
const norm = s => s.replace(/<[^>]+>/g, '').replace(/&nbsp;|​/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

// 본문 사본의 마지막 표(전체 감상 목록)에서 제목 열을 읽는다. 사본이나 표가 없으면 null.
function cachedTitles(logNo) {
  const file = path.join(ASSETS, 'naver-blog/bodies', `${logNo}.html`);
  if (!fs.existsSync(file)) return null;
  const table = [...fs.readFileSync(file, 'utf8').matchAll(/<table[\s\S]*?<\/table>/g)].at(-1)?.[0];
  if (!table) return null;
  return [...table.matchAll(/<tr[\s\S]*?<\/tr>/g)].slice(1).map(r => norm([...r[0].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)][1]?.[1] ?? ''));
}

async function sourceHosts(slug, contentIds) {
  const {data: c} = await db.from('celebs').select('id').eq('slug', slug).single();
  const hosts = {};
  for (let i = 0; i < contentIds.length; i += 100) {
    const {data, error} = await db.from('celeb_contents').select('source_url').eq('celeb_id', c.id).in('content_id', contentIds.slice(i, i + 100));
    if (error) throw Error(JSON.stringify(error));
    for (const r of data) { let h; try { h = new URL(r.source_url).hostname; } catch { h = '(없음)'; } hosts[h] = (hosts[h] ?? 0) + 1; }
  }
  return Object.entries(hosts).sort((a, b) => b[1] - a[1]).slice(0, 5);
}

async function classify(row) {
  const claimed = row.issues[0]?.count, shelf = await personFullListFor(db, row.slug);
  const rows = [...shelf.available, ...shelf.unavailable], titles = rows.map(r => norm(r[1]));
  const old = cachedTitles(row.logNo), out = {logNo: row.logNo, name: row.name, claimed, expected: row.expected};
  if (old) {
    const seen = new Set();
    out.duplicates = old.filter(t => seen.has(t) || !seen.add(t));
    out.removed = [...new Set(old)].filter(t => !titles.includes(t));
    const addedIdx = titles.map((t, i) => old.includes(t) ? -1 : i).filter(i => i >= 0);
    out.added = addedIdx.length;
    if (addedIdx.length > BULK_INCREASE) out.addedSources = await sourceHosts(row.slug, addedIdx.map(i => shelf.contentIds[i]));
  } else out.noCachedTable = true;
  const decrease = row.expected < claimed;
  const unexplained = decrease && (out.noCachedTable || out.removed.length > 0);
  out.verdict = !unexplained ? 'go' : ACCEPT.has(row.logNo) ? 'accepted' : 'hold';
  return out;
}

const counts = COUNTS ? JSON.parse(fs.readFileSync(COUNTS, 'utf8')) : audit(IDS, path.join(WORK, 'audit-before.json'));
const mismatches = counts.results.filter(r => r.status === 'mismatch' && (!IDS.length || IDS.includes(r.logNo)));
console.log(JSON.stringify({stage: 'audit', ...counts.summary}));
if (!mismatches.length) { console.log('권수 불일치 없음'); process.exit(0); }

const verdicts = [];
for (const row of mismatches) { const v = await classify(row); verdicts.push(v); console.log(JSON.stringify(v)); }
fs.writeFileSync(path.join(WORK, 'verdicts.json'), JSON.stringify(verdicts, null, 1));
const held = verdicts.filter(v => v.verdict === 'hold'), ready = verdicts.filter(v => v.verdict !== 'hold').map(v => v.logNo);
if (held.length) console.log(`보류 ${held.length}편: 빠진 책이 의도한 정리인지 확인한 뒤 --accept=${held.map(v => v.logNo).join(',')}로 다시 돌린다`);
if (!APPLY || !ready.length) { if (!APPLY) console.log('판별만 했다. 저장하려면 --apply'); process.exit(held.length ? 1 : 0); }

// 대상 묶음마다 배치 폴더를 따로 둔다(apply-person-full-list는 같은 폴더에서 다른 대상 목록을 거부한다).
const batch = path.join(WORK, 'full-list-' + crypto.createHash('sha1').update(ready.sort().join(',')).digest('hex').slice(0, 8));
const targets = path.join(batch + '.targets.json');
fs.writeFileSync(targets, JSON.stringify({tasks: ready.map(logNo => ({logNo, slug: mismatches.find(r => r.logNo === logNo).slug}))}, null, 1));
node(['--import', 'tsx', script('apply-person-full-list.mjs'), `--targets=${targets}`, `--work=${batch}`, '--refresh']);

const afterTable = path.join(WORK, 'audit-after-table.json');
audit(ready, afterTable);
node([script('fix-book-counts.mjs'), `--counts=${afterTable}`, `--work=${path.join(WORK, 'fix')}`, '--apply']);

const final = audit(ready, path.join(WORK, 'audit-final.json'));
console.log(JSON.stringify({stage: 'final', ...final.summary, held: held.map(v => v.logNo)}));
if (final.summary.mismatch || held.length) process.exitCode = 1;

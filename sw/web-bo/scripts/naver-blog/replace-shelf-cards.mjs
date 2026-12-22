// 인물 글의 책장 카드(인물 사진·권수·표지를 그린 PNG)를 현재 DB로 다시 그려 같은 자리에서 교체한다.
// sync-person-photos가 인물 사진 교체 뒤 자동으로 호출하며, 권수·표지 변경 뒤 단독 실행도 가능하다.
// 카드는 prepare-unified-articles가 그리고, 교체·저장 전후 대조·재열기 검증은 replace-person-photos(--live-match)가 맡는다.
// 옛 카드 자리는 낡은 본문 사본(bodies/)에 의존하지 않고 실제 편집기·공개 본문에서 직접 식별한다.
// 사용(sw/web-bo): node --import tsx scripts/naver-blog/replace-shelf-cards.mjs --logs=<글번호,…> --work=<OS 임시 절대경로> [--apply]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ASSETS } from '../blog-assets.mjs';
import { prepareUnifiedArticles } from './prepare-unified-articles.mjs';

const args = process.argv.slice(2);
const value = key => args.find(a => a.startsWith(`--${key}=`))?.slice(key.length + 3);
const logs = value('logs')?.split(',').filter(Boolean), work = value('work');
if (!logs?.length || !work || !path.isAbsolute(work)) throw new Error('--logs=<글번호,…> --work=<절대경로> [--apply]');
const base = path.join(ASSETS, 'naver-blog');
const posts = JSON.parse(fs.readFileSync(path.join(base, 'posts.json'), 'utf8'));
const historical = fs.existsSync(path.join(base, 'portrait-images/targets.json'))
  ? JSON.parse(fs.readFileSync(path.join(base, 'portrait-images/targets.json'), 'utf8'))
  : [];
const cardDir = path.join(work, 'cards'), upDir = path.join(work, 'upload');
fs.mkdirSync(upDir, { recursive: true });
await prepareUnifiedArticles({ out: cardDir, ids: logs });

const assets = [], targets = [];
for (const logNo of logs) {
  const post = posts.find(p => String(p.logNo) === logNo);
  if (post?.kind !== 'celeb') throw new Error(`인물 글이 아니다: ${logNo}`);
  const card = path.join(cardDir, `${logNo}-shelf-card.png`);
  const materialFile = path.join(cardDir, `${logNo}-material.json`);
  if (!fs.existsSync(card) || !fs.existsSync(materialFile)) throw new Error(`카드 렌더 실패: ${logNo}`);
  const material = JSON.parse(fs.readFileSync(materialFile, 'utf8'));
  const slug = post.slug || material.serviceUrl?.match(/\/celeb\/([^/?#]+)/)?.[1];
  if (!slug) throw new Error(`인물 slug를 알 수 없다: ${logNo}`);
  const bytes = fs.readFileSync(card), sha = crypto.createHash('sha256').update(bytes).digest('hex');
  const uploadFile = path.join(upDir, `shelf-card-${logNo}-${sha.slice(0, 12)}.png`);
  fs.writeFileSync(uploadFile, bytes);
  const asset = {
    slug,
    role: 'shelf-card',
    nickname: `${post.title} 책장`,
    sourceField: 'portrait_url',
    sourceUrl: material.subject?.imageUrl ?? material.shelfCard?.portraitUrl,
    uploadFile,
    uploadSha256: sha,
    width: 1080,
    height: 1350,
  };
  assets.push(asset);
  const old = historical.find(t => String(t.logNo) === String(logNo));
  targets.push({
    ...old,
    ...post,
    slug,
    photoRole: 'shelf-card',
    audit: true,
    changes: [],
    expectedImageCount: undefined,
  });
}
fs.writeFileSync(path.join(work, 'assets.json'), JSON.stringify({ assets, auditMap: { reframe: {}, nicknames: {}, ambiguousNicknames: [] } }, null, 2));
fs.writeFileSync(path.join(work, 'targets.json'), JSON.stringify(targets, null, 2));
const runner = fileURLToPath(new URL('./replace-person-photos.mjs', import.meta.url));
const run = spawnSync(
  process.execPath,
  [runner, `--root=${path.join(work, 'run')}`, `--targets=${path.join(work, 'targets.json')}`, `--assets=${path.join(work, 'assets.json')}`, '--live-match', ...(args.includes('--apply') ? ['--apply'] : [])],
  { stdio: 'inherit' },
);
process.exit(run.status ?? 1);

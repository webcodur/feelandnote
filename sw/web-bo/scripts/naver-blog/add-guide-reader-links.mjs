// 기관 안내서 글의 「작품 상세」 바로 아래에 감상자 인물 페이지 링크(「{이름} 서재」 → https://feelandnote.com/celeb/{slug})를 제자리 추가한다(26.12.07 사용자 승인).
// 본문을 비우지 않으며, 제목·사진·구분선·기존 문단 서식·발행 설정·예약 시각을 저장 전후와 재열기에서 대조한다.
// 사용: node --env-file=.env scripts/naver-blog/add-guide-reader-links.mjs --logs=all|<글번호,…> --work=<임시 작업 절대경로> [--apply] [--revert] [--limit=N]
import fs from 'node:fs';
import path from 'node:path';
import {createClient} from '../../../../packages/db/src/index.mjs';
import {ASSETS} from '../blog-assets.mjs';
import {getBrowser} from './lib/browser.mjs';
import {createExistingEditor} from './lib/existing-editor.mjs';
import {createEditorialEditor} from './lib/editorial-editor.mjs';
import {readSnapshot, closePublishPanel} from './repair-institution-images.mjs';
import {assertPublishOptions} from './lib/publish-options.mjs';
import {readParagraphPresentation} from './lib/unified-typography.mjs';
import {BODY_STYLE_VERSION} from './lib/formatted-text.mjs';
import {fragment} from './apply-unified-article.mjs';
import {EDITOR_SELECTOR, openTarget} from './restyle-body.mjs';
import {textsDigest} from './lib/body-baseline.mjs';

const args = process.argv.slice(2);
const arg = k => args.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const LOGS = arg('logs');
const WORK = arg('work');
const LIMIT = arg('limit') ? Number(arg('limit')) : Infinity;
const APPLY = args.includes('--apply');
const REVERT = args.includes('--revert');
if (!LOGS || !WORK || !path.isAbsolute(WORK) || !(LIMIT > 0) || args.some(a => !/^--(logs|work|limit)=/.test(a) && !['--apply', '--revert'].includes(a))) {
  throw Error('사용: --logs=all|<글번호,…> --work=<임시 절대경로> [--apply] [--revert] [--limit=N]');
}

const envFile = path.join(import.meta.dirname, '../../.env');
if (!process.env.NEXT_PUBLIC_DB_API_URL && fs.existsSync(envFile)) process.loadEnvFile(envFile);

const REGISTRY = path.join(ASSETS, 'naver-blog/posts.json');
const GUIDE_DIR = path.join(ASSETS, 'naver-blog/curated-guide');
const WORK_DIR = path.join(GUIDE_DIR, 'work');
const PAIRS_FILE = path.join(GUIDE_DIR, 'published-pairs.json');
const BODY_SELECTOR = '.se-component.se-text:not(.se-documentTitle) .se-text-paragraph';
const UUID = /^https:\/\/feelandnote\.com\/content\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:[?#]|$)/i;

const read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const flow = s => s.flow.flatMap(f => f.kind === 'se-text' ? f.paragraphs.map(text => ({kind: 'text', text})) : f.kind === 'se-horizontalLine' ? [{kind: 'divider'}] : f.kind === 'image' ? [{kind: 'image', src: f.src}] : [{kind: f.kind}]);
const stable = ps => ps.map(({text, align, sizes, weights, colors, backgrounds}) => ({text, align, sizes, weights, colors, backgrounds}));
const writeAtomic = (f, v) => { fs.writeFileSync(f + '.tmp', JSON.stringify(v, null, 2)); fs.renameSync(f + '.tmp', f); };

fs.mkdirSync(WORK, {recursive: true});
const RESULTS = path.join(WORK, 'results.jsonl');
const STOP_FILE = path.join(WORK, 'stop');
const doneSet = new Set(
  fs.existsSync(RESULTS)
    ? fs.readFileSync(RESULTS, 'utf8').split(/\r?\n/).filter(Boolean).map(JSON.parse)
        .filter(r => r.ok && r.mode === (REVERT ? 'revert' : 'add') && (!APPLY || r.applied || r.status === 'already-done' || r.status === 'nothing-to-revert'))
        .map(r => String(r.logNo))
    : [],
);

// Load published-pairs + work material index + active celebs from DB once
const ppRaw = fs.existsSync(PAIRS_FILE) ? read(PAIRS_FILE) : [];
const ppList = Array.isArray(ppRaw) ? ppRaw : (ppRaw.pairs ?? []);
const ppMap = new Map(ppList.map(x => [`${x.logNo}:${String(x.content_id).toLowerCase()}`, x]));

const folders = fs.readdirSync(WORK_DIR, {withFileTypes: true}).filter(d => d.isDirectory()).map(d => d.name);
const matByLog = new Map();
for (const f of folders) {
  const aDir = path.join(WORK_DIR, f, 'article');
  if (!fs.existsSync(aDir)) continue;
  for (const name of fs.readdirSync(aDir)) {
    const m = name.match(/^(\d+)-material\.json$/);
    if (m && m[1] !== '0') matByLog.set(m[1], path.join(aDir, name));
  }
}

const db = createClient(process.env.NEXT_PUBLIC_DB_API_URL, process.env.DB_SECRET_KEY);
const activeCelebs = [];
for (let from = 0; ; from += 1000) {
  const {data, error} = await db.from('celebs').select('slug,nickname,avatar_url').eq('publication_status', 'active').order('id').range(from, from + 999);
  if (error) throw error;
  activeCelebs.push(...data);
  if (data.length < 1000) break;
}
const bySlug = new Map(activeCelebs.map(c => [c.slug, c]));
const byAvatar = new Map();
for (const c of activeCelebs) {
  if (!c.avatar_url) continue;
  const list = byAvatar.get(c.avatar_url) ?? [];
  list.push(c);
  byAvatar.set(c.avatar_url, list);
}

function resolveReadersForPost(logNo) {
  const map = new Map(); // content_id -> {name, slug}
  const matPath = matByLog.get(String(logNo));
  if (matPath) {
    const mat = read(matPath);
    const rbs = (mat.sections ?? []).flatMap(s => s.blocks ?? []).filter(b => b.reviewBook).map(b => b.reviewBook);
    for (const rb of rbs) {
      const r = rb.readers?.[0];
      if (!r) continue;
      const cid = String(rb.content_id).toLowerCase();
      const hitPP = ppMap.get(`${logNo}:${cid}`);
      let slug = hitPP?.celeb_slug && bySlug.has(hitPP.celeb_slug) ? hitPP.celeb_slug : null;
      let name = slug ? bySlug.get(slug).nickname : null;
      if (!slug && r.slug && bySlug.has(r.slug)) {
        slug = r.slug;
        name = bySlug.get(slug).nickname;
      }
      if (!slug && r.avatar_url) {
        const av = byAvatar.get(r.avatar_url) ?? [];
        if (av.length === 1) { slug = av[0].slug; name = av[0].nickname; }
      }
      if (!slug) {
        const nick = activeCelebs.filter(c => c.nickname === r.name);
        if (nick.length === 1) { slug = nick[0].slug; name = nick[0].nickname; }
      }
      if (!slug || !name) throw Error(`활성 인물 slug를 찾지 못했다: logNo=${logNo} book=${rb.title} reader=${r.name}`);
      map.set(cid, {name, slug});
    }
  }
  for (const r of ppList) {
    if (String(r.logNo) !== String(logNo)) continue;
    const cid = String(r.content_id).toLowerCase();
    if (!map.has(cid) && bySlug.has(r.celeb_slug)) {
      map.set(cid, {name: bySlug.get(r.celeb_slug).nickname, slug: r.celeb_slug});
    }
  }
  return map;
}

const allPosts = read(REGISTRY);
const wantIds = LOGS === 'all' ? null : LOGS.split(',').map(s => s.trim()).filter(Boolean);
const targets = allPosts
  .filter(p => p.kind === 'curated' && p.curatedGuide && ['ok', 'check'].includes(p.link))
  .filter(p => (wantIds ? wantIds.includes(String(p.logNo)) : !doneSet.has(String(p.logNo))))
  .slice(0, LIMIT);

console.log(JSON.stringify({event: 'start', mode: REVERT ? 'revert' : 'add', apply: APPLY, targets: targets.length}));
if (!targets.length) process.exit(0);

// Pre-validate reader slug resolution before opening browser
const readerMaps = new Map();
for (const p of targets) readerMaps.set(String(p.logNo), resolveReadersForPost(p.logNo));

const {browser, launched} = await getBrowser({background: true, protocolTimeout: 90000});
await browser.defaultBrowserContext().overridePermissions('https://blog.naver.com', ['clipboard-read', 'clipboard-sanitized-write']);

const identity = images => images.map(({displayWidth, displayHeight, ...im}) => im);
let okCount = 0, skipCount = 0, failCount = 0;

try {
  for (const [idx, post] of targets.entries()) {
    if (fs.existsSync(STOP_FILE)) {
      console.log(JSON.stringify({event: 'stopped-by-file', done: okCount, skipped: skipCount}));
      break;
    }
    const logNo = String(post.logNo);
    const dir = path.join(WORK, logNo);
    const page = await browser.newPage();
    page.on('dialog', d => (d.type() === 'beforeunload' ? d.accept() : d.dismiss()).catch(() => {}));
    const focus = await page.createCDPSession();
    await focus.send('Emulation.setFocusEmulationEnabled', {enabled: true});
    let saved = false;
    const record = {logNo, title: post.title, mode: REVERT ? 'revert' : 'add', at: new Date().toISOString()};

    try {
      await page.setViewport({width: 1440, height: 1500});
      const editor = createExistingEditor(page);
      const native = createEditorialEditor(page);
      const opened = await openTarget(page, post);
      await closePublishPanel(page, editor);

      const before = await readSnapshot(page);
      const beforeStyle = await page.evaluate(readParagraphPresentation, BODY_SELECTOR);
      const texts = flow(before).filter(o => o.kind === 'text').map(o => o.text);
      if (!same(beforeStyle.map(p => p.text), texts)) throw Error('편집기 글줄과 서식 목록이 어긋난다');

      const workLinks = before.links.filter(l => l.text === '작품 상세');
      const workIndexes = texts.map((t, i) => t === '작품 상세' ? i : -1).filter(i => i >= 0);
      if (workLinks.length !== workIndexes.length) throw Error(`작품 상세 수 불일치: links=${workLinks.length} texts=${workIndexes.length}`);

      const rMap = readerMaps.get(logNo);
      const items = [];
      for (let k = 0; k < workLinks.length; k++) {
        const l = workLinks[k];
        const cid = l.href.match(UUID)?.[1]?.toLowerCase();
        const reader = cid ? rMap.get(cid) : null;
        if (!reader) throw Error(`감상자 매핑 없음: ${l.href}`);
        const label = `${reader.name} 서재`;
        items.push({
          occ: k,
          textIndex: workIndexes[k],
          workHref: l.href,
          label,
          celebHref: `https://feelandnote.com/celeb/${reader.slug}`,
        });
      }

      const copied = async () => {
        await page.evaluate(() => navigator.clipboard.writeText(''));
        await page.keyboard.down('Control'); await page.keyboard.press('KeyC'); await page.keyboard.up('Control');
        await sleep(300);
        return (await page.evaluate(() => navigator.clipboard.readText())).replace(/\u200b/g, '').trim();
      };

      if (REVERT) {
        const present = items.filter(it => texts[it.textIndex + 1] === it.label);
        if (!present.length) {
          Object.assign(record, {ok: true, applied: false, status: 'nothing-to-revert'});
          skipCount++;
        } else {
          for (const it of [...present].reverse()) {
            const labelOcc = texts.slice(0, it.textIndex + 1).filter(t => t === it.label).length;
            await native.selectParagraph(it.label, {occurrence: labelOcc});
            const got = await copied();
            if (got !== it.label) throw Error('선택 범위 불일치(revert): ' + got);
            await page.keyboard.press('Backspace');
            await sleep(200);
            await page.keyboard.press('Backspace');
            await sleep(300);
          }
          await page.keyboard.press('Escape');
          await sleep(250);
          const removeIdx = new Set(present.map(it => it.textIndex + 1));
          const expectedTexts = texts.filter((_, i) => !removeIdx.has(i));
          const removePairs = new Set(present.map(it => `${it.label}\t${it.celebHref}`));
          const expectedLinks = [];
          for (let i = 0; i < before.links.length; i++) {
            const cur = before.links[i], prev = before.links[i - 1];
            if (prev?.text === '작품 상세' && removePairs.has(`${cur.text}\t${cur.href}`)) continue;
            expectedLinks.push(cur);
          }
          const checkRev = async () => {
            const cur = await readSnapshot(page);
            const now = flow(cur).filter(o => o.kind === 'text').map(o => o.text);
            if (cur.title !== before.title || cur.dividers !== before.dividers || !same(identity(cur.images), identity(before.images)) || !same(now, expectedTexts) || !same(cur.links, expectedLinks)) {
              throw Error('revert 대조 실패');
            }
          };
          await checkRev();
          if (APPLY) {
            await editor.click('button[class*=publish_btn]');
            await assertPublishOptions(page, {preserve: opened.state});
            if (!same(await editor.settings(), opened.state)) throw Error('발행 설정 변경 감지');
            await editor.click('button[class*=confirm_btn]');
            await page.waitForFunction(id => location.href.includes('logNo=' + id) && location.href.includes('isAfterUpdateOnly=true'), {timeout: 30000}, logNo);
            saved = true;
            const reopened = await openTarget(page, post);
            await assertPublishOptions(page, {preserve: opened.state});
            if (!same(reopened.state, opened.state) || !same(reopened.reservation, opened.reservation)) throw Error('재열기 설정·예약 불일치');
            await closePublishPanel(page, editor);
            await checkRev();
            const finalTexts = (await page.evaluate(readParagraphPresentation, EDITOR_SELECTOR)).map(x => x.text);
            const reg = read(REGISTRY), row = reg.find(x => String(x.logNo) === logNo);
            if (!row || row.title !== post.title) throw Error('원장 글 불일치');
            row.bodyStyle = {version: BODY_STYLE_VERSION, verifiedAt: new Date().toISOString(), ...textsDigest(finalTexts)};
            writeAtomic(REGISTRY, reg);
          }
          Object.assign(record, {ok: true, applied: APPLY, status: APPLY ? 'reverted' : 'dry-revert', count: present.length});
          okCount++;
        }
      } else {
        const pending = items.filter(it => texts[it.textIndex + 1] !== it.label);
        if (!pending.length) {
          // 기존 링크 href도 일치하는지 확인
          for (const it of items) {
            const hasLink = before.links.some(l => l.text === it.label && l.href === it.celebHref);
            if (!hasLink) throw Error(`문구는 있는데 링크가 다르다: ${it.label}`);
          }
          Object.assign(record, {ok: true, applied: false, status: 'already-done', count: items.length});
          skipCount++;
        } else {
          if (pending.length !== items.length) throw Error(`일부만 서재 링크가 들어가 있다(${items.length - pending.length}/${items.length})`);
          const model = beforeStyle[workIndexes[0]];
          const modelBold = model.weights.some(w => w >= 600);
          const modelSize = model.sizes[0] ?? 13;

          // 역순으로 붙여넣어야 앞쪽 occurrence/textIndex가 밀리지 않는다.
          for (const it of [...items].reverse()) {
            await native.selectParagraph('작품 상세', {occurrence: it.occ});
            const got = await copied();
            if (got !== '작품 상세') throw Error('선택 범위 불일치: ' + got);
            const html = fragment([
              {kind: 'link', text: '작품 상세', href: it.workHref, role: 'label', align: 'right', bold: modelBold, gapBefore: false},
              {kind: 'link', text: it.label, href: it.celebHref, role: 'label', align: 'right', bold: modelBold, gapBefore: false},
            ]);
            await page.evaluate(async html => {
              const text = new DOMParser().parseFromString(html, 'text/html').body.textContent;
              await navigator.clipboard.write([new ClipboardItem({
                'text/html': new Blob([html], {type: 'text/html'}),
                'text/plain': new Blob([text], {type: 'text/plain'}),
              })]);
            }, html);
            await page.keyboard.down('Control'); await page.keyboard.press('KeyV'); await page.keyboard.up('Control');
            await sleep(450);

            // 같은 인물이 한 글에 2번 이상 나와도, 역순 삽입 시 위쪽에 새로 넣은 줄의 occurrence는 texts[0..textIndex] 안의 기존 출현 수와 같다.
            const newLabelOcc = texts.slice(0, it.textIndex).filter(t => t === it.label).length;
            for (const [label, occ] of [['작품 상세', it.occ], [it.label, newLabelOcc]]) {
              const curStyles = await page.evaluate(readParagraphPresentation, BODY_SELECTOR);
              const match = curStyles.filter(p => p.text === label)[occ];
              if (!match) throw Error(`붙여넣은 줄을 못 찾았다: ${label} (occ=${occ})`);
              if (match.align !== 'right') {
                await native.alignParagraph(label, 'right', {occurrence: occ});
                await sleep(150);
              }
              const cur2 = (await page.evaluate(readParagraphPresentation, BODY_SELECTOR)).filter(p => p.text === label)[occ];
              if (!same(cur2.sizes, model.sizes)) {
                await native.selectParagraph(label, {occurrence: occ});
                if (await copied() !== label) throw Error('크기 조정 선택 불일치: ' + label);
                await native.fontSize(modelSize);
                await sleep(150);
              }
              const cur3 = (await page.evaluate(readParagraphPresentation, BODY_SELECTOR)).filter(p => p.text === label)[occ];
              if (cur3.weights.some(w => (w >= 600) !== modelBold)) {
                await native.selectParagraph(label, {occurrence: occ});
                if (await copied() !== label) throw Error('굵기 조정 선택 불일치: ' + label);
                await page.keyboard.down('Control'); await page.keyboard.press('KeyB'); await page.keyboard.up('Control');
                await sleep(150);
              }
            }
          }
          await page.keyboard.press('Escape');
          await sleep(250);

          const expectedTexts = [...texts];
          for (const it of [...items].reverse()) expectedTexts.splice(it.textIndex + 1, 0, it.label);
          const expectedLinks = [];
          let wIdx = 0;
          for (const l of before.links) {
            expectedLinks.push(l);
            if (l.text === '작품 상세') {
              const it = items[wIdx++];
              expectedLinks.push({text: it.label, href: it.celebHref});
            }
          }
          // 최종 인덱스(삽입 후) 계산 — 동일 인물 중복도 인덱스로 정확히 대조
          const addedFinalIndexes = new Set(items.map((it, k) => it.textIndex + 1 + k));
          const workBeforeIndexes = new Set(items.map(it => it.textIndex));
          const workFinalIndexes = new Set(items.map((it, k) => it.textIndex + k));

          const check = async () => {
            const cur = await readSnapshot(page);
            const style = await page.evaluate(readParagraphPresentation, BODY_SELECTOR);
            const now = flow(cur).filter(o => o.kind === 'text').map(o => o.text);
            if (cur.title !== before.title) throw Error('제목이 달라졌다');
            if (cur.dividers !== before.dividers) throw Error('구분선 수가 달라졌다');
            if (!same(identity(cur.images), identity(before.images))) throw Error('사진이 달라졌다');
            if (!same(now, expectedTexts)) throw Error(`글줄 순서가 달라졌다(${expectedTexts.length} vs ${now.length})`);
            if (!same(cur.links, expectedLinks)) throw Error('링크 목록이 달라졌다');
            const outBefore = stable(beforeStyle.filter((_, i) => !workBeforeIndexes.has(i)));
            const outAfter = stable(style.filter((_, i) => !workFinalIndexes.has(i) && !addedFinalIndexes.has(i)));
            if (!same(outAfter, outBefore)) throw Error('기존 문단 서식이 달라졌다');
            for (let k = 0; k < items.length; k++) {
              const it = items[k];
              const wp = style[it.textIndex + k];
              const cp = style[it.textIndex + k + 1];
              if (!wp || wp.text !== '작품 상세' || !cp || cp.text !== it.label) throw Error('인덱스 대조 실패: ' + it.label);
              if (wp.align !== 'right' || cp.align !== 'right') throw Error('우측 정렬 아님: ' + it.label);
              if (!same(wp.sizes, model.sizes) || !same(cp.sizes, model.sizes)) throw Error('크기 불일치: ' + it.label);
              if (wp.weights.some(w => (w >= 600) !== modelBold) || cp.weights.some(w => (w >= 600) !== modelBold)) throw Error('굵기 불일치: ' + it.label);
              if (cp.separated) throw Error('작품 상세와 서재 링크 사이에 빈 줄 발생: ' + it.label);
              if (wp.separated !== beforeStyle[it.textIndex].separated) throw Error('감상 근거와 작품 상세 간격 변경: ' + it.label);
            }
          };

          await check();
          if (!APPLY) {
            Object.assign(record, {ok: true, applied: false, status: 'dry-ready', count: items.length, labels: items.map(i => i.label)});
            okCount++;
          } else {
            await editor.click('button[class*=publish_btn]');
            await assertPublishOptions(page, {preserve: opened.state});
            if (!same(await editor.settings(), opened.state)) throw Error('발행 설정이 달라졌다');
            await editor.click('button[class*=confirm_btn]');
            await page.waitForFunction(id => location.href.includes('logNo=' + id) && location.href.includes('isAfterUpdateOnly=true'), {timeout: 30000}, logNo);
            saved = true;
            const reopened = await openTarget(page, post);
            await assertPublishOptions(page, {preserve: opened.state});
            if (!same(reopened.state, opened.state) || !same(reopened.reservation, opened.reservation)) throw Error('저장 뒤 설정이나 예약이 달라졌다');
            await closePublishPanel(page, editor);
            await check();
            const finalTexts = (await page.evaluate(readParagraphPresentation, EDITOR_SELECTOR)).map(x => x.text);
            const reg = read(REGISTRY), row = reg.find(x => String(x.logNo) === logNo);
            if (!row || row.title !== post.title) throw Error('원장 글이 달라졌다');
            row.bodyStyle = {version: BODY_STYLE_VERSION, verifiedAt: new Date().toISOString(), ...textsDigest(finalTexts)};
            writeAtomic(REGISTRY, reg);
            Object.assign(record, {ok: true, applied: true, status: 'saved-and-reopened', reserved: Boolean(reopened.reservation), count: items.length, labels: items.map(i => i.label)});
            okCount++;
          }
        }
      }
      fs.appendFileSync(RESULTS, JSON.stringify(record) + '\n');
      console.log(`[${idx + 1}/${targets.length}] ${logNo} ${record.status} (${record.count ?? 0}) ${post.title.slice(0, 32)}`);
    } catch (err) {
      fs.mkdirSync(dir, {recursive: true});
      await page.screenshot({path: path.join(dir, 'failure.png')}).catch(() => {});
      Object.assign(record, {ok: false, applied: false, saved, error: String(err.message || err).slice(0, 400)});
      fs.appendFileSync(RESULTS, JSON.stringify(record) + '\n');
      console.error(`[${idx + 1}/${targets.length}] FAIL ${logNo} (saved=${saved}): ${record.error}`);
      failCount++;
      process.exitCode = 1;
      break; // 첫 오류에서 즉시 중단(문서 12.2 원칙)
    } finally {
      await focus.detach().catch(() => {});
      await page.close().catch(() => {});
    }
  }
} finally {
  await browser.defaultBrowserContext().clearPermissionOverrides().catch(() => {});
  if (launched) await browser.close(); else await browser.disconnect();
}

console.log(JSON.stringify({event: 'finish', ok: okCount, skipped: skipCount, failed: failCount}));

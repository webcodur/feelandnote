// 고전 전문번역 글을 롱폼 「고전 함께읽기」 대본에서 만든다. 미리보기를 쓰고, --draft면 네이버 편집기에 넣어 「저장」(임시저장)만 누른다.
// node --env-file=.env scripts/naver-blog/classic-translation.mjs --series=sunzi --episode=sunzi-01-jiji [--draft | --publish=private|public | --update]
// 이미 임시저장한 편은 글이 같으면 건너뛰고, 대본이 바뀌었으면 그 임시저장본을 불러와 덮어쓴다.
// --publish는 지금 글과 같은 임시저장본을 불러와 본문을 대조한 뒤, 카테고리(책 이름)·태그·공개 범위를 골라 발행한다.
//   설정의 편 at(「YYYY-MM-DDTHH:MM」, 한국 시각)이 앞날이면 그 시각에 예약 발행하고, 예약 목록에서 다시 열어 본문·시각을 대조한다.
// 차례 링크는 이 편이 올라갈 때(at, 없으면 지금) 이미 전체공개된 편에만 건다. 발행한 편은 임시저장으로 덮어쓰지 않는다.
// --update는 발행한 편의 제목·본문을 지금 글로 바꿔 다시 저장한다. 공개 범위·카테고리·태그는 저장 전후로 대조해 그대로 둔다.
//   --open=public을 함께 주면 비공개 글을 전체공개로 바꾼다. 바꾼 설정을 저장 전후로 대조한다.
// 시리즈 설정: <ASSETS>/naver-blog/classic-translation/<series>.json — 편 차례, 영상 주소, 임시저장·발행 기록.
//   편의 introReplace {"줄 순번": [문단…]}: 「들어가며」의 카드 없는 소개 줄을 블로그에만 싣는 문단으로 바꾼다(빈 배열이면 뺀다). 시리즈 첫 편의 연재 예고가 여기 있다.
// --episode=<collection.slug>는 전 편의 우리말 번역만 한 글로 모은 모아보기다(collection: 개요 대본·그림).
// 산출물: <ASSETS>/naver-blog/classic-translation/<series>/<편>/article.json · preview.html · draft-saved.json
// 번역·해설은 대본, 이 책을 기록한 인물 수는 DB가 원본이다. 여기서 글을 고치지 않는다.
// 대표 그림(가운데 글자)과 편 글의 세로 카드 그림은 classic-translation-images.mjs가 먼저 만들어 둔 <편>/images/images.json을 쓴다.
// 대표 그림 원본·얹을 글자·대본이 바뀌었으면 멈춘다.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {ASSETS} from '../blog-assets.mjs';
import {createClient} from '../../../../packages/db/src/index.mjs';
import {compileClassicTranslation, compileClassicCollection, longformDir, CLASSIC_TRANSLATION} from './lib/classic-translation-article.mjs';
import {renderUnifiedArticle} from './lib/unified-article.mjs';

const args = process.argv.slice(2), arg = name => args.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const series = arg('series'), slug = arg('episode'), DRAFT = args.includes('--draft'), PUBLISH = arg('publish') ?? null, UPDATE = args.includes('--update'), OPEN = arg('open') ?? null;
if (!series || !slug || args.some(a => !/^--(series|episode|publish|open)=/.test(a) && a !== '--draft' && a !== '--update') || [DRAFT, PUBLISH, UPDATE].filter(Boolean).length > 1 || PUBLISH && !['private', 'public'].includes(PUBLISH) || OPEN && (OPEN !== 'public' || !UPDATE))
  throw Error('--series=<시리즈> --episode=<편> [--draft | --publish=private|public | --update [--open=public]]');
const LONGFORM = longformDir(ASSETS);
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const write = (file, value) => { fs.writeFileSync(file + '.tmp', JSON.stringify(value, null, 2) + '\n'); fs.renameSync(file + '.tmp', file); };
const root = path.join(ASSETS, 'naver-blog', 'classic-translation'), cfgFile = path.join(root, series + '.json'), cfg = read(cfgFile);
const entries = cfg.episodes.map(e => ({...e, ep: read(path.join(LONGFORM, 'episodes', e.slug + '.json'))}));
const collection = cfg.collection?.slug === slug ? cfg.collection : null, entry = entries.find(e => e.slug === slug);
if (!entry && !collection) throw Error('시리즈 설정에 없는 편이다: ' + slug);
// 편 at은 한국 시각이다. 예약 발행 시각이자, 차례 링크를 걸 편을 가르는 기준이다.
const kst = at => { if (!/^\d{4}-\d{2}-\d{2}T\d{2}:[0-5]0$/.test(at ?? '')) throw Error('at은 「YYYY-MM-DDTHH:M0」 꼴 한국 시각이다: ' + at); return new Date(at + ':00+09:00'); };
const row0At = (collection ?? entry).at, goLive = row0At ? kst(row0At) : new Date();
const reserve = PUBLISH && row0At ? goLive : null;
if (reserve && (PUBLISH !== 'public' || reserve.getTime() < Date.now() + 15 * 60e3)) throw Error('예약은 전체공개로, 15분 넘게 남은 시각에만 건다: ' + row0At);

const db = createClient(process.env.NEXT_PUBLIC_DB_API_URL, process.env.DB_SECRET_KEY);
// 글 끝 「이 책을 읽은 인물 N명」 링크의 N: 이 책을 기록한 공개 인물 수.
const {data: rows, error} = await db.from('celeb_contents').select('celeb_id').eq('content_id', cfg.contentId).limit(1000);
if (error) throw error;
const {data: celebs, error: celebError} = await db.from('celebs').select('id,publication_status').in('id', [...new Set(rows.map(r => r.celeb_id))]);
if (celebError) throw celebError;
const active = celebs.filter(c => c.publication_status === 'active');
const sha = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const heroPath = collection ? collection.hero : entry.ep.hero, heroFile = path.join(LONGFORM, heroPath ?? '');
if (!heroPath || !fs.existsSync(heroFile)) throw Error('대표 그림이 없다: ' + heroFile);
const imageDir = path.join(root, series, slug, 'images'), again = `node --env-file=.env scripts/naver-blog/classic-translation-images.mjs --series=${series} --episode=${slug}`;
if (!fs.existsSync(path.join(imageDir, 'images.json'))) throw Error('대표 그림·세로 카드를 먼저 만든다: ' + again);
const images = read(path.join(imageDir, 'images.json'));
const image = file => { const png = path.join(imageDir, file); return {png, url: pathToFileURL(png).href, sha256: sha(png)}; };
const heroText = CLASSIC_TRANSLATION.heroText(cfg.book, entry?.ep ?? null, cfg.episodes.length, cfg.bookHan);
if (images.hero?.sourceSha256 !== sha(heroFile) || JSON.stringify(images.hero.text) !== JSON.stringify(heroText)) throw Error('대표 그림 원본이나 글자가 바뀌었다. 다시 만든다: ' + again);
const hero = (({url, sha256}) => sha256 === images.hero.sha256 ? {url, sha256} : (() => { throw Error('대표 그림이 목록과 다르다: ' + again); })())(image(images.hero.file));
function readCards() {
  if (images.script !== sha(path.join(LONGFORM, 'episodes', slug + '.json'))) throw Error('대본이 바뀌었다. 세로 카드를 다시 그린다: ' + again);
  return images.cards.map(c => {
    const {png, url, sha256} = image(c.file);
    if (sha256 !== c.sha256) throw Error('카드 그림이 목록과 다르다: ' + png);
    return {line: c.line, type: c.type, url, sha256};
  });
}
// 예약 기록(scheduledAt 「YYYY. MM. DD HH:MM」)이 있는 편은 그 시각이 이 편이 올라가는 때보다 늦지 않아야 링크를 건다.
const liveAt = s => { const m = s.match(/^(\d{4})\.\s*(\d{2})\.\s*(\d{2})\s+(\d{2}:\d{2})$/); if (!m) throw Error('예약 기록 형식이 다르다: ' + s); return new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:00+09:00`); };
// 아직 열리지 않은 편은 차례에 공개 날짜(「1월 1일」)를 적는다. 링크는 그 편이 열린 뒤 --update로 건다.
const opensOn = e => !postUrl(e) && e.at && kst(e.at) > goLive ? e.at.replace(/^\d{4}-(\d{2})-(\d{2}).*$/, (_, m, d) => `${+m}월 ${+d}일`) : null;
// 모아보기 「들어가며」: collection.intro [{from: 대본, line: 줄 순번}] — 책 개괄과 편 구성만 대본에서 골라 싣는다.
const readIntro = picks => (picks ?? []).map(({from, line}) => { const text = read(path.join(LONGFORM, 'episodes', from + '.json')).chapters.flatMap(c => c.lines ?? [])[line]?.[1]; if (!text) throw Error(`대본에 ${line}번 줄이 없다: ${from}`); return text; });
const postUrl = e => e.logNo && e.published?.visibility === 'public' && (!e.published.scheduledAt || liveAt(e.published.scheduledAt) <= goLive) ? `https://blog.naver.com/dmx777/${e.logNo}` : null;
// 차례는 이 편 대본의 편 구성(toc)을 따른다. 설정에 아직 없는(쓰지 않은) 편은 번호와 이름만 싣는다.
function seriesToc() {
  const plan = entry.ep.toc ?? [];
  const lost = entries.filter(e => !plan.some(t => t.no === e.ep.parts[0].no && t.ko === e.ep.parts[0].ko));
  if (lost.length) throw Error('대본의 편 구성(toc)에 없는 편이 설정에 있다: ' + lost.map(e => e.slug).join(', '));
  return plan.map(t => { const e = entries.find(x => x.ep.parts[0].no === t.no); return e ? {slug: e.slug, no: t.no, ko: t.ko, sub: e.ep.sub, url: postUrl(e), opensOn: opensOn(e)} : {no: t.no, ko: t.ko}; });
}
const eumFile = path.join(root, series + '.eum.json');
if (!fs.existsSync(eumFile)) throw Error('독음 표가 없다: ' + eumFile);
const common = {book: cfg.book, contentId: cfg.contentId, sourceNote: cfg.sourceNote, readerCount: active.length, hero, eum: read(eumFile)};
const article = collection
  ? compileClassicCollection({...common, overview: read(path.join(LONGFORM, 'episodes', collection.overview + '.json')), intro: readIntro(collection.intro), episodes: entries.map(e => ({episode: e.ep, url: postUrl(e)}))})
  : compileClassicTranslation({...common, episode: entry.ep, cards: readCards(), introReplace: entry.introReplace ?? {}, video: entry.video,
    toc: seriesToc()});
const out = path.join(root, series, slug);
fs.mkdirSync(out, {recursive: true});
write(path.join(out, 'article.json'), article);
fs.writeFileSync(path.join(out, 'preview.html'), renderUnifiedArticle(article));
console.log(JSON.stringify({stage: 'prepared', slug, title: article.title, articleHash: article.articleHash, preview: path.join(out, 'preview.html')}));

if (DRAFT || PUBLISH || UPDATE) {
  // 이미 저장한 편은 대본이 바뀌었을 때만 그 임시저장본을 불러와 같은 자리에 덮어쓴다.
  const receiptFile = path.join(out, 'draft-saved.json'), previous = fs.existsSync(receiptFile) ? read(receiptFile) : null;
  const row0 = collection ? cfg.collection : entry;
  if (row0.logNo && !UPDATE) throw Error(`이미 발행한 편이다(글 ${row0.logNo}). 임시저장·발행으로 다시 쓰지 않는다. 고칠 때는 --update: ${slug}`);
  if (UPDATE && !row0.logNo) throw Error('아직 발행하지 않은 편이다. --draft로 고친다: ' + slug);
  if (UPDATE && !OPEN && row0.published?.articleHash === article.articleHash) { console.log(JSON.stringify({stage: 'post-already-current', slug, logNo: row0.logNo})); process.exit(0); }
  if (PUBLISH && previous?.articleHash !== article.articleHash) throw Error('지금 글과 같은 임시저장본이 없다. 먼저 --draft를 돌린다: ' + slug);
  if (DRAFT && previous?.articleHash === article.articleHash) { console.log(JSON.stringify({stage: 'draft-already-saved', slug})); process.exit(0); }
  const [{getBrowser}, {createExistingEditor}, {prepareImages, replaceTitle, clearBody}, {populateUnifiedEditor, assertUnifiedSnapshot, assertTypography}, {readSnapshot}] = await Promise.all([
    import('./lib/browser.mjs'), import('./lib/existing-editor.mjs'), import('./apply-institution-revisions.mjs'), import('./apply-unified-article.mjs'), import('./repair-institution-images.mjs')]);
  const dir = path.join(out, 'native-' + Date.now());
  fs.mkdirSync(dir);
  const prepared = await prepareImages({post: {logNo: '0'}, plan: {images: article.operations.filter(o => o.kind === 'image')}}, dir);
  const {browser, launched} = await getBrowser({background: true, protocolTimeout: 60000}), page = await browser.newPage();
  page.on('dialog', d => (d.type() === 'beforeunload' ? d.accept() : d.dismiss()).catch(() => {}));
  await page.setViewport({width: 1440, height: 1000, deviceScaleFactor: 1});
  const focus = await page.createCDPSession();
  await focus.send('Emulation.setFocusEmulationEnabled', {enabled: true});
  await browser.defaultBrowserContext().overridePermissions('https://blog.naver.com', ['clipboard-read', 'clipboard-sanitized-write']);
  const editor = createExistingEditor(page), table = () => page.$$eval('.se-component.se-table tr', rs => rs.map(r => [...r.querySelectorAll('td,th')].map(c => c.innerText.replace(/\u200b/g, '').trim())));
  // 「저장」 옆 숫자가 임시저장 글 수다. 누른 뒤 하나 늘어야 저장된 것으로 본다.
  const saveCount = () => page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /save_count/.test(x.className)); const n = b?.textContent.match(/\d+/)?.[0]; return n === undefined ? null : Number(n); });
  // 임시저장 목록에서 제목이 꼭 같은 글 하나의 제목 버튼만 누른다(옆의 삭제 버튼은 건드리지 않는다).
  async function openDraft(p, title) {
    await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.offsetParent && /save_count/.test(x.className))?.click());
    // 목록 칸은 창보다 늦게 그려진다. 같은 제목 버튼이 보일 때까지 기다린다.
    await p.evaluate(() => { window.__draftButtons = t => { const layer = [...document.querySelectorAll('[class*=layer_popup]')].find(l => /isShow/.test(l.className) && l.textContent.includes('임시저장 글')); return [...(layer?.querySelectorAll('button[class*=article_button]') ?? [])].filter(b => b.querySelector('strong')?.textContent.replace(/\u200b/g, '').trim() === t); }; });
    await p.waitForFunction(t => window.__draftButtons(t).length > 0, {timeout: 15000}, title).catch(() => {});
    const hits = await p.evaluate(t => { const buttons = window.__draftButtons(t); if (buttons.length === 1) buttons[0].click(); return buttons.length; }, title);
    if (hits !== 1) throw Error(`임시저장 목록에 같은 제목 글이 ${hits}개다: ${title}`);
    await new Promise(r => setTimeout(r, 1500));
    await p.evaluate(() => { const layer = [...document.querySelectorAll('[class*=layer_popup],[role=dialog],.se-popup')].find(l => l.getClientRects().length && /불러오|덮어|작성 중/.test(l.textContent)); [...(layer?.querySelectorAll('button') ?? [])].find(b => /^(확인|예|불러오기)$/.test(b.textContent.trim()))?.click(); });
    await p.waitForFunction(t => document.querySelector('.se-documentTitle .se-text-paragraph')?.textContent.replace(/\u200b/g, '').trim() === t, {timeout: 20000}, title)
      .catch(() => { throw Error('임시저장본을 불러오지 못했다: ' + title); });
    await new Promise(r => setTimeout(r, 2000));
  }
  // 발행 패널에서 공개 범위를 고른다. 전체공개면 검색·공유를 켜고 대조한다.
  async function chooseOpen(open) {
    const [{enableSharing}, {assertPublishOptions}] = await Promise.all([import('./publish-drafts.mjs'), import('./lib/publish-options.mjs')]);
    const label = open === 'public' ? '전체공개' : '비공개';
    const radio = await page.evaluate(l => [...document.querySelectorAll('[class*=option_open_type] input[type=radio]')].find(i => document.querySelector(`label[for="${i.id}"]`)?.textContent.replace(/\s/g, '') === l)?.id ?? null, label);
    if (!radio) throw Error('공개 범위 칸을 찾지 못했다: ' + label);
    await page.click(`label[for="${radio}"]`); await new Promise(r => setTimeout(r, 500));
    if (!(await page.$eval('#' + radio, i => i.checked))) throw Error('공개 범위를 고르지 못했다: ' + label);
    if (open === 'public') { await enableSharing(page); await assertPublishOptions(page); }
  }
  // 발행: 임시저장본을 불러와 본문을 대조하고, 발행 패널에서 카테고리·태그·공개 범위(·예약 시각)를 고른 뒤 올린다.
  async function publish() {
    const [{selectCategory, addTags, setSchedule}, {closePublishPanel}] = await Promise.all([import('./publish-drafts.mjs'), import('./repair-institution-images.mjs')]);
    step = 'open-draft'; await openDraft(page, previous.title);
    assertUnifiedSnapshot(article, await readSnapshot(page), await table(), prepared.images);
    await assertTypography(page, article);
    step = 'publish-panel';
    await page.click('button[class*=publish_btn]'); await page.waitForSelector('#publish-option-search', {timeout: 10000}); await new Promise(r => setTimeout(r, 800));
    if (!(await selectCategory(page, cfg.book))) throw Error('카테고리 선택 실패: ' + cfg.book);
    const want = CLASSIC_TRANSLATION.tags(cfg.book, collection ? null : entry.ep);
    const tagsNow = () => page.evaluate(() => [...new Set([...document.querySelectorAll('[class*=option_tag] [class*=tag]')].map(e => e.textContent.trim()).filter(t => t.startsWith('#')))]);
    const had = await tagsNow(); await addTags(page, want.filter(t => !had.includes('#' + t)));
    const tags = await tagsNow();
    if (want.some(t => !tags.includes('#' + t))) throw Error('태그 누락: ' + tags.join(' '));
    await chooseOpen(PUBLISH);
    const scheduledAt = reserve ? await setSchedule(page, reserve) : null;
    const timing = await page.evaluate(() => [...document.querySelectorAll('[class*=option_time] input[type=radio]')].find(r => r.checked)?.value ?? null);
    if (reserve ? timing !== 'pre' : timing === 'pre') throw Error(reserve ? '예약 시각이 잡히지 않았다' : '예약 발행으로 잡혀 있다');
    await page.screenshot({path: path.join(dir, 'publish-panel.png')});
    step = 'publish';
    await page.click('button[class*=confirm_btn]');
    await page.waitForFunction(() => /logNo=\d+|\/dmx777\/\d+/.test(location.href), {timeout: 60000});
    const logNo = page.url().match(/logNo=(\d+)|\/dmx777\/(\d+)/).slice(1).find(Boolean);
    step = 'verify';
    if (reserve) {
      // 예약 글은 아직 열리지 않는다. 예약 목록에서 다시 불러와 시각·공개 범위·본문을 대조한다.
      const reopened = await editor.openTarget({logNo, title: article.title, scheduledAt, allowPrivate: false});
      if (!reopened.reservation) throw Error('예약 목록에서 글을 다시 열지 못했다: ' + logNo);
      await closePublishPanel(page, editor);
      assertUnifiedSnapshot(article, await readSnapshot(page), await table(), prepared.images);
      await page.$eval('.se-documentTitle', n => n.scrollIntoView({block: 'center', behavior: 'instant'})); await page.screenshot({path: path.join(dir, 'reserved-top.png')});
    } else {
      await page.goto(`https://blog.naver.com/PostView.naver?blogId=dmx777&logNo=${logNo}`, {waitUntil: 'domcontentloaded'});
      await page.waitForFunction(t => document.body.innerText.includes(t), {timeout: 30000}, article.title).catch(() => { throw Error('발행한 글을 다시 열어 제목을 확인하지 못했다: ' + logNo); });
      await page.screenshot({path: path.join(dir, 'published-top.png')});
    }
    const published = {visibility: PUBLISH, ...(scheduledAt ? {scheduledAt} : {}), category: cfg.book, tags: want, at: new Date().toISOString(), articleHash: article.articleHash};
    write(path.join(out, 'published.json'), {slug, title: article.title, logNo, url: `https://blog.naver.com/dmx777/${logNo}`, ...published, dir});
    const current = read(cfgFile), row = collection ? current.collection : current.episodes.find(e => e.slug === slug);
    Object.assign(row, {logNo, published});
    write(cfgFile, current);
    // 글 장부에는 공지와 같이 다른 도구가 건너뛰는 행으로 적는다.
    const REG = path.join(ASSETS, 'naver-blog', 'posts.json'), all = read(REG);
    if (!all.some(p => p.logNo === logNo)) {
      const d = new Date((reserve ?? new Date()).getTime() + 9 * 3600e3);
      all.unshift({logNo, date: `${d.getUTCFullYear()}. ${d.getUTCMonth() + 1}. ${d.getUTCDate()}.`, title: article.title, kind: 'other', slug: null, url: null, line: null, link: 'skip', name: null, ...(scheduledAt ? {scheduledAt} : {})});
      write(REG, all);
    }
    console.log(JSON.stringify({stage: reserve ? 'reserved' : 'published', slug, logNo, visibility: PUBLISH, scheduledAt, url: `https://blog.naver.com/dmx777/${logNo}`}));
  }
  // 발행한 글 고치기: 수정 화면으로 열어 제목·본문을 바꾸고, 발행 설정은 그대로인지 저장 전후로 대조한다.
  async function update() {
    const [{preserveNativeTags, sameSavedPublishSettings}, {closePublishPanel}] = await Promise.all([import('./lib/preserve-native-tags.mjs'), import('./repair-institution-images.mjs')]);
    const pubFile = path.join(out, 'published.json'), pub = read(pubFile), post = {logNo: row0.logNo, title: pub.title, scheduledAt: row0.published.scheduledAt, allowPrivate: row0.published.visibility === 'private'};
    if (OPEN && row0.published.visibility !== 'private') throw Error('비공개 글만 전체공개로 바꾼다: ' + slug);
    if (pub.logNo !== row0.logNo) throw Error('발행 기록과 시리즈 설정의 글 번호가 다르다: ' + slug);
    step = 'open-post'; const original = await editor.openTarget(post);
    write(path.join(dir, 'before.json'), original);
    await closePublishPanel(page, editor);
    step = 'native-input';
    await replaceTitle(page, pub.title, article.title);
    await clearBody(page, article.title);
    await populateUnifiedEditor(page, article, prepared, dir);
    assertUnifiedSnapshot(article, await readSnapshot(page), await table(), prepared.images);
    await assertTypography(page, article);
    await page.$eval('.se-documentTitle', n => n.scrollIntoView({block: 'center', behavior: 'instant'})); await page.screenshot({path: path.join(dir, 'ready-top.png')});
    step = 'publish-options';
    await editor.click('button[class*=publish_btn]'); await page.waitForSelector('#publish-option-search', {timeout: 10000});
    const now = await preserveNativeTags(page, editor, original.state);
    if (JSON.stringify(now) !== JSON.stringify(original.state)) throw Error('저장 전에 발행 설정이 바뀌었다: ' + JSON.stringify({before: original.state, now}));
    // --open=public이면 공개 범위만 바꾸고, 바꾼 설정 그대로 저장되었는지 대조한다.
    let expected = original.state;
    if (OPEN) { await chooseOpen(OPEN); expected = await editor.settings(); }
    step = 'save';
    await editor.click('button[class*=confirm_btn]');
    if (OPEN) { // 「비공개 글을 전체공개로 변경합니다」 확인창
      const ok = await page.waitForFunction(() => { const b = [...document.querySelectorAll('.se-popup button')].find(x => x.offsetParent && x.textContent.trim() === '확인' && /전체공개/.test(x.closest('.se-popup')?.textContent ?? '')); b?.click(); return Boolean(b); }, {timeout: 8000}).then(() => true, () => false);
      if (!ok) console.log(JSON.stringify({stage: 'open-confirm-not-shown', slug}));
    }
    await page.waitForFunction(id => location.href.includes(id) && !location.href.includes('PostUpdateForm'), {timeout: 30000}, row0.logNo);
    step = 'reopen';
    const reopened = await editor.openTarget({...post, title: article.title, allowPrivate: post.allowPrivate && !OPEN});
    if (!sameSavedPublishSettings(reopened.state, expected, article)) throw Error('다시 연 발행 설정이 다르다');
    await closePublishPanel(page, editor);
    assertUnifiedSnapshot(article, await readSnapshot(page), await table(), prepared.images);
    // 예약 글은 공개 전이라 글 주소에 뜨지 않는다. 예약 목록에서 다시 열어 대조한 것으로 끝낸다.
    if (!post.scheduledAt || liveAt(post.scheduledAt) <= new Date()) {
      step = 'verify';
      await page.goto(`https://blog.naver.com/PostView.naver?blogId=dmx777&logNo=${row0.logNo}`, {waitUntil: 'domcontentloaded'});
      await page.waitForFunction(t => document.body.innerText.includes(t), {timeout: 30000}, article.title).catch(() => { throw Error('고친 글을 다시 열어 제목을 확인하지 못했다: ' + row0.logNo); });
      await page.screenshot({path: path.join(dir, 'updated-top.png')});
    }
    const at = new Date().toISOString();
    const opened = OPEN ? {visibility: OPEN, openedAt: at} : {};
    write(pubFile, {...pub, title: article.title, articleHash: article.articleHash, updatedAt: at, ...opened, dir});
    const current = read(cfgFile), row = collection ? current.collection : current.episodes.find(e => e.slug === slug);
    Object.assign(row.published, {articleHash: article.articleHash, updatedAt: at, ...opened});
    write(cfgFile, current);
    const REG = path.join(ASSETS, 'naver-blog', 'posts.json'), all = read(REG), reg = all.find(p => String(p.logNo) === row0.logNo);
    if (!reg) throw Error('글 장부에 없는 글이다: ' + row0.logNo);
    reg.title = article.title; write(REG, all);
    console.log(JSON.stringify({stage: 'post-updated', slug, logNo: row0.logNo, title: article.title}));
  }
  let step = 'blank-editor';
  try {
    await editor.blankEditor();
    await page.waitForSelector('.se-documentTitle .se-text-paragraph');
    if (PUBLISH) await publish(); else if (UPDATE) await update(); else {
    if (previous) { step = 'open-draft'; await openDraft(page, previous.title); }
    await replaceTitle(page, previous?.title ?? '', article.title);
    await clearBody(page, article.title);
    step = 'native-input';
    await populateUnifiedEditor(page, article, prepared, dir);
    assertUnifiedSnapshot(article, await readSnapshot(page), await table(), prepared.images);
    await assertTypography(page, article);
    // 확인용 화면: 첫 구절 번호부터의 원문 대목과 끝의 맺음·차례.
    for (const [name, text] of [['reading', (article.operations.find(o => o.role === 'label' && /^구절 01\//.test(o.text ?? '')) ?? article.operations.find(o => o.role === 'heading'))?.text], ['ending', article.operations.filter(o => o.role === 'heading').at(-2)?.text]]) {
      if (!text) continue;
      await page.$$eval('.se-text-paragraph', (ps, t) => ps.find(p => p.textContent.replace(/\u200b/g, '').trim() === t)?.scrollIntoView({block: 'start', behavior: 'instant'}), text);
      await page.screenshot({path: path.join(dir, `ready-${name}.png`)});
    }
    step = 'save';
    const before = await saveCount();
    if (before === null) throw Error('임시저장 글 수를 읽지 못했다');
    const clicked = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /save_btn/.test(x.className) && !/publish/.test(x.className)); b?.click(); return Boolean(b); });
    if (!clicked) throw Error('저장 버튼을 찾지 못했다');
    // 새 글이면 글 수가 하나 늘고, 덮어쓰면 그대로다. 덮어쓰기는 저장 완료 안내로 확인한다.
    const wanted = previous ? before : before + 1;
    await page.waitForFunction((n, overwrite) => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /save_count/.test(x.className)); return Number(b?.textContent.match(/\d+/)?.[0]) === n && (!overwrite || document.body.innerText.includes('임시저장이 완료되었습니다')); }, {timeout: 20000}, wanted, Boolean(previous))
      .catch(() => { throw Error(previous ? '덮어쓴 뒤 저장 완료를 확인하지 못했거나 임시저장 글 수가 바뀌었다' : '저장 뒤 임시저장 글 수가 늘지 않았다'); });
    await page.$eval('.se-documentTitle', n => n.scrollIntoView({block: 'center', behavior: 'instant'}));
    await page.screenshot({path: path.join(dir, 'saved-top.png')});
    const receipt = {slug, title: article.title, articleHash: article.articleHash, savedAt: new Date().toISOString(), saveCount: wanted, overwritten: Boolean(previous), dir};
    write(receiptFile, receipt);
    const current = read(cfgFile), row = collection ? current.collection : current.episodes.find(e => e.slug === slug);
    row.draft = {articleHash: article.articleHash, savedAt: receipt.savedAt};
    write(cfgFile, current);
    console.log(JSON.stringify({stage: 'draft-saved', ...receipt}));
    }
  } catch (e) {
    write(path.join(dir, 'failure.json'), {step, error: String(e)});
    await page.screenshot({path: path.join(dir, 'failure.png')}).catch(() => {});
    throw e;
  } finally {
    await focus.detach().catch(() => {});
    await page.close().catch(() => {});
    await browser.defaultBrowserContext().clearPermissionOverrides().catch(() => {});
    if (launched) await browser.close(); else await browser.disconnect();
  }
}

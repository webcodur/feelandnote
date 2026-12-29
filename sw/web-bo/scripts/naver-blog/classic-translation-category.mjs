// 고전 전문번역 시리즈의 블로그 카테고리를 만든다: 위 칸 CLASSIC_TRANSLATION.category 아래 시리즈 설정의 책 이름 칸.
// 사용(sw/web-bo): node --env-file=.env scripts/naver-blog/classic-translation-category.mjs --series=sunzi [--apply]
// --apply 없으면 관리 화면에서만 만들어 보고 저장하지 않는다. 이미 있는 칸은 건드리지 않고, 기존 칸의 이름·위치·글 수가 그대로인지 확인한다.
// 새 칸의 주제분류는 책 글 칸(THEME_FROM)과 같게 맞춘다.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ASSETS } from '../blog-assets.mjs';
import { getBrowser } from './lib/browser.mjs';
import { CLASSIC_TRANSLATION } from './lib/classic-translation-article.mjs';

const args = process.argv.slice(2), apply = args.includes('--apply'), series = args.find(a => a.startsWith('--series='))?.slice(9);
if (!series || args.some(a => !a.startsWith('--series=') && a !== '--apply')) throw Error('--series=<시리즈> [--apply]');
const root = path.join(ASSETS, 'naver-blog', 'classic-translation'), book = JSON.parse(fs.readFileSync(path.join(root, series + '.json'), 'utf8')).book;
const PARENT = CLASSIC_TRANSLATION.category, THEME_FROM = '셀럽의 책추천', wait = ms => new Promise(r => setTimeout(r, ms));
const hash = v => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
if (!book) throw Error('시리즈 설정에 책 이름이 없다: ' + series);

const { browser, launched } = await getBrowser({ background: true, protocolTimeout: 45000 });
const page = await browser.newPage();
let submitting = false;
// 저장 단계의 확인 창만 수락한다. 그 밖의 확인 창은 닫는다.
page.on('dialog', d => { console.log(JSON.stringify({ dialog: d.type(), message: d.message() })); (d.type() !== 'confirm' || submitting ? d.accept() : d.dismiss()).catch(() => {}); });
async function menu() {
  await page.goto('https://admin.blog.naver.com/dmx777/config/blog', { waitUntil: 'domcontentloaded' });
  let frame; for (let i = 0; i < 80 && !frame; i++) { frame = page.frames().find(f => f.name() === 'papermain'); if (!frame) await wait(250); }
  if (!frame) throw Error('카테고리 관리 화면을 찾지 못했다');
  await frame.waitForSelector('#tree ._categoryName', { timeout: 30000 });
  return frame;
}
const names = frame => frame.$$eval('#tree ._categoryName', es => es.map(e => ({ name: e.textContent.replace(/\s/g, ' '), count: e.nextElementSibling?.textContent ?? null,
  parent: e.closest('li').parentElement.closest('li')?.querySelector(':scope > div ._categoryName')?.textContent.replace(/\s/g, ' ') ?? null })));
async function clickName(frame, name) {
  const el = await frame.evaluateHandle(n => [...document.querySelectorAll('#tree ._categoryName')].find(e => e.textContent.replace(/\s/g, ' ') === n), name);
  if (!el.asElement()) throw Error('카테고리를 찾지 못했다: ' + name);
  await el.asElement().click(); await el.dispose();
}
const themeShown = frame => frame.evaluate(() => ({ seq: document.querySelector('input[name=directorySeq]:checked')?.value ?? null, name: document.querySelector('#theme_select_button')?.textContent.trim() }));
async function themeOf(frame, name) { await clickName(frame, name); await wait(600); const t = await themeShown(frame); await settle(frame); return t; }
// 선택한 칸은 이름이 입력창으로 바뀌어 빈 값으로 읽힌다. 트리를 읽기 전에 공지사항을 눌러 선택을 푼다.
const settle = async frame => { await clickName(frame, '공지사항'); await wait(500); };
async function add(frame, under, name, theme) {
  if (under) await clickName(frame, under); else await (await frame.$('#tree li.first-child div')).click(); // 전체보기를 누르면 위 칸이 생긴다
  await wait(400);
  await frame.click('img._addCategoryView');
  await frame.waitForSelector('#tree input.cat_input');
  await frame.click('#tree input.cat_input', { clickCount: 3 });
  await frame.type('#tree input.cat_input', name);
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('Tab'); await wait(500); // 한글 입력 뒤 keyup이 있어야 트리에 반영된다
  if ((await frame.$eval('#category_name', e => e.value.replace(/\s/g, ' ').trim())) !== name) throw Error('새 칸이 선택되지 않았다: ' + name);
  await frame.click('#theme_select_button'); await wait(400);
  await frame.click(`label[for="seq${theme.seq}"]`); await wait(400);
  if ((await themeShown(frame)).name !== theme.name) throw Error('주제분류 선택 실패: ' + name);
  await settle(frame);
  if (!(await names(frame)).some(c => c.name === name && c.parent === under)) throw Error(`카테고리 생성 실패: ${under ?? '위 칸'} > ${name}`);
}

try {
  const frame = await menu(), before = await names(frame);
  if (before.some(c => c.name === PARENT && c.parent !== null) || before.some(c => c.name === book && c.parent !== PARENT)) throw Error('같은 이름의 칸이 다른 자리에 있다');
  const theme = await themeOf(frame, THEME_FROM);
  if (!theme.seq || !theme.name) throw Error('책 글 칸의 주제분류를 읽지 못했다');
  if (!before.some(c => c.name === PARENT)) await add(frame, null, PARENT, theme);
  if (!before.some(c => c.name === book && c.parent === PARENT)) await add(frame, PARENT, book, theme);
  const ready = await names(frame);
  for (const n of [PARENT, book]) if ((await themeOf(frame, n)).seq !== theme.seq) throw Error('주제분류가 책 글 칸과 다르다: ' + n);
  for (const old of before) if (!ready.some(c => c.name === old.name && c.parent === old.parent && c.count === old.count)) throw Error('기존 카테고리가 변했다: ' + old.name);
  await page.screenshot({ path: path.join(root, `category-${series}-ready.png`) });
  console.log(JSON.stringify({ added: ready.filter(c => !before.some(o => o.name === c.name && o.parent === c.parent)), theme: theme.name, apply }));
  if (apply && ready.length !== before.length) {
    fs.writeFileSync(path.join(ASSETS, 'naver-blog', `_category-menu-before-${Date.now()}.json`), JSON.stringify(before, null, 2));
    submitting = true; await frame.click('#submit_button'); await wait(2000); submitting = false;
    const verified = await names(await menu());
    if (hash(verified.map(c => [c.name, c.parent])) !== hash(ready.map(c => [c.name, c.parent]))) throw Error('저장 후 카테고리 트리가 다르다');
    const saved = await menu();
    for (const n of [PARENT, book]) if ((await themeOf(saved, n)).seq !== theme.seq) throw Error('저장 후 주제분류가 다르다: ' + n);
    console.log(JSON.stringify({ result: 'menu-saved-and-reopened', category: verified.filter(c => c.name === PARENT || c.parent === PARENT), theme: theme.name }));
  }
} finally { await page.close().catch(() => {}); if (launched) await browser.close(); else browser.disconnect(); }

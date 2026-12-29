// 고전 전문번역 글에 실을 그림을 만든다: 대표 그림(가운데 글자 얹기)과 세로 카드(CLASSIC_TRANSLATION.cardTypes).
// 사용(sw/web-bo): node --env-file=.env scripts/naver-blog/classic-translation-images.mjs --series=sunzi --episode=<편 | 모아보기 slug>
// 대표 그림: 편의 hero(모아보기는 설정의 collection.hero) 가운데에 CLASSIC_TRANSLATION.heroText를 명조(Noto Serif KR, PC 설치본)로 얹는다.
//   네이버 목록 썸네일은 가운데 정사각형을 잘라 쓰므로 글자 크기·묶음 폭을 그림의 짧은 변에 맞춘다.
// 세로 카드: 롱폼 read/cards.mjs(영상 쪽 도구)를 --out으로 돌려 대본에서 바로 그리고, CLASSIC_TRANSLATION.cardTypes만 남긴다.
//   images.json의 script는 그린 때의 대본 sha다. 대본이 바뀌면 classic-translation.mjs가 다시 그리라고 멈춘다.
// 영상 폴더에는 쓰지 않는다. 산출물: <ASSETS>/naver-blog/classic-translation/<series>/<편>/images/hero.png · cards/<줄>-<종류>.png · images.json
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import crypto from 'node:crypto';
import {ASSETS} from '../blog-assets.mjs';
import {getBrowser} from './lib/browser.mjs';
import {CLASSIC_TRANSLATION, longformDir} from './lib/classic-translation-article.mjs';

const args = process.argv.slice(2), arg = k => args.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const series = arg('series'), slug = arg('episode');
if (!series || !slug || args.some(a => !/^--(series|episode)=/.test(a))) throw Error('--series=<시리즈> --episode=<편>');
const LONGFORM = longformDir(ASSETS), read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const sha = buf => crypto.createHash('sha256').update(buf).digest('hex');
const root = path.join(ASSETS, 'naver-blog', 'classic-translation'), cfg = read(path.join(root, series + '.json')), collection = cfg.collection?.slug === slug;
const ep = collection ? null : read(path.join(LONGFORM, 'episodes', slug + '.json'));
if (!collection && !cfg.episodes.some(e => e.slug === slug)) throw Error('시리즈 설정에 없는 편이다: ' + slug);
const heroSource = path.join(LONGFORM, collection ? cfg.collection.hero : ep.hero ?? '');
if (!fs.existsSync(heroSource)) throw Error('대표 그림 원본이 없다: ' + heroSource);
const heroText = CLASSIC_TRANSLATION.heroText(cfg.book, ep, cfg.episodes.length, cfg.bookHan);
if (Object.values(heroText).some(v => !String(v ?? '').trim())) throw Error('대표 그림 글자가 비었다(모아보기는 설정의 bookHan): ' + JSON.stringify(heroText));
const scriptFile = path.join(LONGFORM, 'episodes', slug + '.json');
const dir = path.join(root, series, slug, 'images');
fs.mkdirSync(dir, {recursive: true});
// 세로 카드: 지난 그림을 비우고 새로 그린 뒤, 글에 싣지 않는 종류는 지운다.
const cardDir = path.join(dir, 'cards');
let cards = [];
if (!collection) {
  const script = fs.readFileSync(scriptFile);
  fs.rmSync(cardDir, {recursive: true, force: true});
  execFileSync(process.execPath, [path.join(LONGFORM, 'read', 'cards.mjs'), slug, '--out', cardDir], {stdio: ['ignore', 'ignore', 'inherit']});
  if (sha(fs.readFileSync(scriptFile)) !== sha(script)) throw Error('카드를 그리는 사이 대본이 바뀌었다. 다시 돌린다: ' + slug);
  const drawn = read(path.join(cardDir, 'cards.json')).cards;
  for (const c of drawn.filter(c => !CLASSIC_TRANSLATION.cardTypes.includes(c.type))) fs.rmSync(path.join(cardDir, c.file));
  fs.rmSync(path.join(cardDir, 'cards.json'));
  cards = drawn.filter(c => CLASSIC_TRANSLATION.cardTypes.includes(c.type)).map(c => {
    if (sha(fs.readFileSync(path.join(cardDir, c.file))) !== c.sha256) throw Error('세로 카드 그림이 목록과 다르다: ' + c.file);
    return {line: c.line, type: c.type, file: 'cards/' + c.file, sha256: c.sha256, width: c.width, height: c.height};
  });
}
const {browser, launched} = await getBrowser({background: true, protocolTimeout: 60000});
const context = await browser.createBrowserContext(), page = await context.newPage();
await page.setViewport({width: 1920, height: 1300});
const esc = t => String(t).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]);
// 대표 그림 위 글자: 위에서부터 책·번호, 큰 한자, 우리말 이름, 붉은 줄, 소제목. 가운데에 어둡게 깔아 글자를 띄운다.
function heroHtml(src, t) {
  return `<!doctype html><meta charset="utf-8"><style>
  html,body{margin:0;background:#000}
  #hero{position:relative;overflow:hidden}
  #hero img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
  #shade{position:absolute;inset:0;background:radial-gradient(ellipse 42% 68% at 50% 50%,rgba(12,9,6,.74) 0%,rgba(12,9,6,.5) 58%,rgba(12,9,6,.18) 100%)}
  #text{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);text-align:center;color:#f3ede2;font-family:'Noto Serif KR',serif;text-shadow:0 2px 14px rgba(0,0,0,.65)}
  .eyebrow{font-weight:600;letter-spacing:.16em;color:#dcc89f}
  .big{font-weight:800;line-height:1.08;letter-spacing:.04em}
  .name{font-weight:700;letter-spacing:.22em}
  .rule{height:3px;background:#b8432f;margin-left:auto;margin-right:auto}
  .sub{font-weight:500;color:#ebe2d2}
  </style><div id="hero"><img src="${src}"><div id="shade"></div><div id="text">
  <div class="eyebrow">${esc(t.eyebrow)}</div><div class="big">${esc(t.big)}</div><div class="name">${esc(t.name)}</div><div class="rule"></div><div class="sub">${esc(t.sub)}</div>
  </div></div>`;
}
let hero;
try {
  // 대표 그림: 원본 크기 그대로, 글자 크기는 짧은 변(S)에 맞춘다.
  const heroBuf = fs.readFileSync(heroSource), mime = /\.jpe?g$/i.test(heroSource) ? 'image/jpeg' : 'image/png';
  await page.setContent(heroHtml(`data:${mime};base64,${heroBuf.toString('base64')}`, heroText), {waitUntil: 'load'});
  const size = await page.evaluate(async big => {
    await document.fonts.load(`800 40px "Noto Serif KR"`, big); await document.fonts.ready;
    const img = document.querySelector('#hero img'), W = img.naturalWidth, H = img.naturalHeight, S = Math.min(W, H), box = document.querySelector('#hero'), q = s => document.querySelector(s).style;
    Object.assign(box.style, {width: W + 'px', height: H + 'px'});
    q('#text').width = Math.round(S * 0.92) + 'px';
    q('.eyebrow').fontSize = Math.round(S * 0.042) + 'px';
    q('.big').fontSize = Math.round(Math.min(S * 0.25, S * 0.8 / [...big].length)) + 'px';
    q('.name').fontSize = Math.round(S * 0.07) + 'px';
    Object.assign(q('.rule'), {width: Math.round(S * 0.1) + 'px', margin: Math.round(S * 0.03) + 'px auto'});
    q('.sub').fontSize = Math.round(S * 0.046) + 'px';
    return {W, H, fontOk: document.fonts.check(`800 40px "Noto Serif KR"`, big)};
  }, heroText.big);
  if (!size.fontOk) throw Error('Noto Serif KR 글꼴을 쓰지 못했다');
  await page.setViewport({width: size.W, height: size.H});
  const heroPng = await (await page.$('#hero')).screenshot({path: path.join(dir, 'hero.png')});
  hero = {file: 'hero.png', sha256: sha(heroPng), source: path.relative(LONGFORM, heroSource).replace(/\\/g, '/'), sourceSha256: sha(heroBuf), text: heroText, width: size.W, height: size.H};
} finally { await context.close().catch(() => {}); if (launched) await browser.close(); else browser.disconnect(); }
const manifest = {slug, script: collection ? null : sha(fs.readFileSync(scriptFile)), capturedAt: new Date().toISOString(), hero, cards};
fs.writeFileSync(path.join(dir, 'images.json.tmp'), JSON.stringify(manifest, null, 2) + '\n'); fs.renameSync(path.join(dir, 'images.json.tmp'), path.join(dir, 'images.json'));
console.log(JSON.stringify({stage: 'images-made', slug, hero: hero.file, cards: cards.map(c => c.file), dir}));

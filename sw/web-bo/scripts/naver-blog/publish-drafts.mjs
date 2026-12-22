// 네이버 블로그 새 글 발행. blog-assets(D:)/naver-blog/drafts.json 의 status=draft 항목을 양식대로 올린다.
// 사용: node scripts/naver-blog/publish-drafts.mjs [최대건수] [--dry] [--target=경로]
//       [--time=HH:MM --start=YYYY-MM-DD --dow=2,5]  예약 발행. 가까운 빈 날짜에 한 편씩 예약한다(분은 10분 단위).
//       --time=09:00 → 오늘부터 빈 날짜를 찾는다. 시작일·요일은 명시한 경우에만 제한한다.
// 양식·주기는 docs/project/blog/blog-02-naver-post-format.md·blog-01-naver-operations.md 를 따른다.
//   --dry : 제목·본문 입력과 발행 패널 설정까지만 하고 발행하지 않는다(스크린샷 저장).
// 디버그 포트 9222 크롬에 네이버 로그인 상태여야 한다. 크롬은 --disable-features=CalculateNativeWinOcclusion 로 띄운다.
import { getBrowser, getNaverPage } from './lib/browser.mjs';
import { assertPublishOptions } from './lib/publish-options.mjs';
import { createExistingEditor } from './lib/existing-editor.mjs';
import { buildReservationSlots } from './lib/reservation-slots.mjs';
import fs from 'node:fs';
import sharp from 'sharp';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ASSETS } from '../blog-assets.mjs';
import { assertNoReviewGaps } from './lib/review-paragraph-gaps.mjs';

const SC = path.join(os.tmpdir(), 'naver-blog');
const DRAFTS = process.env.NB_DRAFTS ?? path.join(ASSETS, 'naver-blog/drafts.json');
const POSTS = path.join(ASSETS, 'naver-blog/posts.json');
const args = process.argv.slice(2);
const dry = args.includes('--dry');
const onlyTarget = args.find((a) => a.startsWith('--target='))?.slice(9);
const limit = Number(args.find((a) => /^\d+$/.test(a)) ?? 1);
const opt = (k) => args.find((a) => a.startsWith(`--${k}=`))?.split('=')[1];
const startDay = opt('start') ?? new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10), dowRaw = opt('dow'), atTime = opt('time');
const scheduling = Boolean(atTime);
if (!atTime && (opt('start') || dowRaw)) throw new Error('예약 날짜·요일을 지정하려면 --time 도 필요하다');
if (scheduling && !/^\d{4}-\d{2}-\d{2}$/.test(startDay)) throw new Error('--start 는 YYYY-MM-DD');
if (scheduling && !/^\d{2}:[0-5]0$/.test(atTime)) throw new Error('--time 은 HH:MM 이고 분은 10분 단위');
const dows = (dowRaw ?? '1,2,3,4,5,6,7').split(',').map(Number); // 1=월 … 7=일
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = { headers: { 'user-agent': 'Mozilla/5.0' } };

let drafts, posts; // 실행할 때만 원장을 읽는다. 글쓰기 함수 import는 파일·브라우저를 변경하지 않는다.
const saveAll = () => { fs.writeFileSync(DRAFTS, JSON.stringify(drafts, null, 1)); fs.writeFileSync(POSTS, JSON.stringify(posts, null, 1)); };

// 본문 단락 전부(제목 제외). 카드가 끼어 텍스트 블록이 갈려도 순서대로 모은다.
const bodyParas = (page) => page.evaluate(() =>
  [...document.querySelectorAll('.se-component.se-text')].filter((c) => !c.classList.contains('se-documentTitle'))
    .flatMap((c) => [...c.querySelectorAll('.se-text-paragraph')].map((p) => p.textContent.replace(/\u200b/g, '').trim())));
// 캐럿이 든 단락 텍스트(없으면 null)
const caretPara = (page) => page.evaluate(() => {
  const a = getSelection().anchorNode; const p = a && (a.nodeType === 1 ? a : a.parentElement).closest('.se-text-paragraph');
  return p ? p.textContent.replace(/\u200b/g, '').trim() : null;
});

async function ensureVisible(page) {
  const cdp = await page.createCDPSession();
  try { const { windowId } = await cdp.send('Browser.getWindowForTarget'); await cdp.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'normal' } }); } catch {}
  await cdp.detach().catch(() => {});
  await page.bringToFront(); await wait(400);
  const vis = await page.evaluate(() => document.visibilityState);
  if (vis !== 'visible') console.log('경고: 탭이 보이지 않는다(' + vis + ')');
}

// 이어쓰기 팝업("작성 중인 글")이 뜨면 취소
async function dismissResume(page) {
  const btn = await page.evaluateHandle(() => {
    const layer = [...document.querySelectorAll('[class*=layer], [role=dialog], [class*=popup]')].find((e) => e.offsetParent && /작성 중|임시저장|불러오/.test(e.textContent));
    return layer ? [...layer.querySelectorAll('button')].find((b) => /취소|아니오|닫기/.test(b.textContent)) ?? null : null;
  });
  if (btn && (await btn.asElement())) { await btn.asElement().click(); await wait(600); return true; }
  return false;
}

// 제목을 친다. 긴 제목은 나눠 치고, 결과가 다르면 지우고 다시 친다.
const titleText = (page) => page.evaluate(() => { const p = document.querySelector('.se-documentTitle .se-text-paragraph'); if (!p) return ''; const copy=p.cloneNode(true);copy.querySelectorAll('.se-placeholder').forEach(n=>n.remove());return copy.textContent.replace(/​/g, '').trim(); });
async function typeTitle(page, title) {
  for (let attempt = 0; attempt < 3; attempt++) {
    // 한 번의 입력 이벤트(Input.insertText)로 넣는다. 아래에서 제목 칸을 다시 읽어 확인한다.
    await page.keyboard.sendCharacter(title);
    await wait(500);
    if ((await titleText(page)) === title) return;
    for (let z = 0; z < 300 && (await titleText(page)) !== ''; z++) { await page.keyboard.press('Backspace'); await wait(15); }
  }
  throw new Error(`제목 입력 실패: ${JSON.stringify((await titleText(page)).slice(0, 40))}`);
}

// [img:주소] 또는 [img:주소|폭] — 이미지를 내려받아 편집기에 넣는다.
const IMG_RE = /^\[img:([^|\]]+)(?:\|(\d+))?(?:\|([^\]]+))?\]$/;   // [img:주소|폭|이름]
const isImg = (l) => IMG_RE.test(l.trim());
// [avatar:주소|폭|이름] — 인물 사진. 표지와 같은 방법으로 넣되 액자를 두르지 않는다(apply-institution-revisions.mjs 와 같은 표시).
const AVATAR_RE = /^\[avatar:(https?:\/\/[^|\]]+)\|(\d+)\|([^\]]+)\]$/;
const isAvatar = (l) => AVATAR_RE.test(l.trim());
// 본문 단락 전부를 인용구 안까지 문서 순서대로 읽는다. 자리표(placeholder) 글자는 뺀다.
const allParas = (page) => page.evaluate(() =>
  [...document.querySelectorAll('.se-component:not(.se-documentTitle) .se-text-paragraph')].map((p) => {
    const copy = p.cloneNode(true);
    copy.querySelectorAll('.se-placeholder').forEach((n) => n.remove());
    return copy.textContent.replace(/​/g, '').trim();
  }));
const IMGDIR = path.join(os.tmpdir(), 'naver-blog', 'img');

// 파일 이름이 그대로 대체 텍스트가 되므로 뜻이 통하는 이름을 붙인다.
/**
 * 이미지를 받아 올릴 파일로 만든다.
 *
 * 🔴 아바타는 배경을 지운 투명 이미지다. 그대로 올리면 네이버가 JPEG 로 바꾸며 투명한 자리를
 *    검정으로 채워 얼굴만 뜬 시커먼 그림이 된다. 블로그는 흰 바탕이므로 받아서 흰색으로 합친다.
 *    webp 도 네이버가 받지 않을 수 있어 함께 jpeg 로 바꾼다.
 */
async function download(url, name) {
  const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`이미지 내려받기 실패 ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 1000) throw new Error('이미지가 너무 작다');
  const safe = (name ?? '이미지').replace(/[\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40) || '이미지';

  const meta = await sharp(buf).metadata().catch(() => null);
  if (meta && (meta.hasAlpha || meta.format === 'webp')) {
    const f = path.join(IMGDIR, `${safe}-${Date.now().toString(36)}.jpg`);
    await sharp(buf).flatten({ background: '#ffffff' }).jpeg({ quality: 90 }).toFile(f);
    return f;
  }

  const ext = /png/i.test(res.headers.get('content-type') ?? '') ? 'png' : 'jpg';
  const f = path.join(IMGDIR, `${safe}-${Date.now().toString(36)}.${ext}`);
  fs.writeFileSync(f, buf); return f;
}

// 이미지 하나를 넣고 폭을 맞춘 뒤 가운데로 놓는다.
async function insertImage(page, cdp, url, width, name, prepared = null) {
  const stateWait = prepared?.waitForState === true;
  const file = prepared?.file ?? await download(url, name);
  const count = () => page.evaluate(() => document.querySelectorAll('.se-component.se-image').length);
  const before = await count();
  const btn = await page.evaluate(() => { const e = document.querySelector('.se-toolbar-item-image button, .se-toolbar-item-image'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  if (!btn) throw new Error('사진 단추를 찾지 못했다');
  cdp.__chooser = null;
  await page.mouse.click(btn.x, btn.y);
  for (let i = 0; i < 24 && !cdp.__chooser; i++) await wait(250);
  if (!cdp.__chooser) throw new Error('파일 선택창이 열리지 않았다');
  await cdp.send('DOM.setFileInputFiles', { files: [file], backendNodeId: cdp.__chooser.backendNodeId });
  if (stateWait) {
    await page.waitForFunction(before => { const nodes=[...document.querySelectorAll('.se-component.se-image')], image=nodes.at(-1)?.querySelector('img');return nodes.length===before+1&&image?.complete&&image.naturalWidth>1&&image.naturalHeight>1&&image.getBoundingClientRect().width>0; }, {timeout:45000}, before);
  } else {
    let ok = false;
    for (let k = 0; k < 30; k++) { await wait(1500); if ((await count()) > before) { ok = true; break; } }
    if (!ok) throw new Error('이미지가 삽입되지 않았다');
    await wait(1200);
  }

  // 방금 넣은 이미지를 골라 폭과 정렬을 맞춘다.
  const pos = await page.evaluate(() => { const cs = [...document.querySelectorAll('.se-component.se-image')]; const c = cs[cs.length - 1]; c.scrollIntoView({ block: 'center', behavior: 'instant' }); const i = c.querySelector('img') ?? c; const r = i.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.click(pos.x, pos.y);
  if(stateWait)await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(e=>e.offsetParent&&!e.disabled&&/크기 변경 열기/.test(e.getAttribute('aria-label')||e.textContent)),{timeout:5000});else await wait(900);
  const size = await page.evaluate(() => { const e = [...document.querySelectorAll('button')].find((x) => x.offsetParent && /크기 변경 열기/.test(x.getAttribute('aria-label') || x.textContent)); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  if (size) {
    await page.mouse.click(size.x, size.y);
    if(stateWait)await page.waitForFunction(()=>[...document.querySelectorAll('[class*=resizing-input] input, input[class*=resizing-input]')].some(e=>e.offsetParent&&!e.disabled),{timeout:5000});else await wait(900);
    const wi = await page.evaluate(() => {
      const input = [...document.querySelectorAll('[class*=resizing-input] input, input[class*=resizing-input]')].find(e => e.offsetParent && !e.disabled);
      if (!input) return null;
      const rect = input.getBoundingClientRect(), x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
      if (!rect.width || !rect.height || document.elementFromPoint(x, y) !== input) throw new Error('사진 폭 입력칸이 가려져 있다');
      return { x, y };
    });
    if (wi) {
      // ElementHandle.click의 IntersectionObserver 대기 대신 이미 보이는 입력칸을 실제 좌표로 누른다.
      await page.mouse.click(wi.x, wi.y, { clickCount: 3 }); await wait(200);
      if (!(await page.evaluate(() => document.activeElement?.matches('[class*=resizing-input] input, input[class*=resizing-input]')))) throw new Error('사진 폭 입력칸에 포커스가 없다');
      await page.keyboard.type(String(width), { delay: 40 }); await page.keyboard.press('Enter');
      if(stateWait)await page.waitForFunction(width=>Math.abs([...document.querySelectorAll('.se-component.se-image img')].at(-1).getBoundingClientRect().width-width)<=30,{timeout:5000},width);else await wait(1400);
      const got = await page.evaluate(() => { const cs = [...document.querySelectorAll('.se-component.se-image img')]; return Math.round(cs[cs.length - 1].getBoundingClientRect().width); });
      if (Math.abs(got - width) > 30) console.log(`  경고: 폭 ${got} (요청 ${width})`);
    }
  }
  /**
   * 🔴 이미지 정렬은 컴포넌트의 `se-l-*` 가 아니라 안쪽 `.se-section` 의
   *    `se-section-align-*` 이 쥔다. 컴포넌트는 늘 `se-l-default` 라 그것만 보면
   *    영영 「안 바뀐다」고 판정한다. 26.09.04에 여섯 장 모두 왼쪽으로 나갔다.
   *
   *    단추도 함정이다. 글자가 「가운데 정렬가운데 정렬」처럼 두 번 나오고, 클래스가
   *    `se-align-center` 인 단추의 글자는 「왼쪽 정렬」이다. 글자로 찾지 말고,
   *    돌려가며 바꾸는 단추(se-context-toolbar-cycle-toggle-button)를 가운데가 될
   *    때까지 누른다.
   */
  const alignNowImg = () => page.evaluate(() => {
    const cs = [...document.querySelectorAll('.se-component.se-image')];
    const sec = cs[cs.length - 1]?.querySelector('.se-section');
    return String(sec?.className ?? '').match(/se-section-align-(\w+)/)?.[1] ?? null;
  });
  for (let attempt = 0; attempt < 4; attempt++) {
    if ((await alignNowImg()) === 'center') break;
    // 🔴 좌표 클릭은 먹지 않는다. 이 툴바는 화면 맨 위에 떠 다른 것에 가린다.
    //    요소를 직접 눌러야 한다. 순환 단추가 둘이라 클래스가 se-align-center 인 쪽을 고른다.
    const hit = await page.evaluate(() => {
      const e = [...document.querySelectorAll('button.se-context-toolbar-cycle-toggle-button')]
        .find((x) => x.offsetParent && /se-align-center/.test(String(x.className)));
      if (!e) return false;
      e.click();
      return true;
    });
    if (!hit) {
      // 이미지가 골라져 있지 않으면 툴바가 없다. 다시 눌러 고른다.
      const again = await page.evaluate(() => {
        const cs = [...document.querySelectorAll('.se-component.se-image')];
        const c = cs[cs.length - 1];
        if (!c) return null;
        c.scrollIntoView({ block: 'center', behavior: 'instant' });
        const i = c.querySelector('img') ?? c;
        const r = i.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
      if (again) { await page.mouse.click(again.x, again.y); await wait(1200); }
      continue;
    }
    if(stateWait)await page.waitForFunction(()=>[...document.querySelectorAll('.se-component.se-image')].at(-1)?.querySelector('.se-section-align-center'),{timeout:5000});else await wait(1300);
  }
  if ((await alignNowImg()) !== 'center') throw new Error(`이미지를 가운데로 놓지 못했다(현재 ${await alignNowImg()})`);
  // 캐럿을 본문 끝으로 되돌린다.
  const back = await page.evaluate(() => { const ps = [...document.querySelectorAll('.se-component.se-text:not(.se-documentTitle) .se-text-paragraph')]; const q = ps[ps.length - 1]; if (!q) return null; q.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = q.getBoundingClientRect(); return { x: r.left + 20, y: r.top + r.height / 2 }; });
  if (back) { await page.mouse.click(back.x, back.y); await wait(400); }
  if (!prepared?.file) fs.unlinkSync(file);
  return page.$$eval('.se-component.se-image', cs => cs.at(-1)?.id);
}

/**
 * 사진에 액자를 두른다. 흰 배경 이미지가 흰 바탕에 묻히지 않게 경계를 준다.
 *
 * 사진 편집기를 열어 한 장에만 걸고 「모든 사진」을 누르면 그 글의 사진 전부에 퍼진다.
 * 액자는 `data-frame` 0~6 이고 5번은 「낡은 액자」(거친 검은 테두리와 흰 여백)다.
 */
async function applyPhotoFrame(page, frame = 5, { imageIds = null, imageId = null } = {}) {
  if (imageIds) {
    if (!imageIds.length || new Set(imageIds).size !== imageIds.length || imageIds.some(id => !/^SE-[\w-]+$/.test(id))) throw new Error('액자 적용 사진 ID가 비었거나 중복·오류다');
    for (const id of imageIds) if (!(await applyPhotoFrame(page, frame, { imageId: id }))) return false;
    return true;
  }
  const n = await page.evaluate(() => document.querySelectorAll('.se-component.se-image').length);
  if (!n) return false;

  /** 스크롤·패널 애니메이션이 끝나고 실제 클릭 가능한 위치가 안정됐을 때 누른다. */
  const hit = async (sel, label) => {
    await page.waitForFunction((q) => [...document.querySelectorAll(q)].some((x) => x.offsetParent), { timeout: 15000 }, sel)
      .catch(() => { throw new Error(`${label}이 나타나지 않았다`); });
    await page.evaluate((q) => {
      const b = [...document.querySelectorAll(q)].find((x) => x.offsetParent);
      b.scrollIntoView({ block: 'center', behavior: 'instant' });
    }, sel);
    let previous = null, stable = 0;
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      const pos = await page.evaluate((q) => {
        const b = [...document.querySelectorAll(q)].find((x) => x.offsetParent);
        if (!b || b.disabled || b.matches(':disabled')) return null;
        const r = b.getBoundingClientRect();
        if (!r.width || !r.height || getComputedStyle(b).visibility === 'hidden') return null;
        const x = r.left + r.width / 2, y = r.top + r.height / 2;
        const top = document.elementFromPoint(x, y);
        if (!top || (top !== b && !b.contains(top))) return null;
        return { x, y, width: r.width, height: r.height };
      }, sel);
      stable = pos && previous && ['x', 'y', 'width', 'height'].every((k) => Math.abs(pos[k] - previous[k]) < 0.5) ? stable + 1 : 0;
      if (pos && stable >= 3) { await page.mouse.click(pos.x, pos.y); return; }
      previous = pos;
      await wait(100);
    }
    throw new Error(`${label}의 클릭 위치가 안정되지 않았거나 다른 요소에 가려져 있다`);
  };

  await hit(imageId ? `.se-component.se-image[id="${imageId}"] img` : '.se-component.se-image img', imageId ? '선택한 책 표지' : '첫 사진');
  // 사진 선택 뒤 툴바가 나타나야 편집기를 연다. hit가 표시·위치 안정까지 확인한다.
  await hit('button[class*=se-image-edit-toolbar-button]', '사진 편집');
  await hit('button[class*=npe_btn_frame]', '액자 도구');

  /**
   * 🔴 「모든 사진」은 **액자를 골라 변화가 생겨야** 열린다. 패널은 언제 열든 0번(액자 없음)이
   *    선택된 채 시작하므로, 원하는 액자를 먼저 누르고 그 단추가 `disable` 을 벗었는지 본다.
   *    순서를 거꾸로 했더니 26.09.04에 인물 사진 한 장에만 걸리고 책 표지 다섯 장은 그대로 나갔다.
   *    같은 번호를 다시 누르면 「변화 없음」이라 잠긴 채이므로 다른 번호를 거쳐 돌아온다.
   */
  const allOpen = () => page.evaluate(() => {
    const b = [...document.querySelectorAll('button[class*=npe_all_normal_button]')].find((x) => x.offsetParent);
    return !!b && !b.disabled && !b.matches(':disabled') && !/disable/i.test(String(b.className));
  });
  const pickFrame = async (k) => {
    const selector = `button[class*=npe_btn_detail_frame][data-frame="${k}"]`;
    await hit(selector, `액자 ${k}번`);
    await page.waitForFunction((q) => [...document.querySelectorAll(q)].some((x) => x.offsetParent && x.classList.contains('on')), { timeout: 10000 }, selector)
      .catch(() => { throw new Error(`액자 ${k}번이 선택되지 않았다`); });
    await wait(2200);
  };

  await pickFrame(frame);
  if (!imageId) {
    if (!(await allOpen())) { await pickFrame(frame === 3 ? 2 : 3); await pickFrame(frame); }
    if (!(await allOpen())) throw new Error('「모든 사진」이 잠긴 채다 — 액자가 한 장에만 걸린다');
    await hit('button[class*=npe_all_normal_button]', '「모든 사진」');
    await wait(3500);
  }

  await hit('button.npe_btn_submit', '사진 편집 완료');
  await page.waitForFunction(() => ![...document.querySelectorAll('button[class*=npe_btn_frame], button.npe_btn_submit')].some((x) => x.offsetParent), { timeout: 20000 })
    .catch(() => { throw new Error('사진 편집기가 닫히지 않았다'); });
  return true;
}

// 원고 서식 표시. **굵게** · [c]가운데 정렬[/c] · [q]인용구[/q] · 한 줄 --- 은 구분선.
const strip = (l) => l.replace(/\*\*/g, '').replace(/^\[c\]/, '').replace(/\[\/c\]$/, '').replace(/^\[q\]/, '').replace(/\[\/q\]$/, '');
const isDivider = (l) => /^[━─—–-]{3,}$/.test(l.replace(/[s​]/g, ''));   // --- 와 ━━━ 둘 다 받는다
const isCenter = (l) => /^\[c\].*\[\/c\]$/.test(l.trim());
// [q]…[/q] — 인용구로 감싼다. 간결체 덩어리를 나레이터의 정중체와 눈으로 가른다.
const isQuote = (l) => /^\[q\].*\[\/q\]$/.test(l.trim());

async function insertDivider(page, {waitForState=false} = {}) {
  const before = await page.evaluate(() => document.querySelectorAll('.se-component.se-horizontalLine').length);
  const pos = await page.evaluate(() => { const e = document.querySelector('[class*=se-toolbar-item-insert-h] button, [class*=se-toolbar-item-insert-h]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  if (!pos) throw new Error('구분선 단추를 찾지 못했다');
  await page.mouse.click(pos.x, pos.y);if(waitForState)await page.waitForFunction(before=>document.querySelectorAll('.se-component.se-horizontalLine').length===before+1,{timeout:5000},before);else await wait(1200);
  const after = await page.evaluate(() => document.querySelectorAll('.se-component.se-horizontalLine').length);
  if (after <= before) throw new Error('구분선이 들어가지 않았다');
}

/**
 * 인용구 블록을 넣고 그 안에 글을 친다.
 *
 * 나레이터는 정중체, 인물 정리와 감상은 간결체다. 아무 표시 없이 맞붙으면 문체가 덜컹거린다.
 * 간결체 덩어리를 인용구로 감싸 눈으로 갈라 두면 전환이 자연스럽다.
 */
async function insertQuote(page, text) {
  await setAlign(page, 'left');
  const previousIds = await page.$$eval('.se-component.se-quotation', nodes => nodes.map(node => node.id));
  const pos = await page.evaluate(() => {
    const button = document.querySelector('.se-toolbar-item-insert-quotation button, .se-toolbar-item-insert-quotation');
    if (!button) return null;
    const rect = button.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  });
  if (!pos) throw new Error('인용구 버튼을 찾지 못했다');
  await page.mouse.click(pos.x, pos.y);
  await page.waitForFunction(ids => [...document.querySelectorAll('.se-component.se-quotation')].filter(node => !ids.includes(node.id)).length === 1, { timeout: 10000 }, previousIds);
  const quoteId = await page.$$eval('.se-component.se-quotation', (nodes, ids) => nodes.find(node => !ids.includes(node.id))?.id, previousIds);
  if (!quoteId) throw new Error('새 인용구 ID를 찾지 못했다');

  // 실제 SmartEditor에서 삽입 직후 나타나는 왼쪽 선 스타일을 고른다. 도구 막대가 안 뜨면 인용구를 눌러 다시 띄운다.
  const lined = () => page.$eval('#' + quoteId, node => node.classList.contains('se-l-quotation_line'));
  for (let attempt = 0; !(await lined()); attempt++) {
    try { await page.waitForSelector('.se-quotation-quotation_line-toolbar-button', { visible: true, timeout: 5000 }); break; }
    catch (error) {
      if (attempt >= 2) throw error;
      const edge = await page.$eval('#' + quoteId, node => { node.scrollIntoView({ block: 'center', behavior: 'instant' }); const rect = node.getBoundingClientRect(); return { x: rect.left + 2, y: rect.top + rect.height / 2 }; });
      await page.mouse.click(edge.x, edge.y); await wait(400);
    }
  }
  if (!(await lined())) {
  const stylePos = await page.evaluate(() => {
    const button = document.querySelector('.se-quotation-quotation_line-toolbar-button');
    button.scrollIntoView({ block: 'center', behavior: 'instant' });
    const rect = button.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  });
  await page.mouse.click(stylePos.x, stylePos.y);
  }
  // 정렬 클래스는 붙지 않는 경우가 있어 실제 계산된 정렬로 확인한다.
  await page.waitForFunction(id => {
    const quote = document.getElementById(id), paragraph = quote?.querySelector('.se-text-paragraph');
    return quote?.classList.contains('se-l-quotation_line') && !!paragraph && ['left', 'start'].includes(getComputedStyle(paragraph).textAlign);
  }, { timeout: 10000 }, quoteId);

  // 스타일 도구 막대가 선택을 가져가므로 본문 문단을 눌러 입력 위치를 되찾는다. 줄바꿈은 Enter로만 문단이 나뉜다.
  const body = await page.$eval('#' + quoteId, node => {
    const paragraph = [...node.querySelectorAll('.se-text-paragraph')].find(p => !p.closest('[class*=cite]'));
    paragraph.scrollIntoView({ block: 'center', behavior: 'instant' });
    const rect = paragraph.getBoundingClientRect();
    return { x: rect.left + 4, y: rect.top + rect.height / 2 };
  });
  await page.mouse.click(body.x, body.y); await wait(200);
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  for (const [k, line] of lines.entries()) { if (k) await page.keyboard.press('Enter'); await page.keyboard.sendCharacter(line); await wait(80); }
  await wait(500);
  const got = await page.evaluate(id => [...document.getElementById(id).querySelectorAll('.se-text-paragraph')].map(paragraph => {
    const clone = paragraph.cloneNode(true);
    clone.querySelectorAll('.se-placeholder').forEach(node => node.remove());
    return clone.textContent.replace(/\u200b/g, '').trim();
  }).filter(Boolean), quoteId);
  if (JSON.stringify(got) !== JSON.stringify(lines)) throw new Error('인용구 입력 원문이 맞지 않는다: ' + JSON.stringify(got).slice(0, 300));

  // 편집기가 인용구 뒤에 빈 문단을 이미 만들었으면 그 문단으로 옮긴다. 없을 때만 본문 추가 버튼은 새 일반 문단을 만든다.
  const trailing = await page.evaluate(id => {
    const next = document.getElementById(id).nextElementSibling;
    const paragraph = next?.classList.contains('se-text') ? next.querySelector('.se-text-paragraph') : null;
    const clone = paragraph?.cloneNode(true);
    clone?.querySelectorAll('.se-placeholder').forEach(node => node.remove());
    if (!clone || clone.textContent.replace(/[​\s]/g, '')) return null;
    paragraph.scrollIntoView({ block: 'center', behavior: 'instant' });
    const rect = paragraph.getBoundingClientRect();
    return { x: rect.left + 4, y: rect.top + rect.height / 2 };
  }, quoteId);
  if (trailing) { await page.mouse.click(trailing.x, trailing.y); await wait(200); return; }
  const previousTextIds = await page.$$eval('.se-component.se-text:not(.se-documentTitle)', nodes => nodes.map(node => node.id));
  const addPos = await page.evaluate(() => {
    const button = document.querySelector('.se-canvas-bottom-button');
    if (!button) return null;
    button.scrollIntoView({ block: 'center', behavior: 'instant' });
    const rect = button.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : null;
  });
  if (!addPos) throw new Error('인용구 뒤 본문 추가 버튼을 찾지 못했다');
  await page.mouse.click(addPos.x, addPos.y);
  await page.waitForFunction((id, ids) => {
    const quote = document.getElementById(id);
    return [...document.querySelectorAll('.se-component.se-text:not(.se-documentTitle)')].some(node => {
      if (ids.includes(node.id) || !(quote.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING)) return false;
      return [...node.querySelectorAll('.se-text-paragraph')].some(paragraph => {
        const clone = paragraph.cloneNode(true);
        clone.querySelectorAll('.se-placeholder').forEach(placeholder => placeholder.remove());
        return !clone.textContent.replace(/\u200b/g, '').trim();
      });
    });
  }, { timeout: 10000 }, quoteId, previousTextIds);
}

// 툴바의 정렬 드롭다운 단추는 현재 정렬을 클래스로 드러낸다(se-align-center-toolbar-button).
// 그것을 읽어 원하는 정렬과 다를 때만 바꾼다. 변수로 기억하면 이미지·구분선 삽입 뒤 어긋난다.
const alignNow = (page) => page.evaluate(() => {
  const e = document.querySelector('.se-toolbar-item-align .se-property-toolbar-drop-down-button');
  return e ? (String(e.className).match(/se-align-(\w+)-toolbar-button/)?.[1] ?? null) : null;
});

// 🔴 정렬은 다음 단락으로 이어진다. 가운데 정렬한 뒤 되돌리지 않으면 본문 전체가 가운데로 간다.
async function setAlign(page, want) {
  if ((await alignNow(page)) === want) return;
  const label = want === 'center' ? '가운데 정렬' : '왼쪽 정렬';
  // 인용구·이미지 안에 캐럿이 있으면 글자 서식 툴바가 통째로 사라진다. 본문 단락으로 나온 뒤 잡는다.
  let t = null;
  for (let i = 0; i < 8 && !t; i++) {
    t = await page.evaluate(() => { const e = document.querySelector('.se-toolbar-item-align .se-property-toolbar-drop-down-button'); if (!e || !e.offsetParent) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    if (t) break;
    const moved = await page.evaluate(() => {
      const ps = [...document.querySelectorAll('.se-component.se-text:not(.se-documentTitle)')].filter((c) => !c.closest('.se-quotation'));
      const last = ps.pop()?.querySelector('.se-text-paragraph');
      if (!last) return false;
      last.scrollIntoView({ block: 'center', behavior: 'instant' });
      const r = last.getBoundingClientRect();
      const ev = { x: r.left + 20, y: r.top + r.height / 2 };
      window.__alignClick = ev;
      return true;
    });
    if (moved) {
      const p = await page.evaluate(() => window.__alignClick);
      await page.mouse.click(p.x, p.y);
    }
    await wait(500);
  }
  if (!t) throw new Error('정렬 단추를 찾지 못했다');
  await page.mouse.click(t.x, t.y); await wait(900);
  // 항목 글자는 「가운데 정렬선택됨」처럼 상태 라벨이 붙는다. 완전일치로 찾으면 빗나간다.
  const c = await page.evaluate((lab) => { const e = [...document.querySelectorAll('button')].find((x) => x.offsetParent && (x.textContent || '').trim().startsWith(lab)); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, label);
  if (!c) throw new Error(`${label} 항목을 찾지 못했다`);
  await page.mouse.click(c.x, c.y); await wait(800);
  if ((await alignNow(page)) !== want) throw new Error(`${label}이 적용되지 않았다`);
}

// 굵게 구간을 지키며 한 줄을 친다.
async function typeSegments(page, line) {
  const parts = line.replace(/^\[c\]/, '').replace(/\[\/c\]$/, '').split('**');
  for (let i = 0; i < parts.length; i++) {
    const seg = parts[i], bold = i % 2 === 1;
    if (!seg) continue;
    if (bold) { await page.keyboard.down('Control'); await page.keyboard.press('KeyB'); await page.keyboard.up('Control'); await wait(150); }
    for (let j = 0; j < seg.length; j += 60) { await page.keyboard.sendCharacter(seg.slice(j, j + 60)); await wait(60); }
    if (bold) { await page.keyboard.down('Control'); await page.keyboard.press('KeyB'); await page.keyboard.up('Control'); await wait(150); }
  }
}

// 지금 캐럿이 놓인 단락의 글자(마지막 본문 단락)
const lastPara = (page) => page.evaluate(() => {
  const ps = [...document.querySelectorAll('.se-component.se-text')].filter((c) => !c.classList.contains('se-documentTitle'))
    .flatMap((c) => [...c.querySelectorAll('.se-text-paragraph')]);
  return ps.length ? ps[ps.length - 1].textContent.replace(/​/g, '').trim() : null;
});

// 한 줄을 친다. 긴 줄은 나눠 치고, 결과가 다르면 지우고 다시 친다.
async function typeLine(page, line) {
  const before = (await bodyParas(page)).length;
  await setAlign(page, isCenter(line) ? 'center' : 'left');   // 치기 전에 정렬을 정한다
  for (let attempt = 0; attempt < 3; attempt++) {
    if (line) {
      await typeSegments(page, line);
      await wait(500);
      const got = await lastPara(page);
      if (got !== strip(line)) {                       // 누락·자동 분리가 났다. 그 단락을 비우고 다시 친다.
        if (attempt === 2) throw new Error(`줄 입력 실패: ${JSON.stringify((got ?? '').slice(0, 40))} ≠ ${JSON.stringify(strip(line).slice(0, 40))}`);
        const extra = (await bodyParas(page)).length - before;
        for (let k = 0; k < extra; k++) { for (let z = 0; z < 400; z++) { if ((await lastPara(page)) === '') break; await page.keyboard.press('Backspace'); await wait(15); } await page.keyboard.press('Backspace'); await wait(60); }
        for (let z = 0; z < 400 && (await lastPara(page)) !== ''; z++) { await page.keyboard.press('Backspace'); await wait(15); }
        continue;
      }
    }
    break;
  }
  await page.keyboard.press('Enter'); await wait(line.includes('http') ? 1800 : 300);
  for (let k = 0; k < 2 && (await bodyParas(page)).length <= before; k++) { await page.keyboard.press('Enter'); await wait(700); }
}

async function selectCategory(page, name) {
  const norm = (t) => t.replace(/하위 카테고리/g, '').trim();
  const opened = () => page.evaluate(() => [...document.querySelectorAll('[class*=option_category] li')].filter((e) => e.offsetParent).length > 0);
  if (!(await opened())) { await (await page.$('[class*=option_category] [class*=selectbox_button]')).click(); await wait(700); }
  if (!(await opened())) return false;
  const pos = await page.evaluate((n) => {
    const li = [...document.querySelectorAll('[class*=option_category] li')].find((e) => e.textContent.replace(/하위 카테고리/g, '').trim() === n);
    if (!li) return null; li.scrollIntoView({ block: 'center' });
    const el = li.querySelector('label') ?? li; const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, name);
  if (!pos) return false;
  await wait(300);
  const pos2 = await page.evaluate((n) => { const li = [...document.querySelectorAll('[class*=option_category] li')].find((e) => e.textContent.replace(/하위 카테고리/g, '').trim() === n); const r = (li.querySelector('label') ?? li).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, name);
  await page.mouse.click(pos2.x, pos2.y); await wait(600);
  const now = await page.evaluate(() => document.querySelector('[class*=option_category] [class*=selectbox_button]')?.textContent ?? '');
  return norm(now) === name;
}

// 발행 전 자체 점검. 하나라도 걸리면 그 글은 올리지 않는다.
async function preflight(d) {
  if(d.format==='unified')return ['통합 양식은 publish-unified-new.mjs 또는 apply-unified-article.mjs로 처리한다'];
  const bad = [];
  const body = d.body ?? '';
  if (!d.title || d.title.length < 8) bad.push('제목이 너무 짧다');
  if (d.title && d.title.length > 90) bad.push(`제목이 너무 길다(${d.title.length}자)`);
  if (!Array.isArray(d.tags) || d.tags.length < 3) bad.push('태그가 3개 미만');
  if (!d.category) bad.push('카테고리 없음');

  // 이미 블로그에 있는 인물인지
  if (d.kind === 'celeb') {
    const slug = d.target.split('/').pop();
    const dup = posts.find((p) => p.kind === 'celeb' && p.slug === slug && ['ok', 'manual'].includes(p.link));
    if (dup) bad.push(`이미 블로그에 있는 인물: ${dup.logNo} ${(dup.title ?? '').slice(0, 30)}`);
  }
  // 같은 대상으로 이미 올린 글
  if (posts.some((p) => p.url && p.url.endsWith(d.target) && p.link === 'ok')) bad.push('같은 대상 글이 이미 있다');

  // 우리 사이트 링크가 살아 있는지
  const links = [...new Set((body.match(/https:\/\/feelandnote\.com\/[^\s)\]]+/g) ?? []))];
  if (links.length === 0) bad.push('사이트 링크가 없다');
  for (const u of links.slice(0, 4)) {
    try { const r = await fetch(u, { method: 'HEAD', headers: { 'user-agent': 'Mozilla/5.0' } }); if (!r.ok) bad.push(`죽은 링크 ${r.status}: ${u.slice(-40)}`); }
    catch { bad.push(`링크 확인 실패: ${u.slice(-40)}`); }
  }
  // 이미지 표시 검사
  for (const ln of body.split('\n')) {
    const m = ln.trim().match(IMG_RE);
    if (!m) continue;
    if (!/^https?:\/\//.test(m[1])) bad.push('이미지 주소가 이상하다');
    const w = Number(m[2] ?? 0);
    if (w && (w < 80 || w > 700)) bad.push(`이미지 폭이 범위 밖(${w})`);
    const name = (m[3] ?? '').trim();
    if (!name) bad.push('이미지 이름이 없다(대체 텍스트가 임시 파일명이 된다)');
    else if (/^[a-z0-9\-_.]+$/i.test(name)) bad.push(`이미지 이름이 기계 이름이다: ${name}`);
  }
  // 서식 표시가 짝이 맞는지
  for (const ln of body.split('\n')) {
    if ((ln.match(/\*\*/g) ?? []).length % 2 !== 0) bad.push(`굵게 표시 짝이 안 맞는다: ${ln.slice(0, 30)}`);
    if (ln.includes('[c]') !== ln.includes('[/c]')) bad.push(`가운데 정렬 표시 짝이 안 맞는다: ${ln.slice(0, 30)}`);
  }
  return bad;
}

// 발행 패널에서 예약 시간을 설정한다. 날짜 칸은 readonly 라 jQuery 달력에서 고른다.
async function setSchedule(page, when) {
  const pos = await page.evaluate(() => { const l = [...document.querySelectorAll('[class*=option_time] label')].find((e) => e.textContent.trim() === '예약'); if (!l) return null; const r = l.getBoundingClientRect(); return { x: r.left + 10, y: r.top + r.height / 2 }; });
  if (!pos) throw new Error('예약 라디오를 찾지 못했다');
  if (!await page.$('input[class*=input_date]')) {
    await page.mouse.click(pos.x, pos.y); await wait(900);
  }
  if (!await page.$('input[class*=input_date]')) {
    await page.evaluate(() => { const l = [...document.querySelectorAll('[class*=option_time] label')].find((e) => e.textContent.trim() === '예약'); l?.click(); });
    await wait(900);
  }

  const y = when.getFullYear(), mo = when.getMonth() + 1, day = when.getDate();
  const hh = String(when.getHours()).padStart(2, '0'), mm = String(when.getMinutes()).padStart(2, '0');
  const ymd = `${y}. ${String(mo).padStart(2, '0')}. ${String(day).padStart(2, '0')}`;

  const dateInput = await page.waitForSelector('input[class*=input_date]', { timeout: 10000 });
  await dateInput.click(); await wait(900);
  const header = () => page.evaluate(() => document.querySelector('.ui-datepicker-title, .ui-datepicker-header')?.textContent.match(/(\d{4})년\s*(\d{1,2})월/)?.slice(1, 3).map(Number) ?? null);
  for (let i = 0; i < 24; i++) {
    const h = await header(); if (!h) throw new Error('달력을 찾지 못했다');
    if (h[0] === y && h[1] === mo) break;
    const back = h[0] * 12 + h[1] > y * 12 + mo;
    const ok = await page.evaluate((prev) => { const b = [...document.querySelectorAll('.ui-datepicker a, .ui-datepicker button')].find((e) => (e.getAttribute('aria-label') || e.textContent).trim() === (prev ? '이전 달' : '다음 달')); if (!b) return false; b.click(); return true; }, back);
    if (!ok) throw new Error('달력 이동 단추를 찾지 못했다');
    await wait(500);
  }
  const picked = await page.evaluate((d) => {
    const cell = [...document.querySelectorAll('.ui-datepicker td')].find((td) => !td.classList.contains('ui-state-disabled') && td.textContent.trim() === String(d));
    const btn = cell?.querySelector('button, a') ?? cell;
    if (!btn) return false; btn.click(); return true;
  }, day);
  if (!picked) throw new Error(`달력에서 ${mo}/${day} 를 고르지 못했다(지난 날짜일 수 있다)`);
  await wait(700);

  await page.select('select[class*=hour_option]', hh); await wait(300);
  await page.select('select[class*=minute_option]', mm); await wait(300);
  const now = await page.evaluate(() => ({
    date: document.querySelector('input[class*=input_date]')?.value.trim(),
    h: document.querySelector('select[class*=hour_option]')?.value,
    m: document.querySelector('select[class*=minute_option]')?.value,
    pre: [...document.querySelectorAll('[class*=option_time] input[type=radio]')].find((r) => r.checked)?.value }));
  if (now.pre !== 'pre') throw new Error('예약이 선택되지 않았다');
  if (now.h !== hh || now.m !== mm) throw new Error(`시각 불일치 ${now.h}:${now.m} ≠ ${hh}:${mm}`);
  if (now.date.replace(/\s/g, '') !== ymd.replace(/\s/g, '')) throw new Error(`날짜 불일치 ${now.date} ≠ ${ymd}`);
  return `${now.date} ${hh}:${mm}`;
}


/**
 * 발행 패널에서 검색 허용·블로그/카페 공유(링크 허용)·외부 공유를 켠다.
 * 새 글의 기본값은 공유가 꺼져 있어 assertPublishOptions 에 걸린다(26.09.18 실측: 외부 공유 비허용).
 * 켜는 법은 repair-search.mjs 와 같다. 켠 뒤의 확인은 assertPublishOptions 가 맡는다.
 */
async function enableSharing(page) {
  const checked = (id) => page.evaluate((i) => { const e = document.getElementById(i); return e ? { checked: e.checked, disabled: e.disabled } : null; }, id);
  for (const id of ["publish-option-search", "publish-option-scrap", "publish-option-outside"]) {
    const st = await checked(id);
    if (!st) throw new Error(`발행 옵션을 찾지 못했다: ${id}`);
    if (st.disabled) throw new Error(`발행 옵션이 비활성이다: ${id}`);
    if (!st.checked) { await page.click(`label[for="${id}"]`); await wait(400); }
    if (!(await checked(id))?.checked) throw new Error(`발행 옵션을 켜지 못했다: ${id}`);
  }
  const mode = () => page.evaluate(() => document.querySelector("#publish-option-scrap")?.closest("li")?.querySelector("a")?.textContent.replace(/\s/g, "") ?? null);
  if ((await mode()) !== "링크허용") {
    const anchor = await page.evaluateHandle(() => document.querySelector("#publish-option-scrap")?.closest("li")?.querySelector("a"));
    if (!anchor.asElement()) throw new Error("공유 방식을 선택할 수 없다");
    await anchor.asElement().click(); await wait(400);
    await page.waitForSelector(`label[for="publish-option-allow-link"]`, { visible: true, timeout: 5000 });
    await page.click(`label[for="publish-option-allow-link"]`); await wait(400);
    if (await page.$("#publish-option-allow-link")) await anchor.asElement().click();
    await anchor.dispose();
    await page.waitForSelector("#publish-option-allow-link", { hidden: true, timeout: 5000 }).catch(() => {});
    const m2 = await mode(); if (m2 !== "링크허용") throw new Error(`링크 공유 방식이 선택되지 않았다(현재: ${m2})`);
  }
}

async function addTags(page, tags) {
  const input = await page.$('input[class*=tag_input]');
  await input.click(); await wait(200);
  for (const t of tags) { await page.keyboard.type(t.replace(/^#/, ''), { delay: 8 }); await page.keyboard.press('Enter'); await wait(250); }
  return page.evaluate(() => [...document.querySelectorAll('[class*=option_tag] [class*=tag]')].map((e) => e.textContent.trim()).filter((t) => t.startsWith('#')).length);
}

export async function main() {
fs.mkdirSync(SC, { recursive: true });
fs.mkdirSync(IMGDIR, { recursive: true });
drafts = JSON.parse(fs.readFileSync(DRAFTS, 'utf8'));
posts = fs.existsSync(POSTS) ? JSON.parse(fs.readFileSync(POSTS, 'utf8')) : [];
const { browser, launched } = await getBrowser({ protocolTimeout: 300000 });
const page = await getNaverPage(browser);
page.on('dialog', (d) => { d.accept().catch(() => {}); });
const cdp = await page.createCDPSession();
await cdp.send('DOM.enable'); await cdp.send('Page.enable');
cdp.on('Page.fileChooserOpened', (e) => { cdp.__chooser = e; });
await cdp.send('Page.setInterceptFileChooserDialog', { enabled: true });
/**
 * 이미 올라간 글의 **사진에 액자만 두르고 나온다**(`--frame-only [logNo…]`).
 *
 * 본문은 한 글자도 건드리지 않는다. 글을 열고, 첫 사진을 골라 사진 편집기에서 액자를 「모든 사진」에
 * 퍼뜨리고, 수정 발행하고 나간다. 액자 하나 때문에 며칠 다듬은 본문을 다시 쓰지 마라.
 */
const frameOnly = args.includes('--frame-only');
if (frameOnly) {
  const ids = args.filter((a) => !a.startsWith('--'));
  const editor = createExistingEditor(page);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // 저장·이동에 필요한 beforeunload만 수락하고, 예상하지 못한 확인창은 거부한다.
  page.removeAllListeners('dialog');
  page.on('dialog', (dialog) => {
    if (dialog.type() === 'beforeunload') dialog.accept().catch(() => {});
    else { console.log(`예상하지 못한 대화상자: ${dialog.message()}`); dialog.dismiss().catch(() => {}); }
  });
  let ok = 0, fail = 0;
  let current = '';
  try {
    if (ids.some(id => !/^\d{9,}$/.test(id))) throw new Error('글 번호 형식 오류');
    if (new Set(ids).size !== ids.length) throw new Error('대상 글 번호 중복');
    const selected = ids.length ? ids.map(id => {
      const matches = drafts.filter(d => String(d.logNo) === id);
      if (matches.length !== 1) throw new Error(`초안에서 글 번호를 하나로 찾지 못했다: ${id}`);
      return matches[0];
    }) : drafts.filter(d => d.logNo);
    const excluded = ['private', 'deleted', 'to-delete', 'replaced', 'skip'];
    const targets = selected.filter(d => {
      const post = posts.find(p => String(p.logNo) === String(d.logNo));
      if ([d.link, d.status, post?.link, post?.status].some(value => excluded.includes(value))) {
        if (ids.length) throw new Error(`액자 적용에서 제외된 글이다: ${d.logNo}`);
        return false;
      }
      if (d.framed) { console.log(`건너뜀 ${d.logNo} — 이미 액자를 적용했다`); return false; }
      return true;
    });
    if (new Set(targets.map(d => String(d.logNo))).size !== targets.length) throw new Error('초안의 글 번호 중복');
    console.log(`액자 대상 ${targets.length}편`);
    for (const d of targets) {
      current = `${d.logNo} ${d.title}`;
      const target = { ...d, ...posts.find(p => String(p.logNo) === String(d.logNo)), body: d.body };
      await ensureVisible(page);
      const initial = await editor.openTarget(target);
      if (!initial.content.images) { console.log(`대상 없음 ${d.logNo} — 사진 0장`); continue; }
      await assertPublishOptions(page);
      const originalSizes = await editor.imageSizes(initial.content.images);
      const expectedSizes = originalSizes.map(([width, height]) => [width + 40, height + 40]);
      await editor.click('button[class*=publish_fold_btn]');
      await page.waitForSelector('button[class*=confirm_btn]', { hidden: true, timeout: 10000 });
      if (!(await applyPhotoFrame(page))) throw new Error('액자를 적용할 사진이 없다');
      if (!same(await editor.imageSizes(initial.content.images, expectedSizes), expectedSizes)) throw new Error('모든 사진에 액자가 적용되지 않았다 — 저장하지 않는다');
      if (!same(await editor.content(), initial.content)) throw new Error('액자 적용 후 제목·본문·사진 수·구분선이 바뀌었다 — 저장하지 않는다');

      await editor.click('button[class*=publish_btn]');
      await page.waitForSelector('#publish-option-search', { timeout: 10000 });
      if (!same(await editor.settings(), initial.state)) throw new Error('발행 설정이나 예약 시각이 바뀌었다 — 저장하지 않는다');
      await assertPublishOptions(page);
      await editor.click('button[class*=confirm_btn]');
      await page.waitForFunction(id => location.href.includes(`logNo=${id}`) && location.href.includes('isAfterUpdateOnly=true'), { timeout: 30000 }, String(d.logNo));

      const verified = await editor.openTarget(target);
      await assertPublishOptions(page);
      if (!same(verified.content, initial.content)) throw new Error('저장 후 제목·본문·사진 수·구분선이 바뀌었다');
      if (!same(verified.state, initial.state)) throw new Error('저장 후 발행 설정이나 예약 시각이 바뀌었다');
      if (!same(verified.reservation, initial.reservation)) throw new Error('저장 후 예약 목록이나 예약 시각이 바뀌었다');
      if (!same(await editor.imageSizes(initial.content.images, expectedSizes), expectedSizes)) throw new Error('저장 후 사진의 액자 크기가 유지되지 않았다');
      d.framed = true;
      saveAll();
      ok++;
      console.log(`OK ${current} — 액자 저장·재열기 확인`);
    }
  } catch (e) {
    fail++;
    console.log(`실패 ${current}: ${String(e).split(String.fromCharCode(10))[0].slice(0, 160)}`);
  }
  console.log(`
액자 완료 — 성공 ${ok} / 실패 ${fail}`);
  if (launched) await browser.close(); else await browser.disconnect();
  process.exit(fail ? 1 : 0);
}

/**
 * 이미 올라간 글의 본문만 초안대로 다시 쓴다(`--rewrite <logNo…>`).
 *
 * 단락을 하나씩 손보다 감상이 사라지거나 두 번 들어가는 사고가 났다. 통째로 갈아 끼우면
 * 중복·유실·깨진 글자·낡은 이미지가 한 번에 정리된다. 제목·카테고리·예약 시각은 건드리지 않는다.
 */
const rewriteIds = args.includes('--rewrite') ? args.filter((a) => /^\d{9,}$/.test(a)) : [];
if (rewriteIds.length) {
  const cdpR = cdp;
  let ok = 0, fail = 0;
  for (const logNo of rewriteIds) {
    const d = drafts.find((x) => String(x.logNo) === String(logNo));
    if (!d) { console.log(`건너뜀 ${logNo} — 초안에 없다`); continue; }
    const slug = (d.target || '').replace('/celeb/', '');
    try {
      await ensureVisible(page);
      await page.goto(`https://blog.naver.com/PostUpdateForm.naver?blogId=dmx777&logNo=${logNo}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForSelector('.se-component.se-text .se-text-paragraph', { timeout: 40000 });
      await wait(4500);

      // 본문을 통째로 비운다 — 제목 칸은 건드리지 않는다.
      await page.evaluate(() => {
        const first = [...document.querySelectorAll('.se-component.se-text')].find((c) => !c.classList.contains('se-documentTitle'));
        const p = first?.querySelector('.se-text-paragraph');
        if (!p) return;
        const r = document.createRange(); r.selectNodeContents(p); r.collapse(true);
        const s = getSelection(); s.removeAllRanges(); s.addRange(r);
      });
      await wait(400);
      await page.keyboard.down('Control'); await page.keyboard.press('KeyA'); await page.keyboard.up('Control');
      await wait(400);
      // 전체 선택 뒤 지워도 마지막 단락에 글자가 남을 수 있다. 빈 줄만 남을 때까지 지운다.
      // 다 비우면 편집기가 자리표시 문구를 보여 준다. 그것은 글이 아니다.
      const PLACEHOLDER = /글감과 함께|나의 일상을 기록/;
      const realLines = async () => (await bodyParas(page)).filter((t) => t && !PLACEHOLDER.test(t));
      for (let z = 0; z < 400; z++) {
        if (!(await realLines()).length) break;
        await page.keyboard.press('Backspace'); await wait(60);
      }
      await wait(800);
      const leftover = await realLines();
      if (leftover.length) throw new Error(`본문이 비워지지 않았다(${leftover.length}줄 남음: ${leftover[0].slice(0, 30)})`);

      // 초안대로 다시 쓴다
      for (const ln of d.body.split('\n')) {
        if (isDivider(ln)) { await insertDivider(page); continue; }
      if (isQuote(ln)) { await insertQuote(page, strip(ln).trim()); continue; }
        if (isQuote(ln)) { await insertQuote(page, strip(ln).trim()); continue; }
        const im = ln.trim().match(IMG_RE);
        if (im) { await insertImage(page, cdpR, im[1], Number(im[2] ?? 400), im[3]); continue; }
        await typeLine(page, ln);
      }
      await wait(800);
      const got = (await bodyParas(page)).filter(Boolean);
      const want = d.body.split('\n').filter((l) => l && !isDivider(l) && !isImg(l)).map(strip);
      if (got.length !== want.length || !got.every((g, i) => g === want[i])) {
        throw new Error(`본문 불일치(${got.length} ≠ ${want.length})`);
      }

      await applyPhotoFrame(page);   // 사진에 액자를 두른다

      await (await page.$('button[class*=publish_btn]')).click(); await wait(1500);
      await assertNoReviewGaps(page);
      const cb = await page.$('button[class*=confirm_btn]'); const box = await cb.boundingBox();
      await assertPublishOptions(page);
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await wait(7000);
      const okPos = await page.evaluate(() => {
        const b = [...document.querySelectorAll('.se-popup button')].find((x) => x.textContent.trim() === '확인');
        if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
      if (okPos) { await page.mouse.click(okPos.x, okPos.y); await wait(4000); }
      d.rewrittenAt = new Date().toISOString();
      d.framed = true;   // 액자를 둘렀다. 다시 두르면 겹치니 이 표시를 보고 건너뛴다.
      saveAll();
      ok++;
      console.log(`OK ${slug} — 본문 다시 씀`);
    } catch (e) {
      fail++;
      console.log(`실패 ${slug}: ${String(e).split('\n')[0].slice(0, 180)}`);
      break; // 본문 수정도 첫 오류에서 멈춘다.
    }
  }
  console.log(`\n다시 쓰기 완료 — 성공 ${ok} / 실패 ${fail}`);
  if (launched) await browser.close(); else browser.disconnect();
  process.exit(fail ? 1 : 0);
}

let n = 0;
const pending = drafts.filter((d) => d.status === 'draft' || d.status === 'republish').filter((d) => !onlyTarget || d.target === onlyTarget);
let occupied = [];
if (scheduling && pending.length && limit > 0) {
  const editor = createExistingEditor(page);
  await editor.blankEditor();
  if (await page.$('button[class*=reserve_btn]')) {
    await editor.click('button[class*=reserve_btn]');
    const count = await page.$eval('button[class*=reserve_btn]', button => Number(button.textContent.match(/(\d+)\s*건/)?.[1] ?? NaN));
    if (count !== 0) {
      await page.waitForSelector('button[class*=article_button]', { timeout: 15000 });
      occupied = await page.$$eval('button[class*=article_button]', buttons => buttons.map(button => button.innerText.trim().split('\n').at(-1)));
    }
    await editor.click('button[class*=close_button]');
  }
  occupied.push(...posts.filter(post => post.scheduledAt && !['deleted', 'to-delete', 'private', 'replaced', 'skip'].includes(post.link)).map(post => post.scheduledAt));
}
const slotList = scheduling ? buildReservationSlots({ count: Math.min(limit, pending.length), start: startDay, time: atTime, occupied, dows }) : [];
if (scheduling) console.log('예약 슬롯:', slotList.map((x) => `${x.getMonth() + 1}/${x.getDate()}`).join(' '), atTime);

for (const d of drafts) {
  let schedText = '';
  if (n >= limit) break;
  if (d.status !== 'draft' && d.status !== 'republish') continue;
  if (onlyTarget && d.target !== onlyTarget) continue;
  try {
    const bad = await preflight(d);
    if (bad.length) { console.log('점검 실패', d.title.slice(0, 34)); for (const x of bad) console.log('   -', x); d.status = 'blocked'; d.blocked = bad; saveAll(); continue; }
    await ensureVisible(page);
    await page.goto('https://blog.naver.com/dmx777/postwrite', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.se-documentTitle .se-text-paragraph', { timeout: 30000 }); await wait(4000);
    await dismissResume(page);

    // 제목
    const t = await page.evaluate(() => { const r = document.querySelector('.se-documentTitle .se-text-paragraph').getBoundingClientRect(); return { x: r.left + 20, y: r.top + r.height / 2 }; });
    await page.mouse.click(t.x, t.y); await wait(300);
    await typeTitle(page, d.title);

    // 본문
    const b = await page.evaluate(() => { const p = [...document.querySelectorAll('.se-component.se-text')].find((c) => !c.classList.contains('se-documentTitle')).querySelector('.se-text-paragraph'); const r = p.getBoundingClientRect(); return { x: r.left + 20, y: r.top + r.height / 2 }; });
    await page.mouse.click(b.x, b.y); await wait(300);
    const lines = d.body.split('\n');
    const coverIds = [];   // 액자를 두를 책 표지. 인물 사진([avatar:])은 두르지 않는다.
    for (const ln of lines) {
      if (isDivider(ln)) { await insertDivider(page); continue; }
      if (isQuote(ln)) { await insertQuote(page, strip(ln).trim()); continue; }
      const av = ln.trim().match(AVATAR_RE);
      if (av) { await insertImage(page, cdp, av[1], Number(av[2]), av[3]); continue; }
      const im = ln.trim().match(IMG_RE);
      if (im) { coverIds.push(await insertImage(page, cdp, im[1], Number(im[2] ?? 400), im[3])); continue; }
      await typeLine(page, ln);
    }
    await wait(800);
    // 인용구 안의 단락도 본문 순서에 들어 있으므로 인용구까지 포함해 읽어 대조한다.
    const got = (await allParas(page)).filter(Boolean);
    const want = lines.filter((l) => l && !isDivider(l) && !isImg(l) && !isAvatar(l)).map(strip);
    const same = got.length === want.length && got.every((g, i) => g === want[i]);
    if (!same) throw new Error('본문 불일치: ' + JSON.stringify({ got: got.slice(0, 3).map((x) => x.slice(0, 40)), want: want.slice(0, 3).map((x) => x.slice(0, 40)), gl: got.length, wl: want.length, firstDiff: got.findIndex((g, i) => g !== want[i]) }));
    if (coverIds.length && !(await applyPhotoFrame(page, 5, { imageIds: coverIds }))) throw new Error('책 표지에 액자를 두르지 못했다');

    // 발행 패널
    await (await page.$('button[class*=publish_btn]')).click(); await wait(1500);
    if (!(await selectCategory(page, d.category))) throw new Error('카테고리 선택 실패: ' + d.category);
    const tagCount = await addTags(page, d.tags);
    await enableSharing(page);   // 검색·링크 공유·외부 공유를 켠다. 확인은 assertPublishOptions 가 한다.
    if (scheduling) { const when = slotList[n]; if (!when) throw new Error('예약 슬롯 부족'); schedText = await setSchedule(page, when); }
    if (dry) {
      await assertPublishOptions(page);
      await page.screenshot({ path: `${SC}/nb-newpost-dry.png` });
      console.log('DRY-OK', d.title, '| 카테고리', d.category, '| 태그', tagCount, '| 단락', got.length, schedText ? '| 예약 ' + schedText : '');
      break;
    }
    await assertNoReviewGaps(page);
    const cb = await page.$('button[class*=confirm_btn]'); const box = await cb.boundingBox();
    await assertPublishOptions(page);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await wait(7000);
    const url = page.url();
    const logNo = url.match(/logNo=(\d+)/)?.[1];
    if (!logNo) throw new Error('발행 후 URL 이상: ' + url);
    const html = await (await fetch(`https://blog.naver.com/PostView.naver?blogId=dmx777&logNo=${logNo}`, UA)).text();
    const live = html.includes(`feelandnote.com${d.target}`);
    d.status = live ? 'published' : 'check'; d.logNo = logNo; d.publishedAt = new Date().toISOString();
    // 예약 시각을 남겨 다음 글을 배정할 때 실제 예약 목록과 함께 대조한다.
    posts.push({ logNo, date: new Date().toISOString().slice(0, 10).replace(/-/g, '. ') + '.', title: d.title, kind: d.kind, slug: null, url: 'https://feelandnote.com' + d.target, link: live ? 'ok' : 'check', ...(schedText ? { scheduledAt: schedText } : {}) });
    saveAll();
    console.log(live ? 'OK   ' : 'CHECK', logNo, d.title, schedText ? '| 예약 ' + schedText : '');
    n++; await wait(10000);
  } catch (e) {
    console.log('실패', d.title, String(e).split(String.fromCharCode(10))[0].slice(0, 160));
    d.status = 'error'; d.error = String(e).slice(0, 200); saveAll();
    process.exitCode = 1;
    break; // 새 글 발행은 한 건이라도 실패하면 멈추고 사람이 본다
  }
}
await cdp.send('Page.setInterceptFileChooserDialog', { enabled: false }).catch(() => {});
if (launched) await browser.close(); else browser.disconnect();   // 사용자 창은 끄지 않는다
}

export { bodyParas, typeTitle, typeLine, insertImage, insertDivider, insertQuote, applyPhotoFrame, enableSharing, selectCategory, addTags, setSchedule, IMG_RE, strip, isDivider, isImg, isQuote };
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}

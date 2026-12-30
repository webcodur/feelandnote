// 게임 그림을 제미니 웹에서 뽑는다. 환경변수가 실행기에 닿지 않아 발주서 경로를 전역값으로 넘긴다.
// 사용: ego-browser nodejs -e "globalThis.GEMINI_ART_JOB='<job.json>'; await import('file:///C:/project/feelandnote/scripts/game/gemini-art.ego.mjs')"
// job.json = { profiles(없으면 허용 계정 전부), out, items: [{ key, prompt, files: [첨부 그림] }] } — 결과는 <out>/<key>.png, 이미 있으면 건너뛴다.
// 계정과 속도는 gemini-accounts.mjs가 정한다. 정책 화면이 뜨면 모든 계정을 멈춘다.
const fs = await import('node:fs')
const { GEMINI_PROFILES, byTurn, reportGemini, waitGeminiTurn } = await import('file:///C:/project/feelandnote/scripts/browser/gemini-accounts.mjs')
const jobPath = globalThis.GEMINI_ART_JOB
const job = JSON.parse(fs.readFileSync(jobPath, 'utf8'))
const accounts = job.profiles ?? GEMINI_PROFILES
const MAX_FAILS = 3
const DRAW_MS = 5 * 60000
const BOX = 'rich-textarea div[contenteditable="true"]'
const SEND = 'button[aria-label*="보내기"]'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const log = (...a) => fs.appendFileSync(jobPath.replace(/\.json$/, '.log'), `${new Date().toLocaleTimeString('ko-KR')} ${a.join(' ')}\n`)
fs.mkdirSync(job.out, { recursive: true })

let page

const LAST_IMAGE = `[...([...document.querySelectorAll('model-response')].pop()?.querySelectorAll('img') ?? [])].find((i) => i.naturalWidth >= 400)`

async function fetchOriginal(dst) {
  await page.evaluate(() => { window.__urls = []; const of = window.__of || window.fetch; window.__of = of; window.fetch = (...a) => { try { window.__urls.push(String(a[0]?.url || a[0])) } catch {} return of(...a) } })
  for (let k = 0; k < 3; k++) {
    await page.evaluate(() => document.querySelector('.cdk-overlay-backdrop')?.click())
    const pos = await page.evaluate(`(() => { const img = ${LAST_IMAGE}; img.scrollIntoView({ block: 'start' }); const b = img.getBoundingClientRect(); return { x: Math.round(b.right - 30), y: Math.round(b.top + 28) } })()`)
    await page.mouse.move(pos.x - 100, pos.y + 100, { label: 'hover generated image' })
    await sleep(800)
    await page.mouse.click(pos.x, pos.y, { label: 'open image options' })
    await sleep(1500)
    await page.evaluate(() => { [...document.querySelectorAll('.cdk-overlay-pane [role="menuitem"], .cdk-overlay-pane button')].find((x) => /다운로드/.test(x.getAttribute('aria-label') || x.innerText))?.click() })
    await page.waitForFunction(() => window.__urls.some((u) => /\/rd-gg\//.test(u)), undefined, { timeout: 25000 }).catch(() => {})
    await sleep(2000)
    for (const u of (await page.evaluate(() => window.__urls.filter((x) => /\/rd-gg\//.test(x)))).reverse()) {
      const r = await page.fetch(u, { saveAs: dst, timeout: 60000 }).catch(() => ({ ok: false }))
      if (r.ok && /image/.test(r.headers?.['content-type'] || '')) return 'menu'
    }
  }
  const data = await page.evaluate(`(() => { const img = ${LAST_IMAGE}; const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0); return c.toDataURL('image/png') })()`).catch(() => '')
  if (!data.startsWith('data:image/png;base64,')) return ''
  fs.writeFileSync(dst, Buffer.from(data.split(',')[1], 'base64'))
  return 'canvas'
}

async function draw(item) {
  await page.goto('https://gemini.google.com/app?hl=ko', { timeout: 60000 })
  if (!(await page.waitForSelector(BOX, { timeout: 40000 }).then(() => true, () => false))) return { account: true, why: '입력창이 뜨지 않음 ' + (await page.evaluate(() => document.body.innerText.slice(0, 400))) }
  if (await page.evaluate(() => !document.querySelector('a[aria-label*="@"]') && [...document.querySelectorAll('a, button')].some((x) => /^(로그인|Sign in)$/.test((x.innerText || '').trim())))) return { account: true, why: '로그인이 풀림' }
  const files = item.files ?? []
  if (files.length) {
    const direct = await page.setInputFiles('input.hidden-file-input[accept^="image"]', files).then(() => true, () => false)
    if (!direct) {
      const waiting = page.waitForFileChooser({ timeout: 15000 }).catch(() => null)
      await page.click('role:button[name*="업로드 및 도구"]')
      await sleep(800)
      const at = await page.evaluate(() => { const el = [...document.querySelectorAll('.cdk-overlay-pane [role="menuitem"], .cdk-overlay-pane button')].find((x) => x.offsetParent && /^파일 업로드/.test((x.innerText || x.getAttribute('aria-label') || '').trim())); if (!el) return null; const b = el.getBoundingClientRect(); return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2) } })
      if (at) await page.mouse.click(at.x, at.y, { label: 'file upload menu item' })
      const chooser = await waiting
      if (!chooser) return { why: '파일 선택 창이 열리지 않음' }
      await chooser.setFiles(files)
    }
    const up = await page.waitForFunction((n) => Math.max(document.querySelectorAll('uploader-file-preview').length, document.querySelectorAll('img[src^="blob:"]').length) >= n, files.length, { timeout: 90000 }).then(() => true, () => false)
    if (!up) return { why: '첨부가 올라가지 않음' }
  }
  await page.focus(BOX)
  await page.keyboard.insertText(item.prompt)
  const ready = await page.waitForFunction((s) => { const b = document.querySelector(s); return b && !b.disabled && b.getAttribute('aria-disabled') !== 'true' }, SEND, { timeout: 90000 }).then(() => true, () => false)
  if (!ready) return { why: '보내기 버튼이 켜지지 않음' }
  await page.click(SEND)
  const t0 = Date.now()
  let st = null, idle = 0
  while (Date.now() - t0 < DRAW_MS) {
    await sleep(4000)
    st = await page.evaluate(() => {
      const r = [...document.querySelectorAll('model-response')].pop()
      const imgs = r ? [...r.querySelectorAll('img')].filter((i) => i.naturalWidth >= 400) : []
      return { n: imgs.length, w: imgs[0]?.naturalWidth, h: imgs[0]?.naturalHeight, busy: !!document.querySelector('button[aria-label="대답 생성 중지"],button[aria-label^="Stop"]'), text: (r?.innerText || '').replace(/^Gemini의 응답\s*/, '').trim().slice(0, 300) }
    })
    if (st.n && !st.busy) break
    idle = !st.busy && !st.n && st.text.length > 12 && Date.now() - t0 > 30000 ? idle + 1 : 0
    if (idle >= 2) break
  }
  if (!st?.n) return { account: /image generation tool|이미지 생성 도구[^.]*(없|사용할 수)/i.test(st?.text || ''), why: st?.text || '시간 안에 그리지 않음' }
  const via = await fetchOriginal(`${job.out}/${item.key}.png`)
  return via ? { ok: true, via, seconds: Math.round((Date.now() - t0) / 1000), size: `${st.w}x${st.h}` } : { why: '원본을 받지 못함' }
}

// 차례가 먼저 오는 계정부터 하나씩 쓴다. 한도·로그인 문제가 난 계정은 이 회차에서 빼고 같은 그림을 다음 계정으로 그린다
let fails = 0, stop = false
const bench = new Set()
async function withTurn(item) {
  for (const id of byTurn(accounts)) {
    if (bench.has(id)) continue
    try { await waitGeminiTurn(id) } catch (e) {
      if (e.message === 'policy_stop') return { stop: true, why: e.message }
      if (e.message !== 'limit_reached') throw e
      bench.add(id)
      continue
    }
    const task = await createTaskSpace(`cheondo-art ${id} ${Date.now()}`, { profileId: id })
    page = task.page('p1')
    let r
    try { r = await draw(item) } catch (e) { r = { why: String(e.message || e).slice(0, 200) } } finally { await task.finish({ keep: [] }).catch(() => {}) }
    r.id = id
    if (r.ok) return r
    const kind = await reportGemini(id, r.why)
    if (kind === 'policy_stop') return { ...r, stop: true }
    if (!kind && !r.account) return r
    log(item.key, id, `계정을 뺀다: ${r.why.slice(0, 160)}`)
    bench.add(id)
  }
  return { stop: true, why: '쓸 계정이 없다' }
}
try {
  for (const item of job.items) {
    if (fs.existsSync(`${job.out}/${item.key}.png`)) continue
    const r = await withTurn(item)
    log(item.key, r.id ?? '', r.ok ? `받음 ${r.size} ${r.via} ${r.seconds}초` : `실패 ${r.why}`)
    fails = r.ok ? 0 : fails + 1
    if (r.stop || fails >= MAX_FAILS) { log('멈춤'); break }
  }
} finally { log('끝') }

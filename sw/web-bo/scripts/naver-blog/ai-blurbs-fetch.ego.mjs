// 구글 AI 모드(udm=50)에 책마다 소개 한 문단을 묻고 결과를 작업 폴더에 쌓는다. ego 브라우저의 w 계열(webcodur*)·t 계열(topstarpicks*) 프로필을 w부터 돌려 쓴다.
// 실행: ego-browser nodejs -e "await import('file:///C:/project/feelandnote/sw/web-bo/scripts/naver-blog/ai-blurbs-fetch.ego.mjs?job=<ABSOLUTE_JSON>')"
// 작업 JSON: { work: "<ai-blurbs-extract 결과 폴더>", profiles?: ["w1",…], workers?: 1, gapMs?: [45000,75000], perAccountDaily?: 120, limit?: 무제한, maxAttempts?: 3, cooldownMs?: 1800000 }
// 결과: <work>/ai.jsonl(책마다 한 줄, 같은 책은 마지막 줄이 유효) · accounts.json(계정별 날짜 사용량·보류) · fetch-state.json. <work>/stop 파일을 두면 진행 중인 질의를 마치고 멈춘다.
// 계정 규칙: 한 프로필은 한 탭에서만 쓴다. 차단 화면이 뜬 계정은 24시간 보류한다.
const fs = await import('node:fs/promises')
const path = await import('node:path')
const JOB = new URL(import.meta.url).searchParams.get('job')
if (!JOB) throw new Error('missing ?job=<ABSOLUTE_JSON>')
const job = JSON.parse(await fs.readFile(JOB, 'utf8'))
const work = job.work.replace(/\\/g, '/').replace(/\/+$/, '')
const P = (f) => `${work}/${f}`
const readJson = async (f, d) => { try { return JSON.parse(await fs.readFile(P(f), 'utf8')) } catch { return d } }
const writeJson = async (f, v) => { await fs.writeFile(P(f) + '.tmp', JSON.stringify(v, null, 1)); await fs.rename(P(f) + '.tmp', P(f)) }
const exists = async (f) => fs.access(P(f)).then(() => true, () => false)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const today = () => new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10)

// 지시어가 형태를 잡는다. 기존 블로그 소개(대부분 4문장, 중간값 204자)에 맞춘다.
// 판정기(ai-blurbs-judge)가 막은 사유 — 원문에 없는 저자 경력·일화·수치, 상투적 수사 — 를 지시어에서 먼저 막는다(26.11.27 시험).
export const askFor = (title, author) => `『${title}』${author ? `(${author})` : ''} 책 소개를 한국어 평서문 한 문단으로만 써. 「~다」체로 4문장, 200~250자. 첫 문장은 「…철학서이다.」처럼 「이다」로 맺어. 책이 무엇을 다루고 어떤 주장을 펴는지만 담백하게 써. 저자 경력·일화·연도·수치·수상·다른 작품·출판 정보·가격·출처는 넣지 마. 소제목·목록·굵은 글씨 없이 써. 「역설한다」「날카롭게」「생생하게」「파헤친다」「깊은 울림」 같은 과장된 말, 「결국」「나아가」「이를 통해」「따라서」로 여는 마무리, 끝의 질문·제안은 쓰지 마. 한국인이 한국어로 쓴 글답게 써.`
const TAIL = [/^AI 대답에는 오류가/, /^AI는 실수를 할 수 있/, /자세히 알아보기$/, /(드릴까요|할까요|싶으신가요|있으신가요)\?$/]
const FAIL = /문제가 발생하여|생성할 수 없습니다|대답을 사용할 수 없|다시 시도해 주세요/

const books = await readJson('books.json', null)
if (!books) throw new Error('books.json missing in work folder')
const done = new Map()
for (const line of (await fs.readFile(P('ai.jsonl'), 'utf8').catch(() => '')).split('\n').filter(Boolean)) { const r = JSON.parse(line); done.set(r.bookId, r) }
const maxAttempts = job.maxAttempts ?? 3
// 지시어가 바뀐 책은 다시 묻는다. 같은 지시어로 실패만 거듭한 책은 maxAttempts에서 멈춘다.
const queue = Object.entries(books).filter(([id, b]) => { const r = done.get(id); if (!r || r.q !== askFor(b.query, b.author)) return true; return !r.text && (r.attempts ?? 0) < maxAttempts }).slice(0, job.limit ?? Infinity)
const accounts = await readJson('accounts.json', {})
const state = { stage: 'running', total: queue.length, ok: 0, failed: 0, startedAt: new Date().toISOString() }
const report = () => writeJson('fetch-state.json', { ...state, updatedAt: new Date().toISOString() })
let saving = Promise.resolve()
const save = (row) => (saving = saving.then(() => fs.appendFile(P('ai.jsonl'), JSON.stringify(row) + '\n')))
const saveAccounts = () => (saving = saving.then(() => writeJson('accounts.json', accounts)))

// 프로필 고르기: w·t 계열, 보류·일일 한도 찬 계정은 뺀다.
const names = job.profiles ?? null
const pool = (await profiles()).filter((p) => /^[wt]\d+$/.test(p.name) && (!names || names.includes(p.name))).sort((a, b) => b.name[0].localeCompare(a.name[0]) || +a.name.slice(1) - +b.name.slice(1))
const usable = (name) => { const a = accounts[name] ?? {}; return !(a.holdUntil && Date.parse(a.holdUntil) > Date.now()) && (a.daily?.[today()] ?? 0) < (job.perAccountDaily ?? 120) }
const busy = new Set((await listTaskSpaces()).filter((s) => s.ownership === 'agent' && !/^ai-blurbs /.test(s.name)).map((s) => s.profileId))
// 같은 이름의 공간이 남아 있으면(앞 실행이 끊긴 경우) 그 공간을 이어 쓴다. profileId는 새 공간에만 먹는다.
async function openSpace(name, profileId) {
  const e = (await listTaskSpaces()).find((s) => s.name === name)
  if (!e) return taskSpace(name, { profileId })
  if (e.profileId !== profileId) throw new Error(`space ${name} uses ${e.profileId}, not ${profileId}`)
  return e.ownership === 'user' ? claimTaskSpace(e.id) : e.ownership === 'agentDelegatedToUser' ? takeOverTaskSpace(e.id) : taskSpace(e.id)
}
const slots = [], skipped = []
for (const p of pool) {
  if (busy.has(p.id) || !usable(p.name)) continue
  const task = await openSpace(`ai-blurbs ${p.name} ${p.id}`, p.id)
  const page = (await task.pages())[0] ?? (await task.adopt((await task.tabs())[0].page))
  await page.goto('https://www.google.com/?hl=ko', { timeout: 30000 }).catch(() => {})
  await page.waitForSelector("loc=css:a[aria-label^='Google 계정']", { timeout: 15000 }).catch(() => {})
  const who = await page.evaluate(() => document.querySelector("a[aria-label^='Google 계정']")?.getAttribute('aria-label') || '').catch(() => '')
  if (!/webcodur|topstarpicks/.test(who)) { console.log(JSON.stringify({ event: 'skip-profile', name: p.name, who: who.slice(0, 60) })); skipped.push(task); continue }
  slots.push({ name: p.name, task, page })
}
if (!slots.length) throw new Error('No usable w/t profile (logged out, held, daily cap, or busy)')
const workers = Math.max(1, Math.min(job.workers ?? 1, slots.length))
console.log(JSON.stringify({ event: 'start', queue: queue.length, profiles: slots.map((s) => s.name), workers }))

async function ask(slot, q) {
  const { page } = slot
  await page.goto('https://www.google.com/search?q=' + encodeURIComponent(q) + '&udm=50&hl=ko&gl=kr', { timeout: 30000 }).catch(() => {})
  let r = { blocked: false, raw: '', chips: [] }, last = -1, stable = 0
  for (let k = 0; k < 30; k++) {
    await sleep(2000)
    r = await page.evaluate((q) => {
      const blocked = location.pathname.startsWith('/sorry') || !!document.querySelector('#captcha-form')
      const hd = [...document.querySelectorAll('[role=heading], h1, h2, h3')].find((e) => e.textContent.trim() === q)
      let el = hd; while (el && (el.innerText || '').length < q.length + 60) el = el.parentElement
      const chips = el ? [...el.querySelectorAll('a[aria-label], button[aria-label]')].map((x) => x.innerText.trim()).filter(Boolean) : []
      const raw = el && el.innerText.length < 20000 ? el.innerText : ''
      return { blocked, raw, chips, failed: /문제가 발생하여|생성할 수 없습니다/.test(raw) }
    }, q).catch(() => r)
    if (r.blocked || r.failed) break
    if (r.raw.length > q.length + 60 && r.raw.length === last) { if (++stable >= 3) break } else stable = 0
    last = r.raw.length
  }
  const lines = r.raw.split('\n').map((s) => s.trim()).filter((s) => s && s !== q && !r.chips.includes(s) && !/^\+\d+$/.test(s) && !/AI 모드/.test(s) && !TAIL.some((t) => t.test(s)))
  const text = lines.filter((s) => s.length > 15).join(' ').replace(/\s+([.,])/g, '$1').trim()
  // 지시를 무시한 긴 검색 요약(26.11.27 「정의론」 2,375자)은 실패로 보고 다른 계정으로 다시 묻는다.
  // rate: 계정과 무관하게 동시에 번지는 생성 실패(IP 단위 속도 제한의 전조, 26.11.27 분당 6건·약 60건째에 전 계정 동시 발생 → 10분 뒤 차단 화면).
  const rate = /문제가 발생하여|생성할 수 없습니다/.test(text)
  return { blocked: r.blocked, rate, failed: r.failed || rate || FAIL.test(text) || text.length < 100 || text.length > 450, text }
}

let next = 0, stopped = false, turn = 0, blockedRun = 0, rateRun = 0, cooled = false
async function worker(w) {
  const mine = slots.filter((_, i) => i % workers === w)
  while (!stopped && next < queue.length) {
    if (await exists('stop')) { stopped = true; break }
    const [bookId, b] = queue[next++]
    const q = askFor(b.query, b.author), prev = done.get(bookId)?.q === q ? done.get(bookId) : null, tries = []
    let text = ''
    for (let a = 0; a < 2 && !text && !stopped; a++) {
      const live = mine.filter((s) => usable(s.name))
      if (!live.length) { stopped = true; state.stopReason ??= 'no usable account (daily cap or hold)'; break }
      const slot = live[turn++ % live.length], t0 = Date.now()
      const r = await ask(slot, q)
      const acc = (accounts[slot.name] ??= {}); acc.daily = { [today()]: (acc.daily?.[today()] ?? 0) + 1 }
      tries.push({ acc: slot.name, ms: Date.now() - t0, ok: !r.failed && !r.blocked, note: r.failed || r.blocked ? r.text.slice(0, 50) : '' })
      // 차단이 계정을 바꿔 연달아 두 번 나면 IP 단위 차단으로 보고 전체를 멈춘다(계정만 바꿔 계속 두드리지 않는다).
      if (r.blocked) { acc.holdUntil = new Date(Date.now() + 864e5).toISOString(); acc.lastError = 'blocked ' + new Date().toISOString(); console.log(JSON.stringify({ event: 'blocked', acc: slot.name })); if (++blockedRun >= 2) { stopped = true; state.stopReason = 'consecutive blocks'; } } else blockedRun = 0
      saveAccounts()
      // 속도 제한 전조가 세 번 연달아 나면 30분 쉰다. 쉬고 난 첫 질의부터 다시 나면 멈춘다(계정만 바꿔 계속 두드리지 않는다).
      if (r.rate) { if (++rateRun >= 3) { if (cooled) { stopped = true; state.stopReason = 'rate limit after cooldown'; break } console.log(JSON.stringify({ event: 'cooldown', at: new Date().toISOString() })); state.cooldowns = (state.cooldowns ?? 0) + 1; await report(); await sleep(job.cooldownMs ?? 18e5); rateRun = 0; cooled = true } } else if (!r.blocked) { rateRun = 0; cooled = false }
      if (!r.failed && !r.blocked) text = r.text
      else await sleep(5000)
    }
    if (!tries.length) break // 묻지 못한 책은 시도로 세지 않는다
    const row = { bookId, title: b.title, author: b.author, q, text, acc: tries.at(-1)?.acc ?? null, attempts: (prev?.attempts ?? 0) + 1, tries, at: new Date().toISOString() }
    done.set(bookId, row); await save(row)
    text ? state.ok++ : state.failed++
    report(); console.log(JSON.stringify({ n: state.ok + state.failed, of: queue.length, ok: !!text, book: b.query.slice(0, 20), tries: tries.map((t) => t.acc + (t.ok ? '✓' : '✗')).join(' ') }))
    const [lo, hi] = job.gapMs ?? [45000, 75000]
    await sleep(lo + Math.floor(Math.random() * (hi - lo)))
  }
}
await Promise.all(Array.from({ length: workers }, (_, w) => worker(w)))
await saving
state.stage = stopped ? 'stopped' : 'done'; await report()
for (const t of [...slots.map((s) => s.task), ...skipped]) await t.finish({ keep: [] }).catch(() => {})
console.log(JSON.stringify({ event: 'end', ...state }))

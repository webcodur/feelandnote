// Gemini 웹챗 실행기. 독서 방식(reading-way) JSON 수집과 범용 텍스트·JSON 질의를 모두 지원한다.
// 실행: ego-browser nodejs -e "await import('file:///C:/project/feelandnote/scripts/browser/reading-way-web/ego-gemini-run.mjs?job=<ABSOLUTE_JSON>')"
// 작업 JSON: { slug, profileId, modelPref?: "auto"|"neon"|"helium"|"neon-mid"|"neon-low"|"any"|"default", outputMode?: "json"|"text", rawPrompt?: boolean, instruction?: string, prompt?: string, packetPath?: string, outDir?, outFile?, followUpFile?, askSources?: boolean, followUpPrompt?: string, checkWebBlocked?: boolean, sendsLog?: string|null, taskPrefix?: string, searchFirst?: boolean, searchOnly?: boolean, searchTimeoutMs?: number, timeoutMs?: number, stuckPolls?: number }
const fs = await import('node:fs/promises')
const path = await import('node:path')
const q = new URL(import.meta.url).searchParams
const JOB = q.get('job')
if (!JOB) throw new Error('missing ?job=<ABSOLUTE_JSON>')

const job = JSON.parse(await fs.readFile(JOB, 'utf8'))
const slug = job.slug
const profileId = q.get('profile') ?? job.profileId
const { assertGeminiProfile, reportGemini, waitGeminiTurn } = await import('../gemini-accounts.mjs')
assertGeminiProfile(profileId)
const modelPref = job.modelPref || 'auto'
const outputMode = job.outputMode === 'text' ? 'text' : 'json'
const rawPrompt = job.rawPrompt === true || outputMode === 'text'
const packetPath = job.packetPath || null
const inlinePrompt = typeof job.prompt === 'string' ? job.prompt : null
if (!packetPath && inlinePrompt === null) throw new Error('missing prompt or packetPath')
const outDir = (job.outDir || (outputMode === 'text' ? 'C:/Users/webco/AppData/Local/Temp/feelandnote/gemini-web-ask' : 'C:/Users/webco/AppData/Local/Temp/feelandnote/rw-chrome/web')).replace(/\/+$/, '')
const askSources = outputMode === 'text' ? job.askSources === true : job.askSources !== false
const checkWebBlocked = typeof job.checkWebBlocked === 'boolean' ? job.checkWebBlocked : outputMode !== 'text'
const expectHigh = !['any', 'neon-low', 'default'].includes(modelPref)
// searchFirst: 짧은 검색 질문의 답을 먼저 받고 같은 대화에 요청 묶음을 보낸다. 긴 요청을 첫 질문으로 보내면 검색 없이 빈 답을 주거나 끝나지 않는다.
const searchFirst = job.searchFirst === true
const searchTimeoutMs = Number(job.searchTimeoutMs) || 240000 // 검색 답은 보통 1~2분 안에 온다. 멈춘 계정은 빨리 다음으로 넘긴다
const timeoutMs = Number(job.timeoutMs) || (outputMode === 'text' ? 360000 : 1620000)
const resumeUrl = job.resumeUrl || null
const stuckPolls = Number(job.stuckPolls) || 36 // 주소 없이 생성 중 표시만 이어질 때 끊는 폴링 수(5초 간격)
const prefix = q.has('attempt') ? outDir + '/' + slug + '.web-attempt-' + Number(q.get('attempt')) : outDir + '/' + slug
const SENDS_LOG = job.sendsLog !== undefined ? job.sendsLog : (outputMode === 'text' ? null : 'C:/Users/webco/AppData/Local/Temp/feelandnote/rw-chrome/web-sends.jsonl')
const taskPrefix = job.taskPrefix || (outputMode === 'text' ? 'gem-ask' : 'rw-gem')

const INSTRUCTION = '아래 요청과 룰북, 참조 링크로 직접 조사하고 독서 방식 원고를 완성해주세요. 한국인이 한국어로 쓴 글답게 주의해서 작성해주세요. 개별 책 감상을 나열하지 말고 독서 방식 자체가 하나의 스토리가 되게 쓰며, 상투적 요약 문구(AI SLOP)를 피해주세요. 지정한 JSON 코드 블록 하나로 주세요.\n\n'
const SOURCE_PROMPT = '본문은 그대로 두고 각 문장이 근거로 삼은 출처 URL을 문장별로 표로 주세요. 실제로 열람한 출처와 그 출처 원문의 해당 대목도 함께 적어 주세요. 출처가 없는 문장은 ‘없음’이라고 적어 주세요.'
const followUpPrompt = typeof job.followUpPrompt === 'string' && job.followUpPrompt.trim()
  ? job.followUpPrompt.trim()
  : (askSources ? SOURCE_PROMPT : null)
const customInstruction = typeof job.instruction === 'string' ? job.instruction : null
const WEB_BLOCKED = /외부 웹 접속이 제한|웹 검색을 실행할 수 없어|웹 검색을 수행할 수 없|외부 링크 열람.*웹 검색을 수행할 수 없|웹 검색이 불가능|웹 검색 도구를 사용할 수 없|웹 검색 호출 횟수가 소진|웹 검색을 실행하지 못했/
// searchFirst의 두 번째 요청. 높음에서 다시 검색하면 답이 끝나지 않으므로 앞 답의 자료로만 쓰게 한다.
const WRITE_ONLY = '바로 앞 답에서 찾은 자료만 근거로 아래 인물의 독서 방식 원고를 써 주세요. 추가 웹 검색과 링크 열람은 하지 마세요. 앞 답에 원문 대목이 없는 내용과 확인되지 않았다고 적은 내용은 쓰지 마세요. 한국인이 한국어로 쓴 글답게 주의해서 작성해 주세요. 책을 하나씩 나열하지 말고 읽는 방식이 드러나게 써 주세요. 자료가 적으면 짧게 쓰고, 쓸 근거가 전혀 없을 때만 ko를 빈 문자열로 주세요.\n\n'
const writePacket = (packet) => WRITE_ONLY + packet.replace(/^참조 링크: .*\n/m, '').replace('위 링크를 직접 읽고 필요한 추가 조사도 직접 해서 이 인물의', '추가 검색 없이 앞 답의 자료로 이 인물의')
let base = 0 // 본문 응답 앞에 있는 응답 수
function searchPrompt(packet) {
  const who = JSON.parse(packet.match(/^인물: (\{.*\})$/m)?.[1] || 'null')
  if (!who) throw new Error('searchFirst_needs_person_line')
  return `${who.name}(${who.name_en || who.slug}, ${who.birth_date || '생년 미상'}, ${who.profession})이 책을 읽는 습관, 읽었다고 말한 책, 독서에 관한 발언을 웹에서 검색해 주세요. 인터뷰·기사·전기를 우선하고, 찾은 내용마다 출처 URL과 원문 대목을 적어 주세요. 동명이인은 빼 주세요. 찾지 못하면 써 본 검색어를 적고 없다고 답해 주세요.`
}
const limitNotice = text => /사용 한도|한도에 도달|한도가 .* 초기화|usage limit|limit resets/i.test(text)

function extractJsonWithKo(text, targetSlug) {
  const candidates = []
  for (const m of String(text || '').matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)) {
    candidates.push(m[1].trim())
  }
  const s = String(text || '')
  for (let i = 0; i < s.length; i++) {
    if (s[i] !== '{') continue
    let depth = 0
    let inStr = false
    let esc = false
    for (let j = i; j < s.length; j++) {
      const ch = s[j]
      if (inStr) {
        if (esc) esc = false
        else if (ch === '\\') esc = true
        else if (ch === '"') inStr = false
      } else {
        if (ch === '"') inStr = true
        else if (ch === '{') depth++
        else if (ch === '}') {
          depth--
          if (depth === 0) {
            candidates.push(s.slice(i, j + 1))
            break
          }
        }
      }
    }
  }
  for (const raw of candidates) {
    try {
      const obj = JSON.parse(raw)
      if (obj && typeof obj === 'object' && typeof obj.ko === 'string') {
        if (!targetSlug || !obj.slug || obj.slug === targetSlug) return obj
      }
    } catch {}
  }
  return null
}

await fs.mkdir(outDir, { recursive: true })
const tag = Date.now().toString(36)
let task
let res = { ok: false, slug, profileId, outputMode, mode: null, koLen: 0, textLen: 0, sourcesLen: 0, why: 'unknown', url: null }

try {
  const rawPacket = inlinePrompt !== null ? inlinePrompt : await fs.readFile(packetPath, 'utf8')
  const fullPrompt = rawPrompt
    ? (customInstruction ? `${customInstruction.trim()}\n\n${rawPacket}` : rawPacket)
    : (rawPacket.startsWith('아래 요청과') ? rawPacket : (customInstruction ?? INSTRUCTION) + rawPacket)

  await waitGeminiTurn(profileId)
  task = await taskSpace(`${taskPrefix}-${slug}-${tag}`, { profileId })
  const page = (await task.pages())[0] ?? (await task.newPage())
  await page.goto(resumeUrl || 'https://gemini.google.com/app?hl=' + (job.hl || 'ko'), { timeout: 45000 })
  await page.waitForFunction(
    () => Boolean(document.querySelector('rich-textarea div[contenteditable="true"],[data-test-id="prompt-input"][contenteditable="true"]')) || /google\.com\/sorry|accounts\.google\.com/.test(location.href),
    undefined,
    { timeout: 45000 }, // 여러 창이 함께 뜨면 입력창이 20초를 넘겨 나온다
  ).catch(() => {})
  await page.waitForTimeout(1500)

  const preCheck = await page.evaluate(() => ({
    url: location.href,
    sorry: /google\.com\/sorry/.test(location.href),
    signIn: /accounts\.google\.com/.test(location.href),
    hasBox: Boolean(document.querySelector('rich-textarea div[contenteditable="true"],[data-test-id="prompt-input"][contenteditable="true"]')),
    existingResponses: document.querySelectorAll('model-response').length,
    account: document.querySelector('a[aria-label*="Google"], a[aria-label*="@"]')?.getAttribute('aria-label')?.replace(/\s+/g, ' ').trim() || null,
    mode: document.querySelector('button[aria-label*="모드 선택"], button[aria-label*="mode picker"], button[data-test-id="bard-mode-menu-button"]')?.getAttribute('aria-label') || null,
  }))
  res.url = preCheck.url

  if (preCheck.sorry) throw new Error('captcha_sorry')
  if (preCheck.signIn) throw new Error(/\/challenge\//.test(preCheck.url) ? 'verification_required' : 'signed_out')
  if (!preCheck.hasBox) throw new Error((await reportGemini(profileId, await page.evaluate(() => document.body.innerText.slice(0, 400)))) === 'policy_stop' ? 'policy_stop' : 'no_input_box')

  if (resumeUrl) {
    res.mode = preCheck.mode
  } else {
    if (preCheck.existingResponses > 0) throw new Error('not_fresh_chat')

    // 모델 선택(mode.mjs 포인터 이벤트 방식)
    const pickMode = (prefName) => page.evaluate(async (pref) => {
      const w = (ms) => new Promise((r) => setTimeout(r, ms))
      const tap = (e) => {
        for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
          e.dispatchEvent(new (t.startsWith('pointer') ? PointerEvent : MouseEvent)(t, { bubbles: true, cancelable: true, view: window, button: 0 }))
        }
      }
      const btn = () => document.querySelector('button[aria-label*="모드 선택"], button[aria-label*="mode picker"], button[data-test-id="bard-mode-menu-button"]')
      for (let i = 0; i < 24 && !btn(); i++) await w(500)
      if (!btn()) return { ok: false, why: 'no_picker' }

      const items = () => [...document.querySelectorAll('[role=menuitemradio],[role=menuitem]')].filter((e) => e.innerText.trim())
      const find = (re) => items().find((e) => re.test(e.innerText))
      const esc = () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      const upsell = () => [...document.querySelectorAll('[role=dialog]')].some((d) => /잠금 해제|Unlock|업그레이드|Upgrade/.test(d.innerText))
      const openMenu = async (re) => {
        if (!items().length) tap(btn())
        for (let i = 0; i < 20; i++) {
          const e = find(re)
          if (e) return e
          await w(300)
        }
        return null
      }

      const tryPick = async (family, lv = '(높음|High)') => {
        // 낮음은 이름표에 수준이 붙지 않기도 한다(「현재 Neon 모드 사용 중」)
        const okRe = new RegExp((family === 'helium' ? '(Helium|헬륨)' : '(Neon|네온)') + '\\s*' + (/낮음/.test(lv) ? '(낮음|Low|모드|mode|$)' : lv))
        const lvRe = new RegExp('^' + lv + '(\\s|$)')
        const famRe = family === 'helium'
          ? /Helium|헬륨/
          : /Neon|네온|Deeper analysis|심층 분석/
        for (let k = 0; k < 2 && !okRe.test(btn().getAttribute('aria-label') || ''); k++) {
          const t = await openMenu(famRe)
          if (!t) { esc(); return { ok: false, why: `no_${family}` } }
          if (t.getAttribute('aria-disabled') === 'true') {
            const txt = t.innerText.replace(/\s+/g, ' ').trim()
            esc()
            return { ok: false, why: `${family}_limit:${txt}` }
          }
          if (t.getAttribute('aria-checked') !== 'true') {
            tap(t)
            await w(1200)
            if (upsell()) {
              ;[...document.querySelectorAll('button')].find((b) => b.offsetParent && /^(나중에|Not now|Maybe later|Later)$/.test(b.innerText.trim()))?.click()
              await w(400)
              return { ok: false, why: `${family}_upsell` }
            }
          }
          if (!items().length) { tap(btn()); await w(800) }
          let hi = items().find((e) => e.getAttribute('role') === 'menuitemradio' && lvRe.test(e.innerText.trim()))
          if (!hi) {
            const s = await openMenu(/사고 수준|Thinking level/)
            if (s) { tap(s); await w(900) }
            hi = items().find((e) => e.getAttribute('role') === 'menuitemradio' && lvRe.test(e.innerText.trim()))
          }
          if (!hi) { esc(); return { ok: false, why: `${family}_no_high` } }
          if (hi.getAttribute('aria-disabled') === 'true') {
            const txt = hi.innerText.replace(/\s+/g, ' ').trim()
            esc()
            return { ok: false, why: `${family}_high_limit:${txt}` }
          }
          tap(hi)
          await w(1200)
          esc()
          await w(400)
        }
        const label = btn().getAttribute('aria-label') || ''
        return { ok: okRe.test(label), label, why: okRe.test(label) ? '' : `label_mismatch:${label}` }
      }

      // default: 현재 화면 모델 그대로 보낸다(범용 질의용).
      if (pref === 'default') { const b = btn(); return { ok: true, label: b ? b.getAttribute('aria-label') || 'default' : 'default' } }
      // any: 모델을 고르지 않고 현재 모델로 보낸다(번역처럼 높음이 필요 없는 일, 높음이 없는 무료 프로필). 현재 모델이 Neon·Helium이 아니면 보내지 않는다.
      if (pref === 'any') { const b = btn(); const label = b ? b.getAttribute('aria-label') || '' : ''; return /Neon|네온|Helium|헬륨/i.test(label) ? { ok: true, label } : { ok: false, label, why: `model_not_allowed:${label}` } }
      if (pref === 'neon') return await tryPick('neon')
      if (pref === 'helium') return await tryPick('helium')
      if (pref === 'neon-low') return await tryPick('neon', '(낮음|Low)')
      // neon-mid: Neon 보통. Neon 높음으로 긴 원고가 멈추는 프로필용(26.12.05 사용자 허용)
      if (pref === 'neon-mid') return await tryPick('neon', '(보통|Medium)')
      if (pref !== 'auto') return { ok: false, why: `model_not_allowed:${pref}` }
      const n = await tryPick('neon')
      if (n.ok) return n
      const h = await tryPick('helium')
      return h.ok ? h : { ...h, neonWhy: n.why }
    }, prefName)
    const useMode = async (prefName) => {
      const m = await pickMode(prefName)
      if (!m.ok) throw new Error('mode_failed:' + ([m.neonWhy, m.why].filter(Boolean).join(' / ') || 'unknown'))
      return m.label
    }
    // 검색 답은 Neon 낮음으로 받는다. 보통·높음에서는 ego의 웹 검색이 「웹 검색 중」에서 멈춘다. 원고는 같은 대화에서 modelPref로 올려 쓴다.
    if (searchFirst) res.searchMode = await useMode('neon-low')
    else res.mode = await useMode(modelPref)

    // 「업로드 및 도구 > Google 검색」 칩은 끈다. 칩을 켜면 기본 검색까지 막혀 「웹 검색 도구를 사용할 수 없다」는 빈 답이 온다.
    // 칩이 꺼진 기본 상태에서 Gemini가 스스로 검색한다(26.12.10 같은 계정·같은 질문으로 대조 확인).
    // searchFirst는 도구 메뉴를 열지 않는다. 메뉴를 건드리면 검색이 막힐 수 있다.
    if (!resumeUrl && !searchFirst) {
      res.googleSearch = await page.evaluate(async () => {
        const w = (ms) => new Promise((r) => setTimeout(r, ms))
        const tap = (e) => { for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) e.dispatchEvent(new (t.startsWith('pointer') ? PointerEvent : MouseEvent)(t, { bubbles: true, cancelable: true, view: window, button: 0 })) }
        const esc = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }))
        const toolsBtn = () => [...document.querySelectorAll('button')].find((b) => /업로드 및 도구|Upload and tools|^도구$|^Tools$/.test(b.getAttribute('aria-label') || ''))
        const item = () => [...document.querySelectorAll('[role=menuitemcheckbox]')].find((e) => /Google 검색|Google Search/.test(e.innerText || e.getAttribute('aria-label') || ''))
        const read = async () => { const b = toolsBtn(); if (!b) return null; tap(b); await w(1200); return item() }
        let i = await read()
        if (!i) { esc(); return 'no_toggle' }
        if (i.getAttribute('aria-checked') !== 'true') { esc(); return 'off' }
        tap(i); await w(1000); esc(); await w(600)
        i = await read()
        const on = i?.getAttribute('aria-checked') === 'true'
        esc(); await w(400)
        return on ? 'toggle_failed' : 'turned_off'
      })
      if (res.googleSearch === 'toggle_failed') throw new Error('google_search_toggle_failed')
    }

    // 새 대화 입력칸에 이전 실패가 남긴 초안이 복원되면 비운다(이어 쓰기 대화는 건드리지 않는다)
    if (!resumeUrl && await page.evaluate(() => !!(document.querySelector('rich-textarea div[contenteditable="true"],[data-test-id="prompt-input"][contenteditable="true"]')?.innerText || '').trim())) {
      await page.focus('rich-textarea div[contenteditable="true"],[data-test-id="prompt-input"][contenteditable="true"]')
      await page.keyboard.press('Control+A')
      await page.keyboard.press('Delete')
      await page.waitForTimeout(800)
    }

    // 패킷 입력 및 전송 (document.execCommand 유실 방지를 위해 keyboard.insertText + 클릭/Enter 보조 사용)
    const sendPrompt = async (text) => {
      const preInput = await page.evaluate(() => {
        const box = document.querySelector('rich-textarea div[contenteditable="true"],[data-test-id="prompt-input"][contenteditable="true"]')
        if (!box) return { ok: false, why: 'no_box' }
        if ((box.innerText || '').trim()) return { ok: false, why: 'input_not_empty' }
        box.focus()
        return { ok: true }
      })
      if (!preInput.ok) throw new Error('send_failed:' + preInput.why)

      await page.keyboard.insertText(text)
      await page.waitForTimeout(1500)

      const sendClick = await page.evaluate(async (expectedLen) => {
        const w = (ms) => new Promise((r) => setTimeout(r, ms))
        const box = document.querySelector('rich-textarea div[contenteditable="true"],[data-test-id="prompt-input"][contenteditable="true"]')
        if (!box) return { ok: false, why: 'no_box_after_insert' }
        const insertedLen = (box.innerText || '').length
        if (insertedLen < Math.floor(expectedLen * 0.85)) return { ok: false, why: `insert_short:${insertedLen}/${expectedLen}` }
        const sendBtn = document.querySelector('button[aria-label*="보내기"],button[aria-label="Send message"]')
        if (!sendBtn || sendBtn.disabled) return { ok: true, needEnter: true, preAt: new Date().toISOString(), len: expectedLen }
        sendBtn.click()
        await w(1500)
        const leftover = (box.innerText || '').trim().length > 0
        return { ok: true, needEnter: leftover, preAt: new Date().toISOString(), len: expectedLen }
      }, text.length)

      if (!sendClick.ok) throw new Error('send_failed:' + sendClick.why)
      if (sendClick.needEnter) {
        await page.evaluate(() => {
          document.querySelector('rich-textarea div[contenteditable="true"],[data-test-id="prompt-input"][contenteditable="true"]')?.focus()
        })
        await page.keyboard.press('Enter')
      }
      await page.waitForTimeout(2500)
      return sendClick
    }

    if (searchFirst) {
      await sendPrompt(searchPrompt(fullPrompt))
      const until = Date.now() + searchTimeoutMs
      let prev = ''
      let stable = 0
      while (Date.now() < until && stable < 3) {
        await page.waitForTimeout(5000)
        const s = await page.evaluate(() => ({
          busy: Boolean(document.querySelector('button[aria-label="대답 생성 중지"],button[aria-label^="Stop"]')),
          text: document.querySelector('model-response')?.innerText || '',
          sorry: /google\.com\/sorry/.test(location.href),
          url: location.href,
        }))
        res.url = s.url
        if (s.sorry) throw new Error('captcha_during_gen')
        if (!s.busy && /오류가 발생한 것 같습니다|오류가 발생했습니다|An error occurred/.test(s.text) && s.text.length < 300) throw new Error('search_step_error')
        stable = !s.busy && s.text.length > 60 && s.text === prev ? stable + 1 : 0
        prev = s.text
      }
      // 출처 주소는 글자가 아니라 링크로만 붙는 때가 많아 따로 모아 적는다
      const links = await page.evaluate(() => [...new Map([...document.querySelectorAll('model-response a[href^="http"]')].map((a) => [a.href, a.innerText.replace(/\s+/g, ' ').trim()])).entries()].map(([u, t]) => `${t || '-'} | ${u}`))
      await fs.writeFile(`${prefix}.gem-search.txt`, prev + (links.length ? '\n\n[출처 주소]\n' + links.join('\n') : ''), 'utf8')
      if (stable < 3) throw new Error('search_step_timeout')
      if (limitNotice(prev)) throw new Error('limit_reached')
      if (WEB_BLOCKED.test(prev)) throw new Error('web_blocked')
      // searchOnly: 검색 자료만 모으고 끝낸다. 원고는 ego-gemini-queue.mjs --step write가 이 자료를 붙인 새 대화에서 쓴다
      if (job.searchOnly) {
        if (prev.length >= 250 && (links.length || /https?:/.test(prev))) throw new Error('search_ready')
        // 찾아봤지만 자료가 없다는 답도 정상 결과다. 실패로 세면 자료 없는 인물이 이어질 때 큐가 멈춘다
        throw new Error(/검색/.test(prev) && /찾지 못|찾을 수 없|확인되지 않/.test(prev) ? 'search_nothing_found' : 'search_answer_unusable')
      }
      base = 1
      res.mode = await useMode(modelPref)
    }
    const sendCheck = await sendPrompt(searchFirst ? writePacket(rawPacket) : fullPrompt)

    if (SENDS_LOG) {
      await fs.mkdir(path.dirname(SENDS_LOG), { recursive: true })
      await fs.appendFile(
        SENDS_LOG,
        JSON.stringify({ slug, profileId, account: preCheck.account, preMode: res.mode, preAt: sendCheck.preAt, len: sendCheck.len, at: new Date().toISOString() }) + '\n',
        'utf8',
      )
    }
  }

  // 1차 응답 대기 (웹 검색 중/생각 중 상태를 완료로 오판하지 않는다)
  const extractBodyAfterHeader = (t) => {
    const marker = t.includes('Gemini의 응답') ? 'Gemini의 응답' : (t.includes('Gemini said') ? 'Gemini said' : '')
    return marker ? t.slice(t.lastIndexOf(marker) + marker.length).trim() : t.trim()
  }
  const isPendingText = (raw, body) => {
    if (!body) return true
    if (/^(웹 검색 중|Searching the web|분석 중|생각하는 과정|Thinking|Loading)/i.test(body)) return true
    if (/웹 검색 중|Searching the web/i.test(raw) && body.length < 40) return true
    return false
  }

  const deadline = Date.now() + timeoutMs
  const pollStartedAt = Date.now()
  let prevText = ''
  let stableCount = 0
  let pendingText = ''
  let pendingStallCount = 0
  let noStartPolls = 0
  let zeroCountBusyPolls = 0
  let everSawBusy = false
  let everSawResponse = false
  let maxCount = 0
  let lastToast = ''
  let snap1 = null
  while (Date.now() < deadline) {
    await page.waitForTimeout(5000)
    snap1 = await page.evaluate((base) => {
      const resps = [...document.querySelectorAll('model-response')].slice(base)
      const r0 = resps[0]
      const text = r0?.innerText || ''
      const contentText = r0?.querySelector('message-content, .model-response-text')?.innerText || ''
      const codes = [...(r0?.querySelectorAll('pre, code-block, code') || [])].map((e) => e.innerText).filter(Boolean)
      const busy = Boolean(
        document.querySelector('button[aria-label="대답 생성 중지"],button[aria-label^="Stop"],model-response mat-progress-bar,model-response [aria-busy="true"]'),
      )
      const sorry = /google\.com\/sorry/.test(location.href)
      const mode = document.querySelector('button[aria-label*="모드 선택"], button[aria-label*="mode picker"], button[data-test-id="bard-mode-menu-button"]')?.getAttribute('aria-label') || null
      const toast = document.querySelector('[role="alert"], .mat-mdc-snack-bar-label, simple-snack-bar')?.innerText?.replace(/\s+/g, ' ').trim() || ''
      return { url: location.href, count: resps.length, busy, sorry, mode, toast, text, contentText, codes }
    }, base)
    res.url = snap1.url
    if (snap1.busy) everSawBusy = true
    if (snap1.count > 0) everSawResponse = true
    if (snap1.count > maxCount) maxCount = snap1.count
    if (snap1.toast) lastToast = snap1.toast
    res.diag = { everSawBusy, everSawResponse, maxCount, lastToast, elapsedSec: Math.round((Date.now() - pollStartedAt) / 1000) }
    if (snap1.sorry) throw new Error('captcha_during_gen')
    if (!snap1.count && limitNotice(lastToast)) throw new Error('limit_reached')
    const isFreshAppUrl = /^https:\/\/gemini\.google\.com\/app\/?(?:\?.*)?$/i.test(snap1.url)
    if (snap1.count === 0 && !snap1.busy && isFreshAppUrl) {
      noStartPolls++
      if (noStartPolls >= 6) {
        res.dropDbg = await page.evaluate(() => ({ boxLen: (document.querySelector('rich-textarea div[contenteditable="true"],[data-test-id="prompt-input"][contenteditable="true"]')?.innerText || '').length, sendBtns: [...document.querySelectorAll('button[aria-label*="보내기"],button[aria-label="Send message"]')].map((b) => [b.getAttribute('aria-label'), b.disabled, b.getAttribute('aria-disabled'), b.className.slice(-80)]), inputBtns: [...(document.querySelector('rich-textarea')?.closest('.input-area-container, .input-area, form, fieldset') || document.body).querySelectorAll('button')].slice(-12).map((b) => b.getAttribute('aria-label')), tail: document.body.innerText.slice(-600) })).catch((e) => String(e)) // 전송 유실 원인 확인용
        throw new Error((everSawBusy || everSawResponse) ? 'stream_aborted_reset' : 'send_dropped_no_chat')
      }
    } else {
      noStartPolls = 0
    }
    if (snap1.count === 0 && snap1.busy && isFreshAppUrl) {
      zeroCountBusyPolls++
      if (zeroCountBusyPolls >= stuckPolls) throw new Error('stuck_busy_no_response')
    } else {
      zeroCountBusyPolls = 0
    }
    const body1 = extractBodyAfterHeader(snap1.text)
    if (snap1.count >= 1 && !snap1.busy && !isPendingText(snap1.text, body1)) {
      if (snap1.text === prevText) {
        stableCount++
        if (stableCount >= 3) break
      } else {
        prevText = snap1.text
        stableCount = 0
      }
      pendingStallCount = 0
    } else {
      prevText = snap1.text
      stableCount = 0
      if (snap1.count >= 1 && !snap1.busy && isPendingText(snap1.text, body1)) {
        if (snap1.text === pendingText) {
          pendingStallCount++
          if (pendingStallCount >= 18) throw new Error('stalled_pending_no_busy')
        } else {
          pendingText = snap1.text
          pendingStallCount = 0
        }
      } else {
        pendingStallCount = 0
      }
    }
  }

  if (!snap1 || snap1.count < 1 || !snap1.text.trim()) throw new Error('timeout_no_response')
  if (snap1.busy) throw new Error('timeout_still_busy')

  // 회수 시 사고 수준 확인
  const postMode = await page.evaluate(async () => {
    const btn = () => document.querySelector('button[aria-label*="모드 선택"], button[aria-label*="mode picker"], button[data-test-id="bard-mode-menu-button"]')
    const label = btn()?.getAttribute('aria-label') || ''
    if (/(높음|High|낮음|Low)/i.test(label)) return label
    const tap = (e) => {
      for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
        e.dispatchEvent(new (t.startsWith('pointer') ? PointerEvent : MouseEvent)(t, { bubbles: true, cancelable: true, view: window, button: 0 }))
      }
    }
    const w = (ms) => new Promise((r) => setTimeout(r, ms))
    if (!btn()) return label
    tap(btn())
    await w(700)
    const checked = [...document.querySelectorAll('[role=menuitemradio][aria-checked="true"],[role=menuitem][aria-checked="true"]')]
      .map((e) => e.innerText.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    return `${label} [${checked.join(' / ')}]`.trim()
  })

  const rawPath = `${prefix}.gem-raw.txt`
  await fs.writeFile(rawPath, snap1.text, 'utf8')

  const rawText = snap1.text
  const cleanText = (snap1.contentText || extractBodyAfterHeader(rawText)).trim()
  const isLimit = limitNotice(rawText)
    || (expectHigh && /(?:Neon|네온|Helium|헬륨)\s*(?:낮음|Low)|\bFlash\b/i.test(postMode.split(' [', 1)[0]))
    // 응답 중 높음 한도가 차면 이름표가 「Neon 모드」로 바뀌고 낮음은 체크 항목([… / 낮음 …])에만 남는다(26.12.04 aamir-khan이 낮음으로 작성된 사고).
    || (expectHigh && /[[/]\s*(?:낮음|Low)(?:\s|\]|$)/i.test(postMode.slice(postMode.indexOf(' ['))))
  const isWebBlocked = checkWebBlocked && WEB_BLOCKED.test(rawText)
  const isTransient = /An error occurred|Something went wrong|문제가 발생했습니다|오류가 발생했습니다|오류가 발생한 것 같습니다|요청을 처리하는 데 어려움이 있습니다|다른 작업을 도와드릴까요|대신 다른 것을 도와드릴까요/.test(rawText) && rawText.length < 300

  let parsed = null
  let ko = ''
  if (outputMode === 'json') {
    for (const cb of [...(snap1.codes || [])].reverse()) {
      parsed = extractJsonWithKo(cb, slug)
      if (parsed) break
    }
    if (!parsed) parsed = extractJsonWithKo(rawText, slug)
    ko = typeof parsed?.ko === 'string' ? parsed.ko.trim() : ''
    res.koLen = [...ko].length
  }
  const textPath = outputMode === 'text' ? `${prefix}.gem-text.txt` : null
  if (textPath) await fs.writeFile(textPath, cleanText + '\n', 'utf8')
  res.textLen = [...cleanText].length

  let sourcesPath = null
  let sourcesText = ''
  const shouldFollowUp = Boolean(followUpPrompt) && !isLimit && !isWebBlocked && !isTransient && (outputMode === 'text' ? cleanText.length > 0 : Boolean(ko))
  if (shouldFollowUp) {
    const followPre = await page.evaluate(() => {
      const box = document.querySelector('rich-textarea div[contenteditable="true"],[data-test-id="prompt-input"][contenteditable="true"]')
      if (!box) return { ok: false, why: 'no_box_follow' }
      box.focus()
      return { ok: true }
    })
    let followSend = followPre
    if (followPre.ok) {
      await page.keyboard.insertText(followUpPrompt)
      await page.waitForTimeout(1000)
      const clicked = await page.evaluate(async () => {
        const w = (ms) => new Promise((r) => setTimeout(r, ms))
        const box = document.querySelector('rich-textarea div[contenteditable="true"],[data-test-id="prompt-input"][contenteditable="true"]')
        const sendBtn = document.querySelector('button[aria-label*="보내기"],button[aria-label="Send message"]')
        if (!sendBtn || sendBtn.disabled) return { ok: true, needEnter: true }
        sendBtn.click()
        await w(1200)
        return { ok: true, needEnter: (box?.innerText || '').trim().length > 0 }
      })
      if (clicked.needEnter) {
        await page.evaluate(() => {
          document.querySelector('rich-textarea div[contenteditable="true"],[data-test-id="prompt-input"][contenteditable="true"]')?.focus()
        })
        await page.keyboard.press('Enter')
      }
      await page.waitForTimeout(2500)
      followSend = { ok: true }
    }

    if (followSend.ok) {
      const sDeadline = Date.now() + 600000
      let prev2 = ''
      let st2 = 0
      while (Date.now() < sDeadline) {
        await page.waitForTimeout(5000)
        const sSnap = await page.evaluate((base) => {
          const resps = [...document.querySelectorAll('model-response')].slice(base)
          const busy = Boolean(document.querySelector('button[aria-label="대답 생성 중지"],button[aria-label^="Stop"]'))
          const r1 = resps[1]
          return { count: resps.length, busy, text: r1?.innerText || '', contentText: r1?.querySelector('message-content, .model-response-text')?.innerText || '' }
        }, base)
        if (sSnap.count >= 2 && !sSnap.busy && !isPendingText(sSnap.text, extractBodyAfterHeader(sSnap.text))) {
          if (sSnap.text === prev2) {
            st2++
            if (st2 >= 3) { sourcesText = (outputMode === 'text' && sSnap.contentText ? sSnap.contentText : sSnap.text).trim(); break }
          } else {
            prev2 = sSnap.text
            st2 = 0
          }
        } else {
          prev2 = sSnap.text
          st2 = 0
        }
      }
      if (sourcesText) {
        sourcesPath = outputMode === 'text' ? `${prefix}.gem-followup.txt` : `${prefix}.gem-sources.txt`
        await fs.writeFile(sourcesPath, sourcesText + '\n', 'utf8')
      }
    }
  }

  const why = isLimit
    ? 'limit_reached'
    : isWebBlocked
      ? 'web_blocked'
      : isTransient
        ? 'transient_error'
        : outputMode === 'json' && parsed === null
          ? 'no_json_output'
          : outputMode === 'text' && !cleanText
            ? 'empty_text'
            : ''

  res.ok = !why
  res.why = why || (outputMode === 'text' ? 'text_ready' : (ko ? 'ko_ready' : 'empty_ko'))
  res.sourcesLen = sourcesText.length

  const bodyRecord = {
    ok: res.ok,
    why: res.why,
    slug,
    outputMode,
    profileId,
    account: preCheck.account,
    preMode: res.mode,
    googleSearch: res.googleSearch ?? null,
    postMode,
    url: res.url,
    ...(outputMode === 'text' ? { text: cleanText, textPath } : { ko }),
    webBlocked: isWebBlocked,
    limitWhy: isLimit ? rawText.slice(0, 200) : null,
    errorWhy: isTransient ? rawText.slice(0, 200) : null,
    rawPath,
    sourcesPath,
    at: new Date().toISOString(),
  }
  await fs.writeFile(`${prefix}.gem-body.json`, JSON.stringify(bodyRecord, null, 2), 'utf8')
  if (!q.has('attempt') && res.ok && job.outFile && outputMode === 'text') {
    await fs.mkdir(path.dirname(job.outFile), { recursive: true })
    await fs.writeFile(job.outFile, cleanText + '\n', 'utf8')
  }
  if (!q.has('attempt') && res.ok && job.followUpFile && sourcesText) {
    await fs.mkdir(path.dirname(job.followUpFile), { recursive: true })
    await fs.writeFile(job.followUpFile, sourcesText + '\n', 'utf8')
  }
} catch (e) {
  res.why = String(e?.message || e).slice(0, 240)
  await fs.writeFile(`${prefix}.gem-body.json`, JSON.stringify({ ...res, at: new Date().toISOString() }, null, 2), 'utf8').catch(() => {})
} finally {
  if (task && res.why === 'limit_reached') await reportGemini(profileId, 'limit').catch(() => {})
  if (task) try { await task.finish({ keep: [] }) } catch {}
}

if (!q.has('attempt')) console.log(JSON.stringify(res))
export { res, prefix }

// Gemini 웹의 「설정 > 사용량 한도」(/usage) 화면을 프로필별로 읽어 요금제·현재 사용량·주간 한도와 초기화 시각을 기록한다.
// 실행: ego-browser nodejs -e "await import('file:///C:/project/feelandnote/scripts/browser/reading-way-web/ego-gemini-usage.mjs')"
// 프로필 지정: ...?profiles=Profile%2026,Profile%2010  (없으면 ego-pool-probe.mjs 결과에서 Gemini 사용 가능(ready) 프로필)
// 높음 메뉴 가용(ego-pool-probe)과 남은 사용량(이 파일)은 다른 정보다. 계정을 고를 때 둘을 함께 본다.
const fs = await import('node:fs/promises')
const W = 'C:/Users/webco/AppData/Local/Temp/feelandnote/rw-chrome'
const OUT = `${W}/ego-gemini-usage.json`
const EXCLUDED = new Set(['Profile 3']) // 사용자 지시로 쓰지 않는 프로필

const q = new URL(import.meta.url).searchParams
let ids = (q.get('profiles') || '').split(',').map((s) => s.trim()).filter(Boolean)
if (!ids.length) {
  const pool = JSON.parse(await fs.readFile(`${W}/ego-pool-status.json`, 'utf8'))
  ids = pool.results.filter((r) => r.gem?.ready).map((r) => r.pid)
}
ids = ids.filter((id) => !EXCLUDED.has(id))

export function parseUsage(text) {
  const t = String(text || '')
  const i = t.lastIndexOf('사용량 한도')
  const s = i >= 0 ? t.slice(i) : t
  const pct = (block) => block?.match(/(\d+)%\s*사용됨/)?.[1]
  const reset = (block) => block?.match(/([^\n]*?)에\s*초기화/)?.[1]?.trim()
  const cur = s.match(/현재 사용량([\s\S]*?)(?=주간 한도|$)/)?.[1]
  const week = s.match(/주간 한도([\s\S]*?)(?=업그레이드|사용량 설정|$)/)?.[1]
  return {
    plan: s.split('\n').map((l) => l.trim()).filter(Boolean)[1] || null,
    currentPct: pct(cur) != null ? Number(pct(cur)) : null,
    currentReset: reset(cur) || null,
    weeklyPct: pct(week) != null ? Number(pct(week)) : null,
    weeklyReset: reset(week) || null,
  }
}

if (typeof taskSpace !== 'function') {
  console.log('ego-browser nodejs 안에서 실행한다')
} else {
  const results = []
  for (const pid of ids) {
    const row = { pid }
    let task
    try {
      task = await taskSpace(`rw-usage-${Date.now().toString(36)}-${pid.replace(/\s+/g, '')}`, { profileId: pid })
      const page = (await task.pages())[0] ?? (await task.newPage())
      await page.goto('https://gemini.google.com/usage?hl=ko', { timeout: 30000 })
      await page.waitForTimeout(4000)
      const snap = await page.evaluate(() => ({
        url: location.href,
        acct: document.querySelector('a[aria-label*="@"]')?.getAttribute('aria-label')?.match(/\(([^)]+@[^)]+)\)/)?.[1] || null,
        text: document.body.innerText,
      }))
      row.account = snap.acct
      if (/accounts\.google\.com|google\.com\/sorry/.test(snap.url)) row.why = 'signed_out_or_sorry'
      else Object.assign(row, parseUsage(snap.text))
      if (row.currentPct == null && !row.why) row.why = 'no_usage_text'
    } catch (e) {
      row.why = String(e?.message || e).slice(0, 160)
    } finally {
      if (task) try { await task.finish({ keep: [] }) } catch {}
    }
    results.push(row)
    console.log(`${pid} | ${row.account || '-'} | ${row.plan || '-'} | 현재 ${row.currentPct ?? '?'}% (${row.currentReset || '-'}) | 주간 ${row.weeklyPct ?? '?'}% (${row.weeklyReset || '-'})${row.why ? ' | ' + row.why : ''}`)
  }
  await fs.writeFile(OUT, JSON.stringify({ at: new Date().toISOString(), results }, null, 2), 'utf8')
  console.log('USAGE_SAVED', OUT)
}

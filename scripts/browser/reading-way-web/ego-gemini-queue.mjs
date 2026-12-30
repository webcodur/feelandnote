// 여러 인물의 독서방식 조사를 ego 계정들에 나눠 보낸다. 인물마다 계정을 바꾸고 칸 수를 제한한다.
// 사용(저장소 루트): node scripts/browser/reading-way-web/ego-gemini-queue.mjs <명단.txt> <결과 폴더 절대경로> --profiles 26,1 [--lanes 3] --step search|write
// search는 검색 자료(<slug>.gem-search.txt)를 모으고, write는 그 자료를 붙인 새 대화에서 높음으로 원고를 받는다.
// 명단은 한 줄에 slug 하나이며 packets/<slug>.txt가 있어야 한다. 결과 폴더에 성공 기록이 있는 인물은 건너뛴다.
import fs from 'node:fs'
import { spawn } from 'node:child_process'
import { R, W } from './paths.mjs'
import { allowedProfiles } from '../gemini-accounts.mjs'
const MAX_LANES = 3 // 여덟 칸을 한꺼번에 열었을 때 로봇 확인이 떴다
// 연속 실패가 이만큼 쌓이면 모두 멈춘다. 높음 원고는 서버 오류가 섞여 나와 한 인물을 여러 번 보낸다
const LIMITS = { search: { fails: 6, tries: 2 }, write: { fails: 30, tries: 6 } }
const [list, out, ...rest] = process.argv.slice(2)
const opt = (k, d) => (rest.includes(k) ? rest[rest.indexOf(k) + 1] : d)
const accounts = allowedProfiles(opt('--profiles', '').split(',').filter(Boolean).map((p) => 'Profile ' + p))
const step = opt('--step', 'search')
const lanes = Math.min(Number(opt('--lanes', MAX_LANES)), MAX_LANES, accounts.length)
fs.mkdirSync(out, { recursive: true })
const record = (s) => { try { return JSON.parse(fs.readFileSync(`${out}/${s}.${step}.json`, 'utf8')) } catch { return {} } }
const done = (s) => record(s).ok === true
const writePacket = (slug) => {
  const found = fs.readFileSync(`${out}/${slug}.gem-search.txt`, 'utf8').split('사용한 검색어')[0].replace(/\n\s*\n+/g, '\n')
  const packet = fs.readFileSync(`${W}/packets/${slug}.txt`, 'utf8').replace(/^참조 링크: .*\n/m, '').replace('위 링크를 직접 읽고 필요한 추가 조사도 직접 해서 이 인물의', '위 자료만으로 이 인물의')
  const file = `${out}/${slug}.write.txt`
  fs.writeFileSync(file, `아래 요청과 자료로 독서 방식 원고를 써 주세요. 웹 검색은 하지 말고 자료에 있는 사실만 쓰세요. 확인되지 않았다고 적힌 내용은 빼 주세요. 책을 하나씩 나열하지 말고 읽는 방식이 드러나게 써 주세요. 한국인이 한국어로 쓴 글답게 주의해서 작성해 주세요. 자료가 적으면 짧게 쓰고, 쓸 근거가 전혀 없을 때만 ko를 빈 문자열로 주세요.\n\n[자료]\n${found}\n\n${packet}`)
  return file
}
const queue = fs.readFileSync(list, 'utf8').split(/\s+/).filter((s) => s && !done(s))
const tried = {}
let fails = 0, stop = null
const log = (o) => fs.appendFileSync(`${out}/queue.jsonl`, JSON.stringify({ at: new Date().toISOString(), ...o }) + '\n')
const run = (slug, profileId) => new Promise((resolve) => {
  const job = `${out}/${slug}.job.json`
  fs.writeFileSync(job, JSON.stringify({ slug, profileId, modelPref: 'auto', outDir: out, askSources: false, timeoutMs: 200000, searchTimeoutMs: 120000, ...(step === 'search' ? { packetPath: `${W}/packets/${slug}.txt`, searchFirst: true, searchOnly: true } : { packetPath: writePacket(slug) }) }))
  const p = spawn('ego-browser', ['nodejs', '-e', `await import('file:///${R}/scripts/browser/reading-way-web/ego-gemini-run.mjs?job=${encodeURIComponent(job).replace(/'/g, '%27')}')`], { windowsHide: true })
  let buf = ''
  p.stdout.on('data', (d) => { buf += d }); p.stderr.on('data', (d) => { buf += d })
  const timer = setTimeout(() => p.kill(), 1200000)
  p.on('error', (e) => { clearTimeout(timer); resolve({ ok: false, why: 'spawn:' + e.message }) })
  p.on('close', () => { clearTimeout(timer); const m = buf.match(/^\{.*\}$/m); resolve(m ? JSON.parse(m[0]) : { ok: false, why: 'no_result:' + buf.slice(-200) }) })
})
async function lane() {
  while (!stop && queue.length && accounts.length) {
    const slug = queue.shift(), account = accounts.shift()
    const r = await run(slug, account)
    if (/^search_(ready|nothing_found)$/.test(r.why || '')) r.ok = true
    fs.writeFileSync(`${out}/${slug}.${step}.json`, JSON.stringify({ ...r, account }))
    log({ step, slug, account, ok: r.ok, why: r.why, koLen: r.koLen, mode: r.mode })
    if (/captcha|sorry|policy_stop/.test(r.why || '')) stop = r.why
    // 한도·로그아웃·모드 잠금은 이 회차에서 그 계정을 뺀다
    if (r.ok || !/^(limit_reached|signed_out|verification_required|no_input_box|mode_failed)/.test(r.why || '')) accounts.push(account)
    if (r.ok) { fails = 0; continue }
    if (/^(mode_failed|no_input_box|signed_out|limit_reached)/.test(r.why || '')) { queue.push(slug); continue } // 계정 탓이라 인물의 시도로 세지 않는다
    if (++fails >= LIMITS[step].fails) stop = stop || 'too_many_failures'
    tried[slug] = (tried[slug] || 0) + 1
    if (tried[slug] < LIMITS[step].tries) queue.push(slug)
  }
}
await Promise.all(Array.from({ length: lanes }, lane))
log({ end: stop || (queue.length ? 'no_accounts_left' : 'done'), left: queue })

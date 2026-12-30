// 웹 Gemini에 써도 되는 ego 프로필과 계정마다 지키는 속도. 목록은 영상 저장소의 gem-profiles.json `use` 하나가 쥔다. 읽지 못하면 아무 계정도 쓰지 않는다.
// 목록을 늘리는 것은 사용자만 한다. 구글이 막은 계정은 넣지 않는다.
// 요청을 보내기 전에 waitGeminiTurn으로 차례를 받고, 거절 문구는 reportGemini로 알린다. 차례 기록은 모든 도구가 함께 쓴다.
import fs from 'node:fs'
export const GEMINI_PROFILES = JSON.parse(fs.readFileSync('D:/feelandnote/video/shorts/gem-profiles.json', 'utf8')).use
// 이메일로 계정을 가리는 도구(agy 순환, Aside)가 쓰는 계정. 이 도구들은 아래 속도 제한을 거치지 않아 늘리지 않는다
export const GOOGLE_ACCOUNTS = new Set(['webcodur.tk001@gmail.com', 'webcodur@gmail.com'])
export function assertGoogleAccount(email) {
  if (!GOOGLE_ACCOUNTS.has(String(email).toLowerCase())) throw new Error('보류한 구글 계정이거나 계정을 확인하지 못했다. 요청을 보내지 않는다')
}
export const allowedProfiles = (ids) => ids.filter((id) => GEMINI_PROFILES.includes(id))
export function assertGeminiProfile(id) {
  if (!GEMINI_PROFILES.includes(id)) throw new Error(`보류한 구글 계정이다: ${id}. 웹 Gemini는 ${GEMINI_PROFILES.join('·')}만 쓴다`)
}

const MIN = 60000, HOUR = 60 * MIN
// 우리가 정한 속도다. 구글이 밝힌 안전 기준이 아니다
export const GEMINI_PACE = {
  gapMs: [4 * MIN, 8 * MIN], // 같은 계정의 요청 사이
  apartMs: MIN, // 다른 계정끼리도 띄우는 간격
  perDay: 30, // 계정마다 24시간 동안 보내는 수
  restMs: 5 * HOUR, // 한도에 걸린 계정이 쉬는 시간
}
const STATE = 'D:/feelandnote/video/tmp/gem-turns.json'
const LOCK = STATE + '.lock'
const POLICY = /악용 방지|보안 필터|정책[^.]{0,12}위반|서비스 제한 검토|service restriction|circumvent|violate Google/i
const LIMIT = /한도|limit/i
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// 차례를 정한다. 고친 state와 기다릴 시간을 준다. 보낼 수 없으면 why만 준다
export function planTurn(state, id, now, random = Math.random()) {
  if (state.stop) return { why: 'policy_stop' }
  if (state.rest?.[id] > now) return { why: 'limit_reached' }
  const turns = Object.fromEntries(Object.entries(state.turns ?? {}).map(([k, v]) => [k, v.filter((t) => t > now - 24 * HOUR)]))
  const mine = turns[id] ?? []
  if (mine.length >= GEMINI_PACE.perDay) return { why: 'limit_reached' }
  let at = Math.max(now, state.next?.[id] ?? 0)
  for (const t of Object.values(turns).flat().sort((a, b) => a - b)) if (Math.abs(at - t) < GEMINI_PACE.apartMs) at = t + GEMINI_PACE.apartMs
  const [lo, hi] = GEMINI_PACE.gapMs
  return { wait: at - now, state: { ...state, turns: { ...turns, [id]: [...mine, at] }, next: { ...state.next, [id]: at + lo + random * (hi - lo) } } }
}

const read = () => (fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : {})
async function change(fn) {
  for (let i = 0; ; i++) {
    try { fs.mkdirSync(LOCK); break } catch (e) {
      if (e.code !== 'EEXIST' && e.code !== 'EPERM') throw e
      if (i > 100) throw new Error(`제미니 차례 기록이 잠겨 있다: ${LOCK}`)
      await sleep(100)
    }
  }
  try {
    const next = fn(read())
    if (next) { fs.writeFileSync(STATE + '.new', JSON.stringify(next, null, 1)); fs.renameSync(STATE + '.new', STATE) }
  } finally { fs.rmdirSync(LOCK) }
}

// 요청 바로 앞에서 부른다. 차례가 올 때까지 기다린다. 쉬는 계정은 limit_reached, 정책 제한이 떴으면 policy_stop으로 던진다
export async function waitGeminiTurn(id) {
  assertGeminiProfile(id)
  let plan
  await change((s) => (plan = planTurn(s, id, Date.now())).state)
  if (plan.why) throw new Error(plan.why)
  await sleep(plan.wait)
  if (read().stop) throw new Error('policy_stop')
}

// 거절 화면의 글을 알린다. 정책 제한이면 모든 계정을 멈춘다. 푸는 것은 사용자가 확인한 뒤 gem-turns.json의 stop을 지워서 한다
export async function reportGemini(id, text) {
  if (POLICY.test(text)) { await change((s) => ({ ...s, stop: { id, at: new Date().toISOString() } })); return 'policy_stop' }
  if (LIMIT.test(text)) { await change((s) => ({ ...s, rest: { ...s.rest, [id]: Date.now() + GEMINI_PACE.restMs } })); return 'limit_reached' }
  return null
}

// 먼저 차례가 오는 계정부터 늘어놓는다
export function byTurn(ids) {
  const next = read().next ?? {}
  return [...ids].sort((a, b) => (next[a] ?? 0) - (next[b] ?? 0))
}

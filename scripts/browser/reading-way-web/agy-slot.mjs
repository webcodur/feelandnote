// agyCall에 프로세스 간 동시 실행 상한을 건다(한 계정에 호출이 몰리면 30분 시간 초과가 잇따른다, 26.11.15).
// 슬롯은 OS 임시 폴더의 feelandnote/agy-slots/<n> 디렉터리를 mkdir로 잡고, 죽은 PID의 슬롯은 회수한다. 상한: AGYQ_MAX(기본 3).
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { pathToFileURL } from 'node:url'
const { agyCall: raw } = await import(new URL('../../../.agents/skills/agy-antigravity/scripts/agy-call.mjs', import.meta.url).href)
// 26.11.15 동시 호출 4개 + 크롬 탭 9개로 컴퓨터가 멈춰 재부팅했다. 여유 메모리 6GB 미만이면 새 호출을 띄우지 않는다. 기본 상한은 사용자 승인으로 3(26.11.15 23시).
const DIR = path.join(os.tmpdir(), 'feelandnote', 'agy-slots'), MAX = Number(process.env.AGYQ_MAX || 3), MIN_FREE = Number(process.env.AGYQ_MIN_FREE_MB || 6144)
const STALE_MS = 6 * 60 * 60e3
fs.mkdirSync(DIR, { recursive: true })
const alive = pid => { try { process.kill(pid, 0); return true } catch { return false } }
async function take() {
  for (;;) {
    if (os.freemem() / 1048576 < MIN_FREE) { await new Promise(r => setTimeout(r, 30000)); continue }
    for (let n = 0; n < MAX; n++) {
      const d = `${DIR}/${n}`
      try { fs.mkdirSync(d); fs.writeFileSync(`${d}/pid`, String(process.pid)); return d } catch {
        // 죽은 호출의 PID를 다른 프로그램이 물려받으면 alive만으로는 자리가 영영 안 풀린다. 어떤 호출보다 오래된 자리는 버려진 것으로 본다.
        try { const pid = Number(fs.readFileSync(`${d}/pid`, 'utf8')); if (pid && (!alive(pid) || Date.now() - fs.statSync(`${d}/pid`).mtimeMs > STALE_MS)) fs.rmSync(d, { recursive: true }) } catch {}
      }
    }
    await new Promise(r => setTimeout(r, 5000 + Math.random() * 5000))
  }
}
// 독서방식 agy 호출은 Neon과 Helium만 쓴다. 기본은 Neon 높음이고 RW_MODEL로 Helium을 고른다.
// 계정 순환(AGY_ALLOW_SWITCH)은 Hydrogen High로 고정되므로 독서방식에서는 받지 않는다.
if (process.env.AGY_ALLOW_SWITCH === '1') throw new Error('독서방식은 계정 순환을 쓰지 않는다: AGY_ALLOW_SWITCH를 끈다')
const NEON = 'gemini-4-neon-high', HELIUM = 'gemini-helium-high'
const assertAllowed = m => { if (!/^gemini-(4-neon|helium)-/.test(m ?? '')) throw new Error(`독서방식은 Neon·Helium만 쓴다: ${m}`) }
export const RW_AGY_MODEL = process.env.RW_MODEL || NEON
assertAllowed(RW_AGY_MODEL)
export async function agyCall(prompt, opt) {
  assertAllowed(process.env.AGYQ_MODEL || opt?.model || RW_AGY_MODEL)
  const d = await take()
  // AGYQ_MODEL: 호출부를 고치지 않고 모델만 바꿔 잇는다. 허용 모델은 같다.
  // 현재 CLI 계정에 그 모델이 없으면 다른 허용 모델로 한 번 다시 부른다. 실제 모델은 stderr에 남긴다.
  const o = { ...opt, model: process.env.AGYQ_MODEL || opt?.model || RW_AGY_MODEL }
  // 한도 소진 오류가 재설정까지 10분 이내면 기다렸다 두 번까지 다시 부른다(26.11.15 「Resets in 7s」로 40분 넘게 돈 조사 두 건을 잃었다).
  const resetWait = msg => { const m = String(msg).match(/Individual quota reached[\s\S]*?Resets in (?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/); if (!m) return -1; const s = (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0); return s <= 600 ? s : -1 }
  try {
    for (let k = 0; ; k++) {
      try { return await raw(prompt, o) } catch (e) {
        const w = resetWait(e.message)
        if (w >= 0 && k < 2) { console.error(JSON.stringify({ event: 'agyq_quota_wait', seconds: w + 10 })); await new Promise(r => setTimeout(r, (w + 10) * 1000)); continue }
        if (!/not recognized as a known model/.test(String(e.message))) throw e
        const to = /neon/.test(o.model) ? HELIUM : NEON
        console.error(JSON.stringify({ event: 'agyq_model_fallback', from: o.model, to }))
        return await raw(prompt, { ...o, model: to })
      }
    }
  } finally { fs.rmSync(d, { recursive: true, force: true }) }
}

// 모델 응답에서 JSON 객체 하나를 꺼낸다. 코드 블록을 먼저 보고, 없으면 첫 '{'에서 시작해 처음으로 완결되는 객체를 쓴다.
// 26.11.15 첫 '{'~마지막 '}' 정규식이 JSON 뒤에 붙은 설명까지 삼켜 파싱에 실패했다.
export function jsonOf(text) {
  const fence = String(text).match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/)
  if (fence) try { return JSON.parse(fence[1]) } catch {}
  const s = String(text), start = s.indexOf('{')
  if (start < 0) throw Error('JSON 객체 없음')
  for (let i = s.indexOf('}', start); i >= 0; i = s.indexOf('}', i + 1)) { try { return JSON.parse(s.slice(start, i + 1)) } catch {} }
  throw Error('JSON 파싱 실패')
}

// 범용 Gemini 웹채팅 질의 CLI·모듈. 독서 방식·책 소개뿐 아니라 대본 다듬기, 번역, 요약, 검수 등 자유 질의에 쓴다.
// 내부적으로 ego-gemini-pool.mjs → ego-gemini-run.mjs 를 호출하므로 ego 프로필 순환·모델 선택·한도 감지를 그대로 재사용한다.
//
// 사용 예:
//   node scripts/browser/gemini-web-ask.mjs --prompt-file in.txt --out out.md --profiles "Profile 26,Profile 4"
//   node scripts/browser/gemini-web-ask.mjs --prompt "한 줄 요약해 줘" --profiles-file D:/feelandnote/video/shorts/gem-profiles.json
//   node scripts/browser/gemini-web-ask.mjs --prompt-file in.txt --format json --model neon --out out.json
//
// 주요 옵션:
//   --prompt <text> | --prompt-file <path>
//   --instruction <text> | --instruction-file <path>
//   --follow-up <text> | --follow-up-file <path>   (같은 대화에서 2차 질문)
//   --follow-up-out <path>
//   --out <path>                                   (없으면 stdout에 응답 본문 출력)
//   --slug <id>
//   --format text|json                             (기본 text)
//   --profile <Profile N>                          (단일 프로필 고정)
//   --profiles <p1,p2,...> | --profiles-file <json> (JSON의 use 또는 paidProfileIds+freeProfileIds 사용)
//   --model auto|neon|neon-mid|neon-low|helium|any|default (기본 auto)
//   --hl ko|en                                     (기본 ko)
//   --timeout-sec <N>                              (기본 text=360, json=1620)
//   --check-web-blocked                            (text 모드에서도 웹 검색 차단 문구를 실패로 판정)
//   --out-dir <dir>                                (중간 기록 폴더, 기본 OS TEMP/feelandnote/gemini-web-ask)
import fs from 'node:fs/promises'
import { spawn } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { GEMINI_PACE } from './gemini-accounts.mjs'

const POOL_SCRIPT = path.resolve(import.meta.dirname, 'reading-way-web', 'ego-gemini-pool.mjs')
const DEFAULT_OUT_DIR = path.join(os.tmpdir(), 'feelandnote', 'gemini-web-ask').replace(/\\/g, '/')
const VALID_FORMATS = new Set(['text', 'json'])
const VALID_MODELS = new Set(['auto', 'neon', 'neon-mid', 'neon-low', 'helium', 'any', 'default'])

export function parseProfilesList(raw) {
  return [...new Set(String(raw || '').split(',').map((s) => s.trim()).filter(Boolean))]
}

export async function loadProfilesFromFile(filePath, { exclude = [] } = {}) {
  const data = JSON.parse(await fs.readFile(filePath, 'utf8'))
  const skip = new Set(exclude)
  const list = Array.isArray(data)
    ? data
    : [...(data.paidProfileIds ?? []), ...(data.freeProfileIds ?? []), ...(data.use ?? [])]
  return [...new Set(list.map((x) => (typeof x === 'string' ? x : x?.id)).filter((id) => id && !skip.has(id)))]
}

export function buildGeminiWebJob(opts) {
  const outputMode = opts.format || 'text'
  if (!VALID_FORMATS.has(outputMode)) throw new Error(`Invalid format: ${outputMode}`)
  const modelPref = opts.model || 'auto'
  if (!VALID_MODELS.has(modelPref)) throw new Error(`Invalid model: ${modelPref}`)
  if (!opts.prompt && !opts.promptFile) throw new Error('prompt or promptFile is required')
  if (opts.prompt && opts.promptFile) throw new Error('Provide only one of prompt or promptFile')

  const slug = String(opts.slug || `ask-${Date.now().toString(36)}`).replace(/[^\w.-]+/g, '-')
  const outDir = path.resolve(opts.outDir || DEFAULT_OUT_DIR).replace(/\\/g, '/')
  const profileId = opts.profile || undefined
  const profiles = profileId ? [] : [...new Set(opts.profiles ?? [])]
  if (!profileId && !profiles.length) throw new Error('Provide --profile, --profiles, or --profiles-file')

  const job = {
    slug,
    outputMode,
    rawPrompt: true,
    modelPref,
    hl: opts.hl || 'ko',
    outDir,
    askSources: false,
    checkWebBlocked: Boolean(opts.checkWebBlocked),
    sendsLog: null,
    taskPrefix: 'gem-ask',
    timeoutMs: Math.max(60, Number(opts.timeoutSec) || (outputMode === 'text' ? 360 : 1620)) * 1000,
    ...(profileId ? { profileId } : { paidProfileIds: profiles, freeProfileIds: [] }),
    ...(opts.promptFile ? { packetPath: path.resolve(opts.promptFile).replace(/\\/g, '/') } : { prompt: opts.prompt }),
    ...(opts.instruction !== undefined ? { instruction: opts.instruction } : {}),
    ...(opts.followUpPrompt ? { followUpPrompt: opts.followUpPrompt } : {}),
    ...(opts.out ? { outFile: path.resolve(opts.out).replace(/\\/g, '/') } : {}),
    ...(opts.followUpOut ? { followUpFile: path.resolve(opts.followUpOut).replace(/\\/g, '/') } : {}),
    ...(opts.resumeUrl ? { resumeUrl: opts.resumeUrl } : {}),
  }
  return job
}

export async function askGeminiWeb(opts) {
  const job = buildGeminiWebJob(opts)
  await fs.mkdir(job.outDir, { recursive: true })
  const jobPath = path.join(job.outDir, `${job.slug}.job.json`).replace(/\\/g, '/')
  await fs.writeFile(jobPath, JSON.stringify(job, null, 2), 'utf8')

  const poolUrl = new URL(pathToFileURL(POOL_SCRIPT).href)
  poolUrl.search = new URLSearchParams({ job: jobPath })
  const script = `await import(${JSON.stringify(poolUrl.href)})`

  const rawOut = await new Promise((resolve, reject) => {
    const child = spawn('ego-browser', ['nodejs', '-e', script], { windowsHide: true })
    let stdout = ''
    let stderr = ''
    const killMs = job.timeoutMs + 180000 + GEMINI_PACE.gapMs[1] // 차례를 기다리는 시간까지
    const timer = setTimeout(() => {
      child.kill()
      reject(new Error(`ego-browser timed out after ${Math.round(killMs / 1000)}s`))
    }, killMs)
    child.stdout.on('data', (chunk) => { stdout += chunk })
    child.stderr.on('data', (chunk) => { stderr += chunk })
    child.on('error', (err) => { clearTimeout(timer); reject(err) })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (code !== 0 && !stdout.trim()) return reject(new Error(`ego-browser exited ${code}: ${stderr.slice(-300)}`))
      resolve({ code, stdout, stderr })
    })
  })

  const bodyPath = path.join(job.outDir, `${job.slug}.gem-body.json`)
  const body = JSON.parse(await fs.readFile(bodyPath, 'utf8'))
  if (!body.ok) {
    const err = new Error(`gemini_web_failed:${body.why || 'unknown'}`)
    err.result = body
    err.stderr = rawOut.stderr.slice(-400)
    throw err
  }
  return {
    ...body,
    jobPath,
    bodyPath,
    text: body.outputMode === 'text' ? body.text : body.ko,
  }
}

function parseCliArgs(argv) {
  const opts = {}
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--check-web-blocked') opts.checkWebBlocked = true
    else if (a === '--json') opts.printJson = true
    else if (a === '--help' || a === '-h') opts.help = true
    else if (a.startsWith('--')) {
      const val = argv[++i]
      if (val === undefined) throw new Error(`Missing value for ${a}`)
      const key = a.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase())
      opts[key] = val
    }
  }
  return opts
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const opts = parseCliArgs(process.argv.slice(2))
  if (opts.help) {
    console.log((await fs.readFile(new URL(import.meta.url), 'utf8')).split('\nimport ')[0].replace(/^\/\/ ?/gm, ''))
    process.exit(0)
  }
  const instruction = opts.instructionFile
    ? await fs.readFile(path.resolve(opts.instructionFile), 'utf8')
    : opts.instruction
  const followUpPrompt = opts.followUpFile
    ? await fs.readFile(path.resolve(opts.followUpFile), 'utf8')
    : opts.followUp
  const exclude = parseProfilesList(opts.excludeProfiles)
  const profiles = opts.profiles
    ? parseProfilesList(opts.profiles).filter((p) => !exclude.includes(p))
    : opts.profilesFile
      ? await loadProfilesFromFile(path.resolve(opts.profilesFile), { exclude })
      : parseProfilesList(process.env.GEMINI_WEB_PROFILES).filter((p) => !exclude.includes(p))

  const result = await askGeminiWeb({
    slug: opts.slug,
    format: opts.format,
    model: opts.model,
    hl: opts.hl,
    profile: opts.profile,
    profiles,
    prompt: opts.prompt,
    promptFile: opts.promptFile,
    instruction,
    followUpPrompt,
    followUpOut: opts.followUpOut,
    out: opts.out,
    outDir: opts.outDir,
    timeoutSec: opts.timeoutSec,
    checkWebBlocked: opts.checkWebBlocked,
    resumeUrl: opts.resumeUrl,
  })
  if (opts.out && !opts.printJson) {
    console.log(JSON.stringify({ ok: result.ok, why: result.why, slug: result.slug, profileId: result.profileId, account: result.account, postMode: result.postMode, textLen: [...(result.text || '')].length, out: path.resolve(opts.out), url: result.url }))
  } else if (opts.printJson) {
    console.log(JSON.stringify({ ok: result.ok, why: result.why, slug: result.slug, profileId: result.profileId, account: result.account, postMode: result.postMode, textLen: [...(result.text || '')].length, bodyPath: result.bodyPath, out: opts.out ? path.resolve(opts.out) : null, url: result.url }))
  } else {
    console.log(result.text || '')
  }
}

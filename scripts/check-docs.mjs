// 문서 체계 검사. 규칙은 docs/README.md「쓰는 법」이 쥐고, 이 스크립트가 기계로 막는다.
// node scripts/check-docs.mjs            위반 전체
// node scripts/check-docs.mjs --summary  파일별 위반 수만
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, resolve, relative, join, basename, sep } from 'node:path'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const rel = (p) => relative(root, p).split(sep).join('/')
const read = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n')
const summary = process.argv.includes('--summary')

// git이 무시하는 파일은 DB 조회 스냅샷 같은 로컬 산출물이라 문서가 아니다.
const ignored = new Set(execFileSync('git', ['ls-files', '-oi', '--exclude-standard', '--', 'docs', '.agents/skills'], { cwd: root, encoding: 'utf8' })
  .split('\n').filter(Boolean))
const walk = (dir) => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n)
  if (n === 'node_modules' || n.startsWith('.tmp') || ignored.has(rel(p))) return []
  return statSync(p).isDirectory() ? walk(p) : n.endsWith('.md') ? [p] : []
})

const docs = walk(join(root, 'docs'))
const skills = walk(join(root, '.agents', 'skills'))
const rootDocs = ['AGENTS.md', 'CLAUDE.md', 'RESEARCH_RELAY_ALGORITHM.md', 'data/README.md', 'data/celeb/README.md']
  .map((p) => join(root, p)).filter(existsSync)

const errors = []
const err = (file, line, rule, fix) => errors.push({ file: rel(file), line, rule, fix })

// 문서 유형은 위치로 정한다.
const typeOf = (p) => {
  const r = rel(p)
  if (/^docs\/(todo|continuous)\//.test(r)) return basename(r) === 'README.md' ? 'planHub' : 'plan'
  if (basename(r) === 'README.md') return 'hub'
  // 외부 도구·서비스를 다루는 참고 문서. 외부 사실은 바뀌므로 확인 시점과 실측 표기를 사실의 일부로 둔다.
  if (r.startsWith('docs/resource/')) return 'ref'
  if (r.startsWith('docs/')) return 'spec'
  return 'other'
}
const maxLines = { hub: 70, planHub: 70, plan: 80, spec: 300, ref: 300 }

// GitHub 앵커 규칙
const slug = (h) => h.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-')
const anchorsCache = new Map()
const anchorsOf = (p) => {
  if (!anchorsCache.has(p)) {
    const seen = new Map()
    const set = new Set()
    let fence = false
    for (const line of read(p).split('\n')) {
      if (/^\s*```/.test(line)) fence = !fence
      const m = !fence && line.match(/^#{1,6}\s+(.+?)\s*#*$/)
      if (!m) continue
      const base = slug(m[1].replace(/`/g, ''))
      const n = seen.get(base) ?? 0
      set.add(n ? `${base}-${n}` : base)
      seen.set(base, n + 1)
    }
    for (const m of read(p).matchAll(/<a\s+(?:id|name)="([^"]+)"/g)) set.add(m[1])
    anchorsCache.set(p, set)
  }
  return anchorsCache.get(p)
}

const DATE_G = /\b2\d\.[01]?\d\.[0-3]?\d\b|\b20[2-3]\d-[01]\d-[0-3]\d\b|\b2\d\.[01]?\d월|\b20[2-3]\d년 [01]?\d월/g
// 날짜 바로 뒤에 기한 낱말이 붙으면 앞으로의 기한·외부 일정으로 보고 허용한다.
const DEADLINE = /^[^.。]{0,14}?(만료|종료|중단|시행|기한|부터|까지)/
// 참고 문서는 「날짜 + 기준·확인·실측」(외부 사실의 확인 시점)만 허용한다.
const AS_OF = /^[^.。]{0,16}?(기준|확인|실측)/
const hasHistoryDate = (line, asOf = false) => [...line.matchAll(DATE_G)].some((m) => {
  const after = line.slice(m.index + m[0].length)
  return !DEADLINE.test(after) && !(asOf && AS_OF.test(after))
})
const STORY = /\([^)]*(사용자|유저)\s?(지시|지적|방침|결정|판단|확인|승인|정정|청취)[^)]*\)|(사용자|유저)\s?(지적|방침|정정|청취)|(사용자|유저)\s?(지시|결정|판단)\s?[:：—]|사고가 (있었|났)|사고였다|원복했|겪었다/
// 규격에서 「(실측)」은 지난 조사 경위다. 참고 문서에서는 무엇을 재서 나온 값인지 밝히는 근거 표기라 허용한다.
const MEASURED = /\(실측|실측[:)]/
const CALLOUT = /^\s*>\s*(\*\*|\[!|[⚠🔴⛔🟡🟢✅❌💡📌❗])/u
const SECTION_REF = /\d+(?:-\d+)*\s?(?:항|절)(?![가-힣])|「[^」]{1,20}」\s?\d+(?:-\d+)?(?:번|항)?(?![\d가-힣.])/

const checkFile = (p) => {
  const type = typeOf(p)
  const text = read(p)
  const lines = text.replace(/\n$/, '').split('\n')
  let fence = false
  lines.forEach((line, i) => {
    const n = i + 1
    if (/^\s*```/.test(line)) { fence = !fence; return }
    if (fence) return
    if (type === 'spec' || type === 'hub' || type === 'ref') {
      // 코드 표기(`…`) 안의 날짜는 형식 예시·실제 값이므로 보지 않는다.
      if (hasHistoryDate(line.replace(/`[^`]*`/g, ''), type === 'ref')) err(p, n, '날짜', '현재 규칙만 남긴다. 날짜와 경위는 커밋 메시지가 쥔다.')
      // 예문 인용(`> 원문`)은 둔다. 굵은 글씨·경고 기호로 여는 강조 상자는 경위·주석이 쌓이는 자리라 막는다.
      if (CALLOUT.test(line)) err(p, n, '인용줄', '강조 상자를 쓰지 않는다. 경위·주석이면 지우고, 규칙이면 본문 항목으로 쓴다.')
    }
    if (type !== 'other' && (STORY.test(line) || (type !== 'ref' && MEASURED.test(line)))) err(p, n, '경위', '누가 언제 지적했는지 지우고 규칙 한 줄로 쓴다.')
    if (type !== 'other' && SECTION_REF.test(line.replace(/`[^`]*`/g, ''))) err(p, n, '절 번호 인용', '번호는 바뀐다. [문서](경로#앵커) 링크로 가리킨다.')

    for (const m of line.matchAll(/\]\(([^)\s]+)\)/g)) {
      const target = m[1]
      if (/^(https?:|mailto:)/.test(target)) continue
      const [pathPart, anchor] = target.split('#')
      const dest = pathPart ? resolve(dirname(p), decodeURI(pathPart)) : p
      if (!existsSync(dest)) { err(p, n, '깨진 링크', `${target} 가 없다. 옮긴 문서를 찾아 고치거나 링크를 지운다.`); continue }
      if (anchor && dest.endsWith('.md') && !anchorsOf(dest).has(decodeURI(anchor))) err(p, n, '깨진 앵커', `${target} 의 #${anchor} 제목이 없다. 대상 문서의 현재 제목으로 고친다.`)
    }
    for (const m of line.matchAll(/`((?:docs|\.agents\/skills)\/[^`\s]+?\.md)`/g)) {
      if (/[<*{]/.test(m[1])) continue
      if (!existsSync(join(root, m[1]))) err(p, n, '깨진 경로', `${m[1]} 가 없다. 현재 경로로 고친다.`)
    }
  })
  if (maxLines[type] && lines.length > maxLines[type]) {
    err(p, 0, '분량', `${lines.length}줄이다. 한도 ${maxLines[type]}줄. 경위·중복·절차(스킬 몫)를 덜어 낸다.`)
  }
}

for (const p of [...docs, ...skills, ...rootDocs]) checkFile(p)

// 고아: 모든 문서는 자기 폴더(없으면 가장 가까운 상위) README에 걸린다. README는 상위 README에 걸린다.
const hubFor = (dir) => {
  for (let d = dir; d.startsWith(join(root, 'docs')); d = dirname(d)) {
    const h = join(d, 'README.md')
    if (existsSync(h)) return h
  }
  return null
}
for (const p of docs) {
  if (p === join(root, 'docs', 'README.md')) continue
  const isHub = basename(p) === 'README.md'
  const hub = hubFor(isHub ? dirname(dirname(p)) : dirname(p))
  if (!hub) continue
  const hubText = read(hub)
  const needle = isHub ? `${basename(dirname(p))}/` : basename(p)
  if (!hubText.includes(needle)) err(p, 0, '고아', `${rel(hub)} 목록에 걸리지 않았다. 허브에 한 줄 올리거나, 쓰지 않는 문서면 지운다.`)
}

// 코드가 문서 경로를 문자열로 쥐면 그 문서는 있어야 한다. 이름을 바꾸면 코드도 같이 고친다.
let codeRefs = ''
try { codeRefs = execFileSync('git', ['grep', '-n', '--untracked', '-o', '-E', 'docs/[A-Za-z0-9_./-]+\\.md', '--', 'sw', 'scripts', 'tools', 'packages', '.agents', ':!*.md', ':!**/node_modules/**', ':!**/migrations/**'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }) } catch {}
for (const hit of codeRefs.split('\n').filter(Boolean)) {
  const [file, line, ...rest] = hit.split(':')
  const ref = rest.join(':')
  if (ref.includes('...')) continue
  if (!existsSync(join(root, ref))) err(join(root, file), Number(line), '코드 속 문서 경로', `${ref} 가 없다. 현재 문서 경로로 고친다.`)
}

// AGENTS.md는 항상 읽히는 뿌리 파일이다.
const agents = join(root, 'AGENTS.md')
const agentsText = read(agents)
const agentsLines = agentsText.replace(/\n$/, '').split('\n').length
const agentsBytes = Buffer.byteLength(agentsText, 'utf8')
if (agentsLines > 200 || agentsBytes > 20 * 1024) err(agents, 0, '분량', `${agentsLines}줄 ${agentsBytes}바이트다. 한도 200줄·20 KiB. 영역 규칙은 docs로, 절차는 스킬로 옮긴다.`)
agentsText.split('\n').forEach((line, i) => {
  if (hasHistoryDate(line)) err(agents, i + 1, '날짜', '뿌리 파일에 날짜·경위를 두지 않는다.')
  if (/^\s*>/.test(line)) err(agents, i + 1, '인용줄', '규칙만 둔다.')
})
if (!agentsText.includes('docs/README.md')) err(agents, 0, '지도', 'docs/README.md를 가리켜야 한다.')

// 코드가 읽는 문서: docs/README.md 표의 각 행은 읽는 쪽 파일이 실제로 그 문서를 가리켜야 한다.
const indexText = read(join(root, 'docs', 'README.md'))
const tableStart = indexText.indexOf('## ', indexText.indexOf('코드가 읽는 문서') - 5)
if (tableStart >= 0) {
  const section = indexText.slice(tableStart).split('\n## ')[0]
  for (const row of section.split('\n').filter((l) => /^\|.*\.md/.test(l))) {
    const cells = row.split('|').map((c) => c.trim())
    const docPaths = [...cells[1].matchAll(/`([^`]+\.md)`/g)].map((m) => m[1])
    const readers = [...cells.slice(2).join(' ').matchAll(/`([^`]+\.(?:mjs|ts|tsx|js))`/g)].map((m) => m[1])
    for (const d of docPaths) {
      const full = d.startsWith('docs/') ? join(root, d) : join(root, 'docs', d)
      if (!existsSync(full)) { err(join(root, 'docs', 'README.md'), 0, '코드가 읽는 문서', `${d} 가 없다. 읽는 쪽 코드와 표를 함께 고친다.`); continue }
      for (const r of readers) {
        let hits = ''
        try { hits = execFileSync('git', ['grep', '-l', '--untracked', '-F', basename(d), '--', `*${basename(r)}`], { cwd: root, encoding: 'utf8' }) } catch {}
        if (!hits.trim()) err(join(root, 'docs', 'README.md'), 0, '코드가 읽는 문서', `${r} 가 ${basename(d)} 를 더는 읽지 않는다. 표를 고친다.`)
      }
    }
  }
}

if (summary) {
  const byFile = new Map()
  for (const e of errors) byFile.set(e.file, (byFile.get(e.file) ?? 0) + 1)
  ;[...byFile].sort((a, b) => b[1] - a[1]).forEach(([f, c]) => console.log(`${String(c).padStart(4)} ${f}`))
  const byRule = new Map()
  for (const e of errors) byRule.set(e.rule, (byRule.get(e.rule) ?? 0) + 1)
  console.log(`\n${errors.length}건 / ${byFile.size}개 파일:`, [...byRule].map(([r, c]) => `${r} ${c}`).join(', '))
} else {
  for (const e of errors) console.log(`${e.file}${e.line ? `:${e.line}` : ''} [${e.rule}] ${e.fix}`)
  console.log(errors.length ? `\n문서 검사 실패: ${errors.length}건` : `문서 검사 통과: 문서 ${docs.length}개, 스킬 문서 ${skills.length}개`)
}
process.exit(errors.length ? 1 : 0)

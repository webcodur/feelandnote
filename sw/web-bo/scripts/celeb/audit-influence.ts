/**
 * 영향력 근거문 감사(읽기 전용).
 *
 *   pnpm celeb:audit:influence                      # 요약과 앞쪽 결함을 찍는다
 *   pnpm celeb:audit:influence --slugs caravaggio   # 지정 인물이 얽힌 결함만
 *   pnpm celeb:audit:influence --json <file>        # 결함 전체를 파일로 남긴다
 *
 * 판정 규칙은 `scripts/lib/influence-reason-check.ts`가 쥔다.
 */
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { config } from 'dotenv'
import { createClient } from '@feelandnote/db'
import { findInfluenceIssues, INFLUENCE_AXIS_KEYS, influenceToRows } from '../lib/influence-reason-check'
import type { ReasonRow } from '../lib/spectrum-reason-check'

config({ path: path.resolve(process.cwd(), '.env'), quiet: true })
const url = process.env.NEXT_PUBLIC_DB_API_URL
const key = process.env.DB_SECRET_KEY
if (!url || !key) throw new Error('NEXT_PUBLIC_DB_API_URL / DB_SECRET_KEY 없음')
const db = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
const argOf = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined }

async function main() {
  const slugs = (argOf('slugs') ?? '').split(',').map(s => s.trim()).filter(Boolean)
  const columns = INFLUENCE_AXIS_KEYS.flatMap(k => [k, `${k}_exp`]).join(',')
  const rows: ReasonRow[] = []
  let people = 0
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from('celeb_influence').select(`${columns},celebs!inner(slug,gender)`).order('celeb_id').range(from, from + 999)
    if (error) throw new Error(`celeb_influence 조회 실패: ${error.message}`)
    const page = (data ?? []) as unknown as Array<Record<string, unknown> & { celebs: { slug: string; gender: boolean | null } }>
    for (const r of page) rows.push(...influenceToRows(r.celebs.slug, r.celebs.gender, r))
    people += page.length
    if (page.length < 1000) break
  }
  const issues = findInfluenceIssues(rows, slugs.length ? new Set(slugs) : undefined)
  const count: Record<string, number> = {}
  for (const i of issues) count[i.code] = (count[i.code] ?? 0) + 1
  console.log(`영향력 ${people}명 · 결함 ${issues.length}건 ${JSON.stringify(count)}`)
  const out = argOf('json')
  if (out) await writeFile(out, JSON.stringify(issues, null, 1), 'utf8')
  for (const i of issues.slice(0, 40)) console.log(`- ${i.code} · ${i.detail} · ${i.reason_ko ?? ''} · ${i.slugs.slice(0, 6).join(',')}`)
}

main().catch((e) => { console.error(e); process.exit(1) })

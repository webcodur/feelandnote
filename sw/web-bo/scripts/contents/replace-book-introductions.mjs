/**
 * 출판방식·복각본 안내문·발췌문·형식적 문구로 판정된 도서 소개를 검수된 대체 소개 계획 JSON으로 안전하게 교체한다.
 * 기본 실행은 읽기 전용 미리보기이며 --apply를 줄 때만 DB를 갱신한다.
 *
 * 사용법 (sw/web-bo에서):
 *   node --env-file=.env --import tsx scripts/contents/replace-book-introductions.mjs --plan=<plan.json> [--limit=1]
 *   node --env-file=.env --import tsx scripts/contents/replace-book-introductions.mjs --plan=<plan.json> --content-id=<uuid> --apply
 *   node --env-file=.env --import tsx scripts/contents/replace-book-introductions.mjs --plan=<plan.json> --apply
 */
import fs from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { createClient } from '@feelandnote/db'
import { applyBookIntroductionBatch } from './lib/apply-book-intro-changes.mjs'
import { planBookIntroReplacement } from './replace-book-introductions-lib.mjs'

const COLUMNS = 'content_id,locale,title,creator,publisher,isbn,description,sources'

async function main() {
  const { values } = parseArgs({
    strict: true,
    options: {
      plan: { type: 'string' },
      'content-id': { type: 'string', multiple: true },
      limit: { type: 'string' },
      apply: { type: 'boolean' },
      'no-revalidate': { type: 'boolean' },
      help: { type: 'boolean' },
    },
  })

  if (values.help || !values.plan) {
    console.log('replace-book-introductions --plan=FILE [--content-id=UUID] [--limit=N] [--apply] [--no-revalidate]')
    return
  }

  const limit = values.limit === undefined ? Infinity : Number(values.limit)
  if (limit !== Infinity && (!Number.isSafeInteger(limit) || limit < 1)) throw new Error('--limit은 양의 정수입니다.')
  const url = process.env.NEXT_PUBLIC_DB_API_URL
  const secret = process.env.DB_SECRET_KEY
  if (!url || !secret || new URL(url).hostname !== 'db.feelandnote.com') throw new Error('운영 DB 환경을 확인하세요.')

  const rawPlan = JSON.parse(fs.readFileSync(path.resolve(values.plan), 'utf8'))
  if (!Array.isArray(rawPlan) || !rawPlan.length) throw new Error('비어 있거나 잘못된 계획 JSON입니다.')

  const filterIds = values['content-id']?.length ? new Set(values['content-id'].map((id) => id.toLowerCase())) : null
  const workOrder = []
  const itemsByWork = new Map()
  for (const item of rawPlan) {
    const cid = item.contentId.toLowerCase()
    if (filterIds && !filterIds.has(cid)) continue
    if (!itemsByWork.has(cid)) {
      itemsByWork.set(cid, [])
      workOrder.push(cid)
    }
    itemsByWork.get(cid).push(item)
  }

  const selectedWorkIds = workOrder.slice(0, limit)
  const db = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } })

  const liveBooks = new Set()
  const localesByKey = new Map()
  const editionsByCid = new Map()
  for (let i = 0; i < selectedWorkIds.length; i += 100) {
    const slice = selectedWorkIds.slice(i, i + 100)
    const [cRes, lRes, eRes] = await Promise.all([
      db.from('contents').select('id,type').in('id', slice),
      db.from('content_locales').select(COLUMNS).in('content_id', slice),
      db.from('figure_book_editions').select(`id,${COLUMNS}`).in('content_id', slice),
    ])
    if (cRes.error || lRes.error || eRes.error) throw cRes.error ?? lRes.error ?? eRes.error
    for (const c of cRes.data ?? []) if (c.type === 'BOOK') liveBooks.add(c.id)
    for (const l of lRes.data ?? []) localesByKey.set(`${l.content_id}:${l.locale}`, l)
    for (const e of eRes.data ?? []) {
      const list = editionsByCid.get(e.content_id) ?? []
      list.push(e)
      editionsByCid.set(e.content_id, list)
    }
  }

  const plannedWorks = []
  const skipped = []
  for (const cid of selectedWorkIds) {
    if (!liveBooks.has(cid)) {
      skipped.push({ contentId: cid, reason: 'not-live-book' })
      continue
    }
    const items = itemsByWork.get(cid)
    const editions = editionsByCid.get(cid) ?? []
    const changes = []
    const isbns = new Set()
    for (const item of items) {
      const localeRow = localesByKey.get(`${cid}:${item.locale}`)
      if (item.mode === 'edition-sync') {
        const ed = editions.find((e) => String(e.id) === String(item.editionId))
        if (ed && localeRow && ed.description === String(localeRow.description ?? '').trim()) {
          skipped.push({ contentId: cid, locale: item.locale, editionId: item.editionId, reason: 'already-applied' })
          continue
        }
      } else if (localeRow?.description === item.description?.replace(/\r\n/g, '\n').trim()) {
        skipped.push({ contentId: cid, locale: item.locale, reason: 'already-applied' })
        continue
      }
      const itemChanges = planBookIntroReplacement({ item, localeRow, editions })
      changes.push(...itemChanges)
      for (const ch of itemChanges) if (ch.before.isbn) isbns.add(ch.before.isbn)
    }
    if (changes.length) {
      plannedWorks.push({ contentId: cid, items, changes, isbns: [...isbns] })
    }
  }

  const totalRows = plannedWorks.reduce((s, w) => s + w.changes.length, 0)
  const modeCounts = {}
  for (const w of plannedWorks) {
    for (const it of w.items) modeCounts[it.mode] = (modeCounts[it.mode] ?? 0) + 1
  }
  console.log(JSON.stringify({
    event: 'plan',
    apply: Boolean(values.apply),
    selectedWorks: selectedWorkIds.length,
    plannedWorks: plannedWorks.length,
    plannedRows: totalRows,
    skipped: skipped.length,
    modes: modeCounts,
  }))

  if (!values.apply) {
    for (const w of plannedWorks.slice(0, 15)) {
      const first = w.changes[0]
      console.log(`  ${w.contentId} | ${first.before.title} (${w.changes.length} rows) => ${first.description.slice(0, 90).replace(/\n/g, ' ')}`)
    }
    return
  }

  await applyBookIntroductionBatch({
    db,
    works: plannedWorks,
    backupPrefix: 'replace-book-intros-backup',
    chunkSize: 20,
    revalidate: !values['no-revalidate'],
  })
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})

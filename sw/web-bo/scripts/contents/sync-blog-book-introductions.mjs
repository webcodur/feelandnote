/**
 * 네이버 블로그용으로 만들어 검수한 한국어 책 소개를 서비스 DB(content_locales · figure_book_editions)에 반영한다.
 * 기본 실행은 읽기 전용 미리보기(--dry)이며 --apply를 줄 때만 DB를 갱신한다.
 *
 * 사용법 (sw/web-bo에서):
 *   node --env-file=.env --import tsx scripts/contents/sync-blog-book-introductions.mjs --from-blog-assets [--limit=5]
 *   node --env-file=.env --import tsx scripts/contents/sync-blog-book-introductions.mjs --summaries=<book-summaries.json> [--apply]
 *   node --env-file=.env --import tsx scripts/contents/sync-blog-book-introductions.mjs --from-blog-assets --content-id=<uuid> --apply
 *   node --env-file=.env --import tsx scripts/contents/sync-blog-book-introductions.mjs --from-blog-assets --replace-ids=<uuid,uuid> --apply
 */
import fs from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { createClient } from '@feelandnote/db'
import { ASSETS } from '../blog-assets.mjs'
import { applyBookIntroductionBatch } from './lib/apply-book-intro-changes.mjs'
import {
  extractFromBodyHtml,
  extractFromCuratedArticleOps,
  extractSummariesFile,
  planBlogIntroSyncForBook,
  selectBestBlogIntros,
} from './sync-blog-book-introductions-lib.mjs'

const COLUMNS = 'content_id,locale,title,creator,publisher,isbn,description,sources'

async function collectFromBlogAssets(db, assetsDir) {
  const records = []

  // 1. celeb-drafts.json의 unifiedMaterial
  const draftsFile = path.join(assetsDir, 'celeb-drafts.json')
  if (fs.existsSync(draftsFile)) {
    const raw = JSON.parse(fs.readFileSync(draftsFile, 'utf8'))
    const arr = Array.isArray(raw) ? raw : raw.items ?? raw.drafts ?? []
    for (const row of arr) {
      for (const b of row?.unifiedMaterial?.books ?? []) {
        if (b?.content_id && b.introduction?.trim()) {
          records.push({
            content_id: b.content_id.toLowerCase(),
            title: b.title ?? '',
            creator: b.creator ?? '',
            text: b.introduction.trim(),
            source: 'celeb-drafts',
            origin: String(row.logNo ?? row.slug ?? ''),
          })
        }
      }
    }
  }

  // 2. curated-guide/work/*/article/*-article.json
  const cgDir = path.join(assetsDir, 'curated-guide/work')
  if (fs.existsSync(cgDir)) {
    for (const ent of fs.readdirSync(cgDir, { withFileTypes: true })) {
      if (!ent.isDirectory()) continue
      const artDir = path.join(cgDir, ent.name, 'article')
      if (!fs.existsSync(artDir)) continue
      for (const f of fs.readdirSync(artDir).filter((x) => x.endsWith('-article.json'))) {
        try {
          const art = JSON.parse(fs.readFileSync(path.join(artDir, f), 'utf8'))
          records.push(...extractFromCuratedArticleOps(art.operations, `${ent.name}/${f}`))
        } catch {}
      }
    }
  }

  // 3. bodies/*.html (활성 글)
  const postsFile = path.join(assetsDir, 'posts.json')
  if (fs.existsSync(postsFile)) {
    const posts = JSON.parse(fs.readFileSync(postsFile, 'utf8')).filter((p) => ['ok', 'check'].includes(p.link))
    const slugByLog = new Map()
    for (const p of posts) {
      if (p.kind !== 'celeb') continue
      const slug = p.slug || p.url?.match(/\/celeb\/([a-z0-9.-]+)/)?.[1]
      if (slug) slugByLog.set(p.logNo, slug)
    }
    const allSlugs = [...new Set(slugByLog.values())]
    const celebs = []
    for (let i = 0; i < allSlugs.length; i += 200) {
      const { data, error } = await db.from('celebs').select('id,slug').in('slug', allSlugs.slice(i, i + 200))
      if (error) throw error
      celebs.push(...(data ?? []))
    }
    const celebIdBySlug = new Map(celebs.map((c) => [c.slug, c.id]))
    const cidsByCeleb = new Map()
    const allBookIds = new Set()
    const celebIds = celebs.map((c) => c.id)
    for (let i = 0; i < celebIds.length; i += 100) {
      const { data, error } = await db.from('celeb_contents').select('celeb_id,content_id').in('celeb_id', celebIds.slice(i, i + 100))
      if (error) throw error
      for (const r of data ?? []) {
        const list = cidsByCeleb.get(r.celeb_id) ?? []
        list.push(r.content_id)
        cidsByCeleb.set(r.celeb_id, list)
        allBookIds.add(r.content_id)
      }
    }
    const koById = new Map()
    const idArr = [...allBookIds]
    for (let i = 0; i < idArr.length; i += 200) {
      const { data, error } = await db.from('content_locales').select('content_id,title,creator').eq('locale', 'ko').in('content_id', idArr.slice(i, i + 200))
      if (error) throw error
      for (const r of data ?? []) koById.set(r.content_id, r)
    }

    for (const p of posts) {
      const bodyFile = path.join(assetsDir, 'bodies', `${p.logNo}.html`)
      if (!fs.existsSync(bodyFile)) continue
      const slug = slugByLog.get(p.logNo)
      const celebId = slug ? celebIdBySlug.get(slug) : null
      const celebBooks = celebId ? (cidsByCeleb.get(celebId) ?? []).map((id) => koById.get(id)).filter(Boolean) : []
      records.push(...extractFromBodyHtml(fs.readFileSync(bodyFile, 'utf8'), { logNo: p.logNo, celebBooks }))
    }
  }

  return records
}

async function main() {
  const { values } = parseArgs({
    strict: true,
    options: {
      'from-blog-assets': { type: 'boolean' },
      summaries: { type: 'string', multiple: true },
      'content-id': { type: 'string', multiple: true },
      'replace-ids': { type: 'string' },
      'empty-only': { type: 'boolean' },
      limit: { type: 'string' },
      apply: { type: 'boolean' },
      'no-revalidate': { type: 'boolean' },
      help: { type: 'boolean' },
    },
  })

  if (values.help || (!values['from-blog-assets'] && !values.summaries?.length)) {
    console.log(
      'sync-blog-book-introductions [--from-blog-assets] [--summaries=FILE] [--content-id=UUID] [--replace-ids=UUID,...] [--empty-only] [--limit=N] [--apply] [--no-revalidate]',
    )
    return
  }

  const limit = values.limit === undefined ? Infinity : Number(values.limit)
  if (limit !== Infinity && (!Number.isSafeInteger(limit) || limit < 1)) throw new Error('--limit은 양의 정수입니다.')
  const url = process.env.NEXT_PUBLIC_DB_API_URL
  const secret = process.env.DB_SECRET_KEY
  if (!url || !secret || new URL(url).hostname !== 'db.feelandnote.com') throw new Error('운영 DB 환경을 확인하세요.')
  if (values.apply && !values['no-revalidate'] && !process.env.CRON_SECRET) throw new Error('--apply 캐시 갱신에 CRON_SECRET이 필요합니다.')

  const db = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } })
  const records = []
  if (values['from-blog-assets']) {
    records.push(...await collectFromBlogAssets(db, path.join(ASSETS, 'naver-blog')))
  }
  for (const file of values.summaries ?? []) {
    records.push(...extractSummariesFile(path.resolve(file)))
  }

  const { chosen, rejected } = selectBestBlogIntros(records)
  const filterIds = values['content-id']?.length ? new Set(values['content-id'].map((id) => id.toLowerCase())) : null
  const replaceIds = new Set((values['replace-ids'] ?? '').split(/[\s,]+/).map((s) => s.trim().toLowerCase()).filter(Boolean))

  const candidateIds = [...chosen.keys()].filter((id) => !filterIds || filterIds.has(id))
  const liveBooks = new Set()
  const localesByCid = new Map()
  const editionsByCid = new Map()
  for (let i = 0; i < candidateIds.length; i += 200) {
    const slice = candidateIds.slice(i, i + 200)
    const [cRes, lRes, eRes] = await Promise.all([
      db.from('contents').select('id,type').in('id', slice),
      db.from('content_locales').select(COLUMNS).eq('locale', 'ko').in('content_id', slice),
      db.from('figure_book_editions').select(`id,${COLUMNS}`).eq('locale', 'ko').in('content_id', slice),
    ])
    if (cRes.error || lRes.error || eRes.error) throw cRes.error ?? lRes.error ?? eRes.error
    for (const c of cRes.data ?? []) if (c.type === 'BOOK') liveBooks.add(c.id)
    for (const l of lRes.data ?? []) localesByCid.set(l.content_id, l)
    for (const e of eRes.data ?? []) {
      const list = editionsByCid.get(e.content_id) ?? []
      list.push(e)
      editionsByCid.set(e.content_id, list)
    }
  }

  const planned = []
  const skipReasons = {}
  for (const cid of candidateIds) {
    if (!liveBooks.has(cid)) { skipReasons['not-live-book'] = (skipReasons['not-live-book'] ?? 0) + 1; continue }
    const localeRow = localesByCid.get(cid)
    const editions = editionsByCid.get(cid) ?? []
    const plan = planBlogIntroSyncForBook({
      localeRow,
      editions,
      blogIntro: chosen.get(cid),
      allowReplace: replaceIds.has(cid),
      includeMarkers: !values['empty-only'],
    })
    if (!plan.changes.length) {
      skipReasons[plan.reason] = (skipReasons[plan.reason] ?? 0) + 1
      continue
    }
    planned.push({ contentId: cid, title: localeRow.title, isbn: localeRow.isbn, blogIntro: chosen.get(cid), changes: plan.changes, reason: plan.reason })
  }

  const selected = planned.slice(0, limit)
  const reasonCounts = {}
  for (const p of selected) reasonCounts[p.reason] = (reasonCounts[p.reason] ?? 0) + 1
  console.log(JSON.stringify({
    event: 'plan',
    apply: Boolean(values.apply),
    extractedRecords: records.length,
    validUniqueBooks: chosen.size,
    rejectedRecords: rejected.length,
    eligibleBooks: planned.length,
    selectedBooks: selected.length,
    selectedRows: selected.reduce((sum, p) => sum + p.changes.length, 0),
    reasons: reasonCounts,
    skipReasons,
  }))

  if (!values.apply) {
    for (const p of selected.slice(0, 15)) {
      console.log(`  [${p.reason}] ${p.contentId} | ${p.title} (${p.changes.length} rows, src=${p.blogIntro.source}:${p.blogIntro.origin}) => ${p.blogIntro.text.slice(0, 100)}`)
    }
    return
  }

  if (!selected.length) return

  await applyBookIntroductionBatch({
    db,
    works: selected,
    backupPrefix: 'blog-intro-sync-backup',
    chunkSize: 25,
    revalidate: !values['no-revalidate'],
  })
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})

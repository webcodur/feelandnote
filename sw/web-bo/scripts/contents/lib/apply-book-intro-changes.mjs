/**
 * 도서 소개(content_locales · figure_book_editions) 일괄 반영용 단일 원천(SSoT) 실행기.
 * - OS TEMP 백업 스냅샷 저장
 * - 책 단위 CAS 트랜잭션(buildIntroductionApplySql) 묶음 실행
 * - DB 재조회 검증(본문·description_method 일치)
 * - 변경 작품·ISBN·연결 인물 캐시 태그 퍼지(sendRevalidationTags)
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import path from 'node:path'

const unwrap = (m) => m.default ?? m
const { CACHE_TAGS, itemTag } = unwrap(await import('../../../../../packages/shared/src/constants/cache-tags.ts'))
const { buildIntroductionApplySql } = unwrap(await import('../book-description-sources-contract.ts'))
const { MAX_TARGETED_TAGS, sendRevalidationTags } = unwrap(await import('../revalidate-filled-lib.ts'))

export function runPsql(sql) {
  const result = spawnSync(
    'ssh',
    [
      '-i', path.resolve(homedir(), '.ssh/feelandnote_oracle'),
      '-o', 'BatchMode=yes',
      '-o', 'ConnectTimeout=15',
      'ubuntu@152.67.198.197',
      'docker exec -i feelandnote-db psql -U postgres -d postgres -X -q -A -t -v ON_ERROR_STOP=1',
    ],
    { input: sql, encoding: 'utf8', timeout: 60_000, maxBuffer: 10 * 1024 * 1024 },
  )
  if (result.error || result.status !== 0) {
    throw new Error(result.error?.message ?? result.stderr ?? `psql exit ${result.status}`)
  }
}

export function writeIntroBackup(prefix, works) {
  const backupDir = path.join(tmpdir(), 'feelandnote')
  fs.mkdirSync(backupDir, { recursive: true })
  const backupFile = path.join(backupDir, `${prefix}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`)
  fs.writeFileSync(
    backupFile,
    JSON.stringify(
      works.map((w) => ({
        contentId: w.contentId,
        ...(w.title ? { title: w.title } : {}),
        before: w.changes.map((c) => ({ table: c.table, row: c.before })),
      })),
      null,
      2,
    ),
  )
  return backupFile
}

export async function applyBookIntroductionBatch({
  db,
  works,
  backupPrefix,
  chunkSize = 20,
  revalidate = true,
  cronSecret = process.env.CRON_SECRET,
  webUrl = 'https://feelandnote.com',
  log = (obj) => console.log(JSON.stringify(obj)),
}) {
  if (!works.length) return { writtenWorks: 0, writtenRows: 0, backupFile: null }
  if (revalidate && !cronSecret) throw new Error('--apply 캐시 갱신에 CRON_SECRET이 필요합니다.')

  const backupFile = writeIntroBackup(backupPrefix, works)
  log({ event: 'backup', file: backupFile })

  let writtenWorks = 0
  let writtenRows = 0
  for (let i = 0; i < works.length; i += chunkSize) {
    const chunk = works.slice(i, i + chunkSize)
    const sql = chunk.map((w) => buildIntroductionApplySql(w.contentId, w.changes)).join('\n')
    runPsql(sql)
    writtenWorks += chunk.length
    writtenRows += chunk.reduce((s, w) => s + w.changes.length, 0)
    log({ event: 'batch-applied', writtenWorks, total: works.length, writtenRows })
  }

  // DB 재조회 검증
  const appliedIds = works.map((w) => w.contentId)
  const afterLocales = new Map()
  const afterEditions = new Map()
  for (let i = 0; i < appliedIds.length; i += 100) {
    const slice = appliedIds.slice(i, i + 100)
    const [lRes, eRes] = await Promise.all([
      db.from('content_locales').select('content_id,locale,description,sources').in('content_id', slice),
      db.from('figure_book_editions').select('id,content_id,locale,description,sources').in('content_id', slice),
    ])
    if (lRes.error || eRes.error) throw lRes.error ?? eRes.error
    for (const l of lRes.data ?? []) afterLocales.set(`${l.content_id}:${l.locale}`, l)
    for (const e of eRes.data ?? []) afterEditions.set(String(e.id), e)
  }

  for (const w of works) {
    for (const c of w.changes) {
      const cur = c.table === 'content_locales'
        ? afterLocales.get(`${w.contentId}:${c.before.locale}`)
        : afterEditions.get(String(c.before.id))
      if (cur?.description !== c.description) {
        throw new Error(`Readback description mismatch: ${w.contentId}:${c.before.locale} (${c.table})`)
      }
      if (c.sources.description_method && cur?.sources?.description_method !== c.sources.description_method) {
        throw new Error(`Readback method mismatch: ${w.contentId}:${c.before.locale} (${c.table})`)
      }
    }
  }
  log({ event: 'readback-verified', works: works.length, rows: writtenRows })

  if (revalidate) {
    const celebIds = new Set()
    for (let i = 0; i < appliedIds.length; i += 100) {
      const slice = appliedIds.slice(i, i + 100)
      const [ccRes, fbcRes] = await Promise.all([
        db.from('celeb_contents').select('celeb_id').in('content_id', slice),
        db.from('figure_book_characters').select('celeb_id').in('content_id', slice),
      ])
      for (const r of [...(ccRes.data ?? []), ...(fbcRes.data ?? [])]) if (r.celeb_id) celebIds.add(r.celeb_id)
    }
    const tags = [
      ...new Set([
        ...works.flatMap((w) => [
          `contents:${w.contentId}`,
          ...(w.isbns ?? (w.isbn ? [w.isbn] : [])).map((isbn) => `contents:${isbn}`),
        ]),
        ...[...celebIds].map((id) => itemTag(CACHE_TAGS.CELEBS, id)),
      ]),
    ]
    for (let from = 0; from < tags.length; from += MAX_TARGETED_TAGS) {
      const res = await sendRevalidationTags({
        tags: tags.slice(from, from + MAX_TARGETED_TAGS),
        dry: false,
        webUrl,
        secret: cronSecret,
      })
      log({ event: 'cache-revalidated', batchFrom: from, count: Math.min(MAX_TARGETED_TAGS, tags.length - from), ...res })
    }
  }

  return { writtenWorks, writtenRows, backupFile }
}

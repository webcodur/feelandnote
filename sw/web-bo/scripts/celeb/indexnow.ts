/**
 * 백오피스를 거치지 않고(스크립트·SQL) 공개·수정한 인물의 한국어 주소를 IndexNow에 통지한다.
 * 규칙: docs/project/operations/ops-02-04-seo-crawl-surface.md 「IndexNow」
 *
 *   pnpm celeb:indexnow <slug...>                 대상만 출력
 *   pnpm celeb:indexnow <slug...> --execute       전송
 *   pnpm celeb:indexnow --file <경로> --execute   공백·줄바꿈으로 나눈 slug 목록
 *
 * 공개 인물 전체를 담는 운영 naver.xml에 없는 slug(오타·비공개)는 보내지 않는다.
 */
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { SITE_URL } from '@feelandnote/shared/constants/site-brand'
import { celebIndexNowPath, notifyIndexNow } from '../../src/lib/indexnow'

/** IndexNow 한 요청의 URL 상한. */
const BATCH_SIZE = 10_000

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { file: { type: 'string' }, execute: { type: 'boolean', default: false } },
  })
  const fromFile = values.file ? readFileSync(values.file, 'utf8').split(/\s+/).filter(Boolean) : []
  const slugs = [...new Set([...positionals, ...fromFile])]
  if (!slugs.length) throw new Error('slug가 없다. pnpm celeb:indexnow <slug...> [--execute]')

  const response = await fetch(`${SITE_URL}/sitemaps/naver.xml`)
  if (!response.ok) throw new Error(`naver.xml 조회 실패: ${response.status}`)
  const xml = await response.text()
  // loc는 XML 표기(&apos; 등)라 되돌려 통지 경로와 비교한다.
  const published = new Set([...xml.matchAll(/\/celeb\/([^<]+)<\/loc>/g)]
    .map((match) => `/celeb/${match[1].replaceAll('&apos;', "'").replaceAll('&amp;', '&')}`))

  const missing = slugs.filter((slug) => !published.has(celebIndexNowPath(slug)))
  const paths = slugs.map(celebIndexNowPath).filter((path) => published.has(path))
  if (missing.length) {
    console.warn(`[IndexNow] 공개 명단에 없어 제외 ${missing.length}명: ${missing.join(' ')}`)
    process.exitCode = 1
  }
  console.log(`[IndexNow] 대상 ${paths.length}명`)

  if (!values.execute) {
    console.log('[IndexNow] 전송하지 않았다. 보내려면 --execute를 붙인다.')
    return
  }
  for (let start = 0; start < paths.length; start += BATCH_SIZE) {
    const batch = paths.slice(start, start + BATCH_SIZE)
    if (!(await notifyIndexNow(batch))) {
      process.exitCode = 1
      return
    }
    console.log(`[IndexNow] 접수 ${start + batch.length}/${paths.length}`)
  }
}

main().catch((error) => {
  console.error(`[IndexNow] ${error instanceof Error ? error.message : error}`)
  process.exitCode = 1
})

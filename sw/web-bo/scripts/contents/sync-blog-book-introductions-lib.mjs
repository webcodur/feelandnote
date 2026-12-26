/**
 * 네이버 블로그용으로 검수·생성한 책 소개를 서비스 DB(content_locales · figure_book_editions)에
 * 반영하기 위한 순수 추출·검증·변경 계획 라이브러리.
 *
 * - 입력 1: prepare-book-summaries.mjs의 book-summaries.json (신규·재사용)
 * - 입력 2: D:/feelandnote/blog-assets/naver-blog (기존 발행·예약 글의 본문 사본 · 기관 안내서 · 통합 초안)
 * - 대상 행: 기본은 빈 소개 또는 외부 표식(DAUM·KAKAO) 행만 채운다.
 *   이미 채워진 소개(판본·홍보·출판방식 비소개 등)는 명시적으로 허용한 content_id 목록에서만 교체한다.
 */
import fs from 'node:fs'
import path from 'node:path'
import { POLITE_ENDING, contractedCopula, expandCopula, firstSentence } from '../naver-blog/lib/plain-style.mjs'
const unwrap = (m) => m.default ?? m
const { forLocale } = unwrap(await import('../../../../packages/content-search/src/book-introduction.ts'))
const { isBookIntroductionSource, isNonBookIntroduction } = unwrap(await import('../../../../packages/content-search/src/book-introduction-contract.ts'))
const { toIsbn13 } = unwrap(await import('../../../../packages/content-search/src/book-isbn.ts'))

export const BLOG_INTRO_MIN_CHARS = 90
export const BLOG_INTRO_MAX_CHARS = 450

const HTML_TAG = /<\/?[a-z][^>]*>/i
const NOISE = /https?:\/\/|\*\*|^\s*[-*•#]\s|AI는 실수를 할 수 있|AI 대답에는 오류가/m
const UUID_RE = /\/content\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i
const SOURCE_PRIORITY = { summaries: 5, bodies: 4, 'curated-guide': 3, 'celeb-drafts': 2 }

const decodeHtml = (s) =>
  String(s ?? '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\u200b/g, '')
    .trim()

export const normalizeTitleKey = (value) =>
  String(value ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\s*\(원서\)\s*$/u, '')
    .replace(/[^\p{L}\p{N}]/gu, '')

export function normalizeBlogIntroText(raw) {
  let text = String(raw ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/\u200b/g, '')
    .replace(/\s*AI는 실수를 할 수 있으니 대답을 다시 한번 확인하세요\.?\s*$/u, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean)
  if (sentences.length && contractedCopula(sentences[0])) {
    sentences[0] = expandCopula(sentences[0])
    text = sentences.join(' ')
  }
  return text
}

/** 서비스 ko 책 소개로 쓰기 전에 문체·분량·잡음을 검증한다. */
export function validateBlogIntroForService(raw) {
  const text = normalizeBlogIntroText(raw)
  const issues = []
  if (!text) return { ok: false, text, issues: ['empty'] }
  if (!forLocale(text, 'ko')) issues.push('not-korean-prose')
  if (HTML_TAG.test(text)) issues.push('html-tag')
  if (NOISE.test(text)) issues.push('noise')
  const compactLen = text.replace(/\s/g, '').length
  if (compactLen < BLOG_INTRO_MIN_CHARS) issues.push(`too-short:${compactLen}`)
  if (compactLen > BLOG_INTRO_MAX_CHARS) issues.push(`too-long:${compactLen}`)
  const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean)
  for (const s of sentences) {
    if (POLITE_ENDING.test(s.trim())) {
      issues.push('polite-ending')
      break
    }
  }
  if (contractedCopula(firstSentence(text))) issues.push('contracted-copula')
  return { ok: issues.length === 0, text, issues }
}

/** prepare-book-summaries.mjs의 book-summaries.json에서 검수 통과분만 읽는다. */
export function extractSummariesFile(filePath) {
  const data = JSON.parse(fs.readFileSync(filePath, 'utf8'))
  const out = []
  for (const [contentId, item] of Object.entries(data)) {
    const r = item?.review
    if (
      r?.pass !== true ||
      r.sourceSupported !== true ||
      r.newSummary !== true ||
      r.naturalKorean !== true ||
      !Array.isArray(r.issues) ||
      r.issues.length > 0
    ) continue
    const text = typeof item.text === 'string' && item.text.trim()
      ? item.text.trim()
      : Array.isArray(item.lines) ? item.lines.join(' ').trim() : ''
    if (!text) continue
    out.push({
      content_id: contentId.toLowerCase(),
      title: item.title ?? '',
      creator: item.creator ?? '',
      text,
      source: 'summaries',
      origin: path.basename(filePath),
    })
  }
  return out
}

/**
 * 기관 안내서 조립본(*-article.json)에서 책 소개 문단만 정확히 뽑는다.
 * 주목작끼리 구분선(<hr>) 없이 이어지므로 각 「작품 상세」 링크에서 직전 책 머리(표지/제목/이미지)까지만 거슬러 올라간다.
 */
export function extractFromCuratedArticleOps(operations, origin) {
  const out = []
  if (!Array.isArray(operations)) return out
  for (let i = 0; i < operations.length; i++) {
    const op = operations[i]
    if (op?.kind !== 'link' || op.text !== '작품 상세') continue
    const m = op.href?.match(UUID_RE)
    if (!m) continue
    const cid = m[1].toLowerCase()
    const introParas = []
    let title = ''
    for (let j = i - 1; j >= 0; j--) {
      const prev = operations[j]
      if (prev.kind === 'divider') break
      if (prev.kind === 'link' && prev.text === '작품 상세') break
      if (prev.kind === 'image') {
        // 표지+인물 합친 사진(pair) 위에는 책 제목이 있다.
        for (let h = j - 1; h >= 0 && j - h <= 4; h--) {
          if (operations[h]?.kind === 'text' && /『(.+)』/.test(operations[h].text ?? '')) {
            title = operations[h].text.match(/『(.+)』/)[1]
            break
          }
        }
        break
      }
      if (
        prev.kind === 'text' &&
        prev.role === 'body' &&
        prev.align === 'left' &&
        (!prev.color || prev.color === '#222222') &&
        prev.text?.trim()
      ) {
        introParas.unshift(prev.text.trim())
      }
    }
    if (introParas.length) {
      out.push({ content_id: cid, title, creator: '', text: introParas.join('\n\n'), source: 'curated-guide', origin })
    }
  }
  return out
}

/** bodies/<logNo>.html에서 「책 소개」 문단 묶음을 추출한다. */
export function extractFromBodyHtml(html, { logNo, celebBooks = [] } = {}) {
  const out = []
  const tokens = [
    ...html.matchAll(/<p style="font-size:(\d+)px;text-align:(\w+)"[^>]*>([\s\S]*?)<\/p>|<hr\s*\/?>/g),
  ].map((m) => {
    if (m[0].startsWith('<hr')) return { kind: 'hr' }
    const hrefMatch = m[3].match(/href="([^"]+)"/)
    return { kind: 'p', size: Number(m[1]), align: m[2], text: decodeHtml(m[3]), href: hrefMatch?.[1] ?? null }
  })

  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].kind !== 'p' || tokens[i].text !== '책 소개') continue
    const group = []
    let k = i + 1
    for (; k < tokens.length && tokens[k].kind === 'p' && tokens[k].align === 'left' && [15, 16].includes(tokens[k].size) && tokens[k].text; k++) {
      group.push(tokens[k].text)
    }
    if (!group.length) continue
    let h = i - 1
    while (h >= 0 && !(tokens[h].kind === 'p' && /『.+』/.test(tokens[h].text) && tokens[h].align === 'center')) h--
    const title = h >= 0 ? tokens[h].text.match(/『(.+)』/)?.[1] ?? '' : ''
    let cid = null
    for (let m = k; m < tokens.length && tokens[m].kind !== 'hr'; m++) {
      const cm = tokens[m].href?.match(UUID_RE)
      if (cm) { cid = cm[1].toLowerCase(); break }
    }
    if (!cid && title && celebBooks.length) {
      const nb = normalizeTitleKey(title)
      const exact = celebBooks.filter((b) => normalizeTitleKey(b.title) === nb)
      if (exact.length === 1) cid = exact[0].content_id.toLowerCase()
      else {
        const incl = celebBooks.filter((b) => {
          const nt = normalizeTitleKey(b.title)
          return nt && nb && (nt.includes(nb) || nb.includes(nt))
        })
        if (incl.length === 1) cid = incl[0].content_id.toLowerCase()
      }
    }
    if (!cid) continue
    out.push({ content_id: cid, title, creator: '', text: group.join('\n\n'), source: 'bodies', origin: String(logNo) })
  }
  return out
}

/**
 * 여러 출처에서 모은 후보를 content_id당 1건으로 고르고 교차 오염(서로 다른 책에 같은 소개)을 차단한다.
 */
export function selectBestBlogIntros(records) {
  const byCid = new Map()
  const rejected = []
  for (const rec of records) {
    const check = validateBlogIntroForService(rec.text)
    if (!check.ok) {
      rejected.push({ content_id: rec.content_id, source: rec.source, origin: rec.origin, title: rec.title, issues: check.issues })
      continue
    }
    const candidate = { ...rec, text: check.text }
    const list = byCid.get(rec.content_id) ?? []
    list.push(candidate)
    byCid.set(rec.content_id, list)
  }

  const chosen = new Map()
  for (const [cid, list] of byCid) {
    list.sort(
      (a, b) =>
        (SOURCE_PRIORITY[b.source] ?? 0) - (SOURCE_PRIORITY[a.source] ?? 0) ||
        b.text.length - a.text.length,
    )
    chosen.set(cid, list[0])
  }

  // 서로 다른 content_id가 동일한 본문을 가리키면 매칭 오염 위험이므로 둘 다 보류한다.
  const byText = new Map()
  for (const [cid, item] of chosen) {
    const key = item.text.replace(/\s+/g, '')
    const ids = byText.get(key) ?? []
    ids.push(cid)
    byText.set(key, ids)
  }
  for (const [, ids] of byText) {
    if (ids.length <= 1) continue
    for (const cid of ids) {
      const item = chosen.get(cid)
      chosen.delete(cid)
      rejected.push({ content_id: cid, source: item.source, origin: item.origin, title: item.title, issues: ['duplicate-text-across-works'] })
    }
  }
  return { chosen, rejected }
}

/**
 * 한 작품의 ko content_locales 및 같은 판본의 ko figure_book_editions에 대한 변경안을 만든다.
 * - 기본 대상: 빈 소개 또는 외부 표식(DAUM·KAKAO) 행.
 * - 이미 본문이 있는 행은 allowReplace=true일 때만 교체한다(판본·출판방식 비소개 교체용).
 */
export function planBlogIntroSyncForBook({
  localeRow,
  editions = [],
  blogIntro,
  allowReplace = false,
  includeMarkers = true,
}) {
  if (!localeRow || localeRow.locale !== 'ko') return { changes: [], reason: 'no-ko-locale' }
  const check = validateBlogIntroForService(blogIntro?.text)
  if (!check.ok) return { changes: [], reason: `invalid-blog-intro:${check.issues.join(',')}` }
  const ntDb = normalizeTitleKey(localeRow.title)
  const ntBlog = normalizeTitleKey(blogIntro?.title)
  if (ntBlog && ntDb && !ntDb.includes(ntBlog) && !ntBlog.includes(ntDb)) {
    return { changes: [], reason: 'title-mismatch' }
  }

  const isTargetRow = (row) => {
    const d = (row.description ?? '').trim()
    if (!d) return 'empty'
    if (includeMarkers && (d === 'DAUM' || d === 'KAKAO')) return `marker:${d}`
    if (!isBookIntroductionSource(d) && isNonBookIntroduction(d, row.title)) return 'replace-non-intro'
    if (allowReplace && !isBookIntroductionSource(d)) return 'replace-stored'
    return null
  }

  const cardStatus = isTargetRow(localeRow)
  const cardIsbn = toIsbn13(localeRow.isbn ?? '')

  const buildSources = (before) => {
    if (before.sources !== null && (typeof before.sources !== 'object' || Array.isArray(before.sources))) {
      throw new Error(`Invalid sources on ${before.content_id}`)
    }
    const sources = { ...(before.sources ?? {}) }
    sources.description_method = 'research'
    sources.description_source_locale = 'ko'
    delete sources.introMissing
    delete sources.description_translation
    delete sources.descriptionTranslation
    return sources
  }

  const changes = []
  if (cardStatus) {
    changes.push({
      table: 'content_locales',
      before: localeRow,
      description: check.text,
      sources: buildSources(localeRow),
      verifiedDescription: check.text,
      reason: cardStatus,
    })
  }

  for (const ed of editions) {
    if (ed.content_id !== localeRow.content_id || ed.locale !== 'ko') continue
    const edStatus = isTargetRow(ed)
    if (!edStatus) continue
    // 같은 ISBN이거나, 둘 다 ISBN이 없고 제목이 같을 때만 판본 행을 함께 갱신한다.
    const edIsbn = toIsbn13(ed.isbn ?? '')
    const sameIdentity = cardIsbn
      ? edIsbn === cardIsbn
      : !edIsbn && normalizeTitleKey(ed.title) === normalizeTitleKey(localeRow.title)
    if (!sameIdentity) continue
    changes.push({
      table: 'figure_book_editions',
      before: ed,
      description: check.text,
      sources: buildSources(ed),
      verifiedDescription: check.text,
      reason: edStatus,
    })
  }

  if (!changes.length) {
    const d = (localeRow.description ?? '').trim()
    return { changes: [], reason: d ? (isBookIntroductionSource(d) ? 'marker-skipped' : 'already-has-text') : 'skipped' }
  }
  return { changes, reason: cardStatus ?? changes[0].reason }
}

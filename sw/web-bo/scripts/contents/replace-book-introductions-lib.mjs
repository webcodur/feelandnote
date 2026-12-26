const unwrap = (m) => m.default ?? m
const { researchIntroductionText } = unwrap(await import('./book-research-introduction-contract.ts'))
const { mediaIntroductionText } = unwrap(await import('./media-introduction-contract.ts'))
const { isBookIntroductionSource, isNonBookIntroduction } = unwrap(await import('../../../../packages/content-search/src/book-introduction-contract.ts'))
import { POLITE_ENDING, contractedCopula, firstSentence } from '../naver-blog/lib/plain-style.mjs'

/**
 * 출판방식·복각본 안내문·발췌문·형식적 문구로 판정된 도서 소개를 검수된 대체 소개로 바꾸기 위한 변경 목록을 계산한다.
 * - 라이브 행의 title·creator·description이 계획 시점과 일치해야만 반영한다(CAS + 오교체 방지).
 * - 같은 content_id·locale의 figure_book_editions 중 기존 description과 동일한 행도 함께 갱신한다.
 * - mode='research': researchIntroductionText + 비소개 SSoT + 한국어 간결체 검사(plain-style)를 모두 통과해야 한다.
 * - mode='trim': 기존 제공자 소개에서 꼬리/머리 안내문만 걷어낸 경우로, 기존 출처 메타를 보존한다.
 * - mode='edition-sync': 잘못된 표식(예: EN의 DAUM/KAKAO)이 든 figure_book_editions 행을 같은 작품·언어 카드의 검증 본문으로 동기화한다.
 */
export function planBookIntroReplacement({ item, localeRow, editions = [] }) {
  if (!item?.contentId || !['ko', 'en'].includes(item.locale)) {
    throw new Error(`Invalid target: ${item?.contentId}:${item?.locale}`)
  }
  if (!item.replacesReason?.trim()) {
    throw new Error(`Missing replacesReason: ${item.contentId}:${item.locale}`)
  }
  if (!localeRow || localeRow.content_id !== item.contentId || localeRow.locale !== item.locale) {
    throw new Error(`Missing live locale row: ${item.contentId}:${item.locale}`)
  }
  if (item.mode === 'edition-sync') {
    const edition = editions.find((e) => String(e.id) === String(item.editionId))
    if (!edition || edition.content_id !== item.contentId || edition.locale !== item.locale) {
      throw new Error(`Missing target edition ${item.editionId} for ${item.contentId}:${item.locale}`)
    }
    if (item.expectedBefore !== undefined && edition.description !== item.expectedBefore) {
      throw new Error(`Edition description changed concurrently for #${edition.id}`)
    }
    const cardText = String(localeRow.description ?? '').trim()
    if (!cardText || isBookIntroductionSource(cardText) || isNonBookIntroduction(cardText, localeRow.title)) {
      throw new Error(`Locale card has no valid introduction to sync from: ${item.contentId}:${item.locale}`)
    }
    const cardSrc = localeRow.sources ?? {}
    const sources = { ...(edition.sources ?? {}) }
    if (cardSrc.description) sources.description = cardSrc.description
    if (cardSrc.description_method) sources.description_method = cardSrc.description_method
    if (cardSrc.description_source_locale) sources.description_source_locale = cardSrc.description_source_locale
    delete sources.introMissing
    return [{
      table: 'figure_book_editions',
      before: edition,
      description: cardText,
      sources,
      verifiedDescription: cardText,
    }]
  }

  if (item.title !== undefined && localeRow.title !== item.title) {
    throw new Error(`Title changed concurrently for ${item.contentId}:${item.locale}`)
  }
  if (item.creator !== undefined && localeRow.creator !== item.creator) {
    throw new Error(`Creator changed concurrently for ${item.contentId}:${item.locale}`)
  }
  if (item.expectedBefore !== undefined && localeRow.description !== item.expectedBefore) {
    throw new Error(`Description changed concurrently for ${item.contentId}:${item.locale}`)
  }

  let description
  if (item.mode === 'research') {
    description = researchIntroductionText({
      contentId: item.contentId,
      locale: item.locale,
      title: localeRow.title,
      creator: localeRow.creator,
      description: item.description,
      sourceUrl: item.sourceUrl,
      evidence: item.evidence,
    })
    if (/openlibrary\.org/i.test(item.sourceUrl)) {
      throw new Error(`OpenLibrary URL forbidden as research sourceUrl: ${item.contentId}:${item.locale}`)
    }
    if (item.locale === 'ko') {
      const sentences = description.split(/\n+/).flatMap((p) => p.split(/(?<=[.!?])\s+/))
      if (sentences.some((s) => POLITE_ENDING.test(s.trim()))) {
        throw new Error(`Polite ending forbidden in Korean research intro: ${item.contentId}`)
      }
      if (contractedCopula(firstSentence(description))) {
        throw new Error(`Contracted copula forbidden on first sentence: ${item.contentId}`)
      }
    }
  } else if (item.mode === 'trim') {
    const cleaned = String(item.description ?? '').replace(/\r\n/g, '\n').trim()
    if (!mediaIntroductionText(cleaned, item.locale) || isNonBookIntroduction(cleaned, localeRow.title) || /<\/?[a-z][^>]*>/i.test(cleaned)) {
      throw new Error(`Invalid trimmed introduction: ${item.contentId}:${item.locale}`)
    }
    description = cleaned
  } else {
    throw new Error(`Unknown replacement mode "${item.mode}" for ${item.contentId}:${item.locale}`)
  }

  const targetRows = [['content_locales', localeRow]]
  for (const ed of editions) {
    if (ed.content_id !== item.contentId || ed.locale !== item.locale) continue
    if (ed.description === localeRow.description || (item.editionId !== undefined && String(ed.id) === String(item.editionId))) {
      targetRows.push(['figure_book_editions', ed])
    }
  }

  return targetRows.map(([table, before]) => {
    if (before.sources !== null && (typeof before.sources !== 'object' || Array.isArray(before.sources))) {
      throw new Error(`Invalid sources object: ${item.contentId}:${item.locale}`)
    }
    const sources = { ...(before.sources ?? {}) }
    if (item.mode === 'research') {
      sources.description = item.sourceUrl
      sources.description_method = 'research'
      sources.description_source_locale = item.locale
      delete sources.introMissing
      delete sources.description_translation
      delete sources.descriptionTranslation
    }
    return {
      table,
      before,
      description,
      sources,
      verifiedDescription: description,
    }
  })
}

'use server'

import { SERVICE_BOOK_EDITION_KINDS } from '@feelandnote/content-search/book-edition-policy'

import { revalidatePath } from 'next/cache'
import { CACHE_TAGS } from '@feelandnote/shared/constants/cache-tags'
import { requireAdmin } from '@/lib/admin-auth'
import { revalidateWebItems } from '@/lib/revalidate-web'
import { createAdminClient } from '@/lib/db/admin'
import { resolveBookIntroductionEdit } from '@/lib/book-introduction-edit'
import { validateProductInput } from '@/lib/figure-book-product-validation'
import { toIsbn13 } from '@feelandnote/content-search/book-isbn'
import { koBookSource } from '@feelandnote/content-search/book-search-language'
import { resolveExternalBookInput } from '@/lib/external-book-input'
import { verifyEditionWork } from '@/lib/book-edition-work'

export interface FigureBookContentSummary {
  id: string
  type: string
  externalId: string | null
  externalSource: string | null
  recordCount: number
  title: string
  creator: string | null
  thumbnailUrl: string | null
  isbn: string | null
  hasEnglishAmazon: boolean
  editionCount: number
  activeProductCount: number
}

export interface FigureBookProductAdminItem {
  id: number
  platform: 'coupang' | 'amazon'
  productId: string | null
  productUrl: string | null
  affiliateUrl: string
  qualityEvidence: string[]
  checkedAt: string | null
  isActive: boolean
}

export interface FigureBookEditionAdminItem {
  id: number
  contentId: string
  locale: 'ko' | 'en'
  title: string
  creator: string | null
  description: string | null
  isbn: string | null
  publisher: string | null
  thumbnailUrl: string | null
  releaseDate: string | null
  editionKind: string | null
  textScope: string | null
  sortOrder: number
  verified: boolean | null
  products: FigureBookProductAdminItem[]
}

export type { FigureBookRelationType } from '@feelandnote/shared/constants/figure-book-terms'
import { isFigureBookRelationType, type FigureBookRelationType } from '@feelandnote/shared/constants/figure-book-terms'

export interface FigureBookCharacterAssignment {
  celebId: string
  relationType: FigureBookRelationType
  sortOrder: number
  description: string | null
  descriptionEn: string | null
}

export interface FigureBookAdminItem extends FigureBookContentSummary {
  characterIds: string[]
  assignments: FigureBookCharacterAssignment[]
  editions: FigureBookEditionAdminItem[]
  updatedAt: string
}

export interface FigureBookCharacterOption {
  id: string
  slug: string
  nickname: string
  nicknameEn: string | null
  title: string | null
  avatarUrl: string | null
  status: string
}

export interface FigureBookAdminData {
  sources: FigureBookAdminItem[]
  characters: FigureBookCharacterOption[]
}

interface ContentRow {
  id: string
  type: string
  external_id: string | null
  external_source: string | null
  record_count: number | null
}

interface LocaleRow {
  content_id: string
  locale: string
  title: string | null
  creator: string | null
  thumbnail_url: string | null
  isbn: string | null
  affiliate_url: Array<{ platform?: string; url?: string }> | null
}

interface SourceRow {
  content_id: string
  updated_at: string
}

interface AssignmentRow {
  content_id: string
  celeb_id: string
  relation_type: string
  sort_order: number
  description: string | null
  description_en: string | null
}

interface EditionRow {
  id: number
  content_id: string
  locale: string
  title: string
  creator: string | null
  description: string | null
  isbn: string | null
  publisher: string | null
  thumbnail_url: string | null
  release_date: string | null
  edition_kind: string | null
  text_scope: string | null
  sort_order: number
  verified: boolean | null
}

interface ProductRow {
  id: number
  edition_id: number
  platform: string
  product_id: string | null
  product_url: string | null
  affiliate_url: string
  quality_evidence: unknown
  checked_at: string | null
  is_active: boolean
}

interface CharacterRow {
  id: string
  slug: string
  nickname: string | null
  nickname_en: string | null
  title: string | null
  avatar_url: string | null
  status: string
}

const ADMIN_PAGE_SIZE = 500

async function loadAllSources(): Promise<SourceRow[]> {
  const admin = createAdminClient()
  const rows: SourceRow[] = []
  for (let from = 0; ; from += ADMIN_PAGE_SIZE) {
    const { data, error } = await admin
      .from('figure_book_contents')
      .select('content_id,updated_at')
      .order('content_id')
      .range(from, from + ADMIN_PAGE_SIZE - 1)
    if (error) throw new Error(`인물 도서 목록 조회 실패: ${error.message}`)
    const page = (data ?? []) as SourceRow[]
    rows.push(...page)
    if (page.length < ADMIN_PAGE_SIZE) break
  }
  return rows.sort((a, b) => b.updated_at.localeCompare(a.updated_at))
}

async function loadAllAssignments(): Promise<AssignmentRow[]> {
  const admin = createAdminClient()
  const rows: AssignmentRow[] = []
  for (let from = 0; ; from += ADMIN_PAGE_SIZE) {
    const { data, error } = await admin
      .from('figure_book_characters')
      .select('content_id,celeb_id,relation_type,sort_order,description,description_en')
      .order('content_id')
      .order('sort_order')
      .order('celeb_id')
      .range(from, from + ADMIN_PAGE_SIZE - 1)
    if (error) throw new Error(`인물 도서 관계 조회 실패: ${error.message}`)
    const page = (data ?? []) as AssignmentRow[]
    rows.push(...page)
    if (page.length < ADMIN_PAGE_SIZE) break
  }
  return rows
}

async function loadAllEditions(): Promise<EditionRow[]> {
  const admin = createAdminClient()
  const rows: EditionRow[] = []
  for (let from = 0; ; from += ADMIN_PAGE_SIZE) {
    const { data, error } = await admin
      .from('figure_book_editions')
      .select('id,content_id,locale,title,creator,description,isbn,publisher,thumbnail_url,release_date,edition_kind,text_scope,sort_order,verified')
      .order('content_id')
      .order('locale')
      .order('sort_order')
      .order('id')
      .range(from, from + ADMIN_PAGE_SIZE - 1)
    if (error) throw new Error(`인물 도서 판본 조회 실패: ${error.message}`)
    const page = (data ?? []) as EditionRow[]
    rows.push(...page)
    if (page.length < ADMIN_PAGE_SIZE) break
  }
  return rows
}

async function loadAllProducts(): Promise<ProductRow[]> {
  const admin = createAdminClient()
  const rows: ProductRow[] = []
  for (let from = 0; ; from += ADMIN_PAGE_SIZE) {
    const { data, error } = await admin
      .from('figure_book_products')
      .select('id,edition_id,platform,product_id,product_url,affiliate_url,quality_evidence,checked_at,is_active')
      .order('edition_id')
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, from + ADMIN_PAGE_SIZE - 1)
    if (error) throw new Error(`인물 도서 상품 조회 실패: ${error.message}`)
    const page = (data ?? []) as ProductRow[]
    rows.push(...page)
    if (page.length < ADMIN_PAGE_SIZE) break
  }
  return rows
}

async function loadAllCharacters(): Promise<CharacterRow[]> {
  const admin = createAdminClient()
  const rows: CharacterRow[] = []
  for (let from = 0; ; from += ADMIN_PAGE_SIZE) {
    const { data, error } = await admin
      .from('celebs')
      .select('id,slug,nickname,nickname_en,title,avatar_url,status:publication_status')
      .order('nickname')
      .order('id')
      .range(from, from + ADMIN_PAGE_SIZE - 1)
    if (error) throw new Error(`인물 목록 조회 실패: ${error.message}`)
    const page = (data ?? []) as CharacterRow[]
    rows.push(...page)
    if (page.length < ADMIN_PAGE_SIZE) break
  }
  return rows
}

function summarizeContents(
  contents: ContentRow[],
  locales: LocaleRow[],
): FigureBookContentSummary[] {
  const localesByContent = new Map<string, LocaleRow[]>()
  for (const locale of locales) {
    const rows = localesByContent.get(locale.content_id) ?? []
    rows.push(locale)
    localesByContent.set(locale.content_id, rows)
  }

  return contents.map((content) => {
    const editions = localesByContent.get(content.id) ?? []
    const ko = editions.find((edition) => edition.locale === 'ko')
    const en = editions.find((edition) => edition.locale === 'en')
    const primary = ko ?? en

    return {
      id: content.id,
      type: content.type,
      externalId: content.external_id,
      externalSource: content.external_source,
      recordCount: content.record_count ?? 0,
      title: primary?.title?.trim() || content.external_id || content.id,
      creator: primary?.creator?.trim() || null,
      thumbnailUrl: primary?.thumbnail_url || en?.thumbnail_url || null,
      isbn: primary?.isbn || null,
      hasEnglishAmazon: false,
      editionCount: 0,
      activeProductCount: 0,
    }
  })
}

async function loadContentSummaries(
  contentIds: string[],
): Promise<FigureBookContentSummary[]> {
  if (contentIds.length === 0) return []

  const admin = createAdminClient()
  const contents: ContentRow[] = []
  const locales: LocaleRow[] = []

  // .in() URL 길이 한계를 피한다. 인물 도서가 늘어도 200개씩 고정한다.
  for (let from = 0; from < contentIds.length; from += 200) {
    const ids = contentIds.slice(from, from + 200)
    const [contentResult, localeResult] = await Promise.all([
      admin
        .from('contents')
        .select('id,type,external_id,external_source,record_count')
        .in('id', ids),
      admin
        .from('content_locales')
        .select('content_id,locale,title,creator,thumbnail_url,isbn,affiliate_url')
        .in('content_id', ids),
    ])

    if (contentResult.error) {
      throw new Error(`인물 도서 콘텐츠 조회 실패: ${contentResult.error.message}`)
    }
    if (localeResult.error) {
      throw new Error(`인물 도서 locale 조회 실패: ${localeResult.error.message}`)
    }

    contents.push(...((contentResult.data ?? []) as ContentRow[]))
    locales.push(...((localeResult.data ?? []) as LocaleRow[]))
  }

  return summarizeContents(contents, locales)
}

export async function getFigureBookAdminData(): Promise<FigureBookAdminData> {
  await requireAdmin()
  const [sourceRows, assignmentRows, characterRows, editionRows, productRows] = await Promise.all([
    loadAllSources(),
    loadAllAssignments(),
    loadAllCharacters(),
    loadAllEditions(),
    loadAllProducts(),
  ])
  const summaries = await loadContentSummaries(
    sourceRows.map((row) => row.content_id),
  )
  const summaryById = new Map(summaries.map((summary) => [summary.id, summary]))
  const assignmentsByContent = new Map<string, FigureBookCharacterAssignment[]>()
  const productsByEdition = new Map<number, FigureBookProductAdminItem[]>()
  for (const product of productRows) {
    if (product.platform !== 'coupang' && product.platform !== 'amazon') continue
    const current = productsByEdition.get(product.edition_id) ?? []
    current.push({
      id: product.id,
      platform: product.platform,
      productId: product.product_id,
      productUrl: product.product_url,
      affiliateUrl: product.affiliate_url,
      qualityEvidence: Array.isArray(product.quality_evidence)
        ? product.quality_evidence.filter((value): value is string => typeof value === 'string')
        : [],
      checkedAt: product.checked_at,
      isActive: product.is_active,
    })
    productsByEdition.set(product.edition_id, current)
  }

  const editionsByContent = new Map<string, FigureBookEditionAdminItem[]>()
  for (const edition of editionRows) {
    if (edition.locale !== 'ko' && edition.locale !== 'en') continue
    const current = editionsByContent.get(edition.content_id) ?? []
    current.push({
      id: edition.id,
      contentId: edition.content_id,
      locale: edition.locale,
      title: edition.title,
      creator: edition.creator,
      description: edition.description,
      isbn: edition.isbn,
      publisher: edition.publisher,
      thumbnailUrl: edition.thumbnail_url,
      releaseDate: edition.release_date,
      editionKind: edition.edition_kind,
      textScope: edition.text_scope,
      sortOrder: edition.sort_order,
      verified: edition.verified,
      products: productsByEdition.get(edition.id) ?? [],
    })
    editionsByContent.set(edition.content_id, current)
  }

  for (const assignment of assignmentRows) {
    if (!isFigureBookRelationType(assignment.relation_type)) {
      throw new Error(`지원하지 않는 인물 도서 관계입니다: ${assignment.relation_type}`)
    }
    const contentId = assignment.content_id
    const current = assignmentsByContent.get(contentId) ?? []
    current.push({
      celebId: assignment.celeb_id,
      relationType: assignment.relation_type,
      sortOrder: assignment.sort_order,
      description: assignment.description?.trim() || null,
      descriptionEn: assignment.description_en?.trim() || null,
    })
    assignmentsByContent.set(contentId, current)
  }

  const sources = sourceRows.flatMap((row): FigureBookAdminItem[] => {
    const summary = summaryById.get(row.content_id)
    if (!summary) return []
    const assignments = assignmentsByContent.get(summary.id) ?? []
    const editions = editionsByContent.get(summary.id) ?? []
    const activeProducts = editions.flatMap((edition) => (
      edition.products.filter((product) => product.isActive)
    ))
    return [{
      ...summary,
      hasEnglishAmazon: editions.some((edition) => (
        edition.locale === 'en'
        && edition.products.some((product) => product.isActive && product.platform === 'amazon')
      )),
      editionCount: editions.length,
      activeProductCount: activeProducts.length,
      characterIds: assignments.map((assignment) => assignment.celebId),
      assignments,
      editions,
      updatedAt: row.updated_at,
    }]
  })

  const characters: FigureBookCharacterOption[] = characterRows.map((row) => ({
    id: row.id,
    slug: row.slug,
    nickname: row.nickname ?? row.slug,
    nicknameEn: row.nickname_en,
    title: row.title,
    avatarUrl: row.avatar_url,
    status: row.status,
  }))

  return { sources, characters }
}

export async function searchFigureBookCandidates(
  rawQuery: string,
): Promise<FigureBookContentSummary[]> {
  await requireAdmin()
  const query = rawQuery.trim().slice(0, 80)
  if (query.length < 2) return []

  const admin = createAdminClient()
  const pattern = `%${query}%`
  const [titleResult, creatorResult, externalResult] = await Promise.all([
    admin
      .from('content_locales')
      .select('content_id')
      .ilike('title', pattern)
      .limit(20),
    admin
      .from('content_locales')
      .select('content_id')
      .ilike('creator', pattern)
      .limit(20),
    admin
      .from('contents')
      .select('id')
      .ilike('external_id', pattern)
      .limit(20),
  ])

  if (titleResult.error) throw new Error(`콘텐츠 제목 검색 실패: ${titleResult.error.message}`)
  if (creatorResult.error) throw new Error(`콘텐츠 창작자 검색 실패: ${creatorResult.error.message}`)
  if (externalResult.error) throw new Error(`콘텐츠 외부 ID 검색 실패: ${externalResult.error.message}`)

  const contentIds = [...new Set([
    ...(titleResult.data ?? []).map((row) => row.content_id as string),
    ...(creatorResult.data ?? []).map((row) => row.content_id as string),
    ...(externalResult.data ?? []).map((row) => row.id as string),
  ])].slice(0, 30)

  const summaries = await loadContentSummaries(contentIds)
  return summaries.filter((summary) => summary.type === 'BOOK').sort((a, b) => (
    b.recordCount - a.recordCount
    || a.title.localeCompare(b.title, 'ko')
  ))
}

export async function saveFigureBook(input: {
  contentId: string
  relations: Array<{
    celebId: string
    relationType: FigureBookRelationType
  }>
}): Promise<void> {
  await requireAdmin()
  const contentId = input.contentId.trim()
  const relations = input.relations.map((relation) => ({
    celebId: relation.celebId.trim(),
    relationType: relation.relationType,
  }))
  const celebIds = relations.map((relation) => relation.celebId)

  if (!contentId) throw new Error('대표 콘텐츠 ID가 필요합니다')
  if (celebIds.some((id) => !id)) throw new Error('비어 있는 인물 ID가 포함되어 있습니다')
  if (new Set(celebIds).size !== celebIds.length) {
    throw new Error('동일한 인물을 한 도서에 중복 연결할 수 없습니다')
  }
  if (relations.some((relation) => (
    !isFigureBookRelationType(relation.relationType)
  ))) {
    throw new Error('관계는 등장·연관·창작 가운데 하나여야 합니다')
  }

  const admin = createAdminClient()
  const { data: previous, error: previousError } = await admin
    .from('figure_book_characters')
    .select('celeb_id')
    .eq('content_id', contentId)
  if (previousError) throw new Error(`기존 인물 도서 관계 조회 실패: ${previousError.message}`)

  const { error } = await admin.rpc('set_figure_book_relations', {
    p_content_id: contentId,
    p_relations: relations.map((relation, sortOrder) => ({
      celeb_id: relation.celebId,
      relation_type: relation.relationType,
      sort_order: sortOrder,
    })),
  })
  if (error) throw new Error(`인물 도서 저장 실패: ${error.message}`)

  const affectedCelebIds = [...new Set([...(previous ?? []).map((row) => row.celeb_id), ...celebIds])]
  const { data: celebs, error: celebsError } = affectedCelebIds.length > 0
    ? await admin.from('celebs').select('id, slug').in('id', affectedCelebIds)
    : { data: [], error: null }
  if (celebsError) throw new Error(`인물 slug 조회 실패: ${celebsError.message}`)

  revalidatePath('/figure-books')
  revalidatePath(`/contents/${contentId}`)
  await revalidateWebItems(
    [
      { domain: CACHE_TAGS.CONTENTS, id: contentId },
      ...affectedCelebIds.map((id) => ({ domain: CACHE_TAGS.CELEBS, id })),
      ...(celebs ?? []).flatMap((celeb) => (
        celeb.slug ? [{ domain: CACHE_TAGS.CELEBS, id: celeb.slug }] : []
      )),
    ],
    [CACHE_TAGS.FIGURE_BOOKS, CACHE_TAGS.CELEBS, CACHE_TAGS.CONTENTS],
  )
}

export async function saveFigureBookCharacterDescription(input: {
  contentId: string
  celebId: string
  description: string
  descriptionEn: string
}): Promise<void> {
  await requireAdmin()
  const contentId = input.contentId.trim()
  const celebId = input.celebId.trim()
  const description = input.description.trim() || null
  const descriptionEn = input.descriptionEn.trim() || null

  if (!contentId) throw new Error('대표 콘텐츠 ID가 필요합니다')
  if (!celebId) throw new Error('인물 ID가 필요합니다')

  const admin = createAdminClient()
  if (descriptionEn) {
    const { data: englishEdition, error: englishEditionError } = await admin
      .from('figure_book_purchase_options')
      .select('edition_id')
      .eq('content_id', contentId)
      .eq('locale', 'en')
      .eq('platform', 'amazon')
      .limit(1)
      .maybeSingle()
    if (englishEditionError) {
      throw new Error(`영문판 구매 링크 조회 실패: ${englishEditionError.message}`)
    }
    if (!englishEdition) {
      throw new Error('영어 등장 설명은 실제 영문판의 Amazon 링크를 먼저 등록해야 저장할 수 있습니다')
    }
  }
  const [currentResult, celebResult] = await Promise.all([
    admin
      .from('figure_book_characters')
      .select('relation_type,description,description_en')
      .eq('content_id', contentId)
      .eq('celeb_id', celebId)
      .maybeSingle(),
    admin
      .from('celebs')
      .select('slug')
      .eq('id', celebId)
      .maybeSingle(),
  ])
  if (currentResult.error) {
    throw new Error(`기존 등장 설명 조회 실패: ${currentResult.error.message}`)
  }
  if (!currentResult.data) throw new Error('저장할 인물 도서 관계를 찾을 수 없습니다')
  if (currentResult.data.relation_type !== 'appearance') {
    throw new Error('등장 관계에만 작품 속 등장 설명을 저장할 수 있습니다')
  }
  if (currentResult.data.relation_type !== 'appearance') {
    throw new Error(`지원하지 않는 인물 도서 관계입니다: ${currentResult.data.relation_type}`)
  }
  if (celebResult.error) {
    throw new Error(`인물 slug 조회 실패: ${celebResult.error.message}`)
  }

  const currentDescription = currentResult.data.description?.trim() || null
  const currentDescriptionEn = currentResult.data.description_en?.trim() || null
  if (currentDescription === description && currentDescriptionEn === descriptionEn) return

  const { data: updated, error: updateError } = await admin
    .from('figure_book_characters')
    .update({ description, description_en: descriptionEn })
    .eq('content_id', contentId)
    .eq('celeb_id', celebId)
    .select('celeb_id')
    .maybeSingle()
  if (updateError) throw new Error(`등장 설명 저장 실패: ${updateError.message}`)
  if (!updated) throw new Error('저장할 인물 도서 관계를 찾을 수 없습니다')

  revalidatePath('/figure-books')
  revalidatePath(`/contents/${contentId}`)
  try {
    await revalidateWebItems(
      [
        { domain: CACHE_TAGS.CONTENTS, id: contentId },
        { domain: CACHE_TAGS.CELEBS, id: celebId },
        ...(celebResult.data?.slug
          ? [{ domain: CACHE_TAGS.CELEBS, id: celebResult.data.slug }]
          : []),
      ],
      [CACHE_TAGS.FIGURE_BOOKS, CACHE_TAGS.CELEBS, CACHE_TAGS.CONTENTS],
    )
  } catch {
    // 운영 DB 트리거도 같은 태그를 무효화한다. 저장 성공을 캐시 호출 실패로 되돌리지 않는다.
  }
}

const EDITION_KINDS = new Set<string>(SERVICE_BOOK_EDITION_KINDS)

function nullableText(value: string): string | null {
  return value.trim() || null
}

function editionSources(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

function validateEditionInput(input: {
  contentId: string
  locale: string
  title: string
  isbn: string
  releaseDate: string
  editionKind: string
  sortOrder: number
}) {
  if (!input.contentId.trim()) throw new Error('인물 도서 작품 ID가 필요합니다')
  if (input.locale !== 'ko' && input.locale !== 'en') throw new Error('판본 언어는 ko 또는 en이어야 합니다')
  if (!input.title.trim()) throw new Error('판본 제목이 필요합니다')
  const isbn = toIsbn13(input.isbn)
  if (!isbn) {
    throw new Error('정확한 판본을 구별할 ISBN-10 또는 ISBN-13이 필요합니다')
  }
  if (input.releaseDate && !/^\d{4}-\d{2}-\d{2}$/.test(input.releaseDate)) {
    throw new Error('출간일은 YYYY-MM-DD 형식이어야 합니다')
  }
  if (input.editionKind && !EDITION_KINDS.has(input.editionKind)) {
    throw new Error('지원하지 않는 판본 성격입니다')
  }
  if (!Number.isInteger(input.sortOrder) || input.sortOrder < 0) {
    throw new Error('판본 순서는 0 이상의 정수여야 합니다')
  }
  return isbn
}

async function revalidateSourceCatalog(contentId: string) {
  revalidatePath('/figure-books')
  revalidatePath(`/contents/${contentId}`)
  await revalidateWebItems(
    [{ domain: CACHE_TAGS.CONTENTS, id: contentId }],
    [CACHE_TAGS.FIGURE_BOOKS],
  )
}

export async function saveFigureBookEdition(input: {
  editionId?: number
  contentId: string
  locale: string
  title: string
  creator: string
  description: string
  isbn: string
  publisher: string
  thumbnailUrl: string
  releaseDate: string
  editionKind: string
  textScope: string
  sortOrder: number
  verified: boolean
}): Promise<void> {
  await requireAdmin()
  const contentId = input.contentId.trim()
  const isbn = validateEditionInput({ ...input, contentId })
  const admin = createAdminClient()
  const book = await resolveExternalBookInput({
    externalId: isbn, externalSource: input.locale === 'en' ? 'openlibrary' : koBookSource(),
    title: input.title, creator: input.creator, coverImageUrl: input.thumbnailUrl, metadata: { isbn },
  })
  if (book.locale !== input.locale) throw new Error('선택한 판본 언어와 공식 응답이 다릅니다')
  const attribution = await verifyEditionWork(admin, {
    contentId, locale: book.locale, isbn, title: book.title, creator: book.creator,
    publisher: typeof book.metadata.publisher === 'string' ? book.metadata.publisher : null,
    sourceUrl: String(book.metadata.link ?? ''),
    workKey: typeof book.metadata.workKey === 'string' ? book.metadata.workKey : null,
    workTitle: typeof book.metadata.workTitle === 'string' ? book.metadata.workTitle : null,
    editionKind: input.editionKind, textScope: input.textScope,
    translators: Array.isArray(book.metadata.translators) ? book.metadata.translators as string[] : undefined,
  })
  const provenance = { primary: book.externalSource, isbn: book.metadata.link, title: book.metadata.link,
    creator: book.metadata.link, publisher: book.metadata.link, physical_format: book.metadata.physical_format ?? null,
    thumbnail: book.coverImageUrl ? book.metadata.link : 'confirmed_unavailable', work_attribution: attribution,
    ...(Array.isArray(book.metadata.translators) && book.metadata.translators.length ? { translators: book.metadata.translators } : {}) }
  const mutable = {
    title: book.title,
    creator: book.creator,
    publisher: typeof book.metadata.publisher === 'string' ? book.metadata.publisher : null,
    thumbnail_url: book.coverImageUrl,
    release_date: nullableText(input.releaseDate),
    edition_kind: nullableText(input.editionKind),
    text_scope: nullableText(input.textScope),
    sort_order: input.sortOrder,
    verified: input.verified,
  }

  if (input.editionId) {
    const { data: current, error: currentError } = await admin
      .from('figure_book_editions')
      .select('id,content_id,locale,isbn,title,creator,publisher,thumbnail_url,description,sources')
      .eq('id', input.editionId)
      .maybeSingle()
    if (currentError) throw new Error(`기존 판본 조회 실패: ${currentError.message}`)
    if (!current) throw new Error('수정할 판본을 찾을 수 없습니다')
    if (current.content_id !== contentId || current.locale !== input.locale || toIsbn13(current.isbn ?? '') !== isbn) {
      throw new Error('현재 판본의 대표 ISBN으로 수정하세요. 같은 번역의 다른 상품은 기존 판본 아래 연결합니다')
    }
    const introduction = await resolveBookIntroductionEdit({ description: input.description, isbn, locale: book.locale, current })
    const { error } = await admin
      .from('figure_book_editions')
      .update({ ...mutable, ...introduction, sources: { ...editionSources(introduction.sources), ...provenance } })
      .eq('id', input.editionId)
    if (error) throw new Error(`판본 수정 실패: ${error.message}`)
  } else {
    const introduction = await resolveBookIntroductionEdit({ description: input.description, isbn, locale: book.locale })
    const { error } = await admin
      .from('figure_book_editions')
      .insert({
        content_id: contentId,
        locale: input.locale,
        isbn,
        ...mutable,
        ...introduction,
        sources: { ...editionSources(introduction.sources), ...provenance },
      })
    if (error?.code === '23505') throw new Error('이 작품에 같은 언어·ISBN 판본이 이미 있습니다')
    if (error) throw new Error(`판본 추가 실패: ${error.message}`)
  }

  await revalidateSourceCatalog(contentId)
}

export async function replaceFigureBookProduct(input: {
  editionId: number
  platform: string
  productId: string
  productUrl: string
  affiliateUrl: string
  qualityEvidence: string[]
}): Promise<void> {
  await requireAdmin()
  if (!Number.isInteger(input.editionId) || input.editionId <= 0) {
    throw new Error('판본 ID가 올바르지 않습니다')
  }
  const evidence = validateProductInput(input)
  const admin = createAdminClient()
  const { data: edition, error: editionError } = await admin
    .from('figure_book_editions')
    .select('content_id,locale')
    .eq('id', input.editionId)
    .maybeSingle()
  if (editionError) throw new Error(`판본 조회 실패: ${editionError.message}`)
  if (!edition) throw new Error('상품을 연결할 판본을 찾을 수 없습니다')
  const expectedPlatform = edition.locale === 'en' ? 'amazon' : 'coupang'
  if (input.platform !== expectedPlatform) {
    throw new Error(`${edition.locale} 판본의 판매처는 ${expectedPlatform}이어야 합니다`)
  }

  const { error } = await admin.rpc('replace_figure_book_product', {
    p_edition_id: input.editionId,
    p_platform: input.platform,
    p_product_id: input.productId.trim(),
    p_product_url: input.productUrl.trim(),
    p_affiliate_url: input.affiliateUrl.trim(),
    p_quality_evidence: evidence,
    p_checked_at: new Date().toISOString(),
  })
  if (error) throw new Error(`판본 상품 교체 실패: ${error.message}`)
  await revalidateSourceCatalog(edition.content_id)
}

export async function deactivateFigureBookProduct(input: {
  editionId: number
  platform: string
}): Promise<void> {
  await requireAdmin()
  if (input.platform !== 'coupang' && input.platform !== 'amazon') {
    throw new Error('판매처는 coupang 또는 amazon이어야 합니다')
  }
  const admin = createAdminClient()
  const { data: edition, error: editionError } = await admin
    .from('figure_book_editions')
    .select('content_id')
    .eq('id', input.editionId)
    .maybeSingle()
  if (editionError) throw new Error(`판본 조회 실패: ${editionError.message}`)
  if (!edition) throw new Error('상품을 해제할 판본을 찾을 수 없습니다')

  const { error } = await admin.rpc('deactivate_figure_book_product', {
    p_edition_id: input.editionId,
    p_platform: input.platform,
  })
  if (error) throw new Error(`판본 상품 해제 실패: ${error.message}`)
  await revalidateSourceCatalog(edition.content_id)
}

export async function removeFigureBook(contentId: string): Promise<void> {
  await requireAdmin()
  const id = contentId.trim()
  if (!id) throw new Error('대표 콘텐츠 ID가 필요합니다')

  const admin = createAdminClient()
  const { data: previous, error: previousError } = await admin
    .from('figure_book_characters')
    .select('celeb_id')
    .eq('content_id', id)
  if (previousError) throw new Error(`기존 인물 도서 관계 조회 실패: ${previousError.message}`)

  const { error } = await admin
    .from('figure_book_contents')
    .delete()
    .eq('content_id', id)
  if (error) throw new Error(`인물 도서 지정 해제 실패: ${error.message}`)

  const affectedCelebIds = [...new Set((previous ?? []).map((row) => row.celeb_id))]
  const { data: celebs, error: celebsError } = affectedCelebIds.length > 0
    ? await admin.from('celebs').select('id, slug').in('id', affectedCelebIds)
    : { data: [], error: null }
  if (celebsError) throw new Error(`인물 slug 조회 실패: ${celebsError.message}`)

  revalidatePath('/figure-books')
  revalidatePath(`/contents/${id}`)
  await revalidateWebItems(
    [
      { domain: CACHE_TAGS.CONTENTS, id },
      ...affectedCelebIds.map((celebId) => ({ domain: CACHE_TAGS.CELEBS, id: celebId })),
      ...(celebs ?? []).flatMap((celeb) => (
        celeb.slug ? [{ domain: CACHE_TAGS.CELEBS, id: celeb.slug }] : []
      )),
    ],
    [CACHE_TAGS.FIGURE_BOOKS, CACHE_TAGS.CELEBS, CACHE_TAGS.CONTENTS],
  )
}

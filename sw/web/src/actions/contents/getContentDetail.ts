'use server'

import { cache } from 'react'
import { CACHE_TAGS } from '@feelandnote/shared/constants/cache-tags'
import { createClient } from '@/lib/db/server'
import { createStaticClient } from '@/lib/db/static'
import { MERGED_WORK_IDS_KEY } from '@feelandnote/shared/lib/book-metadata'
import { getContentById } from './getContentById'
import { fetchContentMetadata, type ContentMetadata } from './fetchContentMetadata'
import { getPublicReviewFeed, getReviewFeed, type ReviewFeedItem } from './getReviewFeed'
import { getProfile } from '@/actions/user'
import {
  getFigureBookCharactersForContent,
  type FigureBookCharacter,
} from '@/actions/figure-books/getFigureBooks'
import { FIGURE_BOOK_DETAIL_CATALOG_SELECT } from '@/actions/figure-books/figureBookEditions'
import { resolveFigureBookCatalog, type FigureBookCatalogContent } from '@/actions/figure-books/figureBookCatalog'
import { pickPurchaseEdition } from '@/actions/figure-books/figureBookLocale'
import { getCuratedEntriesForContent } from '@/actions/library/curated'
import type { ContentCuratedEntry } from '@/actions/library/types'
import type { CategoryId } from '@/constants/categories'
import type { ContentType, ContentStatus } from '@/types/database'
import type { AffiliateLink } from '@/constants/affiliatePlatforms'
import { getLocale } from 'next-intl/server'
import { CL_SELECT, flattenLocales, type ContentLocaleRow, type TitleBadge } from '@/lib/utils/content-locale'
import { cachedDetail, throwOnQueryError } from '@/lib/cache'
import {
  dropForeignDisplayText,
  pickIntroForLocale,
  stripLocalizedMeta,
} from '@/lib/utils/content-locale-text'
import { getBookIntroductionEntry } from './fetchBookMetadata'
import { isDeveloperMode } from '@/lib/developer-mode'
import { resolveBookIsbn, selectBookIntroduction, type BookIntroductionReference, type BookIntroductionAttribution } from '@/lib/utils/book-description'
import { withoutBookDescription } from '@feelandnote/shared/lib/book-metadata'
import { applyContentBookEdition, type ContentBookEdition } from '@/lib/books/contentEdition'
import { getBookSearchLanguage, type BookSearchLanguage } from '@feelandnote/content-search/book-search-language'
import { getEnglishBookPurchaseLinks } from '@/lib/books/amazonBookSearch'
import { resolveMediaBannerTheme, type MediaBannerTheme } from '@/lib/contentBanner'
import { blockedBookEditionReason, excludedBookWorkReason } from '@feelandnote/content-search/book-edition-policy'

// #region 타입 정의
export interface ContentDetailData {
  content: {
    id: string
    externalId: string
    externalSource?: string
    title: string
    /** 요청 locale의 확인된 언어판 제목이 아닐 때 제목 앞에 붙는 표시 */
    titleBadge?: TitleBadge | null
    creator?: string
    thumbnail?: string
    description?: string
    bookIntroduction?: BookIntroductionReference | null
    introductionAttribution?: BookIntroductionAttribution
    releaseDate?: string
    type: ContentType
    category: CategoryId
    metadata?: Record<string, unknown> | null
    affiliateLinks?: AffiliateLink[]
    /** 감상·서지는 열람하되 선정에서 제외된 작품·언어 카드의 구매 연결은 차단한다. */
    bookPurchaseBlocked?: boolean
    sources?: unknown
    /** 현재 표시한 판본과 구매 링크 조회의 ISBN을 일치시킨다. */
    purchaseEditionId?: number
    /** 실제 판본 선택. 감상과 리뷰는 id의 작품에 그대로 귀속된다. */
    bookEditions?: ContentBookEdition[]
    editionLocale?: 'ko' | 'en'
    enrichmentPending?: boolean
    mediaBannerTheme?: MediaBannerTheme
  }
  userRecord: {
    id: string
    status: ContentStatus
    rating: number | null
    review: string | null
    reviewPresets?: string[]
    isSpoiler: boolean
    createdAt: string
    updatedAt: string
  } | null
  isLoggedIn: boolean
  initialReviews: ReviewFeedItem[]
  fictionCharacters: FigureBookCharacter[]
  /** 이 작품을 뽑은 기관·목록 (대학 필독서·언론 선정·수상 이력) */
  curatedEntries: ContentCuratedEntry[]
}
// #endregion

const TYPE_TO_CATEGORY: Record<ContentType, CategoryId> = {
  BOOK: 'book',
  VIDEO: 'video',
  GAME: 'game',
  MUSIC: 'music',
}

const TYPE_MAP: Record<CategoryId, ContentType> = {
  book: 'BOOK',
  video: 'VIDEO',
  game: 'GAME',
  music: 'MUSIC',
  all: 'BOOK',
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function getLocaleDescription(locales: ContentLocaleRow[] | null | undefined, locale: string): string | undefined {
  const row = locales?.find(l => l.locale === locale)
  return row?.description ?? undefined
}

function getLocalePublisher(locales: ContentLocaleRow[] | null | undefined, locale: string): string | undefined {
  const row = locales?.find(l => l.locale === locale)
  return row?.publisher ?? undefined
}

function overrideBookLink(metadata: Record<string, unknown> | null, bookLocale: string, type: string): Record<string, unknown> | null {
  if (!metadata || bookLocale !== 'en' || type !== 'BOOK') return metadata
  const isbn = metadata.isbn as string | undefined
  if (isbn) {
    return { ...metadata, link: `https://books.google.com/books?vid=ISBN${isbn}` }
  }
  return metadata
}

/** 원전 작품의 대표 판본 — 한국어는 YES24가 찾을 ISBN 판본, 영어는 아마존 상품 판본이 먼저다(쿠팡은 같은 판본의 보조 링크) */
async function fetchDefaultFigureBookEdition(
  contentId: string,
  locale: string,
  content: FigureBookCatalogContent,
): Promise<{ selected: ContentBookEdition | null; editions: ContentBookEdition[]; hasCatalogEditions: boolean }> {
  const db = createStaticClient()
  let editions: ContentBookEdition[]
  let hasCatalogEditions = false
  try {
    const locales = locale === 'en' ? ['en', 'ko'] as const : ['ko', 'en'] as const
    const maps = await Promise.all(locales.map(bookLocale => resolveFigureBookCatalog(db, [content], bookLocale, true, true)))
    hasCatalogEditions = maps.some(map => map.has(contentId))
    editions = maps.flatMap((map, index) => (map.get(contentId) ?? []).map(edition => ({ ...edition, locale: locales[index] })))
  } catch (error) {
    throw new Error(`원전 기본 판본 조회 실패: ${error instanceof Error ? error.message : String(error)}`)
  }
  const fallbackLocale = locale === 'en' ? 'ko' : 'en'
  const selected = pickPurchaseEdition(editions.filter(edition => edition.locale === locale), locale)
    ?? pickPurchaseEdition(editions.filter(edition => edition.locale === fallbackLocale), fallbackLocale)
  return { selected: selected ? editions.find(edition => edition.id === selected.id) ?? null : null, editions, hasCatalogEditions }
}

// #region 콘텐츠 자체 정보 (인증 비의존, 캐시)
async function fetchContentDataPublic(
  contentId: string,
  category: CategoryId | null,
  locale: string,
  bookLanguage?: BookSearchLanguage,
  initial = false,
): Promise<ContentDetailData['content'] | null> {
  const db = createStaticClient()
  const contentSelect = `id, external_id, external_source, type, release_date, metadata, content_locales(${CL_SELECT}), ${FIGURE_BOOK_DETAIL_CATALOG_SELECT}`

  function buildDbContent(raw: Record<string, unknown>) {
    const locales = raw.content_locales as ContentLocaleRow[] | null
    const flat = flattenLocales(locales, locale, raw.type as string)
    const sourceMarker = raw.catalog
    return {
      id: raw.id as string,
      external_id: raw.external_id as string | null,
      external_source: raw.external_source as string | undefined,
      type: raw.type as string,
      metadata: raw.type === 'BOOK'
        ? withoutBookDescription((raw.metadata as Record<string, unknown> | null) ?? {})
        : raw.metadata as Record<string, unknown> | null,
      catalogContent: raw as unknown as FigureBookCatalogContent,
      title: flat.title,
      title_badge: flat.title_badge,
      creator: flat.creator,
      thumbnail_url: flat.thumbnail_url,
      description: getLocaleDescription(locales, locale),
      exactLocale: locales?.find((item) => item.locale === locale),
      publisher: getLocalePublisher(locales, locale),
      isbn_en: flat.isbn_en,
      isbn: locales?.find((item) => item.locale === locale)?.isbn,
      release_date: raw.release_date as string | null,
      affiliate_url: flat.affiliate_url,
      is_figure_book: Array.isArray(sourceMarker)
        ? sourceMarker.length > 0
        : Boolean(sourceMarker && typeof sourceMarker === 'object'),
    }
  }

  // UUID 또는 external_id로 contents 조회
  let dbContent: ReturnType<typeof buildDbContent> | null = null

  // id 컬럼은 UUID다. 모양이 다른 값(외부 식별자)을 넣으면 PostgREST가 형식 오류를 돌려주므로
  // 처음부터 두드리지 않는다(getContentBrief와 같은 규칙). 그래야 아래에서 진짜 장애만 던질 수 있다.
  const { data: byId, error: byIdError } = UUID_PATTERN.test(contentId)
    ? await db
        .from('contents')
        .select(contentSelect)
        .eq('id', contentId)
        .maybeSingle()
    : { data: null, error: null }

  // 조회 실패를 「없는 작품」으로 캐시하면 API가 복구되어도 404가 계속된다. 던져서 캐시에 남기지 않는다.
  throwOnQueryError('작품 상세 조회', byIdError)

  if (byId) {
    dbContent = buildDbContent(byId as Record<string, unknown>)
  } else {
    const { data: byExternalId, error: byExternalIdError } = await db
      .from('contents')
      .select(contentSelect)
      .eq('external_id', contentId)
      .maybeSingle()
    throwOnQueryError('작품 상세 조회(외부 식별자)', byExternalIdError)
    if (byExternalId) {
      dbContent = buildDbContent(byExternalId as Record<string, unknown>)
    }
  }

  // 도서 외 매체는 실제로 응답한 출처로 소개의 표시 언어를 판정한다.
  const isMetaDescUsable = (source?: string) =>
    locale === 'ko' || source === 'google_books' || source === 'igdb' || source === 'tmdb'

  if (dbContent) {
    const categoryId = TYPE_TO_CATEGORY[dbContent.type as ContentType]
    const externalId = dbContent.external_id || dbContent.id
    const storedMetadata = dbContent.metadata && Object.keys(dbContent.metadata).length > 0
      ? dbContent.metadata
      : null
    const storedDescription = pickIntroForLocale(locale, [dbContent.description,
      storedMetadata?.description, storedMetadata?.overview, storedMetadata?.storyline, storedMetadata?.summary]
      .filter((value): value is string => typeof value === 'string'))
    // 저장된 소개문만으로 영상 상세가 완성되지는 않는다. 상영시간·제작 국가·스틸컷도 보충한다.
    const isTmdbVideo = dbContent.type === 'VIDEO' && /^tmdb-(movie|tv)-\d+$/.test(externalId)
    const needsMetadata = isTmdbVideo || (dbContent.type !== 'BOOK'
      && !(storedMetadata && (storedDescription || dbContent.type === 'MUSIC')))
    const editionSet = dbContent.type === 'BOOK'
      ? await fetchDefaultFigureBookEdition(dbContent.id, locale, dbContent.catalogContent)
      : null
    const sourceEdition = editionSet?.selected ?? null
    const bookPurchaseBlocked = dbContent.type === 'BOOK' && (
      !!excludedBookWorkReason({ contentId: dbContent.id, metadata: dbContent.metadata })
      || !sourceEdition && (editionSet?.hasCatalogEditions
        || !!blockedBookEditionReason({ ...dbContent.exactLocale, contentId: dbContent.id, locale }))
    )
    // 판본 로더가 이미 출처 표시를 조회 정보로 변환했다. 다시 해석하면
    // description: null인 외부 소개의 bookIntroduction을 잃는다.
    const cardBookDisplay = dbContent.type === 'BOOK' && (!sourceEdition || (sourceEdition.locale !== locale && dbContent.exactLocale?.description))
      ? selectBookIntroduction(locale, null, {
        ...dbContent.exactLocale, locale, isbn: resolveBookIsbn(locale, null, dbContent.isbn, externalId),
      })
      : null
    const keepLocaleCardIntro = Boolean(sourceEdition && sourceEdition.locale !== locale
      && cardBookDisplay && (cardBookDisplay.description || cardBookDisplay.bookIntroduction))
    const bookDisplay = dbContent.type === 'BOOK'
      ? (keepLocaleCardIntro ? cardBookDisplay : sourceEdition ?? cardBookDisplay)
      : null
    const metadataResult: ContentMetadata | null = dbContent.type === 'BOOK'
      ? { id: externalId, metadata: { isbn: resolveBookIsbn(locale, sourceEdition?.isbn, dbContent.isbn, externalId) } }
      : await (
      initial || !needsMetadata
        ? Promise.resolve(null)
        : fetchContentMetadata(externalId, dbContent.type as ContentType, dbContent.external_source, locale === 'en' ? 'en' : 'ko')
      )
    /* 소개문 필드 이름이 출처마다 다르다 — TMDB는 overview, IGDB는 summary·storyline이다. */
    const fetchedMeta = metadataResult?.metadata ?? {}
    const dbMetaDesc = (dbContent.type === 'BOOK' || isMetaDescUsable(metadataResult?.source ?? dbContent.external_source))
      ? ([fetchedMeta.description, fetchedMeta.overview, fetchedMeta.storyline, fetchedMeta.summary]
          .find((value): value is string => typeof value === 'string' && value.trim() !== ''))
      : undefined
    const mergedMetadata = metadataResult?.metadata || storedMetadata
      ? isTmdbVideo
        ? { ...stripLocalizedMeta(locale, storedMetadata), ...Object.fromEntries(Object.entries(fetchedMeta).filter(([, value]) => value !== undefined)) }
        : { ...(metadataResult?.metadata ?? {}), ...stripLocalizedMeta(locale, storedMetadata) }
      : null

    const localizedMetadata = dropForeignDisplayText(
      locale,
      overrideBookLink(
        mergedMetadata
          ? { ...mergedMetadata, ...(dbContent.publisher && { publisher: dbContent.publisher }) }
          : mergedMetadata,
        locale, dbContent.type
      ),
    )
    const dbMetadata = sourceEdition
      ? {
          ...(localizedMetadata ?? {}),
          ...(sourceEdition.publisher && { publisher: sourceEdition.publisher }),
          ...(sourceEdition.isbn && { isbn: sourceEdition.isbn }),
        }
      : dbContent.type === 'BOOK'
        ? { ...localizedMetadata, isbn: resolveBookIsbn(locale, null, dbContent.isbn, externalId) }
        : localizedMetadata

    const content: ContentDetailData['content'] = {
      id: dbContent.id,
      externalId,
      title: sourceEdition?.title || dbContent.title,
      // 확인된 판본 제목으로 덮어 쓴 자리에는 미확인 표시를 붙이지 않는다.
      titleBadge: sourceEdition?.title ? null : dbContent.title_badge,
      creator: sourceEdition?.creator || dbContent.creator || (isTmdbVideo && typeof fetchedMeta.director === 'string' ? fetchedMeta.director : undefined),
      thumbnail: sourceEdition?.thumbnailUrl || dbContent.thumbnail_url || undefined,
      description: (bookDisplay ? bookDisplay.description : pickIntroForLocale(locale, [storedDescription, dbMetaDesc])) ?? undefined,
      ...(bookDisplay ? { bookIntroduction: bookDisplay.bookIntroduction } : {}),
      ...(bookDisplay?.introductionAttribution ? { introductionAttribution: bookDisplay.introductionAttribution } : {}),
      releaseDate: sourceEdition?.releaseDate || dbContent.release_date || (isTmdbVideo && typeof fetchedMeta.releaseDate === 'string' ? fetchedMeta.releaseDate : undefined),
      type: dbContent.type as ContentType,
      category: categoryId,
      metadata: dbMetadata,
      mediaBannerTheme: resolveMediaBannerTheme(dbContent.type as ContentType, { ...fetchedMeta, ...storedMetadata }),
      purchaseEditionId: sourceEdition?.id,
      bookEditions: editionSet?.editions,
      ...(dbContent.type === 'BOOK' ? { bookPurchaseBlocked, sources: sourceEdition?.sources ?? dbContent.exactLocale?.sources } : {}),
      ...(initial && needsMetadata
        ? { enrichmentPending: true } : {}),
      affiliateLinks: bookPurchaseBlocked ? undefined : dbContent.is_figure_book
        // 구매처가 없는 판본도 책장에 서므로 링크가 실제로 있을 때만 내보낸다.
        ? sourceEdition?.platform && sourceEdition.purchaseUrl
          ? [{ platform: sourceEdition.platform, url: sourceEdition.purchaseUrl }]
          : undefined
        : (dbContent.affiliate_url as unknown as AffiliateLink[])?.length
            ? (dbContent.affiliate_url as unknown as AffiliateLink[])
            : undefined,
    }
    const applied = sourceEdition ? applyContentBookEdition(content, sourceEdition) : content
    // 타 언어 판본으로 기본 폴백할 때 현재 언어 카드에 저장된 소개가 있으면 덮어쓰지 않고 보존한다.
    return keepLocaleCardIntro && cardBookDisplay
      ? {
          ...applied,
          description: cardBookDisplay.description ?? undefined,
          bookIntroduction: cardBookDisplay.bookIntroduction,
          introductionAttribution: cardBookDisplay.introductionAttribution,
        }
      : applied
  }

  // 외부 API 폴백 (category 필요)
  if (!category) return null

  const selectedLanguage = bookLanguage ?? getBookSearchLanguage(locale)
  const apiContent = await getContentById(contentId, category, selectedLanguage)
  if (!apiContent) return null

  return {
    id: apiContent.id,
    externalId: apiContent.id,
    externalSource: apiContent.externalSource,
    title: apiContent.title,
    creator: apiContent.creator || undefined,
    thumbnail: apiContent.thumbnail || undefined,
    description: (TYPE_MAP[category] === 'BOOK' ? pickIntroForLocale(locale, [apiContent.description]) : apiContent.description) || undefined,
    releaseDate: apiContent.releaseDate || undefined,
    type: TYPE_MAP[category],
    category,
    mediaBannerTheme: resolveMediaBannerTheme(TYPE_MAP[category], apiContent.metadata),
    metadata: TYPE_MAP[category] === 'BOOK'
      ? dropForeignDisplayText(selectedLanguage, withoutBookDescription(apiContent.metadata ?? {}))
      : apiContent.metadata || null,
    ...(category === 'book' && {
      editionLocale: selectedLanguage,
      affiliateLinks: getEnglishBookPurchaseLinks({ locale: selectedLanguage, title: apiContent.title, creator: apiContent.creator, isbn: apiContent.id }),
      ...(apiContent.externalSource === 'openlibrary' && {
        bookIntroduction: { isbn: apiContent.id, source: 'OPEN' as const, sourceUrl: typeof apiContent.metadata?.link === 'string' ? apiContent.metadata.link : null },
        introductionAttribution: { provider: 'openlibrary' as const, url: typeof apiContent.metadata?.link === 'string' ? apiContent.metadata.link : null, translated: false },
      }),
    }),
  }
}

// 서지와 외부 소개는 정적 캐시 수명을 공유한다. 감상문 피드는 사용자 활동용 캐시를 쓴다.
/* 작품 한 건짜리 조회 — 항목 태그를 달아 그 한 건만 비울 수 있게 한다.
   여기서 받는 contentId는 UUID일 수도 external_id일 수도 있어 그대로 식별자로 쓴다. */
const fetchContentDataPublicCached = (contentId: string, category: CategoryId | null, locale: string, bookLanguage?: BookSearchLanguage, initial = false) =>
  cachedDetail(
    CACHE_TAGS.CONTENTS,
    contentId,
    ['content-data-public-progressive-v29-locale-card-intro', initial ? 'initial' : 'complete', isDeveloperMode() ? 'dev-intro-layout-v3' : 'standard', contentId, category ?? '', locale, bookLanguage ?? ''],
    () => fetchContentDataPublic(contentId, category, locale, bookLanguage, initial),
  )

// 외부 소개는 DB 서지 캐시 밖에서 읽는다. 일시 장애가 나도 서지와 구매 링크는 유지한다.
async function withBookIntroduction(
  content: ContentDetailData['content'] | null,
  locale: string,
): Promise<ContentDetailData['content'] | null> {
  if (!content || content.type !== 'BOOK' || !content.bookIntroduction) return content
  const { isbn, source, sourceUrl, storedText } = content.bookIntroduction
  try {
    const introLocale = source === 'OPEN' ? 'en' : 'ko'
    const resolved = await getBookIntroductionEntry(isbn, introLocale, source, sourceUrl, storedText)
    return {
      ...content,
      description: resolved?.description ?? undefined,
      ...(resolved ? { introductionAttribution: resolved.attribution } : {}),
    }
  } catch (error) {
    console.error('[withBookIntroduction]', isbn, error)
    return content
  }
}
// #endregion

// #region 본인 기록 (인증 의존, 캐시 외부)
async function fetchUserRecord(
  userId: string,
  contentId: string,
): Promise<ContentDetailData['userRecord']> {
  const db = await createClient()
  const { data } = await db
    .from('member_contents')
    .select('id, status, rating, review, review_presets, is_spoiler, created_at, updated_at')
    .eq('member_id', userId)
    .eq('content_id', contentId)
    .maybeSingle()

  if (!data) return null

  return {
    id: data.id,
    status: data.status as ContentStatus,
    rating: data.rating,
    review: data.review,
    reviewPresets: data.review_presets ?? [],
    isSpoiler: data.is_spoiler ?? false,
    createdAt: data.created_at,
    updatedAt: data.updated_at,
  }
}
// #endregion

// 공개 조회는 쿠키와 viewer 정보를 읽지 않는다. 구획별 데이터 캐시를 공유한다.
export const getPublicContentDetail = cache(getPublicContentDetailInner)

/** 병합으로 사라진 작품 ID를 흡수한 작품을 찾는다. 작품을 찾지 못한 주소에서만 호출한다. */
export async function getMergedContentId(contentId: string): Promise<string | null> {
  const { data, error } = await createStaticClient().from('contents').select('id')
    .contains('metadata', { [MERGED_WORK_IDS_KEY]: [contentId] }).limit(1).maybeSingle()
  if (error) console.error('[병합 작품 조회]', error.message)
  return data?.id ?? null
}

/** 첫 화면은 저장된 서지만 읽는다. 외부 소개와 리뷰·관련 목록은 별도로 보강한다. */
export async function getInitialPublicContentInfo(contentId: string, locale: string): Promise<ContentDetailData['content'] | null> {
  return fetchContentDataPublicCached(contentId, null, locale, undefined, true)
}

/** 소개 보충에는 작품 정보만 필요하다. 리뷰·등장인물·선정 목록을 다시 읽지 않는다. */
export async function getPublicContentInfo(contentId: string, locale: string): Promise<ContentDetailData['content'] | null> {
  return withBookIntroduction(await fetchContentDataPublicCached(contentId, null, locale), locale)
}

async function getPublicContentDetailInner(
  contentId: string,
  locale: string,
): Promise<ContentDetailData | null> {
  const content = await getPublicContentInfo(contentId, locale)
  if (!content) return null

  const [initialReviews, fictionCharacters, curatedEntries] = await Promise.all([
    getPublicReviewFeed({ contentId: content.id, limit: 10 }, locale),
    getFigureBookCharactersForContent(content.id, locale),
    getCuratedEntriesForContent(content.id, locale),
  ])

  return {
    content,
    userRecord: null,
    isLoggedIn: false,
    initialReviews,
    fictionCharacters,
    curatedEntries,
  }
}

// 정적 본문이 hydration된 뒤 로그인 사용자에게만 개인 기록을 보강한다.
export async function getContentViewerState(
  contentId: string,
): Promise<Pick<ContentDetailData, 'userRecord' | 'isLoggedIn'>> {
  const profile = await getProfile()
  if (!profile) return { userRecord: null, isLoggedIn: false }

  return {
    userRecord: await fetchUserRecord(profile.id, contentId),
    isLoggedIn: true,
  }
}

// React.cache로 같은 RSC 요청(generateMetadata + default export 등) 안의 중복 호출 dedup
export const getContentDetail = cache(getContentDetailInner)

async function getContentDetailInner(
  contentId: string,
  category?: CategoryId,
  bookLanguage?: BookSearchLanguage,
): Promise<ContentDetailData> {
  const locale = await getLocale()
  const contentLocale = category === 'book' && bookLanguage ? bookLanguage : locale
  const profile = await getProfile()
  // 리뷰 피드는 contentId만 필요 — 콘텐츠 조회와 병렬 시작
  const reviewsPromise = getReviewFeed({ contentId, limit: 10 })

  // 콘텐츠 정보(캐시)와 본인 기록(동적) 병렬
  const [content, userRecord] = await Promise.all([
    fetchContentDataPublicCached(contentId, category ?? null, contentLocale, bookLanguage).then((content) => withBookIntroduction(content, content?.editionLocale ?? contentLocale)),
    profile ? fetchUserRecord(profile.id, contentId) : Promise.resolve(null),
  ])

  if (!content) {
    throw new Error('콘텐츠를 찾을 수 없습니다')
  }

  const [initialReviews, fictionCharacters, curatedEntries] = await Promise.all([
    reviewsPromise,
    getFigureBookCharactersForContent(content.id, locale),
    getCuratedEntriesForContent(content.id, locale),
  ])

  return {
    content,
    userRecord,
    isLoggedIn: !!profile,
    initialReviews,
    fictionCharacters,
    curatedEntries,
  }
}

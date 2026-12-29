/*
  파일명: /actions/contents/getContentBrief.ts
  기능: 작품 한 건의 소개·정보만 가볍게 조달한다.
  책임: 펼침 보기가 지금 화면에 띄운 한 건에 대해서만 소개글과 타입별 정보를 채운다.
        상세 페이지용 getContentDetail과 달리 감상문 피드·등장인물·기관 선정을 읽지 않는다.
*/ // ------------------------------
'use server'

import { CACHE_TAGS } from '@feelandnote/shared/constants/cache-tags'
import { createStaticClient } from '@/lib/db/static'
import { cachedDetail, throwOnQueryError, withQueryFallback } from '@/lib/cache'
import { fetchContentMetadata } from './fetchContentMetadata'
import { getBookIntroductionEntry } from './fetchBookMetadata'
import { isDeveloperMode } from '@/lib/developer-mode'
import { resolveBookIsbn, selectBookIntroduction, mediaIntroductionAttribution, type BookIntroductionReference, type BookIntroductionAttribution } from '@/lib/utils/book-description'
import { withoutBookDescription } from '@feelandnote/shared/lib/book-metadata'
import { fetchMusicIntros, type ContentIntroSource } from './fetchMusicIntros'
import type { ContentType } from '@/types/database'
import type { ContentMetadata } from '@/types/content'
import type { CategoryId, VideoSubtype } from '@/constants/categories'
import { CL_SELECT, type ContentLocaleRow } from '@/lib/utils/content-locale'
import { coalesceCacheQuery } from '@/lib/cacheQuery'
import {
  dropForeignDisplayText,
  pickIntroForLocale,
  stripLocalizedMeta,
} from '@/lib/utils/content-locale-text'

// #region 타입
export interface ContentBrief {
  contentId: string
  category: CategoryId
  /** 화면 언어에 맞는 작품 소개. 예약값은 표시하지 않는다. */
  description: string | null
  bookIntroduction?: BookIntroductionReference | null
  introductionAttribution?: BookIntroductionAttribution
  releaseDate: string | null
  metadata: ContentMetadata | null
  subtype?: VideoSubtype
  /** 음악 전용. 애플이 소개를 주지 않아 바깥 출처에서 모은다. 둘 이상이면 화면이 탭으로 보여 준다 */
  introSources?: ContentIntroSource[]
  /** 저장 자료를 먼저 표시한 뒤 클라이언트에서 외부 소개를 보충한다. */
  enrichmentPending?: boolean
}

/** 소개 원천의 장애에도 저장된 서지는 유지하며, 실제 소개 없음과 실패를 구분한다. */
export type ContentBriefResult =
  | { status: 'ready'; brief: ContentBrief | null }
  | { status: 'failed'; brief: ContentBrief | null }
// #endregion

const TYPE_TO_CATEGORY: Record<ContentType, CategoryId> = {
  BOOK: 'book',
  VIDEO: 'video',
  GAME: 'game',
  MUSIC: 'music',
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const BOOK_METADATA_CACHE_VARIANT = process.env.KAKAO_REST_API_KEY ? 'kakao-on' : 'kakao-off'

/* 같은 값이 출처마다 다른 이름으로 저장돼 있다(26.08.10 실측 — 출간일이 publishDate·pubdate·publishedDate
   세 갈래, 원제가 original_title·titleOriginal 두 갈래). 화면 부품은 한 이름만 읽으므로 여기서 모은다.
   앞에 적은 이름이 이긴다. */
const ALIASES: Record<string, readonly string[]> = {
  publishDate: ['publishDate', 'pubdate', 'publishedDate', 'published_date'],
  isbn: ['isbn', 'isbn13', 'isbn_13', 'isbn10', 'isbn_10'],
  releaseDate: ['releaseDate', 'release_date', 'first_release_date', 'firstAirDate'],
  voteAverage: ['voteAverage', 'vote_average'],
  totalTracks: ['totalTracks', 'total_tracks'],
  albumType: ['albumType', 'album_type'],
  // 듣기 링크는 출처마다 이름이 다르다 — 여기서 합치면 애플 주소에 스포티파이 이름이 붙는다. 각자 둔다.
  developer: ['developer'],
  storyline: ['storyline', 'summary'],
  description: ['description', 'overview', 'summary'],
}

/** 표시용 한 벌로 이름을 통일한다. 원래 키도 남겨 둔다 — 이미 맞는 이름으로 들어온 값이 대부분이다. */
function normalizeMetadata(raw: Record<string, unknown> | null): ContentMetadata | null {
  if (!raw || Object.keys(raw).length === 0) return null
  const out: Record<string, unknown> = { ...raw }

  for (const [canonical, names] of Object.entries(ALIASES)) {
    if (out[canonical] != null && out[canonical] !== '') continue
    const hit = names.find((name) => raw[name] != null && raw[name] !== '')
    if (hit) out[canonical] = raw[hit]
  }

  // 게임 발매일은 초 단위 시각으로 들어오는 경우가 있다 — 연도만 남긴다
  const release = out.releaseDate
  if (typeof release === 'number') out.releaseDate = new Date(release * 1000).getFullYear().toString()

  // 장르가 한 덩어리 문자열인 출처가 있다 — 목록 부품이 배열을 기대한다
  if (typeof out.genres === 'string') {
    out.genres = (out.genres as string).split(/[,·/]/).map((g) => g.trim()).filter(Boolean)
  }
  if (!out.genres && typeof out.genre === 'string' && out.genre) {
    out.genres = (out.genre as string).split(/[,·/]/).map((g) => g.trim()).filter(Boolean)
  }

  return out as ContentMetadata
}

/** 외부 메타의 소개문은 출처에 따라 원어(영문)일 수 있다. 국문 화면에서는 믿을 수 있는 출처만 쓴다. */
function isMetaDescUsable(locale: string, source?: string | null): boolean {
  return locale === 'ko'
    ? source === 'kakao_book' || source === 'yes24_book' || source === 'tmdb'
    : source === 'google_books' || source === 'igdb' || source === 'itunes' || source === 'tmdb'
}

async function fetchBrief(contentId: string, locale: string, initial = false): Promise<ContentBrief | null> {
  const db = createStaticClient()

  const { data, error } = await db
    .from('contents')
    .select(`id, type, external_id, external_source, release_date, metadata, content_locales(${CL_SELECT})`)
    .eq('id', contentId)
    .maybeSingle()

  // 조회 자체가 실패한 것과 그런 작품이 없는 것을 가른다 — 실패를 캐시에 박으면 7일간 정보가 사라진다
  throwOnQueryError('getContentBrief 작품 조회', error)
  if (!data) return null

  const row = data as unknown as Record<string, unknown>
  const type = row.type as ContentType
  const locales = row.content_locales as ContentLocaleRow[] | null
  // 소개글은 다른 언어로 대체하지 않는다. NULL은 조사 전이므로 외부 출처를 임의로 고르지 않는다.
  const exactLocale = locales?.find((item) => item.locale === locale)
  const externalId = (row.external_id as string | null) || contentId
  const bookDisplay = type === 'BOOK' ? selectBookIntroduction(locale, null, {
    ...exactLocale, locale, isbn: resolveBookIsbn(locale, null, exactLocale?.isbn, externalId),
  }) : null
  const externalSource = row.external_source as string | null
  const storedRaw = type === 'BOOK'
    ? withoutBookDescription((row.metadata as Record<string, unknown> | null) ?? {})
    : row.metadata as Record<string, unknown> | null
  const storedMetadata = normalizeMetadata(storedRaw)
  const storedDescription = pickIntroForLocale(locale, [exactLocale?.description,
    storedMetadata?.storyline, storedMetadata?.description])
  const needsMetadata = type !== 'BOOK'
    && !(storedMetadata && (storedDescription || type === 'MUSIC'))

  // 음악은 등록할 때 미리듣기와 Apple 링크를 저장한다. 상세를 열 때마다 공개 API를 다시
  // 호출하면 iTunes IP 제한을 소모하므로 저장값이 있을 때는 외부 조회를 생략한다.
  const fetched = initial || !needsMetadata
    ? { id: externalId, metadata: null, source: undefined, subtype: undefined }
    : await fetchContentMetadata(externalId, type, externalSource ?? undefined, locale === 'en' ? 'en' : 'ko')

  // 도서의 저장 소개를 제외한 뒤 서지를 합친다. 다른 매체는 기존 편집값을 유지한다.
  const merged: Record<string, unknown> = {
    ...(row.release_date && type === 'BOOK' ? { publishDate: row.release_date } : {}),
    ...(fetched.metadata ?? {}),
    ...stripLocalizedMeta(locale, storedRaw),
    ...(exactLocale?.publisher ? { publisher: exactLocale.publisher } : {}),
    ...(type === 'BOOK'
      ? { isbn: resolveBookIsbn(locale, null, exactLocale?.isbn, externalId) }
      : exactLocale?.isbn ? { isbn: exactLocale.isbn } : {}),
  }
  const metadata = dropForeignDisplayText(locale, normalizeMetadata(merged))

  const fetchedMetadata = normalizeMetadata(fetched.metadata)
  /* TMDB는 줄거리를 overview로 준다 — 정규화한 쪽을 봐야 영문 화면에서 en-US 줄거리를 집는다. */
  const metaDesc = (type === 'BOOK' || isMetaDescUsable(locale, fetched.source))
    ? (fetchedMetadata?.storyline || fetchedMetadata?.description)
    : undefined

  /* 저장된 메타의 소개문까지 여기서 함께 고른다. 화면 부품이 metadata를 다시 뒤지면
     언어 판정이 두 곳으로 갈라져 영문 화면에 한국어 소개가 다시 샌다. */
  const storedIntro = [metadata?.storyline, metadata?.description].filter(
    (value): value is string => typeof value === 'string',
  )

  /* 음악은 애플이 소개를 주지 않는다. 이름으로 위키백과·Last.fm을 찾아 출처별로 담는다.
     앨범과 곡은 찾는 문서가 다르다 — 애플 주소의 i 파라미터가 곡 단위임을 알려 준다. */
  const koLocale = locales?.find((item) => item.locale === 'ko')
  const enLocale = locales?.find((item) => item.locale === 'en')
  const introSources = !initial && type === 'MUSIC' && !storedDescription
    ? await fetchMusicIntros(
        typeof metadata?.itunesUrl === 'string' && metadata.itunesUrl.includes('?i=') ? 'track' : 'album',
        {
          koTitle: koLocale?.title ?? '',
          koArtist: koLocale?.creator ?? '',
          enTitle: enLocale?.title ?? '',
          enArtist: enLocale?.creator ?? '',
        },
        locale,
      )
    : []

  return {
    contentId,
    category: TYPE_TO_CATEGORY[type],
    description: bookDisplay ? bookDisplay.description : pickIntroForLocale(locale, [exactLocale?.description, metaDesc, ...storedIntro]),
    ...(bookDisplay ? { bookIntroduction: bookDisplay.bookIntroduction } : {}),
    // 책 외 유형도 쓰기 계약이 남긴 출처 URL(sources.description)로 출처 표기를 소급한다
    ...(bookDisplay?.introductionAttribution
      ? { introductionAttribution: bookDisplay.introductionAttribution }
      : type !== 'BOOK'
        ? { introductionAttribution: mediaIntroductionAttribution(exactLocale, externalSource, row.external_id as string | null) ?? undefined }
        : {}),
    releaseDate: (row.release_date as string | null) || (metadata?.publishDate ?? null),
    metadata,
    subtype: (fetched.subtype ?? metadata?.subtype) as VideoSubtype | undefined,
    ...(introSources.length ? { introSources } : {}),
    ...(initial && (bookDisplay?.bookIntroduction || needsMetadata || (type === 'MUSIC' && !storedDescription))
      ? { enrichmentPending: true } : {}),
  }
}

/**
 * 작품 한 건의 소개·정보를 가져온다.
 *
 * 바깥(카카오·TMDB·IGDB·iTunes) 조회가 섞여 있어 첫 호출은 왕복이 생긴다.
 * 결과는 작품 한 건 단위로 저장되므로 같은 작품을 두 번째 열 때는 즉시 돌아온다.
 */
function getCachedContentBrief(contentId: string, safeLocale: string): Promise<ContentBrief | null> {
  return cachedDetail(
    CACHE_TAGS.CONTENTS,
    contentId,
    ['content-brief-v15-source-url', BOOK_METADATA_CACHE_VARIANT, isDeveloperMode() ? 'dev-intro-layout-v3' : 'standard', contentId, safeLocale],
    () => fetchBrief(contentId, safeLocale, true),
  )
}

/** 초기 HTML은 저장된 자료만 읽는다. 외부 서비스 장애가 인물 본문을 막지 않는다. */
export async function getInitialContentBrief(contentId: string, locale: string): Promise<ContentBrief | null> {
  if (!UUID_PATTERN.test(contentId)) return null
  return withQueryFallback('getInitialContentBrief',
    () => getCachedContentBrief(contentId, locale === 'en' ? 'en' : 'ko'), null)
}

export async function getContentBrief(contentId: string, locale: string): Promise<ContentBrief | null> {
  if (!UUID_PATTERN.test(contentId)) return null
  const safeLocale = locale === 'en' ? 'en' : 'ko'
  return withQueryFallback(
    'getContentBrief',
    async () => {
      const brief = await getCachedContentBrief(contentId, safeLocale)
      try {
        return await completeContentBrief(brief, contentId, safeLocale)
      } catch {
        console.error('[getContentBrief] supplementary information unavailable', contentId)
        return brief
      }
    },
    null,
  )
}

/**
 * 펼침 보기의 클라이언트 요청용. 조회 실패를 null로 바꾸지 않아 브라우저가
 * 실제 「소개 없음」과 일시 실패를 구분하고 같은 화면에서 재시도할 수 있게 한다.
 */
export async function getContentBriefStrict(
  contentId: string,
  locale: string,
): Promise<ContentBrief | null> {
  if (!UUID_PATTERN.test(contentId)) return null
  const safeLocale = locale === 'en' ? 'en' : 'ko'
  const brief = await getCachedContentBrief(contentId, safeLocale)
  return completeContentBrief(brief, contentId, safeLocale)
}

/** 화면용 조회. 외부 소개 실패는 예외 대신 재시도할 수 있는 결과로 전달한다. */
export async function getContentBriefResult(contentId: string, locale: string): Promise<ContentBriefResult> {
  if (!UUID_PATTERN.test(contentId)) return { status: 'ready', brief: null }
  const safeLocale = locale === 'en' ? 'en' : 'ko'
  // DB 조회 실패는 소개 공급처 장애와 구별하고 호출부의 요청 재시도를 유지한다.
  const brief = await getCachedContentBrief(contentId, safeLocale)
  try {
    return { status: 'ready', brief: await completeContentBrief(brief, contentId, safeLocale) }
  } catch {
    // 불완전한 결과를 서버 캐시에 저장하거나 「소개 없음」으로 확정하지 않는다.
    return { status: 'failed', brief }
  }
}

async function completeContentBrief(brief: ContentBrief | null, contentId: string, safeLocale: string): Promise<ContentBrief | null> {
  if (!brief?.enrichmentPending) return brief
  return coalesceCacheQuery(JSON.stringify(['content-brief-complete', contentId, safeLocale, isDeveloperMode()]),
    async () => {
      const complete = brief.bookIntroduction
        ? await withBookIntroduction(brief, safeLocale)
        : await fetchBrief(contentId, safeLocale)
      return complete ? { ...complete, enrichmentPending: false } : null
    })
}

// 외부 장애로 비워진 소개를 서지 캐시에 저장하지 않는다.
async function withBookIntroduction(brief: ContentBrief | null, locale: string): Promise<ContentBrief | null> {
  if (!brief?.bookIntroduction) return brief
  const { isbn, source, sourceUrl, storedText } = brief.bookIntroduction
  const resolved = await getBookIntroductionEntry(isbn, locale, source, sourceUrl, storedText)
  return {
    ...brief,
    description: resolved?.description ?? null,
    ...(resolved ? { introductionAttribution: resolved.attribution } : {}),
  }
}

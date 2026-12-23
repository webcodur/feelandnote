'use server'

import { unstable_cache } from 'next/cache'
import { getLocale } from 'next-intl/server'
import {
  CACHE_TAGS,
  detailCacheTags,
} from '@feelandnote/shared/constants/cache-tags'
import { cachedDetail, spreadRevalidate, STATIC_REVALIDATE, throwOnQueryError } from '@/lib/cache'
import { createStaticClient } from '@/lib/db/static'
import { CELEB_EXPAND_INDEX_LIMIT } from '@/constants/contentLibrary'
import { CL_SELECT_LIST_WITH_AFFILIATE } from '@/lib/utils/content-locale'
import { TITLE_SEARCH_JOIN, TITLE_SEARCH_TABLE, titleSearchFilter } from '@/lib/utils/content-title-search'
import type { ContentType } from '@/types/database'
import type { GetUserContentsResponse, UserContentPublic } from './getUserContents'
import { mapCelebIndexRow, mapCelebRecordRow } from './celebContentExpandRows'

interface CelebIndexParams {
  userId: string
  type?: ContentType
  page?: number
  limit?: number
  search?: string
  hasReview?: boolean
}

async function fetchIndex(
  params: Required<Pick<CelebIndexParams, 'userId' | 'page' | 'limit'>> & CelebIndexParams,
  locale: string,
): Promise<GetUserContentsResponse> {
  const searchFilter = titleSearchFilter(params.search)
  const offset = (params.page - 1) * params.limit
  const contentFields = `id, type, content_locales(${CL_SELECT_LIST_WITH_AFFILIATE}, isbn)`
  let query = createStaticClient()
    .from('celeb_contents')
    .select(`id, content_id, status, visibility, created_at, content:contents!inner(${contentFields})${searchFilter ? `, ${TITLE_SEARCH_JOIN}` : ''}`, { count: 'exact' })
    .eq('celeb_id', params.userId)
    .eq('visibility', 'public')
    .eq('status', 'FINISHED')
    .order('created_at', { ascending: false })

  if (params.type) query = query.eq('content.type', params.type)
  if (searchFilter) query = query.or(searchFilter, TITLE_SEARCH_TABLE)
  if (params.hasReview === true) query = query.not('review', 'is', null).neq('review', '')
  if (params.hasReview === false) query = query.or('review.is.null,review.eq.')

  const { data, count, error } = await query.range(offset, offset + params.limit - 1)
  throwOnQueryError('celeb content index', error)
  const items = ((data ?? []) as unknown as Record<string, unknown>[])
    .map((row) => mapCelebIndexRow(row, locale))
    .filter((row): row is UserContentPublic => row !== null)
  const total = count ?? 0
  return {
    items,
    total,
    page: params.page,
    totalPages: Math.ceil(total / params.limit),
    hasMore: offset + items.length < total,
  }
}

export async function getPublicCelebContentIndex(
  input: CelebIndexParams,
): Promise<GetUserContentsResponse> {
  const locale = await getLocale()
  const params = { ...input, page: input.page ?? 1, limit: input.limit ?? CELEB_EXPAND_INDEX_LIMIT }
  const key = [params.userId, params.type, params.page, params.limit, params.search, params.hasReview]
    .map((value) => String(value ?? ''))
  return cachedDetail(
    CACHE_TAGS.CELEBS,
    params.userId,
    ['celeb-content-expand-index-v6-consumption', locale, ...key],
    () => fetchIndex(params, locale),
    { extraTags: [CACHE_TAGS.CONTENTS] },
  )
}

async function fetchRecord(celebId: string, contentId: string, locale: string) {
  const reviewEn = locale === 'en' ? 'review_en,' : ''
  const { data, error } = await createStaticClient()
    .from('celeb_contents')
    .select(`id, content_id, status, review, ${reviewEn} review_presets, is_spoiler, visibility, created_at, source_url, content:contents!inner(id, type, metadata, user_count:record_count, content_locales(${CL_SELECT_LIST_WITH_AFFILIATE}, isbn))`)
    .eq('celeb_id', celebId)
    .eq('content_id', contentId)
    .eq('visibility', 'public')
    .eq('status', 'FINISHED')
    .maybeSingle()
  throwOnQueryError('celeb content selected record', error)
  return data ? mapCelebRecordRow(data as unknown as Record<string, unknown>, locale) : null
}

export async function getPublicCelebContentRecord(
  celebId: string,
  contentId: string,
): Promise<UserContentPublic | null> {
  const locale = await getLocale()
  const key = ['celeb-content-expand-record-v6-consumption', celebId, contentId, locale]
  return unstable_cache(() => fetchRecord(celebId, contentId, locale), key, {
    revalidate: spreadRevalidate(STATIC_REVALIDATE, key),
    tags: [...new Set([
      ...detailCacheTags(CACHE_TAGS.CELEBS, celebId),
      ...detailCacheTags(CACHE_TAGS.CONTENTS, contentId),
    ])],
  })()
}

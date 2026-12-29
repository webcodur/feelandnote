'use server'

import { createClient } from '@/lib/db/server'
import { isContentStatus } from '@feelandnote/shared/constants/statuses'
import type { ContentStatus } from '@feelandnote/shared/types'
import { createAdminClient } from '@/lib/db/admin'
import { revalidatePath } from 'next/cache'
import { type GeneratedInfluence } from '@feelandnote/ai-services/celeb-profile'
import { notifyCelebIndexNow } from '@/lib/indexnow'
import {
  revalidateWebItems,
  revalidateWebLists,
} from '@/lib/revalidate-web'
import { CACHE_TAGS } from '@feelandnote/shared/constants/cache-tags'
import { selectAllPages, selectInChunks } from '@feelandnote/shared/lib/paginate'
import { resolveCelebContentCount } from '@feelandnote/shared/constants/celeb-content-research'
import {
  CELEB_MANAGED_PUBLICATION_STATUSES,
  DEFAULT_CELEB_PUBLICATION_STATUS,
  type CelebManagedPublicationStatus,
} from '@feelandnote/shared/constants/celeb-publication'
import { requireAdmin } from '@/lib/admin-auth'
import { assertRouteSafeCelebSlug, previewGeneratedCelebSlug } from '@/lib/celeb-slug'
import { cleanCelebAliases, findCelebDuplicates, type CelebIdentityIssue } from '@feelandnote/shared/lib/celeb-identity'
import {
  assertCelebIdentityRules,
  celebIdentityIssuesFor,
  duplicateMessage,
  loadCelebIdentityRows,
  strongCelebDuplicates,
  unconfirmedNameMessage,
} from '@/lib/celeb-identity-guard'
import {
  CELEB_LIST_BLOCK_SIZE,
  getCelebCreatedAtBounds,
  hasCelebColumnFilters,
  hasCelebContentRange,
  hasCelebNumericRanges,
  matchesCelebNumericRanges,
  type CelebBlockBounds,
  type CelebBlockEdge,
  type CelebColumnFilters,
} from '@/lib/celeb-list-filters'

// #region Types
export interface Celeb {
  id: string
  slug: string | null
  nickname: string | null
  avatar_url: string | null
  portrait_url: string | null
  awakened_image_url: string | null
  profession: string | null
  title: string | null
  nationality: string | null
  gender: boolean | null
  birth_date: string | null
  death_date: string | null
  bio: string | null
  is_verified: boolean | null
  status: string
  celeb_tier: string | null

  celeb_reality: string | null
  claimed_by: string | null
  created_at: string
  content_count: number
  content_research_confirmed_empty_at: string | null
  follower_count: number
  influence_total: number
}

export interface CelebsResponse {
  celebs: Celeb[]
  total: number
}

export type CelebImageFilter = 'all' | 'missing-avatar' | 'missing-portrait' | 'missing-awakened'

interface GetCelebsParams extends CelebColumnFilters {
  page?: number
  limit?: number
  search?: string
  status?: CelebManagedPublicationStatus | 'all'
  profession?: string
  tier?: 'full' | 'light' | 'all'
  reality?: 'REAL' | 'BOTH' | 'FICTION' | 'all'
  imageFilter?: CelebImageFilter
  factionId?: string
  sort?: string
  sortOrder?: 'asc' | 'desc'
  /** block 번호를 DB 경계로 푼 값. getCelebsByDirectQuery가 채운다. */
  blockBounds?: CelebBlockBounds
}

interface CreateCelebInput {
  nickname: string
  nickname_en?: string
  /** 다른 이름(검색 전용). 기준은 celeb-01-01-profile-facts.md 「다른 이름」 */
  aliases?: string[]
  /** 이름이 겹치지만 다른 사람으로 확인한 기존 인물 id. 일괄 등록 원장의 distinct_from과 같은 뜻이다 */
  distinct_from?: string[]
  profession?: string
  title?: string
  title_en?: string
  headline?: string
  headline_en?: string
  nationality?: string
  gender?: boolean | null
  birth_date?: string
  death_date?: string
  bio?: string
  bio_en?: string
  avatar_url?: string
  is_verified?: boolean
  status?: CelebManagedPublicationStatus
  /** 등급은 받지 않는다 — 신규는 항상 light다(NEW_CELEB_TIER 주석 참조) */
  /** 실존 축. 미지정이면 REAL이다 — 전승·허구 인물은 등록 시 명시한다 */
  celeb_reality?: 'REAL' | 'BOTH' | 'FICTION'
  influence?: GeneratedInfluence
}

interface UpdateCelebInput {
  id: string
  nickname?: string
  nickname_en?: string
  /** 다른 이름 전체. 넘기면 통째로 바꾼다 */
  aliases?: string[]
  profession?: string
  title?: string
  title_en?: string
  headline?: string
  headline_en?: string
  nationality?: string
  gender?: boolean | null
  birth_date?: string
  death_date?: string
  bio?: string
  bio_en?: string
  quotes?: string
  quotes_en?: string
  avatar_url?: string
  /** 인물 상세 상단 대표 화보. 빈 문자열이면 내린다 */
  portrait_url?: string
  /** 대표 사진과 별개인 각성 이미지. 빈 문자열이면 내린다 */
  awakened_image_url?: string
  is_verified?: boolean
  status?: CelebManagedPublicationStatus
  celeb_tier?: 'full' | 'light'
  celeb_reality?: 'REAL' | 'BOTH' | 'FICTION'
  influence?: GeneratedInfluence
}

interface UpdateCelebOptions {
  revalidateAdminRoutes?: boolean
}

type CelebListRow = {
  id: string
  slug: string | null
  nickname: string | null
  avatar_url: string | null
  portrait_url: string | null
  awakened_image_url: string | null
  profession: string | null
  title: string | null
  nationality: string | null
  gender: boolean | null
  birth_date: string | null
  death_date: string | null
  bio: string | null
  content_research_confirmed_empty_at: string | null
  is_verified: boolean | null
  status: string
  celeb_tier: string | null

  celeb_reality: string | null
  claimed_by: string | null
  created_at: string | null
  celeb_metrics?: { follower_count?: number | null }[] | { follower_count?: number | null } | null
  celeb_influence?: { total_score?: number | null }[] | { total_score?: number | null } | null
}

function getSingleRelation<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null
  return value ?? null
}

function mapCelebListRow(row: CelebListRow, contentCount = 0): Celeb {
  const social = getSingleRelation(row.celeb_metrics)
  const influence = getSingleRelation(row.celeb_influence)

  return {
    id: row.id,
    slug: row.slug || null,
    nickname: row.nickname,
    avatar_url: row.avatar_url,
    portrait_url: row.portrait_url,
    awakened_image_url: row.awakened_image_url,
    profession: row.profession,
    title: row.title,
    nationality: row.nationality,
    gender: row.gender,
    birth_date: row.birth_date,
    death_date: row.death_date,
    bio: row.bio,
    is_verified: row.is_verified,
    status: row.status,
    celeb_tier: row.celeb_tier || 'full',
    celeb_reality: row.celeb_reality ?? null,
    claimed_by: row.claimed_by,
    created_at: row.created_at || '',
    content_count: resolveCelebContentCount(
      contentCount,
      row.content_research_confirmed_empty_at
    ),
    content_research_confirmed_empty_at: row.content_research_confirmed_empty_at,
    follower_count: social?.follower_count || 0,
    influence_total: influence?.total_score || 0,
  }
}

async function getCelebContentCounts(db: ReturnType<typeof createAdminClient>, celebIds: string[]) {
  if (celebIds.length === 0) return new Map<string, number>()

  const counts = new Map<string, number>()
  const idChunkSize = 200
  const pageSize = 1000

  for (let chunkStart = 0; chunkStart < celebIds.length; chunkStart += idChunkSize) {
    const idChunk = celebIds.slice(chunkStart, chunkStart + idChunkSize)

    for (let from = 0; ; from += pageSize) {
      const { data, error } = await db
        .from('celeb_contents')
        .select('id, celeb_id')
        .in('celeb_id', idChunk)
        .order('id', { ascending: true })
        .range(from, from + pageSize - 1)

      if (error) throw error
      for (const row of data ?? []) {
        counts.set(row.celeb_id, (counts.get(row.celeb_id) || 0) + 1)
      }
      if ((data?.length ?? 0) < pageSize) break
    }
  }

  return counts
}

/** 빈 값은 방향과 무관하게 맨 뒤다. 수식어 없는 인물 수천 명이 오름차순 맨 앞을 차지하면 정렬이 안 된 것처럼 보인다. */
function compareText(a: string | null | undefined, b: string | null | undefined, ascending: boolean) {
  const left = a ?? ''
  const right = b ?? ''
  if (!left || !right) return Number(!left) - Number(!right)
  const result = left.localeCompare(right, 'ko', { numeric: true, sensitivity: 'base' })
  return ascending ? result : -result
}

function compareNumber(a: number, b: number, ascending: boolean) {
  return ascending ? a - b : b - a
}

function compareDate(a: string, b: string, ascending: boolean) {
  return compareNumber(new Date(a).getTime() || 0, new Date(b).getTime() || 0, ascending)
}

function sortCelebs(celebs: Celeb[], sort: string, sortOrder: 'asc' | 'desc') {
  const ascending = sortOrder === 'asc'
  const statusRank: Record<string, number> = {
    active: 0,
    inactive: 1,
  }

  celebs.sort((a, b) => {
    let result = 0

    switch (sort) {
      case 'avatar_url':
      case 'portrait_url':
      case 'awakened_image_url': {
        const left = a[sort] ? 1 : 0
        const right = b[sort] ? 1 : 0
        result = ascending ? left - right : right - left
        break
      }
      case 'title':
        result = compareText(a.title, b.title, ascending)
        break
      case 'nickname':
        result = compareText(a.nickname, b.nickname, ascending)
        break
      case 'gender': {
        const gA = a.gender === null ? -1 : a.gender ? 1 : 0
        const gB = b.gender === null ? -1 : b.gender ? 1 : 0
        result = compareNumber(gA, gB, ascending)
        break
      }
      case 'celeb_tier':
        result = compareText(a.celeb_tier, b.celeb_tier, ascending)
        break
      case 'celeb_reality':
        result = compareText(a.celeb_reality, b.celeb_reality, ascending)
        break
      case 'profession':
        result = compareText(a.profession, b.profession, ascending)
        break
      case 'nationality':
        result = compareText(a.nationality, b.nationality, ascending)
        break
      case 'status':
        result = compareNumber(statusRank[a.status] ?? 99, statusRank[b.status] ?? 99, ascending)
        break
      case 'influence_total':
        result = compareNumber(a.influence_total, b.influence_total, ascending)
        break
      case 'content_count':
        result = compareNumber(a.content_count, b.content_count, ascending)
        break
      case 'follower_count':
        result = compareNumber(a.follower_count, b.follower_count, ascending)
        break
      case 'created_at':
      default:
        result = compareDate(a.created_at, b.created_at, ascending)
        break
    }

    if (result !== 0) return result

    const createdAtTieBreak = compareDate(a.created_at, b.created_at, false)
    if (createdAtTieBreak !== 0) return createdAtTieBreak

    return compareText(a.nickname, b.nickname, true) || compareText(a.id, b.id, true)
  })
}

function buildCelebListQuery(
  db: ReturnType<typeof createAdminClient>,
  params: GetCelebsParams,
  select: string,
  options?: { count?: 'exact'; head?: boolean },
  inIds?: string[]
) {
  const { search, status, profession, tier, reality, imageFilter, nationality, gender } = params
  const conditions: string[] = []

  let query = db
    .from('celebs')
    .select(select, options)

  if (status && status !== 'all') {
    query = query.eq('publication_status', status)
  } else {
    query = query.in('publication_status', [...CELEB_MANAGED_PUBLICATION_STATUSES])
  }

  if (profession && profession !== 'all') {
    query = query.eq('profession', profession)
  }

  if (search) {
    conditions.push(`or(nickname.ilike.%${search}%,nickname_en.ilike.%${search}%,title.ilike.%${search}%,title_en.ilike.%${search}%)`)
  }

  if (tier && tier !== 'all') {
    query = query.eq('celeb_tier', tier)
  }

  if (reality && reality !== 'all') {
    query = query.eq('celeb_reality', reality)
  }

  if (nationality && nationality !== 'all') query = query.eq('nationality', nationality)
  if (gender === 'male' || gender === 'female') query = query.eq('gender', gender === 'male')
  if (gender === 'unknown') query = query.is('gender', null)

  for (const [key, column, legacyFilter] of [
    ['avatar', 'avatar_url', 'missing-avatar'],
    ['portrait', 'portrait_url', 'missing-portrait'],
    ['awakened', 'awakened_image_url', 'missing-awakened'],
  ] as const) {
    if (params[key] === 'missing' || imageFilter === legacyFilter) {
      conditions.push(`or(${column}.is.null,${column}.eq."")`)
    }
    if (params[key] === 'present') query = query.not(column, 'is', null).neq(column, '')
  }

  // 등록순 구간은 (created_at, id) 튜플 비교다. PostgREST에 튜플 연산자가 없어 or·and로 푼다.
  if (params.blockBounds) {
    const { start, end } = params.blockBounds
    conditions.push(`or(created_at.gt."${start.created_at}",and(created_at.eq."${start.created_at}",id.gte.${start.id}))`)
    if (end) conditions.push(`or(created_at.lt."${end.created_at}",and(created_at.eq."${end.created_at}",id.lt.${end.id}))`)
  }

  // A single AND group keeps search and each image column independent.
  if (conditions.length > 0) query = query.or(`and(${conditions.join(',')})`)

  const { fromInclusive, toExclusive } = getCelebCreatedAtBounds(params)
  if (fromInclusive) query = query.gte('created_at', fromInclusive)
  if (toExclusive) query = query.lt('created_at', toExclusive)

  if (inIds) {
    query = query.in('id', inIds)
  }

  return query
}

/**
 * 정렬 기준이 celebs 자신의 열이면 DB에 맡긴다 — 그러면 한 화면치만 받아오면 된다.
 *
 * 여기 없는 세 기준은 celebs 밖에 있다. 감상 기록 수는 세어봐야 알고,
 * 영향력·팔로워는 다른 표에 있어 정렬 대상이 되면 후보 전체를 훑을 수밖에 없다.
 */
const CELEB_SORT_COLUMNS: Record<string, string> = {
  created_at: 'created_at',
  nickname: 'nickname',
  title: 'title',
  profession: 'profession',
  nationality: 'nationality',
  status: 'publication_status',
  gender: 'gender',
  celeb_tier: 'celeb_tier',
  celeb_reality: 'celeb_reality',
  avatar_url: 'avatar_url',
  portrait_url: 'portrait_url',
  awakened_image_url: 'awakened_image_url',
}

/** 등록순 구간의 인원 기준 모집단은 관리 대상 상태 전체다. 검색·필터와 무관하게 번호가 고정된다. */
function managedCelebsInRegistrationOrder(db: ReturnType<typeof createAdminClient>) {
  return db
    .from('celebs')
    .select('created_at, id')
    .in('publication_status', [...CELEB_MANAGED_PUBLICATION_STATUSES])
    .order('created_at', { ascending: true })
    .order('id', { ascending: true })
}

async function getCelebAtRegistrationIndex(db: ReturnType<typeof createAdminClient>, index: number): Promise<CelebBlockEdge | null> {
  const { data, error } = await managedCelebsInRegistrationOrder(db).range(index, index).maybeSingle()
  if (error) throw error
  return data
}

/** 구간 밖(등록 인원보다 큰 번호)이면 null이다. */
async function resolveCelebBlockBounds(db: ReturnType<typeof createAdminClient>, block: number): Promise<CelebBlockBounds | null> {
  const first = (block - 1) * CELEB_LIST_BLOCK_SIZE
  const [start, end] = await Promise.all([
    getCelebAtRegistrationIndex(db, first),
    getCelebAtRegistrationIndex(db, first + CELEB_LIST_BLOCK_SIZE),
  ])
  if (!start) return null
  return { start, end: end ?? undefined }
}

/** 등록순 구간 선택지를 만들 때 쓰는 관리 대상 인원이다. */
export async function countManagedCelebs(): Promise<number> {
  const db = createAdminClient()
  const { count, error } = await db
    .from('celebs')
    .select('id', { count: 'exact', head: true })
    .in('publication_status', [...CELEB_MANAGED_PUBLICATION_STATUSES])
  if (error) throw error
  return count ?? 0
}

async function getCelebsByDirectQuery(params: GetCelebsParams = {}): Promise<CelebsResponse> {
  const { page = 1, limit = 20, factionId, sort = 'created_at', sortOrder = 'desc' } = params
  const db = createAdminClient()
  const offset = (page - 1) * limit
  const blockBounds = params.block ? await resolveCelebBlockBounds(db, params.block) : undefined
  if (blockBounds === null) return { celebs: [], total: 0 }
  const filters: GetCelebsParams = { ...params, blockBounds }
  const selectFields = `
    id, slug, nickname, avatar_url, portrait_url, awakened_image_url, profession, title, nationality, gender,
    birth_date, death_date, bio,
    content_research_confirmed_empty_at,
    is_verified, status:publication_status, celeb_tier, celeb_reality, claimed_by:claimed_by_member_id, created_at,
    celeb_metrics!celeb_metrics_celeb_id_fkey (follower_count),
    celeb_influence!celeb_influence_celebs_fkey (total_score)
  `

  let tagCelebIds: string[] | undefined
  if (factionId && factionId !== 'all') {
    // 분류(L1)를 고르면 그 아래 세력(L2)에 속한 인물까지 함께 담는다
    const childFactions = await selectAllPages<{ id: string }>((from, to) => db
      .from('faction_lv2')
      .select('id')
      .eq('lv1_id', factionId)
      .order('id')
      .range(from, to))

    const targetLv2Ids = [factionId, ...childFactions.map((t) => t.id)]

    const factionAssignments = await selectInChunks<{ celeb_id: string }>(targetLv2Ids, async (lv2Ids) => ({
      data: await selectAllPages<{ celeb_id: string }>((from, to) => db
        .from('faction_member_rows')
        .select('celeb_id')
        .in('lv2_id', lv2Ids)
        .order('member_id')
        .range(from, to)),
      error: null,
    }))
    // 여러 하위 세력에 겹쳐 속한 인물이 있어 중복을 걷어낸다
    tagCelebIds = [...new Set(factionAssignments.map((a) => a.celeb_id))]
    if (tagCelebIds.length === 0) return { celebs: [], total: 0 }
  }

  // 테마 인원이 수천 명이면 ID를 한 URL에 넣을 수 없으므로 나눠 조회한 뒤 정렬한다.
  const factionRows = tagCelebIds
    ? await selectInChunks<CelebListRow>(tagCelebIds, async (ids) => {
      const { data, error } = await buildCelebListQuery(db, filters, selectFields, undefined, ids)
        .order('id', { ascending: true })
      return { data: data as unknown as CelebListRow[] | null, error }
    })
    : undefined
  const { count, error: countError } = factionRows
    ? { count: factionRows.length, error: null }
    : await buildCelebListQuery(db, filters, 'id', { count: 'exact', head: true })

  if (countError) {
    console.error('[getCelebsByDirectQuery] count 조회 실패:', countError)
    throw countError
  }

  if (!count) {
    return { celebs: [], total: 0 }
  }

  const sortColumn = CELEB_SORT_COLUMNS[sort]

  if (!factionRows && sortColumn && !hasCelebNumericRanges(filters)) {
    const ascending = sortOrder === 'asc'
    // 값이 빈 행은 방향과 무관하게 맨 뒤다(JS 정렬 compareText와 같은 규칙).
    let query = buildCelebListQuery(db, filters, selectFields, undefined, tagCelebIds)
      .order(sortColumn, { ascending, nullsFirst: false })
    if (sortColumn !== 'created_at') query = query.order('created_at', { ascending: false })
    query = query.order('nickname', { ascending: true, nullsFirst: true }).order('id')

    const { data, error } = await query.range(offset, offset + limit - 1)

    if (error) {
      console.error('[getCelebsByDirectQuery] 목록 조회 실패:', error)
      throw error
    }

    const pageRows = (data || []) as unknown as CelebListRow[]
    const contentCounts = await getCelebContentCounts(db, pageRows.map((row) => row.id))

    return {
      celebs: pageRows.map((row) => mapCelebListRow(row, contentCounts.get(row.id) || 0)),
      total: count,
    }
  }

  const rows = factionRows ?? await selectAllPages<CelebListRow>(async (from, to) => {
    const { data, error } = await buildCelebListQuery(db, filters, selectFields)
      .order('id', { ascending: true }).range(from, to)
    return { data: data as unknown as CelebListRow[] | null, error }
  })

  // 콘텐츠 수를 정렬하거나 거를 때만 후보 전원의 실제 기록을 센다.
  if (sort === 'content_count' || hasCelebContentRange(filters)) {
    const contentCounts = await getCelebContentCounts(db, rows.map((row) => row.id))
    const celebs = rows
      .map((row) => mapCelebListRow(row, contentCounts.get(row.id) || 0))
      .filter((celeb) => matchesCelebNumericRanges(celeb, filters))
    sortCelebs(celebs, sort, sortOrder)
    return { celebs: celebs.slice(offset, offset + limit), total: celebs.length }
  }

  // 영향력·팔로워 조건은 콘텐츠 수와 무관하므로 필터·정렬 뒤 한 화면 몫만 센다.
  const ordered = rows
    .map((row) => mapCelebListRow(row, 0))
    .filter((celeb) => matchesCelebNumericRanges(celeb, filters))
  sortCelebs(ordered, sort, sortOrder)
  const pageSlice = ordered.slice(offset, offset + limit)
  const rowById = new Map(rows.map((row) => [row.id, row]))
  const contentCounts = await getCelebContentCounts(db, pageSlice.map((celeb) => celeb.id))

  return {
    celebs: pageSlice.map((celeb) => mapCelebListRow(rowById.get(celeb.id)!, contentCounts.get(celeb.id) || 0)),
    total: ordered.length,
  }
}

// #endregion

// #region getCelebs
export async function getCelebs(params: GetCelebsParams = {}): Promise<CelebsResponse> {
  const { page = 1, limit = 20, search, status, profession, tier, reality, imageFilter, factionId, sort = 'created_at', sortOrder = 'desc' } = params
  const rpcUnsupportedSorts = ['avatar_url', 'portrait_url', 'awakened_image_url', 'title', 'gender', 'celeb_tier', 'celeb_reality']
  const needsExactFiltering =
    // RPC는 이름만 검색한다. 수식어까지 같은 조건으로 목록·총인원을 조회한다.
    Boolean(search) ||
    rpcUnsupportedSorts.includes(sort) ||
    hasCelebColumnFilters(params) ||
    (sort === 'nickname' && sortOrder === 'desc') ||
    sort === 'content_count' ||
    status === 'inactive' ||
    (tier && tier !== 'all') ||
    // RPC는 실존 축을 모른다. 이 필터가 걸리면 직접 조회 경로로 넘긴다
    (reality && reality !== 'all') ||
    (imageFilter && imageFilter !== 'all') ||
    (factionId && factionId !== 'all')

  if (needsExactFiltering) {
    return getCelebsByDirectQuery(params)
  }

  const db = createAdminClient()
  const offset = (page - 1) * limit

  // RPC 함수 사용 (프로덕션과 동일한 방식)
  const sortByMap: Record<string, string> = {
    content_count: 'content_count',
    follower_count: 'follower',
    influence_total: 'influence',
    nickname: 'name_asc',
    profession: `profession_${sortOrder}`,
    status: `status_${sortOrder}`,
    nationality: `nationality_${sortOrder}`,
    created_at: `created_at_${sortOrder}`,
  }

  const rpcSortBy = sortByMap[sort] || `created_at_${sortOrder}`

  // status 필터: inactive를 보려면 includeInactive 필요
  const includeInactive = status !== 'active'

  // 전체 개수 조회
  const { data: countData, error: countError } = await db.rpc('count_celebs_filtered', {
    p_profession: profession && profession !== 'all' ? profession : null,
    p_nationality: null,
    p_content_type: null,
    p_search: search || null,
    p_faction_id: factionId && factionId !== 'all' ? factionId : null,
    p_min_content_count: 0,
    p_gender: null,
    p_include_inactive: includeInactive,
    p_celeb_tiers: null, // 관리자 목록은 등급 제한 없음
  })
  if (countError) throw new Error(`Failed to count celebs: ${countError.message}`)
  const total = countData ?? 0
  const pageSize = Math.min(limit, Math.max(0, total - offset))
  if (pageSize === 0) return { celebs: [], total }

  // 숫자형 정렬(content_count, follower, influence)은 RPC가 항상 DESC → asc 시 오프셋 반전 필요
  const numericSorts = ['content_count', 'follower', 'influence']
  const needsReverse = sortOrder === 'asc' && numericSorts.includes(rpcSortBy)
  const actualOffset = needsReverse
    ? total - offset - pageSize
    : offset

  // 정렬된 셀럽 목록 조회
  const { data, error } = await db.rpc('get_celebs_sorted', {
    p_profession: profession && profession !== 'all' ? profession : null,
    p_nationality: null,
    p_content_type: null,
    p_sort_by: rpcSortBy,
    p_search: search || '',
    p_limit: pageSize,
    p_offset: actualOffset,
    p_faction_id: factionId && factionId !== 'all' ? factionId : null,
    p_min_content_count: 0,
    p_gender: null,
    p_include_inactive: includeInactive,
    p_celeb_tiers: null, // 관리자 목록은 등급 제한 없음
  })

  if (error) {
    console.error('[getCelebs] RPC 조회 실패:', error.message, error.code, error.details)
    throw error
  }

  const rpcRows = data || []
  const rpcCelebIds = rpcRows.map((celeb: any) => celeb.id)
  const researchMarkerMap = new Map<string, {
    confirmedEmptyAt: string | null
    portraitUrl: string | null
    awakenedImageUrl: string | null
  }>()

  if (rpcCelebIds.length > 0) {
    const { data: researchRows, error: researchError } = await db
      .from('celebs')
      .select(`
        id, portrait_url, awakened_image_url, content_research_confirmed_empty_at
      `)
      .in('id', rpcCelebIds)

    if (researchError) throw researchError
    for (const row of researchRows ?? []) {
      researchMarkerMap.set(row.id, {
        confirmedEmptyAt: row.content_research_confirmed_empty_at,
        portraitUrl: row.portrait_url,
        awakenedImageUrl: row.awakened_image_url,
      })
    }
  }

  let celebs: Celeb[] = rpcRows.map((celeb: any) => {
    const research = researchMarkerMap.get(celeb.id)
    return {
      id: celeb.id,
      slug: celeb.slug || null,
      nickname: celeb.nickname,
      avatar_url: celeb.avatar_url,
      portrait_url: research?.portraitUrl || null,
      awakened_image_url: research?.awakenedImageUrl || null,
      profession: celeb.profession,
      title: celeb.title,
      nationality: celeb.nationality,
      gender: celeb.gender ?? null,
      birth_date: celeb.birth_date,
      death_date: celeb.death_date,
      bio: celeb.bio,
      is_verified: celeb.is_verified,
      // RPC는 publication_status·claimed_by_member_id라는 이름으로 돌려준다.
      // 예전에는 celeb.status·celeb.claimed_by로 읽어 전원 active·미청구로 보였다
      status: celeb.publication_status,
      celeb_tier: celeb.celeb_tier || 'full',
      celeb_reality: celeb.celeb_reality ?? null,
      claimed_by: celeb.claimed_by_member_id,
      created_at: celeb.created_at || '',
      content_count: resolveCelebContentCount(
        celeb.content_count || 0,
        research?.confirmedEmptyAt
      ),
      content_research_confirmed_empty_at: research?.confirmedEmptyAt || null,
      follower_count: celeb.follower_count || 0,
      influence_total: celeb.total_score || 0,
    }
  })

  // 특정 status 필터링 (RPC는 active/inactive 이분법이므로 JS에서 후처리)
  if (status && status !== 'all') {
    celebs = celebs.filter((c) => c.status === status)
  }

  // tier 필터링 (RPC 미지원 → JS 후처리)
  // 실존 축 필터는 여기 오지 않는다 — needsExactFiltering이 직접 조회 경로로 보낸다
  if (tier && tier !== 'all') {
    celebs = celebs.filter((c) => c.celeb_tier === tier)
  }

  // 숫자형 정렬은 RPC가 항상 DESC → asc 시 결과 뒤집기
  if (needsReverse) {
    celebs.reverse()
  }

  return {
    celebs,
    total,
  }
}
// #endregion

// 아바타 유무 정렬 전용 조회는 제거했다(26.08.08). 그 정렬은 언제나 위쪽
// getCelebsByDirectQuery로 갈라져 이 함수까지 닿은 적이 없다.

// #region getCeleb
export async function getCeleb(celebId: string): Promise<Celeb | null> {
  const db = await createClient()

  const { data, error } = await db
    .from('celebs')
    .select(
      `
      *,
      status:publication_status,
      claimed_by:claimed_by_member_id,
      celeb_metrics!celeb_metrics_celeb_id_fkey (follower_count),
      celeb_influence!celeb_influence_celebs_fkey (total_score)
    `
    )
    .eq('id', celebId)
    .maybeSingle()

  if (error) throw error
  if (!data) return null

  const { count: contentCount, error: contentCountError } = await db
    .from('celeb_contents')
    .select('*', { count: 'exact', head: true })
    .eq('celeb_id', celebId)

  if (contentCountError) throw contentCountError

  const metrics = getSingleRelation(data.celeb_metrics)
  const influence = getSingleRelation(data.celeb_influence)

  return {
    id: data.id,
    slug: data.slug || null,
    nickname: data.nickname,
    avatar_url: data.avatar_url,
    portrait_url: data.portrait_url,
    awakened_image_url: data.awakened_image_url,
    profession: data.profession,
    title: data.title,
    nationality: data.nationality,
    gender: data.gender,
    birth_date: data.birth_date,
    death_date: data.death_date,
    bio: data.bio,
    is_verified: data.is_verified,
    status: data.status,
    celeb_tier: data.celeb_tier || 'full',
    celeb_reality: data.celeb_reality || 'REAL',
    claimed_by: data.claimed_by,
    created_at: data.created_at,
    influence_total: influence?.total_score || 0,
    content_count: resolveCelebContentCount(
      contentCount || 0,
      data.content_research_confirmed_empty_at
    ),
    content_research_confirmed_empty_at:
      data.content_research_confirmed_empty_at || null,
    follower_count: metrics?.follower_count || 0,
  }
}
// #endregion

// #region createCeleb
/**
 * 새로 만드는 인물의 등급은 언제나 light다.
 *
 * DB 트리거 `trg_celeb_full_requires_content`가 감상 기록이 한 건도 없는 인물의
 * full 등급을 막는다. 방금 만든 인물은 기록이 있을 수 없으므로
 * 등록 시점에 full을 고를 여지 자체가 없다. 기록을 채운 뒤 목록에서 올린다.
 */
const NEW_CELEB_TIER = 'light' as const

export async function createCeleb(input: CreateCelebInput): Promise<{ id: string; slug: string }> {
  await requireAdmin()
  // Admin 클라이언트 사용 (RLS 우회 필요)
  const adminClient = createAdminClient()

  const nickname = input.nickname.trim()
  if (!nickname) throw new Error('닉네임을 입력해주세요.')
  const nicknameEn = input.nickname_en?.trim() ?? ''
  if (!nicknameEn) throw new Error('신규 CELEB의 slug 생성을 위해 영문 이름이 필요합니다.')
  const baseSlug = previewGeneratedCelebSlug(nicknameEn)
  if (!baseSlug) throw new Error('영문 이름으로 slug를 생성할 수 없습니다.')

  // generated slug 충돌은 slug_suffix로 해소한다.
  const { data: slugRows, error: slugError } = await adminClient
    .from('celebs').select('slug').like('slug', `${baseSlug}%`)
  if (slugError) throw slugError

  // 이름·수식어 규칙과 같은 사람(위키데이터 번호·생몰일·이름·다른 이름) 확인 — celeb-00-01-pipeline.md 「중복 확인」
  assertCelebIdentityRules({ nickname, nickname_en: nicknameEn, title: input.title ?? null, title_en: input.title_en ?? null })
  const aliases = cleanCelebAliases(input.aliases, { nickname, nickname_en: nicknameEn })
  const matches = findCelebDuplicates(
    { nickname, nickname_en: nicknameEn, aliases, birth_date: input.birth_date, death_date: input.death_date },
    await loadCelebIdentityRows(adminClient),
  )
  const sameProfiles = matches.filter((match) => match.strong)
  if (sameProfiles.length) throw new Error(duplicateMessage(sameProfiles))
  // 이름만 겹치면 대개 동명이인이다. 다른 사람으로 확인하지 않은 채로는 만들지 않는다
  const distinct = new Set(input.distinct_from ?? [])
  const unconfirmed = matches.filter((match) => !distinct.has(match.row.id))
  if (unconfirmed.length) throw new Error(unconfirmedNameMessage(unconfirmed))
  const occupied = new Set((slugRows ?? []).flatMap(row => row.slug ? [row.slug as string] : []))
  let slugSuffix: string | null = null
  if (occupied.has(baseSlug)) {
    for (let suffix = 2; ; suffix++) {
      if (!occupied.has(`${baseSlug}-${suffix}`)) {
        slugSuffix = String(suffix)
        break
      }
    }
  }

  // 인물은 로그인 계정을 갖지 않는다.
  // 셀럽 UUID는 Auth 회원과 독립적으로 발급한다.
  const celebId = crypto.randomUUID()

  try {
    // celebs에 인물을 등록한다. slug는 nickname_en·slug_suffix로 자동 계산되는 열이다.
    const { data: insertedProfile, error: profileError } = await adminClient
      .from('celebs')
      .insert({
        id: celebId,
        nickname,
        nickname_en: nicknameEn,
        slug_suffix: slugSuffix,
        aliases,
        profession: input.profession || null,
        title: input.title || null,
        title_en: input.title_en || null,
        headline: input.headline || null,
        headline_en: input.headline_en || null,
        nationality: input.nationality || null,
        gender: input.gender ?? null,
        birth_date: input.birth_date || null,
        death_date: input.death_date || null,
        bio: input.bio || null,
        bio_en: input.bio_en || null,
        avatar_url: input.avatar_url || null,
        is_verified: input.is_verified || false,
        publication_status: input.status || DEFAULT_CELEB_PUBLICATION_STATUS,
        celeb_tier: NEW_CELEB_TIER,
        celeb_reality: input.celeb_reality || 'REAL',
      })
      .select('slug')
      .single()

    if (profileError) throw profileError
    if (!insertedProfile?.slug) throw new Error('프로필 generated slug가 생성되지 않았습니다.')
    const createdSlug = insertedProfile.slug as string
    assertRouteSafeCelebSlug(createdSlug)

    // 셀럽 지표 초기화
    const { error: metricsError } = await adminClient.from('celeb_metrics').upsert({
      celeb_id: celebId,
      follower_count: 0,
      content_count: 0,
    })

    if (metricsError) throw metricsError

    // 영향력 저장 (AI 생성된 경우)
    if (input.influence) {
      const inf = input.influence
      const { error: influenceError } = await adminClient.from('celeb_influence').upsert({
        celeb_id: celebId,
        political: inf.political.score,
        political_exp: inf.political.exp,
        strategic: inf.strategic.score,
        strategic_exp: inf.strategic.exp,
        tech: inf.tech.score,
        tech_exp: inf.tech.exp,
        social: inf.social.score,
        social_exp: inf.social.exp,
        economic: inf.economic.score,
        economic_exp: inf.economic.exp,
        cultural: inf.cultural.score,
        cultural_exp: inf.cultural.exp,
        transhistoricity: inf.transhistoricity.score,
        transhistoricity_exp: inf.transhistoricity.exp,
        total_score: inf.totalScore,
      }, { onConflict: 'celeb_id' })

      if (influenceError) throw influenceError
    }

    revalidatePath('/celebs')
    // celebs + celeb_metrics + celeb_influence 신규
    await revalidateWebLists(CACHE_TAGS.CELEBS)

    return { id: celebId, slug: createdSlug }
  } catch (err) {
    // 어느 단계에서 막히든 셀럽 원본을 지워 CASCADE 관계까지 되돌린다.
    const { error: cleanupError } = await adminClient.from('celebs').delete().eq('id', celebId)
    if (cleanupError) {
      throw new AggregateError([err, cleanupError], '셀럽 등록 실패 후 정리에도 실패했습니다.')
    }
    throw err
  }
}

// #endregion

// #region checkCelebIdentity - 등록·이름 수정 화면의 중복·규칙 미리보기
export interface CelebIdentityCheck {
  /** 같은 사람일 수 있는 기존 인물. strong이면 저장이 막힌다 */
  candidates: {
    id: string
    slug: string | null
    nickname: string
    title: string | null
    lifespan: string | null
    reasons: string[]
    strong: boolean
  }[]
  issues: CelebIdentityIssue[]
}

export async function checkCelebIdentity(input: {
  id?: string
  nickname: string
  nickname_en?: string
  aliases?: string[]
  birth_date?: string
  death_date?: string
  title?: string
  title_en?: string
}): Promise<CelebIdentityCheck> {
  await requireAdmin()
  const nickname = input.nickname.trim()
  if (!nickname) return { candidates: [], issues: [] }
  const rows = await loadCelebIdentityRows(createAdminClient())
  const own = { nickname, nickname_en: input.nickname_en?.trim() || null }
  const matches = findCelebDuplicates(
    { id: input.id, ...own, aliases: cleanCelebAliases(input.aliases, own), birth_date: input.birth_date || null, death_date: input.death_date || null },
    rows,
  )
  return {
    candidates: matches.map(({ row, reasons, strong }) => ({
      id: row.id,
      slug: row.slug,
      nickname: row.nickname,
      title: row.title,
      lifespan: row.birth_date ? `${row.birth_date}~${row.death_date ?? ''}` : null,
      reasons,
      strong,
    })),
    issues: celebIdentityIssuesFor({ ...own, title: input.title ?? null, title_en: input.title_en ?? null }),
  }
}
// #endregion

// #region updateCeleb
export async function updateCeleb(
  input: UpdateCelebInput,
  { revalidateAdminRoutes = true }: UpdateCelebOptions = {}
): Promise<void> {
  await requireAdmin()
  const adminClient = createAdminClient()

  const updateData: Record<string, unknown> = {}

  // 이름·수식어 규칙은 값이 들어온 칸만 본다(상태·등급만 바꾸는 저장은 그대로 통과)
  assertCelebIdentityRules({
    ...(input.nickname !== undefined && { nickname: input.nickname }),
    ...(input.nickname_en !== undefined && { nickname_en: input.nickname_en }),
    ...(input.title !== undefined && { title: input.title }),
    ...(input.title_en !== undefined && { title_en: input.title_en }),
  })

  // 이름·다른 이름·생몰일이 바뀌면 같은 사람 프로필이 생기지 않는지 다시 본다(이름 교정으로 생긴 중복을 막는다)
  const identityKeys = ['nickname', 'nickname_en', 'aliases', 'birth_date', 'death_date'] as const
  if (identityKeys.some((key) => input[key] !== undefined)) {
    const { data: current, error: currentError } = await adminClient
      .from('celebs')
      .select('id, nickname, nickname_en, aliases, wikidata_qid, birth_date, death_date')
      .eq('id', input.id)
      .single()
    if (currentError) throw currentError
    const next = {
      ...current,
      ...(input.nickname !== undefined && { nickname: input.nickname }),
      ...(input.nickname_en !== undefined && { nickname_en: input.nickname_en || null }),
      ...(input.birth_date !== undefined && { birth_date: input.birth_date }),
      ...(input.death_date !== undefined && { death_date: input.death_date }),
    }
    if (input.aliases !== undefined) {
      next.aliases = cleanCelebAliases(input.aliases, next)
      updateData.aliases = next.aliases
    }
    const changed = identityKeys.some((key) => JSON.stringify(next[key] ?? null) !== JSON.stringify(current[key] ?? null))
    if (changed) {
      const sameProfiles = strongCelebDuplicates(next, await loadCelebIdentityRows(adminClient))
      if (sameProfiles.length) throw new Error(duplicateMessage(sameProfiles))
    }
  }

  if (input.nickname !== undefined) updateData.nickname = input.nickname
  if (input.nickname_en !== undefined) updateData.nickname_en = input.nickname_en || null
  if (input.profession !== undefined) updateData.profession = input.profession
  if (input.title !== undefined) updateData.title = input.title
  if (input.title_en !== undefined) updateData.title_en = input.title_en || null
  if (input.headline !== undefined) updateData.headline = input.headline || null
  if (input.headline_en !== undefined) updateData.headline_en = input.headline_en || null
  if (input.nationality !== undefined) updateData.nationality = input.nationality
  if (input.gender !== undefined) updateData.gender = input.gender
  if (input.birth_date !== undefined) updateData.birth_date = input.birth_date
  if (input.death_date !== undefined) updateData.death_date = input.death_date
  if (input.bio !== undefined) updateData.bio = input.bio
  if (input.bio_en !== undefined) updateData.bio_en = input.bio_en || null
  if (input.avatar_url !== undefined) updateData.avatar_url = input.avatar_url
  if (input.portrait_url !== undefined) updateData.portrait_url = input.portrait_url || null
  if (input.awakened_image_url !== undefined) updateData.awakened_image_url = input.awakened_image_url || null
  if (input.is_verified !== undefined) updateData.is_verified = input.is_verified
  if (input.status !== undefined) updateData.publication_status = input.status
  if (input.celeb_tier !== undefined) updateData.celeb_tier = input.celeb_tier
  if (input.celeb_reality !== undefined) updateData.celeb_reality = input.celeb_reality

  const { data: profile, error } = await adminClient
    .from('celebs')
    .update(updateData)
    .eq('id', input.id)
    .select('slug, publication_status')
    .single()

  if (error) throw error

  // quotes → celeb_dialogues.lines.quote 저장 (SSoT)
  if (input.quotes !== undefined || input.quotes_en !== undefined) {
    const { data: existing, error: dialogueReadError } = await adminClient
      .from('celeb_dialogues')
      .select('lines, lines_en')
      .eq('celeb_id', input.id)
      .maybeSingle()

    if (dialogueReadError) throw dialogueReadError

    const updates: Record<string, any> = { celeb_id: input.id }
    if (input.quotes !== undefined) {
      updates.lines = { ...((existing?.lines as Record<string, any>) ?? {}), quote: input.quotes ?? '' }
    }
    if (input.quotes_en !== undefined) {
      updates.lines_en = { ...((existing?.lines_en as Record<string, any>) ?? {}), quote: input.quotes_en ?? '' }
    }
    const { error: dialogueWriteError } = await adminClient
      .from('celeb_dialogues')
      .upsert(updates, { onConflict: 'celeb_id' })
    if (dialogueWriteError) throw dialogueWriteError
  }

  // 영향력 저장
  if (input.influence) {
    const inf = input.influence
    const { error: influenceError } = await adminClient
      .from('celeb_influence').upsert({
      celeb_id: input.id,
      political: inf.political.score,
      political_exp: inf.political.exp,
      strategic: inf.strategic.score,
      strategic_exp: inf.strategic.exp,
      tech: inf.tech.score,
      tech_exp: inf.tech.exp,
      social: inf.social.score,
      social_exp: inf.social.exp,
      economic: inf.economic.score,
      economic_exp: inf.economic.exp,
      cultural: inf.cultural.score,
      cultural_exp: inf.cultural.exp,
      transhistoricity: inf.transhistoricity.score,
      transhistoricity_exp: inf.transhistoricity.exp,
      total_score: inf.totalScore,
    }, { onConflict: 'celeb_id' })

    if (influenceError) throw influenceError
  }

  if (revalidateAdminRoutes) revalidatePath('/celebs')
  // 상세는 slug로 주소가 잡힌다(/celebs/[slug]). id로 짚으면 빗나가므로 라우트 패턴으로 지정
  if (revalidateAdminRoutes) revalidatePath('/celebs/[slug]', 'page')
  // 바뀐 인물의 id·slug 캐시와 관련 목록만 갱신한다. 다른 인물 상세는 유지한다.
  const changedDialogues = input.quotes !== undefined || input.quotes_en !== undefined
  await revalidateWebItems(
    [
      { domain: CACHE_TAGS.CELEBS, id: input.id },
      ...(profile.slug ? [{ domain: CACHE_TAGS.CELEBS, id: profile.slug }] : []),
    ],
    [CACHE_TAGS.CELEBS, ...(changedDialogues ? [CACHE_TAGS.DIALOGUES] : [])],
  )

  // active 셀럽 정보 변경 시 IndexNow 색인 요청
  if (profile?.publication_status === 'active' && profile?.slug) {
    await notifyCelebIndexNow(profile.slug)
  }
}
// #endregion

// #region toggleCelebTier
export async function toggleCelebTier(celebId: string, currentTier: string): Promise<void> {
  await requireAdmin()
  const db = createAdminClient()
  const newTier = currentTier === 'light' ? 'full' : 'light'

  const { data: updated, error } = await db
    .from('celebs')
    .update({ celeb_tier: newTier })
    .eq('id', celebId)
    .select('slug')
    .single()

  if (error) throw error

  revalidatePath('/celebs')
  // 등급은 상세과 목록 노출 조건을 함께 바꾸므로 해당 인물과 인물 목록만 갱신한다.
  await revalidateWebItems(
    [
      { domain: CACHE_TAGS.CELEBS, id: celebId },
      ...(updated.slug ? [{ domain: CACHE_TAGS.CELEBS, id: updated.slug }] : []),
    ],
    [CACHE_TAGS.CELEBS],
  )
}
// #endregion

// #region toggleCelebStatus
export async function toggleCelebStatus(celebId: string, currentStatus: string): Promise<string> {
  await requireAdmin()
  const db = createAdminClient()
  const cycle: Record<string, string> = {
    active: 'inactive',
    inactive: 'active',
  }
  const newStatus = cycle[currentStatus] || 'active'

  if (newStatus === 'active') {
    const { data: profile, error: profileError } = await db
      .from('celebs')
      .select('avatar_url')
      .eq('id', celebId)
      .single()

    if (profileError) throw profileError
    if (!profile.avatar_url?.trim()) {
      throw new Error('아바타가 없는 인물은 활성화할 수 없습니다.')
    }
  }

  const { data: updated, error } = await db
    .from('celebs')
    .update({ publication_status: newStatus })
    .eq('id', celebId)
    .select('slug')
    .single()

  if (error) throw error

  revalidatePath('/celebs')
  // 노출 목록과 이 인물의 상세만 갱신한다. 다른 인물 상세 전량 퍼지는 금지한다.
  await revalidateWebItems(
    [
      { domain: CACHE_TAGS.CELEBS, id: celebId },
      ...(updated.slug ? [{ domain: CACHE_TAGS.CELEBS, id: updated.slug }] : []),
      { domain: CACHE_TAGS.SPECTRUM, id: celebId },
    ],
    [CACHE_TAGS.CELEBS, CACHE_TAGS.DIALOGUES, CACHE_TAGS.SPECTRUM, CACHE_TAGS.FACTIONS],
  )
  // 운영 캐시를 갱신한 뒤 공개된 한영 상세 주소를 통지한다.
  if (newStatus === 'active' && updated.slug) {
    await notifyCelebIndexNow(updated.slug)
  }
  return newStatus
}
// #endregion

// #region deleteCeleb
export async function deleteCeleb(celebId: string): Promise<void> {
  await requireAdmin()
  const db = createAdminClient()

  // 인물과 FK로 연결된 전용 데이터는 DB에서 함께 영구 삭제한다.
  const { data: deleted, error } = await db
    .from('celebs')
    .delete()
    .eq('id', celebId)
    .select('slug')
    .single()

  if (error) throw error

  revalidatePath('/celebs')
  revalidatePath('/celebs/titles')
  revalidatePath('/celebs/[slug]', 'page')
  // 인물이 목록 전역에서는 빠지되, 무관한 인물 상세 캐시는 유지한다.
  await revalidateWebItems(
    [
      { domain: CACHE_TAGS.CELEBS, id: celebId },
      ...(deleted.slug ? [{ domain: CACHE_TAGS.CELEBS, id: deleted.slug }] : []),
      { domain: CACHE_TAGS.SPECTRUM, id: celebId },
    ],
    [CACHE_TAGS.CELEBS, CACHE_TAGS.DIALOGUES, CACHE_TAGS.SPECTRUM, CACHE_TAGS.FACTIONS],
  )
}
// #endregion

// #region getCelebContents
export interface CelebContent {
  id: string
  content_id: string
  status: string
  review: string | null
  is_spoiler: boolean
  source_url: string | null
  created_at: string
  updated_at: string
  content: {
    id: string
    title: string
    type: string
    creator: string | null
    thumbnail_url: string | null
    external_source: string | null
  }
}

export async function getCelebContents(
  celebId: string,
  page: number = 1,
  limit: number = 20,
  contentType?: string,
  search?: string
): Promise<{ contents: CelebContent[]; total: number }> {
  const db = await createClient()
  const offset = (page - 1) * limit

  // 검색어가 있으면 content_locales에서 먼저 content_id를 찾는 2-step 검색
  let searchContentIds: string[] | null = null
  if (search) {
    const searchTerm = `%${search}%`
    const { data: matchIds, error: searchError } = await db
      .from('content_locales')
      .select('content_id')
      .or(`title.ilike.${searchTerm},creator.ilike.${searchTerm}`)
    if (searchError) throw searchError
    searchContentIds = matchIds ? [...new Set(matchIds.map((m) => m.content_id))] : []
    if (searchContentIds.length === 0) {
      return { contents: [], total: 0 }
    }
  }

  const needInnerJoin = !!contentType
  const selectQuery = needInnerJoin
    ? `*, content:contents!inner (id, type, external_source, content_locales(locale, title, creator, thumbnail_url))`
    : `*, content:contents (id, type, external_source, content_locales(locale, title, creator, thumbnail_url))`

  let query = db
    .from('celeb_contents')
    .select(selectQuery, { count: 'exact' })
    .eq('celeb_id', celebId)

  if (contentType) {
    query = query.eq('content.type', contentType)
  }

  if (searchContentIds) {
    query = query.in('content_id', searchContentIds)
  }

  const { data, error, count } = await query
    .order('updated_at', { ascending: false })
    .range(offset, offset + limit - 1)

  if (error) {
    console.error('[getCelebContents] Error:', error)
    throw error
  }

  const contents: CelebContent[] = (data || []).map((item) => {
    const rawContent = item.content as any
    const locales = rawContent?.content_locales || []
    const ko = locales.find((l: any) => l.locale === 'ko')
    const en = locales.find((l: any) => l.locale === 'en')
    return {
      id: item.id,
      content_id: item.content_id,
      status: item.status,
      review: item.review,
      is_spoiler: item.is_spoiler || false,
      source_url: item.source_url || null,
      created_at: item.created_at,
      updated_at: item.updated_at,
      content: {
        id: rawContent?.id || '',
        title: ko?.title || en?.title || '',
        type: rawContent?.type || '',
        creator: ko?.creator || en?.creator || null,
        thumbnail_url: ko?.thumbnail_url || en?.thumbnail_url || null,
        external_source: rawContent?.external_source || null,
      },
    }
  })

  return {
    contents,
    total: count || 0,
  }
}
// #endregion

// #region addCelebContent
interface AddCelebContentInput {
  status?: ContentStatus
  celeb_id: string
  content_id: string
  review?: string
  review_en?: string
  is_spoiler?: boolean
  source_url?: string
}

export async function addCelebContent(input: AddCelebContentInput): Promise<{ id: string; isExisting?: boolean }> {
  if (input.status !== undefined && !isContentStatus(input.status)) throw new Error('감상 여부를 확인해주세요.')
  const db = await createClient()

  // 서명 검증된 현재 관리자 식별자 확인
  const { data: claimsData, error: authError } = await db.auth.getClaims()
  if (authError) throw authError
  const userId = claimsData?.claims?.sub
  if (!userId) throw new Error('인증이 필요합니다.')

  // 이미 등록된 콘텐츠인지 확인
  const { data: existing, error: existingError } = await db
    .from('celeb_contents')
    .select('id')
    .eq('celeb_id', input.celeb_id)
    .eq('content_id', input.content_id)
    .maybeSingle()

  if (existingError) throw existingError

  if (existing) {
    throw new Error('이미 등록된 콘텐츠입니다.')
  }

  // 없으면 새로 추가
  const { data, error } = await db
    .from('celeb_contents')
    .insert({
      celeb_id: input.celeb_id,
      content_id: input.content_id,
      status: input.status ?? 'FINISHED',
      review: input.review || null,
      review_en: input.review_en || null,
      is_spoiler: input.is_spoiler || false,
      contributor_member_id: userId,
      source_url: input.source_url || null,
    })
    .select('id')
    .single()

  if (error) throw error

  const { data: celeb, error: celebError } = await db
    .from('celebs')
    .select('slug')
    .eq('id', input.celeb_id)
    .single()
  if (celebError) throw celebError

  revalidatePath('/celebs/[slug]/contents', 'page')
  // 연결된 인물·작품과 관련 목록만 갱신한다. 다른 상세 수만 건은 유지한다.
  await revalidateWebItems(
    [
      { domain: CACHE_TAGS.CELEBS, id: input.celeb_id },
      ...(celeb.slug ? [{ domain: CACHE_TAGS.CELEBS, id: celeb.slug }] : []),
      { domain: CACHE_TAGS.CONTENTS, id: input.content_id },
    ],
    [CACHE_TAGS.CELEBS, CACHE_TAGS.CONTENTS],
  )

  return { id: data.id }
}
// #endregion

// #region updateCelebContent
interface UpdateCelebContentInput {
  status?: ContentStatus
  id: string
  celeb_id: string
  review?: string | null
  is_spoiler?: boolean
  source_url?: string | null
  // contents 테이블 필드
  content_id?: string
  content_type?: string
  content_title?: string
  content_creator?: string | null
  // 콘텐츠 교체 시 새 content_id
  new_content_id?: string
}

export async function updateCelebContent(input: UpdateCelebContentInput): Promise<void> {
  if (input.status !== undefined && !isContentStatus(input.status)) throw new Error('감상 여부를 확인해주세요.')
  // Admin 클라이언트 사용 (RLS 우회)
  const adminClient = createAdminClient()

  const [{ data: existingLink, error: existingLinkError }, { data: celeb, error: celebError }] = await Promise.all([
    adminClient.from('celeb_contents').select('content_id').eq('id', input.id).single(),
    adminClient.from('celebs').select('slug').eq('id', input.celeb_id).single(),
  ])
  if (existingLinkError) throw existingLinkError
  if (celebError) throw celebError

  // celeb_contents 테이블 업데이트
  const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (input.status !== undefined) updateData.status = input.status

  if (input.review !== undefined) updateData.review = input.review
  if (input.is_spoiler !== undefined) updateData.is_spoiler = input.is_spoiler
  if (input.source_url !== undefined) updateData.source_url = input.source_url

  // 콘텐츠 교체 시 content_id 업데이트
  if (input.new_content_id !== undefined) {
    updateData.content_id = input.new_content_id
  }

  const { error } = await adminClient.from('celeb_contents').update(updateData).eq('id', input.id)

  if (error) throw error

  // contents 테이블 업데이트 (type만) - 교체가 아닌 경우에만
  if (!input.new_content_id && input.content_id) {
    if (input.content_type !== undefined) {
      const { error: contentError } = await adminClient.from('contents').update({ type: input.content_type }).eq('id', input.content_id)
      if (contentError) throw contentError
    }

    // content_locales 업데이트 (title, creator)
    if (input.content_title !== undefined || input.content_creator !== undefined) {
      const localeUpdate: Record<string, unknown> = {}
      if (input.content_title !== undefined) localeUpdate.title = input.content_title
      if (input.content_creator !== undefined) localeUpdate.creator = input.content_creator
      await adminClient.from('content_locales').upsert({
        content_id: input.content_id,
        locale: 'ko',
        ...localeUpdate,
      }, { onConflict: 'content_id,locale' })
    }
  }

  revalidatePath('/celebs/[slug]/contents', 'page')
  // 기존·교체 작품과 이 인물만 갱신한다. 제목 변경 때문에 작품 목록 캐시도 갱신한다.
  const affectedContentIds = [...new Set(
    [existingLink.content_id, input.content_id, input.new_content_id]
      .filter((id): id is string => Boolean(id)),
  )]
  await revalidateWebItems(
    [
      { domain: CACHE_TAGS.CELEBS, id: input.celeb_id },
      ...(celeb.slug ? [{ domain: CACHE_TAGS.CELEBS, id: celeb.slug }] : []),
      ...affectedContentIds.map((id) => ({ domain: CACHE_TAGS.CONTENTS, id })),
    ],
    [CACHE_TAGS.CELEBS, CACHE_TAGS.CONTENTS],
  )
}
// #endregion

// #region deleteCelebContent
export async function deleteCelebContent(contentId: string, celebId: string): Promise<void> {
  // Admin 클라이언트 사용 (RLS 우회)
  const adminClient = createAdminClient()

  const { data: celeb, error: celebError } = await adminClient
    .from('celebs')
    .select('slug')
    .eq('id', celebId)
    .single()
  if (celebError) throw celebError

  const { data: deleted, error } = await adminClient
    .from('celeb_contents')
    .delete()
    .eq('id', contentId)
    .select('content_id')
    .single()

  if (error) throw error

  revalidatePath('/celebs/[slug]/contents', 'page')
  // 셀럽 서고와 해당 작품 상세·관련 목록만 갱신한다.
  await revalidateWebItems(
    [
      { domain: CACHE_TAGS.CELEBS, id: celebId },
      ...(celeb.slug ? [{ domain: CACHE_TAGS.CELEBS, id: celeb.slug }] : []),
      { domain: CACHE_TAGS.CONTENTS, id: deleted.content_id },
    ],
    [CACHE_TAGS.CELEBS, CACHE_TAGS.CONTENTS],
  )
}
// #endregion

// #region getCelebsForTitleEdit - 수식어/직군 편집용 셀럽 목록
export interface CelebTitleItem {
  id: string
  nickname: string | null
  avatar_url: string | null
  profession: string | null
  title: string | null
}

export async function getCelebsForTitleEdit(): Promise<CelebTitleItem[]> {
  const db = await createClient()

  return selectAllPages<CelebTitleItem>((from, to) => db
    .from('celebs')
    .select('id, nickname, avatar_url, profession, title')
    .eq('publication_status', 'active')
    .order('nickname', { ascending: true })
    .order('id', { ascending: true })
    .range(from, to))
}

// #endregion

// 명언 편집(getCelebsForQuotesEdit / updateCelebQuotes)은 제거했다.
// 명언은 대사 편집기에서 대사와 함께 저장한다 — dialogues.ts의 saveCelebDialogues가
// lines.quote·lines_en.quote를 한 번에 쓴다. 여기 있던 짝은 ko만 저장했다.

// #region updateCelebTitle - 수식어만 업데이트
export async function updateCelebTitle(celebId: string, title: string | null): Promise<void> {
  await requireAdmin()
  if (title) assertCelebIdentityRules({ title })
  const db = createAdminClient()

  const { data: updated, error } = await db
    .from('celebs')
    .update({ title })
    .eq('id', celebId)
    .select('slug')
    .single()

  if (error) throw error

  revalidatePath('/celebs')
  revalidatePath('/celebs/titles')
  revalidatePath('/celebs/[slug]', 'page')
  await revalidateWebItems(
    [
      { domain: CACHE_TAGS.CELEBS, id: celebId },
      ...(updated.slug ? [{ domain: CACHE_TAGS.CELEBS, id: updated.slug }] : []),
    ],
    [CACHE_TAGS.CELEBS],
  )
}
// #endregion

// #region getCelebsForHeadlineEdit & updateCelebHeadline - 헤드라인(한 줄 정의) 목록 및 편집
export interface CelebHeadlineItem {
  id: string
  slug: string | null
  nickname: string | null
  nickname_en: string | null
  avatar_url: string | null
  profession: string | null
  title: string | null
  title_en: string | null
  headline: string | null
  headline_en: string | null
  status: string
  celeb_tier: string | null
  celeb_reality: string | null
}

export async function getCelebsForHeadlineEdit(): Promise<CelebHeadlineItem[]> {
  const db = await createClient()

  const data = await selectAllPages<CelebHeadlineItem>((from, to) => db
    .from('celebs')
    .select('id, slug, nickname, nickname_en, avatar_url, profession, title, title_en, headline, headline_en, status:publication_status, celeb_tier, celeb_reality')
    .order('nickname', { ascending: true })
    .order('id', { ascending: true })
    .range(from, to))

  return data.map((row) => ({
    id: row.id,
    slug: row.slug || null,
    nickname: row.nickname,
    nickname_en: row.nickname_en,
    avatar_url: row.avatar_url,
    profession: row.profession,
    title: row.title,
    title_en: row.title_en,
    headline: row.headline,
    headline_en: row.headline_en,
    status: row.status,
    celeb_tier: row.celeb_tier,
    celeb_reality: row.celeb_reality,
  }))
}

export async function updateCelebHeadline(
  celebId: string,
  headline: string | null,
  headlineEn: string | null = null,
): Promise<void> {
  await requireAdmin()
  const db = createAdminClient()

  const { data: updated, error } = await db
    .from('celebs')
    .update({
      headline: headline ? headline.trim() : null,
      headline_en: headlineEn ? headlineEn.trim() : null,
    })
    .eq('id', celebId)
    .select('slug')
    .single()

  if (error) throw error

  revalidatePath('/celebs')
  revalidatePath('/celebs/headlines')
  revalidatePath('/celebs/[slug]', 'page')
  await revalidateWebItems(
    [
      { domain: CACHE_TAGS.CELEBS, id: celebId },
      ...(updated.slug ? [{ domain: CACHE_TAGS.CELEBS, id: updated.slug }] : []),
    ],
    [CACHE_TAGS.CELEBS],
  )
}
// #endregion

// #region updateCelebProfession - 직군만 업데이트
export async function updateCelebProfession(celebId: string, profession: string | null): Promise<void> {
  await requireAdmin()
  const db = createAdminClient()

  const { data: updated, error } = await db
    .from('celebs')
    .update({ profession })
    .eq('id', celebId)
    .select('slug')
    .single()

  if (error) throw error

  revalidatePath('/celebs')
  revalidatePath('/celebs/professions')
  revalidatePath('/celebs/[slug]', 'page')
  await revalidateWebItems(
    [
      { domain: CACHE_TAGS.CELEBS, id: celebId },
      ...(updated.slug ? [{ domain: CACHE_TAGS.CELEBS, id: updated.slug }] : []),
    ],
    [CACHE_TAGS.CELEBS],
  )
}
// #endregion


// #region setCelebMonologueLock - 가상 독백 확정 잠금 토글
/**
 * celebs.virtual_monologue_locked_at 을 채우거나 비운다.
 * 잠긴 인물의 독백은 DB 트리거(guard_virtual_monologue_lock)가 모든 경로의 UPDATE를 차단한다.
 */
export async function setCelebMonologueLock(
  celebId: string,
  locked: boolean
): Promise<{ locked_at: string | null }> {
  await requireAdmin()
  const db = createAdminClient()

  if (locked) {
    const { data: row, error: readError } = await db
      .from('celebs')
      .select('virtual_monologue')
      .eq('id', celebId)
      .single()

    if (readError) throw readError
    if (!row?.virtual_monologue?.trim()) {
      throw new Error('독백이 비어 있어 잠글 수 없다')
    }
  }

  const lockedAt = locked ? new Date().toISOString() : null
  const { error } = await db
    .from('celebs')
    .update({ virtual_monologue_locked_at: lockedAt })
    .eq('id', celebId)

  if (error) throw error

  revalidatePath('/celebs/[slug]', 'page')
  return { locked_at: lockedAt }
}
// #endregion

// #region getCelebStats - 셀럽 통계 조회
export interface CelebStats {
  totalCelebs: number
  activeCelebs: number
  uniqueProfessions: number
  uniqueNationalities: number
  professionDistribution: { profession: string; count: number }[]
  // 상세 화면 주소가 slug로 잡히므로(/celebs/[slug]) 목록마다 slug를 함께 싣는다.
  topFollowerCelebs: { id: string; slug: string | null; nickname: string; profession: string | null; follower_count: number }[]
  topContentCelebs: { id: string; slug: string | null; nickname: string; profession: string | null; content_count: number }[]
  recentCelebs: { id: string; slug: string | null; nickname: string; profession: string | null; created_at: string }[]
}

export async function getCelebStats(): Promise<CelebStats> {
  const db = await createClient()

  // 기본 통계
  const { data: basicStats, error: basicStatsError } = await db
    .from('celebs')
    .select('id, status:publication_status, profession, nationality')

  if (basicStatsError) throw basicStatsError

  const totalCelebs = basicStats?.length || 0
  const activeCelebs = basicStats?.filter((c) => c.status === 'active').length || 0
  const professions = new Set(basicStats?.filter((c) => c.status === 'active').map((c) => c.profession).filter(Boolean))
  const nationalities = new Set(basicStats?.filter((c) => c.status === 'active').map((c) => c.nationality).filter(Boolean))

  // 직업별 분포
  const professionCount = basicStats
    ?.filter((c) => c.status === 'active')
    .reduce((acc, c) => {
      const prof = c.profession || 'unknown'
      acc[prof] = (acc[prof] || 0) + 1
      return acc
    }, {} as Record<string, number>) || {}

  const professionDistribution = Object.entries(professionCount)
    .map(([profession, count]) => ({ profession, count }))
    .sort((a, b) => b.count - a.count)

  // 상위 팔로워 셀럽
  const { data: followerData, error: followerError } = await db
    .from('celebs')
    .select('id, slug, nickname, profession, celeb_metrics!celeb_metrics_celeb_id_fkey(follower_count)')
    .eq('publication_status', 'active')
    .order('follower_count', { referencedTable: 'celeb_metrics', ascending: false })
    .limit(10)

  if (followerError) throw followerError

  const topFollowerCelebs = (followerData || []).map((c) => {
    const social = Array.isArray(c.celeb_metrics) ? c.celeb_metrics[0] : c.celeb_metrics
    return {
      id: c.id,
      slug: c.slug || null,
      nickname: c.nickname || '',
      profession: c.profession,
      follower_count: social?.follower_count || 0,
    }
  })

  // 상위 콘텐츠 셀럽 (별도 쿼리)
  const activeCelebIds = basicStats?.filter((c) => c.status === 'active').map((c) => c.id) || []
  const { data: contentData, error: contentError } = await db
    .from('celeb_contents')
    .select('celeb_id')
    .in('celeb_id', activeCelebIds)

  if (contentError) throw contentError

  const contentCountMap = (contentData || []).reduce((acc, item) => {
    acc[item.celeb_id] = (acc[item.celeb_id] || 0) + 1
    return acc
  }, {} as Record<string, number>)

  const celebContentList = activeCelebIds.map((id) => ({
    id,
    count: contentCountMap[id] || 0,
  }))
  celebContentList.sort((a, b) => b.count - a.count)
  const top10ContentIds = celebContentList.slice(0, 10).map((c) => c.id)

  const { data: topContentProfiles, error: topContentError } = await db
    .from('celebs')
    .select('id, slug, nickname, profession')
    .in('id', top10ContentIds)

  if (topContentError) throw topContentError
  const profileMap = new Map((topContentProfiles || []).map((p) => [p.id, p]))
  const topContentCelebs = top10ContentIds.map((id) => {
    const profile = profileMap.get(id)
    return {
      id,
      slug: profile?.slug || null,
      nickname: profile?.nickname || '',
      profession: profile?.profession || null,
      content_count: contentCountMap[id] || 0,
    }
  })

  // 최근 등록 셀럽
  const { data: recentData, error: recentError } = await db
    .from('celebs')
    .select('id, slug, nickname, profession, created_at')
    .eq('publication_status', 'active')
    .order('created_at', { ascending: false })
    .limit(10)

  if (recentError) throw recentError
  const recentCelebs = (recentData || []).map((c) => ({
    id: c.id,
    slug: c.slug || null,
    nickname: c.nickname || '',
    profession: c.profession,
    created_at: c.created_at,
  }))

  return {
    totalCelebs,
    activeCelebs,
    uniqueProfessions: professions.size,
    uniqueNationalities: nationalities.size,
    professionDistribution,
    topFollowerCelebs,
    topContentCelebs,
    recentCelebs,
  }
}
// #endregion

// #region exportCelebContents - 콘텐츠 추출 (JSON 형식)
export interface ExportedContent {
  title: string
  body: string
  source: string
}

export async function exportCelebContents(
  celebId: string,
  contentType?: string
): Promise<{ success: boolean; items?: ExportedContent[]; error?: string }> {
  const db = await createClient()

  let query = db
    .from('celeb_contents')
    .select(`
      review,
      source_url,
      content:contents (
        type,
        content_locales(locale, title, creator)
      )
    `)
    .eq('celeb_id', celebId)
    .order('updated_at', { ascending: false })

  if (contentType && contentType !== 'ALL') {
    query = query.eq('contents.type', contentType)
  }

  const { data, error } = await query

  if (error) {
    return { success: false, error: error.message }
  }

  // content가 null인 항목(타입 필터링으로 제외된 항목) 제거
  const filteredData = (data || []).filter((item) => item.content !== null)

  const items: ExportedContent[] = filteredData.map((item) => {
    const contentData = Array.isArray(item.content) ? item.content[0] : item.content
    const raw = contentData as { type: string; content_locales: { locale: string; title: string; creator: string | null }[] }
    const ko = raw.content_locales?.find((l) => l.locale === 'ko')
    const en = raw.content_locales?.find((l) => l.locale === 'en')
    const contentTitle = ko?.title || en?.title || ''
    const creator = ko?.creator || en?.creator || null
    const title = creator ? `${contentTitle}(${creator})` : contentTitle

    return {
      title,
      body: item.review || '',
      source: item.source_url || '',
    }
  })

  return { success: true, items }
}
// #endregion

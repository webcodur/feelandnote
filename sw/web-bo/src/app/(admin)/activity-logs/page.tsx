import type { Metadata } from 'next'
import { createClient } from '@/lib/db/server'

export const metadata: Metadata = {
  title: '활동 로그',
}
import { Activity } from 'lucide-react'
import ActivityLogsClient from './ActivityLogsClient'

const ACTION_TYPE_MAP: Record<string, { label: string; color: string }> = {
  CONTENT_ADD: { label: '콘텐츠 등록', color: 'success' },
  CONTENT_REMOVE: { label: '콘텐츠 삭제', color: 'danger' },
  STATUS_CHANGE: { label: '상태 변경', color: 'info' },
  PROGRESS_CHANGE: { label: '진행 변경 (레거시)', color: 'default' },
  REVIEW_UPDATE: { label: '리뷰 작성', color: 'purple' },
  RECORD_CREATE: { label: '기록 작성', color: 'warning' },
  RECORD_UPDATE: { label: '기록 수정', color: 'info' },
  RECORD_DELETE: { label: '기록 삭제', color: 'danger' },
}

const TARGET_TYPE_MAP: Record<string, string> = {
  content: '콘텐츠',
  record: '기록',
}

export default async function ActivityLogsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; action?: string; search?: string }>
}) {
  const params = await searchParams
  const page = parseInt(params.page || '1')
  const actionFilter = params.action || ''
  const searchQuery = params.search || ''
  const perPage = 30

  const db = await createClient()

  // 검색어가 있으면 그 닉네임의 활동만 남긴다
  const inner = searchQuery ? '!inner' : ''
  let query = db
    .from('activity_logs')
    .select(
      `*, account:user_accounts!activity_logs_accounts_fkey${inner}(id, member:member_profiles!member_profiles_id_fkey${inner}(id, nickname, avatar_url))`,
      { count: 'exact' }
    )
    .order('created_at', { ascending: false })

  if (actionFilter) {
    query = query.eq('action_type', actionFilter)
  }
  if (searchQuery) {
    query = query.ilike('account.member.nickname', `%${searchQuery.replace(/[%_\\]/g, '\\$&')}%`)
  }

  const { data: logRows, count, error: logsError } = await query
    .range((page - 1) * perPage, page * perPage - 1)

  if (logsError) throw new Error(`Failed to load activity logs: ${logsError.message}`)

  const logs = (logRows ?? []).map((row) => {
    const account = Array.isArray(row.account) ? row.account[0] : row.account
    const member = Array.isArray(account?.member) ? account.member[0] : account?.member
    return { ...row, member: member ?? null }
  })

  const total = count || 0
  const totalPages = Math.ceil(total / perPage)

  // 액션 타입별 통계
  // 행을 받아 세면 1,000행에서 잘리므로 개수만 묻는다
  const countLogs = async (action?: string): Promise<number> => {
    const base = db.from('activity_logs').select('id', { count: 'exact', head: true })
    const { count: value, error } = await (action ? base.eq('action_type', action) : base)
    if (error) throw new Error(`Failed to load activity log statistics: ${error.message}`)
    return value ?? 0
  }
  const actionTypes = Object.keys(ACTION_TYPE_MAP)
  const [allCount, ...actionCounts] = await Promise.all([countLogs(), ...actionTypes.map((type) => countLogs(type))])

  // 필터 옵션 생성
  const filterOptions = [
    { value: '', label: '전체', count: allCount },
    ...actionTypes.map((key, index) => ({
      value: key,
      label: ACTION_TYPE_MAP[key].label,
      count: actionCounts[index],
    })),
  ]

  return (
    <ActivityLogsClient
      logs={logs}
      total={total}
      page={page}
      totalPages={totalPages}
      actionFilter={actionFilter}
      searchQuery={searchQuery}
      filterOptions={filterOptions}
      actionTypeMap={ACTION_TYPE_MAP}
      targetTypeMap={TARGET_TYPE_MAP}
    />
  )
}

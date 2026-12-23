'use server'

import { revalidatePath } from 'next/cache'
import { requireAdmin } from '@/lib/admin-auth'
import { createAdminClient } from '@/lib/db/admin'

/** 활동 로그 한 건을 지운다. 지운 행이 없으면 실패로 알린다 */
export async function deleteActivityLog(id: string): Promise<void> {
  await requireAdmin()
  const { data, error } = await createAdminClient()
    .from('activity_logs').delete().eq('id', id).select('id')
  if (error) throw new Error(`활동 로그 삭제 실패: ${error.message}`)
  if (!data?.length) throw new Error('이미 지워졌거나 없는 활동 로그입니다')
  revalidatePath('/activity-logs')
}

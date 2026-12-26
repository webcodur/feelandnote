'use server'

/** 주제책 — 세력 편집(/factions)과 신화 편집(/myths)이 함께 쓴다. */

import { CACHE_TAGS } from '@feelandnote/shared/constants/cache-tags'
import { revalidatePath } from 'next/cache'
import { requireAdmin } from '@/lib/admin-auth'
import { createClient } from '@/lib/db/server'
import { revalidateWebLists } from '@/lib/revalidate-web'

/** 「이 세력·신화의 책」 주제책 한 권 — faction_lv2.theme_book_ids가 가리키는 작품 */
export interface ThemeBook {
  id: string
  title: string
  creator: string | null
}

const BOOK_SEARCH_LIMIT = 20

async function loadBooks(ids: string[]): Promise<ThemeBook[]> {
  if (ids.length === 0) return []
  const db = await createClient()
  const { data, error } = await db.from('contents')
    .select('id,content_locales(locale,title,creator)').eq('type', 'BOOK').in('id', ids)
  if (error) throw new Error(`주제책 조회 실패: ${error.message}`)
  const rows = new Map((data ?? []).map(row => [row.id, row.content_locales]))
  return ids.flatMap(id => {
    const locales = rows.get(id)
    if (!locales) return []
    const shown = locales.find(l => l.locale === 'ko' && l.title) ?? locales.find(l => l.title)
    return [{ id, title: shown?.title ?? '(제목 없음)', creator: shown?.creator ?? null }]
  })
}

/** 세력·신화 카드의 주제책 명단. 분류(L1)에는 없다 */
export async function getThemeBooks(lv2Id: string): Promise<ThemeBook[]> {
  await requireAdmin()
  const db = await createClient()
  const { data, error } = await db.from('faction_lv2').select('theme_book_ids').eq('id', lv2Id).maybeSingle()
  if (error) throw new Error(`주제책 명단 조회 실패: ${error.message}`)
  return loadBooks(data?.theme_book_ids ?? [])
}

/** 이미 등록된 책을 제목으로 찾는다 */
export async function searchThemeBooks(query: string): Promise<ThemeBook[]> {
  await requireAdmin()
  const term = query.trim()
  if (!term) return []
  const db = await createClient()
  const { data, error } = await db.from('content_locales')
    .select('content_id,contents!inner(type)').eq('contents.type', 'BOOK')
    .ilike('title', `%${term}%`).order('title').limit(BOOK_SEARCH_LIMIT)
  if (error) throw new Error(`책 검색 실패: ${error.message}`)
  return loadBooks([...new Set((data ?? []).map(row => row.content_id))])
}

/** 주제책 명단을 통째로 다시 적는다 */
export async function setThemeBooks(lv2Id: string, bookIds: string[]): Promise<{ success: boolean; error?: string }> {
  await requireAdmin()
  const db = await createClient()
  const { error } = await db.from('faction_lv2')
    .update({ theme_book_ids: bookIds, updated_at: new Date().toISOString() })
    .eq('id', lv2Id)
  if (error) return { success: false, error: error.message }
  revalidatePath('/myths')
  revalidatePath('/factions/[entry]', 'page')
  await revalidateWebLists(CACHE_TAGS.FACTIONS)
  return { success: true }
}

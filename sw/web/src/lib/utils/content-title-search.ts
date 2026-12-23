import { sanitizeSearchTerm } from './search-sanitize'

/*
  감상 기록을 제목·저자로 좁히는 조건. 기록 조회 한 번에 함께 건다.
  작품 전체에서 먼저 찾아 id 목록으로 넘기면 흔한 낱말은 1,000행에서 잘려, 가진 기록도 검색되지 않는다.
*/
export const TITLE_SEARCH_JOIN = 'search_match:contents!inner(content_locales!inner(content_id))'
export const TITLE_SEARCH_TABLE = { referencedTable: 'search_match.content_locales' } as const

/** 두 글자가 안 되면 null — 검색 조건을 걸지 않는다 */
export function titleSearchFilter(search: string | undefined): string | null {
  const term = search ? sanitizeSearchTerm(search) : ''
  return term.length >= 2 ? `title.ilike.%${term}%,creator.ilike.%${term}%` : null
}

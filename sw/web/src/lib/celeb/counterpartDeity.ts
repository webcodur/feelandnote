/** 같은 신을 그리스와 로마에서 다르게 부른 이름. 관계망에는 싣지 않고 이름 옆에만 쓴다. */
export interface CounterpartDeity {
  /** 상대 이름이 속한 문화권 */
  culture: 'greek' | 'roman'
  slug: string
  nickname: string
  nickname_en: string | null
}

interface CounterpartPerson {
  id: string
  slug: string | null
  nickname: string | null
  nickname_en: string | null
  nationality: string | null
  publication_status: string | null
}

interface CounterpartRow {
  rel_type: string
  from: CounterpartPerson | null
  to: CounterpartPerson | null
}

const CULTURE: Record<string, CounterpartDeity['culture']> = { GR: 'greek', IT: 'roman' }

/** counterpart에는 사람끼리의 맞상대도 섞여 있다. 그리스와 로마가 한쪽씩인 공개 쌍만 고른다. */
export function findCounterpartDeity(rows: readonly CounterpartRow[], viewerId: string): CounterpartDeity | null {
  for (const { rel_type, from, to } of rows) {
    if (rel_type !== 'counterpart' || !from || !to) continue
    const [self, other] = from.id === viewerId ? [from, to] : [to, from]
    const culture = CULTURE[other.nationality ?? '']
    const own = CULTURE[self.nationality ?? '']
    if (!culture || !own || culture === own) continue
    if (!other.slug || !other.nickname || other.publication_status !== 'active') continue
    return { culture, slug: other.slug, nickname: other.nickname, nickname_en: other.nickname_en }
  }
  return null
}

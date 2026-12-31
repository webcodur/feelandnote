import { INFLUENCE_RANK_THRESHOLDS } from '@feelandnote/influence-constants'
import { getCelebYear, isCelebDeceased } from './celeb/lifespan'

export const HOME_PEOPLE_COUNT = 5
export const HOME_DISCOVERY_COUNT = 3
export const HOME_PEOPLE_MIN_CONTENT_COUNT = 5
export const HOME_PEOPLE_GRAPH_ATTEMPTS = 16
export const HOME_PEOPLE_CONTEMPORARY_BIRTH_YEAR = 1900
export const HOME_SHOWCASE_CONTEMPORARY_MIN_INFLUENCE = 30
export const HOME_SHOWCASE_HISTORICAL_MIN_INFLUENCE = INFLUENCE_RANK_THRESHOLDS.A

/** 생존 현대인 중 메인 첫 화면 노출에서 자동 제외할 직군 (좌우 무관 현역·생존 정치인). */
export const HOME_EXCLUDED_CONTEMPORARY_PROFESSIONS: ReadonlySet<string> = new Set(['politician'])

/** 시대 무관하게 메인 첫 화면 노출에서 자동 제외할 직군 (종교·신념 지도자). */
export const HOME_EXCLUDED_PROFESSIONS: ReadonlySet<string> = new Set(['leader'])

/**
 * 메인 첫 화면(상단 책장·하단 탐색 카드) 노출 제외 명단.
 * 탐색(/explore)과 검색에서는 그대로 조회되며, 첫 화면 추천에서만 제외한다.
 * 현대 권위주의·독재 통치자, 역사 전체주의·독재 통치자, 현대 무장단체·중범죄 전과 인물을 포함한다.
 */
export const HOME_EXCLUDED_SLUGS: ReadonlySet<string> = new Set([
  'xi-jinping',
  'vladimir-putin',
  'recep-tayyip-erdogan',
  'paul-kagame',
  'kim-jong-un',
  'kim-jong-il',
  'kim-il-sung',
  'bashar-al-assad',
  'alexander-lukashenko',
  'nicolas-maduro',
  'ali-khamenei',
  'subcomandante-marcos',
  'ross-ulbricht',
  'adolf-hitler',
  'joseph-stalin',
  'mao-zedong',
  'vladimir-lenin',
  'deng-xiaoping',
  'benito-mussolini',
  'pol-pot',
  'hideki-tojo',
  'francisco-franco',
  'augusto-pinochet',
  'saddam-hussein',
  'muammar-gaddafi',
  'idi-amin',
  'nicolae-ceausescu',
])

/** 기준 연도 이후 태어나 생존 중인 인물을 현대인으로 본다. */
export function isHomePersonContemporary(birthDate: string | null | undefined, deathDate: string | null | undefined) {
  const birthYear = getCelebYear(birthDate)
  return birthYear !== null && birthYear >= HOME_PEOPLE_CONTEMPORARY_BIRTH_YEAR && !isCelebDeceased(birthDate, deathDate)
}

/** 메인 첫 화면 노출에서 제외할 인물군인지 판정한다. */
export function isHomeExcludedPerson(person: { slug: string; profession?: string | null; contemporary: boolean }): boolean {
  if (HOME_EXCLUDED_SLUGS.has(person.slug)) return true
  if (person.profession && HOME_EXCLUDED_PROFESSIONS.has(person.profession)) return true
  if (person.contemporary && person.profession && HOME_EXCLUDED_CONTEMPORARY_PROFESSIONS.has(person.profession)) return true
  return false
}

/** 상단 구획 자격: 제외군을 빼고, 생존 현대인(30+) 또는 역사 거장(60+)을 우선 풀로 쓴다. */
export function isHomeShowcasePerson(person: { slug?: string; profession?: string | null; contemporary: boolean; total_score: number }) {
  if (person.slug && isHomeExcludedPerson({ slug: person.slug, profession: person.profession, contemporary: person.contemporary })) return false
  return person.contemporary
    ? person.total_score >= HOME_SHOWCASE_CONTEMPORARY_MIN_INFLUENCE
    : person.total_score >= HOME_SHOWCASE_HISTORICAL_MIN_INFLUENCE
}

/**
 * 거의 균등한 완만한 가중치(1.0 ~ 1.45).
 * 영향력 컷을 통과한 풀 안에서 다매체 소수가 독식하지 않도록 매체 수 보너스를 최대 1.45배로 제한한다.
 */
export function homePersonWeight(person: { category_count: number }) {
  const categories = Math.min(4, Math.max(1, person.category_count))
  return 1 + 0.15 * (categories - 1)
}

/** 방문·리셋마다 달라지는 가중 무작위 순열. 이미 본 슬러그는 뒤로 보내 한 바퀴를 돈 뒤 다시 섞는다. */
export function sampleHomePeople<T extends { id: string; slug?: string; category_count: number }>(
  people: readonly T[],
  options: { excludeSlugs?: readonly string[]; random?: () => number } = {},
): T[] {
  const random = options.random ?? Math.random
  const excluded = new Set(options.excludeSlugs ?? [])
  const rank = (person: T) => {
    const u = Math.min(1 - Number.EPSILON, Math.max(Number.EPSILON, random()))
    return -Math.log(u) / homePersonWeight(person)
  }
  const sortGroup = (group: readonly T[]) =>
    group.map(person => ({ person, rank: rank(person) }))
      .sort((a, b) => a.rank - b.rank || a.person.id.localeCompare(b.person.id))
      .map(item => item.person)

  if (!excluded.size) return sortGroup(people)
  const fresh: T[] = []
  const seen: T[] = []
  for (const person of people) {
    if (person.slug && excluded.has(person.slug)) seen.push(person)
    else fresh.push(person)
  }
  return [...sortGroup(fresh), ...sortGroup(seen)]
}

/** 하단 탐색 입구용: 중복을 제거하고 기존 순서를 지키면서 접속 국가 → 미국 → 나머지 순으로 배치한다. */
export function orderHomePeople<T>(
  people: readonly T[],
  country: string | null,
  identity: (person: T) => string,
  nationality: (person: T) => string | null | undefined,
): T[] {
  const unique = [...new Map(people.map(person => [identity(person), person])).values()]
  if (!country) return unique
  const local = unique.filter(person => nationality(person) === country)
  const american = country === 'US' ? [] : unique.filter(person => nationality(person) === 'US')
  const rest = unique.filter(person => nationality(person) !== country && (country === 'US' || nationality(person) !== 'US'))
  return [...local, ...american, ...rest]
}

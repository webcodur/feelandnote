/**
 * 영향력 근거문 검수(읽기 전용). `celeb_influence`의 `{축}_exp`를 본다.
 *
 * 복제 판정은 스펙트럼 검사기의 `findReasonIssues`를 그대로 쓰고, 영향력에만 있는 결함 하나를 더한다.
 *  - ERROR `score-spread`·`over-shared`·`pair-overlap` : spectrum-reason-check와 같은 뜻.
 *  - ERROR `no-impact-score` : 「관련 없음」에 점수를 주거나 「미미」에 3점 이상을 준 것. 문장이 점수를 부정한다.
 *
 * 0점 축의 「정치 영역 활동 없음」 같은 표준 문구는 여럿이 같은 것이 정상이라 비교에서 뺀다.
 */
import { INFLUENCE_FIELDS } from '@feelandnote/influence-constants'
import { findReasonIssues, type ReasonIssue, type ReasonRow } from './spectrum-reason-check'

export const INFLUENCE_AXIS_KEYS: readonly string[] = INFLUENCE_FIELDS

/** 「미미」가 허용되는 상한. 채점 정본(influence-rulebook)의 「1-2 미미한 영향 / 0 관련 없음」을 따른다. */
export const SLIGHT_IMPACT_MAX = 2

const SUBJECT = '(?:관련(?:성)?|영향(?:력)?|기여|활동|업적|행적|해당(?: 사항)?)(?:이|은|는|도|가)?'
/** 문장 전체가 영향 없음만 말하는 문구. 「없음」 뒤에 근거가 이어지거나 「~ 외」「~으나」로 실제 행적을 밝힌 문장은 뺀다. */
const NONE_PATTERN = new RegExp(`^[^,.;]{0,24}${SUBJECT}\\s*(?:없음|없다|없습니다|전무(?:함|하다)?)[.\\s]*$`)
const SLIGHT_PATTERN = new RegExp(`^[^,.;]{0,24}${SUBJECT}\\s*(?:거의\\s*(?:없음|없다)|미미(?:함|하다|합니다)?)[.\\s]*$`)
const EXCEPTION_PATTERN = / 외 |으나 |지만 /

/** 문장이 받쳐 주는 최고 점수. 영향 없음을 말하는 문장이 아니면 null. */
export function statedImpactCeiling(reason: string): number | null {
  const text = reason.trim()
  if (EXCEPTION_PATTERN.test(text)) return null
  // 「직접 기여 없음」은 간접·촉매 영향까지 부정하지 않는다.
  if (NONE_PATTERN.test(text)) return /직접/.test(text) ? SLIGHT_IMPACT_MAX : 0
  if (SLIGHT_PATTERN.test(text)) return SLIGHT_IMPACT_MAX
  return null
}

export interface InfluenceIssue extends Omit<ReasonIssue, 'code'> {
  code: ReasonIssue['code'] | 'no-impact-score'
}

export function findInfluenceIssues(rows: ReasonRow[], focus?: Set<string>): InfluenceIssue[] {
  const scored = rows.filter(r => r.score > 0 && r.reason_ko.trim())
  // 「없음·미미」 표준 문구는 여럿이 같을 수밖에 없으므로 복제 비교에서 빼고 점수만 본다.
  const noImpact = scored.filter(r => { const max = statedImpactCeiling(r.reason_ko); return max !== null && r.score > max })
  const issues: InfluenceIssue[] = findReasonIssues(scored.filter(r => statedImpactCeiling(r.reason_ko) === null), focus).filter(i => i.level === 'ERROR')
  for (const r of noImpact) {
    if (focus && !focus.has(r.slug)) continue
    issues.push({ level: 'ERROR', code: 'no-impact-score', axis: r.axis, reason_ko: r.reason_ko, slugs: [r.slug],
      detail: `${r.axis} 문장이 받치는 상한 ${statedImpactCeiling(r.reason_ko)}점인데 ${r.score}점` })
  }
  return issues
}

export function influenceToRows(slug: string, gender: boolean | null, row: Record<string, unknown>): ReasonRow[] {
  return INFLUENCE_AXIS_KEYS.map(axis => ({
    slug, axis, gender, score: Number(row[axis] ?? 0), reason_ko: String(row[`${axis}_exp`] ?? '').trim(),
  })).filter(r => r.reason_ko)
}

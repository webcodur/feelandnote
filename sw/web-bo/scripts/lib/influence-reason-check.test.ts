import assert from 'node:assert/strict'
import test from 'node:test'
import { findInfluenceIssues, influenceToRows } from './influence-reason-check'
import type { ReasonRow } from './spectrum-reason-check'

const row = (slug: string, axis: string, score: number, reason_ko: string): ReasonRow => ({ slug, axis, score, reason_ko, gender: true })
const codes = (rows: ReasonRow[]) => findInfluenceIssues(rows).map(i => i.code)

test('같은 문장에 다른 점수를 준 것을 잡는다', () => {
  assert.deepEqual(codes([row('a', 'cultural', 24, '바로크 미술의 구조적 토대로 지속'), row('b', 'cultural', 22, '바로크 미술의 구조적 토대로 지속')]), ['score-spread'])
})
test('영향이 없다고 적고 점수를 준 것을 잡고, 복제로 다시 세지 않는다', () => {
  assert.deepEqual(codes([row('a', 'strategic', 1, '군사 영역 관련 없음'), row('b', 'strategic', 3, '군사 영역 관련 없음')]), ['no-impact-score', 'no-impact-score'])
})
test('0점 표준 문구는 여럿이 같아도 정상이다', () => {
  assert.deepEqual(codes(['a', 'b', 'c'].map(s => row(s, 'political', 0, '정치 영역 활동 없음'))), [])
})
test('없음 뒤에 근거가 이어지는 문장은 잡지 않는다', () => {
  assert.deepEqual(codes([row('a', 'political', 3, '직접 정치 활동은 없으나 저작이 헌법 논쟁에 인용됨')]), [])
})
test('「미미」는 2점까지 정상이고, 「~ 외」로 행적을 밝힌 문장은 잡지 않는다', () => {
  assert.deepEqual(codes([row('a', 'cultural', 2, '문화 기여 미미')]), [])
  assert.deepEqual(codes([row('a', 'cultural', 3, '문화 기여 미미')]), ['no-impact-score'])
  assert.deepEqual(codes([row('a', 'tech', 2, '둔전 수리 운영 외 과학기술 기여 없음')]), [])
})
test('「직접 기여 없음」은 간접 영향으로 2점까지 둔다', () => {
  assert.deepEqual(codes([row('a', 'economic', 2, '직접적 경제 기여 없음')]), [])
  assert.deepEqual(codes([row('a', 'tech', 3, '직접적 과학 기여 없음')]), ['no-impact-score'])
})
test('행에서 일곱 축을 펴고 빈 근거문은 건너뛴다', () => {
  assert.deepEqual(influenceToRows('a', null, { political: 3, political_exp: '근거', tech: 2, tech_exp: null }).map(r => [r.axis, r.score]), [['political', 3]])
})

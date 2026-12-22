import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReservationSlots } from './reservation-slots.mjs';
const dates = slots => slots.map(slot => new Date(slot.getTime() + 9 * 3600000).toISOString().slice(0, 10));
test('가까운 빈 날짜를 쓰고 다른 시간의 예약도 피해 간다', () => {
  const slots = buildReservationSlots({ count: 3, start: '2026-10-04', time: '09:00', now: Date.parse('2026-10-04T18:00:00+09:00'), occupied: ['2026. 10. 07 20:00', '2027. 02. 21 09:00'] });
  assert.deepEqual(dates(slots), ['2026-10-05', '2026-10-06', '2026-10-08']);
});
test('한국 날짜가 바뀐 직후에도 오늘의 미래 시각을 배정한다', () => {
  assert.deepEqual(dates(buildReservationSlots({ count: 1, start: '2026-10-05', time: '09:00', now: Date.parse('2026-10-05T00:01:00+09:00') })), ['2026-10-05']);
});
test('명시한 요일에도 기존 예약을 건너뛴다', () => {
  assert.deepEqual(dates(buildReservationSlots({ count: 1, start: '2026-10-04', time: '09:00', now: Date.parse('2026-10-04T00:00:00+09:00'), dows: [7], occupied: ['2026.10.04 09:00'] })), ['2026-10-11']);
});

test('400일 넘게 예약이 차 있어도 다음 해의 첫 빈 날짜를 찾는다', () => {
  const start = Date.parse('2026-10-04T00:00:00+09:00');
  const occupied = Array.from({ length: 400 }, (_, day) => new Date(start + day * 86400000 + 9 * 3600000).toISOString().slice(0, 10) + ' 09:00');
  assert.deepEqual(dates(buildReservationSlots({ count: 1, start: '2026-10-04', time: '09:00', now: start, occupied })), ['2027-11-08']);
});

test('선택한 요일만 써서 400일을 넘기는 재고도 전부 배정한다', () => {
  const slots = buildReservationSlots({ count: 60, start: '2026-10-04', time: '09:00', now: Date.parse('2026-10-04T00:00:00+09:00'), dows: [7] });
  assert.equal(slots.length, 60);
  assert.deepEqual([dates(slots)[0], dates(slots).at(-1)], ['2026-10-04', '2027-11-21']);
});
test('12시간 칸은 기존 예약이 차지한 칸만 건너뛴다', () => {
  const at = slots => slots.map(slot => new Date(slot.getTime() + 9 * 3600000).toISOString().slice(0, 16).replace('T', ' '));
  const slots = buildReservationSlots({ count: 4, start: '2026-10-04', times: ['09:00', '21:00'], now: Date.parse('2026-10-04T10:00:00+09:00'), occupied: ['2026. 10. 05 09:00', '2026.10.06 20:00', '제목\n2026. 10. 07. 09:00', '2026-10-08'] });
  assert.deepEqual(at(slots), ['2026-10-04 21:00', '2026-10-05 21:00', '2026-10-06 09:00', '2026-10-07 21:00']);
});
test('기관 전용 12:00 예약은 09:00 인물 칸을 막지 않는다', () => {
  const at = slots => slots.map(slot => new Date(slot.getTime() + 9 * 3600000).toISOString().slice(0, 16).replace('T', ' '));
  const slots = buildReservationSlots({ count: 2, start: '2026-12-19', times: ['09:00', '21:00'], now: Date.parse('2026-12-03T15:00:00+09:00'), occupied: ['2026. 12. 19 12:00', '2026. 12. 19 21:00'] });
  assert.deepEqual(at(slots), ['2026-12-19 09:00', '2026-12-20 09:00']);
});
test('잘못된 날짜와 시각을 거부한다', () => {
  for (const extra of [{ start: '2026-02-30' }, { time: '24:00' }, { time: '09:05' }, { dows: [0] }]) {
    assert.throws(() => buildReservationSlots({ count: 1, start: '2026-10-04', time: '09:00', ...extra }));
  }
});

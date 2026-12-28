/*
  파일명: DawnGame/rules.ts
  기능: 여명(Dawn) 게임 규칙 — 배치 판정과 출제 순서
  책임: 화면·상태와 무관한 순수 계산만 둔다.
*/

/** 정답 슬롯 구간(양 끝 포함). 같은 해에 태어난 인물의 앞뒤는 모두 정답이다. */
export function correctSlotRange(boardYears: readonly number[], year: number): [first: number, last: number] {
  return [
    boardYears.filter((y) => y < year).length,
    boardYears.filter((y) => y <= year).length,
  ];
}

/** 아직 열려 있는 오답 슬롯 */
export function openWrongSlots(boardYears: readonly number[], year: number, closed: readonly number[]): number[] {
  const [first, last] = correctSlotRange(boardYears, year);
  return Array.from({ length: boardYears.length + 1 }, (_, i) => i)
    .filter((i) => (i < first || i > last) && !closed.includes(i));
}

/** 슬롯 제거 힌트가 지우는 개수. 오답이 하나는 남아야 힌트가 정답 공개가 되지 않는다. */
export const ELIMINATE_COUNT = 2;

/** 첫 카드를 뽑는 상위 인원과, 한 장마다 넓어지는 인원 */
const DEAL_START = 40;
const DEAL_STEP = 5;

/** 유명한 순으로 정렬된 명단에서, 뒤로 갈수록 덜 알려진 인물까지 섞이도록 출제 순서를 정한다. */
export function dealByFame<T>(ranked: readonly T[], random: () => number = Math.random): T[] {
  const pool = [...ranked];
  const order: T[] = [];
  while (pool.length > 0) {
    // 이미 뽑힌 만큼 앞이 비었으므로 창에서 뺀다
    const openCount = Math.min(pool.length, DEAL_START + order.length * (DEAL_STEP - 1));
    order.push(pool.splice(Math.floor(random() * openCount), 1)[0]);
  }
  return order;
}

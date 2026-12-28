import assert from "node:assert/strict";
import test from "node:test";
import { correctSlotRange, dealByFame, openWrongSlots } from "./rules";

test("생년이 겹치지 않으면 정답 슬롯은 하나다", () => {
  assert.deepEqual(correctSlotRange([-500, 100, 1500], 50), [1, 1]);
  assert.deepEqual(correctSlotRange([-500, 100], -900), [0, 0]);
  assert.deepEqual(correctSlotRange([-500, 100], 1900), [2, 2]);
});

test("같은 해에 태어난 인물의 앞뒤는 모두 정답이다", () => {
  assert.deepEqual(correctSlotRange([100, 1564, 1700], 1564), [1, 2]);
  assert.deepEqual(correctSlotRange([1564, 1564], 1564), [0, 2]);
});

test("오답 슬롯에는 정답과 이미 닫힌 슬롯이 없다", () => {
  assert.deepEqual(openWrongSlots([100, 1564, 1700], 1564, [0]), [3]);
});

test("출제는 전원을 한 번씩 내고 초반에는 유명한 인물만 낸다", () => {
  const ranked = Array.from({ length: 330 }, (_, i) => i);
  for (let round = 0; round < 200; round++) {
    const order = dealByFame(ranked);
    assert.equal(new Set(order).size, ranked.length);
    order.forEach((rank, i) => assert.ok(rank < 40 + i * 5, `${i}번째에 ${rank}위가 나왔다`));
  }
  const last = dealByFame(ranked, () => 0.999999);
  assert.ok(last[30] > 150, "뒤로 가도 폭이 넓어지지 않는다");
});

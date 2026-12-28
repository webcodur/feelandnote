import assert from "node:assert/strict";
import test from "node:test";
import { buildPuzzleFromPool, type PuzzlePool } from "./engine";

test("어느 인물도 함께 나온 다른 묶음의 조건에 맞지 않는다", () => {
  const count = 8;
  const members = Array.from({ length: count }, (_, g) =>
    Array.from({ length: 4 }, (_, i) => ({ id: `${g}-${i}`, name: "", avatarUrl: null, groupIndex: -1 })));
  const eligibleIds = members.map((group) => group.map((member) => member.id));
  // 0번 묶음의 한 명은 1번 조건에도 맞는다
  eligibleIds[1].push("0-2");
  const pool: PuzzlePool = {
    groups: members.map((_, g) => ({ label: String(g), difficulty: g % 4, axis: "faction", axisValue: String(g) })),
    members,
    eligibleIds,
  };

  for (let day = 1; day <= 300; day++) {
    const puzzle = buildPuzzleFromPool(pool, `day-${day}`);
    assert.ok(puzzle);
    const labels = puzzle.groups.map((group) => group.label);
    assert.ok(!(labels.includes("0") && labels.includes("1")), `${day}일째에 답이 둘이다`);
  }
});

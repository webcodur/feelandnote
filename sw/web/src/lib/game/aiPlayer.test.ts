import assert from "node:assert/strict";
import { test } from "node:test";
import { planAiRound } from "./aiPlayer";
import type { BattleCard, Command } from "./types";
import { DOMAINS } from "./types";

const card = (id: string, assault: number, stratagem: number, govern: number): BattleCard => {
  const by = { strategic: assault, social: assault, political: stratagem, tech: stratagem, economic: govern, cultural: govern };
  return {
    id, nickname: id, profession: "", title: "", nationality: "", avatarUrl: null, portraitUrl: null, quotes: "", gender: null,
    speechTone: "formal" as BattleCard["speechTone"],
    influence: Object.fromEntries(DOMAINS.map((d) => [d, by[d]])) as BattleCard["influence"],
    ability: { command: 50, martial: 50, intellect: 50, charm: 50 },
  };
};
const nation = { power: 30, morale: 50 };
const side = (hand: BattleCard[], discard: BattleCard[] = []) => ({ hand, discard, nation, captainId: null });
const even = [card("p1", 6, 6, 6), card("p2", 6, 6, 6), card("p3", 6, 6, 6)];

test("쓸 인물이 없으면 출전하지 않는다", () => {
  assert.equal(planAiRound({ ai: side([]), player: side(even), round: 1, difficulty: "normal" }), null);
});

test("손패가 비면 쉬던 인물 하나만 불러내고 인원은 그대로다", () => {
  const plan = planAiRound({ ai: side([], [card("a", 5, 5, 5), card("b", 5, 5, 5)]), player: side(even), round: 6, difficulty: "hard" });
  assert.ok(plan);
  assert.deepEqual(plan.hand.map((c) => c.id), [plan.cardId]);
  assert.equal(plan.discard.length, 1);
  assert.notEqual(plan.discard[0].id, plan.cardId);
});

test("출전 인물이 알려져도 한 명령만 고집하지 않는다", () => {
  const counts: Record<Command, number> = { assault: 0, stratagem: 0, govern: 0 };
  const hand = [card("a", 8, 7, 7), card("c", 7, 7, 7), card("d", 7, 7, 7)];
  for (let i = 0; i < 200; i++) {
    const plan = planAiRound({ ai: side(hand, [card("b", 5, 5, 5)]), player: side(even), round: 3, mandateCommand: "assault", difficulty: "hard" });
    assert.ok(plan);
    counts[plan.command] += 1;
  }
  assert.ok(Math.max(...Object.values(counts)) < 170, JSON.stringify(counts));
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { planAiRound } from "./aiPlayer";
import { openSideOf } from "./openInfo";
import type { OpenSide } from "./openInfo";
import type { BattleCard, Command, RoundRecord } from "./types";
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
const open = (hand: BattleCard[]): OpenSide => ({
  nation, captainId: null,
  slots: hand.map((c) => ({ card: c, candidates: [], resting: false, played: false })),
});
const even = [card("p1", 6, 6, 6), card("p2", 6, 6, 6), card("p3", 6, 6, 6)];

test("쓸 인물이 없으면 출전하지 않는다", () => {
  assert.equal(planAiRound({ ai: side([]), player: open(even), playerMoves: [], round: 1, difficulty: "normal" }), null);
});

test("손패가 비면 쉬던 인물 하나만 불러내고 인원은 그대로다", () => {
  const plan = planAiRound({ ai: side([], [card("a", 5, 5, 5), card("b", 5, 5, 5)]), player: open(even), playerMoves: [], round: 6, difficulty: "hard" });
  assert.ok(plan);
  assert.deepEqual(plan.hand.map((c) => c.id), [plan.cardId]);
  assert.equal(plan.discard.length, 1);
  assert.notEqual(plan.discard[0].id, plan.cardId);
});

test("출전 인물이 알려져도 한 명령만 고집하지 않는다", () => {
  const counts: Record<Command, number> = { assault: 0, stratagem: 0, govern: 0 };
  const hand = [card("a", 8, 7, 7), card("c", 7, 7, 7), card("d", 7, 7, 7)];
  for (let i = 0; i < 200; i++) {
    const plan = planAiRound({ ai: side(hand, [card("b", 5, 5, 5)]), player: open(even), playerMoves: [], round: 3, mandateCommand: "assault", difficulty: "hard" });
    assert.ok(plan);
    counts[plan.command] += 1;
  }
  assert.ok(Math.max(...Object.values(counts)) < 170, JSON.stringify(counts));
});

const pool = Array.from({ length: 6 }, (_, i) => card(`c${i}`, i + 1, 6 - i, 4));
// 보통: 첫 묶음은 플레이어가 먼저, 둘째 묶음은 AI가 먼저 뽑는다
const table = (secondPick: BattleCard, playedId?: string) => ({
  difficulty: "normal" as const,
  draft: { pool, playerPicks: [pool[0], secondPick], aiPicks: [pool[1], pool[3]], currentPicker: "done" as const, round: 5 },
  roundRecords: playedId ? [{ player: { cardId: playedId }, ai: { cardId: pool[3].id } } as RoundRecord] : [],
  playerNation: nation, aiNation: nation, playerDiscard: [], aiDiscard: [],
  playerCaptainId: secondPick.id, aiCaptainId: pool[1].id,
});

test("AI에게 넘기는 정보는 플레이어가 몰래 뽑은 인물과 주장에 따라 달라지지 않는다", () => {
  assert.deepEqual(openSideOf(table(pool[4]), "player"), openSideOf(table(pool[5]), "player"));
  const [first, second] = openSideOf(table(pool[4]), "player").slots;
  assert.equal(first.card?.id, "c0");
  assert.equal(second.card, null);
  assert.deepEqual(second.candidates.map((c) => c.id), ["c4", "c5"]);
});

test("출전하거나 첩보에 걸린 인물과 주장만 드러난다", () => {
  const played = openSideOf(table(pool[4], "c4"), "player");
  assert.equal(played.slots[1].card?.id, "c4");
  assert.equal(played.captainId, "c4");
  assert.equal(openSideOf(table(pool[4]), "ai").slots[0].card, null);
  assert.equal(openSideOf(table(pool[4]), "ai", "c1").slots[0].card?.id, "c1");
});

test("어려움은 늘 같은 군령을 내는 버릇을 받아친다", () => {
  const playerMoves = Array.from({ length: 8 }, () => ({ command: "stratagem" as const, rivalCard: even[0] }));
  let beaten = 0;
  for (let i = 0; i < 60; i++) {
    const plan = planAiRound({ ai: side(even), player: open(even), playerMoves, round: 9, difficulty: "hard" });
    if (plan?.command === "govern") beaten += 1;
  }
  assert.ok(beaten > 40, String(beaten));
});

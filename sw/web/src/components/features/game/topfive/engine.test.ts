import assert from "node:assert/strict";
import test from "node:test";
import { evaluate } from "./engine";
import type { TopFivePuzzle } from "./types";

const scores = [90, 80, 80, 70, 60, 60, 50];
const puzzle: TopFivePuzzle = {
  dateKey: "2027-01-01",
  categoryType: "profession_influence",
  categoryLabel: "",
  categoryLabelEn: "",
  candidates: scores.map((score, i) => ({
    id: `c${i + 1}`,
    label: `c${i + 1}`,
    rank: i + 1,
    isAnswer: i < 5,
    tieFrom: scores.indexOf(score) + 1,
    tieTo: scores.lastIndexOf(score) + 1,
  })),
};
const scoreOf = (ids: string[]) =>
  evaluate(ids.map((candidateId, slotIndex) => ({ slotIndex, candidateId })), puzzle).score;

test("점수가 같은 인물은 순서를 바꾸거나 6위로 밀려도 정답이다", () => {
  assert.equal(scoreOf(["c1", "c2", "c3", "c4", "c5"]), 100);
  assert.equal(scoreOf(["c1", "c3", "c2", "c4", "c6"]), 100);
});

test("점수가 다르면 순위가 틀린 인물은 절반, 밖의 인물은 0점이다", () => {
  assert.equal(scoreOf(["c2", "c1", "c3", "c4", "c7"]), 60);
});

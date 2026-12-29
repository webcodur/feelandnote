/*
  파일명: lib/game/aiPlayer.ts
  기능: 패권 AI
  책임: 라운드가 열릴 때 출전 인물과 명령을 정한다. 출전 인물은 첩보로 플레이어에게 공개되므로,
        인물이 알려져도 명령이 읽히지 않는 비율을 계산해 그 비율대로 명령을 섞는다.
*/

import type { BattleCard, Command, Difficulty, NationState } from "./types";
import { COMMANDS } from "./types";
import { calcAptitude, calcDuelChance, executeRound, getCounterResult } from "./gameEngine";

interface AiSideView {
  hand: BattleCard[];
  discard: BattleCard[];
  nation: NationState;
  captainId: string | null;
}

interface AiRoundParams {
  ai: AiSideView;
  player: AiSideView;
  round: number;
  mandateCommand?: Command;
  difficulty: Difficulty;
}

interface AiRoundChoice {
  cardId: string;
  command: Command;
  recoverId?: string;
}

interface Option {
  card: BattleCard;
  command: Command;
  recoverId?: string;
}

/**
 * 난이도별 성향.
 * cardSpread: 출전 인물 선택의 들쭉날쭉함. 0에 가까우면 늘 최선의 인물을 고른다.
 * slip: 계산을 건너뛰고 아무 명령이나 내는 확률. 특정 명령을 편애하게 하면 그 명령을 이기는 수만 내는 필승법이 생긴다.
 */
const AI_PROFILE: Record<Difficulty, { cardSpread: number; slip: number }> = {
  normal: { cardSpread: 1.2, slip: 0.06 },
  hard: { cardSpread: 0.8, slip: 0 },
};

/** 승패가 갈린 결과의 가치. 다른 계산을 짓누르지 않으면서 결정타를 우선한다 */
const TERMINAL_VALUE = 60;
const MORALE_DANGER = 12;
/** 손패가 비면 다음 라운드를 무작위로 치르므로 한 장 한 장을 아낀다 */
const HAND_VALUE = 4.5;
const EMPTY_HAND_LOSS = 8;
const MIX_ITERATIONS = 240;

function optionsOf(side: AiSideView): Option[] {
  const recoverId = aiSelectRecovery(side.discard);
  return side.hand.flatMap((card) => COMMANDS.map((command) => ({
    card, command, recoverId: command === "govern" ? recoverId : undefined,
  })));
}

/** 한 진영의 가치: 국력 + 민심(반란 위험 감안) + 손패 여유 + 주장 오라 */
function sideValue(nation: NationState, hand: BattleCard[], captainId: string | null, nextRound: number): number {
  const danger = nation.morale <= 0
    ? nextRound + 5
    : Math.max(0, MORALE_DANGER - nation.morale) * 0.45;
  const aura = captainId && hand.some((c) => c.id === captainId) ? 1.5 : 0;
  return nation.power + nation.morale * 0.22 - danger + hand.length * HAND_VALUE - (hand.length === 0 ? EMPTY_HAND_LOSS : 0) + aura;
}

/** 양측 수가 부딪친 결과를 AI 쪽 이득으로 매긴다 */
function payoff(params: AiRoundParams, mine: Option, theirs: Option): number {
  const { ai, player, round, mandateCommand } = params;
  const settle = (duelWinner?: "player" | "ai") => {
    const r = executeRound({
      round, mandateCommand, duelWinner,
      playerCard: theirs.card, playerCommand: theirs.command, playerRecoverId: theirs.recoverId,
      aiCard: mine.card, aiCommand: mine.command, aiRecoverId: mine.recoverId,
      playerNation: player.nation, aiNation: ai.nation,
      playerHand: player.hand, aiHand: ai.hand,
      playerDiscard: player.discard, aiDiscard: ai.discard,
      playerCaptainId: player.captainId, aiCaptainId: ai.captainId,
    });
    const aiDown = r.newAiNation.power <= 0;
    const playerDown = r.newPlayerNation.power <= 0;
    if (aiDown || playerDown) return aiDown === playerDown ? 0 : aiDown ? -TERMINAL_VALUE : TERMINAL_VALUE;
    return sideValue(r.newAiNation, r.newAiHand, ai.captainId, round + 1)
      - sideValue(r.newPlayerNation, r.newPlayerHand, player.captainId, round + 1);
  };
  if (getCounterResult(theirs.command, mine.command) !== "draw") return settle();
  const duel = calcDuelChance(theirs.card, theirs.command, player, mine.card, mine.command, ai);
  return (1 - duel) * settle() + duel * (settle("player") + settle("ai")) / 2;
}

/** 상대가 최선으로 맞서도 손해가 가장 작은 명령 비율 (후회 매칭) */
function balancedMix(matrix: number[][]): { mix: number[]; value: number } {
  const rows = matrix.length;
  const cols = matrix[0].length;
  const rowRegret = new Array<number>(rows).fill(0);
  const colRegret = new Array<number>(cols).fill(0);
  const rowSum = new Array<number>(rows).fill(0);
  const colSum = new Array<number>(cols).fill(0);
  const strategy = (regret: number[]) => {
    const total = regret.reduce((sum, r) => sum + r, 0);
    return total > 0 ? regret.map((r) => r / total) : regret.map(() => 1 / regret.length);
  };
  for (let t = 0; t < MIX_ITERATIONS; t++) {
    const p = strategy(rowRegret);
    const q = strategy(colRegret);
    const rowValue = matrix.map((line) => line.reduce((sum, v, j) => sum + v * q[j], 0));
    const colValue = q.map((_, j) => matrix.reduce((sum, line, i) => sum + line[j] * p[i], 0));
    const value = rowValue.reduce((sum, v, i) => sum + v * p[i], 0);
    for (let i = 0; i < rows; i++) {
      rowRegret[i] = Math.max(0, rowRegret[i] + rowValue[i] - value);
      rowSum[i] += p[i] * (t + 1);
    }
    for (let j = 0; j < cols; j++) {
      colRegret[j] = Math.max(0, colRegret[j] + value - colValue[j]);
      colSum[j] += q[j] * (t + 1);
    }
  }
  const normalize = (sums: number[]) => {
    const total = sums.reduce((sum, v) => sum + v, 0);
    return sums.map((v) => v / total);
  };
  const mix = normalize(rowSum);
  const answer = normalize(colSum);
  const value = matrix.reduce((sum, line, i) => sum + mix[i] * line.reduce((s, v, j) => s + v * answer[j], 0), 0);
  return { mix, value };
}

function pickWeighted(weights: number[]): number {
  let roll = Math.random() * weights.reduce((sum, w) => sum + w, 0);
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i];
    if (roll < 0) return i;
  }
  return weights.length - 1;
}

/** 손패에서 출전 인물과 명령을 고른다 */
function aiSelectRound(params: AiRoundParams): AiRoundChoice {
  const { ai, player, difficulty } = params;
  const profile = AI_PROFILE[difficulty];
  // 플레이어 손패가 비면 쉬던 인물 가운데 누가 나올지 모르므로 모두를 후보로 본다
  const answers = optionsOf(player.hand.length > 0 ? player : { ...player, hand: player.discard, discard: [] });

  const plans = ai.hand.map((card) => {
    const options = optionsOf(ai).filter((o) => o.card.id === card.id);
    return { options, ...balancedMix(options.map((o) => answers.map((a) => payoff(params, o, a)))) };
  });
  const best = Math.max(...plans.map((p) => p.value));
  const plan = plans[pickWeighted(plans.map((p) => Math.exp((p.value - best) / profile.cardSpread)))];

  const option = Math.random() < profile.slip
    ? plan.options[Math.floor(Math.random() * plan.options.length)]
    : plan.options[pickWeighted(plan.mix)];
  return { cardId: option.card.id, command: option.command, recoverId: option.recoverId };
}

export interface AiPlan extends AiRoundChoice {
  /** 징집까지 반영한 AI 손패·버린패 */
  hand: BattleCard[];
  discard: BattleCard[];
}

/**
 * 라운드가 열릴 때 AI의 출전을 정한다. 인물은 첩보로 공개되고 명령은 숨는다.
 * 손패가 비면 플레이어의 「한 턴 쉬기」와 똑같이 쉬던 인물과 명령을 무작위로 정한다.
 */
export function planAiRound(params: AiRoundParams): AiPlan | null {
  const { hand, discard } = params.ai;
  if (hand.length > 0) return { ...aiSelectRound(params), hand, discard };
  if (discard.length === 0) return null;
  const conscript = discard[Math.floor(Math.random() * discard.length)];
  return {
    cardId: conscript.id,
    command: COMMANDS[Math.floor(Math.random() * COMMANDS.length)],
    hand: [conscript],
    discard: discard.filter((c) => c.id !== conscript.id),
  };
}

/**
 * AI 주장 선택: 종합 적성이 중간인 카드를 선택한다.
 * 최강 카드보다 중간 카드를 주장으로 두면 오라(+15%)가 더 효율적이다.
 */
export function aiSelectCaptain(hand: BattleCard[]): string {
  if (hand.length <= 1) return hand[0].id;

  const scored = hand.map(card => {
    let total = 0;
    for (const cmd of COMMANDS) total += calcAptitude(card, cmd);
    return { id: card.id, total };
  }).sort((a, b) => b.total - a.total);

  // 중간 순위 카드 선택 (2~3번째), 약간의 랜덤성
  const midIdx = Math.min(1 + Math.floor(Math.random() * 2), scored.length - 1);
  return scored[midIdx].id;
}

/** AI 내정 시 회수할 카드 선택: 종합 적성 최고 */
function aiSelectRecovery(discard: BattleCard[]): string | undefined {
  if (discard.length === 0) return undefined;

  let bestCard = discard[0];
  let bestScore = -Infinity;

  for (const card of discard) {
    let score = 0;
    for (const cmd of COMMANDS) {
      score += calcAptitude(card, cmd);
    }
    if (score > bestScore) {
      bestScore = score;
      bestCard = card;
    }
  }

  return bestCard.id;
}

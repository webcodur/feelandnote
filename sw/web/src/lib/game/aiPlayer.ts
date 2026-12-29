/*
  파일명: lib/game/aiPlayer.ts
  기능: 패권 AI
  책임: 라운드가 열릴 때 출전 인물과 명령을 정한다. 플레이어에 대해서는 openInfo가 추려 준 공개 정보만 받는다.
        숨은 인물은 가능한 패를 모두 놓고 계산하고, 지난 군령에서 버릇을 읽고, 자기 명령은 읽히지 않게 섞는다.
*/

import type { BattleCard, Command, Difficulty, NationState } from "./types";
import { COMMANDS } from "./types";
import { calcAptitude, calcDuelChance, executeRound, getCounterResult } from "./gameEngine";
import type { OpenSide, PastMove } from "./openInfo";

interface OwnSide {
  hand: BattleCard[];
  discard: BattleCard[];
  nation: NationState;
  captainId: string | null;
}

interface AiRoundParams {
  ai: OwnSide;
  player: OpenSide;
  playerMoves: PastMove[];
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
 * habitTrust: 지난 군령에서 읽은 버릇을 믿는 한도. 0이면 버릇을 보지 않는다.
 * slip: 계산을 건너뛰고 아무 명령이나 내는 확률. 특정 명령을 편애하게 하면 그 명령을 이기는 수만 내는 필승법이 생긴다.
 */
const AI_PROFILE: Record<Difficulty, { cardSpread: number; habitTrust: number; slip: number }> = {
  normal: { cardSpread: 1.2, habitTrust: 0, slip: 0.06 },
  hard: { cardSpread: 0.8, habitTrust: 0.6, slip: 0 },
};

/** 승패가 갈린 결과의 가치. 다른 계산을 짓누르지 않으면서 결정타를 우선한다 */
const TERMINAL_VALUE = 60;
const MORALE_DANGER = 12;
/** 손패가 비면 다음 라운드를 무작위로 치르므로 한 장 한 장을 아낀다 */
const HAND_VALUE = 4.5;
const EMPTY_HAND_LOSS = 8;
const MIX_ITERATIONS = 240;

/** 버릇을 믿기 전에 「버릇이 없다」고 보는 정도 */
const NO_HABIT_PRIOR = 0.4;
/** 숨은 인물을 짐작할 때, 적성이 높은 후보를 뽑았을 거라고 보는 정도 */
const PICK_BIAS = 0.15;

const totalAptitude = (card: BattleCard) => COMMANDS.reduce((sum, cmd) => sum + calcAptitude(card, cmd), 0);
const strongest = (cards: BattleCard[]): BattleCard | undefined =>
  cards.reduce<BattleCard | undefined>((best, c) => (!best || totalAptitude(c) > totalAptitude(best) ? c : best), undefined);

/** 한 인물로 낼 수 있는 수. 내정은 누구를 복귀시킬지까지 나눈다 */
function optionsOf(card: BattleCard, recoverIds: string[]): Option[] {
  return COMMANDS.flatMap((command): Option[] => command === "govern" && recoverIds.length > 0
    ? recoverIds.map((recoverId) => ({ card, command, recoverId }))
    : [{ card, command }]);
}

// ─── 숨은 패 짐작 ───

/** 플레이어가 들고 있을 수 있는 패 하나 */
interface PossibleHand {
  hand: BattleCard[];
  chance: number;
}

function possibleHands(player: OpenSide): PossibleHand[] {
  let hands: PossibleHand[] = [{ hand: [], chance: 1 }];
  for (const slot of player.slots) {
    if (slot.resting) continue;
    const cards = slot.card ? [slot.card] : slot.candidates;
    const weights = cards.map((c) => Math.exp(totalAptitude(c) * PICK_BIAS));
    const total = weights.reduce((sum, w) => sum + w, 0);
    hands = hands.flatMap(({ hand, chance }) => cards.map((c, i) => ({
      hand: [...hand, c], chance: chance * weights[i] / total,
    })));
  }
  return hands;
}

const restingOf = (side: OpenSide) => side.slots.flatMap((s) => (s.resting && s.card ? [s.card] : []));

/** 그 인물이 나왔을 때 플레이어 쪽 상황. 주장이 드러나지 않았으면 아직 출전하지 않은 인물 가운데 하나로 본다 */
function guessPlayerSides(player: OpenSide, card: BattleCard): { side: OwnSide; chance: number }[] {
  const active = player.slots.filter((s) => !s.resting);
  const seats = active.map((s) => ({
    card: s.card ?? s.candidates.find((c) => c.id === card.id) ?? s.candidates[0],
    played: s.played,
  }));
  const base = { hand: seats.map((s) => s.card), discard: restingOf(player), nation: player.nation };
  if (player.captainId) return [{ side: { ...base, captainId: player.captainId }, chance: 1 }];
  const captains = seats.filter((s) => !s.played).map((s) => s.card.id);
  const other = captains.find((id) => id !== card.id) ?? null;
  if (!captains.includes(card.id)) return [{ side: { ...base, captainId: other }, chance: 1 }];
  const own = { side: { ...base, captainId: card.id }, chance: 1 / captains.length };
  return other ? [own, { side: { ...base, captainId: other }, chance: 1 - own.chance }] : [own];
}

// ─── 버릇 읽기 ───

/** COMMANDS는 앞의 명령을 바로 뒤 명령이 이기는 순서다. 기준 명령에서 몇 칸 떨어진 수를 내는지로 버릇을 잡는다 */
const HABIT_ANCHORS: ((move: { mandateCommand?: Command; rivalCard: BattleCard }) => Command)[] = [
  () => COMMANDS[0],
  (m) => m.mandateCommand ?? COMMANDS[0],
  (m) => COMMANDS.reduce((a, b) => (calcAptitude(m.rivalCard, b) > calcAptitude(m.rivalCard, a) ? b : a)),
];

/**
 * 「늘 같은 군령」「천명을 기준으로 고르기」「첩보 인물의 특기를 기준으로 고르기」 가운데 지난 수를 잘 맞힌 쪽을 믿는다.
 * trust는 버릇이 있다고 볼 근거의 크기다.
 */
function readHabit(moves: PastMove[], mandateCommand: Command | undefined, rivalCard: BattleCard): { chances: number[]; trust: number } {
  const n = COMMANDS.length;
  const models = HABIT_ANCHORS.map((anchor) => {
    const counts = new Array<number>(n).fill(1);
    let fit = 1;
    for (const move of moves) {
      const step = (COMMANDS.indexOf(move.command) - COMMANDS.indexOf(anchor(move)) + n) % n;
      fit *= n * counts[step] / counts.reduce((sum, c) => sum + c, 0);
      counts[step] += 1;
    }
    const total = counts.reduce((sum, c) => sum + c, 0);
    const base = COMMANDS.indexOf(anchor({ mandateCommand, rivalCard }));
    return { fit, chances: COMMANDS.map((_, i) => counts[(i - base + n) % n] / total) };
  });
  const prior = (1 - NO_HABIT_PRIOR) / models.length;
  const evidence = models.reduce((sum, m) => sum + m.fit * prior, 0);
  return {
    chances: COMMANDS.map((_, i) => models.reduce((sum, m) => sum + m.fit * prior * m.chances[i], 0) / evidence),
    trust: evidence / (evidence + NO_HABIT_PRIOR),
  };
}

// ─── 수 계산 ───

/** 한 진영의 가치: 국력 + 민심(반란 위험 감안) + 손패 여유 + 주장 오라 */
function sideValue(nation: NationState, hand: BattleCard[], captainId: string | null, nextRound: number): number {
  const danger = nation.morale <= 0
    ? nextRound + 5
    : Math.max(0, MORALE_DANGER - nation.morale) * 0.45;
  const aura = captainId && hand.some((c) => c.id === captainId) ? 1.5 : 0;
  return nation.power + nation.morale * 0.22 - danger + hand.length * HAND_VALUE - (hand.length === 0 ? EMPTY_HAND_LOSS : 0) + aura;
}

/** 양측 수가 부딪친 결과를 AI 쪽 이득으로 매긴다 */
function payoff(params: AiRoundParams, player: OwnSide, mine: Option, theirs: Option): number {
  const { ai, round, mandateCommand } = params;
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

/** 가능한 패 하나에서 플레이어가 낼 수 있는 수. columns는 이득표의 열 번호다 */
interface Scenario {
  chance: number;
  columns: number[];
  /** 버릇대로라면 각 수를 낼 확률 */
  habit: number[];
}

const sum = (values: number[]) => values.reduce((total, v) => total + v, 0);
const normalize = (values: number[]) => {
  const total = sum(values);
  return values.map((v) => (total > 0 ? v / total : 1 / values.length));
};

/**
 * 플레이어가 자기 패에 맞춰 최선으로 맞서도 손해가 가장 작은 명령 비율 (후회 매칭).
 * trust만큼은 플레이어가 버릇대로 낸다고 본다.
 */
function balancedMix(matrix: number[][], scenarios: Scenario[], trust: number): { mix: number[]; value: number } {
  const rowRegret = matrix.map(() => 0);
  const rowSum = matrix.map(() => 0);
  const replies = scenarios.map((s) => ({ ...s, regret: s.columns.map(() => 0), sum: s.columns.map(() => 0) }));
  /** 플레이어의 대응을 이득표 열마다의 확률로 합친다 */
  const spread = (strategies: number[][]) => {
    const total = matrix[0].map(() => 0);
    replies.forEach((r, w) => r.columns.forEach((col, k) => {
      total[col] += r.chance * (trust * r.habit[k] + (1 - trust) * strategies[w][k]);
    }));
    return total;
  };
  const against = (columnChances: number[]) => matrix.map((line) => line.reduce((total, v, j) => total + v * columnChances[j], 0));

  for (let t = 1; t <= MIX_ITERATIONS; t++) {
    const mix = normalize(rowRegret);
    const strategies = replies.map((r) => normalize(r.regret));
    const rowValue = against(spread(strategies));
    const value = rowValue.reduce((total, v, i) => total + v * mix[i], 0);
    const columnValue = matrix[0].map((_, j) => matrix.reduce((total, line, i) => total + line[j] * mix[i], 0));
    matrix.forEach((_, i) => {
      rowRegret[i] = Math.max(0, rowRegret[i] + rowValue[i] - value);
      rowSum[i] += mix[i] * t;
    });
    replies.forEach((r, w) => {
      const expected = r.columns.reduce((total, col, k) => total + columnValue[col] * strategies[w][k], 0);
      r.columns.forEach((col, k) => {
        r.regret[k] = Math.max(0, r.regret[k] + expected - columnValue[col]);
        r.sum[k] += strategies[w][k] * t;
      });
    });
  }
  const mix = normalize(rowSum);
  const value = against(spread(replies.map((r) => normalize(r.sum)))).reduce((total, v, i) => total + v * mix[i], 0);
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
  const { ai, player, playerMoves, mandateCommand, difficulty } = params;
  const profile = AI_PROFILE[difficulty];

  // 플레이어 손패가 비면 쉬던 인물과 명령이 무작위로 정해지므로, 맞대응이 아니라 고른 확률로 본다
  const playerResting = restingOf(player);
  const conscripting = player.slots.every((s) => s.resting);
  const hands = conscripting
    ? playerResting.map((c) => ({ hand: [c], chance: 1 / playerResting.length }))
    : possibleHands(player);
  const comeback = strongest(playerResting)?.id;
  const cards = [...new Map(hands.flatMap((h) => h.hand).map((c) => [c.id, c])).values()];
  const answers = cards.flatMap((c) => optionsOf(c, comeback && !conscripting ? [comeback] : []));
  const sides = new Map(cards.map((c) => [c.id, conscripting
    ? [{ side: { hand: [c], discard: playerResting.filter((r) => r.id !== c.id), nation: player.nation, captainId: player.captainId }, chance: 1 }]
    : guessPlayerSides(player, c)]));

  const captainResting = ai.discard.find((c) => c.id === ai.captainId);
  const recoverIds = [...new Set([strongest(ai.discard)?.id, captainResting?.id].filter((id) => id !== undefined))];

  const plans = ai.hand.map((card) => {
    const options = optionsOf(card, recoverIds);
    const matrix = options.map((mine) => answers.map((theirs) =>
      sum((sides.get(theirs.card.id) ?? []).map((g) => g.chance * payoff(params, g.side, mine, theirs)))));
    const habit = readHabit(playerMoves, mandateCommand, card);
    const scenarios = hands.map(({ hand, chance }): Scenario => {
      const columns = answers.flatMap((a, i) => (hand.some((c) => c.id === a.card.id) ? [i] : []));
      return {
        chance, columns,
        habit: columns.map((i) => {
          if (conscripting) return 1 / columns.length;
          const { command } = answers[i];
          const ace = hand.reduce((a, b) => (calcAptitude(b, command) > calcAptitude(a, command) ? b : a));
          return ace.id === answers[i].card.id ? habit.chances[COMMANDS.indexOf(command)] : 0;
        }),
      };
    });
    return { options, ...balancedMix(matrix, scenarios, conscripting ? 1 : habit.trust * profile.habitTrust) };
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

  const scored = [...hand].sort((a, b) => totalAptitude(b) - totalAptitude(a));

  // 중간 순위 카드 선택 (2~3번째), 약간의 랜덤성
  const midIdx = Math.min(1 + Math.floor(Math.random() * 2), scored.length - 1);
  return scored[midIdx].id;
}

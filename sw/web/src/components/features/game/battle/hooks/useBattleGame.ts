/*
  파일명: components/features/game/battle/hooks/useBattleGame.ts
  기능: 패권 v6 게임 상태 관리
  책임: draft→battle→result 동시 행동 게임 플로우를 관리한다.
*/
"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import type { BattleCard, GameState, Command, DraftState, Mandate, RoundAction, Difficulty } from "@/lib/game/types";
import { INITIAL_POWER, INITIAL_MORALE, MANDATE_POOL, MANDATE_BONUS, COMMANDS } from "@/lib/game/types";
import { executeRound, calcAptitudeWithCaptain, calcDuelChance, applyCounter, getCounterResult } from "@/lib/game/gameEngine";
import { planAiRound, aiSelectCaptain } from "@/lib/game/aiPlayer";
import { buildDraftPool, aiDraftPick } from "@/lib/game/deckBuilder";
import { getCelebCards, loadCardDialogues } from "@/actions/game/getCelebCards";

const DRAFT_ROUNDS = 10; // 5장씩 = 10 픽 (5장 폐기)
const DRAFT_REVEAL = 3;  // 드래프트에서 한 번에 공개되는 카드 수

/** 천명 순서 셔플 (중복 허용하되 연속 동일 방지) */
function shuffleMandates(): Mandate[] {
  const result: Mandate[] = [];
  const pool = [...MANDATE_POOL];
  for (let i = 0; i < 8; i++) {
    const filtered = result.length > 0
      ? pool.filter((m) => m.command !== result[result.length - 1].command)
      : pool;
    const pick = filtered[Math.floor(Math.random() * filtered.length)];
    result.push(pick);
  }
  return result;
}

const emptyDraft: DraftState = {
  pool: [],
  playerPicks: [],
  aiPicks: [],
  currentPicker: "player",
  round: 1,
};

const initialState: GameState = {
  phase: "idle",
  difficulty: "normal",
  draft: emptyDraft,
  playerHand: [],
  aiHand: [],
  playerDiscard: [],
  aiDiscard: [],
  playerNation: { power: INITIAL_POWER, morale: INITIAL_MORALE },
  aiNation: { power: INITIAL_POWER, morale: INITIAL_MORALE },
  currentRound: 1,
  battleSubPhase: "selecting",
  roundRecords: [],
  aiPlan: null,
  pendingRound: null,
  mandates: [],
  mandateIndex: 0,
  playerCaptainId: null,
  aiCaptainId: null,
};

const getCurrentMandate = (s: GameState) =>
  s.mandates.length > 0 ? s.mandates[s.mandateIndex % s.mandates.length] : null;

/** 라운드를 연다 — AI가 먼저 출전을 정하고, 플레이어는 첩보로 그 인물만 안다 */
function openRound(s: GameState): GameState {
  const plan = planAiRound({
    ai: { hand: s.aiHand, discard: s.aiDiscard, nation: s.aiNation, captainId: s.aiCaptainId },
    player: { hand: s.playerHand, discard: s.playerDiscard, nation: s.playerNation, captainId: s.playerCaptainId },
    round: s.currentRound,
    mandateCommand: getCurrentMandate(s)?.command,
    difficulty: s.difficulty,
  });
  if (!plan) return { ...s, phase: "result" };
  return {
    ...s,
    battleSubPhase: "selecting",
    pendingRound: null,
    aiHand: plan.hand,
    aiDiscard: plan.discard,
    aiPlan: { cardId: plan.cardId, command: plan.command, recoverId: plan.recoverId },
  };
}

/** 한 진영의 출전 기록. 적성에 주장·천명 보정을 반영한다 */
function buildAction(card: BattleCard, command: Command, recoverId: string | undefined, hand: BattleCard[], captainId: string | null, mandate: Mandate | null): RoundAction {
  const captainInHand = !!captainId && hand.some((c) => c.id === captainId);
  const mandateBonus = mandate?.command === command;
  const aptitude = calcAptitudeWithCaptain(card, command, captainId, captainInHand) * (mandateBonus ? MANDATE_BONUS : 1);
  return { cardId: card.id, command, recoverId, card, aptitude, mandateBonus, effectiveAptitude: 0 };
}

/** 양측 출전을 맞붙여 충돌 단계로 넘긴다 */
function clash(s: GameState, card: BattleCard, command: Command, recoverId?: string): GameState {
  const aiCard = s.aiHand.find((c) => c.id === s.aiPlan?.cardId);
  if (!s.aiPlan || !aiCard) return { ...s, phase: "result" };
  const mandate = getCurrentMandate(s);
  const playerAction = buildAction(card, command, recoverId, s.playerHand, s.playerCaptainId, mandate);
  const aiAction = buildAction(aiCard, s.aiPlan.command, s.aiPlan.recoverId, s.aiHand, s.aiCaptainId, mandate);
  const { myMul, oppMul } = applyCounter(getCounterResult(command, aiAction.command), playerAction.aptitude, aiAction.aptitude);
  return {
    ...s,
    battleSubPhase: "clashing",
    pendingRound: {
      playerAction: { ...playerAction, effectiveAptitude: playerAction.aptitude * myMul },
      aiAction: { ...aiAction, effectiveAptitude: aiAction.aptitude * oppMul },
    },
  };
}

/**
 * 드래프트 픽 순서 결정 (배치별 선공 교대)
 * normal: 배치 0(라운드1,2)은 player 선공
 * hard:   배치 0(라운드1,2)은 AI 선공
 */
function getPickerForRound(round: number, difficulty: Difficulty = "normal"): "player" | "ai" {
  const batchIndex = Math.floor((round - 1) / 2);
  const isFirstInBatch = round % 2 === 1;
  const playerFirst = difficulty === "hard"
    ? batchIndex % 2 !== 0   // hard: AI가 첫 배치 선공
    : batchIndex % 2 === 0;  // normal: 플레이어 첫 배치 선공
  if (playerFirst) return isFirstInBatch ? "player" : "ai";
  return isFirstInBatch ? "ai" : "player";
}

/** 현재 배치(3장 묶음)의 시작/끝 인덱스. 배치마다 2픽 + 1폐기. */
function getDraftBatch(round: number, poolSize: number): { start: number; end: number } {
  const batchIndex = Math.floor((round - 1) / 2);
  const start = batchIndex * DRAFT_REVEAL;
  const end = Math.min(start + DRAFT_REVEAL, poolSize);
  return { start, end };
}

// 최소 체류 시간 (더블클릭으로 단계를 건너뛰는 것 방지)
const MIN_PHASE_MS = 800;

export function useBattleGame() {
  const [state, setState] = useState<GameState>(initialState);
  const [allCards, setAllCards] = useState<BattleCard[]>([]);
  const stateRef = useRef(state);

  useEffect(() => { stateRef.current = state; }, [state]);

  // ─── 게임 시작 ───
  const startGame = useCallback(async (difficulty: Difficulty = "normal") => {
    setState((s) => ({ ...s, phase: "loading" }));

    let cards = allCards;
    if (cards.length === 0) {
      cards = await getCelebCards();
      setAllCards(cards);
    }

    if (cards.length < 15) {
      setState(initialState);
      return;
    }

    const pool = buildDraftPool(cards);

    // 드래프트 풀(15장)의 대사만 경량 조회
    const poolIds = pool.map((c) => c.id);
    const dialogueMap = await loadCardDialogues(poolIds);
    const poolWithDialogues = pool.map((c) => {
      const dl = dialogueMap.get(c.id);
      return dl ? { ...c, dialogueLines: dl } : c;
    });

    setState({
      ...initialState,
      phase: "draft",
      difficulty,
      draft: {
        pool: poolWithDialogues,
        playerPicks: [],
        aiPicks: [],
        currentPicker: getPickerForRound(1, difficulty),
        round: 1,
      },
    });
  }, [allCards]);

  // ─── 드래프트 픽 (플레이어) ───
  const draftPick = useCallback((cardId: string) => {
    const prev = stateRef.current;
    if (prev.phase !== "draft") return;
    if (prev.draft.currentPicker !== "player") return;

    // 현재 배치(3장)에서만 선택 가능
    const { start, end } = getDraftBatch(prev.draft.round, prev.draft.pool.length);
    const batchCards = prev.draft.pool.slice(start, end);
    const card = batchCards.find((c) => c.id === cardId);
    if (!card) return;

    const pickedIds = new Set([
      ...prev.draft.playerPicks.map((c) => c.id),
      ...prev.draft.aiPicks.map((c) => c.id),
    ]);
    if (pickedIds.has(cardId)) return;

    const newPlayerPicks = [...prev.draft.playerPicks, card];
    const nextRound = prev.draft.round + 1;

    if (nextRound > DRAFT_ROUNDS) {
      setState((s) => ({
        ...s,
        draft: { ...s.draft, playerPicks: newPlayerPicks, round: nextRound, currentPicker: "done" },
      }));
      return;
    }

    setState((s) => ({
      ...s,
      draft: {
        ...s.draft,
        playerPicks: newPlayerPicks,
        round: nextRound,
        currentPicker: getPickerForRound(nextRound, s.difficulty),
      },
    }));
  }, []);

  // ─── 드래프트 AI 턴 ───
  const draftAiTurn = useCallback(() => {
    const prev = stateRef.current;
    if (prev.phase !== "draft") return;
    if (prev.draft.currentPicker !== "ai") return;

    const pickedIds = new Set([
      ...prev.draft.playerPicks.map((c) => c.id),
      ...prev.draft.aiPicks.map((c) => c.id),
    ]);
    // 현재 배치(3장)에서만 선택 가능
    const { start, end } = getDraftBatch(prev.draft.round, prev.draft.pool.length);
    const batchCards = prev.draft.pool.slice(start, end);
    const available = batchCards.filter((c) => !pickedIds.has(c.id));
    if (available.length === 0) return;

    const pick = aiDraftPick(available, prev.draft.aiPicks);
    const newAiPicks = [...prev.draft.aiPicks, pick];
    const nextRound = prev.draft.round + 1;

    if (nextRound > DRAFT_ROUNDS) {
      setState((s) => ({
        ...s,
        draft: { ...s.draft, aiPicks: newAiPicks, round: nextRound, currentPicker: "done" },
      }));
      return;
    }

    setState((s) => ({
      ...s,
      draft: {
        ...s.draft,
        aiPicks: newAiPicks,
        round: nextRound,
        currentPicker: getPickerForRound(nextRound, s.difficulty),
      },
    }));
  }, []);

  // ─── 드래프트 패 다시 섞기 ───
  const reshuffleDraft = useCallback(() => {
    const prev = stateRef.current;
    if (prev.phase !== "draft") return;
    if (prev.draft.playerPicks.length > 0 || prev.draft.aiPicks.length > 0) return;

    const pool = buildDraftPool(allCards);
    setState((s) => ({
      ...s,
      draft: { ...s.draft, pool },
    }));
  }, [allCards]);

  // ─── 자동 드래프트 (남은 픽을 AI 로직으로 자동 완료) ───
  const autoDraft = useCallback(() => {
    const prev = stateRef.current;
    if (prev.phase !== "draft") return;

    const playerPicks = [...prev.draft.playerPicks];
    const aiPicks = [...prev.draft.aiPicks];
    let round = prev.draft.round;

    while (round <= DRAFT_ROUNDS) {
      const pickedIds = new Set([...playerPicks.map((c) => c.id), ...aiPicks.map((c) => c.id)]);
      // 수동 드래프트와 동일하게 현재 배치(3장)에서만 선택
      const { start, end } = getDraftBatch(round, prev.draft.pool.length);
      const batchCards = prev.draft.pool.slice(start, end);
      const available = batchCards.filter((c) => !pickedIds.has(c.id));
      if (available.length === 0) break;

      const picker = getPickerForRound(round, prev.difficulty);
      if (picker === "player") {
        playerPicks.push(aiDraftPick(available, playerPicks));
      } else {
        aiPicks.push(aiDraftPick(available, aiPicks));
      }
      round++;
    }

    setState((s) => ({
      ...s,
      draft: { ...s.draft, playerPicks, aiPicks, round, currentPicker: "done" },
    }));
  }, []);

  // ─── 드래프트 완료 확정 → 주장 선택 전환 ───
  const confirmDraft = useCallback(() => {
    const prev = stateRef.current;
    if (prev.phase !== "draft" || prev.draft.currentPicker !== "done") return;
    setState((s) => ({
      ...s,
      phase: "captain",
      playerHand: s.draft.playerPicks,
      aiHand: s.draft.aiPicks,
    }));
  }, []);

  // ─── 주장 선택 (플레이어) → 배틀 전환 ───
  const selectCaptain = useCallback((cardId: string) => {
    const prev = stateRef.current;
    if (prev.phase !== "captain") return;
    if (!prev.playerHand.some(c => c.id === cardId)) return;

    const aiCaptainId = aiSelectCaptain(prev.aiHand);
    const mandates = shuffleMandates();

    setState(openRound({
      ...prev,
      phase: "battle",
      playerCaptainId: cardId,
      aiCaptainId,
      currentRound: 1,
      mandates,
      mandateIndex: 0,
    }));
  }, []);

  const phaseEnteredAt = useRef(0);

  // ─── 배틀: 동시 행동 라운드 제출 ───
  // → clashing (카드+VS 한방 표시) — 유저 클릭으로 resolving 진행
  const submitRound = useCallback((cardId: string, command: Command, recoverId?: string) => {
    const prev = stateRef.current;
    if (prev.phase !== "battle" || prev.battleSubPhase !== "selecting") return;
    const card = prev.playerHand.find((c) => c.id === cardId);
    if (!card) return;
    phaseEnteredAt.current = Date.now();
    setState(clash(prev, card, command, recoverId));
  }, []);

  // ─── 배틀: 유저 패 소진 시 "한 턴 쉬기" 제출 — 쉬던 인물과 명령을 무작위로 정한다 ───
  const submitRestRound = useCallback(() => {
    const prev = stateRef.current;
    if (prev.phase !== "battle" || prev.battleSubPhase !== "selecting") return;
    if (prev.playerHand.length > 0) return; // 패가 있으면 일반 제출 사용
    if (prev.playerDiscard.length === 0) {
      setState((s) => ({ ...s, phase: "result" }));
      return;
    }
    const conscript = prev.playerDiscard[Math.floor(Math.random() * prev.playerDiscard.length)];
    const command = COMMANDS[Math.floor(Math.random() * COMMANDS.length)];
    phaseEnteredAt.current = Date.now();
    setState(clash({
      ...prev,
      playerHand: [conscript],
      playerDiscard: prev.playerDiscard.filter((c) => c.id !== conscript.id),
    }, conscript, command));
  }, []);

  const duelWinnerRef = useRef<"player" | "ai" | "draw" | null>(null);

  /** 공통 라운드 결산 로직 */
  const resolvePendingRound = useCallback((cur: GameState) => {
    if (!cur.pendingRound) return null;

    const { playerAction: pa, aiAction: aa } = cur.pendingRound;
    const curMandate = getCurrentMandate(cur);

    const result = executeRound({
      round: cur.currentRound,
      playerCard: pa.card,
      playerCommand: pa.command,
      playerRecoverId: pa.recoverId,
      aiCard: aa.card,
      aiCommand: aa.command,
      aiRecoverId: aa.recoverId,
      playerNation: cur.playerNation,
      aiNation: cur.aiNation,
      playerHand: cur.playerHand,
      aiHand: cur.aiHand,
      playerDiscard: cur.playerDiscard,
      aiDiscard: cur.aiDiscard,
      mandateCommand: curMandate?.command,
      playerCaptainId: cur.playerCaptainId,
      aiCaptainId: cur.aiCaptainId,
      duelWinner: duelWinnerRef.current,
    });

    const gameOver = result.newPlayerNation.power <= 0 || result.newAiNation.power <= 0;
    const playerExhausted = result.newPlayerHand.length === 0 && result.newPlayerDiscard.length === 0;
    const aiExhausted = result.newAiHand.length === 0 && result.newAiDiscard.length === 0;
    const bothExhausted = playerExhausted || aiExhausted;

    setState((s) => ({
      ...s,
      battleSubPhase: "resolving",
      playerNation: result.newPlayerNation,
      aiNation: result.newAiNation,
      playerHand: result.newPlayerHand,
      aiHand: result.newAiHand,
      playerDiscard: result.newPlayerDiscard,
      aiDiscard: result.newAiDiscard,
      roundRecords: [...s.roundRecords, result.record],
      phase: gameOver || bothExhausted ? "result" : "battle",
    }));

    return result.record;
  }, []);

  // ─── clashing → resolving (유저 클릭) ───
  /** 반환값: "blocked" | RoundRecord (resolving 진입 시) | null */
  const advanceBattle = useCallback((): "blocked" | import("@/lib/game/types").RoundRecord | null => {
    const cur = stateRef.current;
    const elapsed = Date.now() - phaseEnteredAt.current;
    if (elapsed < MIN_PHASE_MS) return "blocked";

    if (cur.battleSubPhase !== "clashing" || !cur.pendingRound) return null;

    const { playerAction: pa, aiAction: aa } = cur.pendingRound;
    const counterResult = getCounterResult(pa.command, aa.command);

    // ─── draw 시 일기토 여부 판정 ───
    if (counterResult === "draw") {
      const duelChance = calcDuelChance(
        pa.card, pa.command, { hand: cur.playerHand, captainId: cur.playerCaptainId },
        aa.card, aa.command, { hand: cur.aiHand, captainId: cur.aiCaptainId },
      );

      if (Math.random() < duelChance) {
        setState((s) => ({ ...s, battleSubPhase: "dueling" }));
        return null;
      }
      // 일기토 불발 → 적성 비교로 통상 결산
    }

    return resolvePendingRound(cur);
  }, [resolvePendingRound]);

  /** 일기토 결과 → 라운드 결산 (draw 배수를 일기토 승자에 따라 결정) */
  const completeDuel = useCallback((winner: "player" | "ai" | "draw") => {
    const cur = stateRef.current;
    if (cur.battleSubPhase !== "dueling" || !cur.pendingRound) return;

    // 일기토 결과에 따라 applyCounter의 draw 분기를 오버라이드
    duelWinnerRef.current = winner;
    resolvePendingRound(cur);
    duelWinnerRef.current = null;
  }, [resolvePendingRound]);

  // ─── 결과 확인 후 다음 라운드 (유저 수동 호출) ───
  const advanceRound = useCallback(() => {
    const prev = stateRef.current;
    if (prev.phase !== "battle" || prev.battleSubPhase !== "resolving") return;
    const nextRound = prev.currentRound + 1;
    setState(openRound({ ...prev, currentRound: nextRound, mandateIndex: nextRound - 1 }));
  }, []);

  // ─── 휴식 턴 종료 → 버린패 전체 회수 ───
  const advanceRest = useCallback(() => {
    setState((s) => {
      if (s.battleSubPhase !== "resting") return s;

      let playerHand = s.playerHand;
      let playerDiscard = s.playerDiscard;
      let aiHand = s.aiHand;
      let aiDiscard = s.aiDiscard;

      if (playerHand.length === 0 && playerDiscard.length > 0) {
        const idx = Math.floor(Math.random() * playerDiscard.length);
        playerHand = [playerDiscard[idx]];
        playerDiscard = playerDiscard.filter((_, i) => i !== idx);
      }
      if (aiHand.length === 0 && aiDiscard.length > 0) {
        const idx = Math.floor(Math.random() * aiDiscard.length);
        aiHand = [aiDiscard[idx]];
        aiDiscard = aiDiscard.filter((_, i) => i !== idx);
      }

      return {
        ...s,
        battleSubPhase: "selecting" as const,
        playerHand,
        playerDiscard,
        aiHand,
        aiDiscard,
      };
    });
  }, []);

  // ─── 리셋 ───
  const reset = useCallback(() => {
    setState(initialState);
  }, []);

  return {
    state,
    startGame,
    draftPick,
    draftAiTurn,
    reshuffleDraft,
    autoDraft,
    confirmDraft,
    selectCaptain,
    submitRound,
    submitRestRound,
    advanceBattle,
    advanceRound,
    advanceRest,
    completeDuel,
    reset,
  };
}

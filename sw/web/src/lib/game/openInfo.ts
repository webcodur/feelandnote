/*
  파일명: lib/game/openInfo.ts
  기능: 패권 공개 정보
  책임: 한 진영이 상대에게 드러낸 것만 추려 낸다. 상대 패를 그리는 화면과 AI가 같은 함수를 써서,
        AI가 플레이어보다 더 아는 일이 생기지 않게 한다.
*/

import type { BattleCard, Command, Difficulty, GameState, NationState } from "./types";

/** 선발에서 한 번에 펼치는 인물 수. 양측이 한 명씩 뽑고 한 명은 빠진다 */
export const DRAFT_BATCH_SIZE = 3;

export type Side = "player" | "ai";

/** 묶음마다 먼저 뽑는 쪽. 먼저 뽑은 인물은 상대가 보고, 나중에 뽑은 인물은 숨는다 */
export function firstPicker(batchIndex: number, difficulty: Difficulty): Side {
  const even = batchIndex % 2 === 0;
  return (difficulty === "hard") === even ? "ai" : "player";
}

export interface OpenSlot {
  /** 정체가 드러난 인물. 숨어 있으면 null */
  card: BattleCard | null;
  /** 숨은 인물의 후보. 정체가 드러났으면 비어 있다 */
  candidates: BattleCard[];
  resting: boolean;
  /** 한 번이라도 출전했는지 */
  played: boolean;
}

export interface OpenSide {
  nation: NationState;
  /** 선발한 순서대로 늘어선 다섯 자리 */
  slots: OpenSlot[];
  /** 주장은 출전해야 드러난다 */
  captainId: string | null;
}

type OpenInfoSource = Pick<GameState,
  "difficulty" | "draft" | "roundRecords" | "playerNation" | "aiNation" |
  "playerDiscard" | "aiDiscard" | "playerCaptainId" | "aiCaptainId">;

/** exposedId: 첩보로 드러난 인물 */
export function openSideOf(state: OpenInfoSource, side: Side, exposedId?: string | null): OpenSide {
  const isPlayer = side === "player";
  const picks = new Set((isPlayer ? state.draft.playerPicks : state.draft.aiPicks).map((c) => c.id));
  const rivalPicks = new Set((isPlayer ? state.draft.aiPicks : state.draft.playerPicks).map((c) => c.id));
  const resting = new Set((isPlayer ? state.playerDiscard : state.aiDiscard).map((c) => c.id));
  const captainId = isPlayer ? state.playerCaptainId : state.aiCaptainId;
  const played = new Set(state.roundRecords.map((r) => r[side].cardId));
  if (exposedId) played.add(exposedId);

  const slots: OpenSlot[] = [];
  for (let start = 0; start < state.draft.pool.length; start += DRAFT_BATCH_SIZE) {
    const batch = state.draft.pool.slice(start, start + DRAFT_BATCH_SIZE);
    const pick = batch.find((c) => picks.has(c.id));
    if (!pick) continue;
    const isOpen = played.has(pick.id) || firstPicker(start / DRAFT_BATCH_SIZE, state.difficulty) === side;
    slots.push({
      card: isOpen ? pick : null,
      candidates: isOpen ? [] : batch.filter((c) => !rivalPicks.has(c.id)),
      resting: resting.has(pick.id),
      played: played.has(pick.id),
    });
  }
  return {
    nation: isPlayer ? state.playerNation : state.aiNation,
    slots,
    captainId: captainId && played.has(captainId) ? captainId : null,
  };
}

/** 지난 라운드에 낸 군령과 그때의 상황 */
export interface PastMove {
  command: Command;
  mandateCommand?: Command;
  /** 그 라운드에 맞선 상대 인물 */
  rivalCard: BattleCard;
}

export function pastMovesOf(state: Pick<GameState, "roundRecords" | "mandates">, side: Side): PastMove[] {
  const rival = side === "player" ? "ai" : "player";
  return state.roundRecords.map((r) => ({
    command: r[side].command,
    mandateCommand: state.mandates.length > 0 ? state.mandates[(r.round - 1) % state.mandates.length].command : undefined,
    rivalCard: r[rival].card,
  }));
}

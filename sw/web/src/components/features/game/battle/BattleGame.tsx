/*
  파일명: components/features/game/battle/BattleGame.tsx
  기능: 패권 v6 게임 컨테이너
  책임: 게임 페이즈에 따라 적절한 하위 컴포넌트를 라우팅한다.
*/
"use client";

import { useState, useEffect, useEffectEvent, useCallback, useRef, useMemo, type MutableRefObject } from "react";
import { Swords } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import GameGate from "@/components/features/game/shared/GameGate";
import { useBattleGame } from "./hooks/useBattleGame";
import DraftPhase from "./DraftPhase";
import PlayPhase from "./PlayPhase";
import GameResult from "./GameResult";
import BattleLobby from "./BattleLobby";
import CaptainSelect from "./CaptainSelect";
import PhaseAnnounce, { type AnnounceData } from "./PhaseAnnounce";
import CardInfoModal from "./CardInfoModal";
import { Z_INDEX } from "@/constants/zIndex";
import type { BattleCard, Difficulty } from "@/lib/game/types";
import type { DialogueLines } from "@/lib/game/voice/types";
import { useDialogue } from "@/components/features/game/shared/hooks/useDialogue";
import { useGlobalDialogue } from "@/components/features/game/shared/providers/GlobalDialogueProvider";
import { getBattleText } from "./i18n";

interface BattleGameProps {
  onEnterFullScreen?: () => void;
  onExitFullScreen?: () => void;
  onHomeRef?: MutableRefObject<(() => void) | null>;
  onPhaseChange?: (phase: string) => void;
  onPlayerWinsChange?: (wins: boolean) => void;
  initialAudioReady?: boolean;
  setBgm: (state: string, context?: Record<string, unknown>) => void;
  playSfx: (name: string) => void;
  bgmMuted: boolean;
  sfxMuted: boolean;
  toggleBgmMuted: () => void;
  toggleSfxMuted: () => void;
}

export default function BattleGame({ onEnterFullScreen, onExitFullScreen, onHomeRef, onPhaseChange, onPlayerWinsChange, initialAudioReady = false, setBgm, playSfx, bgmMuted, sfxMuted, toggleBgmMuted, toggleSfxMuted }: BattleGameProps) {
  const tArena = useTranslations("rest.arena.hegemony");
  const locale = useLocale();
  const localeText = getBattleText(locale);

  // 대사 시스템 — sfxMuted 상태를 ref로 동기화
  const sfxMutedRef = useRef(sfxMuted);
  useEffect(() => {
    sfxMutedRef.current = sfxMuted;
  }, [sfxMuted]);

  // 글로벌 대사 시스템 사용 (위치 드래그, 음성 뮤트 등 전역 기능 공유)
  const { handleSubtitle } = useGlobalDialogue();
  // 일기토 조작 단추가 화면 아래에 있어 남은 자막이 덮지 않게 닫는다
  const closeSubtitle = useCallback(() => handleSubtitle(null), [handleSubtitle]);

  const {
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
  } = useBattleGame();

  // 홈 버튼 ref에 reset 등록
  useEffect(() => {
    if (onHomeRef) onHomeRef.current = reset;
    return () => { if (onHomeRef) onHomeRef.current = null; };
  }, [onHomeRef, reset]);

  // phase 변경 알림
  useEffect(() => {
    onPhaseChange?.(state.phase);
  }, [state.phase, onPhaseChange]);

  // 승패 변경 알림
  useEffect(() => {
    onPlayerWinsChange?.(state.playerNation.power > state.aiNation.power);
  }, [state.playerNation.power, state.aiNation.power, onPlayerWinsChange]);

  // 카드 상세 모달
  const [modalCardId, setModalCardId] = useState<string | null>(null);

  // 모든 카드를 하나의 풀에서 검색 (개별 배열에만 의존)
  const allCards = useMemo(() => {
    const cards: BattleCard[] = [
      ...state.playerHand, ...state.aiHand,
      ...state.playerDiscard, ...state.aiDiscard,
      ...state.draft.pool, ...state.draft.playerPicks, ...state.draft.aiPicks,
    ];
    return cards;
  }, [state.playerHand, state.aiHand, state.playerDiscard, state.aiDiscard, state.draft.pool, state.draft.playerPicks, state.draft.aiPicks]);

  // 개인별 대사 Map 구성
  const personalDialogues = useMemo(() => {
    const map = new Map<string, DialogueLines>();
    for (const card of allCards) {
      if (card.dialogueLines) map.set(card.id, card.dialogueLines);
    }
    return map;
  }, [allCards]);

  // 음성 보유 인물 Set + 버전 Map
  const voiceCelebIds = useMemo(() => {
    const set = new Set<string>();
    for (const card of allCards) {
      if (card.hasVoice) set.add(card.id);
    }
    return set;
  }, [allCards]);

  const voiceVersions = useMemo(() => {
    const map = new Map<string, number>();
    for (const card of allCards) {
      if (card.hasVoice && card.voiceV) map.set(card.id, card.voiceV);
    }
    return map;
  }, [allCards]);

  const voiceSpeeds = useMemo(() => {
    const map = new Map<string, number>();
    for (const card of allCards) {
      if (card.voiceSpeed && card.voiceSpeed !== 1.0) map.set(card.id, card.voiceSpeed);
    }
    return map;
  }, [allCards]);

  const { showDialogue } = useDialogue({ sfxMutedRef, onSubtitle: handleSubtitle, personalDialogues, voiceCelebIds, voiceVersions, voiceSpeeds });

  const modalCard = useMemo(
    () => modalCardId ? allCards.find((c) => c.id === modalCardId) ?? null : null,
    [modalCardId, allCards],
  );

  const handleCardInfo = useCallback((celebId: string) => {
    setModalCardId(celebId);
  }, []);

  // 오디오 활성화 게이트
  const [audioReady, setAudioReady] = useState(initialAudioReady);
  const resetAudioGate = useEffectEvent(() => {
    if (!initialAudioReady) setAudioReady(false);
  });

  // 전체화면 탈출 시 게이트로 복귀
  useEffect(() => {
    resetAudioGate();
  }, [initialAudioReady]);

  const handleEnterGame = useCallback(() => {
    setAudioReady(true);
    playSfx("sfx-enter-gate.mp3");
    onEnterFullScreen?.();
  }, [onEnterFullScreen, playSfx]);

  // BGM 페이즈 전환
  useEffect(() => {
    if (!audioReady) return;
    const playerWins = state.playerNation.power > state.aiNation.power;
    setBgm(state.phase, { playerWins });
  }, [audioReady, state.phase, state.playerNation.power, state.aiNation.power, setBgm]);

  // SFX 래퍼
  const handleStart = useCallback((difficulty: Difficulty = "normal") => {
    playSfx("sfx-confirm.mp3");
    startGame(difficulty);
  }, [playSfx, startGame]);

  // 페이즈 전환 알림
  const [announce, setAnnounce] = useState<AnnounceData | null>(null);
  const prevPhaseRef = useRef(state.phase);

  const announcePhase = useEffectEvent((phase: string) => {
    if (phase === "draft") {
      setAnnounce({
        key: "draft",
        label: localeText.phase.phaseLabel,
        title: localeText.phase.draftTitle,
        subtitle: localeText.phase.draftSubtitle,
      });
    } else if (phase === "captain") {
      playSfx("sfx-draft-complete.mp3");
      setAnnounce({
        key: "captain",
        label: localeText.phase.captainLabel,
        title: localeText.phase.captainTitle,
        subtitle: localeText.phase.captainSubtitle,
      });
    } else if (phase === "battle") {
      playSfx("sfx-confirm.mp3");
      setAnnounce({
        key: "battle",
        label: localeText.phase.battleLabel,
        title: localeText.phase.battleTitle,
        subtitle: localeText.phase.battleSubtitle,
      });
    }
  });

  useEffect(() => {
    const prevPhase = prevPhaseRef.current;
    prevPhaseRef.current = state.phase;

    if (prevPhase !== state.phase) announcePhase(state.phase);
  }, [state.phase]);

  // 페이즈별 콘텐츠
  let content: React.ReactNode = null;

  if (!audioReady) {
    content = (
      <GameGate
        icon={<Swords size={40} className="mx-auto text-accent/60" />}
        gameName={tArena("label")}
        subtitle={tArena("description")}
        onEnter={handleEnterGame}
      />
    );
  } else if (state.phase === "loading") {
    content = (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="flex flex-col items-center gap-3 bg-black/80 rounded-xl px-8 py-6">
          <div className="flex gap-1.5">
            <div className="w-2 h-2 rounded-full bg-accent animate-bounce" />
            <div className="w-2 h-2 rounded-full bg-accent animate-bounce [animation-delay:150ms]" />
            <div className="w-2 h-2 rounded-full bg-accent animate-bounce [animation-delay:300ms]" />
          </div>
          <p className="text-sm text-text-secondary font-serif">{localeText.loading}</p>
        </div>
      </div>
    );
  } else if (state.phase === "idle") {
    content = (
      <BattleLobby
        onStartVsAi={handleStart}
        onExit={() => onExitFullScreen?.()}
        bgmMuted={bgmMuted}
        sfxMuted={sfxMuted}
        toggleBgmMuted={toggleBgmMuted}
        toggleSfxMuted={toggleSfxMuted}
      />
    );
  } else if (state.phase === "draft") {
    content = (
      <DraftPhase
        draft={state.draft}
        onPlayerPick={draftPick}
        onAiPick={draftAiTurn}
        onReshuffle={reshuffleDraft}
        onAutoDraft={autoDraft}
        onConfirmDraft={confirmDraft}
        onCardInfo={handleCardInfo}
        playSfx={playSfx}
        showDialogue={showDialogue}
      />
    );
  } else if (state.phase === "captain") {
    content = (
      <CaptainSelect
        playerHand={state.playerHand}
        onSelect={selectCaptain}
        onCardInfo={handleCardInfo}
        playSfx={playSfx}
        showDialogue={showDialogue}
      />
    );
  } else if (state.phase === "battle") {
    const curMandate = state.mandates.length > 0
      ? state.mandates[state.mandateIndex % state.mandates.length]
      : null;
    const nxtMandate = state.mandates.length > 0
      ? state.mandates[(state.mandateIndex + 1) % state.mandates.length]
      : null;
    content = (
      <PlayPhase
        playerHand={state.playerHand}
        aiHand={state.aiHand}
        playerNation={state.playerNation}
        aiNation={state.aiNation}
        playerDiscard={state.playerDiscard}
        aiDiscard={state.aiDiscard}
        currentRound={state.currentRound}
        battleSubPhase={state.battleSubPhase}
        roundRecords={state.roundRecords}
        pendingRound={state.pendingRound}
        scoutedCardId={state.aiPlan?.cardId ?? null}
        mandate={curMandate}
        nextMandate={nxtMandate}
        playerCaptainId={state.playerCaptainId}
        aiCaptainId={state.aiCaptainId}
        difficulty={state.difficulty}
        onSubmit={submitRound}
        onSubmitRest={submitRestRound}
        onAdvanceBattle={advanceBattle}
        onAdvance={advanceRound}
        onAdvanceRest={advanceRest}
        onCompleteDuel={completeDuel}
        onDuelStart={closeSubtitle}
        sfxMuted={sfxMuted}
        playSfx={playSfx}
        showDialogue={showDialogue}
        onCardInfo={handleCardInfo}
      />
    );
  } else if (state.phase === "result") {
    content = (
      <GameResult
        playerNation={state.playerNation}
        aiNation={state.aiNation}
        roundRecords={state.roundRecords}
        onRestart={() => handleStart(state.difficulty)}
        onHome={reset}
        playSfx={playSfx}
      />
    );
  }

  return (
    <>
      {content}
      <PhaseAnnounce data={announce} onDone={() => setAnnounce(null)} />
      {modalCard && (
        <CardInfoModal
          card={modalCard}
          onClose={() => setModalCardId(null)}
          zIndex={Z_INDEX.gameModal}
        />
      )}
    </>
  );
}

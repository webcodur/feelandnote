/*
  파일명: DawnGame/useDawnGame.ts
  기능: 여명(Dawn) 게임 상태 관리 및 로직 훅
*/
"use client";

import { useState, useEffect, useEffectEvent, useCallback, useRef, useMemo, type MutableRefObject } from "react";
import { useLocale, useTranslations } from "next-intl";
import { getCelebs } from "@/actions/home/getCelebs";
import { getDawnDialogues, type DawnDialogueData } from "@/actions/game/getDawnDialogues";
import { isPublicDomainCeleb, getCentury } from "../utils";
import { useDialogue, useDialogueSubtitle } from "../shared/hooks/useDialogue";
import type { SpeechTone, DialogueLines } from "@/lib/game/voice/types";
import { validateSpeechTone } from "@/lib/game/voice/speechTone";
import type { DawnCeleb, GameState, Difficulty, HintType } from "./types";
import { INITIAL_LIVES, INITIAL_TORCHES } from "./types";
import { ELIMINATE_COUNT, correctSlotRange, dealByFame, openWrongSlots } from "./rules";

/** 영향력 순으로 받는 인물 명단의 폭 */
const FIGURE_PAGE_SIZE = 200;
const FIGURE_PAGES = 3;

/** 고급은 연도를 외워야 하므로 최고 기록을 따로 둔다 */
const HIGH_SCORE_KEYS: Record<Difficulty, string> = { easy: "dawn-highscore", hard: "dawn-highscore-hard" };

// region: 연도 파싱 유틸
function parseBirthYear(birthDate: string | null): number | null {
  if (!birthDate) return null;

  const bcMatch = birthDate.match(/(?:BC|기원전)\s*(\d+)/i);
  if (bcMatch) return -parseInt(bcMatch[1], 10);

  if (birthDate.startsWith("-")) {
    const n = parseInt(birthDate.slice(1), 10);
    return isNaN(n) ? null : -n;
  }

  const yearMatch = birthDate.match(/^(\d{1,4})/);
  if (yearMatch) return parseInt(yearMatch[1], 10);

  return null;
}

export function formatYear(year: number): string {
  if (year < 0) return `BC ${Math.abs(year)}`;
  return `AD ${year}`;
}
// endregion

interface UseDawnGameOptions {
  onPhaseChange?: (phase: string) => void;
  onHomeRef?: MutableRefObject<(() => void) | null>;
  onStartRef?: MutableRefObject<((difficulty: "easy" | "hard") => void) | null>;
}

export function useDawnGame({ onPhaseChange, onHomeRef, onStartRef }: UseDawnGameOptions) {
  const locale = useLocale();
  const tDawnGame = useTranslations("rest.arena.dawn.game");
  const [allCelebs, setAllCelebs] = useState<DawnCeleb[]>([]);
  const [board, setBoard] = useState<DawnCeleb[]>([]);
  const [currentCard, setCurrentCard] = useState<DawnCeleb | null>(null);
  const [remainingCelebs, setRemainingCelebs] = useState<DawnCeleb[]>([]);
  const [streak, setStreak] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [gameState, setGameState] = useState<GameState>("idle");
  const [difficulty, setDifficulty] = useState<Difficulty>("easy");
  const [isRevealing, setIsRevealing] = useState(false);
  const [wrongPosition, setWrongPosition] = useState<number | null>(null);
  const [correctPosition, setCorrectPosition] = useState<number | null>(null);
  const [isDataLoaded, setIsDataLoaded] = useState(false);
  const pendingDifficultyRef = useRef<Difficulty | null>(null);
  const [selectedCeleb, setSelectedCeleb] = useState<DawnCeleb | null>(null);
  const [pendingBoard, setPendingBoard] = useState<DawnCeleb[] | null>(null);
  const [pendingPlaceIndex, setPendingPlaceIndex] = useState<number | null>(null);
  const [newlyPlacedIndex, setNewlyPlacedIndex] = useState<number | null>(null);
  const [nextCardKey, setNextCardKey] = useState(0);
  const [quizCardHidden, setQuizCardHidden] = useState(false);
  const [expandingSlotIndex, setExpandingSlotIndex] = useState<number | null>(null);
  const [expandingSize, setExpandingSize] = useState<{ width: number; height: number } | null>(null);
  const [collapsedSlots, setCollapsedSlots] = useState<number[]>([]);
  const [nextCardRevealed, setNextCardRevealed] = useState(true);

  // 라이프 & 힌트
  const [lives, setLives] = useState(INITIAL_LIVES);
  const [torches, setTorches] = useState(INITIAL_TORCHES);
  const [centuryText, setCenturyText] = useState<string | null>(null);
  const [highlightedIndices, setHighlightedIndices] = useState<number[]>([]);
  const [eliminatedSlots, setEliminatedSlots] = useState<number[]>([]);
  const [lostLifeAnim, setLostLifeAnim] = useState(false);
  // 고급에서 연도가 보이는 유일한 카드 — 다음 카드를 놓으면 가려진다
  const [lastPlacedId, setLastPlacedId] = useState<string | null>(null);
  const [eyeOfTimeOpen, setEyeOfTimeOpen] = useState(false);
  const [milestoneText, setMilestoneText] = useState<string | null>(null);

  // 대사 시스템
  const [dialogueDataMap, setDialogueDataMap] = useState<Record<string, DawnDialogueData>>({});
  const { handleSubtitle: setSubtitle } = useDialogueSubtitle();
  const sfxMutedRef = useRef(false);
  const subtitleKeyRef = useRef(0);

  const personalDialogues = useMemo(() => {
    const map = new Map<string, DialogueLines>();
    for (const [id, data] of Object.entries(dialogueDataMap)) {
      if (data.dialogueLines) map.set(id, data.dialogueLines as DialogueLines);
    }
    return map;
  }, [dialogueDataMap]);

  // 음성 보유 인물 Set + 버전 Map (CelebProfile 기반)
  const voiceCelebIds = useMemo(() => {
    const set = new Set<string>();
    for (const c of allCelebs) {
      if (c.has_voice) set.add(c.id);
    }
    return set;
  }, [allCelebs]);

  const voiceVersions = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of allCelebs) {
      if (c.has_voice && c.voice_v) map.set(c.id, c.voice_v);
    }
    return map;
  }, [allCelebs]);

  const voiceSpeeds = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of allCelebs) {
      if (c.voice_speed && c.voice_speed !== 1.0) map.set(c.id, c.voice_speed);
    }
    return map;
  }, [allCelebs]);

  const { showDialogue, showDefaultLine } = useDialogue({
    sfxMutedRef,
    onSubtitle: setSubtitle,
    personalDialogues,
    voiceCelebIds,
    voiceVersions,
    voiceSpeeds,
  });

  /** 셀럽의 speech_tone을 조회하는 헬퍼 */
  const getTone = useCallback((celebId: string): SpeechTone => {
    return validateSpeechTone(dialogueDataMap[celebId]?.speechTone);
  }, [dialogueDataMap]);

  const boardRef = useRef<HTMLDivElement>(null);
  const quizCardRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);
  const dragStartXRef = useRef(0);
  const scrollStartXRef = useRef(0);
  const isGameOver = gameState === "gameover";

  // region: 마우스 드래그 가로 스크롤
  const handleBoardMouseDown = useCallback((e: React.MouseEvent) => {
    if (!boardRef.current) return;
    e.preventDefault(); // 이미지 네이티브 드래그 방지
    isDraggingRef.current = true;
    dragStartXRef.current = e.clientX;
    scrollStartXRef.current = boardRef.current.scrollLeft;
    document.body.style.userSelect = "none";
    boardRef.current.style.cursor = "grabbing";
  }, []);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!isDraggingRef.current || !boardRef.current) return;
      const delta = dragStartXRef.current - e.clientX;
      boardRef.current.scrollLeft = scrollStartXRef.current + delta;
    };
    const onUp = () => {
      if (!isDraggingRef.current) return;
      isDraggingRef.current = false;
      document.body.style.userSelect = "";
      if (boardRef.current) boardRef.current.style.cursor = "";
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, []);
  // endregion

  // region: 데이터 로드
  useEffect(() => {
    let cancelled = false;
    const loadCelebs = async () => {
      const loaded = new Map<string, DawnCeleb>();
      // 첫 쪽만 받으면 시작할 수 있다. 나머지는 덜 알려진 인물이라 진행 중인 판의 뒤에 붙인다.
      for (let page = 1; page <= FIGURE_PAGES; page++) {
        const result = await getCelebs({ page, limit: FIGURE_PAGE_SIZE, sortBy: "influence" });
        if (cancelled) return;

        const added: DawnCeleb[] = [];
        for (const c of result.celebs) {
          const birthYear = parseBirthYear(c.birth_date);
          if (birthYear === null || loaded.has(c.id) || !isPublicDomainCeleb(c.death_date ?? null)) continue;
          const nickname = (locale === "en" && c.nickname_en) ? c.nickname_en : c.nickname;
          const figure = { ...c, nickname, birthYear };
          loaded.set(c.id, figure);
          added.push(figure);
        }
        setAllCelebs([...loaded.values()]);
        const laterDeck = dealByFame(added);
        setRemainingCelebs((prev) => [...prev, ...laterDeck]);
        setIsDataLoaded(true);

        getDawnDialogues(added.map((c) => c.id)).then((data) => {
          if (!cancelled) setDialogueDataMap((prev) => ({ ...prev, ...data }));
        });
      }
    };
    loadCelebs();
    return () => { cancelled = true; };
  }, [locale]);
  // endregion

  // 래퍼 연동: gameState + streak 기반 phase 알림
  useEffect(() => {
    if (gameState === "playing" && streak >= 10) {
      onPhaseChange?.("playing-streak");
    } else {
      onPhaseChange?.(gameState);
    }
  }, [gameState, streak, onPhaseChange]);

  // 래퍼 연동: 홈 → idle 복귀
  useEffect(() => {
    if (onHomeRef) onHomeRef.current = () => setGameState("idle");
  }, [onHomeRef]);

  // region: 게임 시작
  const startGame = useCallback(
    (selectedDifficulty: Difficulty) => {
      if (allCelebs.length < 5) {
        pendingDifficultyRef.current = selectedDifficulty;
        return;
      }

      setDifficulty(selectedDifficulty);

      setHighScore(parseInt(localStorage.getItem(HIGH_SCORE_KEYS[selectedDifficulty]) ?? "0", 10) || 0);

      const [first, second, ...rest] = dealByFame(allCelebs);

      setBoard([first]);
      setLastPlacedId(first.id);
      setCurrentCard(second);
      setRemainingCelebs(rest);
      setStreak(0);
      setIsNewRecord(false);
      setEyeOfTimeOpen(false);
      setSelectedCeleb(null);
      setNextCardRevealed(true);
      setLives(INITIAL_LIVES);
      setTorches(INITIAL_TORCHES);
      setCenturyText(null);
      setHighlightedIndices([]);
      setEliminatedSlots([]);
      setNewlyPlacedIndex(null);
      setNextCardKey(0);
      setExpandingSlotIndex(null);
      setExpandingSize(null);
      setCollapsedSlots([]);
      setQuizCardHidden(false);
      setGameState("playing");
      setIsRevealing(false);
      setWrongPosition(null);
      setCorrectPosition(null);
    },
    [allCelebs]
  );

  // 래퍼 연동: 외부에서 startGame 호출
  useEffect(() => {
    if (onStartRef) onStartRef.current = startGame;
  }, [onStartRef, startGame]);

  // 데이터 로드 완료 시 pending 난이도가 있으면 자동 시작
  useEffect(() => {
    if (isDataLoaded && pendingDifficultyRef.current) {
      const d = pendingDifficultyRef.current;
      pendingDifficultyRef.current = null;
      startGame(d);
    }
  }, [isDataLoaded, startGame]);
  // endregion

  // region: 배치 헬퍼
  const clearHintState = () => {
    setCenturyText(null);
    setHighlightedIndices([]);
    setEliminatedSlots([]);
  };

  const triggerPlacement = () => {
    setQuizCardHidden(true);
  };

  const placeCorrect = (index: number) => {
    if (!currentCard) return;
    const newBoard = [...board];
    newBoard.splice(index, 0, currentCard);
    setCorrectPosition(index);
    setPendingBoard(newBoard);
    setPendingPlaceIndex(index);
    triggerPlacement();

    // 정답 배치 시 해당 인물의 명언(quote) 표시
    const quote = dialogueDataMap[currentCard.id]?.quote;
    if (quote) {
      setSubtitle({
        key: ++subtitleKeyRef.current,
        tone: getTone(currentCard.id),
        text: quote,
        nickname: currentCard.nickname,
        avatarUrl: currentCard.avatar_url,
      });
    }

    setStreak((prev) => {
      const next = prev + 1;
      if (next > highScore) {
        setHighScore(next);
        setIsNewRecord(true);
        localStorage.setItem(HIGH_SCORE_KEYS[difficulty], next.toString());
      }
      // 마일스톤 연출 (5단위)
      if (next > 0 && next % 5 === 0) {
        setMilestoneText(tDawnGame("milestone", { count: next }));
        setTimeout(() => setMilestoneText(null), 2000);
      }
      return next;
    });
  };

  /** wrongIndex가 null이면 특정 슬롯을 고르지 않은 실패(시간의 눈) — 슬롯은 잠그지 않는다 */
  const placeWrong = (wrongIndex: number | null) => {
    if (!currentCard) return;

    const newLives = lives - 1;
    setLives(newLives);
    setLostLifeAnim(true);
    setTimeout(() => setLostLifeAnim(false), 1500);

    // X 표시 + 해당 슬롯 비활성화 → 유저가 다시 시도
    if (wrongIndex !== null) setEliminatedSlots((prev) => [...prev, wrongIndex]);

    // 오답 → defaultLines.dawn_wrong
    showDefaultLine(getTone(currentCard.id), "dawn_wrong", {
      nickname: currentCard.nickname,
      avatarUrl: currentCard.avatar_url,
    });

    if (newLives <= 0) {
      setTimeout(() => {
        setWrongPosition(null);
        setIsRevealing(false);
        // 그사이 로비로 나갔으면 결과 화면을 띄우지 않는다
        setGameState((state) => (state === "playing" ? "gameover" : state));
      }, 800);
    } else {
      // 체력 남음 → 다시 시도 가능하게 잠금 해제
      setTimeout(() => {
        setWrongPosition(null);
        setIsRevealing(false);
      }, 600);
    }
  };
  // endregion

  const boardYears = useMemo(() => board.map((c) => c.birthYear), [board]);

  // region: 배치 선택
  const handlePlace = (index: number) => {
    if (!currentCard || gameState !== "playing" || isRevealing) return;

    const [first, last] = correctSlotRange(boardYears, currentCard.birthYear);
    const isCorrect = index >= first && index <= last;
    setIsRevealing(true);

    if (isCorrect) {
      clearHintState();
      placeCorrect(index);
    } else {
      // 횃불로 산 힌트는 유지하고 틀린 슬롯만 추가
      setWrongPosition(index);
      placeWrong(index);
    }
  };
  // endregion

  // region: 힌트 사용
  const availableHints = useMemo<HintType[]>(() => {
    if (!currentCard) return [];
    const hints: HintType[] = [];
    if (!centuryText) hints.push("century");
    if (board.length >= 2 && highlightedIndices.length === 0) hints.push("highlight");
    if (openWrongSlots(boardYears, currentCard.birthYear, eliminatedSlots).length > ELIMINATE_COUNT) hints.push("eliminate");
    return hints;
  }, [currentCard, centuryText, board.length, boardYears, highlightedIndices, eliminatedSlots]);

  const scrollToSlot = (slotIndex: number) => {
    const el = boardRef.current;
    const slot = el?.querySelector(`[data-slot-index="${slotIndex}"]`);
    if (!el || !slot) return;
    const view = el.getBoundingClientRect();
    const target = slot.getBoundingClientRect();
    el.scrollBy({ left: target.left + target.width / 2 - (view.left + view.width / 2), behavior: "smooth" });
  };

  const applyHint = (hint: HintType) => {
    if (!currentCard || torches <= 0 || isRevealing || gameState !== "playing" || !availableHints.includes(hint)) return;
    setTorches((t) => t - 1);

    if (hint === "century") {
      setCenturyText(getCentury(currentCard.birthYear, locale));
    } else if (hint === "highlight") {
      const [first, last] = correctSlotRange(boardYears, currentCard.birthYear);
      setHighlightedIndices(board.map((_, i) => i).filter((i) => i >= first - 1 && i <= last));
      scrollToSlot(first);
    } else {
      const removed = openWrongSlots(boardYears, currentCard.birthYear, eliminatedSlots)
        .sort(() => Math.random() - 0.5)
        .slice(0, ELIMINATE_COUNT);
      setEliminatedSlots((prev) => [...prev, ...removed]);
      scrollToSlot(Math.min(...removed));
    }
  };
  // endregion

  // 슬롯 확장 시 좌측에 추가되는 너비만큼 scrollLeft를 보정하여 카드가 제자리에 머무르도록 함
  const compensateScrollForExpansion = useCallback((placeIndex: number) => {
    const el = boardRef.current;
    if (!el) return;
    // 확장 전 카드 위치 기록
    const cardEl = el.querySelectorAll("[data-board-card]")[placeIndex] as HTMLElement | null;
    if (!cardEl) return;
    const offsetBefore = cardEl.offsetLeft;
    // DOM이 갱신된 뒤(좌측 슬롯 확장 시작) 차이를 scrollLeft에 반영
    requestAnimationFrame(() => {
      const offsetAfter = cardEl.offsetLeft;
      const delta = offsetAfter - offsetBefore;
      if (delta) el.scrollLeft += delta;
    });
  }, []);

  // region: 정답 처리 - 자동으로 다음 라운드 진행 (3단계 순차)
  const proceedToNextRound = useCallback(() => {
    if (!pendingBoard || pendingPlaceIndex === null) return;

    // Phase 1: 보드 갱신 + 카드 fade-in
    setBoard(pendingBoard);
    setCorrectPosition(null);
    setNewlyPlacedIndex(pendingPlaceIndex);
    setLastPlacedId(pendingBoard[pendingPlaceIndex].id);
    setExpandingSlotIndex(null);
    setExpandingSize(null);
    setCollapsedSlots([pendingPlaceIndex, pendingPlaceIndex + 1]);

    // Phase 2: 양쪽 빈칸 동시 성장 + scrollLeft 보정
    setTimeout(() => {
      compensateScrollForExpansion(pendingPlaceIndex);
      setCollapsedSlots([]);
    }, 50);

    // 퀴즈 카드 즉시 표시 (플레이스홀더 → 유저 클릭으로 공개)
    setQuizCardHidden(false);

    if (remainingCelebs.length === 0) {
      // 클리어 → 마지막 배치 인물의 battle_win 대사
      if (currentCard) {
        showDialogue(currentCard.id, getTone(currentCard.id), "battle_win", {
          nickname: currentCard.nickname,
          avatarUrl: currentCard.avatar_url,
        });
      }
      setGameState("gameover");
    } else {
      const [next, ...rest] = remainingCelebs;
      setCurrentCard(next);
      setRemainingCelebs(rest);
      setNextCardKey((k) => k + 1);
      setNextCardRevealed(false); // 플레이스홀더로 시작
    }
    setIsRevealing(false);
    setPendingBoard(null);
    setPendingPlaceIndex(null);

    setTimeout(() => setNewlyPlacedIndex(null), 500);
  }, [pendingBoard, pendingPlaceIndex, remainingCelebs, compensateScrollForExpansion, currentCard, showDialogue, getTone]);

  const proceedToNextRoundEvent = useEffectEvent(proceedToNextRound);

  useEffect(() => {
    if (isRevealing && wrongPosition === null && pendingBoard) {
      // 플레이스홀더가 대사 충돌을 방지하므로 즉시 전환
      proceedToNextRoundEvent();
    }
  }, [isRevealing, wrongPosition, pendingBoard]);
  // endregion

  // region: 시간의 눈
  // 트랙은 명단 전체의 연도로 고정한다. 보드나 정답에 맞추면 트랙 끝이 답을 흘린다.
  const yearSpan = useMemo<[number, number]>(() => {
    const years = allCelebs.map((c) => c.birthYear);
    return [Math.floor(Math.min(...years) / 100) * 100, Math.ceil(Math.max(...years) / 100) * 100];
  }, [allCelebs]);

  const resolveEyeOfTime = (result: "perfect" | "good" | "miss") => {
    if (!currentCard) return;
    setEyeOfTimeOpen(false);
    setIsRevealing(true);
    if (result === "miss") {
      placeWrong(null);
      return;
    }
    clearHintState();
    placeCorrect(correctSlotRange(boardYears, currentCard.birthYear)[0]);
    if (result === "perfect") setTorches((t) => Math.min(t + 1, INITIAL_TORCHES + 2));
  };
  // endregion

  // region: 스크롤 버튼
  const scrollBoard = (direction: "left" | "right") => {
    if (!boardRef.current) return;
    const scrollAmount = 300;
    boardRef.current.scrollBy({
      left: direction === "left" ? -scrollAmount : scrollAmount,
      behavior: "smooth",
    });
  };
  // endregion

  return {
    // i18n
    locale,
    tDawnGame,
    // state
    board,
    currentCard,
    remainingCelebs,
    streak,
    highScore,
    gameState,
    difficulty,
    isRevealing,
    wrongPosition,
    correctPosition,
    isDataLoaded,
    selectedCeleb,
    setSelectedCeleb,
    newlyPlacedIndex,
    nextCardKey,
    quizCardHidden,
    expandingSlotIndex,
    expandingSize,
    collapsedSlots,
    nextCardRevealed,
    setNextCardRevealed,
    // lives & hints
    lives,
    torches,
    centuryText,
    highlightedIndices,
    eliminatedSlots,
    lostLifeAnim,
    availableHints,
    lastPlacedId,
    eyeOfTimeOpen,
    setEyeOfTimeOpen,
    milestoneText,
    // dialogue
    dialogueDataMap,
    showDialogue,
    showDefaultLine,
    getTone,
    // refs
    boardRef,
    quizCardRef,
    // derived
    yearSpan,
    isNewRecord,
    isGameOver,
    // actions
    startGame,
    handlePlace,
    applyHint,
    scrollBoard,
    handleBoardMouseDown,
    // helpers for EyeOfTime
    resolveEyeOfTime,
    setGameState,
  };
}

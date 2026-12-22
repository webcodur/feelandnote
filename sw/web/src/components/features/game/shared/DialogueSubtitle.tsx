/*
  파일명: components/features/game/shared/DialogueSubtitle.tsx
  기능: 대사 자막 스낵바
  책임: 대사 표시 시 텍스트를 3초간 표시한다. 새 대사가 오면 즉시 교체하고 타이머를 리셋한다.
        음원이 있으면 받아진 뒤에 소리와 진행바를 함께 시작하고, 인물별 재생 배속을 페이드 판정까지 반영한다.
        상단 핸들바를 드래그하면 자유 위치 이동 + localStorage 기억.
        Esc 키로 즉시 닫는다(떠 있는 동안만 가로채므로 게임 전체화면 나가기와 겹치지 않는다).
*/
"use client";

import CelebAvatarImage from "@/components/ui/CelebAvatarImage";
import { useEffect, useState, useRef, useCallback, useEffectEvent } from "react";
import { createPortal } from "react-dom";
import { registerVoice, releaseAudio } from "@/lib/audio-ducking";
import { motion, AnimatePresence } from "framer-motion";
import { X, Volume2, VolumeOff, GripVertical, RotateCcw } from "lucide-react";
import { BlurDissolve, VoiceBadge } from "@/components/ui";
import { useLocale, useTranslations } from "next-intl";
import type { DialogueSubtitleData, DialogueLabel } from "./hooks/useDialogue";
import { DEFAULT_DIALOGUE_COORDS, type DialogueCoords } from "@/hooks/useDialoguePosition";
import { beginOperation, audioFailureReason } from "@/lib/analytics/operation";

const BASE_DURATION = 3000;
const PER_CHAR_MS = 80;
const MAX_DURATION = 6000;
const FADE_DURATION = 1000;
// 음원이 이만큼 기다려도 안 오면 소리를 포기하고 글자만 띄운다
const AUDIO_LOAD_TIMEOUT = 8000;

/** 음원 단계 — loading 동안은 소리도 진행바도 내지 않고, dropped면 음원을 포기해 글자 시간으로 닫는다 */
type AudioPhase = "idle" | "loading" | "playing" | "dropped";

/** 텍스트 길이에 따라 표시 시간을 동적 산출한다 */
function calcDuration(text: string): number {
  const extra = Math.max(0, text.length - 15) * PER_CHAR_MS;
  return Math.min(BASE_DURATION + extra, MAX_DURATION);
}

interface Props {
  subtitle: DialogueSubtitleData | null;
  voiceMuted?: boolean;
  onToggleMute?: () => void;
  coords?: DialogueCoords;
  onSaveCoords?: (c: DialogueCoords) => void;
}

export default function DialogueSubtitle({ subtitle, voiceMuted, onToggleMute, coords = DEFAULT_DIALOGUE_COORDS, onSaveCoords }: Props) {
  const locale = useLocale();
  const t = useTranslations("shared.game.dialogue");
  const [current, setCurrent] = useState<DialogueSubtitleData | null>(null);
  const [visible, setVisible] = useState(false);
  const [isRepeat, setIsRepeat] = useState(false);
  const [fading, setFading] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevTextRef = useRef<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioOutcomeRef = useRef<ReturnType<typeof beginOperation> | null>(null);
  const [audioPhase, setAudioPhase] = useState<AudioPhase>("idle");
  const [audioProgress, setAudioProgress] = useState(0);
  const rafRef = useRef<number | null>(null);
  const loadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const playbackTimeRef = useRef<((currentTime: number) => void) | null>(null);
  const playbackEndRef = useRef<(() => void) | null>(null);

  // 드래그 상태 — DOM 직접 조작으로 즉시 추적
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{ px: number; py: number; top: number; left: number } | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const stopProgressLoop = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const clearLoadTimer = useCallback(() => {
    if (loadTimerRef.current) { clearTimeout(loadTimerRef.current); loadTimerRef.current = null; }
  }, []);

  const startProgressLoop = useCallback(() => {
    stopProgressLoop();
    let fadingStarted = false;
    const tick = () => {
      const a = audioRef.current;
      // 멈춘 음원은 더 볼 것이 없다. 길이가 아직 안 온 동안에도 루프는 유지한다 —
      // 여기서 끊으면 duration이 늦게 오는 스트림은 진행바가 0에 굳는다.
      if (!a || a.paused) return;
      const rate = Math.max(a.playbackRate, 0.01);
      if (Number.isFinite(a.duration) && a.duration > 0) {
        setAudioProgress(Math.min(a.currentTime / a.duration, 1));
        // 남은 시간은 배속으로 나눠 실제 초로 환산한다. 원본 초로 재면 배속이 걸린 인물에서
        // 페이드가 소리보다 먼저 시작해 끝말이 잘려 들린다.
        if (!fadingStarted && (a.duration - a.currentTime) / rate <= FADE_DURATION / 1000) {
          fadingStarted = true;
          setFading(true);
        }
      }
      // HTMLAudioElement.currentTime은 원본 음원 좌표다. 팩션 화보 at은 렌더와 같이
      // 재생 배속을 반영한 화면 초이므로 wall-clock 좌표로 환산해 넘긴다.
      playbackTimeRef.current?.(a.currentTime / rate);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [stopProgressLoop]);

  const finishExternalPlayback = useCallback(() => {
    const onEnd = playbackEndRef.current;
    playbackTimeRef.current = null;
    playbackEndRef.current = null;
    onEnd?.();
  }, []);

  const stopAudio = useCallback(() => {
    audioOutcomeRef.current?.("cancelled");
    audioOutcomeRef.current = null;
    stopProgressLoop();
    clearLoadTimer();
    if (audioRef.current) {
      // 받아지기를 기다리던 핸들러까지 떼어야 뒤늦게 도착한 음원이 혼자 울리지 않는다
      const audio = audioRef.current;
      audioRef.current = null;
      audio.oncanplay = null;
      audio.oncanplaythrough = null;
      audio.pause();
      releaseAudio(audio);
    }
    setAudioPhase("idle");
    setAudioProgress(0);
    setFading(false);
    finishExternalPlayback();
  }, [stopProgressLoop, clearLoadTimer, finishExternalPlayback]);

  const clearFadeTimer = useCallback(() => {
    if (fadeTimerRef.current) { clearTimeout(fadeTimerRef.current); fadeTimerRef.current = null; }
  }, []);

  const startTimer = (duration: number) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    clearFadeTimer();
    setFading(false);
    if (duration > FADE_DURATION) {
      fadeTimerRef.current = setTimeout(() => setFading(true), duration - FADE_DURATION);
    }
    timerRef.current = setTimeout(() => {
      if (audioRef.current && !audioRef.current.paused) return;
      setVisible(false);
      setFading(false);
      timerRef.current = null;
    }, duration);
  };

  const handleSubtitleChange = useEffectEvent(() => {
    if (!subtitle) {
      // prop가 null이 되는 순간 외부 Audio와 그에 종속된 표시 상태를 원자적으로 닫는다.
      stopAudio();
      setVisible(false);
      setCurrent(null);
      return;
    }

    stopAudio();
    setIsRepeat(subtitle.text === prevTextRef.current);
    prevTextRef.current = subtitle.text;

    setCurrent(subtitle);
    setVisible(true);
    setFading(false);
    clearFadeTimer();

    if (subtitle.audioUrl && !voiceMuted) {
      const finish = beginOperation("dialogue_audio", subtitle.label ?? "greeting");
      audioOutcomeRef.current = finish;
      // 인물별 재생 배속. 게임 대사에서는 한국어에만 걸린다(docs/continuous/cont-21-celeb-tts-dialogue.md).
      const rate = locale === "ko" && subtitle.voiceSpeed ? subtitle.voiceSpeed : 1;
      const audio = new Audio();
      registerVoice(audio);
      audio.volume = 0.7;
      audio.preload = "auto";
      // load()는 playbackRate를 defaultPlaybackRate로 되돌리므로 둘 다 맞춘다
      audio.defaultPlaybackRate = rate;
      audio.playbackRate = rate;
      audio.src = subtitle.audioUrl;
      audioRef.current = audio;
      playbackTimeRef.current = subtitle.onAudioTimeUpdate ?? null;
      playbackEndRef.current = subtitle.onAudioEnd ?? null;

      // 음원을 못 받으면 소리를 포기하고 글자만 남긴다 — 창이 열린 채 남지 않게 글자 시간을 건다
      const dropAudio = (reason: "timeout" | "blocked" | "cancelled" | "media" = "media") => {
        if (audioRef.current !== audio) return;
        if (reason === "blocked" || reason === "cancelled") finish(reason);
        else finish("failure", reason === "timeout" ? "timeout" : audioFailureReason(audio.error?.code));
        stopProgressLoop();
        clearLoadTimer();
        audio.oncanplay = null;
        audio.oncanplaythrough = null;
        audioRef.current = null;
        audio.pause();
        releaseAudio(audio);
        setAudioPhase("dropped");
        setAudioProgress(0);
        finishExternalPlayback();
        startTimer(calcDuration(subtitle.text));
      };

      const begin = () => {
        if (audioRef.current !== audio) return;
        clearLoadTimer();
        audio.oncanplay = null;
        audio.oncanplaythrough = null;
        // 받아지는 사이 배속이 초기화됐을 수 있어 소리를 내기 직전에 다시 맞춘다
        audio.playbackRate = rate;
        void audio.play().then(() => {
          if (audioRef.current !== audio) { audio.pause(); return; }
          setAudioPhase("playing");
          finish("started");
          subtitle.onAudioStart?.();
          playbackTimeRef.current?.(audio.currentTime / Math.max(audio.playbackRate, 0.01));
          startProgressLoop();
        }).catch((error: unknown) => {
          const name = error instanceof DOMException ? error.name : "";
          dropAudio(name === "NotAllowedError" ? "blocked" : name === "AbortError" ? "cancelled" : "media");
        });
      };

      audio.addEventListener("ended", () => {
        if (audioRef.current !== audio) return;
        finish("success");
        stopProgressLoop();
        clearLoadTimer();
        setAudioProgress(1);
        setAudioPhase("idle");
        audioRef.current = null;
        releaseAudio(audio);
        setVisible(false);
        finishExternalPlayback();
      }, { once: true });
      audio.addEventListener("error", () => dropAudio(), { once: true });
      audio.addEventListener("pause", () => {
        if (audioRef.current === audio && !audio.ended) dropAudio("cancelled");
      });

      // 끊김 없이 통으로 낼 만큼 받아진 뒤에 소리와 진행바를 함께 시작한다.
      // 받아지기 전에 재생을 걸면 진행바만 흐르고 소리는 뒤늦게 얹혀 대사의 절반이 잘린다.
      setAudioPhase("loading");
      // canplaythrough를 못 주는 회선도 있어 재생 가능 시점(canplay)도 받는다 — 먼저 온 쪽에서 시작한다
      audio.oncanplay = begin;
      audio.oncanplaythrough = begin;
      loadTimerRef.current = setTimeout(() => dropAudio("timeout"), AUDIO_LOAD_TIMEOUT);
      audio.load();
    } else {
      const duration = calcDuration(subtitle.text);
      startTimer(duration);
    }

  });

  useEffect(() => {
    handleSubtitleChange();
    return () => {
      if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
      clearFadeTimer();
    };
  }, [subtitle, clearFadeTimer]);

  const handleVoiceMuted = useEffectEvent(() => {
    if (!audioRef.current) return;
    // 뮤트 전환은 재생 중인 외부 Audio를 즉시 멈춰야 하므로 효과 안에서 플레이어 상태도 닫는다.
    stopAudio();
    if (current) {
      const duration = calcDuration(current.text);
      startTimer(duration);
    }
  });

  useEffect(() => {
    if (voiceMuted) handleVoiceMuted();
  }, [voiceMuted]);

  useEffect(() => {
    return () => { stopAudio(); };
  }, [stopAudio]);

  // ── 드래그 핸들 — DOM 직접 조작으로 지연 없이 추적 ──
  const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    if (!onSaveCoords) return;
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = { px: e.clientX, py: e.clientY, top: coords.top, left: coords.left };
  }, [coords, onSaveCoords]);

  useEffect(() => {
    if (!dragging || !onSaveCoords) return;

    const onMove = (e: PointerEvent) => {
      const start = dragStartRef.current;
      const el = containerRef.current;
      if (!start || !el) return;
      const newTop = clamp(start.top + (e.clientY - start.py) / window.innerHeight * 100, 5, 95);
      const newLeft = clamp(start.left + (e.clientX - start.px) / window.innerWidth * 100, 10, 90);
      // DOM 직접 갱신 — setState 없이 즉시 반영
      el.style.top = `${newTop}%`;
      el.style.left = `${newLeft}%`;
    };

    const onUp = (e: PointerEvent) => {
      const start = dragStartRef.current;
      if (start) {
        const finalTop = clamp(start.top + (e.clientY - start.py) / window.innerHeight * 100, 5, 95);
        const finalLeft = clamp(start.left + (e.clientX - start.px) / window.innerWidth * 100, 10, 90);
        // 놓을 때만 state + localStorage 반영
        onSaveCoords({ top: finalTop, left: finalLeft });
      }
      setDragging(false);
      dragStartRef.current = null;
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [dragging, onSaveCoords]);

  const handleClose = useCallback(() => {
    stopAudio();
    clearFadeTimer();
    setVisible(false);
    setFading(false);
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, [stopAudio, clearFadeTimer]);

  // ── Esc 키로 닫기 ──
  // 대사가 떠 있는 동안만 등록하고 capture 단계에서 소비한다.
  // 게임 전체화면(GameFullScreen)도 Esc를 듣기 때문에, 대사만 먼저 닫고 화면은 유지한다.
  useEffect(() => {
    if (!visible || !current) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      handleClose();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [visible, current, handleClose]);

  const duration = current ? calcDuration(current.text) : BASE_DURATION;
  // 음원을 포기한 뒤에는 글자 시간 타이머가 창을 닫는다 — 진행바도 그쪽을 따라간다
  const hasAudio = !!(current?.audioUrl) && !voiceMuted && audioPhase !== "dropped";

  const closeLabel = t("closeEsc");

  const LABEL_MAP: Record<DialogueLabel, { label: string; color: string }> = {
    greeting: { label: t("greeting"), color: "text-amber-400/80" },
    roll_call: { label: t("rollCall"), color: "text-sky-400/80" },
    deploy: { label: t("deploy"), color: "text-emerald-400/80" },
    quotes: { label: t("quotes"), color: "text-purple-400/80" },
  };

  const content = (
    <div
      ref={containerRef}
      className="fixed z-[10100] w-[90%] md:w-[600px] max-w-2xl pointer-events-none"
      style={{ top: `${coords.top}%`, left: `${coords.left}%`, transform: "translate(-50%, -50%)" }}
    >
      <AnimatePresence>
        {visible && current && (
          <motion.div
            layout
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: fading ? 0 : 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.2 } }}
            transition={{
              layout: { type: "spring", stiffness: 400, damping: 30 },
              opacity: { duration: fading ? FADE_DURATION / 1000 : 0.3 },
            }}
            className={`pointer-events-auto relative bg-bg-card/95 border rounded-lg md:rounded-xl shadow-lg md:shadow-2xl backdrop-blur-md overflow-hidden ${isRepeat ? "border-accent/60 animate-dialogue-glow" : "border-line-strong"}`}
          >
            <div className="flex">
              {/* 드래그 핸들 — 좌측 변 */}
              {onSaveCoords && (
                <div
                  onPointerDown={handlePointerDown}
                  style={{ touchAction: "none" }}
                  className={`flex items-center justify-center px-1.5 cursor-grab active:cursor-grabbing select-none border-r transition-colors shrink-0 ${dragging ? "bg-accent/10 border-accent/30" : "bg-bg-secondary/60 border-transparent hover:bg-white/10"}`}
                >
                  <GripVertical size={14} className="text-text-secondary" />
                </div>
              )}

            <div className="flex-1 p-3 md:p-5">
              <div className="flex items-start md:items-center gap-3 md:gap-5 pr-6">
                {/* 아바타 */}
                <div className="relative shrink-0">
                  <div className="w-9 h-9 md:w-16 md:h-16 rounded-full overflow-hidden bg-bg-secondary border border-line-strong shadow-inner">
                    {current.avatarUrl ? (
                      <BlurDissolve className="relative w-full h-full">
                        <CelebAvatarImage
                          src={current.avatarUrl}
                          alt={current.nickname ?? ""}
                          className="w-full h-full object-cover pointer-events-none"
                          draggable={false}
                        />
                      </BlurDissolve>
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-text-secondary text-xs md:text-sm">
                        {current.nickname?.[0] ?? "?"}
                      </div>
                    )}
                  </div>
                  {hasAudio && audioPhase === "playing" && (
                    <div className="absolute -bottom-1 -right-1">
                      <VoiceBadge size="sm" pulse={current.key} />
                    </div>
                  )}
                </div>

                {/* 이름 + 대사 */}
                <div className="flex-1 min-w-0 flex flex-col justify-center">
                  {current.nickname && (
                    <span className="flex items-center gap-1.5 mb-0.5 md:mb-1">
                      <span className="text-[11px] md:text-sm font-bold text-accent truncate">
                        {current.nickname}
                      </span>
                      {current.label && LABEL_MAP[current.label] && (
                        <span className={`text-[9px] md:text-[11px] font-medium ${LABEL_MAP[current.label].color} shrink-0`}>
                          {LABEL_MAP[current.label].label}
                        </span>
                      )}
                    </span>
                  )}
                  <p className="text-sm md:text-lg text-text-primary leading-relaxed font-medium">
                    {current.text}
                  </p>
                </div>
              </div>
            </div>
            </div>{/* /flex */}

            {/* 위치 복귀 + 뮤트 + 닫기 버튼 */}
            <div className="absolute top-2 md:top-3 right-2 md:right-3 flex items-center gap-0.5 z-10">
              {onSaveCoords && (coords.top !== DEFAULT_DIALOGUE_COORDS.top || coords.left !== DEFAULT_DIALOGUE_COORDS.left) && (
                <button
                  onClick={() => {
                    onSaveCoords(DEFAULT_DIALOGUE_COORDS);
                    if (containerRef.current) {
                      containerRef.current.style.top = `${DEFAULT_DIALOGUE_COORDS.top}%`;
                      containerRef.current.style.left = `${DEFAULT_DIALOGUE_COORDS.left}%`;
                    }
                  }}
                  className="p-1 rounded-full text-text-secondary hover:text-text-primary hover:bg-white/10 active:bg-white/20 transition-colors"
                  aria-label={t("resetPosition")}
                >
                  <RotateCcw size={14} className="md:w-3.5 md:h-3.5 w-3 h-3" />
                </button>
              )}
              {onToggleMute && (
                <button
                  onClick={onToggleMute}
                  className="p-1 rounded-full text-text-secondary hover:text-text-primary hover:bg-white/10 active:bg-white/20 transition-colors"
                  aria-label={voiceMuted ? t("voiceOn") : t("voiceOff")}
                >
                  {voiceMuted
                    ? <VolumeOff size={16} className="md:w-4 md:h-4 w-3.5 h-3.5" />
                    : <Volume2 size={16} className="md:w-4 md:h-4 w-3.5 h-3.5" />
                  }
                </button>
              )}
              {/* 키보드 안내 — 마우스가 있는 화면에서만 노출 */}
              <kbd
                aria-hidden
                className="hidden md:inline-flex items-center h-[18px] px-1.5 mr-0.5 rounded border border-white/15 bg-white/5 font-sans text-[10px] leading-none tracking-wide text-text-secondary select-none pointer-events-none"
              >
                Esc
              </kbd>
              <button
                onClick={handleClose}
                className="p-1 rounded-full text-text-secondary hover:text-text-primary hover:bg-white/10 active:bg-white/20 transition-colors"
                aria-label={closeLabel}
                title={closeLabel}
              >
                <X size={16} className="md:w-4 md:h-4 w-3.5 h-3.5" />
              </button>
            </div>

            {/* 우측 모서리 세로 타이머 */}
            <div className={`absolute top-0 right-0 w-1 md:w-1.5 h-full ${audioPhase === "loading" ? "bg-emerald-400/25 motion-safe:animate-pulse" : "bg-white/15"}`}>
              {hasAudio ? (
                // 음원 진행률을 그대로 그린다. rAF가 매 프레임 갱신하므로 transition을 걸면 표시가 소리보다 뒤처진다.
                <div
                  className="w-full bg-emerald-400/70 rounded-full origin-top"
                  style={{ height: `${audioProgress * 100}%` }}
                />
              ) : (
                <div
                  key={current.key + (visible ? '-visible' : '')}
                  className="w-full bg-amber-500/50 rounded-full origin-top"
                  style={{
                    animation: `dialogTimerVertical ${duration}ms linear forwards`,
                    height: "100%"
                  }}
                />
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  if (typeof document !== "undefined") {
    return createPortal(content, document.body);
  }
  return content;
}

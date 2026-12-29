/*
  EnemyHandPanel — 데스크톱 우측: 상대의 다섯 자리. 드러나지 않은 인물은 뒷면과 후보 이름만 보여 준다
*/
import type { OpenSide } from "@/lib/game/openInfo";
import BattleCard from "../../BattleCard";
import type { BattleText } from "../types";

interface Props {
  enemy: OpenSide;
  aiSelectedCardId: string | null;
  scoutedCardId: string | null;
  isClash: boolean;
  text: BattleText;
  formatHandCount: (count: number) => string;
  onShowCaptainInfo: () => void;
  onCardInfo?: (celebId: string) => void;
}

const SCOUT_RING = "ring-2 ring-red-400 rounded-md shadow-[0_0_16px_rgba(248,113,113,0.45)]";

export default function EnemyHandPanel({
  enemy, aiSelectedCardId, scoutedCardId, isClash,
  text, formatHandCount, onShowCaptainInfo, onCardInfo,
}: Props) {
  const restingCount = enemy.slots.filter((s) => s.resting).length;

  return (
    <div className="flex flex-col gap-2 bg-black/80 rounded-xl p-3">
      <div className="flex items-center gap-2 px-1">
        <h3 className="text-xs font-bold text-red-400/70 tracking-wide uppercase">{text.play.handEnemy}</h3>
        <span className="text-xs text-red-400/50">{formatHandCount(enemy.slots.length - restingCount)}</span>
        {restingCount > 0 && <span className="text-xs text-red-400/40">{text.play.used} {restingCount}</span>}
      </div>
      <div className="grid grid-cols-[repeat(3,clamp(72px,calc(15.625vw_-_88px),130px))] gap-2 min-[1400px]:gap-3">
        {enemy.slots.map(({ card, candidates, resting }, i) => {
          if (!card) {
            return (
              <div
                key={i}
                className="flex aspect-[5/8] flex-col items-center justify-center gap-1.5 rounded-md border border-red-400/20 bg-[radial-gradient(circle_at_50%_35%,#2a1c1c_0%,#120d0d_75%)] px-1.5 text-center"
              >
                <span className="font-cinzel text-3xl font-bold text-red-400/40">?</span>
                <span className="text-[11px] font-bold text-red-300/80">{text.play.hiddenCard}</span>
                {candidates.map((c) => (
                  <span key={c.id} className="line-clamp-2 text-[11px] leading-tight text-white/70">{c.nickname}</span>
                ))}
              </div>
            );
          }
          const isCaptain = card.id === enemy.captainId;
          const isScouted = scoutedCardId === card.id;
          const isDeployed = isClash && aiSelectedCardId === card.id;
          return (
            <div
              key={i}
              className={`@container relative ${resting ? "opacity-30 grayscale pointer-events-none" : ""} ${isDeployed ? "ring-1 ring-red-400/50 rounded-md animate-fade-in" : ""} ${isScouted ? SCOUT_RING : ""}`}
            >
              <BattleCard
                card={card} mode="target" disabled
                onInfo={onCardInfo && !resting ? () => onCardInfo(card.id) : undefined}
                isCaptain={isCaptain}
                onCaptainInfo={onShowCaptainInfo}
              />
              {resting && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <span className="text-[10px] font-bold text-white/50 bg-black/60 border border-white/10 px-2 py-0.5 rounded">{text.play.used}</span>
                </div>
              )}
              {isScouted && (
                <span className="absolute -top-2 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded bg-red-600 px-2 py-0.5 text-[11px] font-bold text-white pointer-events-none">{text.play.scoutDeploy}</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

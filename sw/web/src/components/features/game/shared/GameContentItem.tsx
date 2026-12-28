/*
  파일명: components/features/game/shared/GameContentItem.tsx
  기능: 게임 결과 콘텐츠 행 아이템
  책임: TrackerResult, DawnResult 공통 콘텐츠 행. 클릭 시 리뷰 모달 또는 상세 페이지 이동
*/
"use client";

import { useState } from "react";
import ContentCover from "@/components/ui/ContentCover";
import NoEditionBadge from "@/components/ui/NoEditionBadge";
import type { TitleBadge } from "@/lib/utils/content-locale";
import { Link } from "@/i18n/navigation";
import { Book, Film, Gamepad2, Music } from "lucide-react";
import { getCategoryByDbType } from "@/constants/categories";
import ContentReviewModal from "./ContentReviewModal";

const TYPE_ICONS: Record<string, typeof Book> = {
  BOOK: Book,
  VIDEO: Film,
  GAME: Gamepad2,
  MUSIC: Music,
};

const SIZE_CONFIG = {
  sm: {
    container: "gap-2 px-2.5 py-1.5",
    thumb: "h-8 w-6",
    thumbSizes: "24px",
    thumbIcon: 12,
    title: "text-xs",
    creator: "text-[10px]",
    typeIcon: 12,
  },
  md: {
    container: "gap-2.5 px-3 py-2",
    thumb: "h-10 w-8",
    thumbSizes: "32px",
    thumbIcon: 14,
    title: "text-sm",
    creator: "text-xs",
    typeIcon: 14,
  },
} as const;

export interface GameContentItemProps {
  contentId: string;
  title: string;
  titleBadge?: TitleBadge | null;
  creator?: string | null;
  thumbnailUrl?: string | null;
  type: string;
  review?: string | null;
  sourceUrl?: string | null;
  ownerNickname?: string;
  size?: "sm" | "md";
  /** 외부에서 클릭 핸들링 시 모달 대신 호출 */
  onClickOverride?: () => void;
}

export default function GameContentItem({
  contentId,
  title,
  titleBadge,
  creator,
  thumbnailUrl,
  type,
  review,
  sourceUrl,
  ownerNickname,
  size = "md",
  onClickOverride,
}: GameContentItemProps) {
  const [showReview, setShowReview] = useState(false);
  const Icon = TYPE_ICONS[type] ?? Book;
  const cfg = SIZE_CONFIG[size];

  const hasReview = !!review;
  const contentDetailUrl = `/content/${contentId}?category=${getCategoryByDbType(type)?.id || "book"}`;

  // 판본 배지가 버튼이라 줄 전체를 버튼·링크로 감싸지 않고, 덮는 조작 요소를 형제로 둔다
  const rowClass = `relative isolate flex items-center ${cfg.container} w-full rounded-lg border border-white/10 bg-black/20 hover:bg-white/5 text-left`;
  const inner = (
    <>
      <div
        className={`relative ${cfg.thumb} shrink-0 rounded overflow-hidden bg-bg-secondary`}
      >
        <ContentCover src={thumbnailUrl} alt={title} sizes={cfg.thumbSizes} fallback={
          <div className="flex h-full w-full items-center justify-center">
            <Icon size={cfg.thumbIcon} className="text-text-secondary" />
          </div>
        } />
      </div>
      <div className="min-w-0 flex-1">
        <p className={`${cfg.title} font-bold text-white truncate`}>
          <NoEditionBadge contentType={type} badge={titleBadge} className="relative z-10" />
          {title}
        </p>
        {creator && (
          <p className={`${cfg.creator} text-text-secondary truncate`}>
            {creator}
          </p>
        )}
      </div>
      <Icon size={cfg.typeIcon} className="shrink-0" />
    </>
  );

  if (hasReview) {
    return (
      <>
        <div className={rowClass}>
          {inner}
          <button
            type="button"
            aria-label={title}
            onClick={() => onClickOverride ? onClickOverride() : setShowReview(true)}
            className="absolute inset-0 cursor-pointer rounded-lg"
          />
        </div>
        {!onClickOverride && (
          <ContentReviewModal
            contentType={type}
            isOpen={showReview}
            onClose={() => setShowReview(false)}
            title={title}
            titleBadge={titleBadge}
            creator={creator}
            review={review}
            sourceUrl={sourceUrl}
            ownerNickname={ownerNickname}
            contentDetailUrl={contentDetailUrl}
          />
        )}
      </>
    );
  }

  return (
    <div className={rowClass}>
      {inner}
      <Link
        href={contentDetailUrl}
        target="_blank"
        aria-label={title}
        className="absolute inset-0 rounded-lg"
      />
    </div>
  );
}

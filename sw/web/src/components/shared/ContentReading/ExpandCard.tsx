/*
  파일명: /components/shared/ContentReading/ExpandCard.tsx
  기능: 펼침 보기의 카드 한 장.
  책임: 표지와 작품 소개, 인물의 감상배경을 한 덩어리로 표시한다. 넓은 도서 카드는
        표지 오른쪽에서 소개와 감상을 이어 읽는다. 감상배경 칸은 채울 것이 없으면 뺀다.
        소개·감상배경 모두 상한(INLINE_READING_TEXT_MAX) 안이면 통째로 싣고,
        인터뷰 전사처럼 상한을 넘는 장문만 접어 모달로 보낸다.
        제목과 작품 선택 목록은 카드 밖의 ExpandDetailView가 맡는다.
*/ // ------------------------------
"use client";

import { memo, useState, type ReactNode } from "react";
import { Star } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import ContentCover from "@/components/ui/ContentCover";
import NoEditionBadge from "@/components/ui/NoEditionBadge";
import { isBookPurchaseAvailable } from "@/lib/books/bookShelf";
import { TYPE_ICONS } from "@/components/ui/cards/ContentCard/constants";
import ContentReadingBody from "@/components/shared/ContentReading/ContentReadingBody";
import ContentReadingText from "@/components/ui/ContentReadingText";
import ContentCoverLink from "@/components/shared/ContentCoverLink";
import ContentTextModal from "@/components/ui/ContentTextModal";
import Button from "@/components/ui/Button";
import { getCategoryByDbType } from "@/constants/categories";
import { getLocalizedContent } from "@/lib/utils/editions";
import type { UserContentWithContent } from "@/actions/contents/getMyContents";
import type { ContentBrief } from "@/actions/contents/getContentBrief";

import { fitsInlineReadingText } from "@/constants/readingText";

import { resolveContentIntroFullText } from "@/components/shared/ContentReading/contentIntroText";
import ContentIntro from "@/components/shared/ContentReading/ContentIntro";
import { resolveAppreciationText } from "@/components/shared/ContentReading/contentReadingData";
import { MusicDetails } from "./ContentMetaDetails";
import ReviewScrollBox, { REVIEW_PREVIEW_TEXT_CLASS } from "./ReviewScrollBox";
import ContentPurchaseAction from "@/components/features/commerce/ContentPurchaseAction";
import { toAffiliateLinks } from "@/constants/affiliatePlatforms";


interface ExpandCardProps {
  item: UserContentWithContent;
  brief: ContentBrief | null;
  isBriefLoading: boolean;
  isRecordLoading: boolean;
  hasBriefError: boolean;
  hasRecordError: boolean;
  onRetryBrief: () => void;
  onRetryRecord: () => void;
  /** 화면에 지금 떠 있는 카드인지. 옆에 대기 중인 카드는 표지를 서둘러 받지 않는다 */
  isActive: boolean;
  /** 이 감상배경을 남긴 인물 이름 */
  ownerNickname?: string;
  ownerAvatarUrl?: string | null;
  /** 한 작품씩 읽는 홈 책장에서는 소개와 감상을 접지 않는다. */
  expanded?: boolean;
  /** 소개와 감상 사이에 넣는 인물 정보 행. */
  reviewHeader?: ReactNode;
  /** 홈에서 표지를 중앙 주인공으로 이미 표시한 경우 소개·감상만 이어 붙인다. */
  showMedia?: boolean;
  /** 작품 소개를 본문 대신 버튼으로 열 때 사용한다. */
  introductionMode?: "inline" | "modal";
  showIntroduction?: boolean;
  /** 돌판 책장에서는 입체 연출 없이 표지 그림만 건다. */
  flatCover?: boolean;
}

function ExpandCard({
  item,
  brief,
  isBriefLoading,
  isRecordLoading,
  hasBriefError,
  hasRecordError,
  onRetryBrief,
  onRetryRecord,
  isActive,
  ownerNickname,
  expanded = false,
  reviewHeader,
  showMedia = true,
  introductionMode = "inline",
  showIntroduction = true,
  flatCover = false,
}: ExpandCardProps) {
  const locale = useLocale();
  // 감상문 관련 문구(출처·스포일러·원문 안내)는 목록 카드와 같은 묶음을 쓴다
  const t = useTranslations("content");
  const tExpand = useTranslations("archiveSearch");
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);

  const { title, creator } = getLocalizedContent(item.content, locale);
  const { text: review, originalLanguage: reviewIsOriginalLanguage } = resolveAppreciationText(locale, item.review, item.review_en);
  const isSpoiler = item.is_spoiler ?? false;
  /* 인터뷰 전사 급 장문만 접어 모달로 보낸다. 그 외 감상배경은 통째로 보인다 */
  const reviewTooLong = !expanded && !!review && !fitsInlineReadingText(review, locale);
  /* 소개가 상한 안이면 통째로 싣는다 — 카드 격자도 그 길이를 따라 늘어야 해서 contain-size를 뗀다.
     상한을 넘는 장문만 칸 높이에 가둬 자른다 */
  const introFitsInline = !showIntroduction || expanded || fitsInlineReadingText(resolveContentIntroFullText(brief), locale);
  const canExpandReview = !hasRecordError && !isRecordLoading && !!review && !isSpoiler;
  /* 감상배경 칸은 채울 것(글·별점·출처)이나 보여 줄 상태(불러오는 중·실패)가 하나도
     없을 때만 통째로 뺀다 — 소개만 남은 카드가 된다 */
  const showReview = hasRecordError || isRecordLoading || !!review || isSpoiler
    || (item.rating != null && item.rating > 0) || !!item.source_url;
  const reviewHeading = ownerNickname ? tExpand("expandReviewOf", { name: ownerNickname }) : tExpand("expandReview");
  const reviewBody = review ? <ContentReadingBody kind="review" label={tExpand("expandReview")}
    text={review} sourceUrl={item.source_url} textLayout={reviewHeader ? "prose" : undefined} /> : null;
  const category = getCategoryByDbType(item.content.type)?.id ?? "book";
  const coverUrl = item.content.thumbnail_url;
  const purchaseLinks = toAffiliateLinks(item.content.affiliate_url);
  const hasBookPurchase = item.content.type === "BOOK" && isBookPurchaseAvailable({ titleBadge: item.content.title_badge });
  const combineBookReading = showMedia && hasBookPurchase && !reviewHeader;
  const musicDetails = item.content.type === "MUSIC" && !isBriefLoading
    && brief?.contentId === item.content_id && brief.category === "music" && brief.metadata ? (
      <div className="clear-both pt-4 sm:pt-5">
        <MusicDetails key={item.content_id} metadata={brief.metadata} mediaEnabled={isActive} />
      </div>
    ) : null;

  const reviewSection = showReview && (
        <section data-expand-review aria-label={reviewHeading} className={!showIntroduction ? "min-w-0 py-1" : combineBookReading
          ? "clear-both -mx-3 mt-5 border-t-2 border-accent/25 bg-accent/[0.04] px-3 py-5 sm:col-span-2 sm:-mx-4 sm:mt-0 sm:px-4 md:-mx-5 md:px-5 md:py-6 lg:col-span-1 lg:col-start-2 lg:row-start-2 lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0"
          : reviewHeader ? "border-t border-accent/25 bg-accent/[0.04]" : `flow-root border-t-2 border-accent/25 bg-accent/[0.04] px-3 py-5 sm:px-4 md:grid ${expanded ? "md:grid-cols-1" : "md:grid-cols-[12rem_minmax(0,1fr)]"} md:gap-x-5 md:px-5 md:py-6`}>
          <div className={reviewHeader ? "p-4 md:p-5" : "contents"}>
          <div className={`min-w-0 ${expanded || reviewHeader ? "md:col-start-1" : "md:col-start-2"} mx-auto w-full max-w-[var(--reading-preview-max-width,100%)]`}>
            {reviewHeader && <header className="mb-3">{reviewHeader}</header>}
            {item.rating != null && item.rating > 0 && (
              <span className="mb-2 flex items-center justify-center gap-1.5 text-sm font-medium text-text-secondary">
                <Star size={13} className="fill-yellow-500 text-yellow-500" />
                {item.rating.toFixed(1)}
              </span>
            )}

          {hasRecordError ? (
            <div role="alert" className="rounded-lg border border-red-400/25 bg-red-400/[0.06] p-4 text-sm text-text-secondary">
              <p>{tExpand("loadFailed")}</p>
              <Button type="button" variant="secondary" size="sm" className="mt-3" onClick={onRetryRecord}>
                {tExpand("retry")}
              </Button>
            </div>
          ) : isRecordLoading ? (
            <div aria-hidden className="space-y-2 py-1">
              <div className="h-3 w-full animate-pulse rounded bg-white/[0.06]" />
              <div className="h-3 w-11/12 animate-pulse rounded bg-white/[0.06]" />
              <div className="h-3 w-4/5 animate-pulse rounded bg-white/[0.06]" />
            </div>
          ) : review && !isSpoiler ? (
            <>
              {reviewIsOriginalLanguage && (
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200">
                  {t("reviewModal.originalLanguage")}
                </p>
              )}
              {reviewTooLong ? (
                <ReviewScrollBox
                  onOpen={() => setIsReviewModalOpen(true)}
                  openLabel={tExpand("expandReviewExpand")}
                  fadeWhenFits={false}
                >
                  {reviewBody}
                </ReviewScrollBox>
              ) : (
                <div className="mx-auto min-w-0 w-full max-w-[var(--reading-preview-max-width,100%)]">
                  {reviewHeader ? (
                    <ContentReadingText text={review} tone="secondary" size="compact">
                      {reviewBody}
                    </ContentReadingText>
                  ) : (
                    <div className={REVIEW_PREVIEW_TEXT_CLASS}>
                      {reviewBody}
                    </div>
                  )}
                </div>
              )}
            </>
          ) : null}

          {!hasRecordError && !isRecordLoading && review && isSpoiler && (
            <div className="rounded-lg border border-white/5 bg-white/5 px-4 py-6 text-center text-sm text-text-secondary">
              {t("reviewModal.spoiler")}
            </div>
          )}

          {!hasRecordError && !isRecordLoading && !review && <p className="text-sm italic text-text-tertiary">{t("reviewModal.noReview")}</p>}
          </div>
          </div>
        </section>
  );

  return (
    <>
      <article className="flex w-full shrink-0 flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-bg-card">
        {/* 넓은 도서 카드는 표지·구매를 왼쪽에, 소개·감상을 오른쪽에 묶는다. */}
        <div className={showMedia ? `flow-root p-3 [--intro-media-height:198px] sm:grid sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-4 sm:p-4 md:gap-x-5 md:p-5 ${combineBookReading ? "sm:items-start lg:grid-rows-[auto_1fr]" : "md:grid-rows-[min-content_1fr] md:gap-y-2"}` : "p-4 md:p-5"}>
          {/* 모바일은 본문이 이 묶음을 감싸 흐른다. 본문의 fade mask보다 위에 두어 상세 이동·구매 클릭을 지킨다. */}
          {showMedia && <div data-testid="expand-media" className={`relative z-10 float-start me-4 w-[8.5rem] sm:static sm:z-auto ${combineBookReading ? "sm:col-start-1 sm:row-start-1 sm:me-0 sm:flex sm:w-full sm:flex-col sm:gap-2 lg:row-span-2" : "sm:contents"}`}>
          <div data-testid="expand-cover" className="relative w-full shrink-0">
            <ContentCoverLink
              flat={flatCover}
              href={`/content/${item.content_id}?category=${category}`}
              title={title}
              imageSrc={coverUrl}
              contentType={item.content.type}
              className="h-[204px] w-full rounded-lg border border-white/10 bg-bg-secondary shadow-lg hover:border-accent/50 sm:h-72"
            >
              {(!coverUrl || isActive) && <ContentCover
                src={coverUrl} alt={title} ContentIcon={TYPE_ICONS[item.content.type]}
                sizes="(max-width: 639px) 136px, 192px" className="object-contain" loading="eager"
              />}
            </ContentCoverLink>
            <NoEditionBadge contentType={item.content.type} variant="cover" badge={item.content.title_badge} />
          </div>

          <ContentPurchaseAction contentId={item.content_id} type={item.content.type} placement="library-expand"
            title={title} creator={creator} thumbnail={coverUrl} links={purchaseLinks}
            enabled={item.content.type === "BOOK" ? hasBookPurchase : isActive}
            className="mt-1 w-full sm:col-span-1 sm:col-start-1 sm:row-start-2 sm:mt-0 sm:self-start" />
          </div>}

          {/* 상한 안의 소개는 통째로 늘어나고, 상한을 넘는 장문만 제 높이를 내지 않고(contain-size)
              표지 열이 정한 높이만큼 채워 접힌다 — 버튼이 표지 바로 밑에 붙기 위해서다(ContentIntro).
              모바일은 float를 감싸도록 일반 블록 흐름을 유지한다 */}
          <div className={showMedia ? `min-w-0 sm:col-start-2 sm:row-start-1 ${introFitsInline || musicDetails ? "" : combineBookReading ? "sm:h-72 sm:contain-size" : "sm:contain-size"} ${combineBookReading ? "" : "md:row-span-2"} md:mx-auto md:w-full md:max-w-[var(--reading-preview-max-width,100%)]` : "mx-auto w-full min-w-0 max-w-[var(--reading-preview-max-width,100%)]"}>
            {showIntroduction ? (hasBriefError ? (
              <div role="alert" className="flow-root rounded-lg border border-red-400/25 bg-red-400/[0.06] p-4 text-sm text-text-secondary">
                <p>{tExpand("expandIntroLoadFailed")}</p>
                <Button type="button" variant="secondary" size="sm" className="mt-3" onClick={onRetryBrief}>
                  {tExpand("retry")}
                </Button>
              </div>
            ) : (
              <div className={musicDetails ? `sm:flex sm:flex-col ${introFitsInline ? "" : "sm:h-72"}` : "sm:flex sm:h-full sm:flex-col"}>
                <div className="sm:flex sm:min-h-0 sm:flex-1 sm:flex-col">
                  <ContentIntro brief={brief} category={category} isLoading={isBriefLoading} expanded={expanded} textLayout={reviewHeader ? "prose" : undefined} mode={introductionMode} />
                </div>
              </div>
            )) : reviewSection}
            {musicDetails}
          </div>
          {showIntroduction && combineBookReading && reviewSection}
        </div>

        {showIntroduction && !combineBookReading && reviewSection}

      </article>

      {isReviewModalOpen && canExpandReview ? (
        <ContentTextModal
          isOpen
          onClose={() => setIsReviewModalOpen(false)}
          title={reviewHeading}
          readingLabel={tExpand("expandReview")}
          text={review}
          tone="review"
          source={
            item.source_url
              ? { href: item.source_url, label: t("reviewModal.source") }
              : undefined
          }
          notice={
            reviewIsOriginalLanguage || !item.source_url ? (
              <>
                {reviewIsOriginalLanguage && (
                  <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-amber-200">
                    {t("reviewModal.originalLanguage")}
                  </p>
                )}
                {!item.source_url && (
                  <p className="mb-3 text-sm font-semibold text-red-500">
                    {t("reviewModal.noSource")}
                  </p>
                )}
              </>
            ) : undefined
          }
        />
      ) : null}
    </>
  );
}

export default memo(ExpandCard);

/*
  펼침 보기의 선택 상태와 배치를 조율한다.
  인물 리뷰 목록은 작품 제목에서 여는 공용 모달로 본문과 분리한다.
  캐러셀·스와이프 없이 목록이나 이전·다음 버튼으로 본문을 즉시 교체한다.
*/
"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";

import type { UserContentWithContent } from "@/actions/contents/getMyContents";
import type { ContentBrief } from "@/actions/contents/getContentBrief";
import type { CategoryId } from "@/constants/categories";
import type { ContentTypeCounts } from "@/types/content";
import { LIBRARY_DETAIL_FRAME_CLASS } from "@/components/shared/LibraryDetailNavigation";
import BookShelfSlab from "@/components/shared/BookShelf/BookShelfSlab";
import { BookShelfSlabPlaque } from "@/components/shared/BookShelf/BookShelfSlabHeading";
import slab from "@/components/shared/BookShelf/BookShelfSlab.module.css";
import { buildExpandPresentation } from "./buildExpandPresentation";
import ExpandCard from "@/components/shared/ContentReading/ExpandCard";
import MobileIndexModal from "./MobileIndexModal";
import { getExpandIndexNavigationOrder } from "./groupExpandIndexItems";
import {
  ExpandArrowButton,
  ExpandBottomNavigation,
  ExpandTitleHeader,
} from "./ExpandNavigation";
import { useContentBrief } from "@/components/shared/ContentReading/useContentBrief";
import { useCelebContentRecord } from "@/components/shared/ContentReading/useCelebContentRecord";
import { useExpandIndexSelection } from "./useExpandIndexSelection";
import { useHeldHeight } from "./useHeldHeight";
import type { ContentFocusRequest } from "../types";
import { topOverlayBottom } from "@/lib/utils/topOverlayBottom";
import LibraryShelfUtilities from "@/components/shared/LibraryShelfUtilities";
import LibraryShelfLazyItem from "@/components/shared/LibraryShelfLazyItem";

/** 화살표를 누른 직후로 볼 시간. 이보다 늦게 온 선택 변화는 화살표가 부른 것이 아니다 */
const REVEAL_WINDOW_MS = 400;

interface ExpandDetailViewProps {
  items: UserContentWithContent[];
  ownerNickname?: string;
  ownerAvatarUrl?: string | null;
  isActive?: boolean;
  initialContentBrief?: ContentBrief | null;
  initialContentRecord?: UserContentWithContent;
  celebId?: string;
  /** 인물 상세의 감상 책장이면 참고도서 책장과 같은 돌판에 끼운다. 회원 서가는 기본 틀을 쓴다. */
  framedInSlab?: boolean;
  /** Shared list-index preference from the archive control bar. */
  expandIndexPreference?: boolean | null;
  titlePulseRequest?: number;
  onExpandIndexPreferenceChange?: (preference: boolean) => void;
  activeCategory?: CategoryId;
  categoryCounts?: ContentTypeCounts | null;
  onCategoryChange?: (category: CategoryId) => void;
  isContentRefreshing?: boolean;
  /** 지금 펼쳐 보는 작품이 바뀔 때마다 알린다. "전체 보기"가 같은 자리에서 이어지게 쓴다 */
  onActiveContentChange?: (contentId: string | null, index: number) => void;
  focusRequest?: ContentFocusRequest;
  showUtilities?: boolean;
  showNavigation?: boolean;
  recordsAction?: ReactNode;
}

export default function ExpandDetailView({
  items,
  ownerNickname,
  ownerAvatarUrl,
  isActive = true,
  initialContentBrief,
  initialContentRecord,
  celebId,
  framedInSlab = false,
  expandIndexPreference,
  titlePulseRequest,
  onExpandIndexPreferenceChange,
  activeCategory,
  categoryCounts,
  onCategoryChange,
  isContentRefreshing,
  onActiveContentChange,
  focusRequest,
  showUtilities = true,
  showNavigation = true,
  recordsAction,
}: ExpandDetailViewProps) {
  const t = useTranslations("archiveSearch");
  const locale = useLocale();
  const [showAllItems, setShowAllItems] = useState(false);
  const indexId = useId();
  const presentation = useMemo(() => buildExpandPresentation(items, locale), [items, locale]);
  const navigationOrder = useMemo(
    () => getExpandIndexNavigationOrder(presentation.groups),
    [presentation.groups],
  );
  const indexLabels = useMemo(() => {
    return {
      list: t("expandIndexTitle"),
    };
  }, [t]);
  const total = items.length;
  // 제목·선택 표시는 즉시 바꾸되 긴 감상배경 본문 교체는 낮은 우선순위로 렌더한다.
  // 빠른 연속 선택에서는 중간 본문 렌더를 버리고 마지막 선택만 완성할 수 있다.
  const {
    collapsedGroupTypes,
    isIndexOpen,
    isLatestSelection,
    selectedContentId,
    selectedIndex,
    selectDirectly,
    selectNext,
    selectPrevious,
    toggleGroup,
    toggleIndex,
  } = useExpandIndexSelection({
    items,
    groups: presentation.groups,
    navigationOrder,
    controlledIndexPreference: expandIndexPreference,
    onIndexPreferenceChange: onExpandIndexPreferenceChange,
    focusRequest,
  });
  useEffect(() => {
    onActiveContentChange?.(selectedContentId, selectedIndex);
  }, [selectedContentId, selectedIndex, onActiveContentChange]);
  // 전체 매체에서는 유형별로 재정렬하므로 실제 「다음」 버튼과 같은 순서로 한 건 앞서 준비한다.
  const contentIds = useMemo(() => navigationOrder.map((index) => items[index].content_id), [items, navigationOrder]);
  const briefIndex = navigationOrder.indexOf(selectedIndex);
  const nextContentId = showNavigation && contentIds.length > 1
    ? contentIds[(briefIndex + 1) % contentIds.length] : undefined;
  const {
    contentId: loadedBriefContentId,
    brief: loadedBrief,
    isLoading: isBriefLoading,
    hasError: hasBriefError,
    retry: retryBrief,
  } = useContentBrief(
    contentIds,
    briefIndex,
    selectedContentId,
    isLatestSelection,
    isActive && !showAllItems,
    initialContentBrief,
    showNavigation,
  );
  const brief = loadedBriefContentId === selectedContentId ? loadedBrief : null;
  const selectedPlaceholder = items[selectedIndex];
  const {
    record,
    isLoading: isRecordLoading,
    hasError: hasRecordError,
    retry: retryRecord,
  } = useCelebContentRecord(
    celebId,
    selectedContentId,
    initialContentRecord,
    isActive && !showAllItems,
    nextContentId,
  );
  const selectedItem = record?.content_id === selectedContentId ? record : selectedPlaceholder;
  const isNavigationDisabled = total <= 1;
  /* 작품을 바꾸면 소개·기록이 오기 전까지 뼈대만 그려져 상자가 뼈대 크기로 줄었다 다시 늘어난다.
     그 사이엔 직전 카드의 높이를 그대로 붙들고, 두 응답이 다 온 뒤에 한 번만 새 높이로 옮긴다. */
  const cardRef = useHeldHeight(isBriefLoading || isRecordLoading);

  /* 작품을 넘기면 새 제목부터 읽어야 한다. 긴 감상배경을 내려 보던 중이라면 제목이 화면 위로
     밀려나 있어, 넘긴 뒤에도 이전 작품의 본문 자리를 그대로 보게 된다.
     카드가 화면보다 훨씬 길어 scrollIntoView의 "nearest"는 아래 가장자리로 맞춰 오히려 더 내려간다.
     위로 벗어났을 때만 위쪽으로 맞추고, 제목이 이미 보이면 화면을 건드리지 않는다. */
  const rootRef = useRef<HTMLElement>(null);
  const revealRequestedAtRef = useRef(0);
  const goPrevious = useCallback(() => {
    revealRequestedAtRef.current = performance.now();
    selectPrevious();
  }, [selectPrevious]);
  const goNext = useCallback(() => {
    revealRequestedAtRef.current = performance.now();
    selectNext();
  }, [selectNext]);

  /* 누른 그 자리에서 바로 재면 아직 이전 작품이 그려져 있어 스크롤이 엉뚱한 지점을 향한다.
     새 작품이 배치된 뒤(페인트 전)에 재고 한 번에 옮긴다. 부드럽게 밀면 그 사이 카드 높이가
     바뀌어 목표가 흔들리고 아래로 갔다 오는 것처럼 보인다 — 그래서 즉시 옮긴다.

     시각으로 재는 이유: 화살표를 눌러도 순회 대상이 하나뿐이면 고른 작품이 그대로라 이 자리가
     돌지 않는다. 참·거짓 표식이면 그 요청이 남아 있다가, 나중에 목차에서 고르거나 목록이
     뒤늦게 채워질 때 눌린 적 없는 화면이 튄다. 눌린 직후가 아니면 손대지 않는다. */
  useLayoutEffect(() => {
    const requestedAt = revealRequestedAtRef.current;
    revealRequestedAtRef.current = 0;
    if (requestedAt === 0 || performance.now() - requestedAt > REVEAL_WINDOW_MS) return;

    const root = rootRef.current;
    if (!root) return;
    const limit = topOverlayBottom(root) + 8;
    const { top } = root.getBoundingClientRect();
    if (top >= limit) return;
    window.scrollTo({ top: window.scrollY + top - limit, behavior: "instant" });
  }, [selectedIndex]);

  /* 키보드 ←→로도 넘긴다 — 긴 카드를 읽는 중간에도 작품을 바꿀 수 있어야 한다.
     입력 중이거나 대화상자·목록 상자가 열려 있으면 화살표는 그 자리의 조작으로 둔다 */
  useEffect(() => {
    if (!isActive || isNavigationDisabled || !showNavigation || showAllItems) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      if (document.querySelector('[role="dialog"], [role="listbox"]')) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;
      if (event.key === "ArrowLeft") goPrevious();
      else goNext();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isActive, isNavigationDisabled, goPrevious, goNext, showNavigation, showAllItems]);

  if (total === 0) return null;

  const utilities = showUtilities && <LibraryShelfUtilities showAllItems={showAllItems}
    onAllItemsChange={setShowAllItems} recordsAction={recordsAction} />;
  if (showAllItems) return <>
    {utilities}
    <div data-shelf-all-items className="space-y-6 [overflow-anchor:none]">
      {items.map((item, index) => <LibraryShelfLazyItem key={item.id} title={presentation.titles[index]}>
        <ExpandDetailView items={[item]} ownerNickname={ownerNickname} ownerAvatarUrl={ownerAvatarUrl} celebId={celebId} framedInSlab={framedInSlab} isActive={isActive}
          initialContentBrief={item.content_id === selectedContentId ? brief : undefined}
          initialContentRecord={record?.content_id === item.content_id ? record
            : initialContentRecord?.content_id === item.content_id ? initialContentRecord : undefined}
          showUtilities={false} showNavigation={false} />
      </LibraryShelfLazyItem>)}
    </div>
  </>;

  /* 돌판에서는 명판이 앞뒤 이동을 맡아 양옆·아래 화살표를 두지 않는다. */
  const showRails = showNavigation && !framedInSlab;
  const detail = (
    <section
      ref={rootRef}
      data-expand-item-count={total}
      data-expand-content-id={selectedContentId}
      tabIndex={-1}
      className={`${showRails ? LIBRARY_DETAIL_FRAME_CLASS : "overflow-hidden rounded-xl border border-white/20 bg-bg-card"} ${framedInSlab ? slab.detail : ""} scroll-mt-[var(--layer-celeb-heading-bottom,80px)] outline-none`}
    >
      {showRails && <ExpandArrowButton
        direction="previous"
        label={t("expandPrev")}
        disabled={isNavigationDisabled}
        placement="desktop"
        onClick={goPrevious}
      />}
      {framedInSlab && <BookShelfSlabPlaque title={presentation.titles[selectedIndex]} creator={presentation.creators[selectedIndex]}
        badge={presentation.titleBadges[selectedIndex]} previousLabel={t("expandPrev")} nextLabel={t("expandNext")}
        disabled={isNavigationDisabled} onPrevious={goPrevious} onNext={goNext}
        list={showNavigation ? { label: indexLabels.list, isOpen: isIndexOpen, indexId, onToggle: toggleIndex } : undefined} />}
      {!framedInSlab && <ExpandTitleHeader
        title={presentation.titles[selectedIndex]}
        titleBadge={presentation.titleBadges[selectedIndex]}
        creator={presentation.creators[selectedIndex]}
        previousLabel={t("expandPrev")}
        nextLabel={t("expandNext")}
        disabled={isNavigationDisabled}
        onPrevious={goPrevious}
        onNext={goNext}
        hideArrows={!showNavigation}
        indexControl={showNavigation && activeCategory !== undefined ? {
          label: indexLabels.list,
          isOpen: isIndexOpen,
          indexId,
          onToggle: toggleIndex,
          pulseRequest: titlePulseRequest,
        } : undefined}
      />}

      <div
        data-testid="expand-detail-body"
        aria-busy={isBriefLoading || isRecordLoading}
        className="col-start-1 row-start-2 min-w-0 md:col-start-2"
      >
        <div ref={cardRef} className="[&>article]:rounded-none [&>article]:border-0">
          <ExpandCard
            key={selectedItem.id}
            item={selectedItem}
            brief={brief}
            isBriefLoading={isBriefLoading}
            isRecordLoading={isRecordLoading}
            hasBriefError={hasBriefError}
            hasRecordError={hasRecordError}
            onRetryBrief={retryBrief}
            onRetryRecord={retryRecord}
            isActive={isActive}
            ownerNickname={ownerNickname}
            ownerAvatarUrl={ownerAvatarUrl}
            showIntroduction
            flatCover={framedInSlab}
          />
        </div>
        {/* 소개와 감상 배경을 통째로 싣는 한 덩어리라 카드가 길다 — 다 읽은 자리에서 바로
            이전·다음으로 넘어가게 카드 아래에 이동 바를 둔다. 넓은 화면의 양옆 화살표와 함께 둔다 */}
        {showRails && <ExpandBottomNavigation
          label={t("expandBottomNavigation")}
          previousLabel={t("expandPrev")}
          nextLabel={t("expandNext")}
          disabled={isNavigationDisabled}
          showOnDesktop
          onPrevious={goPrevious}
          onNext={goNext}
        />}
      </div>

      {showRails && <ExpandArrowButton
        direction="next"
        label={t("expandNext")}
        disabled={isNavigationDisabled}
        placement="desktop"
        onClick={goNext}
      />}

      {isIndexOpen && (
        <MobileIndexModal
          groups={presentation.groups}
          indexId={indexId}
          labels={indexLabels}
          collapsedGroupTypes={collapsedGroupTypes}
          selectedIndex={selectedIndex}
          activeCategory={activeCategory}
          categoryCounts={categoryCounts}
          onCategoryChange={onCategoryChange}
          isContentRefreshing={isContentRefreshing}
          onToggleGroup={toggleGroup}
          onSelect={selectDirectly}
          onClose={toggleIndex}
        />
      )}
    </section>
  );

  return <>
    {utilities}
    {framedInSlab && <BookShelfSlab>{detail}</BookShelfSlab>}
    {!framedInSlab && detail}
  </>;
}

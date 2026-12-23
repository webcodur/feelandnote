/* 콘텐츠 라이브러리의 화면 상태와 파생 목록을 조합한다. */
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale } from "next-intl";
import { addContent } from "@/actions/contents/addContent";
import { CATEGORIES, type CategoryId } from "@/constants/categories";
import { LIBRARY_PAGE_SIZE } from "@/constants/contentLibrary";

import {
  filterAndSortContents,
  formatMonthLabel,
  groupByMonth,
  mapPublicToUserContent,
  type ReviewFilter,
  type SortOption,
  type UseContentLibraryOptions,
  type ViewMode,
} from "./contentLibraryTypes";
import { useContentLibraryData } from "./useContentLibraryData";
import { useContentLibraryDelete } from "./useContentLibraryDelete";
import { getInitialLibraryCategory } from "./contentLibraryDataState";

export type { ContentLibraryMode, ReviewFilter, SortOption, ViewMode } from "./contentLibraryTypes";

export function useContentLibrary(options: UseContentLibraryOptions = {}) {
  const locale = useLocale();
  const {
    maxItems,
    compact = false,
    mode = "owner",
    ownerKind = "member",
    targetUserId,
    initialSearchQuery = "",
    defaultViewMode,
    defaultPageSize,
    initialContents,
    initialOwnContents,
    initialContentBrief,
    activeTab: controlledTab,
  } = options;
  const isViewer = mode === "viewer";
  const initialContentRecord = useMemo(() => {
    if (ownerKind !== "celeb" || !targetUserId || !initialContents?.items[0]) return undefined;
    return mapPublicToUserContent([initialContents.items[0]], targetUserId)[0];
  }, [initialContents, ownerKind, targetUserId]);
  const [pickedTab, setActiveTabState] = useState<CategoryId>(
    getInitialLibraryCategory(ownerKind, initialContents),
  );
  const activeTab = controlledTab ?? pickedTab;
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSizeState] = useState(defaultPageSize ?? LIBRARY_PAGE_SIZE);
  const [sortOption, setSortOptionState] = useState<SortOption>("recent");
  const [reviewFilter, setReviewFilterState] = useState<ReviewFilter>("all");
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery);
  const [appliedSearchQuery, setAppliedSearchQuery] = useState(initialSearchQuery);
  const [collapsedMonths, setCollapsedMonths] = useState<Set<string>>(new Set());
  const [pickedViewMode, setPickedViewMode] = useState<ViewMode | null>(null);
  // 인물 서가는 펼침으로 고정한다. 목록형은 감상 기록 전체 보기 페이지가 맡는다.
  const viewMode: ViewMode = ownerKind === "celeb"
    ? "expand"
    : pickedViewMode ?? defaultViewMode ?? "list";
  const data = useContentLibraryData({
    activeTab,
    appliedSearchQuery,
    compact,
    currentPage,
    defaultPageSize: defaultPageSize ?? LIBRARY_PAGE_SIZE,
    initialContents,
    initialOwnContents,
    initialSearchQuery,
    isViewer,
    maxItems,
    ownerKind,
    pageSize,
    reviewFilter,
    sortOption,
    targetUserId,
    viewMode,
  });
  const filteredAndSortedContents = useMemo(
    () => filterAndSortContents(
      data.contents,
      sortOption,
      ownerKind === "celeb" && locale === "ko",
    ),
    [data.contents, locale, ownerKind, sortOption],
  );
  const groupedByMonthData = useMemo(
    () => groupByMonth(filteredAndSortedContents),
    [filteredAndSortedContents],
  );
  const monthKeys = useMemo(() => Object.keys(groupedByMonthData), [groupedByMonthData]);
  const isAllCollapsed = useMemo(
    () => monthKeys.length > 0 && monthKeys.every((key) => collapsedMonths.has(key)),
    [collapsedMonths, monthKeys],
  );
  const setActiveTab = useCallback((value: CategoryId) => {
    setActiveTabState(value);
    setCurrentPage(1);
  }, []);
  useEffect(() => {
    if (ownerKind !== "celeb") return;
    const category = new URLSearchParams(window.location.search).get("category");
    const frame = requestAnimationFrame(() => { if (CATEGORIES.some(item => item.id === category)) setActiveTab(category as CategoryId); });
    return () => cancelAnimationFrame(frame);
  }, [ownerKind, setActiveTab]);
  const setPageSize = useCallback((value: number) => {
    setPageSizeState(value);
    setCurrentPage(1);
  }, []);
  const setSortOption = useCallback((value: SortOption) => {
    setSortOptionState(value);
    setCurrentPage(1);
  }, []);
  const setReviewFilter = useCallback((value: ReviewFilter) => {
    setReviewFilterState(value);
    setCurrentPage(1);
  }, []);
  const executeSearch = useCallback(() => {
    // 공백만 남은 검색대로 검색하면 초기화다. 검색어 칸도 같이 비워 공백 검색이 남지 않게 한다.
    const nextQuery = searchQuery.trim().length === 0 ? "" : searchQuery;
    setSearchQuery(nextQuery);
    setAppliedSearchQuery(nextQuery);
    setCurrentPage(1);
  }, [searchQuery]);
  const clearSearch = useCallback(() => {
    setSearchQuery("");
    setAppliedSearchQuery("");
    setCurrentPage(1);
  }, []);
  const applySearchQuery = useCallback((query: string) => {
    setSearchQuery(query);
    setAppliedSearchQuery(query);
    setCurrentPage(1);
  }, []);

  const toggleMonth = useCallback((monthKey: string) => {
    setCollapsedMonths((previous) => {
      const next = new Set(previous);
      if (next.has(monthKey)) next.delete(monthKey);
      else next.add(monthKey);
      return next;
    });
  }, []);
  const expandAll = useCallback(() => setCollapsedMonths(new Set()), []);
  const collapseAll = useCallback(() => setCollapsedMonths(new Set(monthKeys)), [monthKeys]);

  const deletion = useContentLibraryDelete(data.contents, data.setContents, data.loadContents);
  const currentContents = data.contents;
  const setSavedContentIds = data.setSavedContentIds;

  const handleAddContent = useCallback(async (contentId: string) => {
    const item = currentContents.find((content) => content.content_id === contentId);
    if (!item) return;
    const result = await addContent({
      id: item.content_id,
      type: item.content.type,
      title: item.content.title,
      creator: item.content.creator ?? undefined,
      thumbnailUrl: item.content.thumbnail_url ?? undefined,
    });
    if (result.success) {
      setSavedContentIds((previous) => new Set([...(previous ?? []), contentId]));
    }
  }, [currentContents, setSavedContentIds]);

  return {
    isViewer,
    ...data,
    activeTab,
    setActiveTab,
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    sortOption,
    setSortOption,
    reviewFilter,
    setReviewFilter,
    viewMode,
    setViewMode: setPickedViewMode,
    initialContentBrief,
    initialContentRecord,
    searchQuery,
    setSearchQuery,
    appliedSearchQuery,
    executeSearch,
    clearSearch,
    applySearchQuery,
    collapsedMonths,
    filteredAndSortedContents,
    groupedByMonth: groupedByMonthData,
    monthKeys,
    isAllCollapsed,
    toggleMonth,
    expandAll,
    collapseAll,
    formatMonthLabel,
    handleAddContent,
    handleDelete: deletion.openDeleteModal,
    ...deletion,
  };
}

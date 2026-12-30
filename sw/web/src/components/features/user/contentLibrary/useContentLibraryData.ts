"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { getCelebContentCounts, getContentCounts, getUserContentCounts } from "@/actions/contents/getContentCounts";
import { checkContentsSaved } from "@/actions/contents/getMyContentIds";
import { getMyContents, type UserContentWithContent } from "@/actions/contents/getMyContents";
import {
  getPublicCelebContents,
  getPublicViewerContents,
} from "@/actions/contents/getUserContents";
import { getPublicCelebContentIndex } from "@/actions/contents/getCelebContentExpand";
import { useNearSection } from "@/components/ui/pending/nearSection";
import type { ContentTypeCounts } from "@/types/content";

import { mapPublicToUserContent } from "./contentLibraryTypes";
import {
  createContentRequest,
  createLibrarySeed,
  isInitialSeedQuery,
  resolveDatasetPresentation,
  type ContentDatasetMode,
  type ContentLibraryDataOptions,
} from "./contentLibraryDataState";
import { createContentDatasetKey, type ContentDatasetSnapshot } from "./contentLibraryDataCache";

export { resolveDatasetPresentation };

const MAX_COUNT_REQUEST_ATTEMPTS = 3;
const COUNT_RETRY_DELAY_MS = 250;

export function useContentLibraryData(options: ContentLibraryDataOptions) {
  const t = useTranslations("archiveSearch");
  const {
    activeTab,
    appliedSearchQuery,
    compact,
    currentPage,
    isViewer,
    maxItems,
    ownerKind,
    pageSize,
    reviewFilter,
    sortOption,
    targetUserId,
    viewMode,
  } = options;
  const isNear = useNearSection();
  const [seed] = useState(() => createLibrarySeed(options));
  // 조회 조건별로 받은 자료를 붙들어, 같은 조건으로 돌아올 때 다시 요청하지 않는다.
  const datasetCacheRef = useRef<Map<string, ContentDatasetSnapshot> | null>(null);
  if (datasetCacheRef.current === null) datasetCacheRef.current = new Map();

  const [contents, setContents] = useState<UserContentWithContent[]>(seed?.contents ?? []);
  const [contentsMode, setContentsMode] = useState<ContentDatasetMode | null>(
    seed ? "seed" : null,
  );
  const [isLoading, setIsLoading] = useState(!seed);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [totalPages, setTotalPages] = useState(seed?.totalPages ?? 1);
  const [total, setTotal] = useState(seed?.total ?? 0);
  const [typeCounts, setTypeCounts] = useState<ContentTypeCounts | null>(null);
  const [typeCountsError, setTypeCountsError] = useState<string | null>(null);
  const [savedContentIds, setSavedContentIds] = useState<Set<string> | null>(null);
  const hasLoadedRef = useRef(seed !== null);
  const loadRequestIdRef = useRef(0);
  const countRequestIdRef = useRef(0);
  // 본인 기록은 뒤로 가기로 돌아오면 서버가 준 첫 화면이 옛 목록일 수 있어, 먼저 그리고 곧바로 다시 확인한다.
  const hasSeedForInitialQueryRef = useRef(seed !== null && options.isViewer);
  const savedContentIdsCacheRef = useRef(new Map<string, Set<string> | null>());

  const loadContents = useCallback(async (preferCache = false) => {
    const requestId = ++loadRequestIdRef.current;
    const requestedViewMode = viewMode;
    const request = createContentRequest({
      activeTab,
      appliedSearchQuery,
      compact,
      currentPage,
      maxItems,
      ownerKind,
      pageSize,
      reviewFilter,
      sortOption,
      viewMode,
    });
    const cacheKey = createContentDatasetKey({
      isViewer,
      ownerKind,
      request,
      targetUserId,
      viewMode: requestedViewMode,
    });
    const cached = preferCache ? datasetCacheRef.current?.get(cacheKey) : undefined;
    if (cached) {
      setContents(cached.contents);
      setContentsMode(cached.mode);
      setTotalPages(cached.totalPages);
      setTotal(cached.total);
      setError(null);
      setIsLoading(false);
      setIsRefreshing(false);
      return;
    }

    if (hasLoadedRef.current) setIsRefreshing(true);
    else setIsLoading(true);
    setError(null);
    try {
      let snapshot: ContentDatasetSnapshot;
      if (isViewer && targetUserId) {
        const result = ownerKind === "celeb" && requestedViewMode === "expand"
          ? await getPublicCelebContentIndex({ userId: targetUserId, ...request })
          : await (ownerKind === "celeb" ? getPublicCelebContents : getPublicViewerContents)({
              userId: targetUserId,
              ...request,
            });
        if (requestId !== loadRequestIdRef.current) return;
        snapshot = {
          contents: mapPublicToUserContent(result.items, targetUserId),
          mode: requestedViewMode,
          totalPages: result.totalPages,
          total: result.total,
        };
      } else {
        const result = await getMyContents(request);
        if (requestId !== loadRequestIdRef.current) return;
        snapshot = {
          contents: result.items,
          mode: requestedViewMode,
          totalPages: result.totalPages,
          total: result.total,
        };
      }
      datasetCacheRef.current?.set(cacheKey, snapshot);
      setContents(snapshot.contents);
      setContentsMode(snapshot.mode);
      setTotalPages(snapshot.totalPages);
      setTotal(snapshot.total);
    } catch (loadError) {
      if (requestId !== loadRequestIdRef.current) return;
      console.error("콘텐츠 로드 실패:", loadError);
      setError(t("loadFailed"));
    } finally {
      if (requestId === loadRequestIdRef.current) {
        hasLoadedRef.current = true;
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [activeTab, appliedSearchQuery, compact, currentPage, isViewer, maxItems, ownerKind, pageSize, reviewFilter, sortOption, t, targetUserId, viewMode]);

  // 펼침의 최대 500행을 목록 카드로 잠깐 재해석하면 DOM·인증·카운트 요청이 폭발한다.
  // 반대 방향(list → expand)은 현재 페이지의 첫 항목을 큰 카드로 즉시 보여주는 안전한 seed다.
  const presentation = resolveDatasetPresentation(contentsMode, viewMode, isLoading);
  const { isStaleExpandDatasetForList } = presentation;

  const hasInitialSeedQuery = isInitialSeedQuery(options);

  useEffect(() => {
    if (!isNear || (hasSeedForInitialQueryRef.current && hasInitialSeedQuery)) return;
    hasSeedForInitialQueryRef.current = false;
    void loadContents(true);
  }, [hasInitialSeedQuery, isNear, loadContents]);

  const loadTypeCounts = useCallback(async () => {
    const requestId = ++countRequestIdRef.current;

    for (let attempt = 1; attempt <= MAX_COUNT_REQUEST_ATTEMPTS; attempt += 1) {
      try {
        const status = reviewFilter === 'all' ? undefined : reviewFilter;
        const counts = isViewer && targetUserId
          ? ownerKind === 'celeb'
            ? await getCelebContentCounts(targetUserId)
            : await getUserContentCounts(targetUserId, status)
          : await getContentCounts(status);
        if (requestId !== countRequestIdRef.current) return;
        setTypeCountsError(null);
        setTypeCounts(counts);
        return;
      } catch (countError) {
        if (requestId !== countRequestIdRef.current) return;
        if (attempt < MAX_COUNT_REQUEST_ATTEMPTS) {
          await new Promise((resolve) => setTimeout(resolve, COUNT_RETRY_DELAY_MS * attempt));
          continue;
        }

        console.error("타입별 개수 로드 실패:", countError);
        setTypeCountsError(t("loadFailed"));
        return;
      }
    }
  }, [isViewer, ownerKind, reviewFilter, t, targetUserId]);

  useEffect(() => {
    if (!isNear) return;
    let active = true;
    void Promise.resolve().then(() => { if (active) return loadTypeCounts(); });
    return () => {
      active = false;
      countRequestIdRef.current += 1;
    };
  }, [isNear, loadTypeCounts]);

  useEffect(() => {
    if (!isNear || !isViewer || contents.length === 0 || isStaleExpandDatasetForList) {
      return;
    }
    if (contentsMode === "expand") return;
    const cacheKey = contents.map((item) => item.content_id).join("|");
    if (savedContentIdsCacheRef.current.has(cacheKey)) {
      let active = true;
      void Promise.resolve().then(() => {
        if (active) setSavedContentIds(savedContentIdsCacheRef.current.get(cacheKey) ?? null);
      });
      return () => { active = false; };
    }
    let active = true;
    void checkContentsSaved(contents.map((item) => item.content_id)).then((ids) => {
      savedContentIdsCacheRef.current.set(cacheKey, ids);
      if (active) setSavedContentIds(ids);
    });
    return () => { active = false; };
  }, [contents, contentsMode, isStaleExpandDatasetForList, isNear, isViewer]);

  const reloadContents = useCallback(() => {
    datasetCacheRef.current?.clear();
    return loadContents(false);
  }, [loadContents]);

  return {
    contents: presentation.shouldKeepContents ? contents : [],
    setContents,
    isLoading: presentation.shouldShowBlockingLoading,
    isRefreshing: isRefreshing || (isStaleExpandDatasetForList && error === null),
    error,
    presentationViewMode: presentation.presentationViewMode,
    totalPages,
    total,
    typeCounts,
    typeCountsError,
    savedContentIds: !isViewer || contents.length === 0 || isStaleExpandDatasetForList ? null : savedContentIds,
    setSavedContentIds,
    loadContents: reloadContents,
    loadTypeCounts,
  };
}

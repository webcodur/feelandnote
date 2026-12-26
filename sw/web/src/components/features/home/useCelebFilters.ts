"use client";

import { useProfessions } from "@feelandnote/shared/hooks/use-professions";
import { useState, useCallback, useMemo, useEffect, useEffectEvent, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { usePathname } from "@/i18n/navigation";
import type { getCelebs } from "@/actions/home/getCelebs";
import { DEFAULT_EXPLORE_PROFESSION } from "@/constants/celebProfessions";
import { CONTENT_TYPE_FILTERS, getContentUnit } from "@/constants/categories";
import type { CelebProfile } from "@/types/home";
import type { ProfessionCounts, NationalityCounts, ContentTypeCounts, GenderCounts, CelebSortBy } from "@/actions/home";
import { CELEB_REALITIES, LISTING_DEFAULT_REALITIES, parseCelebRealities, type CelebReality } from "@feelandnote/shared/constants/celeb-tiers";
import { DEFAULT_EXPLORE_CONTENT_PRESENCE, parseCelebContentPresence, parseExploreContentPresence, type CelebContentPresence } from "@/constants/celebContentPresence";
import { CELEB_SORT_OPTIONS, DEFAULT_EXPLORE_SORT } from "@/constants/celebSort";
import { parseTrendCountry, TREND_COUNTRY_COOKIE, TREND_COUNTRY_COOKIE_MAX_AGE, type TrendCountry } from "@/constants/trendCountries";
import { CELEB_LISTING_LIMITS, listingPage, listingPageSize } from "@/constants/celebListingPolicy";
import { useCelebListingRequest } from "./useCelebListingRequest";
import { DEFAULT_EXPLORE_CONTENT_TYPE, parseExploreContentType } from "@/constants/exploreFilters";
import { createExplorePreferences, restoreExplorePreferenceUrl } from "@/lib/explorePreferences";
import { parseFilterParams } from "@/app/[locale]/(main)/explore/figures/filterParams";
import type { CelebCardImage } from "@/components/shared/CelebCard";
import { useExplorePreferences } from "./useExplorePreferences";
import { filterSelection, serializeFilterSelection, toggleFilterSelection } from "@/constants/celebFilterSelection";

// #region 상수
export const SORT_VALUES = CELEB_SORT_OPTIONS;

export type FilterType = "profession" | "nationality" | "contentType" | "contentPresence" | "gender" | "sort" | "birthYear";

/** 실존 여부의 화면 값. 혼합은 BOTH만, 전체는 세 분류를 모두 조회한다. */
export type CelebRealityFilter = "real" | "fiction" | "mixed" | "all";
/** 화면 값별 명부 총수 — 결과 수가 실존 여부 선택을 따라간다 */
export type CelebRealityTotals = Record<CelebRealityFilter, number>;

export interface CelebDetailFilterValues {
  profession: string;
  nationality: string;
  contentType: string;
  gender: string;
  realityValue: CelebRealityFilter;
  birthYearMin?: number;
  birthYearMax?: number;
}

const REALITY_FILTER_VALUES: Record<CelebRealityFilter, readonly CelebReality[]> = {
  all: CELEB_REALITIES,
  fiction: ["FICTION", "BOTH"],
  mixed: ["BOTH"],
  real: LISTING_DEFAULT_REALITIES,
};

const DEFAULT_PAGE_SIZE = CELEB_LISTING_LIMITS.defaultPageSize;
export const PAGE_SIZE_OPTIONS = [...CELEB_LISTING_LIMITS.pageSizes];

// #endregion

interface UseCelebFiltersParams {
  initialCelebs: CelebProfile[];
  initialTotal: number;
  initialTotalPages: number;
  initialError?: boolean;
  initialTrendCountry?: TrendCountry;
  initialTrend?: Awaited<ReturnType<typeof getCelebs>>["trend"];
  professionCounts?: ProfessionCounts;
  nationalityCounts?: NationalityCounts;
  nationalityOptions?: string[];
  contentTypeCounts?: ContentTypeCounts;
  genderCounts?: GenderCounts;
  syncToUrl?: boolean;
  includeInactive?: boolean;
  onIncludeInactiveChange?: (value: boolean) => void;
}

export function useCelebFilters({
  initialCelebs,
  initialTotal,
  initialTotalPages,
  initialError = false,
  initialTrendCountry = "KR",
  initialTrend,
  professionCounts = {},
  nationalityCounts = [],
  nationalityOptions,
  contentTypeCounts = {},
  genderCounts = [],
  syncToUrl = false,
  includeInactive = false,
}: UseCelebFiltersParams) {
  const { filters: CELEB_PROFESSION_FILTERS } = useProfessions();
  const searchParams = useSearchParams();
  const pathname = usePathname();

  // URL에서 초기값 읽기
  const getInitialValue = <T extends string>(key: string, defaultValue: T, validValues?: T[]): T => {
    if (!syncToUrl) return defaultValue;
    const urlValue = searchParams.get(key);
    if (!urlValue) return defaultValue;
    if (validValues && !validValues.includes(urlValue as T)) return defaultValue;
    return (key === "search" ? urlValue.slice(0, CELEB_LISTING_LIMITS.searchLength) : urlValue) as T;
  };

  const [celebs, setCelebs] = useState<CelebProfile[]>(initialCelebs);
  const { isLoading, listingError, loadListing, invalidateListingCache } = useCelebListingRequest(initialError);
  const [profession, setProfession] = useState<string>(() => serializeFilterSelection(filterSelection(getInitialValue("profession", syncToUrl ? DEFAULT_EXPLORE_PROFESSION : "all"))));
  const [nationality, setNationality] = useState<string>(() => serializeFilterSelection(filterSelection(getInitialValue("nationality", "all"))));
  const [contentType, setContentType] = useState<string>(() => syncToUrl ? parseExploreContentType(searchParams.get("contentType")) : "all");
  const [cardImage, setCardImage] = useState<CelebCardImage>("avatar");
  const [sortBy, setSortBy] = useState<CelebSortBy>(() => getInitialValue("sortBy", syncToUrl ? DEFAULT_EXPLORE_SORT : "daily_recommend", SORT_VALUES));
  const [contentPresence, setContentPresence] = useState<CelebContentPresence>(() => syncToUrl ? parseExploreContentPresence(searchParams.get("contentPresence"), searchParams.get("tier")) : "all");
  const [gender, setGender] = useState<string>(() => getInitialValue("gender", "all"));
  const [trendCountry, setTrendCountry] = useState<TrendCountry>(() => (syncToUrl ? parseTrendCountry(searchParams.get("trendCountry")) : undefined) ?? initialTrendCountry);
  const [trend, setTrend] = useState(initialTrend);
  const [search, setSearch] = useState<string>(() => getInitialValue("search", ""));
  const [appliedSearch, setAppliedSearch] = useState<string>(() => getInitialValue("search", ""));
  const [factionId] = useState(() => {
    const value = getInitialValue("tagId", "");
    return value && value !== "all" ? value : undefined;
  });
  const [activeFilter, setActiveFilter] = useState<FilterType | null>(null);
  const [currentPage, setCurrentPage] = useState(() => {
    if (!syncToUrl) return 1;
    const page = parseInt(searchParams.get("page") || "1", 10);
    return listingPage(page, listingPageSize(Number(searchParams.get("pageSize") || DEFAULT_PAGE_SIZE)));
  });
  const [totalPages, setTotalPages] = useState(initialTotalPages);
  const [total, setTotal] = useState(initialTotal);
  const [pageSize, setPageSize] = useState(() => {
    if (!syncToUrl) return DEFAULT_PAGE_SIZE;
    const ps = parseInt(searchParams.get("pageSize") || String(DEFAULT_PAGE_SIZE), 10);
    return PAGE_SIZE_OPTIONS.includes(ps) ? ps : DEFAULT_PAGE_SIZE;
  });
  // 기본 선택도 명시해 화면에 표시한 실존 여부와 조회 조건을 맞춘다.
  const [realities, setRealities] = useState<CelebReality[]>(() =>
    (syncToUrl ? parseCelebRealities(searchParams.get("reality")) : undefined) ?? [...LISTING_DEFAULT_REALITIES]);
  // 생년 범위 필터(연도, BC는 음수). 미지정이면 제한하지 않는다.
  const getInitialYear = (key: string): number | undefined => {
    if (!syncToUrl) return undefined;
    const raw = searchParams.get(key);
    if (!raw) return undefined;
    const year = parseInt(raw, 10);
    return isNaN(year) ? undefined : year;
  };
  const [birthYearMin, setBirthYearMin] = useState<number | undefined>(() => getInitialYear("byMin"));
  const [birthYearMax, setBirthYearMax] = useState<number | undefined>(() => getInitialYear("byMax"));
  const applySavedFilters = useCallback((savedFilters: string) => {
    const next = parseFilterParams(Object.fromEntries(new URLSearchParams(savedFilters)));
    setProfession(next.profession ?? "all"); setNationality(next.nationality ?? "all");
    setContentType(next.contentType ?? "all"); setContentPresence(next.contentPresence ?? DEFAULT_EXPLORE_CONTENT_PRESENCE);
    setGender(next.gender ?? "all"); setSortBy(next.sortBy);
    setTrendCountry(next.trendCountry ?? initialTrendCountry); setRealities([...(next.realities ?? LISTING_DEFAULT_REALITIES)]);
    setBirthYearMin(next.birthYearMin); setBirthYearMax(next.birthYearMax);
    setPageSize(next.pageSize); setCurrentPage(1);
    const query = new URLSearchParams(restoreExplorePreferenceUrl(window.location.search, savedFilters));
    query.delete("page"); query.delete("tier");
    query.set("pageSize", String(next.pageSize));
    window.history.replaceState(null, "", `${window.location.pathname}?${query}${window.location.hash}`);
    void loadListing({ ...next, search: appliedSearch || undefined, factionId, includeInactive,
      limit: next.pageSize, minContentCount: 0, trendCountry: next.trendCountry ?? initialTrendCountry }, result => {
      setCelebs(result.celebs); setTotal(result.total); setTotalPages(result.totalPages);
      setTrend(result.trend); setCurrentPage(result.page);
    });
  }, [initialTrendCountry, loadListing, appliedSearch, factionId, includeInactive]);
  const filterHistory = useExplorePreferences(syncToUrl, createExplorePreferences({
    profession, nationality, contentType, contentPresence, gender, sortBy, trendCountry,
    pageSize, realities, birthYearMin, birthYearMax,
  }, cardImage), (saved, restoreFilters) => {
    setCardImage(saved.cardImage);
    if (restoreFilters) applySavedFilters(saved.filters);
  });
  const getPageHref = (page: number) => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("tier");
    if (contentPresence === DEFAULT_EXPLORE_CONTENT_PRESENCE) params.delete("contentPresence");
    else params.set("contentPresence", contentPresence);
    if (sortBy === "country_trending") params.set("trendCountry", trendCountry);
    if (page === 1) params.delete("page");
    else params.set("page", String(page));
    const query = params.toString();
    return query ? `${pathname}?${query}` : pathname;
  };

  const previousIncludeInactiveRef = useRef(includeInactive);

  // URL 파라미터 업데이트 (서버 재렌더링 없이 URL만 변경)
  const updateUrlParams = useCallback((updates: Record<string, string | null>) => {
    if (!syncToUrl) return;
    const params = new URLSearchParams(window.location.search);
    params.delete("tier");
    if (sortBy === "country_trending") params.set("trendCountry", trendCountry);
    Object.entries(updates).forEach(([key, value]) => {
      const isDefault = key === "profession" ? value === DEFAULT_EXPLORE_PROFESSION
        : key === "contentPresence" ? value === DEFAULT_EXPLORE_CONTENT_PRESENCE
        : key === "contentType" ? value === DEFAULT_EXPLORE_CONTENT_TYPE : value === "all";
      if (value === null || isDefault || value === "" || (key === "page" && value === "1")) {
        params.delete(key);
      } else {
        params.set(key, value);
      }
    });
    const pathname = window.location.pathname;
    const newUrl = params.toString() ? `${pathname}?${params.toString()}` : pathname;
    window.history.replaceState(null, "", `${newUrl}${window.location.hash}`);
  }, [syncToUrl, sortBy, trendCountry]);

  // 이전 수록 조건을 상단 리뷰 선택으로 합치고 URL에서도 중복을 없앤다.
  useEffect(() => {
    if (syncToUrl && searchParams.has("tier")) updateUrlParams({ contentPresence });
  }, [syncToUrl, searchParams, contentPresence, updateUrlParams]);

  // A country inferred on the server becomes explicit before sharing or reloading.
  useEffect(() => {
    if (syncToUrl && sortBy === "country_trending" && searchParams.get("trendCountry") !== trendCountry) {
      updateUrlParams({ trendCountry });
    }
  }, [syncToUrl, sortBy, trendCountry, searchParams, updateUrlParams]);

  const loadCelebs = useCallback(async (
    prof: string,
    nation: string,
    cType: string,
    gend: string,
    sort: CelebSortBy,
    page: number,
    searchTerm: string,
    inactive?: boolean,
    limitOverride?: number,
    birthYearOverride?: { min?: number; max?: number },
    contentPresenceOverride?: CelebContentPresence,
    trendCountryOverride?: TrendCountry,
    realitiesOverride?: readonly CelebReality[]
  ) => {
    const isInactive = inactive ?? includeInactive;
    await loadListing({
      page,
      limit: limitOverride ?? pageSize,
      profession: prof,
      nationality: nation,
      contentType: cType,
      contentPresence: contentPresenceOverride ?? contentPresence,
      gender: gend,
      sortBy: sort,
      trendCountry: trendCountryOverride ?? trendCountry,
      search: searchTerm || undefined,
      factionId,
      minContentCount: 0,
      includeInactive: isInactive,
      realities: realitiesOverride ?? realities,
      birthYearMin: birthYearOverride ? birthYearOverride.min : birthYearMin,
      birthYearMax: birthYearOverride ? birthYearOverride.max : birthYearMax,
    }, (result) => {
      setCelebs(result.celebs);
      setTotalPages(result.totalPages);
      setTotal(result.total);
      setTrend(result.trend);
      setCurrentPage(result.page);
    });
  }, [includeInactive, pageSize, realities, birthYearMin, birthYearMax, contentPresence, trendCountry, factionId, loadListing]);

  // 서버에서 URL 파라미터 기반으로 이미 패칭된 데이터를 사용하므로 초기 렌더에서는 재패칭하지 않는다.
  // 다른 필터 변경으로 callback이 새로 만들어져도 includeInactive가 실제로 바뀐 경우에만 호출한다.
  const reloadForIncludeInactiveChange = useEffectEvent(() => {
    void loadCelebs(profession, nationality, contentType, gender, sortBy, 1, appliedSearch, includeInactive);
    setCurrentPage(1);
  });

  useEffect(() => {
    if (previousIncludeInactiveRef.current === includeInactive) return;
    previousIncludeInactiveRef.current = includeInactive;
    reloadForIncludeInactiveChange();
  }, [includeInactive]);

  const contentUnit = contentType === "all" ? null : getContentUnit(contentType);

  const handleProfessionChange = useCallback((prof: string) => {
    setProfession(prof);
    setCurrentPage(1);
    loadCelebs(prof, nationality, contentType, gender, sortBy, 1, appliedSearch);
    updateUrlParams({ profession: prof, page: null });
  }, [loadCelebs, nationality, contentType, gender, sortBy, appliedSearch, updateUrlParams]);

  const handleNationalityChange = useCallback((nation: string) => {
    setNationality(nation);
    setCurrentPage(1);
    loadCelebs(profession, nation, contentType, gender, sortBy, 1, appliedSearch);
    updateUrlParams({ nationality: nation, page: null });
  }, [loadCelebs, profession, contentType, gender, sortBy, appliedSearch, updateUrlParams]);

  const handleContentTypeChange = useCallback((cType: string) => {
    setContentType(cType);
    setCurrentPage(1);
    loadCelebs(profession, nationality, cType, gender, sortBy, 1, appliedSearch);
    updateUrlParams({ contentType: cType, page: null });
  }, [loadCelebs, profession, nationality, gender, sortBy, appliedSearch, updateUrlParams]);

  const handleGenderChange = useCallback((gend: string) => {
    setGender(gend);
    setCurrentPage(1);
    loadCelebs(profession, nationality, contentType, gend, sortBy, 1, appliedSearch);
    updateUrlParams({ gender: gend, page: null });
  }, [loadCelebs, profession, nationality, contentType, sortBy, appliedSearch, updateUrlParams]);

  const handleContentPresenceChange = useCallback((value: string) => {
    const next = parseCelebContentPresence(value);
    setContentPresence(next);
    setCurrentPage(1);
    loadCelebs(profession, nationality, contentType, gender, sortBy, 1, appliedSearch, undefined, undefined, undefined, next);
    updateUrlParams({ contentPresence: next, page: null });
  }, [loadCelebs, profession, nationality, contentType, gender, sortBy, appliedSearch, updateUrlParams]);

  const handleSortChange = useCallback((sort: CelebSortBy) => {
    setSortBy(sort);
    setCurrentPage(1);
    loadCelebs(profession, nationality, contentType, gender, sort, 1, appliedSearch);
    updateUrlParams({ sortBy: sort, ...(sort === "country_trending" ? { trendCountry } : {}), page: null });
  }, [loadCelebs, profession, nationality, contentType, gender, appliedSearch, updateUrlParams, trendCountry]);

  const handleTrendCountryChange = useCallback((country: TrendCountry) => {
    const secure = window.location.protocol === "https:" ? "; secure" : "";
    document.cookie = `${TREND_COUNTRY_COOKIE}=${country}; path=/; max-age=${TREND_COUNTRY_COOKIE_MAX_AGE}; samesite=lax${secure}`;
    if (country === trendCountry) return;
    setTrendCountry(country);
    setCurrentPage(1);
    setTrend(undefined);
    void loadCelebs(profession, nationality, contentType, gender, sortBy, 1, appliedSearch, undefined, undefined, undefined, undefined, country);
    updateUrlParams({ trendCountry: country, page: null });
  }, [loadCelebs, profession, nationality, contentType, gender, sortBy, appliedSearch, updateUrlParams, trendCountry]);

  /* 실존 축 변경. '실존·복합'은 명부 기본값으로 되돌리는 것이라 URL은 비운다.
     '가상'은 FICTION·BOTH — 프로필 배지가 "사실 | 가상"을 함께 다는 인물도 가상 쪽에서 만난다.
     상태는 항상 명시 배열로 둔다 — 오버라이드와 기본값을 undefined로 구분할 수 없기 때문이다. */
  const handleRealityChange = useCallback((value: CelebRealityFilter) => {
    const next = REALITY_FILTER_VALUES[value];
    setRealities([...next]);
    setCurrentPage(1);
    loadCelebs(profession, nationality, contentType, gender, sortBy, 1, appliedSearch, undefined, undefined, undefined, undefined, undefined, next);
    updateUrlParams({ reality: value === "real" ? null : next.join(","), page: null });
  }, [loadCelebs, profession, nationality, contentType, gender, sortBy, appliedSearch, updateUrlParams]);

  // 생년 범위 변경. 전체 범위(양쪽 다 undefined)면 좁히는 의미가 없으므로 URL에서 지운다.
  const handleBirthYearChange = useCallback((min: number | undefined, max: number | undefined) => {
    setBirthYearMin(min);
    setBirthYearMax(max);
    setCurrentPage(1);
    loadCelebs(profession, nationality, contentType, gender, sortBy, 1, appliedSearch, undefined, undefined, { min, max });
    updateUrlParams({
      byMin: min === undefined ? null : String(min),
      byMax: max === undefined ? null : String(max),
      page: null,
    });
  }, [loadCelebs, profession, nationality, contentType, gender, sortBy, appliedSearch, updateUrlParams]);

  // 상세 조건은 모달에서 편집하고, 적용할 때만 한 번에 조회한다.
  const handleDetailFiltersApply = useCallback((next: CelebDetailFilterValues) => {
    const nextRealities = REALITY_FILTER_VALUES[next.realityValue];
    setProfession(next.profession);
    setNationality(next.nationality);
    setContentType(next.contentType);
    setGender(next.gender);
    setRealities([...nextRealities]);
    setBirthYearMin(next.birthYearMin);
    setBirthYearMax(next.birthYearMax);
    setCurrentPage(1);
    void loadCelebs(next.profession, next.nationality, next.contentType, next.gender, sortBy, 1, appliedSearch,
      undefined, undefined, { min: next.birthYearMin, max: next.birthYearMax },
      undefined, undefined, nextRealities);
    updateUrlParams({
      profession: next.profession, nationality: next.nationality, contentType: next.contentType, gender: next.gender,
      reality: next.realityValue === "real" ? null : nextRealities.join(","),
      byMin: next.birthYearMin === undefined ? null : String(next.birthYearMin),
      byMax: next.birthYearMax === undefined ? null : String(next.birthYearMax), page: null,
    });
  }, [loadCelebs, sortBy, appliedSearch, updateUrlParams]);

  const handlePageChange = useCallback((page: number) => {
    setCurrentPage(page);
    loadCelebs(profession, nationality, contentType, gender, sortBy, page, appliedSearch);
    updateUrlParams({ page: String(page) });
  }, [loadCelebs, profession, nationality, contentType, gender, sortBy, appliedSearch, updateUrlParams]);

  const handlePageSizeChange = useCallback((size: number) => {
    setPageSize(size);
    setCurrentPage(1);
    loadCelebs(profession, nationality, contentType, gender, sortBy, 1, appliedSearch, undefined, size);
    updateUrlParams({ pageSize: size === DEFAULT_PAGE_SIZE ? null : String(size), page: null });
  }, [loadCelebs, profession, nationality, contentType, gender, sortBy, appliedSearch, updateUrlParams]);

  // 검색어 입력 (UI만 업데이트, API 호출 안 함)
  const handleSearchInput = useCallback((term: string) => {
    setSearch(term.slice(0, CELEB_LISTING_LIMITS.searchLength));
  }, []);

  // 검색 실행 (버튼 클릭 또는 엔터)
  const handleSearchSubmit = useCallback(() => {
    setAppliedSearch(search);
    setCurrentPage(1);
    loadCelebs(profession, nationality, contentType, gender, sortBy, 1, search);
    updateUrlParams({ search, page: null });
  }, [loadCelebs, profession, nationality, contentType, gender, sortBy, search, updateUrlParams]);

  // 검색 초기화
  const handleSearchClear = useCallback(() => {
    setSearch("");
    setAppliedSearch("");
    setCurrentPage(1);
    loadCelebs(profession, nationality, contentType, gender, sortBy, 1, "");
    updateUrlParams({ search: null, page: null });
  }, [loadCelebs, profession, nationality, contentType, gender, sortBy, updateUrlParams]);

  // 현재 선택된 값들의 라벨
  const activeLabels = useMemo(() => ({
    profession: CELEB_PROFESSION_FILTERS.find((f) => f.value === profession),
    nationality: nationalityCounts.find((n) => n.value === nationality),
    contentType: CONTENT_TYPE_FILTERS.find((c) => c.value === contentType),
    gender: genderCounts.find((g) => g.value === gender),
    sort: sortBy,
  }), [profession, nationality, contentType, gender, sortBy, nationalityCounts, genderCounts, CELEB_PROFESSION_FILTERS]);

  return {
    celebs,
    isLoading,
    listingError,
    invalidateListingCache,
    retryListing: () => { invalidateListingCache(); void loadCelebs(profession, nationality, contentType, gender, sortBy, currentPage, appliedSearch); },
    profession,
    nationality,
    contentType,
    contentPresence,
    cardImage,
    handleCardImageChange: setCardImage,
    gender,
    sortBy,
    trendCountry,
    trend,
    handleTrendCountryChange,
    search,
    handleDetailFiltersApply,
    realities,
    // BOTH 단독 조회는 혼합이다. 전체·실존·가상과 별도 선택값으로 복원한다.
    realityValue: (realities?.length === 1 && realities[0] === "BOTH" ? "mixed"
      : !realities || (realities.includes("REAL") && !realities.includes("FICTION")) ? "real"
      : realities.includes("FICTION") && realities.includes("REAL") ? "all"
      : "fiction") as CelebRealityFilter,
    handleRealityChange,
    birthYearMin,
    birthYearMax,
    handleBirthYearChange,
    contentUnit,
    activeFilter,
    setActiveFilter,
    activeLabels,
    professionCounts,
    nationalityCounts,
    nationalityOptions: nationalityOptions ?? nationalityCounts.map(item => item.value),
    contentTypeCounts,
    genderCounts,
    currentPage,
    totalPages,
    total,
    pageSize,
    handleProfessionChange,
    handleNationalityChange,
    handleContentTypeChange,
    handleContentPresenceChange,
    handleGenderChange,
    handleSortChange,
    handlePageChange,
    getPageHref,
    handlePageSizeChange,
    handleSearchInput,
    handleSearchSubmit,
    handleSearchClear,
    ...filterHistory,
    handleRecentFilterApply: (entry: string) => {
      if (!filterHistory.recentFiltersEnabled) return;
      const saved = new URLSearchParams(entry);
      const value = (key: string) => saved.get(key)!;
      if (saved.has("profession")) handleProfessionChange(toggleFilterSelection(profession, value("profession")));
      else if (saved.has("nationality")) handleNationalityChange(toggleFilterSelection(nationality, value("nationality")));
      else if (saved.has("contentType")) handleContentTypeChange(value("contentType"));
      else if (saved.has("contentPresence")) handleContentPresenceChange(value("contentPresence"));
      else if (saved.has("gender")) handleGenderChange(value("gender"));
      else if (saved.has("reality")) {
        const values = parseCelebRealities(value("reality")) ?? [];
        handleRealityChange(values.length === 1 && values[0] === "BOTH" ? "mixed"
          : values.includes("REAL") && values.includes("FICTION") ? "all" : values.includes("FICTION") ? "fiction" : "real");
      } else if (saved.has("byMin") || saved.has("byMax")) {
        handleBirthYearChange(saved.has("byMin") ? Number(value("byMin")) : undefined, saved.has("byMax") ? Number(value("byMax")) : undefined);
      }
    },
  };
}

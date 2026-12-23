"use client";

import { getCelebProfileUrl } from "@/lib/url";
import { useState, useEffect, useRef, useCallback, useTransition } from "react";
import { useRouter, usePathname } from "@/i18n/navigation";
import { getSearchContentHref, type BookSearchLanguage } from "@feelandnote/content-search/book-search-language";
import { useBookSearchLanguage } from '@/hooks/useBookSearchLanguage';
import { useTranslations } from "next-intl";
import { searchContents, searchUsers, searchTags, searchRecords, searchCelebs, searchFactions } from "@/actions/search";
import { addContent } from "@/actions/contents/addContent";
import { SearchMode, ContentCategory, SEARCH_MODES, CONTENT_CATEGORIES } from "@/components/shared/search/SearchModeDropdown";
import type { SearchResult } from "@/components/shared/search/SearchResultsDropdown";
import { getCategoryById } from "@/constants/categories";
import type { ContentType } from "@/types/database";
import { createClient } from "@/lib/db/client";
import { useQuickRecord } from "@/contexts/QuickRecordContext";
import { CELEB_REALITIES } from "@feelandnote/shared/constants/celeb-tiers";

// 마지막으로 고른 검색 종류를 브라우저에 남겨 다음 방문에 되살린다.
const SEARCH_PREF_KEY = "search_pref";

/** 방금 공개한 인물은 첫 조회가 옛 이름 목록을 받는다. 빈손이면 목록이 갱신될 만큼 기다렸다 한 번 더 묻는다 */
const EMPTY_CELEB_RETRY_MS = 1500;

const readRecentSearches = (key: string): string[] => {
  const stored = localStorage.getItem(key);
  if (!stored) return [];

  try {
    const parsed: unknown = JSON.parse(stored);
    if (Array.isArray(parsed)) {
      return parsed
        .filter((item): item is string => typeof item === "string")
        .slice(0, 10);
    }
  } catch {
    // 손상되었거나 구버전 형식인 저장값은 아래에서 폐기한다.
  }

  localStorage.removeItem(key);
  return [];
};

const categoryToContentType = (category: string): ContentType => {
  const config = getCategoryById(category as ContentCategory);
  return (config?.dbType as ContentType) || "BOOK";
};

export function useHeaderSearch() {
  const t = useTranslations("searchResult");
  const tSearch = useTranslations("shared.search");
  const router = useRouter();
  const { bookLanguage, setBookLanguage: saveBookLanguage, canSelectBookLanguage } = useBookSearchLanguage();
  const [error, setError] = useState<string | null>(null);
  const tError = useTranslations("actionErrors");
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [isModeOpen, setIsModeOpen] = useState(false);
  const [mode, setMode] = useState<SearchMode>("celeb");
  const [contentCategory, setContentCategory] = useState<ContentCategory>("book");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [addingIds, setAddingIds] = useState<Set<string>>(new Set());
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set());
  const [, startTransition] = useTransition();
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  const restoredRef = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const mobileContainerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // 지난번 선택 복원 (최초 1회). 검색 페이지는 URL 값이 우선이라 건너뛴다.
  useEffect(() => {
    if (restoredRef.current) return;
    restoredRef.current = true;
    if (pathname === "/search") return;

    const stored = localStorage.getItem(SEARCH_PREF_KEY);
    if (!stored) return;
    try {
      const pref = JSON.parse(stored) as { mode?: SearchMode; category?: ContentCategory };
      if (pref.mode && SEARCH_MODES.some((m) => m.id === pref.mode)) setMode(pref.mode);
      if (pref.category && CONTENT_CATEGORIES.some((c) => c.id === pref.category)) setContentCategory(pref.category);
    } catch {
      localStorage.removeItem(SEARCH_PREF_KEY);
    }
  }, [pathname]);

  // 선택이 바뀔 때마다 보관
  useEffect(() => {
    if (!restoredRef.current) return;
    localStorage.setItem(SEARCH_PREF_KEY, JSON.stringify({ mode, category: contentCategory }));
  }, [mode, contentCategory]);

  // 검색 페이지에서 URL 파라미터와 동기화. useSearchParams 대신 window에서 읽는다 —
  // useSearchParams는 헤더 전체를 Suspense 뒤로 밀어 봇이 받는 첫 청크에서 내비게이션이 빠졌다.
  useEffect(() => {
    if (pathname !== "/search") return;

    const searchParams = new URLSearchParams(window.location.search);
    const urlMode = searchParams.get("mode") as SearchMode;
    const urlCategory = searchParams.get("category") as ContentCategory;

    if (urlMode && SEARCH_MODES.some((m) => m.id === urlMode)) {
      setMode(urlMode);
    }
    if (urlCategory && CONTENT_CATEGORIES.some((c) => c.id === urlCategory)) {
      setContentCategory(urlCategory);
    }
  }, [pathname]);

  // 현재 사용자 ID 가져오기
  useEffect(() => {
    const fetchUserId = async () => {
      const db = createClient();
      const { data: { user } } = await db.auth.getUser();
      if (user) setCurrentUserId(user.id);
    };
    fetchUserId();
  }, []);

  // #region Recent Searches
  useEffect(() => {
    const key = mode === "content" ? `search_recent_${mode}_${contentCategory}` : `search_recent_${mode}`;
    setRecentSearches(readRecentSearches(key));
  }, [mode, contentCategory]);

  const saveRecentSearch = useCallback((searchQuery: string) => {
    const key = mode === "content" ? `search_recent_${mode}_${contentCategory}` : `search_recent_${mode}`;
    let searches = readRecentSearches(key);
    searches = searches.filter((s) => s !== searchQuery);
    searches.unshift(searchQuery);
    searches = searches.slice(0, 10);
    localStorage.setItem(key, JSON.stringify(searches));
    setRecentSearches(searches);
  }, [mode, contentCategory]);

  const clearRecentSearches = () => {
    const key = mode === "content" ? `search_recent_${mode}_${contentCategory}` : `search_recent_${mode}`;
    localStorage.removeItem(key);
    setRecentSearches([]);
  };
  // #endregion

  // #region Search API
  useEffect(() => {
    if (query.length < 2) {
      setResults([]);
      setError(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);
    const abortController = new AbortController();

    const performSearch = async () => {
      try {
        const searchResults: SearchResult[] = [];

        if (mode === "content") {
          const data = await searchContents({ query, category: contentCategory, limit: 5, bookLanguage });
          if (data.error) throw new Error("SEARCH_UNAVAILABLE");
          data.items.forEach((item) => {
            searchResults.push({
              id: item.id, type: "content", title: item.title, subtitle: item.creator,
              category: item.category, subtype: item.subtype, thumbnail: item.thumbnail,
              description: item.description, releaseDate: item.releaseDate,
              externalSource: item.externalSource, metadata: item.metadata,
            });
          });
        } else if (mode === "user") {
          const data = await searchUsers({ query, limit: 5 });
          data.items.forEach((item) => {
            searchResults.push({
              id: item.id, type: "user", title: item.nickname, subtitle: item.username,
              thumbnail: item.avatarUrl,
              extra: t("followers", { count: item.followerCount >= 1000 ? `${(item.followerCount / 1000).toFixed(1)}K` : String(item.followerCount) }),
            });
          });
        } else if (mode === "tag") {
          const data = await searchTags({ query, limit: 5 });
          data.items.forEach((item) => {
            searchResults.push({
              id: item.id, type: "tag", title: `#${item.name}`, extra: t("posts", { count: item.postCount.toLocaleString() }),
            });
          });
        } else if (mode === "celeb") {
          let data = await searchCelebs({ query, limit: 5 });
          if (!data.items.length) {
            await new Promise((resolve) => setTimeout(resolve, EMPTY_CELEB_RETRY_MS));
            if (abortController.signal.aborted) return;
            data = await searchCelebs({ query, limit: 5 });
          }
          data.items.forEach((item) => {
            searchResults.push({
              id: item.id, slug: item.slug || undefined, type: "celeb", title: item.nickname,
              // 다른 이름으로 걸렸으면 수식어 대신 그 이름을 보인다 — 검색어와 다른 이름이 떠도 이유가 보이게
              subtitle: item.matched_alias ? tSearch("matchedAlias", { alias: item.matched_alias }) : item.title || undefined,
              thumbnail: item.avatar_url || undefined,
              extra: item.profession || undefined,
            });
          });
        } else if (mode === "faction") {
          const data = await searchFactions({ query, limit: 5 });
          data.items.forEach((item) => searchResults.push({
            ...item, type: "faction", subtitle: item.subtitle ?? undefined,
          }));
        } else if (mode === "records") {
          const data = await searchRecords({ query, limit: 5 });
          data.items.forEach((item) => {
            searchResults.push({
              id: item.contentId, type: "content", title: item.title, subtitle: item.status,
              category: item.category, thumbnail: item.thumbnail,
              extra: item.rating ? "★".repeat(item.rating) : undefined,
            });
          });
        }

        if (!abortController.signal.aborted) {
          setResults(searchResults);
          setIsLoading(false);
        }
      } catch (error) {
        if (!abortController.signal.aborted) {
          console.error("검색 에러:", error);
          setError(tSearch("searchUnavailable"));
          setResults([]);
          setIsLoading(false);
        }
      }
    };

    const timer = setTimeout(performSearch, 300);
    return () => {
      clearTimeout(timer);
      abortController.abort();
    };
  }, [query, mode, contentCategory, bookLanguage, t, tSearch]);
  // #endregion

  // #region Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.code === "KeyK") {
        e.preventDefault();
        setIsOpen(true);
        // 상태 업데이트 후 포커스 설정
        requestAnimationFrame(() => inputRef.current?.focus());
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);
  // #endregion

  // #region Click Outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      // 데스크톱 인라인 검색창과 모바일 전체화면 검색창을 모두 내부로 인정한다.
      // 모바일 쪽을 빠뜨리면 mousedown 시점에 목록이 닫혀 click이 도달하지 못한다.
      if (containerRef.current?.contains(target)) return;
      if (mobileContainerRef.current?.contains(target)) return;
      setIsOpen(false);
      setIsModeOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);
  // #endregion

  // #region Handlers
  const handleSearch = () => {
    if (!query.trim()) return;
    saveRecentSearch(query.trim());

    // 내 기록 검색: 사용자의 records 페이지로 이동
    if (mode === "records") {
      if (!currentUserId) return;
      router.push(`/${currentUserId}/reading?q=${encodeURIComponent(query.trim())}`);
      setIsOpen(false);
      return;
    }

    // 셀럽 검색: 탐색 페이지로 이동
    // 이름으로 찾는 것이라 탐색의 기본 좁히기(기록 있는 인물만)를 풀어 둔다 — 안 풀면 신화 인물처럼
    // 서재 기록이 없는 사람은 미리보기에는 뜨고 「전체 결과」에서는 사라진다
    if (mode === "celeb") {
      router.push(
        `/explore?search=${encodeURIComponent(query.trim())}&reality=${CELEB_REALITIES.join(",")}&contentPresence=all`
      );
      setIsOpen(false);
      return;
    }

    const categoryParam = mode === "content" ? `&category=${contentCategory}${canSelectBookLanguage && contentCategory === 'book' ? `&bookLanguage=${bookLanguage}` : ''}` : "";
    router.push(`/search?mode=${mode}${categoryParam}&q=${encodeURIComponent(query.trim())}`);
    setIsOpen(false);
  };

  const handleResultClick = (result: SearchResult) => {
    saveRecentSearch(query.trim());
    if (result.type === "content") {
      const category = result.category || "book";
      router.push(getSearchContentHref(result.id, category, bookLanguage));
    } else if (result.type === "celeb") {
      router.push(getCelebProfileUrl(result));
    } else if (result.type === "faction" && result.href) {
      router.push(result.href);
    } else if (result.type === "user") {
      router.push(`/${result.id}`);
    } else if (result.type === "tag") {
      router.push(`/search?mode=tag&q=${encodeURIComponent(result.title.replace("#", ""))}`);
    }
    setIsOpen(false);
  };

  const handleCelebLinkClick = () => {
    saveRecentSearch(query.trim());
    setIsOpen(false);
  };

  const { openQuickRecord } = useQuickRecord();

  const handleAddContent = (result: SearchResult) => {
    if (addingIds.has(result.id) || addedIds.has(result.id)) return;
    setError(null);
    setAddingIds((prev) => new Set(prev).add(result.id));

    startTransition(async () => {
      try {
        const addResult = await addContent({
          id: result.id,
          type: categoryToContentType(result.category || "book"),
          title: result.title,
          creator: result.subtitle,
          thumbnailUrl: result.thumbnail,
          description: result.description,
          releaseDate: result.releaseDate,
          metadata: result.metadata,
          subtype: result.subtype,
          externalSource: result.externalSource,
        });
        
        if (!addResult.success) { setError(tError(addResult.error)); return; }
        if (addResult.success) {
            setAddedIds((prev) => new Set(prev).add(result.id));
            
            // 빠른 기록 패널 열기
            openQuickRecord({
                id: addResult.data.userContentId, // member_contents.id 사용
                contentId: addResult.data.contentId,
                bookLanguage: result.category === 'book' ? bookLanguage : undefined,
                type: categoryToContentType(result.category || "book"),
                title: result.title,
                thumbnailUrl: result.thumbnail,
                creator: result.subtitle,
            });
        }
      } catch (err) {
        console.error("추가 실패:", err);
        setError(tError("UNKNOWN_ERROR"));
      } finally {
        setAddingIds((prev) => {
          const next = new Set(prev);
          next.delete(result.id);
          return next;
        });
      }
    });
  };

  const handleOpenInNewTab = (result: SearchResult) => {
    const category = result.category || "book";
    window.open(getSearchContentHref(result.id, category, bookLanguage), "_blank");
  };

  const handleInputKeyDown = (e: React.KeyboardEvent) => {
    const totalItems = results.length || recentSearches.length;

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setSelectedIndex((prev) => (prev < totalItems - 1 ? prev + 1 : prev));
        break;
      case "ArrowUp":
        e.preventDefault();
        setSelectedIndex((prev) => (prev > 0 ? prev - 1 : -1));
        break;
      case "Enter":
        e.preventDefault();
        if (selectedIndex >= 0) {
          if (results.length > 0) handleResultClick(results[selectedIndex]);
          else if (recentSearches.length > 0) setQuery(recentSearches[selectedIndex]);
        } else if (query.trim()) {
          handleSearch();
        }
        break;
      case "Escape":
        setIsOpen(false);
        inputRef.current?.blur();
        break;
      case "Tab":
        e.preventDefault();
        const currentIndex = SEARCH_MODES.findIndex((m) => m.id === mode);
        const nextIndex = e.shiftKey
          ? (currentIndex - 1 + SEARCH_MODES.length) % SEARCH_MODES.length
          : (currentIndex + 1) % SEARCH_MODES.length;
        setMode(SEARCH_MODES[nextIndex].id);
        break;
    }

    if (e.key === "@" && query === "") {
      e.preventDefault();
      setMode("user");
    }
    // 태그 검색 비활성화
    // else if (e.key === "#" && query === "") {
    //   e.preventDefault();
    //   setMode("tag");
    // }
  };

  const handleModeChange = (newMode: SearchMode) => {
    setMode(newMode);
    setSelectedIndex(-1);
    setResults([]);
    inputRef.current?.focus();
  };

  const handleCategoryChange = (category: ContentCategory) => {
    setContentCategory(category);
    inputRef.current?.focus();
  };
  // #endregion

  return {
    // Refs
    containerRef, mobileContainerRef, inputRef,
    // State
    isOpen, setIsOpen, isModeOpen, setIsModeOpen,
    mode, contentCategory, query, setQuery, bookLanguage,
    setBookLanguage: (language: BookSearchLanguage) => {
      saveBookLanguage(language);
      if (canSelectBookLanguage && pathname === '/search') {
        const params = new URLSearchParams(window.location.search);
        params.set('bookLanguage', language);
        router.push(`/search?${params}`);
      }
    }, error,
    results, recentSearches, isLoading, selectedIndex, setSelectedIndex,
    addingIds, addedIds,
    // Handlers
    handleSearch, handleResultClick, handleCelebLinkClick, handleAddContent, handleOpenInNewTab,
    handleInputKeyDown, handleModeChange, handleCategoryChange, clearRecentSearches,
  };
}

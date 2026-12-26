"use client";

import { useState, useEffect, useRef, lazy, Suspense } from "react";
// 지구본 보기 일시 중단 — 다시 켤 때 아래 「지구본 보기」 주석 블록과 함께 되살린다
// import { useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { MascotEmptyState } from '@/components/shared/mascots/Mascot';
import { Pagination } from "@/components/ui";
import CelebCard, { type CelebCardImage } from "@/components/shared/CelebCard";
import { CELEB_GRID_LAYOUT, CELEB_GRID_LAYOUT_PORTRAIT } from "@/components/shared/celebGridLayout";
import { useDialogueSubtitle } from "@/components/features/game/shared/hooks/useDialogue";
import CelebFiltersDesktop from "./CelebFiltersDesktop";
import CelebFiltersMobile from "./CelebFiltersMobile";
import CelebCompactControls from "./CelebCompactControls";
import { useCelebFilters, PAGE_SIZE_OPTIONS, type CelebRealityTotals } from "./useCelebFilters";
import type { CelebProfile } from "@/types/home";
import type { ProfessionCounts, NationalityCounts, ContentTypeCounts, GenderCounts, getCelebs } from "@/actions/home";
import type { TrendCountry } from "@/constants/trendCountries";
import { useTranslations } from "next-intl";
import RetryBlock from "@/components/ui/pending/RetryBlock";
import PortraitPersonStepper from "@/components/shared/PortraitPersonStepper";

// 인물 카드 눌러 뜨는 요약 모달 — 첫 클릭 때만 늦게 받는다
const CelebDetailModal = lazy(() => import("@/components/features/celeb/modals/CelebDetailModal"));
const CelebGridImageViewer = lazy(() => import("./CelebGridImageViewer"));
// 지구본 보기(일시 중단) — 켤 때만 지구본·분포 자료를 받는다
// const CelebGlobePanel = lazy(() => import("./CelebGlobePanel"));

interface CelebCarouselProps {
  initialCelebs: CelebProfile[];
  initialTotal: number;
  initialTotalPages: number;
  /** 서버의 첫 조회가 실패했을 때 true. 목록 자리에만 재시도를 세운다 */
  initialError?: boolean;
  initialTrendCountry?: TrendCountry;
  initialTrend?: Awaited<ReturnType<typeof getCelebs>>["trend"];
  professionCounts?: ProfessionCounts;
  nationalityCounts?: NationalityCounts;
  nationalityOptions?: string[];
  contentTypeCounts?: ContentTypeCounts;
  genderCounts?: GenderCounts;
  hideHeader?: boolean;
  mode?: "grid" | "carousel";
  syncToUrl?: boolean;
  /** 실존 축별 명부 총수 — 있으면 사실·가상 선택을 따라가는 헤드라인을 단다 */
  realityTotals?: CelebRealityTotals;
  onFilterInteraction?: () => void;
  customContent?: React.ReactNode;
  includeInactive?: boolean;
}

export default function CelebCarousel({
  initialCelebs,
  initialTotal,
  initialTotalPages,
  initialError,
  initialTrendCountry,
  initialTrend,
  professionCounts = {},
  nationalityCounts = [],
  nationalityOptions,
  contentTypeCounts = {},
  genderCounts = [],
  mode = "grid",
  syncToUrl = false,
  realityTotals,
  onFilterInteraction,
  customContent,
  includeInactive = false,
}: CelebCarouselProps) {
  const filters = useCelebFilters({
    initialCelebs,
    initialTotal,
    initialTotalPages,
    initialError,
    initialTrendCountry,
    initialTrend,
    professionCounts,
    nationalityCounts,
    nationalityOptions,
    contentTypeCounts,
    genderCounts,
    syncToUrl,
    includeInactive,
  });

  const [isControlsExpanded, setIsControlsExpanded] = useState(true);
  // 지구본 보기(일시 중단) — 보기 방식은 주소(?view=globe)에 남겨 공유·새로고침해도 유지한다
  // const searchParams = useSearchParams();
  // const [globeView, setGlobeView] = useState(() => syncToUrl && searchParams.get("view") === "globe");
  // const handleGlobeViewChange = (on: boolean) => {
  //   setGlobeView(on);
  //   const params = new URLSearchParams(window.location.search);
  //   if (on) params.set("view", "globe");
  //   else params.delete("view");
  //   const query = params.toString();
  //   window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
  // };
  const { cardImage, handleCardImageChange } = filters;
  const gridRef = useRef<HTMLElement>(null);
  const scrollAfterPageChange = useRef(false);
  useEffect(() => {
    if (!scrollAfterPageChange.current || filters.isLoading) return;
    scrollAfterPageChange.current = false;
    if (!filters.listingError) {
      gridRef.current?.scrollIntoView({ behavior: "instant", block: "start" });
    }
  }, [filters.isLoading, filters.listingError, filters.celebs]);

  const handlePageChange = (page: number) => {
    scrollAfterPageChange.current = syncToUrl;
    filters.handlePageChange(page);
  };
  // 카드를 누르면 상세로 가지 않고 요약 모달 — 목록 위치를 쥐어 ‹ › 넘김도 둔다
  const [previewId, setPreviewId] = useState<string | null>(null);
  const previewIndex = previewId ? filters.celebs.findIndex((c) => c.id === previewId) : -1;
  const previewCeleb = previewIndex >= 0 ? filters.celebs[previewIndex] : null;
  const t = useTranslations("home.ui");
  const tExplore = useTranslations("explore.ui");
  const tHub = useTranslations("explore.hub");
  const handlePreviewChange = (id: string | null) => {
    filters.invalidateListingCache();
    setPreviewId(id);
  };

  // 캐러셀 모드
  if (mode === "carousel") {
    return <CarouselMode celebs={filters.celebs} total={initialTotal} />;
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // 한글 조합을 확정하는 Enter는 검색 제출이 아니다
    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      onFilterInteraction?.();
      filters.handleSearchSubmit();
    }
  };

  // 필터 인터랙션 래퍼
  const withInteraction = <T,>(handler: (v: T) => void) => (value: T) => {
    onFilterInteraction?.();
    handler(value);
  };

  return (
    <div>
      {/* 구획 제목·목차는 탐색 페이지(AtlasNavSections·HubSection)가 쥔다. 명부 규모는 결과 수 옆에서 보인다. */}
      {syncToUrl ? (
        <CelebCompactControls filters={filters} onInteraction={onFilterInteraction}
          cardImage={cardImage} onCardImageChange={handleCardImageChange}
          // 지구본 보기(일시 중단): globeView={globeView} onGlobeViewChange={handleGlobeViewChange}
          // 전체 명부 수와 현재 조건에 맞는 결과 수 — 조작 아래 한 줄(검색 급증 안내 옆)에 선다
          resultLabel={realityTotals ? tHub("archiveResults", { count: filters.total, total: realityTotals[filters.realityValue] }) : tExplore("totalCount", { count: filters.total })} />
      ) : (
        <>
      {/* 셀럽 컨트롤 (PC) */}
      <div className="hidden md:flex mb-6 flex-col items-center">
        {/* 1행: 검색 + 액션 버튼 */}
        <div className="flex w-full max-w-xl items-center justify-center gap-2 mb-3">
          <div className="relative flex-1 min-w-0 group/search">
            <Search size={16} className="absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none z-20" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => filters.handleSearchInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={t("searchPlaceholder")}
              className="w-full min-w-0 h-9 ps-9 pe-9 bg-bg-secondary/60 border border-white/10 rounded-lg text-sm text-text-primary placeholder: focus:outline-none focus:border-accent/40 focus:bg-bg-secondary/90 transition-all font-sans"
            />
            {filters.search && (
              <button
                type="button"
                onClick={() => { onFilterInteraction?.(); filters.handleSearchClear(); }}
                className="absolute end-2 top-1/2 -translate-y-1/2 p-1 hover:bg-white/10 rounded-full hover:text-text-primary transition-colors z-20"
              >
                <X size={12} />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => { onFilterInteraction?.(); filters.handleSearchSubmit(); }}
            aria-label={t("searchButton")}
            disabled={filters.isLoading}
            className="h-9 px-3 bg-accent/10 hover:bg-accent/20 border border-accent/30 hover:border-accent/60 disabled:opacity-50 text-accent text-sm font-medium rounded-lg transition-all duration-300"
          >
            <Search size={16} />
          </button>
        </div>

        {/* 2~4행: 2열 3행 — 직군·국적 / 콘텐츠·성별 / 생년·정렬 */}
        <CelebFiltersDesktop
          wrapperClassName="grid w-full max-w-xl grid-cols-2 gap-2 [&>div]:w-full [&>div>button]:w-full"
          profession={filters.profession}
          nationality={filters.nationality}
          contentType={filters.contentType}
          contentPresence={filters.contentPresence}
          gender={filters.gender}
          sortBy={filters.sortBy}
          search=""
          birthYearMin={filters.birthYearMin}
          birthYearMax={filters.birthYearMax}
          professionCounts={professionCounts}
          nationalityCounts={nationalityCounts}
          contentTypeCounts={contentTypeCounts}
          genderCounts={genderCounts}
          isLoading={filters.isLoading}
          activeLabels={filters.activeLabels}
          onProfessionChange={withInteraction(filters.handleProfessionChange)}
          onNationalityChange={withInteraction(filters.handleNationalityChange)}
          onContentTypeChange={withInteraction(filters.handleContentTypeChange)}
          onContentPresenceChange={withInteraction(filters.handleContentPresenceChange)}
          onGenderChange={withInteraction(filters.handleGenderChange)}
          onSortChange={withInteraction(filters.handleSortChange)}
          onBirthYearChange={(min, max) => { onFilterInteraction?.(); filters.handleBirthYearChange(min, max); }}
          onSearchInput={() => {}}
          onSearchSubmit={() => {}}
          onSearchClear={() => {}}
          hideSearch
        />
      </div>

      {/* 셀럽 컨트롤 (Mobile) */}
      <CelebFiltersMobile
        profession={filters.profession}
        nationality={filters.nationality}
        contentType={filters.contentType}
        contentPresence={filters.contentPresence}
        gender={filters.gender}
        sortBy={filters.sortBy}
        search={filters.search}
        birthYearMin={filters.birthYearMin}
        birthYearMax={filters.birthYearMax}
        professionCounts={professionCounts}
        nationalityCounts={nationalityCounts}
        contentTypeCounts={contentTypeCounts}
        genderCounts={genderCounts}
        isLoading={filters.isLoading}
        activeFilter={filters.activeFilter}
        activeLabels={filters.activeLabels}
        onFilterOpen={filters.setActiveFilter}
        onFilterClose={() => filters.setActiveFilter(null)}
        onProfessionChange={withInteraction(filters.handleProfessionChange)}
        onNationalityChange={withInteraction(filters.handleNationalityChange)}
        onContentTypeChange={withInteraction(filters.handleContentTypeChange)}
        onContentPresenceChange={withInteraction(filters.handleContentPresenceChange)}
        onGenderChange={withInteraction(filters.handleGenderChange)}
        onSortChange={withInteraction(filters.handleSortChange)}
        onBirthYearChange={(min, max) => { onFilterInteraction?.(); filters.handleBirthYearChange(min, max); }}
        onSearchInput={(v) => { onFilterInteraction?.(); filters.handleSearchInput(v); }}
        onSearchSubmit={() => { onFilterInteraction?.(); filters.handleSearchSubmit(); }}
        onSearchClear={() => { onFilterInteraction?.(); filters.handleSearchClear(); }}
        isExpanded={isControlsExpanded}
        onToggleExpand={() => setIsControlsExpanded(!isControlsExpanded)}
      />
        </>
      )}

      {/* 지구본 보기(일시 중단)
      {globeView && !customContent && (
        <Suspense fallback={null}>
          <CelebGlobePanel filters={filters} onInteraction={onFilterInteraction} />
        </Suspense>
      )} */}

      {/* 커스텀 컨텐츠 또는 셀럽 그리드 영역 */}
      {customContent ? (
        <div key="custom" className="animate-fade-in">
          {customContent}
        </div>
      ) : (
        <section key="grid" ref={gridRef} aria-label={t("celebArchive")} aria-busy={filters.isLoading}
          className="relative scroll-mt-20 animate-fade-in">
          {/* 결과 수는 조작 아래 한 줄이 쥔다(CelebCompactControls resultLabel) */}
          {filters.listingError && !filters.isLoading && <div role="status"><RetryBlock message={t("listLoadFailed")} onRetry={filters.retryListing} /></div>}
          {filters.celebs.length === 0 && !filters.isLoading && !filters.listingError && <EmptyState />}
          {filters.isLoading && filters.celebs.length === 0 && <GridSkeleton imageMode={cardImage} />}
          {filters.celebs.length > 0 && (
            <>
              <CelebGrid celebs={filters.celebs} isLoading={filters.isLoading} quiet={syncToUrl} showInfluence={filters.sortBy === "influence"} onSelect={handlePreviewChange} imageMode={cardImage} />
              <div className="mt-8">
                <Pagination
                  presentation={syncToUrl ? "quiet" : "default"}
                  getPageHref={syncToUrl ? filters.getPageHref : undefined}
                  isLoading={filters.isLoading}
                  currentPage={filters.currentPage}
                  totalPages={filters.totalPages}
                  onPageChange={handlePageChange}
                  pageSize={filters.pageSize}
                  pageSizeOptions={PAGE_SIZE_OPTIONS}
                  onPageSizeChange={filters.handlePageSizeChange}
                  showPageSizeSelector
                />
              </div>
            </>
          )}
        </section>
      )}

      {previewCeleb && (
        <Suspense fallback={null}>
          <CelebDetailModal
            celeb={previewCeleb}
            isOpen
            onClose={() => handlePreviewChange(null)}
            onNavigate={(direction) => {
              const next = filters.celebs[previewIndex + (direction === "prev" ? -1 : 1)];
              if (next) setPreviewId(next.id);
            }}
            hasPrev={previewIndex > 0}
            hasNext={previewIndex < filters.celebs.length - 1}
          />
        </Suspense>
      )}
    </div>
  );
}

// #region 하위 컴포넌트 (Helper Components)
function EmptyState() {
  const guide = useTranslations('mascot');
  return <MascotEmptyState kind="owl" message={guide('figureSearchEmpty')} description={guide('figureSearchHint')} />;
}

function GridSkeleton({ imageMode }: { imageMode: CelebCardImage }) {
  const gridLayout = imageMode === "portrait" ? CELEB_GRID_LAYOUT_PORTRAIT : CELEB_GRID_LAYOUT;
  return (
    <div className={`${gridLayout} gap-y-2 md:gap-y-6`}>
      {Array.from({ length: 12 }).map((_, i) => (
        <div key={i} className="aspect-[13/19] bg-bg-card animate-pulse rounded-xl" />
      ))}
    </div>
  );
}
// #endregion

/** 탐색 인물 격자. children은 마지막 카드 뒤 칸으로 붙는다(예: 세력도감 테마 칸의 「더 보기」) */
export function CelebGrid({ celebs, isLoading, quiet = false, showInfluence = false, onSelect, imageMode, children }: { celebs: CelebProfile[]; isLoading: boolean; quiet?: boolean; showInfluence?: boolean; /** 카드를 누르면 상세 이동 대신 부른다 */ onSelect?: (id: string) => void; imageMode?: CelebCardImage; children?: React.ReactNode }) {
  const portraitGridRef = useRef<HTMLDivElement>(null);
  const { handleSubtitle } = useDialogueSubtitle();
  const [imagePreviewId, setImagePreviewId] = useState<string | null>(null);
  const loadingClass = isLoading ? "opacity-50 pointer-events-none" : "";
  const gridLayout = imageMode === "portrait" ? CELEB_GRID_LAYOUT_PORTRAIT : CELEB_GRID_LAYOUT;

  return (
    <>
      <div ref={portraitGridRef} className={`${gridLayout} gap-y-2 md:gap-y-6 ${loadingClass}`}>
        {celebs.map((celeb) => (
          <div key={celeb.id} data-portrait-person={celeb.id}>
          <CelebCard
            id={celeb.id}
            nickname={celeb.nickname}
            avatar_url={celeb.avatar_url}
            title={celeb.title}
            count={celeb.content_count}
            countIcon={false}
            celebProfile={celeb}
            shape="square"
            presentation={quiet ? "quiet" : "default"}
            showInfluence={showInfluence}
            onSelect={onSelect}
            imageMode={imageMode}
            onImageZoom={setImagePreviewId}
            // 탐색·세력도감 인물 격자 — 늘어선 카드 중 올린 카드가 한눈에 보이게 한다
            emphasizeHover
            onSubtitle={handleSubtitle}
          />
          </div>
        ))}
        {children}
      </div>
      {imageMode === "portrait" && !isLoading && <PortraitPersonStepper containerRef={portraitGridRef} listKey={celebs.map(celeb => celeb.id).join(",")} />}
      {imagePreviewId && <Suspense fallback={null}>
        <CelebGridImageViewer celebs={celebs} activeId={imagePreviewId}
          onSelect={setImagePreviewId} onClose={() => setImagePreviewId(null)} />
      </Suspense>}
    </>
  );
}

function CarouselMode({ celebs, total }: { celebs: CelebProfile[]; total: number }) {
  const { handleSubtitle } = useDialogueSubtitle();

  if (total === 0) return null;

  const pcCelebs = celebs.slice(0, 12);
  const mobileCelebs = celebs.slice(0, 5);

  return (
    <div className="relative">
      {/* 모바일: 정적 그리드 */}
      <div className="md:hidden grid grid-cols-3 gap-2 px-0.5">
        {mobileCelebs.map((celeb) => (
          <CelebCard
            key={celeb.id}
            id={celeb.id}
            nickname={celeb.nickname}
            avatar_url={celeb.avatar_url}
            title={celeb.title}
            count={celeb.content_count}
            countIcon={false}
            celebProfile={celeb}
            onSubtitle={handleSubtitle}
          />
        ))}
        <MoreLink />
      </div>

      {/* PC: Grid */}
      <div className="hidden md:grid grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 2xl:grid-cols-8 gap-6">
        {pcCelebs.map((celeb) => (
          <CelebCard
            key={celeb.id}
            id={celeb.id}
            nickname={celeb.nickname}
            avatar_url={celeb.avatar_url}
            title={celeb.title}
            count={celeb.content_count}
            countIcon={false}
            celebProfile={celeb}
            onSubtitle={handleSubtitle}
          />
        ))}
      </div>
    </div>
  );
}

function MoreLink() {
  return (
    /* 배경 강조는 즉각 축이다(ui-hover). 확대되는 화살표 원만 연출 축으로 남긴다.
       Link는 @/i18n/navigation 것이어야 영문 화면에서 /en 접두사가 붙는다 */
    <Link
      href="/explore"
      className="group flex flex-col items-center justify-center gap-2 bg-accent/5 border-dashed border-2 border-accent/20 hover:bg-accent/10 rounded-sm aspect-[13/19] w-full"
    >
      <div className="w-8 h-8 rounded-full border border-accent/30 flex items-center justify-center group-hover:scale-110 transition-transform">
        <span className="text-accent text-lg">→</span>
      </div>
      <span className="text-[11px] font-bold text-accent tracking-widest uppercase">MORE</span>
    </Link>
  );
}
// #endregion

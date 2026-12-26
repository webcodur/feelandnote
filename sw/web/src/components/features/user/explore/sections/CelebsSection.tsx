/*
  파일명: /components/features/user/explore/sections/CelebsSection.tsx
  기능: 셀럽 섹션 (그리드 뷰)
  책임: 셀럽 목록을 필터링하여 보여준다.
*/ // ------------------------------

"use client";

import CelebCarousel from "@/components/features/home/CelebCarousel";
import type { CelebProfile } from "@/types/home";
import type { getCelebs, ProfessionCounts, NationalityCounts, ContentTypeCounts, GenderCounts } from "@/actions/home";
import type { TrendCountry } from "@/constants/trendCountries";
import type { CelebRealityTotals } from "@/components/features/home/useCelebFilters";

interface Props {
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
  realityTotals?: CelebRealityTotals;
}

export default function CelebsSection({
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
  realityTotals,
}: Props) {
  return (
    <div className="min-h-[400px]">
      <CelebCarousel
        initialCelebs={initialCelebs}
        initialTotal={initialTotal}
        initialTotalPages={initialTotalPages}
        initialError={initialError}
        initialTrendCountry={initialTrendCountry}
        initialTrend={initialTrend}
        professionCounts={professionCounts}
        nationalityCounts={nationalityCounts}
        nationalityOptions={nationalityOptions}
        contentTypeCounts={contentTypeCounts}
        genderCounts={genderCounts}
        realityTotals={realityTotals}
        mode="grid"
        hideHeader={false}
        syncToUrl
      />
    </div>
  );
}

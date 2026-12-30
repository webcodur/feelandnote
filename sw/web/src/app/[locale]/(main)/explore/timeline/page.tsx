/*
  파일명: /app/(main)/explore/timeline/page.tsx
  기능: 국가별 셀럽 연대기 페이지
  책임: 국가별로 셀럽을 시간순으로 보여준다. 별도 태그 없이 기존 데이터(nationality, birth_date)를 활용.
*/ // ------------------------------

import { getTranslations, setRequestLocale } from "next-intl/server";
import { TimelinePending } from "@/components/shared/PagePending";
import { cache } from "react";
import { getAlternates } from "@/lib/seo";
import { getCelebTimeline } from "@/actions/home/getCelebTimeline";
import TimelineSection from "@/components/features/user/explore/sections/TimelineSection";
import { paginateTimeline } from "@/components/features/user/explore/sections/TimelineSection/pagination";
import { redirect } from "@/i18n/navigation";
import { getCountryNameByLocale } from "@/lib/countries";
import { getVisitorCountry } from "@/lib/visitorCountryServer";
import Lane from "@/components/ui/pending/Lane";
import { RetryBlock } from "@/components/ui/pending";

// 국가·페이지 쿼리는 요청마다 읽고, 전체 목록 조회는 getCelebTimeline 캐시를 쓴다.
export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ country?: string | string[]; page?: string | string[] }>;
}

const readTimeline = cache(async (locale: "ko" | "en", country?: string, page?: string) => {
  const data = await getCelebTimeline(locale);
  return {
    ...paginateTimeline(data, country, page, await getVisitorCountry()),
    countries: data.countries.map((item) => ({ ...item, name: getCountryNameByLocale(item.code, locale) })),
  };
});

export async function generateMetadata({ params, searchParams }: PageProps) {
  const { locale } = await params;
  const search = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "explore.timelinePage" });
  const data = await readTimeline(locale === "en" ? "en" : "ko", typeof search.country === "string" ? search.country : undefined, typeof search.page === "string" ? search.page : undefined);
  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    // 국가를 고르지 않은 주소는 접속 국가에 따라 내용이 달라져도 정본이 하나다. 고른 국가·쪽만 자기 주소를 정본으로 둔다
    alternates: getAlternates(search.country === undefined && search.page === undefined ? "/explore/timeline" : data.path, locale === "en" ? "en" : "ko"),
  };
}

async function TimelineContent({ locale, search }: { locale: "en" | "ko"; search: Awaited<PageProps["searchParams"]> }) {
  const country = typeof search.country === "string" ? search.country : undefined;
  const page = typeof search.page === "string" ? search.page : undefined;
  let data: Awaited<ReturnType<typeof readTimeline>>;
  try {
    data = await readTimeline(locale, country, page);
  } catch {
    return <RetryBlock />;
  }
  if ((country !== undefined && country !== data.country) || (page !== undefined && page !== String(data.page))) {
    redirect({ href: data.path, locale });
  }

  return <TimelineSection {...data} />;
}

export default async function Page({ params, searchParams }: PageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <Lane fallback={<TimelinePending />}>
    <TimelineContent locale={locale === "en" ? "en" : "ko"} search={await searchParams} />
  </Lane>;
}

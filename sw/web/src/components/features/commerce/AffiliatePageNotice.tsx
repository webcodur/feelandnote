"use client";

import { useTranslations } from "next-intl";

/** 쿠팡 파트너스 대가성 문구 — 페이지에 쿠팡 직행 단추(`data-coupang-partners`)가 있고 같은 문구를 이미 실은 자리
    (`data-affiliate-notice-inline`, 예: 차트 안내 줄)가 없을 때만 본문 맨 위에 한 번 보인다 */
export default function AffiliatePageNotice() {
  const t = useTranslations("content.purchase");
  return <p data-affiliate-page-notice
    className="mx-auto mb-4 hidden w-fit max-w-full rounded-control border border-border/70 bg-bg-secondary/40 px-3 py-1.5 text-center text-xs leading-relaxed text-balance break-keep text-text-secondary [body:has([data-coupang-partners]):not(:has([data-affiliate-notice-inline]))_&]:block">
    {t("partnersNotice")}
  </p>;
}

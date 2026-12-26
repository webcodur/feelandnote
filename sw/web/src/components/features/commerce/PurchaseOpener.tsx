"use client";

import type { CSSProperties, MouseEventHandler } from "react";
import { ArrowUpRight, ShoppingBag } from "lucide-react";
import { useTranslations } from "next-intl";
import { BOOK_PURCHASE_LABEL_STYLE, BOOK_PURCHASE_OPENER_STYLE } from "@/constants/affiliatePlatforms";
import { cn } from "@/lib/utils";
import { ACCESS_OPENER_SPECTRUM } from "./contentAccessStyles";

const OPENER_BASE = "group/purchase flex h-11 cursor-pointer items-center justify-center overflow-hidden rounded-control border text-center font-medium whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-accent";
const OPENER_SIZE = "w-full max-w-full px-1.5 text-xs @min-[128px]/purchase:text-sm @min-[148px]/purchase:px-3";

// 모든 구매·감상 진입점의 이름·누르는 크기·즉각 반응을 한곳에서 맞춘다.
// 포스터 아래에서는 포스터 열의 폭을 그대로 채운다. 글자 길이·고정 최대 폭으로 줄이지 않는다.
// 판매처는 구매 창 안에서 보여 준다.
export default function PurchaseOpener({ type, onOpen, expanded, className, primary = false }: {
  type: string;
  onOpen: () => void;
  expanded?: boolean;
  className?: string;
  primary?: boolean;
}) {
  const t = useTranslations("content.access");
  const spectrum = ACCESS_OPENER_SPECTRUM[type as keyof typeof ACCESS_OPENER_SPECTRUM];
  return <button type="button" data-purchase-link aria-haspopup="dialog" aria-expanded={expanded}
    style={spectrum && !primary ? { "--purchase-spectrum": spectrum } as CSSProperties : undefined}
    onClick={event => { event.preventDefault(); event.stopPropagation(); onOpen(); }}
    className={cn(
      OPENER_BASE,
      primary ? "w-fit max-w-full px-3 text-sm" : OPENER_SIZE,
      primary ? "border-accent bg-accent text-bg-main hover:border-accent-hover hover:bg-accent-hover"
        : BOOK_PURCHASE_OPENER_STYLE,
      className,
    )}>
    <span className={cn("min-w-0", !primary && BOOK_PURCHASE_LABEL_STYLE)}>{t("open")}</span>
  </button>;
}

/** 서점 선택창 없이 한 서점으로 곧바로 보내는 버튼 — 크기·반응은 PurchaseOpener와 같다 */
export function PurchaseDirectLink({ href, label, ariaLabel, storeClassName, affiliate, coupangPartners = false, className, onClick }: {
  href: string;
  label: string;
  ariaLabel: string;
  /** 서점 고정 색 — `purchaseButtonStyle(platform)` */
  storeClassName: string;
  affiliate: boolean;
  /** 쿠팡 파트너스 링크 — 페이지 맨 위의 대가성 문구(AffiliatePageNotice)를 켠다 */
  coupangPartners?: boolean;
  className?: string;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
}) {
  const t = useTranslations("content.access");
  return <a href={href} target="_blank" data-purchase-link data-coupang-partners={coupangPartners ? "" : undefined} rel={affiliate ? "noopener noreferrer nofollow sponsored" : "noopener noreferrer"}
    title={ariaLabel} aria-label={[ariaLabel, t("newWindow")].join(" · ")}
    onClick={event => { event.stopPropagation(); onClick?.(event); }}
    className={cn(OPENER_BASE, OPENER_SIZE, "font-semibold tracking-tight [text-shadow:0_1px_1px_rgb(0_0_0/0.22)] shadow-[inset_0_1px_0_rgb(255_255_255/0.3),0_1px_2px_rgb(0_0_0/0.14)]", storeClassName, className)}>
    {/* 아이콘·이름·화살표를 한 덩어리로 묶어, 테두리·그림자(즉시)와 함께 하나의 반응으로 움직인다 */}
    <span className={cn("min-w-0 gap-1.5", BOOK_PURCHASE_LABEL_STYLE)}>
      {/* 화살표는 이름이 잘리지 않는 폭(148px)부터 붙는다. 표지 폭(128px) 버튼에서는 이름이 먼저다. 이름이 긴 영어 화면은 가방도 뺀다. */}
      <ShoppingBag size={15} aria-hidden className="shrink-0 @max-[148px]/purchase:[&:lang(en)]:hidden" />
      <span className="min-w-0 truncate">{label}</span>
      <ArrowUpRight size={14} aria-hidden className="hidden shrink-0 opacity-80 @min-[148px]/purchase:block" />
    </span>
  </a>;
}

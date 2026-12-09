"use client";

import { useCallback, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { AFFILIATE_PLATFORMS, purchaseButtonStyle, type AffiliateLink } from "@/constants/affiliatePlatforms";
import { getBookPurchaseLinks, type BookPurchaseOptions } from "@/lib/books/bookPurchaseLinks";
import { isAffiliatePurchaseLink } from "@/lib/books/bookPurchaseRedirect";
import PurchaseOpener, { PurchaseDirectLink } from "./PurchaseOpener";
import { trackCommerceClick, trackEvent } from "@/lib/analytics/track";
import { cn } from "@/lib/utils";

// 서점 선택창과 판매 정보 조회는 버튼을 누를 때만 불러온다.
const BookPurchaseModal = dynamic(() => import("./BookPurchaseModal"), { ssr: false });

interface BookPurchaseSummaryProps extends Pick<BookPurchaseOptions, 'metadata' | 'sources' | 'bookPurchaseBlocked' | 'editionKind' | 'textScope' | 'publisher' | 'releaseDate'> {
  /** 구매 대상 판본의 언어. 화면 언어가 달라도 같은 판본으로 연결한다. */
  bookLocale?: 'ko' | 'en';
  /** 우리 작품 — YES24 경유 주소와 판매 정보를 얻는다 */
  contentId?: string;
  /** 고른 판본. 없으면 한국어 기본 판본으로 잡는다 */
  editionId?: number;
  /** 외부 차트 항목처럼 우리 작품이 아닐 때 — ISBN으로 곧바로 조회한다 */
  isbn?: string;
  /** 선택창의 작품 표시와 서점 검색에 쓸 책 이름·저자 */
  title?: string | null;
  creator?: string | null;
  /** 현재 화면에서 선택한 판본의 표지 */
  thumbnail?: string | null;
  /** 보유 서점 링크 — 쿠팡·아마존·교보·알라딘 등. 언어가 다른 링크는 걸러낸다 */
  links?: readonly AffiliateLink[];
  /** 우리 작품이 아닌 외부 항목의 YES24 직통 주소(제휴 주소 우선) */
  yes24Href?: string;
  /** 놓인 자리. 작품 상세만 서점 선택창을 열고, 나머지는 쿠팡으로 곧바로 보낸다 */
  placement?: string;
  /** 켜기 조건 — 도서 판매대에서만 true로 넘긴다 */
  enabled?: boolean;
  className?: string;
  /** 단추에 덧붙일 클래스 — 자리마다 정렬·여백을 맞춘다 */
  chipClassName?: string;
}

/** 서점 선택창(네 곳 나란히)을 여는 유일한 자리 */
const DETAIL_PLACEMENT = "content-detail";

export default function BookPurchaseSummary({
  bookLocale,
  contentId,
  editionId,
  isbn,
  title,
  creator,
  thumbnail,
  links: existingLinks = [],
  yes24Href,
  placement,
  enabled = true,
  className,
  chipClassName,
  metadata,
  sources,
  bookPurchaseBlocked,
  editionKind,
  textScope,
  publisher,
  releaseDate,
}: BookPurchaseSummaryProps) {
  const displayLocale = useLocale();
  const locale = bookLocale ?? displayLocale;
  const pathname = usePathname();
  const t = useTranslations("content.purchase");
  const [isOpen, setIsOpen] = useState(false);

  const closeModal = useCallback(() => setIsOpen(false), []);

  const links = useMemo(() => enabled ? getBookPurchaseLinks({
    locale, contentId, editionId, isbn, title, creator, links: existingLinks, yes24Href,
    metadata, sources, bookPurchaseBlocked, editionKind, textScope, publisher, releaseDate,
  }) : [], [enabled, existingLinks, locale, yes24Href, contentId, editionId, isbn, title, creator,
    metadata, sources, bookPurchaseBlocked, editionKind, textScope, publisher, releaseDate]);

  if (!enabled || !links.length) return null;

  // 기본은 쿠팡 한 곳으로 곧바로 간다(영어 판본은 아마존). 서점을 비교해 고르는 창은 작품 상세에만 둔다.
  if (placement !== DETAIL_PLACEMENT) {
    const link = links.find(item => item.platform === "coupang") ?? links[0];
    const store = AFFILIATE_PLATFORMS[link.platform].label;
    const label = t(link.linkKind === "search" ? "searchStore" : "visitStore", { store });
    const affiliate = isAffiliatePurchaseLink(link);
    return (
      <div className={cn("@container/purchase min-w-0", className)}>
        <PurchaseDirectLink href={link.url} label={label} ariaLabel={label}
          storeClassName={cn(purchaseButtonStyle(link.platform), chipClassName)}
          affiliate={affiliate} coupangPartners={affiliate && link.platform === "coupang"}
          onClick={() => trackCommerceClick({ screen: pathname, target: link.linkKind === "search" ? "search" : "product",
            contentId, editionId, platform: link.platform, locale })} />
      </div>
    );
  }

  return (
    <div className={cn("@container/purchase min-w-0", className)}>
      <PurchaseOpener type="BOOK" expanded={isOpen} className={chipClassName}
        onOpen={() => {
          setIsOpen(true);
          trackEvent("commerce_open", { screen: pathname, locale: displayLocale, book_locale: locale, store_count: links.length,
            ...(contentId !== undefined && { content_id: contentId }),
            ...(editionId !== undefined && { edition_id: editionId }) });
        }} />
      {isOpen && <BookPurchaseModal bookLocale={bookLocale} title={title} creator={creator} thumbnail={thumbnail} isbn={isbn} links={links} onClose={closeModal} tracking={{ contentId, editionId }} />}
    </div>
  );
}

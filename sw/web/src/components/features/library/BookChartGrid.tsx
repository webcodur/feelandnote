/*
  파일명: /components/features/library/BookChartGrid.tsx
  기능: 서재 베스트셀러 차트
  책임: 서점 차트(한국어 YES24 일별 종합·영어 Apple Books 유료 전자책)를 서비스 공통 상품 목록(AffiliateBookList)으로 그린다.
        차트 항목은 우리 작품이 아니라 카드가 책 정보 모달(Yes24BookModal)을 띄운다.
        구매 모듈은 한국어에서 YES24 제휴 주소(없으면 상품 주소), 영어에서 제목·저자로 Amazon 도서 검색을 연다.
        도서만 20위까지 받아 오므로 처음에는 10위까지 보이고, 버튼으로 나머지를 펼친다 — 다른 분야(10위 안팎)와 첫 화면 길이를 맞춘다.
*/ // ------------------------------

"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ChevronDown } from "lucide-react";
import type { AffiliateBook } from "@/actions/home/getAffiliateBooks";
import type { BestsellerItem } from "@/actions/library/types";
import AffiliateBookList from "@/components/shared/AffiliateBookList";
import { EXPLORE_CONTROL_CLASS } from "@/components/shared/ExploreSearchControls";
import Yes24BookModal from "./Yes24BookModal";

/** 처음 보이는 순위 수 — 나머지는 「11~20위 더 보기」로 편다 */
const BOOK_CHART_INITIAL = 10;

export default function BookChartGrid({ items }: { items: BestsellerItem[] }) {
  const t = useTranslations("library.popular");
  const locale = useLocale();
  const [openId, setOpenId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  const books: AffiliateBook[] = items.flatMap((item) => item.source_url
    ? [{
      contentId: item.id,
      title: item.title,
      creator: item.creator || undefined,
      thumbnail: item.thumbnail_url ?? undefined,
      // 쿠팡 판매 주소가 없는 서점 차트다 — 비워 두어야 쿠팡 버튼이 서지 않는다
      url: "",
      rank: item.rank,
      purchaseHref: item.purchase_url ?? item.source_url,
      isbn: item.isbn ?? undefined,
      // 우리 DB에 없는 책이라 카드의 소개 뱃지는 차트가 준 소개문·서지를 그대로 띄운다
      description: item.description,
      metadata: {
        publisher: item.publisher ?? undefined,
        publishDate: item.published_date ?? undefined,
        isbn: item.isbn ?? undefined,
      },
    }]
    : []);
  const shown = expanded ? books : books.slice(0, BOOK_CHART_INITIAL);
  const hidden = books.slice(shown.length);
  const openItem = openId ? items.find((item) => item.id === openId) : undefined;

  return (
    <div className="mx-auto max-w-6xl">
      <AffiliateBookList
        books={shown}
        mobileGrid
        heading={t("chartTitle")}
        buyLabel={t("viewAtStore")}
        platform={locale === "en" ? "amazon" : "yes24"}
        rankLabel={(rank) => t("rank", { rank })}
        onDetail={(book) => setOpenId(book.contentId)}
        clickModalHasIntroduction
        hideHeading
      />
      {hidden.length > 0 && (
        <div className="mt-6 flex justify-center md:mt-8">
          <button type="button" onClick={() => setExpanded(true)} className={`${EXPLORE_CONTROL_CLASS} px-5`}>
            {t("showMoreRanks", { from: hidden[0].rank ?? shown.length + 1, to: hidden[hidden.length - 1].rank ?? books.length })}
            <ChevronDown size={15} className="shrink-0 text-text-tertiary" aria-hidden />
          </button>
        </div>
      )}
      {openItem && <Yes24BookModal key={openItem.id} item={openItem} onClose={() => setOpenId(null)} />}
    </div>
  );
}

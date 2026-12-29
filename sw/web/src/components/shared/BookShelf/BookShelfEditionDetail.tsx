"use client";

import type { ReactNode } from "react";
import { BookOpenText } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { BookShelfBook } from "./types";
import type { FigureBookEdition } from "@/actions/figure-books/figureBookLocale";
import ContentCover from "@/components/ui/ContentCover";
import ContentCoverLink from "@/components/shared/ContentCoverLink";
import NoEditionBadge from "@/components/ui/NoEditionBadge";
import { isBookPurchaseAvailable } from "@/lib/books/bookShelf";
import BookShelfEditionHeading from "./BookShelfEditionHeading";
import BookShelfArrival from "./BookShelfArrival";
import ContentIntro from "@/components/shared/ContentReading/ContentIntro";
import ContentPurchaseAction from "@/components/features/commerce/ContentPurchaseAction";
import type { AffiliateLink } from "@/constants/affiliatePlatforms";
import { useBookIntroduction } from "@/hooks/useBookIntroduction";
import RetryBlock from "@/components/ui/pending/RetryBlock";
import { getContentDetailHref } from "@/lib/books/contentEdition";
import styles from "./BookShelf.module.css";
import BookShelfSlabHeading from "./BookShelfSlabHeading";
import { Link } from "@/i18n/navigation";
import slab from "./BookShelfSlab.module.css";

interface Props {
  source: BookShelfBook;
  edition?: FigureBookEdition;
  active?: boolean; lazyIntroduction?: boolean;
  loading?: boolean;
  sharedEditionKeys?: ReadonlySet<string>;
  showIntroduction?: boolean;
  onOpenList?: () => void;
  editionNav?: ReactNode; footer?: ReactNode;
}

function formatDate(value: string | null, locale: string): string | null {
  if (!value) return null;
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "ko-KR", {
    year: "numeric", month: "short", day: "numeric", timeZone: "UTC",
  }).format(date);
}

/** 작품을 고른 뒤에는 모든 책장이 같은 표지·판본·소개·서지를 보여준다. */
export default function BookShelfEditionDetail({ source, edition: selectedEdition, active = true, lazyIntroduction = false, sharedEditionKeys, loading = false, showIntroduction = true, onOpenList, editionNav, footer }: Props) {
  const locale = useLocale();
  const t = useTranslations("celebPage");
  const edition = selectedEdition ?? source.editions[0]
    ?? { id: undefined, title: source.title, creator: source.creator, thumbnailUrl: source.thumbnailUrl,
      isbn: source.isbn, publisher: source.publisher, releaseDate: source.releaseDate,
      description: source.description, bookIntroduction: source.bookIntroduction,
      sources: source.sources, editionKind: null, textScope: null,
      introductionAttribution: source.introductionAttribution, platform: null, purchaseUrl: null,
      affiliateLinks: source.affiliateLinks, locale: undefined };
  const introduction = useBookIntroduction(showIntroduction ? edition.bookIntroduction : null, edition.locale ?? locale, edition.description, lazyIntroduction);
  const busy = loading || introduction.pending;
  const purchaseLinks: AffiliateLink[] = [
    ...(edition.purchaseUrl && edition.platform ? [{ platform: edition.platform, url: edition.purchaseUrl }] : []),
    ...(edition.affiliateLinks ?? []),
  ];
  const meta = [
    { label: t("sourceWorkPublisher"), value: edition.publisher },
    { label: t("sourceWorkReleaseDate"), value: formatDate(edition.releaseDate ?? null, locale) },
    { label: "ISBN", value: edition.isbn },
  ].filter((item): item is { label: string; value: string } => Boolean(item.value));

  return (
    <article ref={lazyIntroduction ? introduction.ref : undefined} className="grid grid-cols-[120px_minmax(0,1fr)] gap-x-4 px-4 py-5 sm:grid-cols-[148px_minmax(0,1fr)] lg:grid-cols-[184px_minmax(0,1fr)] sm:grid-rows-[auto_1fr] sm:gap-x-7 sm:px-6 sm:py-7"
      data-bookshelf-feature={active ? true : undefined} data-book-id={source.id} data-edition-id={edition.id} aria-busy={busy}>
      <div data-testid="related-book-media" className="min-w-0 self-start sm:row-span-2">
        <div className={slab.cover}><div className={styles.coverImage}>
          <ContentCoverLink href={getContentDetailHref(source.id, edition.id)} title={edition.title}
            imageSrc={edition.thumbnailUrl} className="absolute inset-0 h-full w-full">
            <ContentCover src={edition.thumbnailUrl} alt={edition.title}
              sizes="(max-width: 639px) 120px, 184px" className="object-cover"
              fallback={<BookOpenText size={28} className="absolute inset-0 m-auto text-text-tertiary" aria-hidden />} />
          </ContentCoverLink>
          <NoEditionBadge contentType="BOOK" variant="cover" badge={source.titleBadge} />
        </div></div>
        <ContentPurchaseAction type="BOOK" placement="bookshelf-edition" enabled={isBookPurchaseAvailable(source)} bookLocale={edition.locale} contentId={source.id} editionId={edition.id} isbn={edition.isbn ?? undefined}
          title={edition.title || source.title} creator={edition.creator || source.creator}
          thumbnail={edition.thumbnailUrl} links={purchaseLinks}
          metadata={source.metadata} sources={edition.sources} bookPurchaseBlocked={edition.id === undefined ? source.bookPurchaseBlocked : undefined}
          editionKind={edition.editionKind} textScope={edition.textScope} publisher={edition.publisher} releaseDate={edition.releaseDate}
          className="mt-4 w-full" />
        <Link href={getContentDetailHref(source.id, edition.id)} prefetch={false}
          className={`${slab.book} mt-2 hidden min-h-11 w-full items-center justify-center gap-2 px-3 text-sm font-black text-text-primary outline-none hover:text-accent focus-visible:ring-2 focus-visible:ring-accent sm:flex`}>
          <BookOpenText size={16} aria-hidden />{t("sourceWorkOpen")}
        </Link>
      </div>
      <div className="min-w-0 self-center sm:self-start">
        <BookShelfSlabHeading title={source.title} creator={source.creator} badge={source.titleBadge} list={onOpenList && { label: t("bookShelfBookList"), onToggle: onOpenList }} />
        <BookShelfEditionHeading source={source} edition={edition} sharedEditionKeys={sharedEditionKeys} />
      </div>
      <div className="col-span-2 mt-5 min-w-0 sm:col-span-1 sm:col-start-2" aria-busy={busy}>
        {showIntroduction && introduction.failed && <RetryBlock onRetry={introduction.retry} />}
        {showIntroduction && !introduction.failed && <div className={slab.introduction}>
          <ContentIntro key={edition.id ?? source.id} category="book" isLoading={busy}
            brief={{ contentId: source.id, category: "book", description: introduction.description,
              bookIntroduction: edition.bookIntroduction, introductionAttribution: introduction.attribution ?? edition.introductionAttribution,
              releaseDate: edition.releaseDate ?? null, metadata: null }} />
        </div>}
      {meta.length > 0 && <BookShelfArrival name="metadata" ready={!loading} className="min-w-0">
      {/* 모바일 여백도 높이 측정 대상에 넣어 마지막 서지 행이 잘리지 않게 한다. */}
      <div className="pt-5">
      <dl className={slab.meta}>
        {meta.map(({ label, value }) => <div key={label} className="grid min-h-11 grid-cols-[84px_minmax(0,1fr)] text-sm sm:grid-cols-[116px_minmax(0,1fr)]">
          <dt className="flex items-center justify-center px-2 py-2 text-center font-bold text-text-secondary">{label}</dt><dd className="flex min-w-0 items-center break-all px-4 py-2 font-semibold text-text-primary">{value}</dd>
        </div>)}
      </dl></div></BookShelfArrival>}
        {editionNav}
        {footer}
      </div>
    </article>
  );
}

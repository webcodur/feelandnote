/*
  파일명: /components/shared/AffiliateBookList.tsx
  기능: 책 상품 선반 — 서비스 공통 작품 카드(ContentCard) 아래에 YES24·쿠팡·아마존 버튼
  책임: 홈 추천도서, 인물 상세 「인물과 책」, 세력도감 인물 모달·작품 선반, 서재 베스트셀러 차트가 같은 선반을 쓴다.
        카드는 ContentCard 한 벌이다 — 표지 좌하단 인원 뱃지(감상 인물 명단), 번역본 없음·절판 띠까지 공통 카드가 쥔다.
        카드 본체는 언제나 「보기」다 — 우리 작품은 작품 상세로, 상세가 없는 외부 차트 항목은 onDetail이 띄우는 책 정보 모달로.
        사러 가는 길은 카드 아래 판매처 버튼 하나다. 외부 차트 항목도 같은 구매 창에서 확인한 서점 링크를 고른다.
        groups를 넘기면 책의 종류가 갈리는 자리마다 세로 구분선이 서고, 누르면 좌우 구간의 뜻을 설명한다.
*/
"use client";

import { Fragment, useState, type ReactNode } from 'react'
import ContentPurchaseAction from "@/components/features/commerce/ContentPurchaseAction";
import ContentCard from '@/components/ui/cards/ContentCard'
import Modal, { ModalBody } from '@/components/ui/Modal'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import CenteredSectionHeading from '@/components/ui/CenteredSectionHeading'
import { useMouseDragScroll } from '@/hooks/useMouseDragScroll'
import type { AffiliateBook } from '@/actions/home/getAffiliateBooks'
import type { BookStorePlatform } from '@/constants/affiliatePlatforms'
import { cn } from '@/lib/utils'
import { getContentDetailHref } from '@/lib/books/contentEdition'

interface AffiliateBookListProps {
  books: AffiliateBook[]
  heading: string
  /** @deprecated 통합 구매 모듈이 서점 이름을 스스로 보여 준다 — 호환을 위해 남긴다 */
  buyLabel?: string
  /** 판매 기준 서점 — yes24는 YES24 버튼에 쿠팡 보조 버튼이 붙고, amazon은 아마존 주소(상품 또는 검색)로 잇는다 */
  platform?: BookStorePlatform
  hideHeading?: boolean
  /** 순위가 있는 목록에서 화면 낭독용 순위 문구(예: 「3위」) */
  rankLabel?: (rank: number) => string
  /** 우리 작품 상세가 없는 목록(서재 차트) — 카드 본체가 상세 대신 이 함수를 불러 책 정보 모달을 띄운다. 인원 뱃지는 붙지 않는다 */
  onDetail?: (book: AffiliateBook) => void
  /** onDetail 모달이 책 소개까지 제공할 때만 중복 INTRO를 생략한다. */
  clickModalHasIntroduction?: boolean
  /** books와 같은 순서의 구간 정보 — 구간이 둘 이상일 때 경계에 세로 구분선을 세운다. count 합계는 books 길이와 같아야 한다 */
  groups?: { label: string; desc?: string; count: number }[]
  /** 구분선 접근성 문구·설명 모달 제목 (예: 「구분선의 뜻」) */
  dividerTitle?: string
  /** 넓은 화면에서도 줄바꿈하지 않고 한 줄 가로 스크롤로 둔다 — 카드·모달 안쪽 선반용 */
  scroll?: boolean
  /** 좁은 화면에서 한 줄 가로 넘김 대신 두 열 세로 격자로 둔다 — 베스트셀러 차트용 */
  mobileGrid?: boolean
  /** 제목 왼쪽에 서는 액센트 아이콘 */
  icon?: ReactNode
  /** 카드 표지 좌상단에 얹는 화면 전용 문구 — 「집필」 탭에서 어느 구성원이 지었는지 밝힐 때 쓴다 */
  cardBadge?: (book: AffiliateBook) => string | null
  /** 제목과 책 목록 사이에 끼우는 조작줄 — 책 종류를 고르는 모드 탭용 */
  headerTabs?: ReactNode
  /** 위쪽 큰 여백과 구분선을 걷는다 — 둥근 상자처럼 이미 자리와 경계가 있는 부모 안에 얹힐 때 */
  compact?: boolean
}

interface GroupBoundary {
  beforeIndex: number
  left: { label: string; desc?: string }
  right: { label: string; desc?: string }
}

export default function AffiliateBookList({ books, heading, hideHeading = false, platform = 'yes24', rankLabel, onDetail, clickModalHasIntroduction, groups, dividerTitle, scroll = false, mobileGrid = false, icon, cardBadge, headerTabs, compact = false }: AffiliateBookListProps) {
  const [openBoundary, setOpenBoundary] = useState<GroupBoundary | null>(null)
  // 한 줄 넘김 선반 — 마우스로 잡아끌어 넘긴다(터치는 브라우저 기본 스크롤이 담당). 규칙은 ui-rail 스킬이 쥔다
  const { ref: railRef, cursorClassName, dragProps } = useMouseDragScroll<HTMLDivElement>()

  // 구간 경계를 카드 위치로 환산한다 — 신화 선반의 세로 구분선을 일반 상품 선반으로 가져온 것이다.
  const boundaries: GroupBoundary[] = []
  if (groups && groups.length > 1) {
    let index = 0
    for (let i = 0; i < groups.length - 1; i += 1) {
      index += groups[i].count
      if (index < books.length) boundaries.push({ beforeIndex: index, left: groups[i], right: groups[i + 1] })
    }
  }
  const boundaryAt = new Map(boundaries.map((b) => [b.beforeIndex, b]))

  if (books.length === 0) return null

  return (
    <section className={cn(
      "w-full",
      compact ? "" : "border-t border-white/5",
      hideHeading ? "mt-0 pb-0 pt-4 md:pt-6" : compact ? "mt-0 pb-0 pt-0" : "mt-12 pb-2 pt-6 md:mt-20 md:pt-10",
    )}>
      {!hideHeading && (
        /* 수수료·주의 안내는 각 카드의 통합 구매 창(BookPurchaseModal)이 싣는다 */
        <CenteredSectionHeading
          title={heading}
          icon={icon}
          className="mb-3 md:mb-5"
        />
      )}
      {headerTabs}

      {/* 좁은 화면: 한 줄로 옆으로 넘김(mobileGrid면 두 열 세로 격자) · 넓은 화면: 가운데 정렬해 줄바꿈 — scroll이면 넓은 화면에서도 한 줄 넘김을 유지한다 */}
      <div
        ref={scroll ? railRef : undefined}
        {...(scroll ? dragProps : {})}
        className={cn(
          mobileGrid
            // 두 열 세로 격자 — 위아래로 넘겨 전부 보인다(불후의 명작 격자와 같은 배치)
            ? "grid grid-cols-2 gap-3 md:flex md:flex-wrap md:justify-center md:gap-5"
            : cn(
                "flex gap-3 overflow-x-auto pb-1 snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
                scroll
                  // 끌기는 마우스만 받는다 — 칸 맞춤(스냅)은 터치에만 걸어 끌기 중 튐을 막는다
                  ? cn("select-none overscroll-x-contain px-1 pointer-coarse:snap-x", cursorClassName)
                  : "snap-x px-4 md:flex-wrap md:justify-center md:gap-5 md:overflow-visible md:px-0 md:pb-0",
              ),
        )}
      >
        {books.map((book, index) => {
          const boundary = boundaryAt.get(index)

          // 사러 가는 길은 통합 구매 모듈 하나 — 값표+서점 마커를 누르면 서점 링크·주의 안내 창이 뜬다
          const purchaseNode = <ContentPurchaseAction type="BOOK" placement="affiliate-books"
            contentId={book.contentId} editionId={book.editionId} bookLocale={platform === 'amazon' ? 'en' : 'ko'}
            isbn={book.isbn} title={book.title} creator={book.creator} thumbnail={book.thumbnail}
            metadata={book.metadata} sources={book.sources} editionKind={book.editionKind} textScope={book.textScope}
            publisher={book.publisher} releaseDate={book.releaseDate}
            yes24Href={platform === 'yes24' ? book.purchaseHref : undefined}
            links={book.url ? [{ platform: platform === 'amazon' ? 'amazon' : 'coupang', url: book.url }] : []} />

          return (
          <Fragment key={book.contentId}>
          {boundary && (
            <button
              type="button"
              onClick={() => setOpenBoundary(boundary)}
              aria-haspopup="dialog"
              aria-label={dividerTitle}
              title={dividerTitle}
              className="group/divider flex w-8 shrink-0 cursor-pointer snap-start flex-col items-center self-stretch py-4 outline-none focus-visible:ring-2 focus-visible:ring-accent/70"
            >
              <span className="w-px flex-1 bg-gradient-to-b from-transparent via-accent/30 to-accent/60" />
              <span className="my-3 flex flex-col items-center gap-2">
                <span className="size-1 rotate-45 rounded-[1px] bg-accent/60" />
                <span className="size-2.5 rotate-45 rounded-[2px] border border-accent bg-accent/20 shadow-[0_0_10px_rgba(240,201,72,0.35)] transition-transform duration-200 group-hover/divider:scale-125 group-hover/divider:bg-accent/50" />
                <span className="size-1 rotate-45 rounded-[1px] bg-accent/60" />
              </span>
              <span className="w-px flex-1 bg-gradient-to-b from-accent/60 via-accent/30 to-transparent" />
            </button>
          )}
          <div
            className={cn(
              // relative — 안의 화면 낭독용 순위 문구(sr-only, 절대 위치)가 가로 스크롤 상자 밖을 기준으로 잡혀 페이지 폭을 넓히지 않게 카드가 기준 상자가 된다
              "relative min-w-0 md:w-[180px]",
              // 격자에서는 열이 폭을 정한다 — 레일에서만 칸 고정폭·스냅을 둔다
              !mobileGrid && cn("shrink-0 snap-start", platform === 'yes24' ? "w-[144px]" : "w-[128px]"),
            )}
          >
            {book.rank !== undefined && (
              <span className="mb-1 block text-2xl leading-none tabular-nums text-accent">
                {rankLabel && <span className="sr-only">{rankLabel(book.rank)}</span>}
                <span aria-hidden={rankLabel ? true : undefined}>{book.rank}</span>
              </span>
            )}
            {/* 카드는 공통 작품 카드 한 벌 — 우리 작품은 상세로 잇고, 상세 없는 외부 차트 항목은 onDetail로 책 정보 모달을 띄운다.
                외부 항목은 우리 기록이 없어 인원 뱃지를 뺀다 */}
            <ContentCard
              contentId={book.contentId}
              contentType="BOOK"
              title={book.title}
              titleBadge={book.titleBadge}
              creator={book.creator}
              thumbnail={book.thumbnail}
              overlayTopLeft={cardBadge?.(book) ? (
                <span className="rounded-full bg-accent px-2 py-1 text-xs font-black text-bg-secondary shadow-sm">{cardBadge(book)}</span>
              ) : undefined}
              href={onDetail ? undefined : getContentDetailHref(book.contentId, book.editionId)}
              onClick={onDetail ? () => onDetail(book) : undefined}
              clickModalHasIntroduction={clickModalHasIntroduction}
              showHeader={false}
              showStats={!onDetail}
              fallbackDescription={book.description}
              fallbackMetadata={book.metadata}
              posterFooterNode={purchaseNode}
            />
          </div>
          </Fragment>
          )
        })}
      </div>

      {/* 구분선을 누르면 좌우 구간이 무엇인지 설명한다 — 신화 선반과 같은 형식 */}
      <Modal isOpen={openBoundary !== null} onClose={() => setOpenBoundary(null)} title={dividerTitle ?? ''} size="sm">
        {openBoundary && (
          <ModalBody className="flex flex-col gap-4 p-5">
            <div className="flex items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full border border-accent/50 bg-accent/10 text-accent"><ArrowLeft size={16} /></span>
              <div>
                <p className="text-sm font-bold text-text-primary">{openBoundary.left.label}</p>
                {openBoundary.left.desc && <p className="mt-1 text-sm leading-relaxed text-text-secondary">{openBoundary.left.desc}</p>}
              </div>
            </div>
            <div className="flex items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full border border-accent/50 bg-accent/10 text-accent"><ArrowRight size={16} /></span>
              <div>
                <p className="text-sm font-bold text-text-primary">{openBoundary.right.label}</p>
                {openBoundary.right.desc && <p className="mt-1 text-sm leading-relaxed text-text-secondary">{openBoundary.right.desc}</p>}
              </div>
            </div>
          </ModalBody>
        )}
      </Modal>
    </section>
  )
}

/* ─────────────────────────────────────────────
 * [celeb 상세] 공통 — 목차 순서대로 본문 구획 조립
 * - 목차 위치: 공통 (personGuide/readingWay/library(책장)/connections/extras/guestbook)
 * - 데이터: profile/serviceModel 및 독립적으로 채워지는 librarySlot/booksSlot
 * - 함께 보기: detail/useCelebServiceModel.ts, CelebAtlasRails.tsx, shared/HubSection.tsx
 * ───────────────────────────────────────────── */
"use client";

import { useMemo, type ReactNode } from "react";
import { useTranslations } from "next-intl";

import type { CelebAnalysisData } from "@/actions/celebs/getCelebSideData";
import type { CelebBySlugProfile } from "@/actions/user/getCelebBySlug";
import GuestbookDeferred from "@/components/features/profile/GuestbookDeferred";
import HubSection from "@/components/shared/HubSection";
import type { Locale } from "@/types/locale";

import { CelebAtlasNav } from "../CelebAtlasRails";
import styles from "../CelebPageContent.module.css";

import FigureReadingSection from "../FigureReadingSection";
import FigureReadingWaySection from "../FigureReadingWaySection";
import FigureAnalysisTabs from "../FigureAnalysisTabs";
import CelebAnalysisRetry from "./CelebAnalysisRetry";
import CelebExtraSections, { type CelebExtraPanel } from "./CelebExtraSections";
import RelationGraphSection from "../RelationGraphSection";
import CelebShelfCategories from "@/components/features/celeb/CelebShelfCategories";
import type { CelebServiceModel } from "./useCelebServiceModel";
import { useCelebSectionNavigation } from "./useCelebSectionNavigation";

const SECTION_CLASS_NAME = styles.recordSection;
// 긴 글 구획의 읽기 굵기(globals.css .section-tone)
const SECTION_TONE_CLASS: Record<string, string> = {
  personGuide: "section-tone",
  readingWay: "section-tone",
};

interface CelebRecordSectionsProps {
  profile: CelebBySlugProfile;
  userId: string;
  locale: Locale;
  initialAnalysis: CelebAnalysisData | null;
  serviceModel: CelebServiceModel;
  librarySlot: ReactNode;
  booksSlot: ReactNode;
  filmographySlot?: ReactNode;
  relatedFiguresSlot?: ReactNode;
  relatedFactionsSlot?: ReactNode;
}

export default function CelebRecordSections({
  profile,
  userId,
  locale,
  initialAnalysis,
  serviceModel,
  librarySlot,
  booksSlot,
  filmographySlot,
  relatedFiguresSlot,
  relatedFactionsSlot,
}: CelebRecordSectionsProps) {
  const t = useTranslations("celebPage");
  const guideLocale = locale === "en" && !profile.translationFallbacks?.includes("personGuide") ? "en" : "ko";

  // 섹션 배치 순서(celebSectionChapters.ts)와 맞춰 FICTION만 이야기 우선 배치를 쓴다.
  // BOTH는 실존 핵심이 있어 표준 배치(책장 뒤 관계)를 쓴다.
  const isFiction = (profile.celeb_reality ?? "REAL") === "FICTION";
  const hasReviews = !isFiction && (profile.celeb_tier ?? "full") === "full" && Object.values(profile.contentTypeCounts).some((count) => count > 0);
  const { items: serviceItems } = serviceModel;
  const { activeSectionId, navigate } = useCelebSectionNavigation(
    serviceItems.map((item) => item.target.sectionId),
  );
  const { serviceItemsByKey, serviceItemIndexByKey } = useMemo(
    () => ({
      serviceItemsByKey: new Map(
        serviceItems.map((item) => [item.key, item]),
      ),
      serviceItemIndexByKey: new Map(
        serviceItems.map((item, index) => [item.key, index]),
      ),
    }),
    [serviceItems],
  );

  /* ── 2. 구획 제목 렌더 ── */
  const renderSection = (key: string, children: ReactNode) => {
    const index = serviceItemIndexByKey.get(key);
    if (index === undefined) return null;
    const item = serviceItems[index];
    return (
      <HubSection
        key={key}
        id={item.target.sectionId}
        title={item.label}
        index={index}
        total={serviceItems.length}
        tabIndex={-1}
        className={`${SECTION_CLASS_NAME} ${SECTION_TONE_CLASS[key] ?? ""}`}
      >
        {children}
      </HubSection>
    );
  };

  /* ── 3. 닫아 두는 구획 ── */
  const extraItems = serviceItemsByKey.get("extras")?.children ?? [];
  const analysisItem = extraItems.find((item) => item.key === "analysis");
  const monologue = profile.virtualMonologue?.trim();
  const extraPanels: Record<string, CelebExtraPanel> = {
    virtualMonologue: {
      className: "section-tone",
      // 재생기는 열었을 때만 올린다 — 닫거나 다른 항목을 고르면 낭독도 멈춘다
      render: (open) => open ? (
        <FigureReadingSection
          kind="monologue"
          reading={profile.reading}
          virtualMonologue={profile.virtualMonologue}
          celebId={userId}
          voiceV={profile.voice_v}
          readingLocale={guideLocale}
          monologueLocale={locale}
        />
      ) : <p className="whitespace-pre-line">{monologue}</p>,
    },
    analysis: {
      // 지표 줄·이동 단추가 촘촘한 구획은 hover를 한 단 세게 준다(globals.css .section-hover-strong)
      className: "section-hover-strong",
      render: () => analysisItem && (initialAnalysis ? (
        <FigureAnalysisTabs
          item={analysisItem}
          spectrumData={initialAnalysis.spectrum}
          influenceData={initialAnalysis.influence}
          influenceExplorerData={initialAnalysis.influenceExplorer}
          celebId={userId}
        />
      ) : (
        <CelebAnalysisRetry key={`${userId}:${locale}`} celebId={userId} locale={locale} item={analysisItem} />
      )),
    },
    filmography: {
      render: (open) => open ? filmographySlot : null,
    },
  };

  const connectionsSection = renderSection("connections", (
    <RelationGraphSection
      centerName={profile.nickname}
      centerAvatarUrl={profile.avatar_url}
      relations={profile.relations}
      isFiction={isFiction}
      centerProfile={profile}
    />
  ));

  const extrasSection = renderSection("extras", (
    <CelebExtraSections key={`${userId}:${locale}`} label={t("extras.title")} items={extraItems} panels={extraPanels} />
  ));

  return (
    <div className={styles.recordsGrid}>
      <CelebAtlasNav
        items={serviceItems}
        activeSectionId={activeSectionId}
        onNavigate={navigate}
      />
      <div className={styles.sectionStack}>
        {renderSection("personGuide", (
          <FigureReadingSection
            kind="guide"
            reading={profile.reading}
            virtualMonologue={profile.virtualMonologue}
            celebId={userId}
            voiceV={profile.voice_v}
            readingLocale={guideLocale}
            monologueLocale={locale}
          />
        ))}
        {renderSection("readingWay", <FigureReadingWaySection text={profile.readingWay} />)}
        {isFiction && connectionsSection}
        {renderSection("library", <CelebShelfCategories key={`${userId}:${locale}`} directCounts={hasReviews ? profile.contentTypeCounts : null}
          librarySlot={hasReviews ? librarySlot : null} booksSlot={booksSlot} />)}
        {!isFiction && connectionsSection}
        {extrasSection}
        {relatedFiguresSlot && renderSection("relatedFigures", relatedFiguresSlot)}
        {relatedFactionsSlot && renderSection("relatedFactions", relatedFactionsSlot)}
        {renderSection("guestbook", (
          <GuestbookDeferred profileId={userId} isFiction={isFiction} />
        ))}
      </div>
    </div>
  );
}

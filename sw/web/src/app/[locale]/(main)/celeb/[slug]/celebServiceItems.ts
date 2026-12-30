/* ─────────────────────────────────────────────
 * [celeb 상세] 공통 — 목차 아이템 정의·정렬
 * - 목차 위치: 공통 (전 구획)
 * - 데이터: reality/availability props, next-intl celebPage
 * - 함께 보기: celebSectionChapters.ts, celebServiceIcons.ts, detail/useCelebServiceModel.ts
 * ───────────────────────────────────────────── */
"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import type { LucideIcon } from "lucide-react";

import type { CelebReality } from "@/actions/user/getUserProfile";

import { CELEB_SERVICE_ICONS } from "./celebServiceIcons";
import {
  CELEB_SERVICE_CHAPTERS,
  getCelebSectionOrder,
} from "./celebSectionChapters";

export interface ServiceTarget {
  sectionId: string;
}

export interface ServiceItem {
  key: string;
  chapter: string;
  label: string;
  icon: LucideIcon;
  ready: boolean;
  target: ServiceTarget;
  children?: readonly ServiceItem[];
}

export interface CelebServiceAvailability {
  personGuide: boolean;
  readingWay: boolean;
  virtualMonologue: boolean;
  relations: boolean;
  influence: boolean;
  spectrum: boolean;
  /** 실제로 등록된 감상 기록이 있는가. 없으면 리뷰 구획을 그리지 않는다. */
  library: boolean;
  filmography?: boolean;
}

interface UseCelebServiceItemsProps {
  reality: CelebReality;
  showLibrary: boolean;
  availability: CelebServiceAvailability;
}

export function useCelebServiceItems({
  reality,
  showLibrary,
  availability,
}: UseCelebServiceItemsProps): ServiceItem[] {
  const t = useTranslations("celebPage");

  return useMemo(() => {
    // 순수 전승(FICTION)에는 평가·참여 작품이 없다
    const hasAnalysis = reality !== "FICTION" && (availability.spectrum || availability.influence);
    const hasFilmography = reality !== "FICTION" && Boolean(availability.filmography);
    const hasReadingWay = reality !== "FICTION" && availability.readingWay;
    const items = [
      /* ── 1. 머리말·인물 안내 ── */
      {
        key: "introduction",
        chapter: CELEB_SERVICE_CHAPTERS.introduction,
        label: t("serviceIntroduction"),
        icon: CELEB_SERVICE_ICONS.introduction,
        ready: true,
        target: { sectionId: "introduction" },
      },
      {
        key: "personGuide",
        chapter: CELEB_SERVICE_CHAPTERS.personGuide,
        label: t("personGuide"),
        icon: CELEB_SERVICE_ICONS.personGuide,
        ready: availability.personGuide,
        target: { sectionId: "person-guide" },
      },
      /* ── 2. 책장 ── */
      {
        key: "library",
        chapter: CELEB_SERVICE_CHAPTERS.library,
        label: t("bookshelfTitle"),
        icon: CELEB_SERVICE_ICONS.library,
        ready: showLibrary && availability.library,
        target: { sectionId: "library" },
      },
      /* ── 3. 접어 두는 구획(독서 방식·가상독백·평가·참여 작품) ── */
      {
        key: "extras",
        chapter: CELEB_SERVICE_CHAPTERS.extras,
        label: t("extras.title"),
        icon: CELEB_SERVICE_ICONS.extras,
        ready: hasReadingWay || availability.virtualMonologue || hasAnalysis || hasFilmography,
        target: { sectionId: "extras" },
        children: [
          {
            key: "readingWay",
            chapter: "",
            label: t("readingWay"),
            icon: CELEB_SERVICE_ICONS.readingWay,
            ready: hasReadingWay,
            target: { sectionId: "reading-way" },
          },
          {
            key: "virtualMonologue",
            chapter: "",
            label: t("virtualMonologue"),
            icon: CELEB_SERVICE_ICONS.virtualMonologue,
            ready: availability.virtualMonologue,
            target: { sectionId: "virtual-monologue" },
          },
          {
            key: "analysis",
            chapter: "",
            label: reality !== "REAL" ? t("fictionAnalysis") : t("analysis"),
            icon: CELEB_SERVICE_ICONS.analysis,
            // 가상 인물도 자료가 있을 때만 그린다. 예전에는 무조건 열려 빈 상자가 남았다
            ready: hasAnalysis,
            target: { sectionId: "analysis" },
            children: [
              {
                key: "spectrum",
                chapter: "",
                label: t("profileAxes"),
                icon: CELEB_SERVICE_ICONS.spectrum,
                ready: availability.spectrum,
                target: { sectionId: "analysis" },
              },
              {
                key: "influence",
                chapter: "",
                label: t("influence"),
                icon: CELEB_SERVICE_ICONS.influence,
                ready: availability.influence,
                target: { sectionId: "analysis" },
              },
            ].filter((child) => child.ready),
          },
          {
            key: "filmography",
            chapter: "",
            label: t("filmography.title"),
            icon: CELEB_SERVICE_ICONS.filmography,
            ready: hasFilmography,
            target: { sectionId: "filmography" },
          },
        ],
      },
      /* ── 4. 관계 ── */
      {
        key: "connections",
        chapter: CELEB_SERVICE_CHAPTERS.connections,
        label: reality !== "REAL" ? t("fictionConnections") : t("connections"),
        icon: CELEB_SERVICE_ICONS.connections,
        ready: availability.relations,
        target: { sectionId: "connections" },
      },
      /* ── 5. 방명록 ── */
      {
        key: "guestbook",
        chapter: CELEB_SERVICE_CHAPTERS.guestbook,
        label: reality !== "REAL" ? t("fictionGuestbook") : t("guestbook"),
        icon: CELEB_SERVICE_ICONS.guestbook,
        ready: true,
        target: { sectionId: "guestbook" },
      },
    ] satisfies ServiceItem[];
      /* ── 6. 순서 정렬·번호 재부여 ── */
      const sectionOrder = getCelebSectionOrder(reality);
    const positionByKey = new Map(
      sectionOrder.map((key, index) => [key, index]),
    );

    return items
      // 자료가 없는 구획은 목록에서 뺀다. 빈 안내만 남는 섹션을 화면에 만들지 않기 위해서다.
      .filter((item) => item.ready && positionByKey.has(item.key))
      .toSorted(
        (first, second) =>
          positionByKey.get(first.key)! - positionByKey.get(second.key)!,
      )
      // 걸러낸 뒤 번호를 다시 매긴다. 남은 순서대로 01, 02가 되어야 목차가 끊기지 않는다.
      .map((item, index) => {
        const chapter = String(index + 1).padStart(2, "0");
        return {
          ...item,
          chapter,
          children: item.children
            ?.filter((child) => child.ready)
            .map((child, childIndex) => ({
              ...child,
              chapter: `${chapter}-${String.fromCharCode(65 + childIndex)}`,
            })),
        };
      });
  },
    [
      availability.influence,
      availability.spectrum,
      availability.relations,
      availability.personGuide,
      availability.readingWay,
      availability.virtualMonologue,
      availability.library,
      availability.filmography,
      showLibrary,
      t,
      reality,
    ],
  );
}

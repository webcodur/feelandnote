/* ─────────────────────────────────────────────
 * [celeb 상세] 공통 — 목차 아이콘 매핑
 * - 목차 위치: 공통 (전 구획)
 * - 데이터: lucide-react 아이콘
 * - 함께 보기: celebServiceItems.ts
 * ───────────────────────────────────────────── */
import {
  BookOpen,
  BookOpenText,
  Flag,
  Film,
  ChartNoAxesCombined,
  ChartSpline,
  MessageSquare,
  Layers,
  Network,
  PenLine,
  Radar,
  Route,
  User,
  Users,
} from "lucide-react";

export const CELEB_SERVICE_ICONS = {
  introduction: User,
  personGuide: BookOpen,
  readingWay: BookOpenText,
  virtualMonologue: MessageSquare,
  library: BookOpen,
  extras: Layers,
  works: PenLine,
  filmography: Film,
  connections: Network,
  relations: Network,
  timeline: Route,
  analysis: ChartNoAxesCombined,
  influence: Radar,
  spectrum: ChartSpline,
  guestbook: PenLine,
  relatedFigures: Users,
  relatedFactions: Flag,
  affiliateBooks: BookOpenText,
} as const;

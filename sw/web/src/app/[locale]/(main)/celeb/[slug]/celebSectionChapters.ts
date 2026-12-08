/* ─────────────────────────────────────────────
 * [celeb 상세] 공통 — 구획 장번호·정렬 순서 정의
 * - 목차 위치: 공통 (전 구획)
 * - 데이터: CelebReality (standard/fiction 순서 분기)
 * - 함께 보기: celebServiceItems.ts
 * ───────────────────────────────────────────── */
import type { CelebReality } from "@feelandnote/shared/constants/celeb-tiers";

export const CELEB_SERVICE_CHAPTERS = {
  introduction: "01",
  personGuide: "02",
  readingWay: "03",
  library: "04",
  connections: "05",
  extras: "06",
  guestbook: "07",
} as const;

/* 책장(library)은 감상 기록과 참고도서를 함께 담는다.
   extras는 기본으로 접어 두는 가상독백·평가·참여 작품 묶음이며 펼쳐 읽는 본문 뒤, 다른 곳으로 넘어가는 구획 앞에 둔다.
   꼬리는 관련 인물→연결된 세력→방명록 순이고 방명록이 맨 끝이다.
   본문 구획 순서(CelebRecordSections)와 반드시 같게 둔다 */
const STANDARD_SECTION_ORDER = [
  "introduction",
  "personGuide",
  "readingWay",
  "library",
  "connections",
  "extras",
  "relatedFigures",
  "relatedFactions",
  "guestbook",
] as const;

const FICTION_SECTION_ORDER = [
  "introduction",
  "personGuide",
  "connections",
  "library",
  "extras",
  "relatedFigures",
  "relatedFactions",
  "guestbook",
] as const;

// 순수 전승(FICTION)만 이 순서를 쓴다. BOTH는 실존 핵심이 있어 영향력·서고 구획이
// 채워질 수 있으므로 STANDARD 순서를 그대로 쓴다.
export function getCelebSectionOrder(reality: CelebReality): readonly string[] {
  return reality === "FICTION" ? FICTION_SECTION_ORDER : STANDARD_SECTION_ORDER;
}

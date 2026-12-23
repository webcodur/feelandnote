import type { ReactNode } from "react";

import type { ContentLibraryMode } from "./useContentLibrary";
import type { ContentOwnerKind, ViewMode } from "./contentLibraryTypes";
import type { GetMyContentsResponse } from "@/actions/contents/getMyContents";
import type { GetUserContentsResponse } from "@/actions/contents/getUserContents";
import type { ContentBrief } from "@/actions/contents/getContentBrief";
import type { CategoryId } from "@/constants/categories";

/** 새 객체를 전달하면 같은 작품도 다시 선택할 수 있다. */
export interface ContentFocusRequest {
  contentId: string;
  category: CategoryId;
}

export interface ContentLibraryProps {
  compact?: boolean;
  maxItems?: number;
  showCategories?: boolean;
  showPagination?: boolean;
  emptyMessage?: string;
  // 공통 컴포넌트 모드
  mode?: ContentLibraryMode;
  ownerKind?: ContentOwnerKind; // 서가 임자 종류 (기본: member). 인물 서가는 'celeb'
  targetUserId?: string; // viewer 모드에서 필수
  ownerNickname?: string; // 기록 소유자 닉네임
  ownerAvatarUrl?: string | null;
  defaultViewMode?: ViewMode; // 초기 뷰 모드 (기본: list). 인물 서가는 expand로 고정한다
  defaultPageSize?: number; // 한 번에 보여줄 기록 수 (기본: 10)
  hideControlWrapper?: boolean; // ControlPanel 아코디언 래퍼 숨기고 필터만 직접 노출
  hideReviewFilter?: boolean; // 리뷰 유무 필터 숨김. 셀럽 서가는 리뷰가 항상 있다
  initialContents?: GetUserContentsResponse; // viewer 모드 서버 렌더 초기 데이터
  initialOwnContents?: GetMyContentsResponse; // owner 모드 서버 렌더 초기 데이터
  /** 펼침 첫 카드가 skeleton 없이 완성된 높이로 시작하도록 서버가 준비한 한 건. */
  initialContentBrief?: ContentBrief | null;
  /** 조작대에 덧붙는 조작. 인물 서가에서는 검색대 옆에 표시한다. */
  filterTrailing?: ReactNode;
  /** 전체 펼침 토글 옆에 붙는 기록 페이지 이동 조작. */
  recordsAction?: ReactNode;
  /** 펼침 보기에서 지금 보는 작품이 바뀔 때마다 알린다("전체 보기" 자리 맞춤용) */
  onActiveContentChange?: (contentId: string | null, index: number) => void;
  /** 페이지의 다른 구획에서 지정한 작품을 펼침 보기에서 연다. */
  focusRequest?: ContentFocusRequest;
  /** 상위 책장 선택기가 매체를 정할 때 쓴다. onCategoryChange를 넘기면 자체 매체 선택기를 숨긴다. */
  category?: CategoryId;
  onCategoryChange?: (category: CategoryId) => void;
}

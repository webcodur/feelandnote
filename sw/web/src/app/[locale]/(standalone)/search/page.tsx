/*
  파일명: /app/(standalone)/search/page.tsx
  기능: 검색 페이지
  책임: 콘텐츠/유저/태그 검색 기능을 제공한다.
*/ // ------------------------------

import Lane from "@/components/ui/pending/Lane";
import { SearchPending } from "@/components/shared/PagePending";
import SearchContent from "./SearchContent";

export default function Page() {
  return (
    <Lane fallback={<SearchPending />}>
      <SearchContent />
    </Lane>
  );
}

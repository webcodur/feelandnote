/*
  파일명: /components/shared/PagePending.tsx
  기능: 화면마다 완성된 모습과 같은 배치로 기다리는 자리를 그린다
  책임: 검색창·분류 단추·목록의 열 수와 칸 비율을 실제 화면과 맞춰, 내용이 들어올 때 밀리지 않게 한다.
        실제 화면의 격자나 칸 크기를 바꾸면 여기도 함께 바꾼다. 대기 표식과 접근성은 SkeletonFrame이 맡는다.
*/ // ------------------------------

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Ghost, SkeletonFrame } from "@/components/features/user/explore/hub/ExploreSkeleton";

const CARD = "rounded-xl border border-line bg-bg-card";
const times = (count: number, draw: (index: number) => ReactNode) => Array.from({ length: count }, (_, index) => draw(index));

function Frame({ children, className }: { children: ReactNode; className?: string }) {
  const t = useTranslations("pending");
  return <SkeletonFrame label={t("loading")} className={className}><div aria-hidden="true">{children}</div></SkeletonFrame>;
}

/** 글 문단. 마지막 줄은 짧게 끝난다. */
function Lines({ count, className = "" }: { count: number; className?: string }) {
  return <div className={`space-y-3.5 ${className}`}>
    {times(count, index => <Ghost key={index} className={`h-3.5 ${index === count - 1 ? "w-3/5" : "w-full"}`} />)}
  </div>;
}

function Chips({ count, className = "h-7 w-16" }: { count: number; className?: string }) {
  return <div className="flex flex-wrap items-center justify-center gap-2">
    {times(count, index => <Ghost key={index} className={`rounded-md ${className}`} />)}
  </div>;
}

/** 검색창 한 줄과 선택 단추 세 칸. 인물 목록과 기관 선정이 같은 배치를 쓴다. */
function SearchControls() {
  return <div className="space-y-2">
    <Ghost className="h-[46px] w-full rounded-control" />
    <div className="grid grid-cols-3 gap-2">{times(3, index => <Ghost key={index} className="h-11 rounded-control" />)}</div>
  </div>;
}

/** 구매 단추가 달린 표지 격자. 불후의 명작·선정 목록·직업별 도서가 같은 책장을 쓴다. */
function BookGrid({ className = "" }: { className?: string }) {
  return <div className={`grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 md:gap-4 lg:grid-cols-6 ${className}`}>
    {times(12, index => <div key={index}>
      <div className={`overflow-hidden ${CARD}`}><Ghost className="aspect-[2/3] w-full rounded-none" /><div className="flex h-[70px] flex-col items-center justify-center gap-3"><Ghost className="h-3 w-3/4" /><Ghost className="h-3 w-1/2" /></div></div>
      <Ghost className="mt-2 h-11 w-full rounded-control" />
    </div>)}
  </div>;
}

/** 시상대 세 칸과 4위부터의 줄 */
export function RankingPending() {
  return <Frame>
    <Ghost className="mx-auto h-8 w-28 md:h-9" />
    <Ghost className="mx-auto mt-2 h-4 w-44" />
    <div className="mx-auto mt-8 grid max-w-xl grid-cols-3 items-end gap-1.5 md:mt-10">
      {["h-[202px] sm:h-[313px]", "h-[214px] sm:h-[325px]", "h-[194px] sm:h-[305px]"].map(height => <div key={height} className={height}>
        <Ghost className="aspect-square w-full rounded-t-xl" />
        <Ghost className="mx-auto mt-3 h-3 w-2/3" /><Ghost className="mx-auto mt-2 h-3 w-1/2" />
      </div>)}
    </div>
    <div className="mx-auto mt-8 grid max-w-3xl gap-2 sm:grid-cols-2 sm:gap-x-4 sm:gap-y-2.5">
      {times(7, index => <div key={index} className={`flex h-[63px] items-center gap-3 overflow-hidden pe-3 ${CARD}`}>
        <Ghost className="h-full w-14 shrink-0 rounded-none sm:w-[4.5rem]" />
        <div className="flex-1 space-y-2"><Ghost className="h-3.5 w-1/3" /><Ghost className="h-3 w-1/2" /></div>
        <Ghost className="h-5 w-10" />
      </div>)}
    </div>
  </Frame>;
}

export function FigureListPending() {
  return <Frame>
    <div className="mx-auto mb-5 w-full max-w-2xl space-y-3 md:mb-6">
      <SearchControls />
      <Chips count={2} className="h-9 w-24 rounded-full" />
      <Ghost className="h-[62px] w-full rounded-control" />
      <Ghost className="mx-auto h-4 w-16" />
    </div>
    <div className="grid grid-cols-3 gap-x-2 gap-y-2 md:grid-cols-4 md:gap-x-6 md:gap-y-6 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8">
      {times(24, index => <div key={index}>
        <Ghost className="aspect-square w-full rounded-md" />
        <Ghost className="mx-auto mt-2 h-3 w-2/3" /><Ghost className="mx-auto mb-1 mt-2 h-2.5 w-1/2" />
      </div>)}
    </div>
  </Frame>;
}

/** 세력·신화 목록: 검색창, 테마 고르기, 이름과 한 줄 소개가 있는 줄 목록 */
export function AtlasCatalogPending() {
  return <Frame className="mx-auto w-full max-w-4xl">
    <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-5 pb-2 pt-6 md:gap-6 md:pt-8">
      <Ghost className="h-5 w-16 self-start" />
      <Ghost className="h-12 w-full rounded-control" />
      <div className="flex w-full max-w-[420px] flex-col items-center gap-2 sm:hidden"><Ghost className="h-4 w-14" /><Ghost className="h-11 w-full rounded-control" /></div>
      <div className="hidden flex-wrap justify-center gap-2 sm:flex">{times(16, index => <Ghost key={index} className="h-10 w-20 rounded-full" />)}</div>
    </div>
    <div className="mx-auto max-w-3xl pt-12 sm:pt-14">
      <Ghost className="mx-auto mb-4 h-[27px] w-20" />
      <div className="grid sm:grid-cols-2 sm:gap-x-7">
        {times(16, index => <div key={index} className="flex h-[78px] items-center gap-3 border-b border-line px-2">
          <div className="flex-1 space-y-2.5"><Ghost className="h-4 w-1/3" /><Ghost className="h-3.5 w-4/5" /></div>
          <Ghost className="h-4 w-16 self-start mt-4" />
        </div>)}
      </div>
    </div>
  </Frame>;
}

export function TimelinePending() {
  return <Frame className="mx-auto w-full max-w-4xl">
    <div className="overflow-hidden rounded-2xl border border-line bg-bg-card/50">
      <div className="grid md:grid-cols-2">
        <div className="order-2 grid h-[170px] place-items-center md:order-1 md:h-[248px]"><Ghost className="size-36 rounded-full md:size-52" /></div>
        <div className="order-1 space-y-2 p-3 md:order-2 md:self-center md:p-6"><Ghost className="h-[50px] w-full rounded-lg" /><Ghost className="h-[66px] w-full rounded-lg" /></div>
      </div>
      <div className="space-y-3 border-t border-line px-3 py-2.5">
        <Ghost className="h-5 w-24 md:hidden" />
        <div className="flex flex-wrap gap-1.5">{times(7, index => <Ghost key={index} className="h-7 w-10 rounded-full" />)}</div>
      </div>
    </div>
    <Ghost className="my-6 h-[54px] w-full rounded-card" />
    {times(8, index => <div key={index} className="mb-3 ms-[18px] flex h-[114px] gap-2 py-1.5 md:mb-5 md:p-2.5">
      <Ghost className="h-full w-20 shrink-0 rounded-lg md:w-24" />
      <div className="flex-1 space-y-2.5 pt-1"><Ghost className="h-4 w-24" /><Ghost className="h-3 w-16" /><Ghost className="h-3 w-full" /><Ghost className="h-3 w-3/4" /></div>
    </div>)}
  </Frame>;
}

/** 판매 순위: 매체 단추, 기준 안내, 번호가 붙은 큰 표지 */
export function BestsellerPending() {
  return <Frame>
    <div className="mx-auto mb-5 max-w-2xl space-y-3 md:mb-6">
      <Chips count={4} />
      <div className="flex h-[118px] flex-col items-center gap-3 pt-1"><Ghost className="h-4 w-36" /><Ghost className="h-3.5 w-56" /><Ghost className="mt-2 h-3 w-72 max-w-full" /><Ghost className="h-3 w-60 max-w-full" /></div>
    </div>
    <div className="mx-auto grid max-w-6xl grid-cols-2 gap-x-3 gap-y-5 border-t border-line pt-4 md:grid-cols-[repeat(5,180px)] md:justify-center md:gap-x-4 md:pt-6">
      {times(10, index => <div key={index} className="min-w-0">
        <Ghost className="mb-1 h-6 w-5" />
        <div className={`overflow-hidden ${CARD}`}><Ghost className="aspect-[2/3] w-full rounded-none" /><div className="flex h-[70px] flex-col items-center justify-center gap-3"><Ghost className="h-3 w-3/4" /><Ghost className="h-3 w-1/2" /></div></div>
        <Ghost className="mt-2 h-11 w-full rounded-control" />
      </div>)}
    </div>
  </Frame>;
}

export function CuratedGalleryPending() {
  return <Frame>
    <div className="mx-auto mb-5 max-w-2xl space-y-3 md:mb-6"><Chips count={4} /><SearchControls /><Ghost className="mx-auto h-4 w-36" /></div>
    <div className="grid grid-cols-3 items-start gap-x-3 gap-y-6 sm:grid-cols-4 md:grid-cols-5 md:gap-x-4 lg:grid-cols-6">
      {times(18, index => <div key={index} className="h-[179px] sm:h-auto">
        <Ghost className="aspect-square w-full rounded-md" /><Ghost className="mt-3 h-3.5 w-11/12" /><Ghost className="mt-2 h-3.5 w-2/3" /><Ghost className="mt-2.5 h-2.5 w-8" />
      </div>)}
    </div>
  </Frame>;
}

/** 선정 기관 소개와 그 기관의 목록 */
export function CuratorPending() {
  return <Frame>
    <Ghost className="mb-6 h-5 w-24" />
    <Ghost className="aspect-[8/5] w-full rounded-none md:aspect-[3/1]" />
    <Ghost className="mt-8 h-9 w-40" /><Ghost className="mt-7 h-5 w-56" />
    <Lines count={5} className="mt-8 max-w-3xl" />
    {times(3, index => <div key={index} className="mt-12 border-t border-line pt-5">
      <Ghost className="h-7 w-2/3" /><Lines count={3} className="mt-6" />
      <div className="mt-6 grid grid-cols-5 gap-2 md:max-w-xl">{times(5, cover => <Ghost key={cover} className="aspect-[2/3]" />)}</div>
    </div>)}
  </Frame>;
}

/** 선정 목록 한 편: 제목·개요 뒤에 작품 표지 */
export function CuratedListPending() {
  return <Frame>
    <Ghost className="h-5 w-24" />
    <div className="mt-4 border-t border-line pt-8">
      <Ghost className="mx-auto h-12 w-40" /><Ghost className="mx-auto mt-6 h-8 w-3/4 max-w-lg" /><Ghost className="mx-auto mt-6 h-7 w-56" />
      <Lines count={8} className="mx-auto mt-8 max-w-3xl" />
      <Ghost className="mx-auto mt-8 h-11 w-48 rounded-control" />
    </div>
    <div className="mt-12 space-y-3 border-t border-line pt-8"><Chips count={4} /><Chips count={2} /></div>
    <BookGrid className="mt-8" />
  </Frame>;
}

export function ProfessionBooksPending() {
  return <Frame className="pt-6">
    <Ghost className="mx-auto mb-6 mt-6 h-6 w-20" />
    <Ghost className="mx-auto mb-6 h-56 w-full max-w-4xl rounded-xl sm:mb-8 sm:h-[104px]" />
    <div className="mx-auto grid max-w-4xl grid-cols-3 gap-2 md:grid-cols-5">{times(17, index => <Ghost key={index} className="h-14 rounded-control" />)}</div>
    <Ghost className="mx-auto mt-6 h-7 w-16 sm:mt-7" /><Ghost className="mx-auto mt-4 h-4 w-64" />
    <Ghost className="mx-auto mt-4 h-[157px] w-[280px]" />
  </Frame>;
}

export function MuseumPending() {
  return <Frame className="mx-auto w-full max-w-5xl pt-6">
    <Ghost className="mx-auto mb-8 h-5 w-64" />
    <Chips count={4} className="h-11 w-[70px]" /><div className="mt-5"><Chips count={3} className="h-8 w-12" /></div>
    <div className={`mx-4 mt-6 space-y-3 p-4 sm:mx-0 ${CARD}`}>{times(10, index => <div key={index} className="h-[22px] space-y-2"><div className="flex justify-between"><Ghost className="h-2.5 w-14" /><Ghost className="h-2.5 w-24" /></div><Ghost className="h-1 w-full" /></div>)}</div>
    <Ghost className="mx-auto mt-20 h-7 w-20" /><Ghost className="mx-auto mb-6 mt-3 h-5 w-32" />
    <Ghost className="mx-4 h-[35vh] rounded-xl sm:mx-0 sm:h-[45vh]" />
  </Frame>;
}

/** 쉼터: 인사말과 게임마다 제목·큰 그림 한 장 */
export function RestPending() {
  return <Frame>
    <div className="flex h-[93px] items-center justify-center gap-6"><Ghost className="h-[75px] w-28 rounded-3xl" /><div className="w-52 space-y-3"><Ghost className="h-5 w-32" /><Ghost className="h-3.5 w-full" /></div></div>
    <div className="mx-auto max-w-3xl">
      {times(4, index => <div key={index} className={index ? "mt-16 border-t border-line pt-12" : "mt-6 pt-6"}>
        <Ghost className="mx-auto mt-6 h-7 w-16" /><Ghost className="mx-auto mb-6 mt-3 h-4 w-52 md:mb-24" />
        <Ghost className="aspect-[4/3] w-full rounded-xl sm:aspect-[16/7]" />
      </div>)}
    </div>
  </Frame>;
}

function SearchGrid() {
  return <>
    <Ghost className="mb-6 h-7 w-56" />
    <div className="grid grid-cols-3 gap-1 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-7 xl:grid-cols-8">
      {times(16, index => <div key={index} className={`overflow-hidden ${CARD}`}>
        <div className="h-[53px]" /><Ghost className="aspect-[2/3] w-full rounded-none" /><div className="flex h-[74px] flex-col items-center justify-center gap-4"><Ghost className="h-3 w-2/3" /><Ghost className="h-2.5 w-1/2" /></div>
      </div>)}
    </div>
  </>;
}

/** 검색 화면에 들어올 때: 검색 조건 상자와 결과 격자 */
export function SearchPending() {
  return <Frame className="w-full">
    <div className="mb-6 flex justify-center"><Ghost className="h-[210px] w-full max-w-3xl rounded-xl md:h-40" /></div>
    <SearchGrid />
  </Frame>;
}

/** 조건을 바꿔 다시 찾는 동안: 조건 상자는 그대로 있고 결과만 기다린다 */
export function SearchResultsPending() {
  return <Frame><SearchGrid /></Frame>;
}

/** 감상 기록 전체 보기: 위쪽 제목 줄과 표지·글이 있는 큰 칸 */
export function RecordsPending() {
  return <Frame className="min-h-screen">
    <div className="flex h-[49px] items-center border-b border-line px-4"><Ghost className="size-8 rounded-full" /><Ghost className="mx-auto h-5 w-32 -translate-x-4" /></div>
    <div className="mx-auto max-w-3xl space-y-8 px-4 pt-6 lg:max-w-4xl">
      {times(3, index => <div key={index} className={`overflow-hidden ${CARD}`}>
        <div className="flex h-[85px] flex-col items-center justify-center gap-3 border-b border-line"><Ghost className="h-5 w-40" /><Ghost className="h-3.5 w-20" /></div>
        <div className="p-5 sm:p-8 lg:p-10"><Ghost className="mx-auto mb-6 aspect-[2/3] w-24 sm:w-28" /><Lines count={6} /><div className="mt-10 border-t border-line pt-9"><Lines count={7} /></div></div>
      </div>)}
    </div>
  </Frame>;
}

/** 게시판 목록. 자유게시판은 글쓰기 줄이 먼저 온다. */
export function BoardListPending({ composer = false }: { composer?: boolean }) {
  return <Frame className="mx-auto max-w-3xl">
    {composer && <Ghost className="mb-6 h-[66px] w-full rounded-lg" />}
    <div className="space-y-3">{times(composer ? 6 : 10, index => <div key={index} className={`rounded-lg border border-line bg-bg-card px-4 py-4 ${composer ? "h-20" : "h-[73px]"}`}>
      <Ghost className={`h-4 ${index % 2 ? "w-1/2" : "w-2/3"}`} /><Ghost className="mt-3 h-3 w-2/5" />
    </div>)}</div>
  </Frame>;
}

export function BoardPostPending() {
  return <Frame className="mx-auto max-w-3xl">
    <Ghost className="h-5 w-20" /><Ghost className="mt-7 h-6 w-3/4" /><Ghost className="mt-5 h-4 w-48" />
    <div className="mt-6 border-t border-line pt-8"><Lines count={9} /></div>
    <div className="mt-10 border-t border-line pt-8"><Ghost className="h-5 w-16" /><Ghost className="mx-auto mt-10 h-16 w-40" /></div>
  </Frame>;
}

export function LessonPending() {
  return <Frame className="mx-auto max-w-3xl">
    <Ghost className="mx-auto h-9 w-28" /><Ghost className="mx-auto mt-5 h-4 w-72 max-w-full" /><Ghost className="mx-auto mt-8 h-8 w-48" />
    <div className={`mx-auto mt-5 w-11/12 p-4 ${CARD}`}><Ghost className="h-5 w-12" /><Lines count={5} className="mt-4" /></div>
    <Ghost className="mx-auto mt-6 h-9 w-52" />
    <div className={`mx-auto mt-5 w-11/12 p-4 ${CARD}`}><Lines count={14} /></div>
  </Frame>;
}

/** 인물 상세에서 머리말 다음에 오는 인물 안내와 책장 */
export function CelebGuidePending() {
  return <Frame className="mt-12 border-t border-line pt-12">
    <Ghost className="mx-auto h-4 w-16" /><Ghost className="mx-auto mb-10 mt-3 h-7 w-24" />
    <Lines count={9} className="mx-auto max-w-3xl" />
    <div className="mt-12 border-t border-line pt-12">
      <Ghost className="mx-auto h-4 w-16" /><Ghost className="mx-auto mb-10 mt-3 h-7 w-20" />
      <div className="mx-auto grid max-w-xl grid-cols-4 gap-2 ps-8">{times(8, index => <Ghost key={index} className="h-12 rounded-md" />)}</div>
      <Ghost className="mx-auto mt-6 aspect-[2/3] w-40 rounded-md" /><Lines count={5} className="mx-auto mt-8 max-w-3xl" />
    </div>
  </Frame>;
}

/** 불후의 명작: 안내 한 줄, 매체·기준 단추, 표지 격자 */
export function ClassicsPending() {
  return <Frame>
    <Ghost className="mx-auto h-5 w-72 max-w-full" />
    <div className="mt-6 space-y-3 pt-1"><Chips count={5} /><Chips count={3} className="h-8 w-14" /></div>
    <BookGrid className="mt-[72px]" />
  </Frame>;
}

/** 직업별 도서의 책장: 단계 단추 세 칸, 읽는 순서 안내, 표지 격자 */
export function ProfessionShelfPending() {
  return <Frame>
    <div className="mx-auto grid max-w-xl grid-cols-3 gap-3">{times(3, index => <Ghost key={index} className="h-14 rounded-control" />)}</div>
    <div className="mx-auto mt-8 max-w-3xl border-t border-line pt-6"><Ghost className="h-5 w-48" /><Lines count={7} className="mt-5" /></div>
    <BookGrid className="mt-10" />
  </Frame>;
}

/** 회원 화면 공통 머리(제목 띠·탭·구획 제목)와 첫 구획 */
export function MemberPending() {
  return <Frame>
    <div className="flex h-[50px] items-center justify-center border-b border-line md:h-[140px]"><Ghost className="h-7 w-44 md:h-10 md:w-72" /></div>
    <div className="mx-auto max-w-3xl px-4 pt-6">
      <Chips count={4} className="h-9 w-16" />
      <Ghost className="mx-auto mt-24 h-3 w-16" /><Ghost className="mx-auto mt-3 h-7 w-24" /><Ghost className="mx-auto mt-6 h-4 w-60" /><Ghost className="mx-auto mt-2 h-3.5 w-48" />
      <div className={`mt-24 p-5 ${CARD}`}><div className="flex items-center gap-3"><Ghost className="size-14 rounded-full" /><div className="flex-1 space-y-2"><Ghost className="h-4 w-28" /><Ghost className="h-3 w-40" /></div></div><Lines count={3} className="mt-6" /></div>
    </div>
  </Frame>;
}

/** 회원 서재: 조회 조건 줄, 달 제목, 표지와 감상이 나란한 기록 칸 */
export function MemberLibraryPending() {
  return <Frame>
    <Ghost className="h-11 w-full rounded-lg" />
    <Ghost className="mx-auto mt-14 h-6 w-24" /><Ghost className="mx-auto mb-8 mt-2 h-3 w-16" />
    <div className="space-y-6">{times(3, index => <div key={index} className={`overflow-hidden ${CARD}`}>
      <div className="h-[46px] border-b border-line" />
      <div className="flex gap-4 p-3"><Ghost className="aspect-[2/3] w-[115px] shrink-0 sm:w-40" /><Lines count={5} className="min-w-0 flex-1 pt-3" /></div>
      <Ghost className="mx-3 mb-3 h-11 rounded-control" />
    </div>)}</div>
  </Frame>;
}

/** 업적: 전시 세 칸, 점수 줄, 업적 목록 */
export function AchievementsPending() {
  return <Frame>
    <div className={`p-4 sm:p-10 ${CARD}`}><Ghost className="mx-auto h-7 w-32" /><div className="mt-8 grid grid-cols-3 gap-2 sm:gap-6">{times(3, index => <Ghost key={index} className="aspect-[3/4] rounded-xl" />)}</div></div>
    <Ghost className="mt-8 h-20 w-full rounded-xl" />
    <div className="mt-6 grid gap-3 sm:grid-cols-2">{times(6, index => <Ghost key={index} className="h-20 rounded-xl" />)}</div>
  </Frame>;
}

/** 묶음(플로우) 목록: 제목 줄과 정사각 표지 */
export function CollectionsPending() {
  return <Frame className="p-6 md:p-10">
    <Ghost className="mb-8 h-7 w-40" />
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:gap-6 lg:grid-cols-4 xl:grid-cols-5">
      {times(8, index => <div key={index} className={`overflow-hidden ${CARD}`}><Ghost className="aspect-square rounded-none" /><div className="space-y-2.5 p-3 md:p-4"><Ghost className="h-4 w-3/4" /><Ghost className="h-3 w-1/3" /></div></div>)}
    </div>
  </Frame>;
}

/** 내 통계: 숫자 네 칸, 분류 막대, 그래프 두 칸 */
export function MemberStatsPending() {
  return <Frame className="pt-8">
    <Ghost className="mx-auto mb-8 h-7 w-24" />
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{times(4, index => <Ghost key={index} className="h-24 rounded-xl" />)}</div>
    <Ghost className="mt-6 h-48 w-full rounded-xl" />
    <div className="mt-6 grid gap-4 lg:grid-cols-2"><Ghost className="h-52 rounded-xl" /><Ghost className="h-52 rounded-xl" /></div>
  </Frame>;
}

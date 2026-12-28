/*
  파일명: /app/(main)/explore/layout.tsx
  기능: 탐색 레이아웃
  책임: 공통 배너(breadcrumb 포함)와 레이아웃을 제공한다.
*/ // ------------------------------

import { ReactNode } from "react";
import { setRequestLocale } from "next-intl/server";
import ExploreLayoutFrame from "@/components/features/user/explore/hub/ExploreLayoutFrame";
import MessageScope from "@/components/shared/MessageScope";
import { EXPLORE_MESSAGE_PATHS } from "@/i18n/message-scope";

interface Props {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}

async function ExploreLayoutBody({ children, params }: Props) {
  // 정적(ISR) 하위 화면(명부·연표)이 요청 헤더에 기대지 않게 locale을 params로 못 박는다
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <ExploreLayoutFrame>{children}</ExploreLayoutFrame>
  );
}

export default async function ExploreLayout(props: Props) {
  // MessageScope(getMessages)가 자식보다 먼저 돌므로 여기서 locale을 못 박아야 요청 헤더를 안 읽는다
  const { locale } = await props.params;
  setRequestLocale(locale);
  return (
    <MessageScope paths={EXPLORE_MESSAGE_PATHS}>
      <ExploreLayoutBody {...props} />
    </MessageScope>
  );
}

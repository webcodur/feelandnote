/*
  파일명: /app/(main)/explore/works/layout.tsx
  기능: 서가 레이아웃
  책임: 공통 배너(breadcrumb 포함)와 레이아웃을 제공한다.
*/ // ------------------------------

import { ReactNode } from "react";
import PageContainer from "@/components/layout/PageContainer";
import LibraryBanner from "@/components/features/library/hub/LibraryBanner";
import { BannerCrumbProvider } from "@/components/shared/BannerCrumbs";
import MessageScope from "@/components/shared/MessageScope";
import { WORKS_MESSAGE_PATHS } from "@/i18n/message-scope";

interface Props {
  children: ReactNode;
}

export default function LibraryLayout({ children }: Props) {
  return (
    <MessageScope paths={WORKS_MESSAGE_PATHS}>
      {/* 기관·목록처럼 이름이 자료에 있는 화면이 배너에 자기 이름을 알릴 수 있게 감싼다 */}
      <BannerCrumbProvider>
        <LibraryBanner />
        <PageContainer>
          {/* 하위 화면에서 위로 가는 길은 배너의 경로 줄이 쥔다(BannerHeading) */}
          {children}
        </PageContainer>
      </BannerCrumbProvider>
    </MessageScope>
  );
}

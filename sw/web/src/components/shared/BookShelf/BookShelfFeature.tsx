"use client";

import { useState, type ReactNode } from "react";
import type { BookShelfBook } from "./types";
import BookShelfEditionDetail from "./BookShelfEditionDetail";
import BookShelfEditionNav from "./BookShelfEditionNav";

interface Props {
  source: BookShelfBook; loading?: boolean; sharedEditionKeys?: ReadonlySet<string>; showIntroduction?: boolean;
  /** 제목을 누르면 전체 목록을 연다. */
  onOpenList?: () => void;
  /** 서지 아래에 이어 새기는 관련 인물 */
  footer?: ReactNode;
}

/** 작품 선택 아래에서는 판본 한 권의 표지·제목·본문을 함께 바꾼다. */
export default function BookShelfFeature(props: Props) {
  if (props.source.editions.length <= 1) return <BookShelfEditionDetail {...props} />;
  const key = [props.source.id, props.source.preferredEditionId, ...props.source.editions.map(edition => edition.id)].join(":");
  return <EditionStage key={key} {...props} />;
}

function EditionStage({ source, ...props }: Props) {
  const preferred = source.editions.find(edition => edition.id === source.preferredEditionId) ?? source.editions[0];
  const editions = [preferred, ...source.editions.filter(edition => edition.id !== preferred.id)];
  const [activeIndex, setActiveIndex] = useState(0);
  const select = (id: number) => {
    const index = editions.findIndex(edition => edition.id === id);
    if (index >= 0) setActiveIndex(index);
  };
  return <BookShelfEditionDetail {...props} source={source} edition={editions[activeIndex]} lazyIntroduction
    editionNav={<div data-bookshelf-navigation><BookShelfEditionNav source={source} editions={editions} index={activeIndex} onSelect={select} /></div>} />;
}

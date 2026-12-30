/* ─────────────────────────────────────────────
 * [celeb 상세] extras — 기본으로 닫아 두는 독서 방식·가상독백·평가·참여 작품을 하나씩 골라 본다
 * - 목차 위치: extras (더 살펴보기)
 * - 데이터: extras 목차의 하위 항목, 항목별 본문
 * - 함께 보기: celebServiceItems.ts, detail/CelebRecordSections.tsx
 * ───────────────────────────────────────────── */
"use client";

import { useState, type ReactNode } from "react";

import type { ServiceItem } from "../celebServiceItems";

export interface CelebExtraPanel {
  className?: string;
  /** 닫힌 상태에서도 부른다 — 검색에 남길 본문은 닫힌 채로 내려보낸다 */
  render: (open: boolean) => ReactNode;
}

interface Props {
  label: string;
  items: readonly ServiceItem[];
  panels: Record<string, CelebExtraPanel>;
}

export default function CelebExtraSections({ label, items, panels }: Props) {
  const [openKey, setOpenKey] = useState<string | null>(null);

  return (
    <>
      <div role="group" aria-label={label} className="flex w-full divide-x divide-line overflow-hidden rounded-card border border-line-strong bg-bg-card">
        {items.map((item) => {
          const open = openKey === item.key;
          return (
            <button
              key={item.key}
              type="button"
              aria-pressed={open}
              aria-controls={item.target.sectionId}
              onClick={() => setOpenKey(open ? null : item.key)}
              className={`min-h-13 min-w-0 flex-1 px-2 py-2 text-sm leading-snug font-bold break-keep hover:bg-accent/15 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${open ? "bg-accent/10 text-accent shadow-[inset_0_-3px_0_currentColor]" : "text-text-secondary"}`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {items.map((item) => {
        const open = openKey === item.key;
        const panel = panels[item.key];
        return (
          <section
            key={item.key}
            id={item.target.sectionId}
            hidden={!open}
            aria-label={item.label}
            className={`mt-5 ${panel.className ?? ""}`}
          >
            {panel.render(open)}
          </section>
        );
      })}
    </>
  );
}

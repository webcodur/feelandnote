"use client";

import { useTranslations } from "next-intl";
import LibraryCategoryPicker from "@/components/shared/LibraryCategoryPicker";
import { LIBRARY_CONTROL_LAYOUT } from "@/components/shared/libraryControlLayout";
import BookShelfSlab from "@/components/shared/BookShelf/BookShelfSlab";
import slab from "@/components/shared/BookShelf/BookShelfSlab.module.css";
import { Ghost } from "../hub/ExploreSkeleton";

const noop = () => {};

/** 책장은 카드 여섯 장이 아니라 분류 선택기와 한 권의 상세를 보여 준다. */
export default function AtlasBookShelfSkeleton() {
  const t = useTranslations("celebPage");
  const keys = ["Theme", "Appeared", "Read", "Authored", "Profession"] as const;
  return <div aria-hidden data-atlas-bookshelf-skeleton>
    <div className={`mx-auto flex flex-col gap-2 ${LIBRARY_CONTROL_LAYOUT.width} ${LIBRARY_CONTROL_LAYOUT.contentGap}`}>
      <LibraryCategoryPicker options={keys.map(key => ({ key, label: t(`group${key}`), count: 0, disabled: true }))}
        value="" ariaLabel={t("sourceWorkPickerLabel")} onChange={noop} />
    </div>
    <BookShelfSlab>
    <div className={slab.plaque}><Ghost className="mx-auto h-6 w-56 max-w-full" /><span className={slab.ornament}><span /></span></div>
    <div className={slab.picker}><Ghost className="h-[78px] w-full" /></div>
    <div className={`${slab.detail} grid grid-cols-[120px_minmax(0,1fr)] gap-x-4 px-4 py-5 sm:grid-cols-[148px_minmax(0,1fr)] lg:grid-cols-[184px_minmax(0,1fr)] sm:grid-rows-[auto_1fr] sm:gap-x-7 sm:px-6 sm:py-7`}>
      <div className="sm:row-span-2"><Ghost className="aspect-[2/3] w-full" /><Ghost className="mt-4 h-11 w-full" /></div>
      <div className="self-center sm:self-start"><Ghost className="h-8 w-48 max-w-full" /><Ghost className="mt-2 h-5 w-24" /></div>
      <div className="col-span-2 mt-5 sm:col-span-1 sm:col-start-2"><Ghost className="h-36 w-full" /><Ghost className="mt-5 h-[88px] w-full" /></div>
    </div>
    </BookShelfSlab>
  </div>;
}

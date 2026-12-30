"use client";

import { usePathname } from "@/i18n/navigation";
import { AtlasCatalogPending } from "@/components/shared/PagePending";
import { atlasPageOwnsTitle } from "../myth/mythHref";
import type { AtlasWorld } from "../myth/atlasNavigationData";
import AtlasScreenSkeleton from "./AtlasScreenSkeleton";

/** 주소가 한 편을 가리키면 상세 모양, 아니면 목록 모양으로 기다린다. */
export default function AtlasRoutePending({ mode }: { mode: AtlasWorld }) {
  const pathname = usePathname();
  return atlasPageOwnsTitle(pathname) ? <AtlasScreenSkeleton mode={mode} /> : <AtlasCatalogPending />;
}

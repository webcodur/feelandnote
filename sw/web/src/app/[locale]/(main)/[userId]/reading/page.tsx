import Lane from "@/components/ui/pending/Lane";
import { PendingBlock } from "@/components/ui/pending";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { getRequestUser } from "@/lib/db/server";
import { getMemberRouteProfile } from "@/lib/profile-route";
import { getMyContents } from "@/actions/contents/getMyContents";
import { getPublicViewerContents } from "@/actions/contents/getUserContents";
import { LIBRARY_PAGE_SIZE } from "@/constants/contentLibrary";
import RecordsContent, { type InitialRecords } from "./RecordsContent";

interface PageProps {
  params: Promise<{ userId: string; locale: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { userId, locale } = await params;
  const t = await getTranslations("pages");
  const { nickname } = await getMemberRouteProfile(userId, locale);
  return { title: t("userRecords", { nickname }) };
}

/** 첫 쪽을 미리 읽는다. 실패하면 비워 두고 화면이 직접 조회하게 한다 */
async function loadInitialRecords(userId: string, isOwner: boolean): Promise<InitialRecords> {
  try {
    return isOwner
      ? { own: await getMyContents({ limit: LIBRARY_PAGE_SIZE }) }
      : { viewer: await getPublicViewerContents({ userId, limit: LIBRARY_PAGE_SIZE }) };
  } catch (error) {
    console.error("[records] 첫 화면 기록 조회 실패:", error);
    return {};
  }
}

async function RecordsPageBody({ params }: PageProps) {
  const { userId, locale } = await params;
  const { data: { user: currentUser } } = await getRequestUser();

  const profile = await getMemberRouteProfile(userId, locale);

  const isOwner = currentUser?.id === userId;
  const nickname = profile.nickname ?? undefined;

  const initial = await loadInitialRecords(userId, isOwner);

  return <RecordsContent userId={userId} isOwner={isOwner} nickname={nickname} initial={initial} />;
}

export default function RecordsPage(props: PageProps) {
  return <Lane fallback={<PendingBlock variant="grid" count={6} />}><RecordsPageBody {...props} /></Lane>;
}

import { Ghost, SkeletonFrame } from "@/components/features/user/explore/hub/ExploreSkeleton";
import PageContainer from "@/components/layout/PageContainer";
import styles from "@/components/features/content/ContentDetail.module.css";
import { useTranslations } from "next-intl";

/** 배너·표지·제목·서지·소개 자리를 완성 화면과 같은 배치로 잡는다. */
export default function ContentDetailPending() {
  const t = useTranslations("pending");
  return <PageContainer width="detail"><SkeletonFrame label={t("loading")}><div aria-hidden="true">
    <Ghost className="ms-4 mt-2 h-6 w-20" />
    <div className="flex flex-col items-center gap-3 pb-6 pt-10"><Ghost className="h-4 w-14" /><Ghost className="h-6 w-24" /></div>
    <div className={styles.hero}>
      <Ghost className="h-[152px] w-full rounded-none md:h-[260px]" />
      <div className={styles.identity}>
        <div className={styles.coverColumn}><div className={styles.cover} /><Ghost className="h-11 w-full rounded-control" /></div>
        <div className={styles.informationColumn}>
          <div className={styles.identityCopy}><Ghost className="h-4 w-14" /><Ghost className="mt-3 h-7 w-11/12" /><Ghost className="mt-2 h-7 w-1/2" /></div>
          <div className={styles.metadata}><Ghost className="h-5 w-40" />
            <div className={styles.facts}>{[0, 1, 2, 3].map(index => <div key={index} className={styles.fact}><Ghost className="h-3 w-10" /><Ghost className="h-4 w-24" /></div>)}</div></div>
          <div className={styles.actions}><Ghost className="h-11 w-24 rounded-control" /><Ghost className="h-11 w-20 rounded-control" /></div>
        </div>
      </div>
      <div className={`${styles.introductionSlot} space-y-3.5`}><Ghost className="h-5 w-20" />{[0, 1, 2, 3, 4, 5].map(index => <Ghost key={index} className="h-3.5 w-full" />)}<Ghost className="h-3.5 w-3/5" /></div>
    </div>
    <div className="mt-12 border-t border-line pt-12"><Ghost className="mx-auto h-4 w-14" /><Ghost className="mx-auto mb-6 mt-3 h-6 w-24" /><Ghost className="h-64 w-full rounded-xl" /></div>
  </div></SkeletonFrame></PageContainer>;
}

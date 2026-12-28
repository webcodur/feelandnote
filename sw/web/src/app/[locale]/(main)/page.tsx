import { getTranslations } from 'next-intl/server'
import { getLocalizedAlternates, getWebSiteJsonLd } from '@/lib/seo'
import { serializeJsonLd } from '@/lib/jsonLd'
import MessageScope from '@/components/shared/MessageScope'
import { HOME_MESSAGE_PATHS } from '@/i18n/message-scope'
import PageContainer from '@/components/layout/PageContainer'
import HomeBrandHeader from '@/components/features/home/HomeBrandHeader'
import HomeStats, { HomeStatsPending } from '@/components/features/home/introduction/HomeStats'
import HomeGraphSection from '@/components/features/home/introduction/HomeGraphSection'
import HomeShowcase from '@/components/features/home/introduction/HomeShowcase'
import HomeFigureLinks, { HOME_FIGURE_LINK_COLS, HOME_FIGURE_LINK_COUNT } from '@/components/features/home/HomeFigureLinks'
import { FigureLinkGridPending } from '@/components/features/celeb/FigureLinkGrid'
import HomeClosing from '@/components/features/home/introduction/HomeClosing'
import HomeContact from '@/components/features/home/introduction/HomeContact'
import { HomeNoticePending } from '@/components/features/home/HomeNoticeSection'
import HubSection from '@/components/shared/HubSection'
import AtlasNavSections from '@/components/shared/atlasNav/AtlasNavSections'
import { HOME_GROUP_ID, HOME_SECTIONS, hubSection, hubSectionId } from '@/components/shared/hubSectionUtils'
import Lane from '@/components/ui/pending/Lane'
import { PendingBlock } from '@/components/ui/pending'
import { NoticeSection } from './sections'
import hubStyles from '@/components/shared/HubSection.module.css'
import styles from '@/components/features/home/introduction/HomeIntroduction.module.css'

export const maxDuration = 30

export async function generateMetadata() {
  const t = await getTranslations('site')
  return { title: { absolute: t('title') }, description: t('description'), alternates: await getLocalizedAlternates('/') }
}

export default async function MainPage() {
  const [t, siteT, pending] = await Promise.all([
    getTranslations('home.landing'), getTranslations('site'), getTranslations('pending'),
  ])
  const sec = (key: string) => hubSection(HOME_SECTIONS, HOME_GROUP_ID, key, t)
  const sectionClass = `${styles.homeSection} ${hubStyles.homeRhythm}`
  const contents = [
    { key: 'about', sectionId: 'about', label: t('navAbout') },
    ...HOME_SECTIONS.map((section, index) => ({
      key: section.key, sectionId: section.id ?? hubSectionId(index, HOME_GROUP_ID),
      chapter: String(index + 1).padStart(2, '0'), label: t(section.navTitleKey ?? section.titleKey),
    })),
  ]
  const graphPending = <PendingBlock variant="panel" minHeight="min-h-[520px]" label={pending('loading')} />
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(getWebSiteJsonLd(siteT('description'))) }} />
    <MessageScope paths={HOME_MESSAGE_PATHS}>
      <PageContainer width="detail" className={hubStyles.page}>
        <AtlasNavSections items={contents} />
        <section id="about" tabIndex={-1} className={styles.opening} data-home-opening>
          <HomeBrandHeader />
        </section>
        <HubSection {...sec('reading')} hideDivider={false} tabIndex={-1} className={`${sectionClass} ${hubStyles.homeLead}`}>
          <Lane fallback={<HomeStatsPending label={pending('loading')} />}><HomeStats /></Lane>
          <HomeShowcase><Lane fallback={graphPending}><HomeGraphSection /></Lane></HomeShowcase>
        </HubSection>
        <HubSection {...sec('search')} tabIndex={-1} className={sectionClass}>
          <HomeClosing />
        </HubSection>
        {/* 인물 상세로 가는 실제 링크 — 검색 로봇이 홈에서 인물로 들어가는 길이다 */}
        <HubSection {...sec('figureLinks')} tabIndex={-1} className={sectionClass}>
          <Lane fallback={<FigureLinkGridPending count={HOME_FIGURE_LINK_COUNT} cols={HOME_FIGURE_LINK_COLS} label={pending('loading')} />}><HomeFigureLinks /></Lane>
        </HubSection>
        <HubSection {...sec('notice')} tabIndex={-1} className={sectionClass}>
          <Lane fallback={<HomeNoticePending label={pending('loading')} />}><NoticeSection /></Lane>
        </HubSection>
        <HubSection {...sec('contact')} tabIndex={-1} className={sectionClass}>
          <HomeContact />
        </HubSection>
      </PageContainer>
    </MessageScope>
  </>
}

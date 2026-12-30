import { readFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

export const CLOUDFLARE_PURGE_SCOPES = Object.freeze([
  'none',
  'celeb',
  'content',
  'content-banners',
  'explore-art',
  'cheondo-art',
  'mascots',
  'service-worker',
  'favicons',
  'seo',
  'cached-html',
  'emergency-zone',
])

export const CLOUDFLARE_EMERGENCY_CONFIRMATION = 'PURGE-ENTIRE-FEELANDNOTE-ZONE'

const SITE_HOST = 'feelandnote.com'
const SITE_ORIGIN = `https://${SITE_HOST}`

const SCOPE_TARGETS = Object.freeze({
  none: Object.freeze({ prefixes: [], files: [] }),
  'service-worker': Object.freeze({ prefixes: [], files: [`${SITE_ORIGIN}/sw.js`] }),
  favicons: Object.freeze({
    prefixes: [],
    files: [
      `${SITE_ORIGIN}/favicon.ico`,
      `${SITE_ORIGIN}/icons/favicon-rounded.png`,
    ],
  }),
  celeb: Object.freeze({
    prefixes: [
      `${SITE_HOST}/celeb/`,
      `${SITE_HOST}/en/celeb/`,
    ],
    files: [],
  }),
  content: Object.freeze({
    prefixes: [
      `${SITE_HOST}/content/`,
      `${SITE_HOST}/en/content/`,
    ],
    files: [],
  }),
  'content-banners': Object.freeze({
    prefixes: [SITE_HOST + '/images/content/banners/'],
    files: [],
  }),
  'explore-art': Object.freeze({
    // exploreLenses의 메뉴 소품과 ProfessionStudyHeader의 직군 도해만 갱신한다.
    prefixes: [
      `${SITE_HOST}/images/explore/quicknav/`,
      `${SITE_HOST}/images/library/professions/`,
    ],
    files: [],
  }),
  'cheondo-art': Object.freeze({
    // 천도 인물·장면 그림은 같은 이름으로 다시 그려 넣는다.
    prefixes: [`${SITE_HOST}/images/game/suikoden/`],
    files: [],
  }),
  mascots: Object.freeze({
    prefixes: [`${SITE_HOST}/images/mascots/`],
    files: [],
  }),
  seo: Object.freeze({
    prefixes: [
      `${SITE_HOST}/seo-image/`,
      `${SITE_HOST}/sitemaps/`,
    ],
    files: [
      `${SITE_ORIGIN}/sitemap.xml`,
      `${SITE_ORIGIN}/robots.txt`,
      `${SITE_ORIGIN}/feed.xml`,
      `${SITE_ORIGIN}/opengraph-image`,
    ],
  }),
  'cached-html': Object.freeze({
    // Cloudflare ruleset v4가 실제로 보관하는 익명 HTML만 비운다. 빌드 해시가 붙은
    // _next/static과 별도 30일 캐시인 SEO 이미지는 이 범위에 넣지 않는다.
    prefixes: [
      `${SITE_HOST}/celeb/`,
      `${SITE_HOST}/en/celeb/`,
      `${SITE_HOST}/content/`,
      `${SITE_HOST}/en/content/`,
    ],
    files: [
      `${SITE_ORIGIN}/explore/directory`,
      `${SITE_ORIGIN}/en/explore/directory`,
      `${SITE_ORIGIN}/explore/timeline`,
      `${SITE_ORIGIN}/en/explore/timeline`,
    ],
  }),
})

const ROOT_WEB_BUILD_FILES = new Set([
  '.npmrc',
  'package.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'pnpmfile.cjs',
])

const WEB_CONFIG_FILES = new Set([
  'sw/web/next.config.ts',
  'sw/web/package.json',
  'sw/web/postcss.config.mjs',
  'sw/web/tsconfig.json',
])

const NON_RUNTIME_WEB_ROOT_FILES = new Set([
  'sw/web/AGENTS.md',
  'sw/web/.gitignore',
  'sw/web/README.md',
  'sw/web/build_log.txt',
  'sw/web/build_output.txt',
  'sw/web/build_result.txt',
  'sw/web/check_missing_images.js',
  'sw/web/convert-webp.js',
  'sw/web/copy-images.js',
  'sw/web/cUserswebco바탕',
  'sw/web/eslint.config.mjs',
  'sw/web/missing_images_report.txt',
  // 지운 파일도 배포 diff에는 삭제로 들어오므로 목록에서 빼지 않는다.
  'sw/web/temp_spotify_result.json',
  // public에 있었지만 어떤 라우트도 부르지 않은 디자인 시안 HTML. 26.09.01 삭제.
  'sw/web/public/home_concept.html',
  'sw/web/split_json.mjs',
  'sw/web/ts_to_json.js',
])

const SEO_PREFIXES = [
  'sw/web/src/app/robots.txt/',
  'sw/web/src/app/seo-image/',
  'sw/web/src/app/sitemap.xml/',
  'sw/web/src/app/sitemaps/',
]

const SEO_FILES = new Set([
  'sw/web/src/app/feed.xml/route.ts',
  'sw/web/src/app/opengraph-image/route.tsx',
  'sw/web/src/app/opengraph-image.tsx',
  'sw/web/src/app/robots.ts',
  'sw/web/src/lib/robots.ts',
  'sw/web/src/lib/seoImageOrigin.ts',
  'sw/web/src/lib/sitemap.ts',
  // Google 인물 우선 명단 — lib/sitemap.ts만 불러 쓴다.
  'sw/web/src/lib/sitemapCelebPriority.ts',
  // 기관별 쪽 수를 sitemap과 허브 메타가 함께 산출한다.
  'sw/web/src/components/features/library/hub/curatorExplore.ts',
  'sw/web/src/lib/library/curatedMeta.ts',
])

const CELEB_PREFIXES = [
  'sw/web/src/app/[locale]/(main)/celeb/',
  // 참여작 구획의 검색·필터·카드는 인물 상세에서만 렌더링한다.
  'sw/web/src/components/features/celeb/filmography/',
  // 이 묶음은 사용자 서재에도 쓰이지만 Cloudflare가 보관하는 화면 중에서는
  // 인물 상세의 감상배경에만 영향을 준다.
  'sw/web/src/components/features/user/contentLibrary/',
  // 현재 WorldGlobe의 유일한 런타임 소비자는 인물 상세의 여정 구획이다.
  'sw/web/src/components/shared/WorldGlobe/',
  // 공통 책장의 보관 HTML 소비자는 인물 상세뿐이다. 홈·도감은 앞단 캐시가 없고 작품 상세는 이 책장을 그리지 않는다.
  'sw/web/src/components/shared/BookShelf/',
]

const CELEB_FILES = new Set([
  // 서재 내부에서 상위 공용 읽기 모듈로 옮겼다. 보관 HTML 소비자는 인물 상세다.
  ...['ContentIntro.tsx', 'ExpandCard.tsx', 'ReviewScrollBox.tsx', 'ContentMetaDetails.tsx',
    'MusicPreviewPlayer.tsx', 'useContentBrief.ts', 'useCelebContentRecord.ts', 'mapPublicContents.ts']
    .map(file => `sw/web/src/components/shared/ContentReading/${file}`),
  // identity/profile-route는 인물 상세의 프로필과 읽어보기 본문을 공통 조회한다.
  'sw/web/src/lib/celeb/identity.ts',
  // 신의 그리스·로마 이름은 getCelebBySlug를 통해 인물 상세 머리에만 나온다.
  'sw/web/src/lib/celeb/counterpartDeity.ts',
  // 요청 상한은 홈·탐색 목록과 감상 읽기 훅이 쓴다. 보관 HTML 소비자는 인물 상세다.
  'sw/web/src/lib/withTimeout.ts',

  // 조회 반영은 도감에서도 쓰지만 보관 HTML의 소비자는 인물 상세의 조회수 UI다.
  'sw/web/src/actions/celebs/incrementCelebView.ts',
  'sw/web/src/lib/celeb/viewDedup.ts',
  // 좋아요는 신화·세력 도감에서도 쓰지만 보관 HTML의 소비자는 인물 상세 머리다.
  'sw/web/src/actions/engagement/pageLikes.ts',
  'sw/web/src/lib/engagement-visitor.ts',
  // 인물 관계 목록과 감상배경의 게임 스크린샷이 이 갤러리를 연다.
  'sw/web/src/components/ui/ImageGalleryModal.tsx',
  'sw/web/src/lib/celeb/filmography.ts',
  'sw/web/src/components/features/celeb/ProfessionInfoButton.tsx',
  // 옛 세력 주소는 middleware에서 이동하며, 보관 HTML 중에서는 인물 상세의 소속 링크도 바꾼다.
  'sw/web/src/lib/retired-factions.ts',
  // 인물 상세의 메타 설명과 본문 제목을 조립하는 공통 함수.
  'sw/web/src/lib/celeb/meta.ts',
  // 인물 상세의 관련 도서 분류와 하단 세력 카드만 이 미리보기를 소비한다.
  'sw/web/src/lib/celeb/authoredBooks.ts',
  'sw/web/src/lib/celeb/factionPreview.ts',
  'sw/web/src/lib/celeb/factionPreviewData.ts',
  // 인물 상세의 인사말 조회를 프로필에 합치면서 삭제한 파일도 배포 diff에 포함된다.
  'sw/web/src/actions/celebs/getCelebJsonLdData.ts',
  // 대사 프로필 투영·한마디의 보관 HTML 소비자는 인물 상세다. 다른 brief 소비자는 탐색·게임·클라이언트 모달이다.
  'sw/web/src/lib/utils/celeb-dialogues.ts',
  // 초기 관련 도서와 추천의 보관 HTML 소비자는 인물 상세다.
  'sw/web/src/actions/books/getProfessionBooks.ts',
  'sw/web/src/actions/celebs/getCelebReferenceBooks.ts',
  'sw/web/src/actions/celebs/getCelebFactionBooks.ts',
  'sw/web/src/actions/home/getAffiliateBooks.ts',
  // professionShelf는 인물 상세와 도감 책장을 묶는다. 보관 HTML 소비자는 인물 상세다.
  'sw/web/src/lib/books/professionShelf.ts',
  'sw/web/src/lib/books/professionBookGuides.ts',
  // 소속 자료는 인물 상세의 소속 세력 구획에서도 읽는다.
  'sw/web/src/actions/home/getFeaturedFactions.ts',
  // 준비중 장면의 권한 판정은 getFeaturedFactions를 통해 인물 상세 소속 자료에도 적용된다.
  'sw/web/src/lib/auth/scenePreview.ts',
  // 공통 배정 조회는 getFeaturedFactions를 통해 인물 상세의 소속 명단도 바꾼다.
  'sw/web/src/lib/faction-members.ts',
  // getCelebFactionBooks가 개인 책장의 소속 도서를 이 헬퍼로 채운다.
  'sw/web/src/actions/home/factionBookHydrate.ts',
  'sw/web/src/actions/home/getFactionFigureBooks.ts',
  // 공통 책장은 인물 상세·세력·가상독백에서 쓰며 보관 HTML 소비자는 인물 상세다.
  'sw/web/src/components/features/celeb/CelebBookShelf.tsx',
  // 감상·참고도서 탭은 인물 상세와 도감 모달에서 공유하며 보관 HTML 소비자는 인물 상세다.
  'sw/web/src/components/features/celeb/CelebShelfSection.tsx',
  'sw/web/src/components/features/celeb/BookShelfAffiliationAddon.tsx',
  // 책장 분류 선택기는 인물 상세에만 있다.
  'sw/web/src/components/features/celeb/CelebShelfCategories.tsx',
  'sw/web/src/components/features/celeb/CelebShelfContext.ts',
  // 표지 링크는 홈(앞단 캐시 없음)과 인물 상세의 책장이 쓴다.
  'sw/web/src/components/shared/ContentCoverLink.tsx',
  // Public shelf reads and approval badges affect the cached figure detail.
  'sw/web/src/actions/contents/getUserContents.ts',
  // 홈과 인물 상세의 첫 감상 조회. 보관 HTML 소비자는 인물 상세다.
  'sw/web/src/actions/contents/getInitialCelebContents.ts',
  // 초기 소개와 펼침 모달은 보관 HTML 중 인물 상세에서 소비한다. 기록·실험실은 캐시하지 않는다.
  'sw/web/src/actions/contents/getContentBrief.ts',
  'sw/web/src/actions/contents/getCelebContentExpand.ts',
  'sw/web/src/actions/contents/celebContentExpandRows.ts',
  // 제목 검색 필터는 인물 상세(getUserContents·getCelebContentExpand)와 비보관 검색(getMyContents·searchRecords)이 쓴다.
  'sw/web/src/lib/utils/content-title-search.ts',
  // 세계관 배너와 스냅 캐러셀은 보관 대상 화면 중 인물 상세(히어로·스펙트럼)에만 실린다.
  'sw/web/src/components/features/celeb/CelebWorldBannerView.tsx',
  'sw/web/src/components/features/celeb/CelebWorldMaterialScope.tsx',
  'sw/web/src/components/features/celeb/CelebWorldMaterialScope.module.css',
  'sw/web/src/lib/celeb/worldImages.ts',
  'sw/web/src/lib/celeb/worldMaterial.ts',
  'sw/web/src/components/ui/SnapCarousel.tsx',
  // 인사 대사는 인물 상세의 관계망에서만 부른다.
  'sw/web/src/actions/celebs/getCelebGreetingProfile.ts',
  'sw/web/src/actions/celebs/getCelebSideData.ts',
  'sw/web/src/actions/celebs/getCelebSidePresence.ts',
  'sw/web/src/actions/celebs/getContemporaries.ts',
  'sw/web/src/actions/celebs/getRelatedFigures.ts',
  'sw/web/src/actions/user/getCelebBySlug.ts',
  // 인물 링크 격자·제휴 도서 목록·구획 제목은 홈과 탐색에서도 쓰이지만, Cloudflare가
  // 보관하는 화면 중에서는 인물 상세만 이들을 그린다.
  'sw/web/src/components/features/celeb/FigureLinkGrid.tsx',
  'sw/web/src/components/shared/AffiliateBookList.tsx',
  'sw/web/src/components/ui/CenteredSectionHeading.tsx',
  // Only the celeb archive consumes these presenter-gating changes among the
  // Cloudflare-cached route families. Keep this allow-list exact so any other
  // future ContentCard runtime edit fails closed instead of widening a purge.
  'sw/web/src/components/ui/cards/ContentCard/sections/DefaultLayout.tsx',
  'sw/web/src/components/ui/cards/ContentCard/sections/ReviewLayout.tsx',
  'sw/web/src/components/ui/cards/ContentCard/types.ts',
  'sw/web/src/components/ui/cards/ContentCard/useContentCardState.ts',
  // 이어지는 인물의 순위 계산. 소비자는 인물 상세의 링크 구획뿐이다.
  'sw/web/src/lib/celeb/relatedFigures.ts',
  // 위키데이터 속성에서 뽑은 공식 채널·프로필. 인물 상세 하단에만 선다.
  'sw/web/src/actions/celebs/getCelebExternalLinks.ts',
  'sw/web/src/lib/celeb/externalLinkProperties.ts',
  'sw/web/src/lib/celeb/externalLinks.ts',
  // 위 DefaultLayout·ReviewLayout과 같은 판단이다. Cloudflare가 보관하는 화면 중
  // ContentCard를 그리는 곳은 인물 상세뿐이라 이 묶음만 정확히 적는다.
  'sw/web/src/components/ui/cards/ContentCard/ContentCard.tsx',
  'sw/web/src/components/ui/cards/ContentCard/modals/ContentIntroModal.tsx',
  'sw/web/src/components/ui/cards/ContentCard/modals/ContentStatsModal.tsx',
  'sw/web/src/components/ui/cards/ContentCard/sections/CardModals.tsx',
  'sw/web/src/components/ui/cards/ContentCard/sections/CornerAccents.tsx',
  'sw/web/src/components/ui/cards/ContentCard/slots/index.tsx',
  // 공통 카드 머리·판본 선택도 위 ContentCard와 같은 인물 상세에서 소비한다.
  'sw/web/src/components/ui/cards/ContentCard/sections/CardHeader.tsx',
  'sw/web/src/components/ui/cards/ContentCard/slots/EditionToggle.tsx',
  // 판본 표기. contentLibrary 묶음과 같은 이유로 인물 상세의 감상배경에 걸린다.
  'sw/web/src/lib/utils/editions.ts',
  // 원전·등장 작품 구획에 쓰는 작품별 표시 자료. 소비자는 인물 상세뿐이다.
  'sw/web/src/actions/figure-books/getFigureBookPresentations.ts',
  // 입체 표지의 소비자는 홈·서재·실험실과 인물 상세 책장이다.
  'sw/web/src/components/ui/media-objects/InteractiveMediaCover.tsx',
  'sw/web/src/components/ui/media-objects/mediaGeometry.ts',
  'sw/web/src/components/ui/media-objects/FilmStrip.tsx',
  'sw/web/src/components/ui/media-objects/filmGeometry.ts',
  'sw/web/src/components/ui/media-objects/mediaMotion.ts',
  'sw/web/src/components/ui/media-objects/MediaCover.css',
  'sw/web/src/components/ui/media-objects/media-objects.css',
])

const CONTENT_PREFIXES = [
  'sw/web/src/app/[locale]/(main)/content/',
  'sw/web/src/components/features/content/',
]

const CONTENT_FILES = new Set([
  // 미디어 재생원은 홈·빠른 기록에도 쓰지만 보관 HTML의 소비자는 작품 상세뿐이다.
  'sw/web/src/actions/contents/getMediaEmbed.ts',
  // ContentImageGallery의 지연 로드 확대창도 사용한다. 도감 본문 자체는 앞단 캐시가 없다.
  'sw/web/src/components/features/faction/FactionArtworkViewer.tsx',
  'sw/web/src/components/features/faction/FactionArtworkTitle.tsx',
  'sw/web/src/components/features/faction/artworkTextStyle.ts',
  // 영상 크레딧과 인물 연결의 소비자는 작품 상세다.
  'sw/web/src/actions/contents/getVideoPeople.ts',
  'sw/web/src/lib/celeb/videoCredits.ts',
  // R2의 버전별 배너 주소와 장르 선택은 작품 상세에서만 소비한다.
  'sw/web/src/lib/contentBanner.ts',
  'sw/web/src/lib/contentBannerAssets.ts',
  'sw/web/src/actions/contents/getBookBannerTheme.ts',
  'sw/web/src/lib/books/bookBanner.ts',
  'sw/web/src/actions/contents/getContentById.ts',
  'sw/web/src/actions/contents/getContentDetail.ts',
  'sw/web/src/actions/contents/getReviewFeed.ts',
  'sw/web/src/actions/library/curated.ts',
  'sw/web/src/components/features/content/ContentDetailPage.tsx',
])

const CELEB_AND_CONTENT_FILES = new Set([
  // YES24 판매 판정과 구매 링크 조립은 인물 책장·작품 상세의 서버 렌더 구매 영역(BookPurchaseSummary, figureBookLocale)이 쓴다.
  'sw/web/src/lib/books/yes24Purchase.ts',
  'sw/web/src/lib/books/bookPurchaseLinks.ts',
  // 서점별 주소 조립(교보·쿠팡·알라딘)은 bookPurchaseLinks와 구매 단추가 그대로 가져다 쓴다.
  'sw/web/src/lib/books/bookPurchaseRedirect.ts',
  // 라벨·본문·소개 원천 해석은 작품 소개 모달과 인물 책장 양쪽에서 쓴다.
  ...['ContentReadingBody.tsx', 'ContentSourceLabel.tsx', 'contentReadingData.ts', 'contentIntroText.ts']
    .map(file => `sw/web/src/components/shared/ContentReading/${file}`),
  // 감상·소개 본문은 인물 서가와 작품 상세 양쪽에서 이 공통 텍스트를 소비한다.
  'sw/web/src/components/ui/ContentReadingText.tsx',
  // 상세·감상배경 양쪽에서 메타를 보충하고 이미지 확대창을 연다.
  'sw/web/src/actions/contents/fetchContentMetadata.ts',
  'sw/web/src/components/ui/ImageViewerModal.tsx',
  'sw/web/src/components/ui/modalSideNavigation.ts',
  // 제목의 가번역·절판 판정과 클릭 안내는 인물 리뷰와 작품 상세 양쪽에서 표시한다.
  'sw/web/src/lib/utils/content-locale.ts',
  'sw/web/src/components/ui/NoEditionBadge.tsx',
  'sw/web/src/components/ui/ProvisionalTitleBadge.tsx',
  // 판본·소개 자료는 인물 책장과 작품 상세의 공용 본문·모달에서 소비한다.
  'sw/web/src/actions/books/getBookShelfBook.ts',
  'sw/web/src/actions/figure-books/figureBookEditions.ts',
  'sw/web/src/actions/figure-books/figureBookCatalog.ts',
  'sw/web/src/lib/books/bookShelf.ts',
  'sw/web/src/lib/utils/book-description.ts',
  'sw/web/src/components/features/commerce/ContentAccessModal.tsx',
  'sw/web/src/components/ui/ContentTextModal.tsx',
  // 삭제한 출처 UI도 두 상세의 이전 HTML·번들을 갱신해야 한다.
  'sw/web/src/components/ui/SourceLink.tsx',
  'sw/web/src/components/ui/SourceLinksModal.tsx',
  // 이 배너의 실제 소비자는 CelebWorldBannerView와 ContentBanner 두 곳이다.
  'sw/web/src/components/shared/DetailBanner.tsx',
  'sw/web/src/components/shared/DetailBanner.module.css',
  // Reading, introductions and commerce are consumed by both detail families.
  'sw/web/src/components/features/game/shared/ContentReviewModal.tsx',
  'sw/web/src/components/shared/BookIntroductionPanel.tsx',
  'sw/web/src/components/features/commerce/ContentPurchaseAction.tsx',
  'sw/web/src/components/features/commerce/BookPurchaseSummary.tsx',
  // 픽션 원전·등장인물은 인물 상세와 작품 상세 양쪽에서 렌더링한다.
  'sw/web/src/actions/figure-books/getFigureBooks.ts',
  // 위 조회에서 분해한 모듈이라 같은 두 화면에 걸린다.
  'sw/web/src/actions/figure-books/figureBookAssignments.ts',
  'sw/web/src/actions/figure-books/figureBookLocale.ts',
  // 인물 모달은 인물 카드와 작품 상세의 기록 모달 양쪽에서 연다.
  'sw/web/src/actions/celebs/getCelebForModal.ts',
  // 음성 배지와 본문 서식은 인물 상세와 작품 상세가 함께 그린다.
  'sw/web/src/components/ui/VoiceBadge.tsx',
  'sw/web/src/components/ui/FormattedText.tsx',
  // FormattedText에서 분리한 본문 렌더러·강조 규칙도 같은 두 상세에 영향을 준다.
  'sw/web/src/components/ui/formatted-text/InlineFormattedText.tsx',
  'sw/web/src/components/ui/formatted-text/emphasis.ts',
  // 구매 조작은 인물 책장과 작품 상세에 함께 선다.
  'sw/web/src/components/features/commerce/PurchaseOpener.tsx',
])

const CACHED_HTML_AND_SEO_FILES = new Set([
  // 등급 계약은 상세·명부·연표뿐 아니라 sitemap의 색인 대상도 바꾼다.
  'packages/shared/src/constants/celeb-tiers.ts',
])

const NON_HTML_RUNTIME_FILES = new Set([
  // YES24 구매·상세 조회는 클라이언트 구매 모달(BookPurchaseModal, Yes24BookModal)과 구매 API가 실행 시점에 부른다.
  'sw/web/src/actions/contents/getYes24PurchaseLink.ts',
  'sw/web/src/actions/library/getYes24BookDetail.ts',
  'sw/web/src/lib/books/yes24DetailCache.ts',
  // 인증 콜백은 private, no-store 이동 응답만 반환하며 공개 HTML을 렌더링하지 않는다.
  'sw/web/src/app/auth/callback/route.ts',
  // 연대 판별 별칭과 검증된 표본은 쉼터·실험실 게임에서만 소비한다.
  'sw/web/src/components/features/game/utils.ts',
  'sw/web/src/components/features/game/moreless/fixture.ts',
  'sw/web/src/components/features/game/proximity/fixture.ts',
  'sw/web/src/components/features/game/redact/fixture.ts',
  // 홈의 소개·통계·공지와 광장 공지 본문은 앞단 HTML 보관 대상이 아니다.
  'sw/web/src/actions/home/getHomeGraphData.ts',
  'sw/web/src/actions/home/getHomePeople.ts',
  'sw/web/src/lib/homePeople.ts',
  'sw/web/src/actions/home/getHomeStats.ts',
  'sw/web/src/actions/home/homeGraphItems.ts',
  'sw/web/src/actions/board/notices/getNotices.ts',
  'sw/web/src/components/features/board/notices/NoticeContent.tsx',
  'sw/web/src/components/features/home/HomeNoticeList.module.css',
  // 감상 추적 게임에서만 표시하는 정답 공개 화면이다.
  'sw/web/src/components/features/game/tracker/ContentReveal.tsx',
  // 신화 게임의 전체 화면 틀은 쉼터에서만 열며 앞단 HTML 보관 대상이 아니다.
  'sw/web/src/components/features/game/myth/shared/MythGameFrame.tsx',
  'sw/web/src/components/features/game/myth/shared/hub/MythHubLayer.tsx',
  'sw/web/src/components/features/game/myth/troy/ui/TroyFrame.tsx',
  // 참여 줄은 신화·세력 탐색 전용이며 두 도감은 앞단 HTML 보관 대상이 아니다.
  'sw/web/src/components/features/engagement/FactionParticipation.tsx',
  // 사진 이동 버튼은 탐색·신화·세력의 클라이언트 사진 모드에서만 body 포털로 나타난다.
  'sw/web/src/components/shared/PortraitPersonStepper.tsx',
  // 인물 참여작 API 전용 조회와 탐색 격자의 지연 확대창이다.
  'sw/web/src/lib/celeb/tmdbFilmography.ts',
  'sw/web/src/components/features/home/CelebGridImageViewer.tsx',
  // 최초 추가한 공식 로고. 원본을 교체할 때는 참조 URL도 버전 변경한다.
  'sw/web/public/images/logos/tmdb.svg',
  // 최초 추가한 본문 글꼴 목록. 주소에 글꼴 버전이 들어 있어, 고칠 때는 폴더 버전을 올린다.
  'sw/web/public/fonts/pretendard-v1.3.9/pretendard.css',
  // 점검 안내는 앞단 HTML 보관 대상이 아니다.
  'sw/web/src/app/maintenance/[maintenanceLocale]/layout.tsx',
  // classics·chosen·era 결과는 작품 탐색에서만 읽는다. 상세 HTML의 도서 메타 조회는 별도 경로다.
  'sw/web/src/actions/library/chosen.ts',
  'sw/web/src/actions/library/classics.ts',
  'sw/web/src/actions/library/era.ts',
  'sw/web/src/lib/library/classicsQuery.ts',
  'sw/web/src/lib/library/scriptureResult.ts',
  'sw/web/src/components/features/library/sections/ClassicsFilters.tsx',
  'sw/web/src/components/features/library/sections/classicsRequests.ts',
  'sw/web/src/components/features/library/sections/useClassicsData.ts',
  // 삭제된 경량 인물 모달은 현재 소비자가 없다. 탐색 통계·필터도 홈·인물 탐색 전용이다.
  'sw/web/src/components/features/celeb/modals/LightCelebModal.tsx',
  'sw/web/src/components/features/home/CelebDetailFiltersModal.tsx',
  // 생년·나이 입력과 최근 선택은 인물 탐색 필터에서만 쓰며 보관 HTML에는 들어가지 않는다.
  'sw/web/src/components/features/home/CelebBirthYearFilter.tsx',
  'sw/web/src/components/features/home/CelebAgeFilter.tsx',
  'sw/web/src/components/features/home/RecentExploreFilters.tsx',
  'sw/web/src/lib/celeb/ageFilter.ts',
  'sw/web/src/components/features/home/CelebFiltersDesktop.tsx',
  'sw/web/src/components/features/home/CelebFiltersMobile.tsx',
  'sw/web/src/components/features/user/explore/CelebStatsModal.tsx',
  // 독서 게임은 rest·개발 실험 화면에서 실행하며 앞단 HTML 보관 대상이 아니다.
  'sw/web/src/components/features/game/redact/RedactGame.tsx',
  'sw/web/src/components/features/game/redact/RedactResult.tsx',
  // 여명·미궁 결과 화면과 작품 목록은 쉼터 게임에서만 연다. dawn/hooks의 배경음 상수는 공통 음악 재생기도 쓰므로 폴더로 묶지 않는다.
  'sw/web/src/components/features/game/dawn/DawnResult.tsx',
  'sw/web/src/components/features/game/shared/GameContentItem.tsx',
  'sw/web/src/components/features/game/tracker/TrackerResult.tsx',
  // 인물 소개 모달은 신화·세력 탐색에서 열며 앞단 HTML 보관 대상이 아니다.
  'sw/web/src/components/features/faction/entry/FactionPersonBooks.tsx',
  'sw/web/src/components/features/faction/entry/FactionPersonHeader.tsx',
  'sw/web/src/components/features/faction/entry/factionPersonLayout.ts',
  'sw/web/src/lib/scroll/useContainerSectionNavigation.ts',
  // 오늘의 인물을 걷어 내며 지운 선정 규칙·제외 명단·전용 화면이다. 이전 배포본과의 diff에 삭제로 나타나므로 분류를 남긴다.
  'sw/web/src/lib/celeb/todayFigureSelection.ts',
  'sw/web/src/lib/celeb-feature-exclusion.ts',
  'sw/web/src/app/[locale]/(main)/explore/today/page.tsx',
  // 직업별 도서·박물관·구매 화면과 그 전용 부품은 앞단 HTML 보관 대상이 아니다.
  'sw/web/src/actions/books/getProfessionBookCatalog.ts',
  'sw/web/src/actions/home/getFactionMemberShelf.ts',
  'sw/web/src/app/[locale]/(main)/explore/works/professions/page.tsx',
  'sw/web/src/app/[locale]/(main)/explore/works/academy/[category]/[course]/page.tsx',
  'sw/web/src/app/[locale]/(main)/explore/works/museum/page.tsx',
  'sw/web/src/app/[locale]/(main)/support/page.tsx',
  'sw/web/src/app/[locale]/(main)/shop/page.tsx',
  'sw/web/src/components/features/library/hub/LibraryBanner.tsx',
  // 공용 BannerCrumbs로 옮긴 옛 통로의 소비자는 앞단 HTML 캐시가 없는 기관 선정 화면뿐이었다.
  'sw/web/src/components/features/library/hub/LibraryCrumbs.tsx',
  // 작품 전용 레이아웃과 기관·선정 목록 상세는 모두 앞단 HTML 캐시를 쓰지 않는다.
  'sw/web/src/app/[locale]/(main)/explore/works/academy/[category]/layout.tsx',
  'sw/web/src/app/[locale]/(main)/explore/works/layout.tsx',
  'sw/web/src/app/[locale]/(main)/explore/works/curated/[curator]/page.tsx',
  'sw/web/src/app/[locale]/(main)/explore/works/curated/[curator]/[list]/page.tsx',
  'sw/web/src/components/features/library/professions/ProfessionBooksShelf.tsx',
  'sw/web/src/components/features/library/professions/ProfessionStudyHeader.tsx',
  'sw/web/src/components/features/library/museum/MuseumEraSection.tsx',
  'sw/web/src/components/features/library/museum/MuseumTimeline.tsx',
  'sw/web/src/components/features/commerce/SupportCallout.tsx',
  'sw/web/src/components/features/commerce/SupportProductGrid.tsx',
  'sw/web/src/components/features/commerce/SupportShopNavigation.tsx',
  'sw/web/src/components/features/commerce/SupportShopPage.tsx',
  'sw/web/src/components/features/commerce/useSupportShopping.ts',
  'sw/web/src/lib/commerce-products.ts',
  'sw/web/src/components/features/commerce/CommerceProductCard.tsx',
  'sw/web/src/components/features/faction/entry/ThemeBookShelf.tsx',
  // 공용 atlas 화면으로 옮긴 파일도 이전 배포본의 삭제 diff를 분류해야 한다.
  'sw/web/src/components/features/faction/entry/FactionBookShelf.tsx',
  'sw/web/src/components/features/faction/entry/FactionEntryView.tsx',
  // 도감 이동·최근 방문 자료는 도감/클라이언트 localStorage에서만 읽는다.
  'sw/web/src/lib/atlas-navigation.ts',
  'sw/web/src/lib/exploreModeResume.ts',
  'sw/web/src/components/features/user/explore/hub/ExploreModeNav.tsx',
  // 인물 목록은 /explore에서만 그리며, 철거한 이름 조회도 도감 배너 전용이었다.
  'sw/web/src/components/features/user/explore/hub/ExploreFigures.tsx',
  'sw/web/src/actions/home/getFactionName.ts',
  // 이 배럴의 런타임 소비자는 비보관 탐색·세력 화면과 클릭 뒤 실행하는 통계 조회다.
  // 보관하는 연표의 TimelineCeleb·CountryGroup 소비는 import type이다.
  'sw/web/src/actions/home/index.ts',
  // CSV 직렬화는 다운로드 API에서만 사용하고 HTML을 생성하지 않는다.
  'sw/web/src/lib/library/curatedListCsv.ts',
  'sw/web/src/lib/faction-theme.ts',
  'sw/web/src/lib/faction-scene-completion.ts',
  'sw/web/src/lib/recent-atlas.ts',
  'sw/web/src/lib/recent-history.ts',
  'sw/web/src/components/features/profile/RecentProfileTracker.tsx',
  // 소셜·개인 설정·쉼터는 비공개 또는 앞단 캐시를 우회하는 화면이다.
  'sw/web/src/app/[locale]/(main)/agora/social/page.tsx',
  'sw/web/src/app/[locale]/(main)/[userId]/chamber/page.tsx',
  'sw/web/src/app/[locale]/(main)/[userId]/layout.tsx',
  'sw/web/src/app/[locale]/(main)/[userId]/merits/page.tsx',
  'sw/web/src/app/[locale]/(main)/[userId]/reading/collections/page.tsx',
  'sw/web/src/components/lab/PrismBanner.tsx',
  'sw/web/src/app/[locale]/(main)/[userId]/reading/page.tsx',
  'sw/web/src/app/[locale]/(main)/[userId]/reading/RecordsContent.tsx',
  'sw/web/src/components/features/moderation/BlockedUsersCard.tsx',
  'sw/web/src/components/features/rest/RestGameGrid.tsx',
  // 쉼터 사자에 숨긴 미공개 게임 스위치. 쉼터 화면에서만 쓴다.
  'sw/web/src/components/features/rest/DevGamesSwitch.tsx',
  'sw/web/src/components/features/user/explore/sections/FollowersSection.tsx',
  'sw/web/src/components/features/user/explore/sections/FollowingSection.tsx',
  'sw/web/src/components/features/user/explore/sections/FriendsSection.tsx',
  'sw/web/src/components/features/user/explore/sections/SimilarSection.tsx',
  // 검색·등록과 서비스 소개는 앞단 보관 HTML 경로가 아니다.
  'sw/web/src/actions/contents/fetchBookMetadata.ts',
  // 음악 소개는 봇 경로 렌더와 펼침 보기의 서버 액션에서만 받는다. 앞단 보관 HTML은 저장 자료만 읽는다.
  'sw/web/src/actions/contents/fetchMusicIntros.ts',
  // 외부 도서 검색·등록과 외부 상세 대체 화면에서만 조회하며 보관하는 정식 작품 상세는 DB를 읽는다.
  'sw/web/src/lib/books/bookSearch.server.ts',
  'sw/web/src/actions/policy/getAboutShowcase.ts',
  // 현재 런타임 소비자가 없는 공개 액션. 판본 자료 자체의 소비자는 위에서 판정한다.
  'sw/web/src/actions/home/getFactionSharedLibrary.ts',
  // 삭제된 소개문 액션의 배포 diff와 미사용 연대기 서고는 보관 HTML에 영향이 없다.
  'sw/web/src/actions/home/getFactionLongDescs.ts',
  'sw/web/src/actions/home/getFactionChronologicalLibrary.ts',
  // 팩션·기록 검색은 HeaderSearch와 /search가 입력 뒤 호출하는 서버 액션이다.
  'sw/web/src/actions/search/searchFactions.ts',
  'sw/web/src/actions/search/searchRecords.ts',
  // 도감 메타 빌더는 앞단 HTML 캐시가 없는 explore/myth·faction 상세만 소비한다.
  'sw/web/src/lib/atlasMeta.ts',
  // 테스트 전용 CSS 모듈 무시 헬퍼는 런타임 HTML을 렌더링하지 않는다.
  'sw/web/src/lib/testing/ignoreCssModules.ts',
  // 이 모달과 감상 구획은 세력 화면에서만 연다.
  'sw/web/src/components/features/faction/entry/FactionMemberModal.tsx',
  'sw/web/src/components/features/faction/entry/FactionPersonReviews.tsx',
  // 도감 전용 장면 조작과 삭제된 이야기 안내 파일의 diff를 분류한다.
  'sw/web/src/components/features/faction/FactionSceneNavigator.tsx',
  'sw/web/src/components/features/faction/FactionStoryCards.tsx',
  'sw/web/src/components/features/faction/artworkSlides.ts',
  'sw/web/src/lib/faction-sections.ts',
  // 도감 목록의 정규화·검색은 /explore/myth·faction 전용이다.
  'sw/web/src/lib/atlas-catalog.ts',
  'sw/web/src/lib/faction-theme.ts',
  'packages/shared/src/lib/faction-team-image.ts',
  'sw/web/src/components/features/faction/FactionStoryGuide.tsx',
  'sw/web/src/components/features/faction/storyBoundaries.ts',
  // 도서 차트·구매 실험·본문 실험 화면은 앞단 보관 대상이 아니다.
  'sw/web/src/components/features/library/ChartSourceNotice.tsx',
  'sw/web/src/components/features/library/ChartWorkModal.tsx',
  'sw/web/src/components/features/commerce/prototype/CollectionJourney.tsx',
  'sw/web/src/components/features/commerce/prototype/CollectionJourneyLab.tsx',
  'sw/web/src/components/lab/TextLayoutLab.tsx',
  // 앱 설치 설명은 manifest 응답이며 Cloudflare HTML 캐시 대상이 아니다.
  'sw/web/src/app/manifest.ts',
  // External-resource searches are member record UI, never cached public detail HTML.
  'sw/web/src/components/features/quickRecord/ExternalResourceSearch.tsx',
  'sw/web/src/components/features/quickRecord/SearchHelper.tsx',
  'sw/web/src/lib/reviews/featuredReview.ts',
  'sw/web/src/lib/reviews/featuredReviewLength.ts',
  'sw/web/src/lib/reviews/featuredReviewAvailability.ts',
  'sw/web/src/actions/home/getCelebs.ts',
  // 국가 트렌드는 홈 추천·검색 급증 인물과 /explore 명부에서만 소비한다.
  'sw/web/src/lib/trends/countryTrending.ts',
  'sw/web/src/lib/trends/trendMatching.ts',
  'sw/web/src/actions/contents/addContent.ts',
  'sw/web/src/actions/contents/getMyContents.ts',
  'sw/web/src/types/database.generated.ts',
  // Home and exploration translations do not appear in cached detail HTML.
  'sw/web/messages/ko/home.json',
  'sw/web/messages/en/home.json',
  'sw/web/messages/ko/explore.json',
  'sw/web/messages/en/explore.json',
  // 쉼터 문구는 앞단 보관 HTML에 실리지 않는다.
  'sw/web/messages/ko/rest.json',
  'sw/web/messages/en/rest.json',
  // 배포 diff에 함께 들어오는 캐시 무효화 계약/호출부다. HTML 렌더 결과는 바꾸지 않는다.
  'packages/shared/src/constants/cache-tags.ts',
  // Remotion과 web-bo만 소비하며 public web HTML에는 들어오지 않는 공유 타이밍 계약이다.
  'packages/shared/src/lib/faction-scene-timing.ts',
  'sw/web/src/lib/cloudflarePurge.ts',
  'sw/web/scripts/shared-data-cache.cjs',
  'sw/web/scripts/check-standalone-runtime.mjs',
  // 아래 경로는 Cloudflare가 보관하지 않는 로그인·홈·서재·성향·실험실 런타임만 바꾼다.
  'sw/web/src/actions/auth/login.ts',
  'sw/web/src/actions/home/getCelebFeed.ts',
  'sw/web/src/actions/library/helpers.ts',
  // 인기 작품(/explore/works/popular)의 직군별 집계다. 서재는 보관 대상이 아니라 helpers 와 같다.
  'sw/web/src/actions/library/profession.ts',
  'sw/web/src/actions/library/today-figure.ts',
  'sw/web/src/actions/spectrum/getSimilarByCelebId.ts',
  'sw/web/src/components/lab/CelebMaterialsPreview.tsx',
  'sw/web/src/components/lab/ContentCardsPreview/types.ts',
  'sw/web/src/components/lab/CelebWorldsPreview.tsx',
  'sw/web/src/components/lab/SeaWavesBackground.tsx',
  'sw/web/src/lib/game/voice/voiceUrl.ts',
  // 탐색 허브(/explore)와 서재는 Cloudflare ruleset v4가 보관하지 않는다.
  // 보관 대상은 인물·작품 상세와 explore의 directory·timeline뿐이다.
  'sw/web/src/actions/library/bestsellers.ts',
  // 차트 조회의 소비자는 작품 탐색 첫 화면과 실행 중 호출되는 책 정보 조회뿐이다.
  'sw/web/src/actions/library/musicChart.ts',
  'sw/web/src/actions/library/steamChart.ts',
  'sw/web/src/actions/library/storeChart.ts',
  'sw/web/src/lib/library/bestsellerFeed.ts',
  'sw/web/src/lib/library/chartRead.ts',
  'sw/web/src/actions/library/index.ts',
  'sw/web/src/actions/library/types.ts',
  'sw/web/src/app/[locale]/(main)/explore/page.tsx',
  // 작품 탐색·쉼터 첫 화면도 앞단 HTML 캐시 대상이 아니다. 하위 라우트는 별도로 판정한다.
  'sw/web/src/app/[locale]/(main)/explore/works/page.tsx',
  'sw/web/src/app/[locale]/(main)/rest/page.tsx',
  'sw/web/src/app/[locale]/(main)/explore/sections.tsx',
  'sw/web/src/app/[locale]/(main)/sections.tsx',
  'sw/web/src/app/[locale]/not-found.tsx',
  // 홈 전용 부품. 같은 폴더의 AffiliateBookList는 인물 상세도 그리므로 celeb에 남는다.
  'sw/web/src/components/features/home/HomeBrandHeader.tsx',
  'sw/web/src/components/features/home/CelebCompactControls.tsx',
  'sw/web/src/components/features/home/HomeNoticeList.tsx',
  'sw/web/src/components/features/home/HomeNoticeSection.tsx',
  'sw/web/src/components/features/home/HomeFeaturedReview.tsx',
  'sw/web/src/components/features/home/HomeFeaturedReviewSample.tsx',
  'sw/web/src/components/features/home/HomeFreeBoardSection.tsx',
  // 오늘의 인물 구획이 쓰던 감상 카드 배치다. 구획과 함께 지웠고 diff 분류용으로 남긴다.
  'sw/web/src/components/ui/cards/ContentCard/sections/StackedReviewLayout.tsx',
  'sw/web/src/components/features/home/IntroFrame.tsx',
  'sw/web/src/components/features/home/QuickRecordDock.tsx',
  // 지운 오늘의 인물 구획이다. diff 분류용으로 남긴다.
  'sw/web/src/components/features/figure/TodayFigureSection.tsx',
  'sw/web/src/components/features/figure/TodayFigurePending.tsx',
  // 기관 선정 허브·목록은 서재 화면 전용이다.
  'sw/web/src/components/features/library/curated/CuratedBrowseTabs.tsx',
  'sw/web/src/components/features/library/curated/CuratedHubView.tsx',
  'sw/web/src/components/features/library/curated/CuratedListCard.tsx',
  'sw/web/src/components/features/library/curated/CuratedListModal.tsx',
  'sw/web/src/components/features/library/curated/CuratorAccordion.tsx',
  'sw/web/src/components/features/library/curated/CuratorView.tsx',
  'sw/web/src/components/features/library/curated/CuratorBrowse.tsx',
  'sw/web/src/components/features/library/curated/CuratorLogo.tsx',
  'sw/web/src/components/features/library/curated/CuratedGallery.module.css',
  'sw/web/src/components/features/library/curated/curatorLogos.ts',
  // 26.11.16 삭제(팔레트는 curators.logo_palette로 이관). 이전 배포본과의 diff에 삭제로 나타나므로 분류를 남긴다.
  'sw/web/src/components/features/library/curated/curatorLogoPalettes.ts',
  'sw/web/src/components/features/library/curated/curatorBrandPalettes.ts',
  'sw/web/src/components/features/library/curated/useCuratedBrowse.ts',
  'sw/web/src/components/features/library/hub/CuratedHubBrowse.tsx',
  // 종류별 개수 칩은 오늘의 인물 구획만 썼고 함께 지웠다. diff 분류용으로 남긴다.
  'sw/web/src/components/ui/ContentTypeSummary.tsx',
  'sw/web/src/app/[locale]/(main)/explore/works/curated/page.tsx',
  'sw/web/src/app/[locale]/(main)/explore/works/popular/page.tsx',
  'sw/web/src/app/[locale]/(main)/explore/works/sections.tsx',
  'sw/web/src/components/features/landing/FactionShowcase.tsx',
  'sw/web/src/components/features/library/curated/CuratedListView.tsx',
  // 선정 목록의 격자·펼침·구간 조작은 앞단 HTML 캐시가 없는 기관 선정 상세 전용이다.
  'sw/web/src/components/features/library/curated/CuratedListExpand.tsx',
  'sw/web/src/components/features/library/curated/CuratedListGrid.tsx',
  'sw/web/src/components/features/library/curated/CuratedListMobile.tsx',
  'sw/web/src/components/features/library/curated/CuratedListContents.tsx',
  'sw/web/src/components/features/library/curated/CuratedRangeIndex.tsx',
  'sw/web/src/components/features/library/hub/PopularPreview.tsx',
  'sw/web/src/components/features/library/sections/PopularSection.tsx',
  'sw/web/src/components/features/user/explore/sections/SpectrumFullSection/sections/AxisLibraryPanel.tsx',
  'sw/web/src/components/ui/CategoryTabFilter.tsx',
  // 관계망은 탐색 허브에만 서고 운영에서는 아직 꺼져 있다(RELATION_MAP_ENABLED).
  // 허브가 보관 대상이 되거나 인물 상세로 옮겨 가면 이 묶음을 celeb으로 올려야 한다.
  'sw/web/src/actions/home/getRelationNeighborhood.ts',
  'sw/web/src/actions/home/getRelationShapes.ts',
  'sw/web/src/components/features/celeb/RelationMap/RelationExplorer.tsx',
  'sw/web/src/components/features/celeb/RelationMap/RelationGroups.tsx',
  'sw/web/src/components/features/celeb/RelationMap/RelationMap.tsx',
  'sw/web/src/components/features/celeb/RelationMap/RelationPath.tsx',
  'sw/web/src/components/features/celeb/RelationMap/RelationSearch.tsx',
  'sw/web/src/lib/celeb/relationNeighborhood.ts',
  'sw/web/src/lib/celeb/relationRows.ts',
  'sw/web/src/lib/celeb/relationShapes.ts',
  // 홈(/)도 ruleset v4의 보관 대상이 아니다.
  'sw/web/src/app/[locale]/(main)/page.tsx',
  'sw/web/src/components/features/home/HomeFigureLinks.tsx',
  'sw/web/src/components/features/landing/FeaturedFaction.tsx',
  // 신화 구획은 탐색 허브 안에만 서고 운영에서는 아직 꺼져 있다.
  // 인물 상세로 옮겨 가거나 허브가 보관 대상이 되면 celeb으로 올린다.
  'sw/web/src/actions/home/getMythData.ts',
  'sw/web/src/actions/home/getMythIndex.ts',
  // 탐색 허브의 세력 카드 미리보기만 공급하며 앞단 HTML 보관 화면에서 쓰지 않는다.
  'sw/web/src/actions/home/getFactionHubPreviews.ts',
  'sw/web/src/actions/home/getAtlasNavigation.ts',
  'sw/web/src/actions/home/mythTypes.ts',
  // 세력 인물 모달을 연 뒤 서버 액션으로 읽는다. 앞단에 보관된 HTML에는 안내 본문이 없다.
  'sw/web/src/actions/celebs/getCelebReadingGuide.ts',
  // 가상독백(/explore/monologue) 전용 카드이며 앞단 HTML 보관 대상이 아니다.
  'sw/web/src/components/features/user/explore/monologue/VoicedMonologueCard.tsx',
])

const CACHED_HTML_PREFIXES = [
  'packages/',
  'patches/',
  'sw/web/messages/',
  'sw/web/src/components/layout/',
  'sw/web/src/components/shared/',
  'sw/web/src/constants/',
  'sw/web/src/contexts/',
  'sw/web/src/fonts/',
  'sw/web/src/hooks/',
  'sw/web/src/i18n/',
  'sw/web/src/types/',
]

const CACHED_HTML_FILES = new Set([
  // 쿠팡 파트너스 고지는 LayoutMain이 모든 화면의 본문 맨 위에 싣는다.
  'sw/web/src/components/features/commerce/AffiliatePageNotice.tsx',
  // 판본 선택은 공용 책장 판본 상세(BookShelfEditionDetail)·작품 카드·추천 도서 목록이 함께 쓴다.
  'sw/web/src/lib/books/contentEdition.ts',
  // 인물 책장 조회는 탐색 독백 페이지(explore/monologue)가 서버에서 렌더링한다.
  'sw/web/src/actions/celebs/getCelebBookShelf.ts',
  // locale 레이아웃의 분석·음성 제공자가 모든 보관 HTML에 실린다.
  'sw/web/src/components/features/game/shared/DialogueSubtitle.tsx',
  'sw/web/src/lib/analytics/track.ts',
  'sw/web/src/lib/analytics/operation.ts',
  'sw/web/src/lib/analytics/policy.ts',
  'sw/web/src/lib/analytics/queue.ts',
  // 타이틀 이미지는 공통 최근 방문 띠의 썸네일에서도 소비한다.
  'sw/web/src/lib/title-artwork.ts',
  // 국적 표시는 인물 상세·공통 인물 모달·연표에서 함께 소비하며 이미지 API 자체는 바꾸지 않는다.
  'sw/web/src/components/ui/CountryFlag.tsx',
  'sw/web/src/components/ui/CountryFlagImage.tsx',
  'sw/web/src/components/ui/CountryFlagModal.tsx',
  'sw/web/src/components/ui/NationalityText.tsx',
  'sw/web/src/lib/countries.ts',
  'sw/web/src/lib/utils/countryFlag.ts',
  // 연표의 초기 국가 선택과 함께 읽는 동시대 인물 표시는 보관된 timeline HTML에 영향을 준다.
  'sw/web/src/lib/visitorCountry.ts',
  // 연표 페이지의 인물 사진 비율·연도 표시는 캐시된 timeline 본문에도 실린다.
  'sw/web/src/components/features/user/explore/sections/TimelineSection/sections/CelebTimelineItem.tsx',
  'sw/web/src/components/features/user/explore/sections/TimelineSection/sections/TimelineEraList.tsx',
  'sw/web/src/components/features/user/explore/sections/TimelineSection/sections/ContemporariesPanel.tsx',
  'sw/web/src/components/features/user/explore/sections/TimelineSection/sections/CountryPicker.tsx',
  'sw/web/src/components/features/user/explore/sections/TimelineSection/sections/CountryPickerModal.tsx',
  // explore 공통 레이아웃은 보관 대상인 directory·timeline에도 실린다.
  'sw/web/src/components/features/user/explore/hub/ExploreLayoutFrame.tsx',
  'sw/web/src/components/features/user/explore/hub/ExploreBanner.tsx',
  // 공용 모달과 페이지 구획 이동은 보관하는 인물·작품·명부 HTML에서 함께 쓴다.
  'sw/web/src/components/ui/Modal.tsx',
  'sw/web/src/lib/modalHistory.ts',
  'sw/web/src/lib/scroll/sectionNavigation.ts',
  'sw/web/src/lib/scroll/useSectionNavigation.ts',
  // 공통 검색창·모달과 인물·작품 상세가 같은 스크롤 잠금 카운터를 쓴다.
  'sw/web/src/lib/scrollLock.ts',
  // 공통 레이아웃(ThemeSync·ThemeToggle)이 html[data-theme]을 제어한다.
  'sw/web/src/lib/theme.ts',
  // 인물 사진·아바타는 상세와 공통 HeaderSearch의 인물 모달에서도 소비한다.
  'sw/web/src/components/ui/CelebAvatarImage.tsx',
  'sw/web/src/components/ui/ResponsivePortraitImage.tsx',
  // 인물 모달은 공통 HeaderSearch에서도 열어 명부·연표를 포함한 보관 HTML이 소비한다.
  'sw/web/src/components/features/celeb/modals/CelebDetailModal/CelebDetailModal.tsx',
  'sw/web/src/components/features/celeb/modals/CelebDetailModal/CelebDetailModal.module.css',
  'sw/web/src/components/features/celeb/modals/CelebFactionsModal.tsx',
  // Modal과 대기 표시는 공통 레이아웃·상세·명부·연표에서 사용한다.
  'sw/web/src/components/ui/modalLayout.ts',
  // 구획 대기 경계는 인물·작품 상세와 연표가 함께 쓴다.
  'sw/web/src/components/ui/pending/Lane.tsx',
  'sw/web/src/components/ui/pending/PendingBlock.tsx',
  // 책장 자동 요청을 미루는 신호와 이동 막대는 모든 보관 화면의 스크립트에 들어간다.
  'sw/web/src/components/ui/pending/nearSection.ts',
  'sw/web/src/instrumentation-client.ts',
  'sw/web/src/lib/navigation/navigationPending.ts',
  // 바닥글은 [locale]/layout.tsx에 있어 보관 대상 화면에도 그대로 실린다.
  // 로고와 워드마크는 공통 Header와 정책·인증 화면에서 함께 쓴다.
  'sw/web/src/components/ui/Layout/Footer.tsx',
  'sw/web/src/components/ui/Logo.tsx',
  'sw/web/src/components/ui/LogoWordmark.tsx',
  'sw/web/src/components/ui/Logo.module.css',
  // 공용 UI 배럴은 보관 대상 화면 전반이 함께 끌어 쓴다.
  'sw/web/src/components/ui/index.ts',
  // 탐색 레이아웃은 보관 대상인 명부·연표도 감싼다.
  'sw/web/src/app/[locale]/(main)/explore/layout.tsx',
  'sw/web/src/app/[locale]/(main)/layout.tsx',
  'sw/web/src/app/[locale]/layout.tsx',
  'sw/web/src/app/globals.css',
  'sw/web/src/app/layout.tsx',
  'sw/web/src/middleware.ts',
])

const CACHED_ROUTE_PREFIXES = [
  'sw/web/src/app/[locale]/(main)/explore/directory/',
  'sw/web/src/app/[locale]/(main)/explore/timeline/',
]

const NON_RUNTIME_PREFIXES = [
  '.agents/',
  '.github/',
  'data/',
  'docs/',
  'scripts/',
  'sw/audio-bo/',
  'sw/android/',
  'sw/lab/',
  'sw/remotion/',
  'sw/web-bo/',
  'sw/web/scripts/',
  'sw/web/database/',
]

const NON_HTML_RUNTIME_PREFIXES = [
  // 게임 후보 조회·연대 판별은 쉼터와 실험실에서만 소비한다.
  'sw/web/src/actions/game/',
  // 패권·일기토·신화 게임 화면도 쉼터와 실험실에서만 연다.
  'sw/web/src/components/features/game/battle/',
  'sw/web/src/components/features/game/duel/',
  // 여명 판과 격자·넷씩 넷·상위 다섯도 쉼터와 실험실에서만 연다.
  'sw/web/src/components/features/game/DawnGame/',
  'sw/web/src/components/features/game/dawn/EyeOfTime/',
  'sw/web/src/components/features/game/grid/',
  'sw/web/src/components/features/game/groups/',
  'sw/web/src/components/features/game/topfive/',
  'sw/web/src/components/features/game/myth/',
  'sw/web/src/lib/game/figure-',
  // 패권의 규칙·AI·상태 타입은 대전 화면에서만 쓴다.
  'sw/web/src/lib/game/aiPlayer.ts',
  'sw/web/src/lib/game/gameEngine.ts',
  'sw/web/src/lib/game/openInfo.ts',
  'sw/web/src/lib/game/types.ts',

  // 약관·개인정보처리방침은 앞단 HTML 보관 대상이 아니다.
  'sw/web/src/app/[locale]/(policy)/',
  // 천도·유랑은 쉼터 게임에서만 쓰며, 실험실도 앞단 HTML 보관 대상이 아니다.
  'sw/web/src/actions/game/suikoden/',
  'sw/web/src/components/features/game/suikoden/',
  'sw/web/src/lib/game/suikoden/',
  'sw/web/src/app/[locale]/lab/',
  'sw/web/src/components/lab/home-theme/',
  // 순위 화면 셋과 공용 순위판, 공지·자유게시판은 앞단 HTML 보관 대상이 아니다.
  'sw/web/src/app/[locale]/(main)/explore/influence/',
  'sw/web/src/app/[locale]/(main)/explore/ranking/',
  'sw/web/src/app/[locale]/(main)/explore/spectrum/',
  'sw/web/src/components/features/user/explore/figureRankingBoard/',
  'sw/web/src/app/[locale]/(main)/agora/board/notice/',
  'sw/web/src/app/[locale]/(main)/agora/board/free/',
  // 신화·세력도감의 페이지와 지속 레이아웃은 앞단 HTML 보관 대상이 아니다.
  'sw/web/src/app/[locale]/(main)/explore/myth/',
  'sw/web/src/app/[locale]/(main)/explore/faction/',
  // 철거한 문의 게시판도 배포 diff의 삭제 경로로 들어온다. 현재 이메일 안내로 이동한다.
  'sw/web/src/app/[locale]/(main)/agora/board/feedback/',
  'sw/web/src/components/features/board/feedbacks/',
  'sw/web/src/app/api/',
  'sw/web/src/app/[locale]/(main)/about/',
  'sw/web/src/app/[locale]/(standalone)/search/',
  // /records/는 Cloudflare HTML을 우회하고 인물 데이터 태그로 Next 캐시를 갱신한다.
  'sw/web/src/app/[locale]/(reader)/celeb/',
  // 위 신화 구획 주석과 같은 이유. 타이틀 아트도 그 구획에서만 쓴다.
  'sw/web/src/components/features/user/explore/myth/',
  'sw/web/src/components/features/user/explore/atlas/',
  'sw/web/public/images/myth-atlas/',
]

function normalizeGitPath(rawFile) {
  if (typeof rawFile !== 'string') {
    throw new TypeError('Changed file paths must be strings.')
  }

  const file = rawFile.trim().replaceAll('\\', '/').replace(/^\.\//u, '')
  if (!file) return ''
  if (file.includes('\0') || file.startsWith('/') || /^[A-Za-z]:\//u.test(file)) {
    throw new Error(`Unsafe Git path: ${JSON.stringify(rawFile)}`)
  }

  const segments = file.split('/')
  if (segments.some((segment) => segment === '..')) {
    throw new Error(`Unsafe Git path: ${JSON.stringify(rawFile)}`)
  }

  return file
}

function matchesPrefix(file, prefixes) {
  return prefixes.some((prefix) => file.startsWith(prefix))
}

function isTestOnlyPath(file) {
  return (
    /(^|\/)(__tests__|fixtures?)(\/|$)/u.test(file)
    || /\.(?:test|spec)\.[^/]+$/u.test(file)
    || file.endsWith('.snap')
  )
}

function classifyFile(file) {
  // ICO의 파일 해시가 공통 head에 실린다. 보관 HTML과 실제 아이콘 URL을 함께 갱신한다.
  if (file === 'sw/web/src/app/favicon.ico') return ['favicons', 'cached-html']
  if (file === 'sw/web/public/icons/favicon-rounded.png') return ['favicons']
  // 홈 전용 연결도·책장·검색 갤러리는 / 및 /en에서만 소비한다.
  if (file.startsWith('sw/web/src/components/features/home/introduction/')) return []
  // myth 폴더의 나머지 부품과 달리 RecentHistoryRail을 통해 공통 레이아웃에도 실린다.
  if (file === 'sw/web/src/components/features/user/explore/myth/MythTitleImage.tsx') return ['cached-html']
  // 같은 이미지·fetch 헬퍼의 실제 소비자는 보관 HTML과 SEO 이미지 양쪽에 있다.
  if (file === 'sw/web/src/lib/rawFetch.ts') return ['cached-html', 'seo']
  if (file === 'sw/web/src/components/ui/CelebImage.tsx') return ['cached-html']
  // 명부·순위·게임·실험실 및 공개 메타 API 전용 소비자.
  if ([
    'sw/web/src/actions/game/wander.ts',
    'sw/web/src/lib/game/wander/nationality.ts',
    'sw/web/src/components/features/rest/SuikodenSlot.tsx',
    'sw/web/src/components/lab/LabLayoutFrame.tsx',
    'sw/web/src/actions/home/getCelebsByProfession.ts',
    'sw/web/src/actions/home/getTopByContentType.ts',
    'sw/web/src/actions/home/getTopByContentTypeFull.ts',
    'sw/web/src/app/[locale]/(main)/explore/figures/filterParams.ts',
    'sw/web/src/app/[locale]/(main)/explore/figures/sections.tsx',
    'sw/web/src/components/features/home/CelebCarousel.tsx',
    'sw/web/src/components/features/home/useCelebFilters.ts',
    // 상세 조건 선택과 목록 조회의 소비자는 캐시하지 않는 인물 탐색뿐이다.
    'sw/web/src/components/features/home/useCelebDetailConditions.ts',
    'sw/web/src/components/features/home/useCelebDetailDraft.ts',
    'sw/web/src/components/features/user/explore/sections/CelebsSection.tsx',
    'sw/web/src/lib/celeb/listingMultiFilters.ts',
    // 탐색 목록의 기본값·브라우저 저장은 위 명부에서만 소비한다.
    'sw/web/src/components/features/home/useExplorePreferences.ts',
    'sw/web/src/constants/exploreFilters.ts',
    'sw/web/src/lib/explorePreferences.ts',
    'sw/web/src/components/features/home/useCelebListingRequest.ts',
    'sw/web/src/lib/boundedJsonCache.ts',
    'sw/web/src/lib/latestRequest.ts',
    'sw/web/src/lib/listingQueryBudget.ts',
    'sw/web/src/lib/listingRequest.ts',
    'sw/web/src/lib/publicMetadata.ts',
  ].includes(file)) return []
  if (
    !file
    || isTestOnlyPath(file)
    || NON_RUNTIME_WEB_ROOT_FILES.has(file)
    || matchesPrefix(file, NON_RUNTIME_PREFIXES)
  ) {
    return []
  }

  if (NON_HTML_RUNTIME_FILES.has(file) || matchesPrefix(file, NON_HTML_RUNTIME_PREFIXES)) {
    return []
  }

  if (ROOT_WEB_BUILD_FILES.has(file) || WEB_CONFIG_FILES.has(file)) {
    return ['cached-html']
  }

  if (SEO_FILES.has(file) || matchesPrefix(file, SEO_PREFIXES)) {
    return ['seo']
  }

  // 이 둘은 HTML 안의 canonical·이미지 URL과 SEO 응답 양쪽에 영향을 줄 수 있다.
  if (file === 'sw/web/src/lib/seo.ts' || file === 'sw/web/src/lib/seoImage.ts' || file === 'packages/shared/src/constants/site-brand.ts') {
    return ['cached-html', 'seo']
  }

  if (CACHED_HTML_AND_SEO_FILES.has(file)) {
    return ['cached-html', 'seo']
  }

  // 구체적인 전용 컴포넌트를 shared/feature 전역 규칙보다 먼저 판정한다.
  if (CELEB_FILES.has(file) || matchesPrefix(file, CELEB_PREFIXES)) {
    return ['celeb']
  }

  if (CONTENT_FILES.has(file) || matchesPrefix(file, CONTENT_PREFIXES)) {
    return ['content']
  }

  if (CELEB_AND_CONTENT_FILES.has(file)) {
    return ['celeb', 'content']
  }

  if (
    CACHED_HTML_FILES.has(file)
    || matchesPrefix(file, CACHED_ROUTE_PREFIXES)
    || matchesPrefix(file, CACHED_HTML_PREFIXES)
  ) {
    return ['cached-html']
  }

  // 신규 장르 배너의 로컬 원본은 런타임에서 읽지 않는다. contentBannerAssets가
  // 해시를 포함한 R2 주소만 반환하고 로컬 fallback도 없으므로 퍼지가 필요 없다.
  if (/^sw\/web\/public\/images\/content\/banners\/(?:acoustic|animation|cinema|classical|documentary|electronic|fantasy|game|historical|horror|jazz|live|music|racing|romance|science-fiction|sports|strategy|suspense)-(?:pc|mb)\.webp$/u.test(file)) {
    return []
  }

  // Known work-detail artwork has its own asset prefix; never pretend HTML purging refreshes images.
  if (/^sw\/web\/public\/images\/content\/banners\/(?:ancient-archive|chinese-classics|contemporary|early-modern|library|western-classics)-(?:pc|mb)\.webp$/u.test(file)) {
    return ['content-banners']
  }

  // 기관 로고는 해시가 붙은 R2 주소(curators.logo_url)만 쓴다. 26.11.16 로컬 로고 폴더를 지웠고 소비자가 없다.
  if (file.startsWith('sw/web/public/images/curated/')) return []

  // 두 경로의 실제 소비자는 탐색 메뉴와 직업별 도서의 도해다. 자산 캐시를 따로 비운다.
  if (file.startsWith('sw/web/public/images/explore/quicknav/')
    || file.startsWith('sw/web/public/images/library/professions/')) {
    return ['explore-art']
  }

  if (file.startsWith('sw/web/public/images/game/suikoden/')) return ['cheondo-art']

  // 공개 자산은 HTML 스코프로 갱신할 수 없다. 같은 URL을 덮어썼는지는 경로만으로
  // 알 수 없으므로 이 갈래만 닫아 두고 사람이 판단하게 한다.
  if (file.startsWith('sw/web/public/images/mascots/')) return ['mascots']
  // Cloudflare가 같은 주소를 4시간 보관한다. HTML과 별개로 파일 하나만 갱신한다.
  if (file === 'sw/web/public/sw.js') return ['service-worker']
  if (file.startsWith('sw/web/public/')) {
    throw new Error(`Unclassified public asset path: ${file}`)
  }

  // 미분류 경로는 실제 소비자를 조사해 규칙을 추가한다. 자동 광역 퍼지는 하지 않는다.
  if (file.startsWith('sw/web/')) {
    throw new Error(`Unclassified web runtime path: ${file}`)
  }

  return []
}

function unique(items) {
  return [...new Set(items)]
}

export function createCloudflarePurgePlan(rawScopes) {
  if (!Array.isArray(rawScopes)) {
    throw new TypeError('Purge scopes must be an array.')
  }

  const requestedScopes = unique(rawScopes)
  for (const scope of requestedScopes) {
    if (!CLOUDFLARE_PURGE_SCOPES.includes(scope)) {
      throw new Error(`Unknown Cloudflare purge scope: ${scope}`)
    }
    if (scope === 'emergency-zone') {
      throw new Error('emergency-zone is manual-only and cannot be inferred from changed files.')
    }
  }

  const meaningfulScopes = requestedScopes.filter((scope) => scope !== 'none')
  let scopes = meaningfulScopes.length ? meaningfulScopes : ['none']

  // cached-html은 두 상세 경로군을 이미 포함한다. SEO는 독립으로 남겨 전역 UI 변경이
  // 변경 없는 SEO 응답까지 버리지 않게 한다.
  if (scopes.includes('cached-html')) {
    scopes = scopes.filter((scope) => scope !== 'celeb' && scope !== 'content')
  }

  scopes = CLOUDFLARE_PURGE_SCOPES.filter((scope) => scopes.includes(scope))
  const prefixes = unique(scopes.flatMap((scope) => SCOPE_TARGETS[scope]?.prefixes ?? []))
  const files = unique(scopes.flatMap((scope) => SCOPE_TARGETS[scope]?.files ?? []))

  return {
    scopes,
    prefixes,
    files,
    emergencyZone: false,
  }
}

export function classifyCloudflarePurgeImpact(changedFiles) {
  if (!Array.isArray(changedFiles)) {
    throw new TypeError('Changed files must be an array.')
  }

  const scopes = []
  for (const rawFile of changedFiles) {
    const file = normalizeGitPath(rawFile)
    scopes.push(...classifyFile(file))
  }
  return createCloudflarePurgePlan(scopes)
}

export function createManualCloudflarePurgePlan(scope, confirmation = '') {
  if (!CLOUDFLARE_PURGE_SCOPES.includes(scope)) {
    throw new Error(`Unknown Cloudflare purge scope: ${scope}`)
  }

  if (scope === 'emergency-zone') {
    if (confirmation !== CLOUDFLARE_EMERGENCY_CONFIRMATION) {
      throw new Error(
        `emergency-zone requires the exact confirmation ${CLOUDFLARE_EMERGENCY_CONFIRMATION}`,
      )
    }

    return {
      scopes: ['emergency-zone'],
      prefixes: [],
      files: [],
      emergencyZone: true,
    }
  }

  return createCloudflarePurgePlan([scope])
}

function argumentValue(name) {
  const index = process.argv.indexOf(name)
  return index === -1 ? undefined : process.argv[index + 1]
}

function runCli() {
  const manualScope = argumentValue('--scope')
  const filesPath = argumentValue('--files-z')
  const modes = [manualScope, filesPath].filter(Boolean)

  if (modes.length !== 1) {
    throw new Error('Select exactly one classifier mode.')
  }

  if (manualScope) {
    const plan = createManualCloudflarePurgePlan(
      manualScope,
      argumentValue('--confirmation') ?? '',
    )
    process.stdout.write(`${JSON.stringify(plan)}\n`)
    return
  }

  if (filesPath) {
    const changedFiles = readFileSync(filesPath, 'utf8').split('\0').filter(Boolean)
    const plan = classifyCloudflarePurgeImpact(changedFiles)
    process.stdout.write(`${JSON.stringify(plan)}\n`)
  }
}

const invokedPath = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : ''
if (import.meta.url === invokedPath) {
  try {
    runCli()
  } catch (error) {
    console.error(`[cf-purge-impact] ${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 1
  }
}

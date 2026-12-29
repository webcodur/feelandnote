import createIntlMiddleware from 'next-intl/middleware';
import { NextResponse, type NextRequest } from 'next/server';
import { routing } from '@/i18n/routing';
import { entryLocale, isLocaleCrawler, LOCALE_PREFERENCE_COOKIE, LOCALE_PREFERENCE_MAX_AGE } from '@/i18n/entryLocale';
import {
  canUseMaintenancePreview,
  MAINTENANCE_PREVIEW_COOKIE,
  MAINTENANCE_PREVIEW_PARAM,
} from '@/lib/maintenance';
import { updateSession } from '@/lib/db/middleware';
import { isBlockedCrawler } from '@/lib/blocked-crawlers';
import { isProfileId } from '@/lib/url';
import { retiredFactionHref } from '@/lib/retired-factions';

const intlMiddleware = createIntlMiddleware(routing);

// 인증이 필요한 경로
const protectedPaths: string[] = [];

// 인증된 사용자가 접근하면 안 되는 경로
const authPaths = ['/login', '/signup'];

// 미들웨어를 건너뛸 SEO/메타데이터 경로
const SEO_PATHS = ['/sitemap.xml', '/robots.txt', '/feed.xml', '/opengraph-image']
const SEO_PATH_PREFIXES = ['/seo-image/', '/sitemaps/']

// 미들웨어를 건너뛸 PWA 정적 파일
// 아래 matcher는 .png·.webmanifest 등 확장자만 제외하고 .js·.html은 제외하지 않는다.
// 그대로 두면 next-intl이 /ko/sw.js 로 재작성해 404가 되고 서비스 워커 등록이 실패한다.
const PWA_PATHS = ['/sw.js', '/offline.html']
const MAINTENANCE_PATH_PREFIX = '/maintenance/'

// 이름 정정이나 중복 통합 전의 인물 주소를 현행 정규 프로필로 연결한다.
// 308을 보내 검색엔진의 실패 URL과 신호를 합친다.
const LEGACY_CELEB_SLUG_REDIRECTS: Record<string, string> = {
  'andré-gide': 'andre-gide',
  'camilo-josé-cela': 'camilo-jose-cela',
  'françois-pinault': 'francois-pinault',
  'herta-müller': 'herta-muller',
  'josé-mourinho': 'jose-mourinho',
  'tobias-lütke': 'tobias-lutke',
  // 과거 조 샐다나 프로필의 영문 이름이 잘못 들어가 만들어진 주소다.
  'joe-tsai': 'zoe-saldana',
  // 26.09.28 영문 이름 정정으로 바뀐 주소다(활동명 RM, 가운데 이름 Kumara).
  'kim-namjoon': 'rm',
  'anura-kurankan-dissanayake': 'anura-kumara-dissanayake',
  // 26.09.28 같은 사람의 중복 프로필을 하나로 합쳤다(히로히토 → 쇼와 천황).
  'emperor-hirohito': 'emperor-showa',
  'electra': 'electra-of-mycenae',
  'sarpedon': 'sarpedon-of-lycia',
  'philip-henry-stanhope,-4th-earl-stanhope': 'philip-henry-stanhope',
  'daron-acemoglu': 'daron-acemoğlu',
  'park-in-hwan': 'park-jin-hwan',
  'king-ijinasi': 'ijinasi',
  'emperor-ojin': 'ojin',
  'empress-jingu': 'jingu',
  'emperor-sujin': 'sujin',
  'prince-vijaya': 'vijaya',
}

export async function middleware(request: NextRequest) {
  const { pathname: rawPathname } = request.nextUrl

  // robots.txt로 금지한 학습·대량 수집 크롤러는 Cloudflare WAF(1차) 뒤에서 한 번 더 끊는다.
  // 통과시키면 3 GB VM이 상세 페이지를 한 장씩 ISR 생성하고 SEO 이미지까지 만들게 된다.
  if (isBlockedCrawler(request.headers.get('user-agent'))) {
    return new NextResponse(null, { status: 403 })
  }

  const retiredFaction = retiredFactionHref(rawPathname, request.nextUrl.searchParams)
  if (retiredFaction) {
    const response = NextResponse.redirect(new URL(retiredFaction, request.url), 308)
    const explicitLocale = /^\/(ko|en)\//.exec(rawPathname)?.[1]
    if (explicitLocale) {
      response.cookies.set(LOCALE_PREFERENCE_COOKIE, explicitLocale, {
        path: '/', maxAge: LOCALE_PREFERENCE_MAX_AGE, sameSite: 'lax', secure: request.nextUrl.protocol === 'https:',
      })
      response.headers.set('Cache-Control', 'private, no-store')
    }
    return response
  }

  // 0) 검색엔진에 남은 옛 인물 주소를 현행 정규 주소로 영구 통합한다.
  const legacyCelebMatch = rawPathname.match(/^\/(en\/)?celeb\/([^/]+)\/?$/)
  if (legacyCelebMatch) {
    let requestedSlug = legacyCelebMatch[2]
    try {
      requestedSlug = decodeURIComponent(requestedSlug)
    } catch {
      // 잘못 인코딩된 경로는 기존 라우팅이 정상적으로 404를 판단하게 둔다.
    }

    const canonicalSlug = LEGACY_CELEB_SLUG_REDIRECTS[requestedSlug.toLowerCase()]
    if (canonicalSlug) {
      const url = request.nextUrl.clone()
      url.pathname = `/${legacyCelebMatch[1] ?? ''}celeb/${canonicalSlug}`
      return NextResponse.redirect(url, 308)
    }
  }

  // 0-1) 옛 신화 바로가기(/explore/myth?myth=<slug>)는 신화마다의 주소로 영구 이동한다(26.09.29).
  //      그룹 선택(?group=) 같은 나머지 조건은 그대로 싣는다. 없는 slug는 새 주소에서 404로 판단된다.
  const legacyMythMatch = rawPathname.match(/^\/(?:(ko|en)\/)?explore\/myth\/?$/)
  const legacyMythSlug = legacyMythMatch ? request.nextUrl.searchParams.get('myth')?.trim() : null
  if (legacyMythMatch && legacyMythSlug) {
    const url = request.nextUrl.clone()
    url.pathname = `/${legacyMythMatch[1] ? `${legacyMythMatch[1]}/` : ''}explore/myth/${encodeURIComponent(legacyMythSlug)}`
    url.searchParams.delete('myth')
    return NextResponse.redirect(url, 308)
  }

  // 1) 로컬 개발 환경에서만 점검 화면의 진입·종료를 시험한다.
  if (canUseMaintenancePreview()) {
    const previewControl = request.nextUrl.searchParams.get(MAINTENANCE_PREVIEW_PARAM)

    if (previewControl === '0') {
      const url = request.nextUrl.clone()
      url.searchParams.delete(MAINTENANCE_PREVIEW_PARAM)
      const response = NextResponse.redirect(url, 307)
      response.cookies.delete(MAINTENANCE_PREVIEW_COOKIE)
      return response
    }

    const previewActive = previewControl === '1'
      || request.cookies.get(MAINTENANCE_PREVIEW_COOKIE)?.value === '1'

    if (previewActive && !rawPathname.startsWith(MAINTENANCE_PATH_PREFIX)) {
      const locale = rawPathname === '/en' || rawPathname.startsWith('/en/') ? 'en' : 'ko'
      const previewEndsAt = request.nextUrl.searchParams.get('endsAt')
      const url = request.nextUrl.clone()
      url.pathname = `${MAINTENANCE_PATH_PREFIX}${locale}`
      url.search = ''
      url.searchParams.set('preview', '1')
      if (previewEndsAt) url.searchParams.set('endsAt', previewEndsAt)

      const response = NextResponse.redirect(url, 307)
      response.cookies.set(MAINTENANCE_PREVIEW_COOKIE, '1', {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
      })
      response.headers.set('Cache-Control', 'no-store, max-age=0')
      return response
    }
  }

  // 2) 점검 안내 화면은 다시 리다이렉트하지 않는다.
  if (rawPathname.startsWith(MAINTENANCE_PATH_PREFIX)) {
    return NextResponse.next()
  }

  // 3) SEO·PWA 정적 경로는 미들웨어 스킵 (next-intl이 가로채지 않도록)
  if (
    SEO_PATHS.includes(rawPathname)
    || SEO_PATH_PREFIXES.some((prefix) => rawPathname.startsWith(prefix))
    || PWA_PATHS.includes(rawPathname)
  ) {
    return NextResponse.next()
  }

  // First entry: foreign visitors use English, while explicit URLs and chosen language win.
  if (!/^\/(ko|en)(\/|$)/.test(rawPathname) && !isLocaleCrawler(request.headers.get('user-agent'))) {
    const locale = entryLocale(request.headers.get('CF-IPCountry'), request.cookies.get(LOCALE_PREFERENCE_COOKIE)?.value,
      request.cookies.get('NEXT_LOCALE')?.value, request.headers.get('accept-language'))
    if (locale === 'en') {
      const url = request.nextUrl.clone()
      url.pathname = `/en${rawPathname === '/' ? '' : rawPathname}`
      const response = NextResponse.redirect(url, 307)
      response.headers.set('Cache-Control', 'private, no-store')
      response.headers.set('Vary', 'CF-IPCountry, Cookie, Accept-Language')
      return response
    }
  }

  // UUID 이동 응답을 인물 본문의 ISR에서 분리한다. 첫 ISR 생성은 Location을 중복할 수 있다.
  const celebIdMatch = rawPathname.match(/^\/(?:(ko|en)\/)?celeb\/([^/]+)\/?$/)
  if (celebIdMatch && isProfileId(celebIdMatch[2])) {
    const url = request.nextUrl.clone()
    url.pathname = `/${celebIdMatch[1] ?? routing.defaultLocale}/celeb/id/${celebIdMatch[2]}`
    return NextResponse.rewrite(url)
  }

  // 4) next-intl locale 처리
  const intlResponse = intlMiddleware(request);
  if (/^\/ko(\/|$)/.test(rawPathname)) {
    intlResponse.cookies.set(LOCALE_PREFERENCE_COOKIE, 'ko', { path: '/', maxAge: LOCALE_PREFERENCE_MAX_AGE, sameSite: 'lax', secure: request.nextUrl.protocol === 'https:' })
    intlResponse.headers.set('Cache-Control', 'private, no-store')
  }

  // 5) Auth 세션 갱신. 익명 크롤러/방문자는 인증 쿠키가 없으므로
  // auth.getUser() 왕복을 만들지 않는다. 로그인 쿠키가 있을 때만 기존 갱신을 수행한다.
  const hasDatabaseAuthCookie = request.cookies.getAll().some(({ name }) =>
    name.startsWith('sb-') && name.includes('-auth-token')
  );
  let user: Awaited<ReturnType<typeof updateSession>>['user'] = null;

  if (hasDatabaseAuthCookie) {
    const session = await updateSession(request);
    user = session.user;

    // Auth가 갱신한 쿠키를 intl response에 복사
    session.dbResponse.cookies.getAll().forEach((cookie) => {
      intlResponse.cookies.set(cookie.name, cookie.value, {
        path: cookie.path,
        domain: cookie.domain,
        maxAge: cookie.maxAge,
        httpOnly: cookie.httpOnly,
        secure: cookie.secure,
        sameSite: cookie.sameSite as 'lax' | 'strict' | 'none' | undefined,
      });
    });
  }

  // 6) Auth redirect — locale prefix 제거 후 경로 비교
  const pathname = request.nextUrl.pathname;
  const strippedPath = pathname.replace(/^\/(ko|en)/, '') || '/';
  const localePrefix = /^\/en(\/|$)/.test(pathname) ? '/en' : '';

  // 보호된 경로에 비인증 사용자 접근 시
  if (protectedPaths.some((path) => strippedPath.startsWith(path))) {
    if (!user) {
      const url = request.nextUrl.clone();
      url.pathname = `${localePrefix}/login`;
      url.search = '';
      url.searchParams.set('redirect', strippedPath + request.nextUrl.search);
      return NextResponse.redirect(url);
    }
  }

  // 인증 경로에 인증된 사용자 접근 시
  if (authPaths.some((path) => strippedPath.startsWith(path))) {
    if (user) {
      const url = request.nextUrl.clone();
      url.pathname = `${localePrefix}/${user.id}/reading`;
      url.search = '';
      return NextResponse.redirect(url);
    }
  }

  return intlResponse;
}

export const config = {
  // 공유 디스크 캐시 핸들러를 쓰므로 Node 런타임에서 실행한다.
  runtime: 'nodejs',
  matcher: [
    /*
     * 다음으로 시작하는 경로를 제외한 모든 요청:
     * - _next/static, _next/image (빌드 에셋)
     * - favicon.ico
     * - assets/, fonts/ (게임 오디오·글꼴 등 정적 에셋)
     * - seo-image/, sitemaps/, opengraph-image (locale·세션 처리가 없는 SEO 응답)
     * - 미디어/폰트/데이터 확장자 (svg, png, mp3, woff2, json 등)
     * - auth/callback (OAuth 콜백)
     * - api/ (API 라우트)
     */
    '/((?!_next/static|_next/image|favicon.ico|auth/callback|api/|assets/|fonts/|seo-image/|sitemaps/|opengraph-image|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mp3|mp4|ogg|wav|woff2?|ttf|eot|ico|json|xml|txt|webmanifest|glb|gltf|bin)$).*)'
  ]
};

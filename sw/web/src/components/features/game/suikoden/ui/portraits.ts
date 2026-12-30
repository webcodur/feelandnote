/*
  천도 v2 — 초상 그림 고르기와 미리 받기.
  작은 판은 3KB 안팎이라 먼저 깔고, 큰 판은 자리가 정말 클 때만 받는다.
*/
import { PAINTED_DIR } from '@/lib/game/suikoden/constants'
import { CELEB_AVATAR_MEDIUM, CELEB_AVATAR_SMALL, celebAvatarMediumUrl, celebAvatarSmallUrl } from '@feelandnote/shared/constants/celeb-avatar-small'

export type PortraitTier = 'small' | 'medium' | 'original'

/** 저장 크기보다 이만큼 크게 그리는 것까지는 눈에 띄지 않는다고 보고 작은 판을 쓴다 */
const STRETCH = 1.25
/** 화면이 이보다 촘촘해도 그림은 두 배까지만 맞춘다 */
const MAX_DENSITY = 2

export function portraitTier(px: number): PortraitTier {
  const need = px * Math.min(MAX_DENSITY, window.devicePixelRatio || 1)
  if (need <= CELEB_AVATAR_SMALL.sizePx * STRETCH) return 'small'
  return need <= CELEB_AVATAR_MEDIUM.sizePx * STRETCH ? 'medium' : 'original'
}

export function portraitSrc(url: string, tier: PortraitTier): string {
  if (url.startsWith(PAINTED_DIR)) return tier === 'small' ? url.replace(PAINTED_DIR, `${PAINTED_DIR}s/`) : url
  if (tier === 'small') return celebAvatarSmallUrl(url) ?? url
  if (tier === 'medium') return celebAvatarMediumUrl(url) ?? url
  return url
}

const asked = new Set<string>()

/** 곧 나올 얼굴의 작은 판을 화면이 쉬는 사이에 받아 둔다 */
export function preloadPortraits(urls: (string | null)[]): void {
  const run = () => {
    for (const url of urls) {
      if (!url || asked.has(url)) continue
      asked.add(url)
      const image = new Image()
      image.fetchPriority = 'low'
      image.src = portraitSrc(url, 'small')
    }
  }
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 1000 })
  else setTimeout(run, 200)
}

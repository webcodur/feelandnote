import { SITE_URL } from '@feelandnote/shared/constants/site-brand'

const INDEXNOW_KEY = '4f3c45379c68dc5a57ad8927e92dda93'
const HOST = new URL(SITE_URL).hostname
const REQUEST_TIMEOUT_MS = 5000

/**
 * IndexNow API로 URL 색인 요청 (네이버, Bing 등 지원)
 * 셀럽 등록/수정 등 콘텐츠 변경 시 호출한다. 접수 여부를 돌려준다.
 */
export async function notifyIndexNow(paths: string[]): Promise<boolean> {
  if (!paths.length) return true

  const urlList = paths.map((p) => `${SITE_URL}${p}`)

  try {
    const response = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      body: JSON.stringify({
        host: HOST,
        key: INDEXNOW_KEY,
        keyLocation: `${SITE_URL}/${INDEXNOW_KEY}.txt`,
        urlList,
      }),
    })
    if (!response.ok) {
      console.warn('[IndexNow] 변경 통지 거부:', response.status, 'URL 수:', urlList.length)
    }
    return response.ok
  } catch {
    // 통지 실패로 이미 저장한 인물 정보를 실패 처리하지 않는다.
    console.warn('[IndexNow] 변경 통지 실패. URL 수:', urlList.length)
    return false
  }
}

/**
 * 인물 통지 주소는 한국어만이다. IndexNow는 접수 주소를 네이버를 포함한 참여 엔진에 공유하므로
 * 영문 주소를 넣으면 네이버에도 간다.
 */
export function celebIndexNowPath(slug: string) {
  // 사이트맵·canonical과 같은 인코딩이다.
  return `/celeb/${encodeURIComponent(slug)}`
}

/** 로컬 백오피스가 운영 DB의 공개 인물을 바꾸면 정식 주소를 통지한다. */
export async function notifyCelebIndexNow(slug: string) {
  await notifyIndexNow([celebIndexNowPath(slug)])
}

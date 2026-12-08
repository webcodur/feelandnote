// 통합 외부 API 검색 모듈

import type { KakaoBookSearchResult } from './kakao-books'
import type { Yes24BookSearchResult } from './yes24-books'
import { searchKoBooks } from './book-search'
import type { GoogleBookSearchResult } from './google-books'
import { searchVideo, type VideoSearchResult } from './tmdb'
import { searchGames, type GameSearchResult } from './igdb'
import { searchMusic, type MusicSearchResult } from './itunes-music'
import type { ContentType, SearchResponse } from './types'

// 통합 도서 검색 결과 타입 (카카오 + Google Books)
export type UnifiedBookSearchResult = KakaoBookSearchResult | Yes24BookSearchResult | GoogleBookSearchResult

// 통합 검색 결과 타입
export type ExternalSearchResult =
  | KakaoBookSearchResult
  | Yes24BookSearchResult
  | GoogleBookSearchResult
  | VideoSearchResult
  | GameSearchResult
  | MusicSearchResult

// 도서 검색 — 한국어판 공급처는 book-search-language.ts의 koBookSource()가 정한다(카카오 종료 뒤 YES24).
// Google Books는 일일 한도 1,000건이라 폴백으로도 쓰지 않는다(docs/project/platform/platform-05-external-services.md).
async function searchKoBookCatalog(query: string, page: number): Promise<SearchResponse<ExternalSearchResult>> {
  return searchKoBooks(query, page)
}

// 콘텐츠 타입별 검색 함수 매핑
const searchFunctions: Record<ContentType, (query: string, page?: number) => Promise<SearchResponse<ExternalSearchResult>>> = {
  BOOK: (query, page = 1) => searchKoBookCatalog(query, page),
  VIDEO: async (query, page = 1) => {
    const result = await searchVideo(query, page)
    return {
      items: result.items,
      total: result.total,
      hasMore: result.hasMore,
    }
  },
  GAME: async (query, page = 1) => {
    const result = await searchGames(query, page)
    return {
      items: result.items,
      total: result.total,
      hasMore: result.hasMore,
    }
  },
  MUSIC: async (query, page = 1) => {
    const result = await searchMusic(query, page)
    return {
      items: result.items,
      total: result.total,
      hasMore: result.hasMore,
    }
  },
}

export interface SearchOptions {
  preferGoogle?: boolean // 이전 호출부 호환. BOOK 메타 검색은 항상 카카오를 사용한다.
}

// 통합 검색 함수
export async function searchExternal(
  contentType: ContentType,
  query: string,
  page: number = 1,
  _options: SearchOptions = {}
): Promise<SearchResponse<ExternalSearchResult>> {
  void _options // 이전 Google 옵션을 받아도 BOOK 신규 메타 경로는 바꾸지 않는다.
  // 도서 검색은 옵션에 따라 분기
  if (contentType === 'BOOK') {
    return searchKoBookCatalog(query, page)
  }

  const searchFn = searchFunctions[contentType]
  if (!searchFn) {
    throw new Error(`지원하지 않는 콘텐츠 타입: ${contentType}`)
  }
  return searchFn(query, page)
}

// 검색 결과를 DB 저장용 형식으로 변환
export function toContentRecord(result: ExternalSearchResult): {
  title: string
  creator: string
  cover_image_url: string | null
  external_id: string
  external_source: string
  metadata: Record<string, unknown>
} {
  return {
    title: result.title,
    creator: result.creator,
    cover_image_url: result.coverImageUrl,
    external_id: result.externalId,
    external_source: result.externalSource,
    metadata: result.metadata,
  }
}

// Re-export types for convenience
export type { ContentType, SearchResponse } from './types'
export type { KakaoBookSearchResult } from './kakao-books'
export type { Yes24BookSearchResult } from './yes24-books'
export type { GoogleBookSearchResult } from './google-books'
export type { VideoSearchResult, VideoSubtype, VideoEnLocale } from './tmdb'
export { getVideoEnLocale } from './tmdb'
export type { GameSearchResult } from './igdb'
export type { MusicSearchResult } from './itunes-music'

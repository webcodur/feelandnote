'use client'

import { createContext, useContext, useSyncExternalStore } from 'react'
import type { ShelfCategoryOption } from '@/components/shared/ShelfCategoryTabs/ShelfCategoryTabs'

export const CELEB_SHELF_EXPLORE_KEYS = ['appeared', 'authored', 'faction', 'profession'] as const
export type CelebShelfExploreKey = typeof CELEB_SHELF_EXPLORE_KEYS[number]

/** 책장 모듈이 받은 인물 탐색 분류의 책 수. null은 아직 받지 않은 분류다. */
export interface CelebShelfExploreState {
  counts: Record<CelebShelfExploreKey, number | null>
  choices: ShelfCategoryOption[]
}

export interface CelebShelfControl {
  category: string
  /** 서버가 그린 분류. 주소 조건을 읽기 전의 값이다. */
  initialCategory: string
  choice?: string
  select: (key: string) => void
  selectChoice: (key: string) => void
  reportExplore: (state: CelebShelfExploreState) => void
}

export const CelebShelfContext = createContext<CelebShelfControl | null>(null)

const subscribeNothing = () => () => {}

/** 인물 상세의 통합 책장 안에서만 값이 있다. 그 밖의 화면은 각 모듈이 자체 선택기를 쓴다. */
export function useCelebShelfControl(): CelebShelfControl | null {
  const control = useContext(CelebShelfContext)
  // 책장 내용은 선택기보다 늦게 이어 붙는다. 그사이 주소 조건으로 분류가 바뀌면 서버 HTML과 어긋나므로,
  // 이어 붙는 첫 렌더만 서버와 같은 분류로 그리고 곧바로 고른 분류로 바꾼다.
  const hydrated = useSyncExternalStore(subscribeNothing, () => true, () => false)
  return control && !hydrated ? { ...control, category: control.initialCategory, choice: undefined } : control
}

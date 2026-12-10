import { BookOpen, Briefcase, Film, Gamepad2, Hash, Music, Pencil, Telescope, UserRound, createLucideIcon, type LucideIcon } from 'lucide-react'

/** 조명 아래 단상에 선 인물. lucide의 Theater(커튼)는 작은 크기에서 무대로 읽히지 않아 직접 그린다. */
const Stage = createLucideIcon('stage', [
  ['path', { d: 'M2 17h20v4H2z', key: 'floor' }],
  ['circle', { cx: '12', cy: '8', r: '2', key: 'head' }],
  ['path', { d: 'M9 17v-2a3 3 0 0 1 6 0v2', key: 'body' }],
  ['path', { d: 'M3 3l3 5', key: 'light-left' }],
  ['path', { d: 'M21 3l-3 5', key: 'light-right' }],
])

/** 인물 책장 분류 아이콘. 메인과 인물 상세가 같은 그림을 쓴다. */
export const SHELF_CATEGORY_ICONS = {
  direct: UserRound, explore: Telescope,
  BOOK: BookOpen, VIDEO: Film, MUSIC: Music, GAME: Gamepad2,
  appeared: Stage, authored: Pencil, profession: Briefcase, theme: Hash,
} satisfies Record<string, LucideIcon>

'use server'

import { getBookIntroductionEntry } from '@/actions/contents/fetchBookMetadata'
import { getFigureBooksForCeleb, type FigureBookContent } from './getFigureBooks'
import { pickDisplayFigureBooks } from '@/lib/celeb/authoredBooks'

export async function getFigureBookPresentationsForCeleb(
  celebId: string,
  locale: string = 'ko',
  initial = false,
): Promise<FigureBookContent[]> {
  const sources = pickDisplayFigureBooks(await getFigureBooksForCeleb(celebId, locale, true))
  if (initial) return sources
  // 화면에 보일 첫 작품의 첫 판본만 서버에서 준비한다 — 절판·번역본 없음 표식 작품은 「연관 작품」에 세우지 않는다.
  // 나머지는 선택할 때 같은 ISBN 캐시를 읽는다.
  const first = sources.find((source) => source.relationType !== 'authored' && source.editions.length && !source.titleBadge)
  const edition = first?.editions[0]
  if (!first || !edition?.bookIntroduction) return sources
  try {
    const { isbn, source, sourceUrl } = edition.bookIntroduction
    const resolved = await getBookIntroductionEntry(isbn, locale, source, sourceUrl)
    return sources.map((source) => source.id !== first.id ? source : {
      ...source,
      editions: source.editions.map((item) => item.id !== edition.id ? item : {
        ...item,
        description: resolved?.description ?? null,
        ...(resolved ? { introductionAttribution: resolved.attribution } : {}),
      }),
    })
  } catch (error) {
    console.error('[getFigureBookPresentationsForCeleb]', edition.isbn, error)
    return sources
  }
}

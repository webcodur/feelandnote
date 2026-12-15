import type { FigureBookContent } from '@/actions/figure-books/getFigureBooks'
import { sortByEditionAvailability } from '@/lib/books/bookShelf'

/**
 * 인물 도서를 관계 유형으로 가른다. 등장(appearance)·창작(authored).
 * 창작은 DB 값이다. 예전에는 책의 저자 표기와 인물 이름을 글자로 비교했는데 푸시킨/푸쉬킨 같은 표기 변형마다 어긋나
 * 관계 유형 authored로 옮겼다(마이그레이션 20260907010000).
 */
export function partitionFigureBooks(books: FigureBookContent[]): {
  appearanceBooks: FigureBookContent[]
  authoredBooks: FigureBookContent[]
} {
  const appearanceBooks: FigureBookContent[] = []
  const authoredBooks: FigureBookContent[] = []
  for (const book of books) {
    if (book.relationType === 'appearance') appearanceBooks.push(book)
    else if (book.relationType === 'authored') authoredBooks.push(book)
    else throw new Error('지원하지 않는 인물 도서 관계 유형입니다: ' + book.relationType)
  }
  return { appearanceBooks, authoredBooks }
}

/**
 * 「참고도서」 구획의 작품 목록은 리뷰와 동일한 미번역·절판 판정(SSoT)을 따른다.
 * 확인된 요청 언어 판본이 있는 책을 앞에 세우고, 미번역·절판 도서도 배지와 함께 뒤에 노출한다.
 * 데이터 오류로 판본이 모두 차단돼 판본도 배지도 없는 항목만 제외한다.
 */
export function pickDisplayFigureBooks<T extends Pick<FigureBookContent, 'titleBadge' | 'editions'>>(
  books: readonly T[],
): T[] {
  return sortByEditionAvailability(books.filter((book) => book.editions.length > 0 || book.titleBadge != null))
}

// 인물 상세와 신화·팩션 모달의 작품 분류·노출 기준을 함께 쥔다.
export function getDisplayFigureBookGroups(books: FigureBookContent[]) {
  const { appearanceBooks, authoredBooks } = partitionFigureBooks(books)
  return {
    appeared: pickDisplayFigureBooks(appearanceBooks),
    authored: pickDisplayFigureBooks(authoredBooks),
  }
}

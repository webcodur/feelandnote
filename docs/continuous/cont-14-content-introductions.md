# 작품 소개 보완

서비스에 노출되는 책에 소개가 없는 행을 채운다. 규칙과 명령은 [도서 소개 보완](../project/celeb/celeb-02-08-book-introduction-repair.md)이 쥔다. 새 책이 계속 등록되므로 대상은 매번 `pnpm contents:book-introductions`로 다시 센다.

## 1. 현재 도달점

최근 `pnpm contents:book-introductions` 집계에서 출력되는 결손(소개 없음)은 총 2,495행(1,988작품)이다 — 한국어 1,235행(판본 122 · 카드 1,113), 영어 1,260행(판본 199 · 카드 1,061).

- 가용 출처(YES24 · 카카오 · 정보나루 · OpenLibrary · Google Books · 위키백과)와 교차 언어 번역(`en→ko` · `ko→en`)으로 채울 수 있는 물량은 대부분 반영했다.
- 남은 한국어 결손 1,235행은 ISBN 없는 절판 도서(`ko_oop` ~276건), 외부 제공자 무원문 미번역 도서(`ko_untranslated` ~826건), 목차·서지·보류 상태인 확정 판본(`ko_confirmed` ~133건)으로 구성된다.
- 남은 영어 결손 1,260행은 제공자 무원문 확정·절판 도서(`en_confirmed` ~326건 · `en_oop` ~276건)와 무원문·비소개 보류 미번역 도서(`en_untranslated` ~658건)로 구성된다.
- 영어 카드에 한국·프랑스·대만·스페인·독일 판본 ISBN이 붙은 행(Discipline and Punish, Organon, The HP Way, The Kite Runner, Nova Express 등)은 판본 범위부터 정리한다.
- 타 언어 `figure_book_editions`가 있는 미번역 카드는 `content_locales.description`에 번역 소개가 저장돼 있어도 `getContentDetail.ts`가 타 언어 판본으로 폴백하는 경우가 있어 공개 상세 확인 경고가 뜬다.
- 『Ever Newer Shores』와 George F. Sterne의 『Secrets of the Millionaires』는 책 내용을 설명할 독립 출처를 찾지 못했다.
- 유일한·김정희 위인 동화 2건은 해당 인물을 다룬 어린이 전기라 소개를 쓰지 않는다.

## 2. 다음 착수점

1. `sw/web-bo`에서 `pnpm contents:book-introductions`로 현재 누락을 센다.
2. Google Books 무료 일일 한도가 초기화된 뒤 ISBN 없는 절판 도서(`ko_oop` · `en_oop`)를 1회 더 조회한다.
3. 남은 무출처 결손은 판본 범위 정리 → 조사 작성(`method: 'research'`) 순으로 채우고, 끝나면 위 수치를 갱신한다.

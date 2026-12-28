# 작품 소개 보완

서비스에 노출되는 책에 소개가 없는 행을 채운다. 규칙과 명령은 [도서 소개 보완](../project/celeb/celeb-02-08-book-introduction-repair.md)이 쥔다. 새 책이 계속 등록되므로 대상은 매번 `pnpm contents:book-introductions`로 다시 센다.

## 1. 현재 도달점

최근 `pnpm contents:book-introductions` 집계에서 출력되는 결손(소개 없음, 절판·미번역 표시 카드 포함)은 **0행(0작품)**이다 — 한국어 노출 47,491작품 중 0행(판본 0 · 카드 0 · 미번역 0 · 절판 0 · 선정 제외 0), 영어 노출 44,217작품 중 0행(판본 0 · 카드 0 · 미번역 0 · 절판 0 · 선정 제외 0). 해당 언어 행 자체가 없는 `missingLocaleRow`는 별도 집계한다(한국어 11,141 · 영어 13,984, 인물 연결 한국어 행 부재 4작품 포함).

- 타 언어 판본 폴백 시 요청 언어 카드의 저장 소개가 가려지던 `getContentDetail.ts` 표시 결함과 `book-introductions-lib.mjs`의 절판·미번역 제외 결함을 교정했다.
- 판본↔카드 소개 동기화, 공식 출처(YES24·다음·알라딘·정보나루·카카오·Google Books·OpenAlex·Internet Archive·WorldCat) 확인·검수, 교차 언어 번역, 1차 출처 조사 작성(`method: 'research'`), 잘린 250자 카카오 저장본의 다음(`DAUM`) 전문 전환, 비소개·복각·천줄읽기 안내문 교체를 거쳐 노출 도서 전량의 소개를 채웠다.
- 비독서 상품(악보·e오디오북·VHS/DVD·컬러링·스크래치·퍼즐·포스터북·출간 미정 ISBN 등)은 `contents.metadata.figureBook.workSelectionEvidence`(`non_reading_product`)로, 언어 불일치 판본(한국어 서가에 혼입된 외국어 원서 리더스·영어 서가에 혼입된 한국어판)은 `edition_selection_evidence`(`wrong_locale`)로 책장 노출에서 제외했다.
- 인물 연결 영문 전용(한국어 행 부재) 87작품 가운데 미번역 확정 83작품에 한국어 표시 카드를 신설하고 소개를 채웠다. 남은 4작품 중 3작품(《빵과 포도주》 `9791195963607` · 《죄수의 딜레마》 `9788987203706` · 《벌들의 비밀 생활》 `9788991643697`)은 카카오에서 실재 한국어판이 확인됐고, 1작품(《Women, Fire, and Dangerous Things》)은 별도 판본 확인 대상이다.

## 2. 다음 착수점

1. 새 책이 등록될 때마다 `sw/web-bo`에서 `pnpm contents:book-introductions`로 신규 공란을 집계하고 보완한다.
2. 인물 연결 한국어판 실재 확인 3작품(《빵과 포도주》·《죄수의 딜레마》·《벌들의 비밀 생활》)의 정식 한국어 판본 등록과 `missingLocaleRow` 표시 카드 보완 여부를 필요 시 검토한다.

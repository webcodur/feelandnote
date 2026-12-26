/** DB에는 소개 본문 대신 확인한 외부 출처를 기록한다. 브라우저·서버·스크립트가 공유하는 단일 원천(SSoT). */
export const BOOK_INTRODUCTION_SOURCES = ['KAKAO', 'DAUM', 'OPEN', 'YES24'] as const

export type BookIntroductionSource = typeof BOOK_INTRODUCTION_SOURCES[number]

export function isBookIntroductionSource(value: unknown): value is BookIntroductionSource {
  return typeof value === 'string' && (BOOK_INTRODUCTION_SOURCES as readonly string[]).includes(value)
}

/**
 * 책 내용 대신 출판·복각·인쇄 방식, 본문 발췌, 서지 규격, 무의미한 형식 문구만 담은 비소개 판별 규칙(SSoT).
 * content-search(forLocale)·web-bo(블로그 반영·교체·조사 작성)·블로그 원자료 해석이 모두 이 규칙을 공유한다.
 */
export const NON_BOOK_INTRODUCTION_RULES = [
  {
    id: 'reprint_boilerplate',
    pattern: new RegExp(
      [
        'selected by scholars as being culturally important',
        'This scarce antiquarian book is a facsimile reprint',
        'The 18th century was a wealth of knowledge',
        'reproduction of a book published before 1923',
        'reproduction of the original artefact',
        'Many of the earliest books, particularly those dating back to the 1900',
        'This Elibron Classics title is a reprint',
        'is an unchanged, high-quality reprint of the original edition',
        'About the Publisher\\s+Forgotten Books',
        'considered by academicians and scholars of great significance',
        'Voices Revived program',
        '보이시스 리바이브드',
        'The Princeton Legacy Library uses the latest print-on-demand',
        '프린스턴 레거시 라이브러리는 최신 주문형 인쇄',
        'This item is printed on demand',
        '주문형 인쇄\\(POD\\) 상품입니다',
        'See other titles by this author available from Kessinger Publishing',
        '이 도서는 퍼블릭 도메인 원문을 바탕으로 생성형 인공지능',
        '문고판 전문회사 범우사의 범우문고 시리즈',
        '재출간한 도서입니다\\.\\s*재출간으로 인한 도서 내용 변경',
        'now available as an ebook for the first time',
        '이번에 처음으로 전자책으로 출간되었',
        '학자들에 의해 문화적으로 중요한',
        '학자들로부터 문화적으로 중요',
        '학계의 인정을 받았으며.{0,40}인류 문명의 지식 기반',
        '혁명의 세기를 보존하겠다는',
        '1923년 이전에 출간된 도서의 복제본입니다',
        '원본 유물을 복제한 것으로',
        '원본 사료를 복제한 영인본입니다',
        '1900년대 및 그 이전의 초기 서적',
        'Unlike some other reproductions of classic texts',
        'This collection of literature attempts to compile many of the classic works',
        'This is a new release of the original \\d{4} edition',
        '\\d{4}년 오리지널 판본을 새롭게 복간한',
        '지식을만드는지식 천줄읽기[》\\]]\\s*는 오리지널 고전에 대한 통찰의 책읽기',
        'Cheonjul Ilkgi(?:\\s*\\([^)]{1,80}\\))?.?\\s+series\\s+(?:is|offers)\\s+(?:an\\s+)?insightful\\s+(?:book-)?readings? of original classics',
        '미니미니 키링북 형태로 재탄생',
        'pvc 커버 키링 형태로 제작되어',
        '광학 문자 인식\\(OCR\\) 기술을 사용하지 않았습니다',
        '매력적인 (?:판형|장정).{0,25}합리적인 가격으로 선보이고자 기획',
        '퍼블릭 도메인에 속합니다.{0,80}자유롭게 복제',
        'Book digitized by Google from the library of',
        'uploaded to the Internet Archive by user',
        'PUR\\s*무선제본\\s*방식을\\s*사용하여',
        '한국출판문화산업진흥원(?:\\s*KPIPA)?의.{0,30}전자책\\s*제작\\s*지원\\s*사업.{0,10}선정작',
        'The Antigonos publishing house specialises in the publication of reprints',
        'This historic book may have numerous typos and missing text',
        'Trieste Publishing has a massive catalogue of classic book titles',
        '위즈덤커넥트의\\s*AI가\\s*풀어쓴',
        '^\\s*First Published in \\d{4}\\.\\s*Routledge is an imprint of Taylor & Francis, an informa company\\.?\\s*$',
      ].join('|'),
      'i',
    ),
  },
  {
    id: 'raw_excerpt',
    pattern: /^\s*(?:From the book:|Excerpt[: ]|발췌[: ]|발췌문:|책에서 발췌:)/i,
  },
  {
    id: 'physical_dimensions',
    pattern: /^\s*(?:(?:[ivxlcdm]+,\s*)?\d+\s*(?:p\.|pages?|pp\.|쪽)\s*[;:]\s*\d+\s*(?:cm|센티미터)|앞부분\s*[ivxlcdm]+쪽,\s*본문\s*\d+쪽\s*[;:]\s*\d+센티미터)/i,
  },
  {
    id: 'catalog_stub',
    pattern: new RegExp(
      [
        '^["\']?A\\s+[A-Z][a-zA-Z\\s]{1,40}book\\.?["\']?(?:\\s*Includes index\\.?|\\s*Bibliography:|\\s*$)',
        '^\\(?(?:Reprint of the (?:ed\\.|\\d{4} edition)|\\d{4}년 판본의 복간본)\\)?\\.?$',
        '^다른 제목:\\s*\\S+',
        '^other title:\\s*\\S+',
        '^eBook Information\\b',
        '^\\d{4}년 원본 도서의 .* 판이다\\.?$',
        '^[^.]{1,50}\\s+\\d+판이다\\.?$',
        '^Revision of the author\'s thesis\\b',
        '^Originally presented as the author\'s thesis\\b',
        '^Also contains\\s+.{1,120}\\.$',
        '^\\s*(?:Contains:|수록 내용:)\\s*(?:\\n+\\s*)*(?:\\[[^\\]]+\\]\\(https?:\\/\\/openlibrary\\.org\\/|-\\s+)',
      ].join('|'),
      'i',
    ),
  },
  {
    id: 'generic_template',
    pattern: new RegExp(
      [
        '이 책은 일반 독자층을 대상으로 한 책으로,\\s*전문적인 내용을 비전공인',
        '이 책은 일반 독자들을 대상으로 집필한 소설이다',
        '이 책은 일반 독자들이 편안히 읽을 수 있는 (?:시집|소설|책)이다',
        '이 책은 청소년들을 대상으로 집필한 소설이다',
        '이 책은 해당 분야 전공자들을 위한 교재 겸 전문서이다',
        '^▶?\\s*.{1,60}(?:에 관한 내용을 담은 전문서적입니다|을 다룬 전문서적입니다|에 대해 다룬 도서입니다|을 다룬 이론서입니다|를 다룬 이론서입니다|을 다룬 연구서입니다|를 다룬 연구서입니다|을 다룬 개론서입니다|를 다룬 개론서입니다)\\.?$',
        '기초적이고 전반적인 내용을 (?:학습|확인|이해)할 수 있',
        '기초적이고 전반적인 내용이 수록(?:되어|된)',
        '전반적인 내용을 학습할 수 있습니다\\.?$',
        '희곡작품집\\.\\s*지문과 대사,\\s*독백 등 희곡의 모든 요소를 고스란히 담았다',
        'It is organized so that (?:readers can (?:learn|check)|the) (?:the )?basic and (?:general|comprehensive) contents?',
        'Readers can learn (?:the )?basic and (?:general|comprehensive) contents?',
        '^▶?\\s*This is a specialized book containing content on\\b',
        '^This book contains material on\\b',
        '^이 책은 .{1,40} 분야 도서입니다\\.?$',
        '^▶?\\s*이 책은 영어(?:로|판으로) 쓰여져 있습니다\\.?$',
        '^This book is a novel written for general readers\\.?$',
        '^This book is written for general readers, a liberal-arts book',
        '^Written for a general readership, this popular primer explains its specialized subject',
        '^A Threshold Editions book\\.\\s*Threshold Editions has a great book for every reader\\.?$',
        '^스레숄드 에디션스\\(Threshold Editions\\) 도서\\.',
        '도서관과 (?:문학|고전) 총서를 통해 오랫동안 읽혀 온 작품이다',
        '한국어판으로 번역·소개되어 국내 독자도 원작의 내용을 접할 수 있다',
        '국내에는 한국어 번역(?:판)?으로 소개되어 원작의 (?:내용|세계)을 우리말로 접할 수 있다',
        'Issued in Korean translation, the work is available to domestic readers in their own language',
        'It has remained in circulation through library collections and anthologies',
        'The work has circulated in a Korean translation, making it accessible to Korean-language readers',
        '내용과 구성,\\s*집필 배경을 알려 주는 자료는 현재 공개된 문헌과 서지 정보에서 찾을 수 없다',
        '현재 확인되는 것은 제목과 지은이뿐이다',
        '고전들을 젊고 새로운 얼굴로 재구성한 전집「열린책들 세계문학」시리즈',
      ].join('|'),
      'i',
    ),
  },
] as const

const normalizeCompact = (value: string) =>
  value.normalize('NFKC').replace(/[\s\p{P}]/gu, '').toLowerCase()

/**
 * 소개 문구가 출판방식 안내문·발췌·서지 규격·형식적 템플릿·제목 반복 등 비소개인지 판정한다.
 * 비소개이면 사유 ID를, 정상 소개이면 null을 반환한다.
 */
export function nonBookIntroductionReason(text: string | null | undefined, title?: string | null): string | null {
  const cleaned = typeof text === 'string' ? text.trim() : ''
  if (!cleaned || isBookIntroductionSource(cleaned)) return null
  for (const rule of NON_BOOK_INTRODUCTION_RULES) {
    if (rule.pattern.test(cleaned)) return rule.id
  }
  if (title?.trim()) {
    const nt = normalizeCompact(title)
    const nc = normalizeCompact(cleaned)
    if (nt && nc && (nc === nt || nc === `${nt}번역서`)) return 'title_echo'
  }
  return null
}

export function isNonBookIntroduction(text: string | null | undefined, title?: string | null): boolean {
  return nonBookIntroductionReason(text, title) !== null
}

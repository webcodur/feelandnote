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
        '^\\s*이\\s*제\\d+판에는\\s+.{0,120}서문이\\s*수록되어\\s*있다\\.?\\s*$',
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

const KO_PROMO_LINE_KEYWORDS =
  /(?:CP\s*추천|독서\s*포인트|작품\s*자세히\s*들여다보기|재출간|개정판|개정증보판|증보판|초판\s*한정|리커버|번역하였습니다|출간\s*기념|베스트셀러|누적\s*판매|\d+만\s*부|강력\s*추천|추천\s*서문|추천\s*도서|추천도서|추천작|선정작|선정\s*['‘’"“”]?.*(?:도서|문학|작가|책)|수상작|수상\s*[•·?]|감수|특별\s*서문|넷플릭스|방영|영화화|드라마화|연재\s*화제작|고화질\s*이미지|전자책\s*제작|제공\s*도서|부록\s*수록|사은품|굿즈|증정|1부의\s*내용|2부의\s*내용|3부의\s*내용)/i

const KO_LEADING_PLAIN_PROMO =
  /^(?:[★☆◆◇■▶▷●◎※☞◈*·•\-]+\s*)?(?:(?:〈|<|《|『)?(?:뉴욕\s*타임스|뉴욕타임스|워싱턴\s*포스트|가디언|타임|BBC|NPR|스미스소니언|아마존|교보문고|예스24|알라딘|브런치)(?:〉|>|》|』)?\s*(?:종합\s*)?(?:베스트셀러|올해의\s*(?:주목할\s*만한\s*)?(?:역사)?책|선정|추천)|(?:전\s*세계|국내)\s*(?:누적\s*)?(?:판매\s*)?\d+만\s*부|출간\s*(?:즉시|기념|직후)|[^\n]{0,40}(?:강력\s*추천|추천\s*도서|추천도서)[!.]?$|\d{4}년\s*(?:퓰리처상|노벨문학상|부커상|커먼웰스상)\s*(?:[가-힣\s]{0,12})?수상작[.!]?$)/i

const KO_LEADING_INLINE_BANNER =
  /^(?:\s*[★☆◆◇◈]+\s*[^★☆◆◇◈\n]{3,90}(?=[★☆◆◇◈]|\s+["'“‘『《(]))+\s*[★☆◆◇◈]*\s*/

const EN_LEADING_PROMO_UNIT = new RegExp(
  '^(?:[*•·★\\-–—|:\\s]*)' +
  '(?:' +
    '(?:(?:INSTANT|AN\\s+INSTANT|#\\d+|NO\\.?\\s*\\d+|THE\\s+#\\d+)\\s+)?' +
    '(?:NEW\\s+YORK\\s+TIMES|NATIONAL|INTERNATIONAL|WALL\\s+STREET\\s+JOURNAL|USA\\s+TODAY|SUNDAY\\s+TIMES|GLOBE\\s+AND\\s+MAIL|INDIE|AMAZON)\\s+BEST\\s*SELLER' +
    '|(?:A\\s+|AN\\s+)?(?:NEW\\s+YORK\\s+TIMES(?:\\s+BOOK\\s+REVIEW)?|WASHINGTON\\s+POST|NPR|TIME|NEW\\s+YORKER|ECONOMIST)\\s+(?:NOTABLE\\s+BOOK|EDITORS[’\']?\\s*CHOICE|BOOK\\s+OF\\s+THE\\s+YEAR)' +
    '|(?:OPRAH[’\']S|REESE[’\']S|JENNA[’\']S|GOOD\\s+MORNING\\s+AMERICA|READ\\s+WITH\\s+JENNA|BBC\\s+RADIO\\s+\\d+)\\s+BOOK\\s+CLUB(?:\\s+(?:PICK|SELECTION))?' +
    '|(?:(?:THE\\s+)?(?:NATIONAL\\s+BOOK\\s+AWARD|PULITZER\\s+PRIZE|BOOKER\\s+PRIZE|MAN\\s+BOOKER\\s+PRIZE|GOODREADS\\s+CHOICE\\s+AWARD|NOBEL\\s+PRIZE|PEN/FAULKNER\\s+AWARD|COSTA\\s+BOOK\\s+AWARD|WOMEN[’\']S\\s+PRIZE)[A-Z0-9\\s/\'"’&\\-]{0,55}?(?:WINNER|FINALIST|SHORTLISTED|LONGLISTED)(?:\\s+FOR\\s+[A-Z0-9\\s/\'"’&\\-]{2,45}?)?)' +
    '|(?:(?:WINNER\\s+OF|SHORTLISTED\\s+FOR|LONGLISTED\\s+FOR|FINALIST\\s+FOR)\\s+(?:THE\\s+)?[A-Z0-9][A-Z0-9\\s/\'"’&\\-,]{2,70}?)' +
    '|(?:NAMED\\s+(?:ONE\\s+OF\\s+THE\\s+|A\\s+)?(?:TEN\\s+)?BEST\\s+BOOKS?\\s+OF\\s+(?:THE\\s+YEAR|\\d{4})(?:\\s+BY\\s+[A-Z0-9\\s,&/\'"’\\-.]{2,300}?)?)' +
    '|(?:(?:NOW\\s+A|SOON\\s+TO\\s+BE\\s+A|THE\\s+BASIS\\s+FOR\\s+THE)\\s+(?:MAJOR\\s+)?(?:MOTION\\s+PICTURE|FILM\\s+ADAPTATION|NETFLIX|HBO|APPLE\\s+TV\\+?|BBC|TELEVISION\\s+SERIES)[A-Z0-9\\s,&/\'"’\\-.]{0,140}?)' +
    '|(?:(?:OVER|MORE\\s+THAN)\\s+[\\d,]+(?:\\s+MILLION)?\\s+COPIES\\s+(?:SOLD|IN\\s+PRINT))' +
  ')' +
  '(?:\\s*[*•·★\\-–—|:!]+\\s*|\\s*\\n+\\s*|(?=\\s+(?:["“\'‘]?[A-Z][a-z]|NEW\\s+YORK\\s+TIMES|NATIONAL|INTERNATIONAL|#\\d+|WINNER\\s+OF|SHORTLISTED\\s+FOR|LONGLISTED\\s+FOR|FINALIST\\s+FOR|GOODREADS\\s+CHOICE|NAMED\\s+)))',
)

/**
 * 책 본문 설명과 무관한 출판·서점 홍보 띠지(★/◆/▶ 배지, 재출간 꼬리, 영문 대문자 베스트셀러 띠지 등)를 걷어낸다.
 * 실시간 외부 조회(DAUM·KAKAO·YES24·OPEN)와 저장본 표시 양쪽이 공유하는 단일 원천(SSoT).
 */
export function sanitizeBookIntroduction(raw: string | null | undefined, locale?: string): string {
  if (typeof raw !== 'string') return ''
  let text = raw
    .replace(/\r\n?/g, '\n')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .trim()
  if (!text) return ''

  const original = text
  const isKo = locale === 'ko' || (!locale && /[가-힣]/.test(text))

  if (isKo) {
    // 본문 뒤에 붙은 출판사 시리즈 재출간·서점 CP 추천·증보판 번역 꼬리 문단 제거
    const tailCut = text
      .replace(/\n+\s*▶\s*[^\n]*(?:재출간|CP\s*추천|개정판입니다|증보판\([^)]*\)을\s*번역하였습니다)[\s\S]*$/i, '')
      .trim()
    if (tailCut.length >= 25) text = tailCut

    const lines = text.split('\n')
    const kept: string[] = []
    let seenBody = false
    for (const rawLine of lines) {
      const line = rawLine.trim()
      if (!line) {
        if (seenBody && kept.length && kept[kept.length - 1] !== '') kept.push('')
        continue
      }
      if (/^[★☆◆◇◈]+/.test(line)) {
        const afterInline = line.replace(KO_LEADING_INLINE_BANNER, '').trim()
        if (afterInline && afterInline !== line && afterInline.length >= 30 && !/^[★☆◆◇◈]/.test(afterInline)) {
          kept.push(afterInline)
          seenBody = true
        }
        continue
      }
      if (/^[※▶▷☞■●◎]/.test(line) && KO_PROMO_LINE_KEYWORDS.test(line)) continue
      if (/^\*\s*(?:이 작품은|본 작품|이 책은).*(?:수정 작업|차용한 것|개정판|재출간|관련이 없음을|출간된 작품)/.test(line)) continue
      if (!seenBody && KO_LEADING_PLAIN_PROMO.test(line)) continue

      kept.push(line)
      seenBody = true
    }
    text = kept.join('\n').replace(/\n{3,}/g, '\n\n').trim()
  } else {
    for (let step = 0; step < 6; step++) {
      const next = text.replace(EN_LEADING_PROMO_UNIT, '').replace(/^[\s*•·\-–—|:]+/, '').trim()
      if (next === text || next.length < 20) break
      text = next
    }
  }

  return text.length >= 20 ? text : original
}

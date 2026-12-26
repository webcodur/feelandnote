import assert from 'node:assert/strict'
import test from 'node:test'
import { planBookIntroReplacement } from './replace-book-introductions-lib.mjs'

const baseLocale = {
  content_id: '0574a1c7-9274-4107-9fd2-1255a3f7e892',
  locale: 'ko',
  title: '기체를 통한 전기 전도',
  creator: 'J. J. 톰슨',
  publisher: null,
  isbn: null,
  description: '이 책은 학자 및 연구자들로부터 문학적으로 지대한 의미와 가치를 지닌 것으로 평가받아 왔습니다.',
  sources: { primary: 'none', description: 'https://books.google.com/books?id=test', description_method: 'translation', description_source_locale: 'en' },
}

const validKoResearch =
  '영국 물리학자 조지프 존 톰슨이 1903년에 펴낸 전자기학·원자물리학 저서이다. 기체 속에서 전류가 흐르는 현상을 전하를 띤 입자인 이온의 운동으로 설명하며, 전자의 전하 대 질량비 측정과 열전자 방출, 광전 효과, 자기장 속 이온의 거동을 실험과 수식으로 정리한다.\n\n1897년 전자 발견 이후 이어진 방전 연구를 집대성한 책으로, 톰슨이 1906년 노벨 물리학상을 받는 토대가 되었다. 고전 전자기학에서 근대 원자물리학으로 넘어가는 전환기를 보여 주는 고전 학술서이다.'

test('research 모드는 content_locales와 동일 본문의 figure_book_editions를 함께 갱신하고 출처를 research로 설정한다', () => {
  const editions = [
    { id: 1, ...baseLocale },
    { id: 2, ...baseLocale, description: '별도의 정상 판본 소개이다.' },
  ]
  const changes = planBookIntroReplacement({
    item: {
      contentId: baseLocale.content_id,
      locale: 'ko',
      mode: 'research',
      title: baseLocale.title,
      creator: baseLocale.creator,
      expectedBefore: baseLocale.description,
      description: validKoResearch,
      sourceUrl: 'https://en.wikipedia.org/wiki/J._J._Thomson',
      evidence: [{ url: 'https://en.wikipedia.org/wiki/J._J._Thomson', note: 'verified' }],
      replacesReason: 'reprint boilerplate',
    },
    localeRow: baseLocale,
    editions,
  })
  assert.equal(changes.length, 2)
  assert.equal(changes[0].table, 'content_locales')
  assert.equal(changes[1].table, 'figure_book_editions')
  assert.equal(changes[1].before.id, 1)
  assert.equal(changes[0].sources.description_method, 'research')
  assert.equal(changes[0].sources.description_source_locale, 'ko')
  assert.equal(changes[0].sources.description, 'https://en.wikipedia.org/wiki/J._J._Thomson')
  assert.equal(changes[0].sources.primary, 'none')
})

test('expectedBefore가 현재 DB 본문과 다르면 교체를 거부한다', () => {
  assert.throws(
    () =>
      planBookIntroReplacement({
        item: {
          contentId: baseLocale.content_id,
          locale: 'ko',
          mode: 'research',
          expectedBefore: '다른 기존 본문',
          description: validKoResearch,
          sourceUrl: 'https://en.wikipedia.org/wiki/J._J._Thomson',
          evidence: [{ url: 'https://en.wikipedia.org/wiki/J._J._Thomson', note: 'verified' }],
          replacesReason: 'reprint boilerplate',
        },
        localeRow: baseLocale,
      }),
    /Description changed concurrently/,
  )
})

test('OpenLibrary 주소는 research sourceUrl로 거부한다', () => {
  assert.throws(
    () =>
      planBookIntroReplacement({
        item: {
          contentId: baseLocale.content_id,
          locale: 'ko',
          mode: 'research',
          expectedBefore: baseLocale.description,
          description: validKoResearch,
          sourceUrl: 'https://openlibrary.org/works/OL123W',
          evidence: [{ url: 'https://en.wikipedia.org/wiki/J._J._Thomson', note: 'verified' }],
          replacesReason: 'reprint boilerplate',
        },
        localeRow: baseLocale,
      }),
    /OpenLibrary URL forbidden/,
  )
})

test('trim 모드는 기존 제공자 출처를 유지하며 꼬리 안내문만 제거한다', () => {
  const enRow = {
    content_id: '1b46c4f7-d946-4b0e-9b75-cf4f5a118e5c',
    locale: 'en',
    title: 'Encyclopaedia Britannica',
    creator: 'Thomas Spencer Baynes',
    publisher: 'Arkose Press',
    isbn: '9781021935380',
    description: 'This is the 9th edition of the acclaimed Encyclopaedia Britannica. This work has been selected by scholars.',
    sources: { primary: 'openlibrary', description: 'https://books.google.com/books?id=gjoa0AEACAAJ', description_method: 'provider', description_source_locale: 'en' },
  }
  const changes = planBookIntroReplacement({
    item: {
      contentId: enRow.content_id,
      locale: 'en',
      mode: 'trim',
      expectedBefore: enRow.description,
      description: 'This is the 9th edition of the acclaimed Encyclopaedia Britannica.',
      replacesReason: 'strip scholars boilerplate tail',
    },
    localeRow: enRow,
  })
  assert.equal(changes.length, 1)
  assert.equal(changes[0].sources.description_method, 'provider')
  assert.equal(changes[0].sources.description, 'https://books.google.com/books?id=gjoa0AEACAAJ')
})

test('edition-sync 모드는 잘못된 영문 DAUM 표식 판본을 같은 작품 영문 카드의 정상 소개로 동기화한다', () => {
  const enCard = {
    content_id: '43adf89d-9204-54ac-818d-05d7181c3ebc',
    locale: 'en',
    title: 'Sonny Boy: A Memoir',
    creator: 'Al Pacino',
    publisher: 'Penguin Press',
    isbn: '9780593655115',
    description: 'Al Pacino recounts a creative life that spans theater and cinema across six decades.',
    sources: { primary: 'openlibrary', description: 'https://www.penguinrandomhouse.com/books/test', description_method: 'provider', description_source_locale: 'en' },
  }
  const brokenEdition = {
    id: 19901,
    content_id: enCard.content_id,
    locale: 'en',
    title: 'Sonny Boy',
    creator: 'Al Pacino',
    publisher: null,
    isbn: '9781804946145',
    description: 'DAUM',
    sources: { primary: 'kakao_book' },
  }
  const changes = planBookIntroReplacement({
    item: {
      contentId: enCard.content_id,
      locale: 'en',
      mode: 'edition-sync',
      editionId: 19901,
      expectedBefore: 'DAUM',
      replacesReason: 'EN figure_book_edition held invalid DAUM marker',
    },
    localeRow: enCard,
    editions: [brokenEdition],
  })
  assert.equal(changes.length, 1)
  assert.equal(changes[0].table, 'figure_book_editions')
  assert.equal(changes[0].description, enCard.description)
  assert.equal(changes[0].sources.description, enCard.sources.description)
})

test('한국어 research 소개는 정중체나 비소개 문구가 섞이면 거부한다', () => {
  assert.throws(
    () =>
      planBookIntroReplacement({
        item: {
          contentId: baseLocale.content_id,
          locale: 'ko',
          mode: 'research',
          expectedBefore: baseLocale.description,
          description: validKoResearch.replace('학술서이다.', '학술서입니다.'),
          sourceUrl: 'https://en.wikipedia.org/wiki/J._J._Thomson',
          evidence: [{ url: 'https://en.wikipedia.org/wiki/J._J._Thomson', note: 'verified' }],
          replacesReason: 'reprint boilerplate',
        },
        localeRow: baseLocale,
      }),
    /Polite ending forbidden/,
  )
})

import test from 'node:test';
import assert from 'node:assert/strict';
import {compileClassicTranslation, classicTitle, objectParticle, CLASSIC_TRANSLATION} from './classic-translation-article.mjs';
import {textPresentation, renderUnifiedArticle, unifiedFlow} from './unified-article.mjs';

const episode = () => ({
  slug: 'sunzi-01-jiji', part: '1편 시계', sub: '싸우기 전의 계산', parts: [{no: 1, han: '始計', ko: '시계'}],
  outro: '다음 편에서는 작전을 읽어 보겠습니다.',
  chapters: [
    {id: 'h', lines: [['N', '책 소개 문장입니다.', {v: {t: 'documentaryPhoto'}}]]},
    {id: 'r', lines: [
      ['N', '한 대목씩 읽겠습니다.', {v: {t: 'readingStart', eyebrow: '제1편 · 「시계」', title: '싸우기 전의 계산'}}],
      ['N', '전쟁은 나라에서 가장 큰일이다.', {v: {t: 'readingKo', han: '兵者，國之大事，'}}],
      ['N', '이전은 무겁게 말했다고 풀었습니다.', {v: {t: 'documentaryPhoto'}}],
      ['N', '목숨이 걸렸다.', {v: {t: 'readingKo', han: '死生之地，'}}],
    ]},
  ],
});
const input = (extra = {}) => ({
  episode: episode(), book: '손자병법', contentId: 'c1', readerCount: 68, sourceNote: '원문 출처 문장.',
  hero: {url: 'file:///D:/hero.png', sha256: 'a'.repeat(64)},
  eum: {'兵者，國之大事，': '병자, 국지대사,', '死生之地，': '사생지지,'},
  cards: [],
  toc: [{slug: 'sunzi-01-jiji', no: 1, ko: '시계', sub: '싸우기 전의 계산'}, {slug: 'sunzi-02-jakjeon', no: 2, ko: '작전', sub: '전쟁의 값', url: 'https://blog.naver.com/dmx777/1'}],
  ...extra,
});

test('제목 머리에 시리즈 번호를 달고 편 이름·한문 이름·소제목을 잇는다', () => {
  assert.equal(classicTitle('손자병법', episode(), 13), '[손자병법 완역 01/13] 시계편: 싸우기 전의 계산');
  assert.throws(() => classicTitle('손자병법', episode()), /시리즈 편 수/);
  assert.equal(compileClassicTranslation(input()).title, '[손자병법 완역 01/02] 시계편: 싸우기 전의 계산');
});

test('장을 묶은 편은 제목에 「편」을 붙이지 않고, 읽기 안내 뒤 장마다 소제목을 달며, 태그는 장마다 단다', () => {
  const ep = {slug: 'daodejing-01-ch01-06', part: '1편 1~6장', sub: '도가도 비상도', parts: [{no: 1, han: '道可道', ko: '1~6장'}],
    chapters: [{id: 'h', lines: [['N', '책 소개.', {v: {t: 'documentaryPhoto'}}]]}, {id: 'r', lines: [
      ['N', '1장은 도와 이름을 말합니다.', {v: {t: 'readingStart', eyebrow: '제1편 · 1장', title: '도와 이름'}}],
      ['N', '말할 수 있는 도는 늘 그러한 도가 아니다.', {v: {t: 'readingKo', han: '道可道，非常道；'}}],
      ['N', '2장은 짝을 말합니다.', {v: {t: 'readingStart', eyebrow: '제1편 · 2장', title: '아름다움과 추함'}}],
      ['N', '이미 추함이 있다.', {v: {t: 'readingKo', han: '斯惡已。'}}],
    ]}]};
  const a = compileClassicTranslation(input({episode: ep, book: '도덕경', eum: {'道可道，非常道；': '도가도, 비상도;', '斯惡已。': '사악이.'},
    toc: [{slug: ep.slug, no: 1, ko: '1~6장', sub: '도가도 비상도'}, {slug: 'daodejing-02', no: 2, ko: '7~13장', sub: '상선약수'}, {no: 3, ko: '14~20장'}]}));
  assert.equal(a.title, '[도덕경 완역 01/03] 1~6장: 도가도 비상도');
  const texts = a.operations.filter(o => o.kind === 'text').map(o => o.text), at = t => texts.indexOf(t);
  const guides = a.operations.filter(o => o.quote === 'guide');
  assert.match(guides[0].text, /^『도덕경』 1편 1~6장의 전문을/);
  assert.ok(at('2. 본문 읽기') < at(guides.at(-1).text) && at(guides.at(-1).text) < at('1장 · 도와 이름'), '읽기 안내는 첫 장 소제목 앞에 한 번 싣는다');
  assert.equal(guides.length, CLASSIC_TRANSLATION.guide('도덕경', ep, 3).length + 1);
  assert.equal(texts.at(-1), '03/03 14~20장 · 준비 중', '아직 쓰지 않은 편은 이름만 싣는다');
  assert.equal(CLASSIC_TRANSLATION.heroText('도덕경', {...ep, toc: [{}, {}, {}]}, 1).eyebrow, '도덕경 01/03', '대표 그림 번호의 분모는 대본의 편 구성 수다');
  assert.ok(at('1장 · 도와 이름') < at('1장은 도와 이름을 말합니다.') && at('1장은 도와 이름을 말합니다.') < at('구절 01/02') && at('구절 01/02') < at('2장 · 아름다움과 추함') && at('2장 · 아름다움과 추함') < at('구절 02/02'));
  assert.ok(a.operations.filter(o => /^\d장 · /.test(o.text ?? '')).every(o => o.role === 'heading' && !o.size), '장 소제목은 목차에 들지 않는다');
  assert.deepEqual(CLASSIC_TRANSLATION.tags('도덕경', ep).slice(0, 8), ['도덕경', '도덕경1편', '도덕경1장', '도덕경2장', '도덕경3장', '도덕경4장', '도덕경5장', '도덕경6장']);
  assert.equal(CLASSIC_TRANSLATION.tags('손자병법', episode())[2], '손자병법시계');
});

test('본문은 번호 구획으로 나누고, 대목마다 구절 번호 → 바탕 띠 원문 → 남색 번역 → 회색 해설로 묶는다(글자는 모두 굵게)', () => {
  const a = compileClassicTranslation(input()), ops = a.operations, texts = ops.filter(o => o.kind === 'text').map(o => o.text);
  const at = t => texts.indexOf(t), op = t => ops.find(o => o.text === t);
  const sections = ops.filter(o => o.role === 'heading' && o.size);
  assert.deepEqual(sections.map(o => o.text), ['1. 들어가며', '2. 본문 읽기', '3. 맺으며', '4. 『손자병법』 전문 번역 차례']);
  assert.ok(sections.every(o => o.size === CLASSIC_TRANSLATION.sectionSize && o.align === 'center'), '구획 제목은 본문보다 크게 가운데 둔다');
  assert.ok(ops.filter(o => ['text', 'link'].includes(o.kind)).every(o => textPresentation(o).bold), '글자는 모두 굵게 쓴다');
  assert.deepEqual(['구절 01/02', '兵者，國之大事，', '전쟁은 나라에서 가장 큰일이다.', '이전은 무겁게 말했다고 풀었습니다.', '책 소개 문장입니다.'].map(t => [op(t).align, op(t).color, op(t).background]),
    [['center', CLASSIC_TRANSLATION.passage.color, undefined], ['center', CLASSIC_TRANSLATION.han.color, CLASSIC_TRANSLATION.han.background], ['center', CLASSIC_TRANSLATION.translationColor, undefined], ['left', CLASSIC_TRANSLATION.commentColor, undefined], ['left', undefined, undefined]], '번역은 색으로 가른다');
  assert.deepEqual([op('구절 01/02').gapLines, at('구절 01/02') + 1 === at('兵者，國之大事，'), at('구절 02/02') + 1 === at('死生之地，'), op('兵者，國之大事，').gapBefore], [2, true, true, undefined], '구절 번호가 빈 줄을 맡고 원문은 번호에 붙는다');
  assert.ok(at('1. 들어가며') < at('책 소개 문장입니다.') && at('책 소개 문장입니다.') < at('2. 본문 읽기'));
  assert.ok(at('兵者，國之大事，') < at('이전은 무겁게 말했다고 풀었습니다.') && at('이전은 무겁게 말했다고 풀었습니다.') < at('死生之地，'));
  const quotes = unifiedFlow(a).filter(o => o.kind === 'quote');
  assert.equal(quotes.length, 2, '인용 상자는 목차와 읽기 안내뿐이다(대목은 바탕 띠)');
  assert.deepEqual(quotes[0].paragraphs, ['1. 들어가며', '2. 본문 읽기 · 구절 2개', '3. 맺으며', '4. 『손자병법』 전문 번역 차례']);
  assert.deepEqual(ops.slice(at('목차') === -1 ? 0 : ops.indexOf(op('목차')) - 2, ops.indexOf(op('목차')) + 1).map(o => o.kind === 'image' ? o.role : o.kind), ['hero', 'divider', 'text'], '목차는 대표 그림 아래 구분선 다음이다');
  assert.match(quotes[1].paragraphs[0], /^『손자병법』 1편 「시계」의 전문을 한문 원문에서 바로 우리말로 옮겼습니다\.$/);
  assert.equal(quotes[1].paragraphs.at(-1), '원문 출처 문장.', '출처 문장은 안내 상자 끝에 한 번만 싣는다');
  const guideAt = ops.findIndex(o => o.quote === 'guide');
  assert.ok(ops.indexOf(op('2. 본문 읽기')) < guideAt && guideAt < ops.indexOf(op('구절 01/02')) && !ops.some(o => o.role === 'author'), '읽기 안내는 첫 구절 바로 앞이다');
});

test('원문 띠 바로 밑에 독음을 작은 갈색 글씨로 싣고, 독음이 없는 원문은 멈춘다', () => {
  const ops = compileClassicTranslation(input()).operations, at = ops.findIndex(o => o.text === '兵者，國之大事，'), e = ops[at + 1];
  assert.deepEqual([e.text, e.role, e.align, e.color, e.bold, textPresentation(e).gapBefore, ops[at + 2].text], ['병자, 국지대사,', 'label', 'center', CLASSIC_TRANSLATION.eumColor, true, false, '전쟁은 나라에서 가장 큰일이다.'], '독음은 빈 줄 없이 원문에 붙는다');
  assert.throws(() => compileClassicTranslation(input({eum: {'兵者，國之大事，': '병자, 국지대사,'}})), /독음이 없는 원문/);
});

test('「들어가며」의 카드 없는 소개 줄은 블로그에만 싣는 문단으로 바꾸거나 뺀다', () => {
  const ep = episode();
  ep.chapters[0].lines.unshift(['N', '영상에만 싣는 소개 문장입니다.']);
  const cards = [], intro = introReplace => { const texts = compileClassicTranslation(input({episode: ep, cards, introReplace})).operations.filter(o => o.text).map(o => o.text), at = texts.lastIndexOf('1. 들어가며'); return texts.slice(at, at + 3); };
  assert.deepEqual(intro({0: ['이 연재에서는 처음부터 끝까지 읽습니다.']}), ['1. 들어가며', '이 연재에서는 처음부터 끝까지 읽습니다.', '책 소개 문장입니다.']);
  assert.deepEqual(intro({0: []}).slice(0, 2), ['1. 들어가며', '책 소개 문장입니다.']);
  assert.throws(() => compileClassicTranslation(input({episode: ep, cards, introReplace: {2: ['x']}})), /바꿀 수 있는 줄/);
});

test('대표 그림이 첫 블록이고 책 기록·차례 링크가 사이트와 블로그로 이어진다', () => {
  const a = compileClassicTranslation(input()), links = a.operations.filter(o => o.kind === 'link');
  assert.equal(a.operations[0].kind, 'image');
  assert.deepEqual(links.map(l => l.href), ['https://feelandnote.com/content/c1?category=book', 'https://blog.naver.com/dmx777/1']);
  assert.equal(a.operations.filter(o => o.kind === 'image').length, 1, '카드 없는 편은 대표 그림 하나뿐이다');
  assert.ok(!a.operations.some(o => o.role === 'avatar' || o.kind === 'table'), '인물 칸은 싣지 않는다');
  assert.ok(a.operations.some(o => o.text === '01/02 시계편: 싸우기 전의 계산 (이 글)' && o.kind === 'text'));
  assert.ok(links.some(l => l.text === '『손자병법』을 읽은 인물 68명의 기록 보기'));
  assert.ok(renderUnifiedArticle(a).includes('兵者，國之大事，'));
});

test('영상 주소가 있을 때만 영상 링크를 넣고, 주소가 바뀌면 글 해시도 바뀐다', () => {
  const plain = compileClassicTranslation(input()), withVideo = compileClassicTranslation(input({video: 'https://youtu.be/x'}));
  assert.ok(!plain.operations.some(o => o.href === 'https://youtu.be/x'));
  assert.equal(withVideo.operations[1].href, 'https://youtu.be/x');
  assert.notEqual(plain.articleHash, withVideo.articleHash);
});

test('원문 없는 번역 문장이나 줄바꿈 든 문장, 차례에 없는 편은 멈춘다', () => {
  const noHan = input(); noHan.episode.chapters[1].lines[1][2].v.han = '';
  assert.throws(() => compileClassicTranslation(noHan), /원문이 빠진/);
  const broken = input(); broken.episode.chapters[0].lines[0][1] = '두 줄\n문장';
  assert.throws(() => compileClassicTranslation(broken), /줄바꿈/);
  assert.throws(() => compileClassicTranslation(input({toc: []})), /차례/);
});

test('책 이름 받침에 따라 목적격 조사를 고른다', () => {
  assert.equal(objectParticle('손자병법'), '을');
  assert.equal(objectParticle('논어'), '를');
});


test('세로 카드는 그 줄 바로 아래에 싣고, 편 표지 카드는 싣지 않으며, 카드 줄과 그림이 어긋나면 멈춘다', () => {
  const ep = episode(), card = (line, type) => ({line, type, url: `file:///D:/cards/${line}.png`, sha256: 'c'.repeat(64)});
  ep.chapters[1].lines.push(['N', '벌모는 적의 계책을 꺾습니다.', {v: {t: 'terms', head: '네 가지 길', terms: [{h: '伐謀', k: '벌모', m: '꺾는다'}]}}]);
  const ops = compileClassicTranslation(input({episode: ep, cards: [card(5, 'terms')]})).operations;
  const at = ops.findIndex(o => o.text === '벌모는 적의 계책을 꺾습니다.');
  assert.deepEqual([ops[at + 1].kind, ops[at + 1].role, ops[at + 1].url, ops[at + 1].width], ['image', 'card', 'file:///D:/cards/5.png', CLASSIC_TRANSLATION.cardWidth]);
  assert.deepEqual(ops.slice(ops.findIndex(o => o.text === '2. 본문 읽기'), ops.findIndex(o => o.text === '한 대목씩 읽겠습니다.') + 1).map(o => o.url ?? o.text), ['2. 본문 읽기', '한 대목씩 읽겠습니다.'], '편 표지는 대표 그림과 겹쳐 싣지 않는다');
  assert.ok(!ops.some(o => o.kind === 'table' && o.rows.some(r => r[0] === '伐謀')), '용어는 표 대신 카드 그림이다');
  assert.throws(() => compileClassicTranslation(input({episode: ep})), /카드 그림이 대본과 맞지 않는다/);
  assert.throws(() => compileClassicTranslation(input({episode: ep, cards: [card(1, 'readingStart'), card(5, 'terms')]})), /카드 그림이 대본과 맞지 않는다/);
});

test('「맺으며」는 편 정리 문단 뒤에 다음 편 예고를 싣는다', () => {
  const ep = episode();
  ep.closing = ['「시계」는 싸워도 되는지를 먼저 묻습니다.', '속임수는 맨 나중입니다.'];
  const texts = compileClassicTranslation(input({episode: ep})).operations.filter(o => o.text).map(o => o.text), at = texts.lastIndexOf('3. 맺으며');
  assert.deepEqual(texts.slice(at, at + 5), ['3. 맺으며', ...ep.closing, '다음 편에서는 작전을 읽어 보겠습니다.', `『손자병법』을 읽은 인물 68명의 기록 보기`]);
  ep.closing = ['「시계」를 읽어봤습니다. 순서는 셋입니다.', '1. 오사로 살핍니다.', '2. 일곱 가지로 견줍니다.', '속임수는 맨 나중입니다.'];
  const ops = compileClassicTranslation(input({episode: ep})).operations, gap = t => Boolean(ops.find(o => o.text === t).gapBefore);
  assert.deepEqual(ep.closing.map(gap), [true, true, false, true], '첫 문단은 제목 아래 한 줄 띄우고, 번호 문단끼리는 빈 줄 없이 붙인다');
  ep.closing = ['  '];
  assert.throws(() => compileClassicTranslation(input({episode: ep})), /맺음말/);
});

test('모아보기는 개요의 다음 편 예고를 빼고 전 편의 우리말 번역만 이어 싣는다', async () => {
  const {compileClassicCollection} = await import('./classic-translation-article.mjs');
  const overview = {seriesId: 'sunzi', chapters: [{lines: [['N', '개요 문장입니다.'], ['N', '다음 편부터 원문을 읽습니다.']]}]};
  const a = compileClassicCollection({overview, intro: ['개요 문장입니다.'], episodes: [{episode: episode(), url: 'https://blog.naver.com/dmx777/1'}], book: '손자병법', contentId: 'c1', readerCount: 68, eum: input().eum, sourceNote: '출처.', hero: {url: 'file:///D:/c.jpg', sha256: 'b'.repeat(64)}});
  const texts = a.operations.filter(o => o.text).map(o => o.text);
  assert.ok(texts.includes('개요 문장입니다.') && !texts.includes('다음 편부터 원문을 읽습니다.'));
  assert.ok(!texts.includes('兵者，國之大事，') && !texts.includes('병자, 국지대사,') && texts.includes('전쟁은 나라에서 가장 큰일이다.'));
  assert.ok(!texts.includes('이전은 무겁게 말했다고 풀었습니다.'));
  assert.equal(a.title, '[손자병법 완역 전 1편] 우리말 번역 모아보기');
  assert.ok(texts.includes('01/01 시계편: 싸우기 전의 계산') && !texts.some(t => t.startsWith('구절 ')));
  assert.ok(texts.indexOf('1편 원문·해설과 함께 읽기') + 1 === texts.indexOf('전쟁은 나라에서 가장 큰일이다.'));
  assert.ok(a.operations.some(o => o.kind === 'link' && o.href === 'https://blog.naver.com/dmx777/1'));
  assert.deepEqual(a.operations.filter(o => o.quote === 'guide').map(o => o.text).slice(0, 1).concat(a.operations.filter(o => o.quote === 'guide').at(-1).text), ['『손자병법』 1편의 전문을 한문 원문에서 바로 우리말로 옮겨 한 글에 모았습니다.', '출처.']);
});

test('구획 제목 바로 아래 글은 한 줄 띄운다', () => {
  const ops = compileClassicTranslation(input()).operations;
  const under = ops.filter((o, i) => ops[i - 1]?.role === 'heading' && (o.kind === 'text' || o.kind === 'link') && !o.quote);
  assert.ok(under.length >= 4 && under.every(o => textPresentation(o).gapBefore), '들어가며·본문 읽기·맺으며·차례 첫 줄');
});

test('차례에서 아직 안 열린 편은 링크 없이 공개 날짜를 적는다', () => {
  const toc = [{slug: 'sunzi-01-jiji', no: 1, ko: '시계', sub: '싸우기 전의 계산'}, {slug: 'sunzi-02-jakjeon', no: 2, ko: '작전', sub: '전쟁의 값', opensOn: '12월 29일'}];
  const ops = compileClassicTranslation(input({toc})).operations, row = ops.find(o => o.text?.startsWith('02/02 '));
  assert.deepEqual([row.kind, row.text], ['text', '02/02 작전편: 전쟁의 값 · 12월 29일 공개']);
});

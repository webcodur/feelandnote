// 고전 전문번역 글: 롱폼 「고전 함께읽기」 대본 한 편을 블로그 본문 블록으로 바꾼다.
// 번역·해설의 원본은 대본(`video/longform/episodes/<편>.json`) 하나다. 블로그는 대본을 다시 뽑기만 한다.
import crypto from 'node:crypto';
import path from 'node:path';
import {UNIFIED_ARTICLE} from './unified-article.mjs';

export const CLASSIC_TRANSLATION = Object.freeze({
  version: 'classic-translation-1',
  heroWidth: 600,
  // 글자는 모두 굵게 쓰고 색으로 가른다. 대목 한 덩어리: 빈 줄 두 줄 → 붉은 구절 번호 → 바탕 띠를 깐 갈색 원문 → 작은 독음 → 남색 번역(여기까지 가운데) → 한 줄 띄운 왼쪽 회색 해설.
  // 독음은 시리즈 설정 옆 <series>.eum.json(원문 문장 → 독음)에서 원문과 글자 그대로 맞춰 꺼낸다. 구절 첫 글자에만 두음법칙을 쓰고, 不은 ㄷ·ㅈ 앞에서 「부」다.
  passage: Object.freeze({color: '#a33a2a', gapBefore: true, gapLines: 2}),
  passageLabel: (i, n) => `구절 ${pad(i)}/${pad(n)}`,
  han: Object.freeze({color: '#5b4a2e', background: '#f3ede2'}),
  eumColor: '#8a6d3b',
  translationColor: '#1e3a5f',
  commentColor: '#555555',
  // 본문 구획은 가운데 번호 제목으로 나눈다. 시리즈 차례 제목도 이어서 번호를 단다.
  // 대표 그림 아래 「목차」에 구획 제목을 왼쪽 선 인용 상자 하나로 싣는다(인물 글 목차와 같은 꼴, 누르는 링크는 아니다).
  contentsHeading: '목차',
  sections: Object.freeze({intro: '들어가며', reading: '본문 읽기', outro: '맺으며'}),
  sectionSize: 19, // 구획 제목은 본문(15)보다 두 단계 크게
  // 편 번호(경제 블로그 [가상화폐 기초 N]과 같은 꼴). 차례·대표 그림도 같은 번호를 쓴다.
  number: (no, total) => `${pad(no)}/${pad(total)}`,
  // 제목은 「[책 이름 완역 01/13] 시계편: 소제목」, 차례 줄은 「01/13 시계편: 소제목」이다. 「편」을 붙여 편 이름이 다른 낱말로 들리지 않게 한다.
  // 장을 묶은 편(편 이름 「1~6장」)은 이름이 단위를 말하므로 「편」을 붙이지 않는다: 「[도덕경 완역 01/11] 1~6장: 소제목」.
  titleTag: '완역',
  chapterName: (ko, sub) => `${ko}${chapterRange(ko) ? '' : '편'}${sub ? `: ${sub}` : ''}`,
  // 대표 그림 가운데에 얹는 글자(그림은 classic-translation-images.mjs가 만든다). 모아보기는 ep 없이 책 한자 이름을 크게 쓴다.
  // 편 번호의 분모는 대본의 편 구성(toc) 수다. 아직 쓰지 않은 편도 센다. total은 모아보기의 편 수다.
  heroText: (book, ep, total, bookHan) => ep
    ? {eyebrow: `${book} ${pad(ep.parts[0].no)}/${pad(ep.toc.length)}`, big: ep.parts[0].han, name: ep.parts[0].ko, sub: ep.sub}
    : {eyebrow: `전 ${total}편 우리말 번역`, big: bookHan, name: book, sub: '모아보기'},
  // 영상 카드 종류 가운데 글에 없는 그림만 그 줄 바로 아래에 싣는다: 13편 목차·용어·지도·비교.
  // 원문·주석가 풀이 카드는 글에 같은 글자가, 편 표지 카드는 대표 그림에 같은 글자가 있어 싣지 않는다.
  // 그림은 폰에서 읽히는 세로 카드(폭 1080)다. classic-translation-images.mjs가 롱폼 read/cards.mjs로 대본에서 바로 그린다.
  cardTypes: Object.freeze(['bookToc', 'terms', 'map', 'cmp']),
  cardWidth: 480, // 폰에서는 화면 폭을 채우고, PC에서는 긴 지도 카드도 두 화면 안에 든다
  // 읽기 안내: 본문 첫 구절 바로 앞 인용 상자 하나에 무엇을 어떻게 옮겼는지 적고, 끝에 시리즈 설정의 출처 문장(sourceNote)을 붙인다.
  // 글은 안내가 아니라 책·편 소개로 연다(모아보기는 개요 소개 끝에 둔다).
  guide: (book, ep, total) => ep ? [
    `『${book}』 ${ep.parts[0].no}편 ${chapterRange(ep.parts[0].ko) ? ep.parts[0].ko : `「${ep.parts[0].ko}」`}의 전문을 한문 원문에서 바로 우리말로 옮겼습니다.`,
    '구절마다 한문 원문(바탕 띠)과 독음, 우리말 번역(남색 글씨), 해설(회색 글씨)을 차례로 싣습니다.',
    '글자를 하나씩 옮기는 직역 대신 뜻이 바로 읽히는 우리말로 옮겼고, 책의 뼈대가 되는 용어는 그대로 살려 해설에서 풀었습니다.',
  ] : [
    `『${book}』 ${total}편의 전문을 한문 원문에서 바로 우리말로 옮겨 한 글에 모았습니다.`,
    '여기에는 우리말 번역만 이어 싣습니다. 한문 원문과 독음, 해설은 편 제목 아래 링크의 글에서 볼 수 있습니다.',
    '글자를 하나씩 옮기는 직역 대신 뜻이 바로 읽히는 우리말로 옮겼고, 책의 뼈대가 되는 용어는 그대로 살렸습니다.',
  ],
  site: 'https://feelandnote.com',
  // 블로그 카테고리: 위 칸 아래 책마다 한 칸(이름은 시리즈 설정의 book).
  category: '고전 전문번역',
  // 발행 태그: 네이버는 공백에서 태그를 가르므로 공백을 뺀다. 모아보기(ep 없음)는 편 태그를 빼고 「전 편」 태그를 단다.
  // 장을 묶은 편은 편 이름 대신 장마다 태그를 단다(「도덕경1장」…「도덕경6장」).
  tags: (book, ep) => [book, ...(ep ? [`${book}${ep.parts[0].no}편`, ...chapterTags(book, ep.parts[0].ko)] : [`${book}전편`]), `${book}해석`, `${book}번역`, `${book}원문`, `${book}전문`, '고전읽기', '고전함께읽기'].map(t => t.replace(/\s/g, '')),
  tocHeading: book => `『${book}』 전문 번역 차례`,
});

// 롱폼 대본·영상 프로젝트 폴더. 블로그 자산 폴더의 형제 폴더 video/longform이 기본이다.
export const longformDir = assets => process.env.LONGFORM_DIR ?? path.join(assets, '..', 'video', 'longform');

// 받침이 있으면 「을」, 없으면 「를」. 책 이름 끝 글자로 고른다.
export const objectParticle = word => { const c = word.trim().at(-1).charCodeAt(0) - 0xac00; return c >= 0 && c < 11172 && c % 28 ? '을' : '를'; };

function pad(n) { return String(n).padStart(2, '0'); }
// 장을 묶은 편 이름(「1~6장」)이면 [첫 장, 끝 장], 아니면 null.
function chapterRange(ko) { const m = /^(\d+)~(\d+)장$/.exec(ko ?? ''); return m && +m[1] < +m[2] ? [+m[1], +m[2]] : null; }
function chapterTags(book, ko) { const r = chapterRange(ko); return r ? Array.from({length: r[1] - r[0] + 1}, (_, i) => `${book}${r[0] + i}장`) : [`${book}${ko}`]; }
const digest = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const body = (text, extra = {}) => ({kind: 'text', text, role: 'body', align: 'left', bold: true, ...extra});
const lineText = line => {
  const text = String(line?.[1] ?? '').trim();
  if (!text || /\n/.test(text)) throw Error('대본 문장이 비었거나 줄바꿈이 있다: ' + JSON.stringify(line).slice(0, 80));
  return text;
};

export function classicTitle(book, ep, total) {
  const head = ep.parts?.[0];
  if (!head?.no || !head.ko || !head.han || !ep.sub) throw Error('편 번호·이름·한문 이름·소제목이 필요하다: ' + ep.slug);
  if (!Number.isInteger(total) || total < head.no) throw Error('시리즈 편 수가 필요하다: ' + ep.slug);
  return `[${book} ${CLASSIC_TRANSLATION.titleTag} ${CLASSIC_TRANSLATION.number(head.no, total)}] ${CLASSIC_TRANSLATION.chapterName(head.ko, ep.sub)}`;
}
const heading = text => ({kind: 'text', text, role: 'heading', align: 'center', size: CLASSIC_TRANSLATION.sectionSize});
// 구획 제목 바로 아래 글은 한 줄 띄워 제목에 붙지 않게 한다(인용 상자는 상자 여백이 맡는다).
const spaceUnderHeadings = ops => { ops.forEach((o, i) => { const next = ops[i + 1]; if (o.role === 'heading' && (next?.kind === 'text' || next?.kind === 'link') && !next.quote) next.gapBefore = true; }); return ops; };
const center = {align: 'center'};
// 대표 그림 뒤 첫 구분선 바로 아래에 목차를 끼운다: 「목차」 → 항목 인용 상자 → 구분선.
function insertContents(ops, items) {
  const at = ops.findIndex(o => o.kind === 'divider') + 1;
  ops.splice(at, 0, {kind: 'text', text: CLASSIC_TRANSLATION.contentsHeading, role: 'heading', align: 'center'}, ...items.map(text => body(text, {quote: 'contents'})), {kind: 'divider'});
}
// 대목 하나: 구절 번호 → 원문 띠 → 작은 독음(label 크기, label 기본 앞 빈 줄 없이 원문에 붙인다) → 남색 번역.
const passage = (i, n, han, text, eum) => {
  if (!eum?.[han]?.trim()) throw Error('독음이 없는 원문이다. <series>.eum.json에 넣는다: ' + han);
  return [{kind: 'text', text: CLASSIC_TRANSLATION.passageLabel(i, n), role: 'label', align: 'center', bold: true, ...CLASSIC_TRANSLATION.passage}, body(han, {...CLASSIC_TRANSLATION.han, ...center}),
    {kind: 'text', text: eum[han].trim(), role: 'label', align: 'center', bold: true, color: CLASSIC_TRANSLATION.eumColor, gapBefore: false}, body(text, {color: CLASSIC_TRANSLATION.translationColor, ...center})];
};
const lines = ep => ep.chapters.flatMap(c => c.lines ?? []);
const guide = (book, ep, total, sourceNote) => [...CLASSIC_TRANSLATION.guide(book, ep, total), sourceNote.trim()].map(text => body(text, {quote: 'guide'}));

/**
 * @param input.episode 대본 JSON
 * @param input.book 책 이름
 * @param input.contentId 사이트의 책 기록 id
 * @param input.hero {url:'file:///…', sha256}
 * @param input.cards [{line, type, url:'file:///…', sha256}] 세로 카드 그림. line은 대본 줄 순번(장을 이어 센 0부터)
 * @param input.readerCount 이 책을 기록한 공개 인물 수
 * @param input.toc [{slug, no, ko, sub, url?, opensOn?}] 시리즈 차례(열린 글은 url, 아직 안 열린 글은 공개 날짜 opensOn, 아직 쓰지 않은 편은 slug 없이 {no, ko})
 * @param input.video 유튜브 주소(없으면 넣지 않는다)
 * @param input.sourceNote 원문·주석 출처 한 문장(시리즈 설정)
 * @param input.introReplace {대본 줄 순번: [문단…]} 「들어가며」의 카드 없는 소개 줄을 블로그에만 싣는 문단으로 바꾼다(빈 배열이면 뺀다)
 * @param input.eum {원문 문장: 독음} 시리즈 독음 표
 */
export function compileClassicTranslation(input) {
  const {episode: ep, book, contentId, hero, cards = [], readerCount, toc, video = null, sourceNote, introReplace = {}, eum} = input;
  if (!ep?.slug || !Array.isArray(ep.chapters)) throw Error('대본이 필요하다');
  if (!hero?.url?.startsWith('file:') || !/^[0-9a-f]{64}$/.test(hero.sha256 ?? '')) throw Error('대표 그림 파일과 해시가 필요하다');
  if (!Number.isInteger(readerCount) || readerCount < 1) throw Error('이 책을 기록한 인물 수가 필요하다');
  if (!sourceNote?.trim() || !Array.isArray(toc) || !toc.some(t => t.slug === ep.slug)) throw Error('출처 문장과 이 편이 든 차례가 필요하다');
  const title = classicTitle(book, ep, toc.length), ops = [], all = lines(ep), total = all.filter(l => l[2]?.v?.t === 'readingKo').length;
  let n = 0; const section = name => heading(`${++n}. ${name}`);
  ops.push({kind: 'image', url: hero.url, sha256: hero.sha256, width: CLASSIC_TRANSLATION.heroWidth, role: 'hero', name: `${book} ${ep.part}`});
  if (video) ops.push({kind: 'link', text: `영상으로 보기 · 고전 함께읽기 『${book}』 ${ep.part}`, href: video, role: 'label', align: 'center', bold: true});
  ops.push({kind: 'divider'});
  const firstReading = all.findIndex(l => l[2]?.v?.t === 'readingStart');
  if (Object.entries(introReplace).some(([k, p]) => { const i = Number(k); return !Number.isInteger(i) || i < 0 || i >= firstReading || CLASSIC_TRANSLATION.cardTypes.includes(all[i][2]?.v?.t) || !Array.isArray(p); }))
    throw Error('바꿀 수 있는 줄은 본문 앞 카드 없는 소개 줄뿐이다: ' + ep.slug);
  let reading = 0, started = false;
  // 장을 묶은 편은 장마다 readingStart가 있다. 읽기 안내는 첫 장 앞에 한 번 싣고, 장마다 「1장 · 도와 이름」 소제목과 장 소개를 단다.
  const chapters = all.filter(l => l[2]?.v?.t === 'readingStart').length > 1;
  const chapterHeading = v => { const name = String(v.eyebrow ?? '').split('·').at(-1).trim(); if (!/^\d+장$/.test(name) || !v.title) throw Error('장 소제목은 eyebrow 끝이 「N장」이고 title이 있어야 한다: ' + ep.slug); return {kind: 'text', text: `${name} · ${v.title}`, role: 'heading', align: 'center'}; };
  for (const [at, line] of all.entries()) {
    const text = lineText(line), v = line[2]?.v ?? {}, card = cards.find(c => c.line === at);
    if (CLASSIC_TRANSLATION.cardTypes.includes(v.t) !== Boolean(card) || card && (card.type !== v.t || !card.url?.startsWith('file:') || !/^[0-9a-f]{64}$/.test(card.sha256 ?? '')))
      throw Error(`카드 그림이 대본과 맞지 않는다: ${ep.slug} ${at}번 줄(${v.t ?? '카드 없음'})`);
    if (at in introReplace) {
      if (introReplace[at].length && !ops.some(o => o.role === 'heading')) ops.push(section(CLASSIC_TRANSLATION.sections.intro));
      ops.push(...introReplace[at].map(t => body(lineText(['N', t]), {gapBefore: true})));
      continue;
    }
    const cardOp = card && {kind: 'image', url: card.url, sha256: card.sha256, width: CLASSIC_TRANSLATION.cardWidth, role: 'card', name: `${book} ${ep.part} ${at}번 줄 영상 카드`};
    if (v.t === 'readingStart') {
      // 본문 구획: 번호 제목 → 편 표지 카드 → 편 이름 풀이 → 읽기 안내 → 구절. 장을 묶은 편은 번호 제목 → 읽기 안내 → [장 소제목 → 장 소개 → 구절]…
      if (chapters) {
        if (!started) ops.push({kind: 'divider'}, section(CLASSIC_TRANSLATION.sections.reading), ...guide(book, ep, toc.length, sourceNote));
        ops.push(chapterHeading(v), body(text));
      } else ops.push({kind: 'divider'}, section(CLASSIC_TRANSLATION.sections.reading), ...(cardOp ? [cardOp] : []), body(text), ...guide(book, ep, toc.length, sourceNote));
      started = true;
      continue;
    }
    if (!started && !ops.some(o => o.role === 'heading')) ops.push(section(CLASSIC_TRANSLATION.sections.intro));
    if (v.t === 'readingKo') {
      if (!v.han?.trim()) throw Error('원문이 빠진 번역 문장: ' + text.slice(0, 30));
      // 원문은 바탕 띠를 깐 문단이다. 인용 상자를 연달아 넣으면 편집기 커서가 어긋난다(26.12.26 실측).
      ops.push(...passage(++reading, total, v.han.trim(), text, eum));
    } else ops.push(body(text, reading ? {color: CLASSIC_TRANSLATION.commentColor, gapBefore: true} : {gapBefore: true})); // 원문 앞 소개는 검정, 대목 해설은 회색
    if (cardOp) ops.push(cardOp);
  }
  if (!reading) throw Error('번역 문장이 없는 대본이다: ' + ep.slug);
  // 「맺으며」: 편 정리(대본 closing 문단) → 다음 편 예고(outro). 「1. 」로 시작하는 번호 문단이 이어지면 빈 줄 없이 붙여 목록으로 읽히게 한다(번호는 글자 그대로).
  const closing = ep.closing ?? [];
  if (!Array.isArray(closing) || closing.some(t => typeof t !== 'string' || !t.trim())) throw Error('맺음말(closing)은 빈 칸 없는 문단 배열이다: ' + ep.slug);
  const ending = [...closing, ...(ep.outro ? [ep.outro] : [])].map(t => lineText(['N', t])), item = t => /^\d+\. /.test(t);
  if (ending.length) ops.push({kind: 'divider'}, section(CLASSIC_TRANSLATION.sections.outro), ...ending.map((t, i) => body(t, i && !(item(t) && item(ending[i - 1])) ? {gapBefore: true} : {})));
  ops.push({kind: 'link', text: `『${book}』${objectParticle(book)} 읽은 인물 ${readerCount}명의 기록 보기`, href: `${CLASSIC_TRANSLATION.site}/content/${contentId}?category=book`, role: 'label', align: 'center', bold: true, gapBefore: true});
  ops.push({kind: 'divider'}, section(CLASSIC_TRANSLATION.tocHeading(book)));
  for (const t of toc) {
    const text = `${CLASSIC_TRANSLATION.number(t.no, toc.length)} ${CLASSIC_TRANSLATION.chapterName(t.ko, t.sub)}` + (t.slug === ep.slug ? ' (이 글)' : !t.slug ? ' · 준비 중' : !t.url && t.opensOn ? ` · ${t.opensOn} 공개` : '');
    ops.push(t.url && t.slug !== ep.slug ? {kind: 'link', text, href: t.url, role: 'body', align: 'left', bold: true} : body(text));
  }
  insertContents(ops, ops.filter(o => o.role === 'heading' && o.size).map(o => o.text.endsWith(CLASSIC_TRANSLATION.sections.reading) ? `${o.text} · 구절 ${total}개` : o.text));
  const sources = {episode: ep, readerCount, toc, video, sourceNote, introReplace, eum: lines(ep).filter(l => l[2]?.v?.t === 'readingKo').map(l => eum[l[2].v.han.trim()])};
  spaceUnderHeadings(ops);
  return {version: CLASSIC_TRANSLATION.version, kind: 'classic', slug: ep.slug, title, serviceUrl: `${CLASSIC_TRANSLATION.site}/content/${contentId}?category=book`, operations: ops, sourceHash: digest(sources), articleHash: digest({title, ops})};
}

/**
 * 모아보기: 개요 해설 + 전 편의 우리말 번역만 이어서(원문·독음·해설은 편 글에 있어 뺀다) + 편 글 링크. 개요에서 「다음 편」을 예고하는 영상 안내 문장은 뺀다.
 * @param input.overview 개요 대본, input.episodes [{episode, url?}] 차례대로
 */
export function compileClassicCollection(input) {
  const {overview, intro = [], episodes, book, contentId, hero, readerCount, sourceNote} = input;
  if (!overview?.seriesId || !intro.length || !episodes?.length) throw Error('개요 대본·「들어가며」 문단·편 대본이 필요하다');
  if (!hero?.url?.startsWith('file:') || !/^[0-9a-f]{64}$/.test(hero.sha256 ?? '')) throw Error('대표 그림 파일과 해시가 필요하다');
  if (!Number.isInteger(readerCount) || readerCount < 1 || !sourceNote?.trim()) throw Error('인물 수와 출처 문장이 필요하다');
  const title = `[${book} ${CLASSIC_TRANSLATION.titleTag} 전 ${episodes.length}편] 우리말 번역 모아보기`, ops = [];
  ops.push({kind: 'image', url: hero.url, sha256: hero.sha256, width: CLASSIC_TRANSLATION.heroWidth, role: 'hero', name: `${book} 전문 번역`}, {kind: 'divider'}, heading(CLASSIC_TRANSLATION.sections.intro));
  ops.push(...intro.map(t => body(lineText(['N', t]), {gapBefore: true})));
  ops.push(...guide(book, null, episodes.length, sourceNote));
  for (const {episode: ep, url} of episodes) {
    const head = ep.parts?.[0];
    if (!head?.no || !head.ko || !head.han || !ep.sub) throw Error('편 번호·이름·한문 이름·소제목이 필요하다: ' + ep.slug);
    ops.push({kind: 'divider'}, heading(`${CLASSIC_TRANSLATION.number(head.no, episodes.length)} ${CLASSIC_TRANSLATION.chapterName(head.ko, ep.sub)}`));
    if (url) ops.push({kind: 'link', text: `${head.no}편 원문·해설과 함께 읽기`, href: url, role: 'label', align: 'left', bold: true});
    // 번역문은 구절 번호 없이 왼쪽 정렬 남색 문단으로 이어 읽힌다.
    const ko = lines(ep).filter(l => l[2]?.v?.t === 'readingKo');
    if (!ko.length) throw Error('번역 문장이 없는 대본이다: ' + ep.slug);
    ops.push(...ko.map(line => body(lineText(line), {color: CLASSIC_TRANSLATION.translationColor, gapBefore: true})));
  }
  ops.push({kind: 'divider'});
  ops.push({kind: 'link', text: `『${book}』${objectParticle(book)} 읽은 인물 ${readerCount}명의 기록 보기`, href: `${CLASSIC_TRANSLATION.site}/content/${contentId}?category=book`, role: 'label', align: 'center', bold: true});
  insertContents(ops, ops.filter(o => o.role === 'heading' && o.size).map(o => o.text));
  const sources = {overview: overview.seriesId, intro, episodes, readerCount, sourceNote};
  spaceUnderHeadings(ops);
  return {version: CLASSIC_TRANSLATION.version, kind: 'classic', slug: overview.seriesId + '-all', title, serviceUrl: `${CLASSIC_TRANSLATION.site}/content/${contentId}?category=book`, operations: ops, sourceHash: digest(sources), articleHash: digest({title, ops})};
}

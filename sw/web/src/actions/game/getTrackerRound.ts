/*
  파일명: actions/game/getTrackerRound.ts
  기능: 미궁(인물등용) 게임 라운드 데이터 조회
  책임: 랜덤 셀럽 1명(등용 대상) + 스펙트럼 + 콘텐츠 + 현자 5명 일괄 조회
*/
"use server";

import { unstable_cache } from "next/cache";
import { CACHE_TAGS } from "@feelandnote/shared/constants/cache-tags";
import { NO_VERIFIED_QUOTE_EN, NO_VERIFIED_QUOTE_KO } from "@feelandnote/shared/constants/celeb-speech";
import { STATIC_REVALIDATE } from "@/lib/cache";
import { createStaticClient } from "@/lib/db/static";
import { selectAllPages } from "@feelandnote/shared/lib/paginate";
import { getLocale } from "next-intl/server";
import { getCountryNameAsync } from "@/lib/countries";
import type { Tables } from "@/types/database.generated";
import type { DialogueLines } from "@/lib/game/voice/types";
import { GAME_FIGURE_RULES, selectGameFigures } from "@/lib/game/figure-selection";
import { gameText } from "@/lib/game/text";
import { flattenLocales, type ContentLocaleRow, type TitleBadge } from "@/lib/utils/content-locale";

export interface TrackerContent {
  id: string;
  title: string;
  titleBadge: TitleBadge | null;
  creator: string | null;
  thumbnailUrl: string | null;
  type: string;
  review: string;
  /** 마스킹 전 원본 리뷰 (결과 화면용) */
  rawReview: string;
  sourceUrl: string | null;
}

export interface TrackerOption {
  id: string;
  nickname: string;
  avatarUrl: string | null;
  speechTone?: string | null;
  dialogueLines?: DialogueLines | null;
  hasVoice?: boolean;
  voiceV?: number;
  voiceSpeed?: number;
}

// fallback 경로 celebs 조회 행 — 소개는 선정된 1명만 별도 수신
type FallbackCelebRow = Pick<
  Tables<"celebs">,
  | "id" | "slug" | "nickname" | "nickname_en" | "profession" | "avatar_url"
  | "death_date" | "nationality" | "birth_date"
>;

// 오답 보기 celebs 조회 행
type DistractorRow = Pick<
  Tables<"celebs">,
  "id" | "nickname" | "nickname_en" | "avatar_url" | "profession" | "nationality" | "birth_date" | "death_date"
>;

// 옵션 인물 톤·음성 조회 행
type ToneRow = Pick<Tables<"celebs">, "id" | "speech_tone" | "has_voice" | "voice_v" | "voice_speed">;

// 리뷰 콘텐츠 celeb_contents 조회 행
type TrackerUcRow = Pick<Tables<"celeb_contents">, "content_id" | "review" | "review_en" | "source_url">;

// contents(content_locales) 조회 행
interface TrackerContentRow {
  id: string;
  type: string | null;
  content_locales: ContentLocaleRow[] | null;
}

// celeb_dialogues lines 조회 행
interface TrackerDialogueRow {
  celeb_id: string;
  lines: DialogueLines;
  lines_en: DialogueLines | null;
}

interface TrackerSpectrum {
  // 능력 (0~100)
  command: number;
  martial: number;
  intellect: number;
  charm: number;
  // 덕목 (0~100)
  temperance: number;
  diligence: number;
  reflection: number;
  courage: number;
  loyalty: number;
  benevolence: number;
  fairness: number;
  humility: number;
  // 성향 (-50~+50)
  pessimism_optimism: number;
  conservative_progressive: number;
  individual_social: number;
  cautious_bold: number;
}

export interface TrackerRound {
  celebId: string;
  celebSlug: string | null;
  nickname: string;
  profession: string;
  avatarUrl: string | null;
  nationality: string | null;
  birthDate: string | null;
  deathDate: string | null;
  nationalityLabel: string | null;
  bio: string | null;
  quote: string | null;
  spectrum: TrackerSpectrum;
  contents: TrackerContent[];
  options: TrackerOption[];
}

// 셀럽 이름을 블러 치환 (보호 단어 지정: 작품명, 작가명 등을 마스킹에서 제외)
function censorName(text: string, nickname: string, safeWords: string[] = []): string {
  if (!text || !nickname) return text;

  // 1. 보호 단어를 임시 플레이스홀더로 치환
  let result = text;
  const placeholders: string[] = [];
  
  // 긴 단어부터 치환하기 위해 길이순 정렬
  const sortedSafeWords = [...safeWords]
    .filter((word) => word && word.trim().length > 0)
    .sort((a, b) => b.length - a.length);

  sortedSafeWords.forEach((word, index) => {
    // word가 정규식 특수문자를 포함할 수 있으므로 escape
    const escapedWord = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const placeholder = `__SAFE_WORD_${index}__`;
    placeholders.push(word);
    result = result.replace(new RegExp(escapedWord, "gi"), placeholder);
  });

  // 2. 닉네임 블라인드 처리
  const escaped = nickname.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  result = result.replace(new RegExp(escaped, "gi"), "■■■");

  // 토큰별 치환 (성/이름 부분일치)
  const tokens = nickname.split(/\s+/).filter(Boolean);
  for (const token of tokens) {
    const esc = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (token.length >= 2) {
      // 2글자 이상: 앞쪽에 한글이나 영문/숫자가 없는 경우에만 치환 (부정형 후방 탐색 방어)
      const regexStr = `(?<![가-힣ㄱ-ㅎa-zA-Z0-9_])${esc}`;
      result = result.replace(new RegExp(regexStr, "gi"), "■■■");
    } else {
      // 1글자: 뒤에 조사/공백이 따라올 때만 치환 (기존 오탐 방지)
      result = result.replace(new RegExp(esc + "(?=[은는이가의를을에]|\\s|$)", "g"), "■■■");
    }
  }

  // 3. 임시 플레이스홀더를 원래 보호 단어로 복구
  placeholders.forEach((word, index) => {
    const placeholder = `__SAFE_WORD_${index}__`;
    result = result.replace(new RegExp(placeholder, "g"), word);
  });

  return result;
}

function playableQuote(value: string | null | undefined): string | null {
  const quote = value?.trim();
  return quote && quote !== NO_VERIFIED_QUOTE_KO && quote !== NO_VERIFIED_QUOTE_EN ? quote : null;
}

/**
 * id 목록을 나눠 in() 조회한다.
 * PostgREST는 in() 목록을 쿼리스트링에 싣는다 — id가 수백 개면 URL 길이 한도를 넘겨
 * 요청 자체가 실패(fetch failed)하므로 반드시 나눠 보낸다. 실측 한계는 300~460개 사이.
 */
const IN_CHUNK_SIZE = 200;

async function selectInChunks<T>(
  ids: string[],
  query: (chunk: string[]) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
): Promise<T[]> {
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += IN_CHUNK_SIZE) {
    chunks.push(ids.slice(i, i + IN_CHUNK_SIZE));
  }
  const results = await Promise.all(chunks.map((chunk) => query(chunk)));
  const rows: T[] = [];
  for (const { data, error } of results) {
    if (error) throw new Error(error.message);
    if (data) rows.push(...data);
  }
  return rows;
}

/** next-intl 로케일 기반 한국어 우선 여부 판별 */
async function isKoreanLocale(): Promise<boolean> {
  try {
    const locale = await getLocale();
    return locale === "ko";
  } catch {
    return true;
  }
}

// 한 묶음의 감상도 1,000행을 넘을 수 있어 묶음마다 끝까지 받는다
const REVIEW_CELEBS_PER_QUERY = 75;

// 등용 후보 전체 조회 캐시 — exclude 필터·랜덤 선택은 캐시 밖에서 수행 (라운드 고정 방지)
const getCachedTrackerCandidates = unstable_cache(
  async () => {
    const db = createStaticClient();
    // 자격 있는 셀럽 목록 조회 (퍼블릭 도메인 + spectrum + 감상평 4건 + 한마디)
    const rows = await selectAllPages<FallbackCelebRow>((from, to) => db
      .rpc("get_tracker_candidates", { exclude_ids: [] })
      .order("id").range(from, to)
      .overrideTypes<FallbackCelebRow[], { merge: false }>());
    return selectGameFigures(rows, (row) => row);
  },
  ["tracker-candidates-historical-v2-consumption"],
  // get_tracker_candidates: celebs + celeb_persona + 감상문 + 한마디 조건
  { revalidate: STATIC_REVALIDATE, tags: [CACHE_TAGS.CELEBS, CACHE_TAGS.CONTENTS, CACHE_TAGS.DIALOGUES, CACHE_TAGS.SPECTRUM] }
);

export async function getTrackerRound(
  excludeIds: string[] = []
): Promise<TrackerRound | null> {
  const safeIds = Array.isArray(excludeIds) ? excludeIds : [];
  const db = createStaticClient();

  // 1. 자격 있는 셀럽 목록 조회 (캐시) — RPC가 없으면 직접 쿼리
  let allCandidates;
  try {
    allCandidates = await getCachedTrackerCandidates();
  } catch (e) {
    console.error(
      "[getTrackerRound] RPC 실패, fallback 사용:",
      e instanceof Error ? e.message : String(e)
    );
    return getTrackerRoundFallback(safeIds);
  }

  const excludeSet = new Set(safeIds);
  const candidates = allCandidates.filter((c: { id: string }) => !excludeSet.has(c.id));
  if (candidates.length === 0) return null;

  // 랜덤 선택
  const chosen = candidates[Math.floor(Math.random() * candidates.length)];
  const preferKo = await isKoreanLocale();
  const resolve = (en: string | null | undefined, ko: string | null | undefined) =>
    preferKo ? (ko || en || null) : (en || ko || null);

  // 한마디와 소개는 선정된 1명만 수신
  const [{ data: chosenDialogue }, { data: chosenTexts }] = await Promise.all([
    db
      .from("celeb_dialogues")
      .select("quote:lines->>quote, quote_en:lines_en->>quote")
      .eq("celeb_id", chosen.id)
      .maybeSingle(),
    db
      .from("celebs")
      .select("bio, bio_en")
      .eq("id", chosen.id)
      .maybeSingle(),
  ]);
  const chosenQuote = resolve(
    playableQuote((chosenDialogue as { quote_en?: string | null } | null)?.quote_en),
    playableQuote((chosenDialogue as { quote?: string | null } | null)?.quote)
  );

  return buildRound(db, chosen.id, chosen.slug ?? null,
    (resolve(chosen.nickname_en, chosen.nickname) ?? chosen.nickname) as string,
    chosen.profession ?? "other", chosen.avatar_url,
    chosen.nationality, chosen.birth_date, chosen.death_date,
    resolve(chosenTexts?.bio_en, chosenTexts?.bio),
    chosenQuote,
    preferKo);
}

// fallback 자격 셀럽 목록 캐시 — exclude 필터·랜덤 선택은 캐시 밖에서 수행
const getCachedFallbackEligible = unstable_cache(
  async (): Promise<FallbackCelebRow[]> => {
    const db = createStaticClient();

    // 자격 있는 셀럽 목록: spectrum + 감상평 4건 + 한마디 존재
    // 소개 전문은 여기서 받지 않는다 — 선정된 1명만 별도 수신 (egress 절감)
    // 1,000행 상한에 걸리므로 나눠 받는다(실측 1,148행 — 자르면 후보 148명이 조용히 탈락).
    const celebRows = await selectAllPages<FallbackCelebRow>((from, to) =>
      db
        .from("celebs")
        .select("id, slug, nickname, nickname_en, profession, avatar_url, death_date, nationality, birth_date")
        .eq("publication_status", "active")
        .not("death_date", "is", null)
        .order("id")
        .range(from, to)
        .overrideTypes<FallbackCelebRow[], { merge: false }>()
    );

    if (celebRows.length === 0) return [];

    const publicDomain = selectGameFigures(celebRows, (row) => row);

    // spectrum 존재 확인
    const celebIds = publicDomain.map((c) => c.id);
    const spectra = await selectInChunks<{ celeb_id: string }>(celebIds, (chunk) =>
      db.from("celeb_persona").select("celeb_id").in("celeb_id", chunk)
    );

    const spectrumSet = new Set(spectra.map((p) => p.celeb_id));

    const dialogueRows = await selectInChunks<{ celeb_id: string; quote: string | null; quote_en: string | null }>(celebIds, (chunk) =>
      db.from("celeb_dialogues")
        .select("celeb_id, quote:lines->>quote, quote_en:lines_en->>quote")
        .in("celeb_id", chunk)
    );
    const quoteSet = new Set(dialogueRows
      .filter((row) => playableQuote(row.quote) || playableQuote(row.quote_en))
      .map((row) => row.celeb_id));

    // 리뷰 있는 콘텐츠 4건 이상인 셀럽만 허용
    const reviewRows: { celeb_id: string }[] = [];
    for (let i = 0; i < celebIds.length; i += REVIEW_CELEBS_PER_QUERY) {
      const chunk = celebIds.slice(i, i + REVIEW_CELEBS_PER_QUERY);
      reviewRows.push(...await selectAllPages<{ celeb_id: string }>((from, to) => db
        .from("celeb_contents").eq('status', 'FINISHED')
        .select("celeb_id")
        .in("celeb_id", chunk)
        .not("review", "is", null)
        .neq("review", "")
        .order("id").range(from, to)));
    }

    const reviewCountMap = new Map<string, number>();
    for (const r of reviewRows) {
      reviewCountMap.set(r.celeb_id, (reviewCountMap.get(r.celeb_id) ?? 0) + 1);
    }
    const reviewSet = new Set(
      [...reviewCountMap.entries()].filter(([, count]) => count >= 4).map(([id]) => id)
    );

    return publicDomain.filter(
      (c) => spectrumSet.has(c.id) && reviewSet.has(c.id) && quoteSet.has(c.id)
    );
  },
  ["tracker-fallback-eligible-historical-v2-consumption"],
  // celebs + celeb_persona + celeb_contents(감상문 수) + celeb_dialogues(한마디)
  { revalidate: STATIC_REVALIDATE, tags: [CACHE_TAGS.CELEBS, CACHE_TAGS.CONTENTS, CACHE_TAGS.DIALOGUES, CACHE_TAGS.SPECTRUM] }
);

async function getTrackerRoundFallback(
  excludeIds: string[]
): Promise<TrackerRound | null> {
  const db = createStaticClient();

  const allEligible = await getCachedFallbackEligible();
  const safeExclude = Array.isArray(excludeIds) ? excludeIds : [];
  const excludeSet = new Set(safeExclude);
  const eligible = allEligible.filter((c) => !excludeSet.has(c.id));

  if (eligible.length === 0) return null;

  const chosen = eligible[Math.floor(Math.random() * eligible.length)];
  const preferKo = await isKoreanLocale();
  const resolve = (en: string | null | undefined, ko: string | null | undefined) =>
    preferKo ? (ko || en || null) : (en || ko || null);

  // 한마디와 소개는 선정된 1명만 수신
  const [{ data: chosenDialogue }, { data: chosenTexts }] = await Promise.all([
    db
      .from("celeb_dialogues")
      .select("quote:lines->>quote, quote_en:lines_en->>quote")
      .eq("celeb_id", chosen.id)
      .maybeSingle(),
    db
      .from("celebs")
      .select("bio, bio_en")
      .eq("id", chosen.id)
      .maybeSingle(),
  ]);
  const chosenQuote = resolve(
    playableQuote((chosenDialogue as { quote_en?: string | null } | null)?.quote_en),
    playableQuote((chosenDialogue as { quote?: string | null } | null)?.quote)
  );

  return buildRound(db, chosen.id, chosen.slug ?? null,
    (resolve(chosen.nickname_en, chosen.nickname) ?? chosen.nickname) as string,
    chosen.profession ?? "other", chosen.avatar_url,
    chosen.nationality, chosen.birth_date, chosen.death_date,
    resolve(chosenTexts?.bio_en, chosenTexts?.bio),
    chosenQuote,
    preferKo);
}

// 오답 보기 후보 풀 캐시 — 라운드 무관 고정 데이터 (제외할 정답 셀럽은 캐시 밖에서 필터)
const getCachedDistractorPool = unstable_cache(
  async (): Promise<DistractorRow[]> => {
    const db = createStaticClient();
    const data = await selectAllPages<DistractorRow>((from, to) => db
      .from("celebs")
      .select("id, nickname, nickname_en, avatar_url, profession, nationality, birth_date, death_date")
      .eq("publication_status", "active").not("death_date", "is", null)
      .order("id").range(from, to), GAME_FIGURE_RULES.candidateScanLimit);
    return selectGameFigures(data, (row) => row).slice(0, GAME_FIGURE_RULES.distractorPoolSize);
  },
  ["tracker-distractor-pool-historical-v2-consumption"],
  // celebs만 읽는다
  { revalidate: STATIC_REVALIDATE, tags: [CACHE_TAGS.CELEBS] }
);

async function buildRound(
  db: ReturnType<typeof createStaticClient>,
  celebId: string,
  celebSlug: string | null,
  nickname: string,
  profession: string,
  avatarUrl: string | null,
  nationality: string | null,
  birthDate: string | null,
  deathDate: string | null,
  bio: string | null,
  quote: string | null,
  preferKo: boolean = true
): Promise<TrackerRound | null> {
  // 2+3. 스펙트럼 + 리뷰 콘텐츠 병렬 조회
  const [{ data: spectrumData }, { data: ucData }] = await Promise.all([
    db
      .from("celeb_persona")
      .select(
        "command, martial, intellect, charm, temperance, diligence, reflection, courage, loyalty, benevolence, fairness, humility, pessimism_optimism, conservative_progressive, individual_social, cautious_bold"
      )
      .eq("celeb_id", celebId)
      .single(),
    db
      .from("celeb_contents").eq('status', 'FINISHED')
      .select("content_id, review, review_en, source_url")
      .eq("celeb_id", celebId)
      .not("review", "is", null)
      .neq("review", "")
      .limit(8),
  ]);

  if (!spectrumData) return null;

  const ucRows: TrackerUcRow[] = ucData ?? [];
  const contentIds = ucRows.map((uc) => uc.content_id);
  let contents: TrackerContent[] = [];

  if (contentIds.length > 0) {
    const { data: cData } = await db
      .from("contents")
      .select("id, type, content_locales(locale, title, creator, thumbnail_url, sources)")
      .in("id", contentIds);

    const reviewMap = new Map(
      ucRows.map((uc) => [uc.content_id, { review: uc.review as string, review_en: uc.review_en }])
    );
    const sourceUrlMap = new Map(
      ucRows.map((uc) => [uc.content_id, uc.source_url])
    );

    const contentRows: TrackerContentRow[] = cData ?? [];
    contents = contentRows
      .map((c) => {
        const flat = flattenLocales(c.content_locales, preferKo ? 'ko' : 'en', c.type);
        const title = flat.title;
        const creator = flat.creator;
        const thumbnailUrl = flat.thumbnail_url;
        const reviews = reviewMap.get(c.id);
        const raw = (preferKo ? (reviews?.review || reviews?.review_en) : (reviews?.review_en || reviews?.review)) ?? "";
        return {
          id: c.id,
          title,
          titleBadge: flat.title_badge,
          creator,
          thumbnailUrl,
          type: c.type ?? "BOOK",
          review: censorName(raw, nickname, [title, creator ?? ""]),
          rawReview: raw,
          sourceUrl: sourceUrlMap.get(c.id) ?? null,
        };
      })
      // 로케일 기반 정렬: 한국 접속 → 한글 제목 우선, 해외 접속 → 영문 제목 우선
      .sort((a, b) => {
        const aIsKo = /[가-힣]/.test(a.title);
        const bIsKo = /[가-힣]/.test(b.title);
        if (aIsKo !== bIsKo) return preferKo ? (aIsKo ? -1 : 1) : (aIsKo ? 1 : -1);
        return 0;
      });
  }

  // 4. 유사 인물 오답 보기 5명 (직군·국적·생몰년 유사도, 퍼블릭 도메인만)
  const poolRows = (await getCachedDistractorPool()).filter((d) => d.id !== celebId);

  const pool = selectGameFigures(poolRows, (row) => row);

  const birthYear = parseYear(birthDate);
  const deathYear = parseYear(deathDate);

  const scored = pool.map((d) => {
    let similarity = 0;
    // 직군 일치 +3
    if (d.profession === profession) similarity += 3;
    // 국적 일치 +2
    if (nationality && d.nationality === nationality) similarity += 2;
    // 생년 유사도 (50년 이내일수록 높음, 최대 +3)
    const dBirth = parseYear(d.birth_date);
    if (birthYear !== null && dBirth !== null) {
      const gap = Math.abs(birthYear - dBirth);
      if (gap <= 50) similarity += 3;
      else if (gap <= 150) similarity += 2;
      else if (gap <= 300) similarity += 1;
    }
    // 사망년 유사도 (최대 +2)
    const dDeath = parseYear(d.death_date);
    if (deathYear !== null && dDeath !== null) {
      const gap = Math.abs(deathYear - dDeath);
      if (gap <= 50) similarity += 2;
      else if (gap <= 150) similarity += 1;
    }
    return { ...d, similarity };
  });

  // 유사도 내림차순 정렬 후, 동점 내 랜덤 셔플
  scored.sort((a, b) => b.similarity - a.similarity || Math.random() - 0.5);
  const distractors = scored.slice(0, 5);

  const resolveNick = (en: string | null | undefined, ko: string) =>
    preferKo ? (ko || en || ko) : (en || ko);

  const rawOptions: TrackerOption[] = [
    { id: celebId, nickname, avatarUrl },
    ...distractors.map((d) => ({
      id: d.id,
      nickname: resolveNick(d.nickname_en, d.nickname as string),
      avatarUrl: d.avatar_url,
    })),
  ].sort(() => Math.random() - 0.5);

  const optionIds = rawOptions.map(o => o.id);
  const [{ data: tones }, { data: dialogues }] = await Promise.all([
    db.from("celebs").select("id, speech_tone, has_voice, voice_v, voice_speed").in("id", optionIds),
    // egress-allow: 게임 라운드가 4명 옵션의 21상황 × 3변형 대사를 모두 사용 (clash_attack 등)
    db.from("celeb_dialogues").select("celeb_id, lines, lines_en").in("celeb_id", optionIds)
  ]);

  const toneRows: ToneRow[] = tones ?? [];
  const dialogueRows: TrackerDialogueRow[] = dialogues ?? [];

  const toneMap = new Map<string, string>(toneRows.map(t => [t.id, t.speech_tone as string]));
  const dialogueMap = new Map<string, DialogueLines>(dialogueRows.map(d => [d.celeb_id,
    (!preferKo && d.lines_en) ? d.lines_en : d.lines
  ]));
  const voiceMap = new Map<string, { hasVoice: boolean; voiceV: number; voiceSpeed: number }>(toneRows.map(t => [t.id, { hasVoice: t.has_voice ?? false, voiceV: t.voice_v ?? 0, voiceSpeed: t.voice_speed ?? 1.0 }]));

  const options: TrackerOption[] = rawOptions.map(o => {
    const voice = voiceMap.get(o.id);
    return {
      ...o,
      speechTone: toneMap.get(o.id) ?? "composed",
      dialogueLines: dialogueMap.get(o.id) ?? null,
      hasVoice: voice?.hasVoice ?? false,
      voiceV: voice?.voiceV ?? 0,
      voiceSpeed: voice?.voiceSpeed ?? 1.0,
    };
  });

  const nationalityLabel = nationality ? await getCountryNameAsync(nationality) : null;
  const safeWords = Array.from(new Set(contents.flatMap(c => [c.title, c.creator]).filter(Boolean))) as string[];

  return {
    celebId,
    celebSlug,
    nickname,
    profession,
    avatarUrl,
    nationality,
    birthDate,
    deathDate,
    nationalityLabel,
    bio: bio ? censorName(gameText(bio), nickname, safeWords) : null,
    quote: quote ? censorName(gameText(quote), nickname, safeWords) : null,
    spectrum: spectrumData as TrackerSpectrum,
    contents,
    options,
  };
}

/** 날짜 문자열에서 연도 추출 (BC는 음수) */
function parseYear(date: string | null | undefined): number | null {
  if (!date || date === "") return null;
  if (date.startsWith("-")) {
    const n = parseInt(date.slice(1), 10);
    return isNaN(n) ? null : -n;
  }
  const match = date.match(/^(\d{1,4})/);
  return match ? parseInt(match[1], 10) : null;
}

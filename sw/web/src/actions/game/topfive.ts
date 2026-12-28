"use server";

/**
 * 상위 다섯 (Top Five) — 서버 액션
 *
 * DB에서 영향력 순위·콘텐츠 기록 수를 조회하여 퍼즐 풀을 조립한다.
 * 환경값이 없으면 체험 표본으로 돌아간다 (화면에 명시).
 *
 * 스냅샷 전략: 날짜 포함 캐시 키로 7일간 고정.
 * 한 판 중간에 순위가 바뀌지 않는다.
 */

import { unstable_cache } from "next/cache";
import { getLocale } from "next-intl/server";
import { CACHE_TAGS } from "@feelandnote/shared/constants/cache-tags";
import { selectAllPages } from "@feelandnote/shared/lib/paginate";
import { STATIC_REVALIDATE } from "@/lib/cache";
import { selectGameFigures } from "@/lib/game/figure-selection";
import { createStaticClient } from "@/lib/db/static";
import type { TopFivePool } from "@/components/features/game/topfive/engine";
import type { CategoryType, TopFiveCandidate, TopFivePuzzle } from "@/components/features/game/topfive/types";
import { CANDIDATES_COUNT } from "@/components/features/game/topfive/types";

// ──────────────────── 타입 ────────────────────

interface InfluenceRow {
  celeb_id: string;
  total_score: number;
  celeb: {
    nickname: string;
    nickname_en: string | null;
    profession: string | null;
    death_date: string | null;
  } | null;
}

interface FactionRow {
  id: string;
  name: string;
  name_en: string | null;
}

interface FactionAssignmentRow {
  celeb_id: string;
  lv2_id: string;
}

// ──────────────────── 직군별 영향력 순위 퍼즐 ────────────────────

const PROFESSION_META: Record<string, { ko: string; en: string }> = {
  scientist: { ko: "과학자 영향력 순위", en: "Most Influential Scientists" },
  author: { ko: "작가 영향력 순위", en: "Most Influential Authors" },
  leader: { ko: "지도자 영향력 순위", en: "Most Influential Leaders" },
  entrepreneur: { ko: "기업가 영향력 순위", en: "Most Influential Entrepreneurs" },
  musician: { ko: "음악가 영향력 순위", en: "Most Influential Musicians" },
  visual_artist: { ko: "시각예술가 영향력 순위", en: "Most Influential Visual Artists" },
  commander: { ko: "군사 지휘관 영향력 순위", en: "Most Influential Commanders" },
  politician: { ko: "정치인 영향력 순위", en: "Most Influential Politicians" },
  director: { ko: "감독 영향력 순위", en: "Most Influential Directors" },
  humanities_scholar: { ko: "인문학자 영향력 순위", en: "Most Influential Humanities Scholars" },
  social_scientist: { ko: "사회과학자 영향력 순위", en: "Most Influential Social Scientists" },
};

/** 태그 기반 퍼즐을 생성할 수 있는 최소 영향력 보유 인원 (정답 5명) */
const MIN_FACTION_MEMBERS_WITH_INFLUENCE = 5;

/** 점수 내림차순 목록에서 i번째의 순위와, 점수가 같은 인물들이 함께 차지하는 순위 구간 */
function rankWithTies(scores: readonly number[], i: number) {
  return {
    rank: i + 1,
    tieFrom: scores.indexOf(scores[i]) + 1,
    tieTo: scores.lastIndexOf(scores[i]) + 1,
    isAnswer: i < 5,
  };
}

async function fetchTopFivePool(locale: string): Promise<TopFivePool> {
  const db = createStaticClient();

  // 1) 영향력 순위를 직군별로 조회 (상위 2000명)
  // .limit(2000)을 걸어도 PostgREST가 1,000행에서 자른다 — 상위 2,000명까지 나눠 받고, 동점이 페이지 사이에서 흔들리지 않게 인물 id까지 정렬한다
  const influenceRows = await selectAllPages<InfluenceRow>((from, to) => db
    .from("celeb_influence")
    .select(`
      celeb_id,
      total_score,
      celeb:celebs!celeb_influence_celebs_fkey!inner (
        nickname, nickname_en, profession, death_date
      )
    `)
    .eq("celeb.publication_status", "active")
    .order("total_score", { ascending: false })
    .order("celeb_id", { ascending: true })
    .range(from, to)
    .overrideTypes<InfluenceRow[], { merge: false }>(), 2000);

  const influences = selectGameFigures(influenceRows, (row) => row.celeb);

  if (influences.length === 0) throw new Error("No influence data");

  // ── 직군별 퍼즐 ──
  const byProfession = new Map<string, InfluenceRow[]>();
  for (const row of influences) {
    const prof = row.celeb?.profession;
    if (!prof) continue;
    const arr = byProfession.get(prof) ?? [];
    arr.push(row);
    byProfession.set(prof, arr);
  }

  const puzzles: TopFivePuzzle[] = [];

  for (const [profession, rows] of byProfession) {
    if (rows.length < CANDIDATES_COUNT) continue;
    const meta = PROFESSION_META[profession];
    if (!meta) continue;

    const topRows = rows.slice(0, CANDIDATES_COUNT);
    const candidates: TopFiveCandidate[] = topRows.map((row, i) => ({
      id: row.celeb_id,
      label: locale === "en"
        ? (row.celeb?.nickname_en || row.celeb?.nickname || "")
        : (row.celeb?.nickname || ""),
      ...rankWithTies(rows.map((r) => r.total_score), i),
    }));

    puzzles.push({
      dateKey: "",
      categoryType: "profession_influence" as CategoryType,
      categoryLabel: locale === "en" ? meta.en : meta.ko,
      categoryLabelEn: meta.en,
      candidates,
    });
  }

  // ── 세력별 영향력 순위 퍼즐 ──
  // 세력 소속 인물 중 영향력 점수 보유 5명 이상인 세력만 퍼즐로 생성
  const factions = await selectAllPages<FactionRow>((from, to) => db
    .from("faction_lv2")
    .select("id, name, name_en")
    .eq("is_featured", true)
    .order("id", { ascending: true })
    .range(from, to)
    .overrideTypes<FactionRow[], { merge: false }>());

  // 배정이 3천 행을 넘는다. .limit(5000)을 걸어도 1,000행에서 잘려 진영 퍼즐 인원이 모자랐다 — 나눠 받는다
  const assignments = await selectAllPages<FactionAssignmentRow>((from, to) => db
    .from("faction_members")
    .select("celeb_id, lv2_id")
    .eq("hidden", false)
    .order("id", { ascending: true })
    .range(from, to)
    .overrideTypes<FactionAssignmentRow[], { merge: false }>());

  if (factions && assignments) {
    // 영향력 맵 (celeb_id → { score, nickname, nickname_en })
    const influenceMap = new Map(
      influences.map((r) => [
        r.celeb_id,
        {
          score: r.total_score,
          nickname: r.celeb?.nickname ?? "",
          nicknameEn: r.celeb?.nickname_en ?? r.celeb?.nickname ?? "",
        },
      ])
    );

    // 세력별 영향력 보유 멤버
    const factionMembers = new Map<string, { id: string; score: number; nickname: string; nicknameEn: string }[]>();
    for (const a of assignments) {
      const inf = influenceMap.get(a.celeb_id);
      if (!inf || inf.score <= 0) continue;
      const arr = factionMembers.get(a.lv2_id) ?? [];
      arr.push({ id: a.celeb_id, score: inf.score, nickname: inf.nickname, nicknameEn: inf.nicknameEn });
      factionMembers.set(a.lv2_id, arr);
    }

    for (const faction of factions) {
      const members = factionMembers.get(faction.id);
      if (!members || members.length < MIN_FACTION_MEMBERS_WITH_INFLUENCE) continue;

      // 영향력 순으로 정렬
      const sorted = [...members].sort((a, b) => b.score - a.score);
      // 후보 수: 최대 CANDIDATES_COUNT, 최소 members 수
      const candidateCount = Math.min(sorted.length, CANDIDATES_COUNT);
      const topSorted = sorted.slice(0, candidateCount);

      const candidates: TopFiveCandidate[] = topSorted.map((m, i) => ({
        id: m.id,
        label: locale === "en" ? m.nicknameEn : m.nickname,
        ...rankWithTies(sorted.map((r) => r.score), i),
      }));

      const labelKo = `${faction.name} 영향력 순위`;
      const labelEn = `Most Influential in ${faction.name_en || faction.name}`;

      puzzles.push({
        dateKey: "",
        categoryType: "faction_influence" as CategoryType,
        categoryLabel: locale === "en" ? labelEn : labelKo,
        categoryLabelEn: labelEn,
        candidates,
      });
    }
  }

  if (puzzles.length === 0) throw new Error("Not enough data for puzzles");

  return { puzzles };
}

// ──────────────────── 캐시 래퍼 ────────────────────

const getTopFivePoolCached = unstable_cache(
  fetchTopFivePool,
  ["topfive-game-pool-historical-v3-ties"],
  { revalidate: STATIC_REVALIDATE, tags: [CACHE_TAGS.CELEBS] }
);

// ──────────────────── 공개 API ────────────────────

export interface TopFiveDataResult {
  pool: TopFivePool;
  isFixture: boolean;
}

export async function getTopFiveData(): Promise<TopFiveDataResult> {
  const locale = await getLocale();

  // 연대 정보가 없는 표본으로 자동 대체하면 공통 선발 조건을 우회한다.
  return { pool: await getTopFivePoolCached(locale), isFixture: false };
}

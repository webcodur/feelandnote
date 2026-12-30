/*
  펼침 보기의 작품 소개·메타데이터를 가져오며, 책장은 바로 다음 작품도 준비한다.
  작품 카드 선택은 지연하지 않고, 현재 작품의 소개·메타데이터 응답만 준비해 내보낸다.
*/
"use client";

import { startTransition, useCallback, useEffect, useRef, useState } from "react";
import { useLocale } from "next-intl";

import { getContentBriefResult, type ContentBrief, type ContentBriefResult } from "@/actions/contents/getContentBrief";
import { beginOperation } from "@/lib/analytics/operation";
import { useNearSection } from "@/components/ui/pending/nearSection";
import { RequestTimeoutError, withTimeout } from "@/lib/withTimeout";

const MAX_REQUEST_ATTEMPTS = 3;
const RETRY_DELAY_MS = 250;

type SettledBriefEntry = ContentBriefResult;

type BriefEntry = { status: "loading" } | SettledBriefEntry;

type CommittedBrief = SettledBriefEntry & {
  cacheKey: string;
  contentId: string;
  locale: string;
};

export interface ContentBriefState {
  /** 마지막으로 준비된 작품 소개의 ID. 최초 요청 전에는 null이다. */
  contentId: string | null;
  brief: ContentBrief | null;
  /** 요청 대상의 소개가 아직 준비되지 않았을 때 true다. */
  isLoading: boolean;
  /** 소개가 없는 것이 아니라 요청 자체가 끝내 실패했을 때 true다. */
  hasError: boolean;
  retry: () => void;
}

/**
 * `at` 작품을 요청한다. 책장은 prefetchNext로 바로 다음 작품도 준비한다.
 * 빠른 연속 선택에서는 마지막 요청 키와 일치하는 소개만 현재 결과로 승격한다.
 */
export function useContentBrief(
  contentIds: string[],
  at: number,
  activeContentId: string | null,
  isActiveContent: (contentId: string) => boolean,
  enabled = true,
  initialBrief?: ContentBrief | null,
  prefetchNext = false,
  contentLocale?: string,
): ContentBriefState {
  const displayLocale = useLocale();
  const isNear = useNearSection();
  const locale = contentLocale ?? displayLocale;
  const initialContentId = initialBrief?.contentId ?? null;
  const initialCacheKey = initialContentId ? `${locale}:${initialContentId}` : null;
  const canCommitInitial = initialBrief != null
    && initialContentId === activeContentId
    && contentIds[at] === activeContentId;
  const entriesRef = useRef<Map<string, BriefEntry>>(
    new Map(
      initialCacheKey && initialBrief != null && !initialBrief.enrichmentPending
        ? [[initialCacheKey, { status: "ready", brief: initialBrief } as SettledBriefEntry]]
        : [],
    ),
  );
  const pendingRef = useRef<Map<string, Promise<SettledBriefEntry>>>(new Map());
  const activeKeyRef = useRef<string | null>(
    canCommitInitial && initialCacheKey ? initialCacheKey : null,
  );
  const [committed, setCommitted] = useState<CommittedBrief | null>(() => (
    canCommitInitial && initialContentId && initialCacheKey && initialBrief != null
      ? {
          status: "ready",
          brief: initialBrief,
          cacheKey: initialCacheKey,
          contentId: initialContentId,
          locale,
        }
      : null
  ));
  const [retryToken, setRetryToken] = useState(0);

  const load = useCallback(
    (contentId: string, retryFailed: boolean): Promise<SettledBriefEntry> => {
      const cacheKey = `${locale}:${contentId}`;
      const pending = pendingRef.current.get(cacheKey);
      if (pending) return pending;

      const current = entriesRef.current.get(cacheKey);
      if (current?.status === "ready") return Promise.resolve(current);
      if (current?.status === "failed" && !retryFailed) return Promise.resolve(current);

      entriesRef.current.set(cacheKey, { status: "loading" });
      const request = (async (): Promise<SettledBriefEntry> => {
        const finish = beginOperation("content_brief", retryFailed ? "selected" : "prefetch");
        for (let attempt = 1; attempt <= MAX_REQUEST_ATTEMPTS; attempt += 1) {
          try {
            const entry = await withTimeout(getContentBriefResult(contentId, locale));
            entriesRef.current.set(cacheKey, entry);
            if (entry.status === "failed") finish("failure", "request");
            else finish(entry.brief ? "success" : "empty");
            return entry;
          } catch (error) {
            // 이미 상한까지 기다렸으면 또 기다리게 하지 않고 재시도 단추를 세운다.
            if (attempt < MAX_REQUEST_ATTEMPTS && !(error instanceof RequestTimeoutError)) {
              await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS * attempt));
              continue;
            }

            // 실패도 완료 상태로 승격해 본문이 영구 aria-busy에 갇히지 않게 한다.
            // 이 항목을 떠났다가 다시 선택하면 retryFailed 경로에서 다시 요청한다.
            const entry: SettledBriefEntry = { status: "failed", brief: null };
            entriesRef.current.set(cacheKey, entry);
            finish("failure", "request");
            console.error("[useContentBrief]", contentId, error);
            return entry;
          }
        }

        // 반복문은 항상 return하지만 타입 수준에서도 완료 상태를 보장한다.
        return { status: "failed", brief: null };
      })().finally(() => {
        pendingRef.current.delete(cacheKey);
      });
      pendingRef.current.set(cacheKey, request);
      return request;
    },
    [locale],
  );

  const retry = useCallback(() => {
    if (!enabled || !activeContentId) return;
    const cacheKey = `${locale}:${activeContentId}`;
    entriesRef.current.delete(cacheKey);
    setCommitted((current) => current?.cacheKey === cacheKey ? null : current);
    setRetryToken((current) => current + 1);
  }, [activeContentId, enabled, locale]);

  useEffect(() => {
    const currentId = contentIds[at];
    // useDeferredValue가 아직 이전 선택을 가리키는 동안에는 중간 요청을 승격하지 않는다.
    // 선택이 다시 바뀌면 cleanup이 이전 응답의 카드 커밋도 취소한다.
    if (!isNear || !enabled || !currentId || currentId !== activeContentId) return;

    const currentKey = `${locale}:${currentId}`;
    let cancelled = false;
    activeKeyRef.current = currentKey;
    void load(currentId, true).then((entry) => {
      if (
        cancelled
        || activeKeyRef.current !== currentKey
        || !isActiveContent(currentId)
      ) return;
      startTransition(() => {
        setCommitted((current) => (
          isActiveContent(currentId)
            ? {
                ...entry,
                cacheKey: currentKey,
                contentId: currentId,
                locale,
              }
            : current
        ));
      });
    });

    return () => {
      cancelled = true;
    };
  }, [activeContentId, at, contentIds, enabled, isActiveContent, isNear, load, locale, retryToken]);

  useEffect(() => {
    if (!isNear || !enabled || !prefetchNext || contentIds.length <= 1 || contentIds[at] !== activeContentId) return;
    const nextId = contentIds[(at + 1) % contentIds.length];
    if (nextId) void load(nextId, false);
  }, [activeContentId, at, contentIds, enabled, isNear, load, prefetchNext]);

  const activeKey = activeContentId ? `${locale}:${activeContentId}` : null;
  const localeCommitted = committed?.locale === locale ? committed : null;
  const isCurrent = activeKey != null && localeCommitted?.cacheKey === activeKey;
  return {
    contentId: localeCommitted?.contentId ?? null,
    brief: localeCommitted?.brief ?? null,
    isLoading: enabled && activeKey != null && (!isCurrent
      || (localeCommitted?.status === "ready"
        && !!localeCommitted.brief?.enrichmentPending && !localeCommitted.brief.description)),
    hasError: enabled && isCurrent && localeCommitted?.status === "failed",
    retry,
  };
}

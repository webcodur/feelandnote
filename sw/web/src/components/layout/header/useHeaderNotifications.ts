/*
  파일명: /components/layout/header/useHeaderNotifications.ts
  기능: 헤더 알림 데이터 — 목록·미읽음 수·주기적 갱신·읽음 처리
  책임: 조회와 상태만 쥔다. 화면 이동은 호출자가 정한다.
*/ // ------------------------------

"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { createClient } from "@/lib/db/client";

export interface HeaderNotification {
  id: string;
  type: string;
  message: string;
  link: string | null;
  is_read: boolean;
  created_at: string | null;
}

// 헤더에서 사용하는 필드만 — egress 절감
const NOTIFICATION_BRIEF_COLUMNS = "id, type, message, link, is_read, created_at";

/** memberId: 서버 레이아웃이 확인해 넘긴 로그인 회원. 브라우저에서 로그인을 다시 묻지 않는다. 접근 권한은 DB의 RLS가 쥔다. */
export function useHeaderNotifications(memberId: string | null) {
  const [notifications, setNotifications] = useState<HeaderNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(memberId !== null);

  const db = useMemo(() => createClient(), []);

  useEffect(() => {
    if (!memberId) return;
    let cancelled = false;
    let refreshing = false;

    const refresh = async () => {
      if (cancelled || refreshing || document.visibilityState === "hidden") return;
      refreshing = true;
      try {
        const { data } = await db
          .from("member_notifications")
          .select(NOTIFICATION_BRIEF_COLUMNS)
          .eq("member_id", memberId)
          .order("created_at", { ascending: false })
          .limit(20);
        if (cancelled) return;
        if (data) {
          setNotifications(data as HeaderNotification[]);
          setUnreadCount((data as HeaderNotification[]).filter((n) => !n.is_read).length);
        }
      } finally {
        refreshing = false;
        if (!cancelled) setLoading(false);
      }
    };

    void refresh();
    // Oracle DB에는 Realtime 서버가 없다. 열린 탭에서만 REST로 갱신한다.
    const timer = window.setInterval(() => { void refresh(); }, 60_000);
    const onVisible = () => { void refresh(); };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [db, memberId]);

  const markRead = useCallback(async (notif: HeaderNotification) => {
    if (!notif.is_read) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, is_read: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));

      await db.from("member_notifications").update({ is_read: true }).eq("id", notif.id);
    }
  }, [db]);

  const markAllRead = useCallback(async () => {
    if (!memberId) return;

    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);

    await db
      .from("member_notifications")
      .update({ is_read: true })
      .eq("member_id", memberId)
      .eq("is_read", false);
  }, [db, memberId]);

  return { notifications, unreadCount, loading, markRead, markAllRead };
}

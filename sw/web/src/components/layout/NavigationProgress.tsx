/*
  파일명: /components/layout/NavigationProgress.tsx
  기능: 링크를 누른 순간부터 다음 화면이 뜰 때까지 화면 맨 위에 진행 막대를 보인다
  책임: 시작은 instrumentation-client.ts가 알리고, 여기서는 막대를 그리고 새 주소가 뜨면 거둔다.
*/ // ------------------------------
"use client";

import { Suspense, useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Z_INDEX } from "@/constants/zIndex";
import { finishNavigationPending } from "@/lib/navigation/navigationPending";
import styles from "./NavigationProgress.module.css";

function FinishOnArrival() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  useEffect(finishNavigationPending, [pathname, search]);
  return null;
}

export default function NavigationProgress() {
  return <>
    <div aria-hidden="true" data-navigation-progress className={styles.bar} style={{ zIndex: Z_INDEX.notification }} />
    {/* 주소 조건은 브라우저에서만 읽는다. 감싸지 않으면 미리 굳힌 화면 전체가 브라우저 렌더로 밀린다. */}
    <Suspense fallback={null}><FinishOnArrival /></Suspense>
  </>;
}

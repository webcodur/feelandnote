import { startNavigationPending } from "@/lib/navigation/navigationPending";

/** Next가 링크·버튼 이동을 시작할 때 부른다. 링크마다 표시를 달지 않아도 누르는 즉시 막대가 뜬다. */
export function onRouterTransitionStart(url: string) {
  startNavigationPending(url);
}

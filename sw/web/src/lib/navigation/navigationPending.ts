/** 다음 화면을 기다리는 동안 html에 붙는 표식. 표시 막대(NavigationProgress)가 이 값을 보고 나타난다. */
const ATTRIBUTE = "data-navigating";
/** 주소가 끝내 바뀌지 않는 이동(취소·같은 화면으로 되돌림)에서 막대가 남지 않게 한다. */
const GIVE_UP_MS = 10_000;

let timer: ReturnType<typeof setTimeout> | undefined;

/** 같은 화면 안의 이동(목차·해시)과 이미 주소가 바뀐 뒤로 가기는 기다릴 화면이 없다. */
export function leavesCurrentPage(url: string, current: string): boolean {
  const next = new URL(url, current);
  const now = new URL(current);
  return next.origin !== now.origin || next.pathname !== now.pathname || next.search !== now.search;
}

export function startNavigationPending(url: string) {
  clearTimeout(timer);
  if (!leavesCurrentPage(url, window.location.href)) { finishNavigationPending(); return; }
  document.documentElement.setAttribute(ATTRIBUTE, "");
  timer = setTimeout(finishNavigationPending, GIVE_UP_MS);
}

export function finishNavigationPending() {
  clearTimeout(timer);
  document.documentElement.removeAttribute(ATTRIBUTE);
}

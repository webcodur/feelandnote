// 천도 — 자바스크립트가 색을 쥐어야 하는 자리(지도 SVG·막대·세력 색 섞기)용. 값은 globals.css의 --color-cd-* 토큰이 쥔다.
// 클래스로 적을 수 있는 곳은 text-cd-gold처럼 토큰 클래스를 쓴다.

export const INK = {
  bg: 'var(--color-cd-bg)',
  panel: 'var(--color-cd-panel)',
  raised: 'var(--color-cd-raised)',
  line: 'var(--color-cd-line)',
  lineStrong: 'var(--color-cd-line-strong)',
  hair: 'var(--color-cd-hair)',
  gold: 'var(--color-cd-gold)',
  goldBright: 'var(--color-cd-gold-bright)',
  goldDim: 'var(--color-cd-gold-dim)',
  ink: 'var(--color-cd-ink)',
  text: 'var(--color-cd-text)',
  sub: 'var(--color-cd-sub)',
  mute: 'var(--color-cd-mute)',
  seal: 'var(--color-cd-seal)',
  sealBright: 'var(--color-cd-seal-bright)',
  sealText: 'var(--color-cd-seal-text)',
  jade: 'var(--color-cd-jade)',
  jadeText: 'var(--color-cd-jade-text)',
  warn: 'var(--color-cd-warn)',
  walls: 'var(--color-cd-walls)',
  farm: 'var(--color-cd-farm)',
  sea: 'var(--color-cd-sea)',
  ocean: 'var(--color-cd-ocean)',
  land: 'var(--color-cd-land)',
} as const

/** 색을 흐리게 — 토큰이든 세력 색(#rrggbb)이든 받는다 */
export function alpha(color: string, a: number): string {
  return `color-mix(in srgb, ${color} ${Math.round(a * 100)}%, transparent)`
}

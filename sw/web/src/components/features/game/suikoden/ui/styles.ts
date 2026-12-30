// 천도 v2 — 게임 층 안에서만 쓰는 움직임. 모두 .cheondo-root 아래로 묶는다.

const CHEONDO_CSS = `
.cheondo-root { font-feature-settings: "tnum" 0; -webkit-tap-highlight-color: transparent; word-break: keep-all; overflow-wrap: break-word; }
.cheondo-root :is(button, a, select, label, [role="button"]) { touch-action: manipulation; }
.cheondo-root svg.touch-none [role="button"] { touch-action: none; }
/* 누름 — 손을 대는 즉시 가라앉는다 */
.cheondo-root :is(button:not(:disabled):not([aria-disabled="true"]), a):active { filter: brightness(.78); }
/* 자판으로 옮겨 왔을 때만 금빛 테두리 */
.cheondo-root :is(button, a, select, [tabindex="0"]):not(g):focus-visible { outline: 2px solid var(--color-cd-gold-bright); outline-offset: 1px; }
/* 음악 재생기 버튼은 사이트 것이라 그림이 32px다 — 누르는 자리만 칸(44px)만큼 넓힌다 */
.cheondo-root [data-music-slot] > button { position: relative; }
.cheondo-root [data-music-slot] > button::before { content: ""; position: absolute; inset: -6px; }
.cheondo-root ::selection { background: var(--color-cd-line-strong); }
@keyframes cheondo-toast-in { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: none; } }
.cheondo-root .cheondo-toast { animation: cheondo-toast-in 180ms ease-out; }
@keyframes cheondo-pulse { 0% { opacity: .9; transform: scale(.75); } 100% { opacity: 0; transform: scale(1.35); } }
.cheondo-root .cheondo-pulse { transform-box: fill-box; transform-origin: center; animation: cheondo-pulse 1.6s ease-out infinite; }
@keyframes cheondo-spin { to { transform: rotate(360deg); } }
.cheondo-root .cheondo-spin { transform-box: fill-box; transform-origin: center; animation: cheondo-spin 9s linear infinite; }
.cheondo-root .cheondo-map[data-moving] :is(.cheondo-pulse, .cheondo-spin) { animation-play-state: paused; }
@keyframes cheondo-breathe { 0%,100% { opacity: .55; } 50% { opacity: 1; } }
.cheondo-root .cheondo-breathe { animation: cheondo-breathe 2.4s ease-in-out infinite; }
@keyframes cheondo-float { 0% { opacity: 0; transform: translate(-50%, 4px) scale(.9); } 15% { opacity: 1; transform: translate(-50%, -6px) scale(1.08); } 100% { opacity: 0; transform: translate(-50%, -34px) scale(1); } }
.cheondo-root .cheondo-float { animation: cheondo-float 1100ms ease-out forwards; }
@keyframes cheondo-shake { 0%,100% { transform: translateX(0); } 20% { transform: translateX(-4px); } 40% { transform: translateX(4px); } 60% { transform: translateX(-3px); } 80% { transform: translateX(2px); } }
.cheondo-root .cheondo-shake { animation: cheondo-shake 320ms ease-out; }
@keyframes cheondo-flash { 0% { opacity: .75; } 100% { opacity: 0; } }
.cheondo-root .cheondo-flash { animation: cheondo-flash 420ms ease-out forwards; }
@keyframes cheondo-dim-in { from { background-color: rgba(4,5,7,0); } to { background-color: rgba(4,5,7,0.72); } }
.cheondo-root .cheondo-modal-dim { background-color: rgba(4,5,7,0.72); animation: cheondo-dim-in 180ms ease-out; }
@keyframes cheondo-box-in { from { opacity: 0; transform: translateY(10px) scale(.98); } to { opacity: 1; transform: none; } }
.cheondo-root .cheondo-modal-box { animation: cheondo-box-in 220ms cubic-bezier(.2,.9,.3,1) both; }
@keyframes cheondo-rise { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }
.cheondo-root .cheondo-rise { animation: cheondo-rise 420ms cubic-bezier(.2,.9,.3,1) both; }
@keyframes cheondo-stamp { 0% { opacity: 0; transform: scale(1.8) rotate(-12deg); } 60% { opacity: 1; transform: scale(.94) rotate(-6deg); } 100% { opacity: 1; transform: scale(1) rotate(-6deg); } }
.cheondo-root .cheondo-stamp { animation: cheondo-stamp 520ms cubic-bezier(.2,.9,.3,1) both; }
@keyframes cheondo-glow { 0%,100% { box-shadow: 0 0 0 2px rgba(243,213,122,.9), 0 0 18px rgba(243,213,122,.35); } 50% { box-shadow: 0 0 0 2px rgba(243,213,122,.55), 0 0 6px rgba(243,213,122,.15); } }
.cheondo-root .cheondo-turn { animation: cheondo-glow 1.4s ease-in-out infinite; }
@keyframes cheondo-lunge { 0%,100% { transform: none; } 35% { transform: translate(var(--lx), var(--ly)) scale(1.04); } }
.cheondo-root .cheondo-lunge { animation: cheondo-lunge 380ms cubic-bezier(.3,0,.2,1); }
@keyframes cheondo-slash { 0% { stroke-dashoffset: 100; opacity: 1; } 45% { stroke-dashoffset: 0; opacity: 1; } 100% { stroke-dashoffset: 0; opacity: 0; } }
.cheondo-root .cheondo-slash path { stroke-dasharray: 100; animation: cheondo-slash 460ms ease-out both; }
.cheondo-root .cheondo-slash path + path { animation-delay: 90ms; }
@keyframes cheondo-cutin { 0% { opacity: 0; transform: translateX(calc(var(--from, -40px) * 4)) scaleY(.2); } 14% { opacity: 1; transform: none; } 78% { opacity: 1; transform: translateX(calc(var(--from, -40px) * -.3)); } 100% { opacity: 0; transform: translateX(calc(var(--from, -40px) * -2)) scaleY(.6); } }
.cheondo-root .cheondo-cutin { animation: cheondo-cutin 800ms cubic-bezier(.2,.9,.3,1) forwards; }
/* 컷인이 지나간 뒤에 맞는다 */
.cheondo-root [data-cut] :is(.cheondo-shake, .cheondo-flash, .cheondo-lunge, .cheondo-float, .cheondo-slash path) { animation-delay: 650ms; animation-fill-mode: forwards; }
.cheondo-root [data-cut] :is(.cheondo-flash, .cheondo-float, .cheondo-slash path) { opacity: 0; }
@keyframes cheondo-pan { from { transform: scale(1.06); } to { transform: none; } }
.cheondo-root .cheondo-pan { animation: cheondo-pan 9s ease-out both; }
@media (prefers-reduced-motion: reduce) {
  .cheondo-root .cheondo-pan { animation: none; }
  .cheondo-root .cheondo-pulse, .cheondo-root .cheondo-spin, .cheondo-root .cheondo-breathe, .cheondo-root .cheondo-turn { animation: none; }
  .cheondo-root .cheondo-shake, .cheondo-root .cheondo-lunge, .cheondo-root .cheondo-slash path, .cheondo-root .cheondo-cutin, .cheondo-root .cheondo-rise, .cheondo-root .cheondo-stamp,
  .cheondo-root .cheondo-modal-dim, .cheondo-root .cheondo-modal-box { animation-duration: 1ms; }
}
`

export default CHEONDO_CSS

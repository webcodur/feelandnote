/*
  본문 글꼴(Pretendard)을 언제 받을지 정한다. 한글 조각 열몇 개(약 370KB)가 최우선으로 내려와
  좁은 회선에서는 버튼을 살리는 스크립트를 밀어낸다. 글꼴 파일은 public/fonts에 있고,
  받기 전까지는 globals.css의 --font-pretendard에 적힌 기기 글꼴로 보인다.
*/
import { BREAKPOINT_MD } from "./breakpoints";

export const WEB_FONT_CSS = "/fonts/pretendard-v1.3.9/pretendard.css";
const STORAGE_KEY = "fn-web-font";

declare global {
  interface Window { __loadWebFont?: () => void }
}

/**
 * head에서 실행한다. PC와 전에 글꼴을 받아 둔 기기는 바로 받고, 처음 온 휴대폰은
 * 화면이 조작 가능해진 뒤(WebFontLoader) 받는다. 스크립트가 실패해도 load 뒤에는 받는다.
 */
export const WEB_FONT_BOOT_SCRIPT = `(function(){var done=false;function load(){if(done)return;done=true;var l=document.createElement("link");l.rel="stylesheet";l.href=${JSON.stringify(WEB_FONT_CSS)};l.onload=function(){try{localStorage.setItem(${JSON.stringify(STORAGE_KEY)},"1")}catch(e){}};document.head.appendChild(l)}window.__loadWebFont=load;var now=matchMedia("(min-width: ${BREAKPOINT_MD}px)").matches;try{now=now||localStorage.getItem(${JSON.stringify(STORAGE_KEY)})==="1"}catch(e){}if(now)load();else addEventListener("load",load)})();`;

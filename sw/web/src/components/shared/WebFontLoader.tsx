"use client";

import { useEffect } from "react";
import type {} from "@/constants/web-font";

/** 화면이 조작 가능해지면 미뤄 둔 본문 글꼴을 받는다. 이미 받았으면 아무 일도 하지 않는다. */
export default function WebFontLoader() {
  useEffect(() => { window.__loadWebFont?.(); }, []);
  return null;
}

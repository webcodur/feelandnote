/*
  파일명: /i18n/message-usage.ts
  기능: 화면 파일에서 이어지는 컴포넌트가 브라우저에서 쓰는 번역 묶음을 코드에서 뽑는다
  책임: message-scope의 화면별 목록에 빠진 문구가 없는지 검사할 때만 쓴다. 화면 코드는 부르지 않는다.
*/ // ------------------------------

import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const EXTENSIONS = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"];

function resolveImport(sourceRoot: string, from: string, specifier: string): string | null {
  const base = specifier.startsWith("@/")
    ? path.join(sourceRoot, specifier.slice(2))
    : specifier.startsWith(".") ? path.resolve(path.dirname(from), specifier) : null;
  if (!base) return null;
  for (const extension of EXTENSIONS) {
    const file = base + extension;
    if (/\.tsx?$/.test(file) && existsSync(file) && statSync(file).isFile()) return file;
  }
  return null;
}

/** 브라우저에서 읽는 문구 경로 → 처음 나온 파일. 이름을 실행 중에 정하는 자리는 확정된 앞부분까지만 담는다. */
export type MessageUsage = Map<string, string>;

const join = (...parts: string[]) => parts.filter(Boolean).join(".");
/** `rows.${id}` → rows, `rows.a` → rows.a. 끊긴 마지막 조각은 확정된 이름이 아니라 버린다. */
const staticPrefix = (literal: string) =>
  literal.includes("${") ? literal.slice(0, literal.indexOf("${")).split(".").slice(0, -1).join(".") : literal;

function usageInFile(code: string): string[] {
  const used: string[] = [];
  const declaration = /(?:const|let)\s+(\w+)\s*=\s*useTranslations\(([^)]*)\)/g;
  const declared = [...code.matchAll(declaration)];
  for (const [whole, name, argument] of declared) {
    const roots = [...argument.matchAll(/(["'`])([^"'`]*)\1/g)].map(m => m[2])
      // 조건식의 비교값(mode === "myth")은 묶음 이름이 아니다.
      .filter((_, index, all) => !argument.includes("?") || index >= all.length - 2)
      .map(staticPrefix);
    if (!roots.length) roots.push("");
    const body = code.replace(whole, "");
    for (const root of roots) {
      const calls = [...body.matchAll(new RegExp(`(?<![\\w.$])${name}(?:\\.(?:rich|raw|markup|has))?\\(\\s*(?:(["'\`])((?:(?!\\1).)*)\\1)?`, "g"))];
      for (const call of calls) {
        if (call[2] !== undefined) { used.push(join(root, staticPrefix(call[2]))); continue; }
        // t(조건 ? "a" : "b") 는 두 문구를 모두 읽는다.
        const branches = body.slice(call.index! + call[0].length).match(/^[^()?]*\?\s*(["'`])([^"'`]*)\1\s*:\s*(["'`])([^"'`]*)\3/);
        if (branches) used.push(join(root, staticPrefix(branches[2])), join(root, staticPrefix(branches[4])));
        else used.push(root);
      }
      // 번역 함수를 다른 곳에 넘기면 무엇을 읽는지 알 수 없어 묶음 전체로 본다.
      if (new RegExp(`(?:=\\{|[(,]\\s*)${name}\\s*[,)}]`).test(body)) used.push(root);
    }
  }
  return used;
}

/** 타입만 가져오는 import는 따라가지 않는다. next/dynamic의 import()는 따라간다. */
export function collectMessageUsage(sourceRoot: string, entries: readonly string[]): { usage: MessageUsage; scopes: Set<string> } {
  const usage: MessageUsage = new Map();
  // 이 화면이 덧대는 목록 상수. 목록 없이 쓴 MessageScope는 전체 사전이라 "*"로 적는다.
  const scopes = new Set<string>();
  const queue = entries.map(entry => path.join(sourceRoot, entry));
  const seen = new Set(queue);
  while (queue.length) {
    const file = queue.pop()!;
    const code = readFileSync(file, "utf8");
    // 서버 액션은 브라우저 문구를 쓰지 않는다.
    if (/^\s*(?:\/\*[\s\S]*?\*\/\s*(?:\/\/.*\s*)?)?["']use server["']/.test(code)) continue;
    for (const match of code.matchAll(/<MessageScope(?:\s+paths=\{(\w+)\})?>/g)) scopes.add(match[1] ?? "*");
    const label = path.relative(sourceRoot, file).replace(/\\/g, "/");
    for (const item of usageInFile(code)) if (!usage.has(item)) usage.set(item, label);
    for (const match of code.matchAll(/(?:\b(import|export)\s+(type\s+)?[^;"']*?\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)["']([^"']+)["']/g)) {
      if (match[2]) continue;
      const target = resolveImport(sourceRoot, file, match[3]);
      if (target && !seen.has(target)) { seen.add(target); queue.push(target); }
    }
  }
  return { usage, scopes };
}

/** 고른 목록이 이 경로를 통째로 담는지 */
export function coversMessage(paths: readonly string[], message: string): boolean {
  return paths.some(item => message === item || message.startsWith(`${item}.`));
}

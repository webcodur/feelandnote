import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import * as scopes from "./message-scope";
import { collectMessageUsage, coversMessage } from "./message-usage";

const SOURCE = fileURLToPath(new URL("..", import.meta.url));
const SHELL_FILES = ["layout.tsx", "template.tsx", "loading.tsx", "error.tsx", "not-found.tsx"];

test("모든 화면의 브라우저 문구가 그 화면이 싣는 목록에 들어 있다", () => {
  const pages = (readdirSync(path.join(SOURCE, "app"), { recursive: true }) as string[])
    .map(file => file.replace(/\\/g, "/")).filter(file => /(^|\/)page\.tsx$/.test(file));
  assert.ok(pages.length > 30);
  const missing: string[] = [];
  let checked = 0;
  for (const page of pages) {
    const folders = page.split("/").slice(0, -1);
    const entries = [`app/${page}`];
    for (let depth = 0; depth <= folders.length; depth += 1) {
      const folder = ["app", ...folders.slice(0, depth)].join("/");
      entries.push(...SHELL_FILES.map(name => `${folder}/${name}`).filter(file => existsSync(path.join(SOURCE, file))));
    }
    const { usage, scopes: names } = collectMessageUsage(SOURCE, entries);
    if (names.has("*")) continue;
    checked += 1;
    const paths = [
      ...scopes.BASE_MESSAGE_PATHS,
      ...[...names].flatMap(name => (scopes as unknown as Record<string, readonly string[]>)[name]),
    ];
    for (const [message, file] of usage) {
      if (!coversMessage(paths, message)) missing.push(`${page}: ${message || "(전체)"} — ${file}`);
    }
  }
  assert.ok(checked > 20);
  assert.deepEqual(missing, []);
});

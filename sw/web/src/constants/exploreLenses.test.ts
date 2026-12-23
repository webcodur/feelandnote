import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { EXPLORE_LENS_IMAGES, lightArtworkSrc } from "./exploreLenses";

test("메뉴 청동 소품은 다크와 라이트 그림이 짝으로 있다", () => {
  for (const { src, kind } of Object.values(EXPLORE_LENS_IMAGES)) {
    if (kind !== "art") continue;
    for (const path of [src, lightArtworkSrc(src)]) assert.ok(existsSync(join(process.cwd(), "public", path)), path);
  }
});

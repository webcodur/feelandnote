import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const section = readFileSync(new URL("./FigureBookCharactersSection.tsx", import.meta.url), "utf8");
const rows = readFileSync(new URL("../celeb/FigurePersonRows.tsx", import.meta.url), "utf8");

test("작품 상세 인물 카드는 공용 인물 행을 쓰고 공통 아바타가 실제 크기로 해상도를 고르게 한다", () => {
  assert.match(section, /<FigurePersonRows\b/);
  assert.match(rows, /import CelebAvatarImage from/);
  assert.doesNotMatch(rows, /<CelebImage\b/);
  assert.doesNotMatch(rows, /<CelebAvatarImage\b[^>]*\b(?:sizes|preferOriginal)\b/);
});

test("관계 배지 대신 인물 이동과 분리된 이미지 확대 버튼을 둔다", () => {
  assert.doesNotMatch(section, /fictionRelation/);
  assert.match(rows, /const ImageGalleryModal = dynamic/);
  assert.match(rows, /src: preview\.avatarUrl/);

  const start = rows.indexOf("const portrait = person.avatarUrl ? (");
  const button = rows.slice(start, rows.indexOf("</button>", start));
  assert.ok(start >= 0);
  assert.match(button, /<button/);
  assert.match(button, /onClick=\{\(\) => setPreview\(person\)\}/);
  assert.match(button, /aria-haspopup="dialog"/);
  // 확대 기호와 베일은 지연 없이 뜬다. 사진 확대 움직임만 전환을 쓴다.
  const veil = button.slice(button.indexOf("<span"));
  assert.match(veil, /group-hover\/face:flex/);
  assert.doesNotMatch(veil, /transition|duration|delay/);
});

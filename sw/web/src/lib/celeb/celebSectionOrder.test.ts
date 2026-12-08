import assert from "node:assert/strict";
import test from "node:test";

import { getCelebSectionOrder } from "../../app/[locale]/(main)/celeb/[slug]/celebSectionChapters";

test("FICTION reality uses story-first section order", () => {
  assert.deepEqual(getCelebSectionOrder("FICTION"), [
    "introduction",
    "personGuide",
    "connections",
    "library",
    "extras",
    "relatedFigures",
    "relatedFactions",
    "guestbook",
  ]);
});

test("REAL and BOTH reality use one shelf for reviews and reference books", () => {
  const expected = [
    "introduction",
    "personGuide",
    "readingWay",
    "library",
    "connections",
    "extras",
    "relatedFigures",
    "relatedFactions",
    "guestbook",
  ];

  assert.deepEqual(getCelebSectionOrder("REAL"), expected);
  assert.deepEqual(getCelebSectionOrder("BOTH"), expected);
});

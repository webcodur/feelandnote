import assert from "node:assert/strict";
import test from "node:test";
import { leavesCurrentPage } from "./navigationPending";

const here = "https://feelandnote.com/celeb/karina?shelf=read#library";

test("다른 화면과 다른 조건으로 가면 기다림을 표시한다", () => {
  assert.equal(leavesCurrentPage("/celeb/plato", here), true);
  assert.equal(leavesCurrentPage("/celeb/karina?shelf=authored", here), true);
});

test("같은 화면의 목차 이동과 이미 주소가 바뀐 뒤로 가기는 표시하지 않는다", () => {
  assert.equal(leavesCurrentPage("#guestbook", here), false);
  assert.equal(leavesCurrentPage("/celeb/karina?shelf=read", here), false);
  assert.equal(leavesCurrentPage(here, here), false);
});

import test from "node:test";
import assert from "node:assert/strict";
import { BOOKS } from "../js/data/books.js";
import { cartTotal, joinTitles, nextOrderNo, pickBooks } from "../js/core/cart.js";
import { formatWon } from "../js/core/format.js";

test("합계: 0권·1권·2권", () => {
  assert.equal(cartTotal([]), 0);
  assert.equal(formatWon(cartTotal(pickBooks(BOOKS, ["philosophy"]))), "12,000원");
  assert.equal(formatWon(cartTotal(pickBooks(BOOKS, ["wind"]))), "15,000원");
  assert.equal(formatWon(cartTotal(pickBooks(BOOKS, ["wind", "philosophy"]))), "27,000원");
});
test("준비 중 도서는 담기지 않고 진열 순서를 지킨다", () => {
  assert.deepEqual(pickBooks(BOOKS, ["ilju", "wind", "myeongni", "philosophy"]).map((b) => b.id), ["philosophy", "wind"]);
});
test("제목 나열", () => assert.equal(joinTitles(["가", "나"]), "『가』, 『나』"));
test("주문번호: 첫 번호와 다음 번호", () => {
  assert.equal(nextOrderNo([], "2026-12-28"), "HS-261228-001");
  const orders = ["HS-261228-002", "HS-261228-010", "HS-261227-099", "직접입력"].map((orderNo) => ({ orderNo }));
  assert.equal(nextOrderNo(orders, "2026-12-28"), "HS-261228-011");
  assert.equal(nextOrderNo([{ orderNo: "HS-261228-999" }], "2026-12-28"), "HS-261228-1000");
});

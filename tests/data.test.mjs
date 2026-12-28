import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BOOKS } from "../js/data/books.js";
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("도서 4권: 순서·가격·상태", () => assert.deepEqual(BOOKS.map((b) => [b.id, b.price, b.status]), [
  ["philosophy", 12000, "on"], ["wind", 15000, "on"], ["myeongni", null, "soon"], ["ilju", null, "soon"]]));
test("두 화면 모두 검색 비공개, 인라인 스크립트·이벤트 없음", () => {
  for (const page of ["index.html", "admin.html"]) {
    const html = read(page);
    assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
    assert.doesNotMatch(html, /\son\w+=/);
    assert.doesNotMatch(html, /<script(?![^>]*\ssrc=)/);
  }
});
test("고객용 파일에 관리자 주소가 없다", () => {
  for (const f of ["index.html", "js/shop.js", "manifest.webmanifest", "robots.txt", "sw.js"]) assert.doesNotMatch(read(f), /admin/i, f);
});

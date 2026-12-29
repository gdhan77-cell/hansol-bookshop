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
test("네 권 모두 저자 표기 '한솔 한경동 글'을 가진다", () => {
  assert.deepEqual(BOOKS.map((b) => b.author), Array(4).fill("한솔 한경동 글"));
});
test("판매 중인 두 권은 비교 안내(걷는 길·이런 분께·수록·맛보기)를 갖춘다", () => {
  for (const b of BOOKS.filter((x) => x.status === "on")) {
    for (const key of ["route", "forWhom", "parts", "sample", "kicker"]) assert.ok(b.compare?.[key], `${b.id}.${key}`);
  }
});
test("통합 판매 페이지: 비교·두 권 모두 선택·받는 방법 안내가 있고 허위 할인 문구가 없다", () => {
  const html = read("index.html");
  for (const id of ['id="compare"', 'id="compareGrid"', 'id="pickBoth"', 'id="trust"', 'id="faq"']) assert.ok(html.includes(id), id);
  assert.match(html, /두 권 모두 선택/);
  assert.match(html, /3영업일 이내/);
  assert.match(html, /카카오톡으로 자동 연결되는 버튼이 없습니다/);
  assert.doesNotMatch(html, /할인|정가/);
});

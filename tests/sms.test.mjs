import test from "node:test";
import assert from "node:assert/strict";
import { BOOKS } from "../js/data/books.js";
import { buildOrderMessage, buildSmsHref, isIOS } from "../js/core/sms.js";
const [philosophy, wind] = BOOKS;

test("2권 문안", () => assert.equal(
  buildOrderMessage({ books: [philosophy, wind], buyerName: "홍길동", way: "카카오톡", contact: "010-0000-0000" }),
  "안녕하세요, 『바람의 정원, 철학을 걷다』, 『바람이 분다, 생각해야겠다』 2권(합계 27,000원) 입금했습니다. 워터마크 이름: 홍길동 / 전달: 카카오톡 (010-0000-0000)"));
test("1권 문안, 연락처가 비면 괄호 생략", () => assert.equal(
  buildOrderMessage({ books: [philosophy], buyerName: "홍길동" }),
  "안녕하세요, 『바람의 정원, 철학을 걷다』 1권(12,000원) 입금했습니다. 워터마크 이름: 홍길동 / 전달: 카카오톡"));
test("바람이 분다 1권은 15,000원", () => assert.match(buildOrderMessage({ books: [wind], buyerName: "홍길동" }), /1권\(15,000원\)/));
test("이름이 비면 (구매자명)", () => assert.match(buildOrderMessage({ books: [wind], buyerName: "  " }), /워터마크 이름: \(구매자명\) \//));
test("책을 고르지 않으면 안내 글자", () => assert.match(buildOrderMessage({ buyerName: "홍길동" }), /^안녕하세요, \(책을 선택해 주세요\) 입금했습니다\./));
test("이메일 전달", () => assert.match(buildOrderMessage({ books: [wind], buyerName: "홍길동", way: "이메일", contact: "name@example.com" }), /전달: 이메일 \(name@example\.com\)$/));
test("sms 주소: 안드로이드 ?body=, 아이폰 &body=", () => {
  assert.ok(buildSmsHref("가", false).startsWith("sms:01087109935?body="));
  assert.ok(buildSmsHref("가", true).startsWith("sms:01087109935&body="));
});
test("문안의 특수문자는 인코딩되고 그대로 복원된다", () => {
  const msg = "가&나?다=라 #1\n둘째 줄";
  const body = buildSmsHref(msg).split("?body=")[1];
  assert.doesNotMatch(body, /[&?=#\s]/);
  assert.equal(decodeURIComponent(body), msg);
});
test("아이폰·아이패드 판별", () => {
  assert.equal(isIOS({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)" }), true);
  assert.equal(isIOS({ userAgent: "Macintosh", platform: "MacIntel", maxTouchPoints: 5 }), true);
  assert.equal(isIOS({ userAgent: "Macintosh", platform: "MacIntel", maxTouchPoints: 0 }), false);
  assert.equal(isIOS({ userAgent: "Linux; Android 15" }), false);
});

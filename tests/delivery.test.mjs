import test from "node:test";
import assert from "node:assert/strict";
import { buildBuyerFileName, buildDeliveryMessage, buildMailto, isEmail } from "../js/core/delivery.js";

test("전달 문안", () => {
  const msg = buildDeliveryMessage({ buyerName: "홍길동", bookTitles: ["바람의 정원, 철학을 걷다"], orderNo: "HS-261228-001" });
  assert.ok(msg.startsWith("안녕하세요, 한솔 한경동입니다.\n『바람의 정원, 철학을 걷다』 구매자 홍길동 님 전용 파일(주문번호 HS-261228-001)을 보내드립니다.\n\n"));
  assert.ok(msg.endsWith("편하게 알려 주세요.\n감사합니다."));
});
test("여러 권은 쉼표로 잇는다", () => assert.match(buildDeliveryMessage({ buyerName: "홍", bookTitles: ["A", "B"], orderNo: "1" }), /『A』, 『B』 구매자/));
test("파일명", () => assert.equal(
  buildBuyerFileName({ bookShort: "바람의정원", buyerName: "홍길동", orderNo: "HS-261228-001" }), "바람의정원-홍길동-HS-261228-001.html"));
test("파일명에 못 쓰는 문자는 _, 공백은 제거", () => assert.equal(
  buildBuyerFileName({ bookShort: "책", buyerName: '홍 길/동:"?', orderNo: "A|1" }), "책-홍길_동___-A_1.html"));
test("mailto", () => {
  const url = buildMailto({ to: "name@example.com", subject: "제목 & 하나", body: "가\n나" });
  assert.ok(url.startsWith("mailto:name@example.com?subject="));
  assert.equal(new URLSearchParams(url.split("?")[1]).get("subject"), "제목 & 하나");
  assert.equal(new URLSearchParams(url.split("?")[1]).get("body"), "가\n나");
});
test("이메일이 아니면 받는 사람을 비운다", () => {
  assert.ok(buildMailto({ to: "010-0000-0000", subject: "a", body: "b" }).startsWith("mailto:?subject="));
  assert.equal(isEmail("a@b.kr?bcc=x@y.z"), false);
});

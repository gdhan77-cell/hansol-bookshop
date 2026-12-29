import test from "node:test";
import assert from "node:assert/strict";
import { DELIVERY_WAYS, contactGuide, contactMissing } from "../js/core/contact.js";

test("전달 방법 두 가지: 카카오톡·이메일", () => assert.deepEqual(DELIVERY_WAYS, ["카카오톡", "이메일"]));
test("카카오톡은 연락처가 선택 입력이고 전화번호를 요구하지 않는다", () => {
  const g = contactGuide("카카오톡");
  assert.match(g.label, /선택/);
  assert.doesNotMatch(g.label, /\(전화번호\)/);
  assert.equal(g.inputMode, "text");
  assert.equal(contactMissing("카카오톡", ""), false);
  assert.equal(contactMissing("카카오톡", "   "), false);
});
test("이메일은 받을 주소가 라벨에 드러나고 비면 안내한다", () => {
  const g = contactGuide("이메일");
  assert.match(g.label, /이메일 주소/);
  assert.equal(g.inputMode, "email");
  assert.equal(contactMissing("이메일", ""), true);
  assert.equal(contactMissing("이메일", "  "), true);
  assert.equal(contactMissing("이메일", "name@example.com"), false);
});

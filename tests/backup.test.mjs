import test from "node:test";
import assert from "node:assert/strict";
import { backupFileName, buildBackup, parseBackup, validateBackup } from "../js/core/backup.js";

const order = { id: "a", orderNo: "HS-261228-001", date: "2026-12-28", buyerName: "홍길동", contact: "", books: ["책"], amount: 12000, deposit: "입금확인", issue: "미발급", note: "" };
const now = new Date("2026-12-28T03:00:00Z");

test("백업을 만들고 그대로 복원한다", () => {
  const backup = buildBackup([order], now);
  assert.deepEqual([backup.version, backup.app, backup.exportedAt], [1, "hansol-bookshop", "2026-12-28T03:00:00.000Z"]);
  assert.deepEqual(parseBackup(JSON.stringify(backup)).orders, [order]);
  assert.equal(backupFileName(now), "hansol-bookshop-backup-20261228.json");
});
test("정해진 항목 외에는 백업에 넣지 않는다", () => assert.equal("html" in buildBackup([{ ...order, html: "<p>원고" }]).orders[0], false));
test("깨진 백업은 거부한다", () => {
  assert.equal(parseBackup("{깨짐").ok, false);
  assert.equal(parseBackup("null").ok, false);
  assert.equal(validateBackup({ version: 2, app: "hansol-bookshop", orders: [] }).ok, false);
  assert.equal(validateBackup({ version: 1, app: "다른앱", orders: [] }).ok, false);
  assert.equal(validateBackup({ version: 1, app: "hansol-bookshop", orders: {} }).ok, false);
  assert.equal(validateBackup({ version: 1, app: "hansol-bookshop", orders: [null] }).ok, false);
  assert.equal(validateBackup({ version: 1, app: "hansol-bookshop", orders: [{ ...order, amount: "1" }] }).ok, false);
});
test("주문번호가 겹치는 백업은 거부한다", () => assert.equal(validateBackup(buildBackup([order, { ...order, id: "b" }])).ok, false));

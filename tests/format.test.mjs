import test from "node:test";
import assert from "node:assert/strict";
import { formatBytes, formatWon, isValidDate, normalizeDate, todayKst } from "../js/core/format.js";

test("금액은 콤마와 원을 붙이고, 숫자가 아니면 —", () => {
  assert.equal(formatWon(12000), "12,000원");
  assert.equal(formatWon(0), "0원");
  assert.equal(formatWon(null), "—");
});
test("파일 크기 표기", () => {
  assert.equal(formatBytes(500), "500B");
  assert.equal(formatBytes(11051), "10.8KB");
  assert.equal(formatBytes(1.5 * 1024 * 1024), "1.50MB");
});
test("오늘 날짜는 한국 시간 기준", () => {
  assert.equal(todayKst(new Date("2026-12-28T14:59:59Z")), "2026-12-28");
  assert.equal(todayKst(new Date("2026-12-28T15:00:00Z")), "2026-12-29");
});
test("날짜 검증과 정리", () => {
  assert.equal(isValidDate("2026-02-30"), false);
  assert.equal(isValidDate("2028-02-29"), true);
  assert.equal(normalizeDate("2026. 1. 5."), "2026-01-05");
  assert.equal(normalizeDate("2026/12/28"), "2026-12-28");
  assert.equal(normalizeDate("어제"), "");
});

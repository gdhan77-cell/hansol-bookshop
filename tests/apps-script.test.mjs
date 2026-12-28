import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CSV_HEADER, parseCsv, serializeCsv } from "../js/core/ledger.js";

const source = readFileSync(new URL("../docs/apps-script-bridge.gs", import.meta.url), "utf8");
const { HEADERS, mergeRows_, mergeCsv, use } = new Function(`let SpreadsheetApp, LockService;${source}
  return { HEADERS, mergeRows_, mergeCsv, use: (s, l) => { SpreadsheetApp = s; LockService = l; } };`)();
const order = (patch = {}) => ({ orderNo: "HS-261228-001", date: "2026-12-28", buyerName: "홍길동", contact: "01012345678",
  books: ["바람의 정원, 철학을 걷다", "바람이 분다, 생각해야겠다"], amount: 27000, deposit: "입금확인", issue: "미발급", note: '콤마, "따옴표"\n둘째 줄', ...patch });
const csv = (...orders) => parseCsv(serializeCsv(orders)).rows;

test("시트 앞 9개 열은 스튜디오 CSV와 같다", () => {
  assert.deepEqual(HEADERS.slice(0, 9), CSV_HEADER);
  assert.equal(HEADERS[9], "안내메일 발송일");
});
test("같은 주문은 갱신하되 발송일을 지키고, 시트에만 있는 주문은 남긴다", () => {
  const first = mergeRows_([], csv(order(), order({ orderNo: "B" })));
  first.rows[0][9] = "2026-12-28 10:00";
  first.rows[0][5] = "27,000";
  const r = mergeRows_(first.rows, csv(order({ issue: "전달완료" }), order({ orderNo: "C" })));
  assert.deepEqual([r.added, r.updated, r.rows.map((x) => x[0])], [1, 1, ["HS-261228-001", "B", "C"]]);
  assert.deepEqual([r.rows[0][5], r.rows[0][7], r.rows[0][9]], ["27000", "전달완료", "2026-12-28 10:00"]);
});
test("머리글·금액·중복이 이상하면 합치지 않는다", () => {
  assert.ok(mergeRows_([], [["날짜", "구매자명", "입금 확인", "파일 전달", "비고"]]).error);
  assert.ok(mergeRows_([], csv(order(), order())).error);
  assert.ok(mergeRows_([], csv(order({ amount: "만원" }))).error);
  assert.ok(mergeRows_([], csv()).error);
});
test("메뉴 실행: 앞자리 0을 지키고 임시 시트를 비운다 (가짜 시트)", () => {
  const written = [], formats = [], alerts = []; let cleared = false;
  const range = (r, c) => { const o = { getDisplayValues: () => [HEADERS.map(() => "")], setValues: (v) => { written.push([r, c, v]); return o; },
    setNumberFormat: (f) => { formats.push([c, f]); return o; }, setFontWeight: () => o, setBackground: () => o, setDataValidation: () => o }; return o; };
  const main = { getMaxColumns: () => 26, getMaxRows: () => 100, getLastRow: () => 1, setFrozenRows() {}, getRange: range };
  const temp = { getDataRange: () => ({ getDisplayValues: () => csv(order({ note: "=1+1" })) }), clear: () => { cleared = true; } };
  const rule = { requireValueInList: () => rule, build: () => ({}) };
  use({ getUi: () => ({ alert: (t) => alerts.push(t) }), getActive: () => ({ getSheetByName: (n) => (n === "주문대장" ? main : temp) }),
    newDataValidation: () => rule, flush() {} }, { getDocumentLock: () => ({ waitLock() {}, releaseLock() {} }) });
  mergeCsv();
  const row = written.at(-1)[2][0];
  assert.deepEqual([row[3], row[5], row[8]], ["01012345678", 27000, "'=1+1"]);
  assert.deepEqual(formats, [[1, "@"], [6, "#,##0"]]);
  assert.equal(cleared, true);
  assert.match(alerts[0], /새 주문 1건/);
});

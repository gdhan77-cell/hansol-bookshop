import test from "node:test";
import assert from "node:assert/strict";
import { CSV_HEADER, csvRowsToOrders, filterOrders, mergeOrders, parseCsv, serializeCsv, summarize, validateOrder } from "../js/core/ledger.js";

const make = (patch = {}) => ({
  id: "x", orderNo: "HS-261228-001", date: "2026-12-28", buyerName: "홍길동", contact: "010-0000-0000",
  books: ["바람의 정원, 철학을 걷다"], amount: 12000, deposit: "입금대기", issue: "미발급", note: "", ...patch
});
const noId = (list) => list.map(({ id, ...rest }) => rest);
const read = (text, existing) => csvRowsToOrders(parseCsv(text).rows, existing);

test("CSV는 BOM과 정해진 머리글로 시작한다", () => {
  const csv = serializeCsv([]);
  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.equal(csv.slice(1).trim(), "주문번호,날짜,구매자명,연락처/이메일,도서,금액,입금 상태,발급 상태,비고");
  assert.equal(CSV_HEADER.length, 9);
});
test("CSV 왕복: 콤마·따옴표·줄바꿈·여러 권이 그대로 돌아온다", () => {
  const orders = [
    make({ note: '첫 줄, 콤마\n둘째 "줄"\r\n셋째 ' }),
    make({ orderNo: "HS-261228-002", buyerName: '김"철"수, 주니어', contact: "", books: ["바람의 정원, 철학을 걷다", "바람이 분다, 생각해야겠다"], amount: 27000, deposit: "입금확인", issue: "전달완료" }),
    make({ orderNo: "HS-261228-003", books: [], amount: 0, deposit: "환불", issue: "발급완료", note: '"' })
  ];
  const back = read(serializeCsv(orders));
  assert.deepEqual(back.errors, []);
  assert.deepEqual(noId(back.orders), noId(orders));
});
test("파서: CRLF·LF·마지막 줄바꿈 없음·빈 줄", () => {
  assert.deepEqual(parseCsv('\uFEFFa,b\r\n"1,2","x""y"\n\n3,').rows, [["a", "b"], ["1,2", 'x"y'], ["3", ""]]);
});
test("닫히지 않은 따옴표는 오류로 알린다", () => assert.equal(parseCsv('a\n"b').errors.length, 1));
test("열 순서가 달라도 머리글 이름으로 찾는다", () => {
  const { orders } = read("금액,구매자명,날짜,주문번호\n\"12,000원\",홍길동,2026.12.28,A-1");
  assert.equal(orders[0].amount, 12000);
  assert.equal(orders[0].date, "2026-12-28");
  assert.equal(orders[0].orderNo, "A-1");
});
test("이상한 상태값은 기본값으로", () => {
  const { orders } = read("주문번호,날짜,구매자명,금액,입금 상태,발급 상태\nA,2026-12-28,홍,1,몰라요,??");
  assert.equal(orders[0].deposit, "입금대기");
  assert.equal(orders[0].issue, "미발급");
});
test("레거시 5열 대장을 받아 번호를 자동으로 붙인다", () => {
  const { orders, errors } = read("날짜,구매자명,입금 확인,파일 전달,비고\n2026-12-28,홍길동,O,완료,첫 구매\n2026-12-28,김영희,미확인,,\n2026-12-28,박철수,확인,미전달,", [make()]);
  assert.deepEqual(errors, []);
  assert.deepEqual(orders.map((o) => [o.orderNo, o.deposit, o.issue]), [
    ["HS-261228-002", "입금확인", "전달완료"], ["HS-261228-003", "입금대기", "미발급"], ["HS-261228-004", "입금확인", "미발급"]]);
  assert.deepEqual([orders[0].books, orders[0].amount, orders[0].note], [[], 0, "첫 구매"]);
});
test("빈 주문번호는 파일 뒤쪽에 있는 번호와도 겹치지 않는다", () => {
  const { orders } = read("주문번호,날짜,구매자명,금액\n,2026-12-28,가,1\nHS-261228-001,2026-12-28,나,1");
  assert.deepEqual(orders.map((o) => o.orderNo), ["HS-261228-002", "HS-261228-001"]);
});
test("읽을 수 없는 날짜·금액은 건너뛰고 줄 번호를 알린다", () => {
  const { orders, errors } = read("주문번호,날짜,구매자명,금액\nA,2026-13-01,홍,1\nB,2026-12-28,홍,만이천원\nC,2026-12-28,홍,1");
  assert.deepEqual(orders.map((o) => o.orderNo), ["C"]);
  assert.equal(errors.length, 2);
  assert.match(errors[0], /^2번째 줄/);
});
test("관계없는 CSV는 거부한다", () => assert.equal(read("이름,나이\n홍,60").errors.length, 1));
test("같은 주문번호는 갱신하고 id는 지킨다", () => {
  const r = mergeOrders([make({ id: "keep" })], [make({ id: "new", amount: 15000 }), make({ id: "n2", orderNo: "HS-261228-002" })]);
  assert.deepEqual([r.total, r.added, r.updated], [2, 1, 1]);
  assert.deepEqual([r.orders[0].id, r.orders[0].amount], ["keep", 15000]);
});
test("요약: 입금대기·환불은 매출에서 빠진다", () => {
  const two = ["바람의 정원, 철학을 걷다", "바람이 분다, 생각해야겠다"];
  const s = summarize([
    make({ deposit: "입금확인" }),
    make({ deposit: "입금확인", issue: "전달완료", books: two, amount: 27000, date: "2027-01-02" }),
    make({ amount: 15000 }),
    make({ deposit: "환불", amount: 12000 })
  ]);
  assert.deepEqual([s.count, s.paidCount, s.paidAmount], [4, 2, 39000]);
  assert.deepEqual([s.pendingCount, s.pendingAmount, s.refundCount, s.unissuedCount, s.doneCount], [1, 15000, 1, 1, 1]);
  assert.deepEqual(s.byBook, [
    { title: two[0], paidCount: 2, paidAmount: 39000, multi: true },
    { title: two[1], paidCount: 1, paidAmount: 27000, multi: true }]);
  assert.deepEqual(s.byMonth, [{ month: "2026-12", amount: 12000, count: 1 }, { month: "2027-01", amount: 27000, count: 1 }]);
});
test("검색과 필터", () => {
  const list = [make({ note: "VIP" }), make({ orderNo: "B", buyerName: "김영희", deposit: "입금확인" })];
  assert.equal(filterOrders(list, { query: "vip" }).length, 1);
  assert.equal(filterOrders(list, { query: "철학" }).length, 2);
  assert.equal(filterOrders(list, { deposit: "입금확인", query: "영희" }).length, 1);
  assert.equal(filterOrders(list, { deposit: "입금확인", issue: "전달완료" }).length, 0);
});
test("validateOrder는 잘못된 값을 잡는다", () => {
  assert.equal(validateOrder(make()).ok, true);
  for (const bad of [{ orderNo: " " }, { date: "2026-2-1" }, { buyerName: "" }, { amount: -1 }, { amount: "12000" }, { deposit: "완납" }, { issue: "" }, { books: "책" }, { note: null }]) {
    assert.equal(validateOrder(make(bad)).ok, false, JSON.stringify(bad));
  }
  assert.equal(validateOrder(null).ok, false);
});

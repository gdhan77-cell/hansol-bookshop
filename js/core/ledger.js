import { isValidDate, normalizeDate } from "./format.js";
import { nextOrderNo } from "./cart.js";
export { nextOrderNo };

export const DEPOSIT_STATES = ["입금대기", "입금확인", "환불"];
export const ISSUE_STATES = ["미발급", "발급완료", "전달완료"];
export const CSV_HEADER = ["주문번호", "날짜", "구매자명", "연락처/이메일", "도서", "금액", "입금 상태", "발급 상태", "비고"];
export const CSV_FILE_NAME = "kakao-order-ledger.csv";
const LEGACY_HEADER = ["날짜", "구매자명", "입금 확인", "파일 전달", "비고"];
const BOOK_SEP = " / ";

let idSeq = 0;
export function makeId() {
  return globalThis.crypto?.randomUUID?.() ?? `o-${Date.now().toString(36)}-${(idSeq += 1)}`;
}

export function splitBooks(text) {
  return String(text ?? "").split(BOOK_SEP).map((s) => s.trim()).filter(Boolean);
}
export function joinBooks(books) {
  return books.join(BOOK_SEP);
}

/* ---------- 검증 ---------- */
export function validateOrder(order) {
  const errors = [];
  if (!order || typeof order !== "object" || Array.isArray(order)) return { ok: false, errors: ["주문 형식이 올바르지 않습니다."] };
  if (typeof order.orderNo !== "string" || !order.orderNo.trim()) errors.push("주문번호가 없습니다.");
  if (!isValidDate(order.date)) errors.push("날짜가 올바르지 않습니다.");
  if (typeof order.buyerName !== "string" || !order.buyerName.trim()) errors.push("구매자명이 없습니다.");
  if (typeof order.contact !== "string") errors.push("연락처 형식이 올바르지 않습니다.");
  if (!Array.isArray(order.books) || order.books.some((b) => typeof b !== "string")) errors.push("도서 형식이 올바르지 않습니다.");
  if (!Number.isSafeInteger(order.amount) || order.amount < 0) errors.push("금액이 올바르지 않습니다.");
  if (!DEPOSIT_STATES.includes(order.deposit)) errors.push("입금 상태가 올바르지 않습니다.");
  if (!ISSUE_STATES.includes(order.issue)) errors.push("발급 상태가 올바르지 않습니다.");
  if (typeof order.note !== "string") errors.push("비고 형식이 올바르지 않습니다.");
  return { ok: errors.length === 0, errors };
}

export function validateBackup(obj) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return { ok: false, errors: ["백업 형식이 아닙니다."] };
  const errors = [];
  if (obj.version !== 1) errors.push("지원하지 않는 백업 버전입니다.");
  if (obj.app !== "hansol-bookshop") errors.push("이 앱에서 만든 백업이 아닙니다.");
  if (!Array.isArray(obj.orders)) errors.push("주문 목록이 없습니다.");
  else {
    const seen = new Set();
    obj.orders.forEach((o, i) => {
      validateOrder(o).errors.forEach((e) => errors.push(`${i + 1}번째 주문: ${e}`));
      if (o && seen.has(o.orderNo)) errors.push(`${i + 1}번째 주문: 주문번호가 중복됩니다.`);
      if (o) seen.add(o.orderNo);
    });
  }
  return { ok: errors.length === 0, errors };
}

/* ---------- CSV ---------- */
function csvCell(value) {
  const s = String(value ?? "");
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export function ordersToCsvRows(orders) {
  return orders.map((o) => [o.orderNo, o.date, o.buyerName, o.contact, joinBooks(o.books), String(o.amount), o.deposit, o.issue, o.note]);
}

export function serializeCsv(orders) {
  return "\uFEFF" + [CSV_HEADER, ...ordersToCsvRows(orders)].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

/** RFC4180 파서. rows는 머리글을 포함한 문자열 2차원 배열. */
export function parseCsv(text) {
  const src = String(text ?? "").replace(/^\uFEFF/, "");
  const rows = [];
  const errors = [];
  let row = [], cell = "", quoted = false, wasQuoted = false;
  const endCell = () => { row.push(cell); cell = ""; wasQuoted = false; };
  const endRow = () => { endCell(); if (row.some((c) => c.trim() !== "")) rows.push(row); row = []; };
  for (let i = 0; i < src.length; i += 1) {
    const c = src[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (src[i + 1] === '"') { cell += '"'; i += 1; }
      else quoted = false;
    } else if (c === '"' && cell === "" && !wasQuoted) { quoted = true; wasQuoted = true; }
    else if (c === ",") endCell();
    else if (c === "\n") endRow();
    else if (c === "\r") { if (src[i + 1] !== "\n") endRow(); }
    else cell += c;
  }
  if (quoted) errors.push("닫히지 않은 큰따옴표가 있습니다.");
  if (cell !== "" || wasQuoted || row.length) endRow();
  return { rows, errors };
}

const squash = (s) => String(s ?? "").replace(/\s+/g, "");
const pickState = (value, states) => states.find((s) => s === squash(value)) ?? states[0];

function legacyFlag(value) {
  const v = squash(value).toLowerCase();
  if (!v || /^(미|안|x|n|no|false|0|-|아니)|대기|예정|전$/.test(v)) return false;
  return /^(o|ㅇ|○|◯|v|✓|✔|✅|y|yes|true|1|예|네)$|확인|완료|입금|전달/.test(v);
}

/** 머리글 이름으로 열을 찾는다. 9열 정규 대장과 5열 레거시 대장을 모두 받는다. */
export function csvRowsToOrders(rows, existing = []) {
  if (!rows.length) return { orders: [], errors: ["내용이 없는 파일입니다."] };
  const head = rows[0].map(squash);
  const col = (name) => head.indexOf(squash(name));
  const legacy = LEGACY_HEADER.every((n) => col(n) >= 0) && col("입금 상태") < 0;
  if (!legacy && ["날짜", "구매자명", "금액"].some((n) => col(n) < 0)) {
    return { orders: [], errors: ["주문 대장 머리글을 찾지 못했습니다."] };
  }
  const orders = [];
  const errors = [];
  // 자동 번호가 뒤쪽 행의 기존 번호와 겹치지 않도록 파일 안의 번호를 먼저 모은다.
  const numbered = [...existing, ...rows.slice(1).map((r) => ({ orderNo: (r[col("주문번호")] ?? "").trim() }))];

  rows.slice(1).forEach((r, i) => {
    const get = (name) => (col(name) >= 0 ? r[col(name)] ?? "" : "");
    const date = normalizeDate(get("날짜"));
    const rawAmount = get("금액").replace(/[,\s원₩]/g, "");
    const order = {
      id: makeId(),
      orderNo: get("주문번호").trim(),
      date,
      buyerName: get("구매자명").trim(),
      contact: get("연락처/이메일").trim(),
      books: splitBooks(get("도서")),
      amount: /^\d*(\.0+)?$/.test(rawAmount) ? Number(rawAmount || 0) : NaN,
      deposit: pickState(get("입금 상태"), DEPOSIT_STATES),
      issue: pickState(get("발급 상태"), ISSUE_STATES),
      note: get("비고")
    };
    if (legacy) {
      const paid = get("입금 확인");
      order.deposit = /환불/.test(paid) ? "환불" : legacyFlag(paid) ? "입금확인" : "입금대기";
      order.issue = legacyFlag(get("파일 전달")) ? "전달완료" : "미발급";
    }
    if (!order.orderNo && date) {
      order.orderNo = nextOrderNo(numbered, date);
      numbered.push({ orderNo: order.orderNo });
    }
    const check = validateOrder(order);
    if (check.ok) orders.push(order);
    else errors.push(`${i + 2}번째 줄: ${check.errors.join(" ")}`);
  });
  return { orders, errors };
}

/** 같은 주문번호는 가져온 값으로 갱신하고, 나머지는 뒤에 더한다. */
export function mergeOrders(existing, incoming) {
  const map = new Map(existing.map((o) => [o.orderNo, o]));
  const had = new Set(map.keys());
  const touched = new Set();
  for (const o of incoming) {
    const old = map.get(o.orderNo);
    map.set(o.orderNo, old ? { ...o, id: old.id } : o);
    touched.add(o.orderNo);
  }
  const updated = [...touched].filter((n) => had.has(n)).length;
  return { orders: [...map.values()], total: touched.size, added: touched.size - updated, updated };
}

/* ---------- 통계·검색 ---------- */
export function summarize(orders) {
  const s = { count: orders.length, paidCount: 0, paidAmount: 0, pendingCount: 0, pendingAmount: 0, refundCount: 0, unissuedCount: 0, doneCount: 0 };
  const books = new Map();
  const months = new Map();
  for (const o of orders) {
    if (o.issue !== "미발급") s.doneCount += 1;
    if (o.deposit === "환불") { s.refundCount += 1; continue; }
    if (o.deposit === "입금대기") { s.pendingCount += 1; s.pendingAmount += o.amount; continue; }
    s.paidCount += 1;
    s.paidAmount += o.amount;
    if (o.issue === "미발급") s.unissuedCount += 1;
    const titles = [...new Set(o.books)];
    for (const title of titles) {
      const b = books.get(title) ?? { title, paidCount: 0, paidAmount: 0, multi: false };
      b.paidCount += 1;
      b.paidAmount += o.amount;
      b.multi ||= titles.length > 1;
      books.set(title, b);
    }
    const month = o.date.slice(0, 7);
    const m = months.get(month) ?? { month, amount: 0, count: 0 };
    m.amount += o.amount;
    m.count += 1;
    months.set(month, m);
  }
  return { ...s, byBook: [...books.values()], byMonth: [...months.values()].sort((a, b) => a.month.localeCompare(b.month)) };
}

export function filterOrders(orders, { query = "", deposit = "", issue = "" } = {}) {
  const q = query.trim().toLowerCase();
  return orders.filter((o) =>
    (!deposit || o.deposit === deposit) &&
    (!issue || o.issue === issue) &&
    (!q || [o.orderNo, o.buyerName, joinBooks(o.books), o.contact, o.note].some((v) => v.toLowerCase().includes(q))));
}

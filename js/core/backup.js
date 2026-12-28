import { makeId, validateBackup } from "./ledger.js";
import { todayKst } from "./format.js";
export { validateBackup };

const cleanOrder = ({ id, orderNo, date, buyerName, contact, books, amount, deposit, issue, note }) =>
  ({ id: typeof id === "string" && id ? id : makeId(), orderNo, date, buyerName, contact, books: [...books], amount, deposit, issue, note });

export function buildBackup(orders, now = new Date()) {
  return { version: 1, app: "hansol-bookshop", exportedAt: now.toISOString(), orders: orders.map(cleanOrder) };
}

export function backupFileName(now = new Date()) {
  return `hansol-bookshop-backup-${todayKst(now).replaceAll("-", "")}.json`;
}

/** 백업 글자를 읽어 주문 목록을 돌려준다. 문제가 있으면 ok:false */
export function parseBackup(text) {
  let obj;
  try { obj = JSON.parse(String(text).replace(/^\uFEFF/, "")); }
  catch { return { ok: false, errors: ["JSON 파일이 아닙니다."], orders: [] }; }
  const check = validateBackup(obj);
  if (!check.ok) return { ...check, orders: [] };
  const ids = new Set();
  const orders = obj.orders.map(cleanOrder).map((o) => {
    if (ids.has(o.id)) o.id = makeId();
    ids.add(o.id);
    return o;
  });
  return { ok: true, errors: [], orders };
}

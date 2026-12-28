import { BOOKS, ORDERS_KEY, downloadFile } from "../data/books.js";
import { backupFileName, buildBackup, parseBackup } from "../core/backup.js";
import { formatWon, todayKst } from "../core/format.js";
import {
  CSV_FILE_NAME, DEPOSIT_STATES, ISSUE_STATES, csvRowsToOrders, filterOrders, joinBooks, makeId,
  mergeOrders, nextOrderNo, parseCsv, serializeCsv, splitBooks, summarize, validateOrder
} from "../core/ledger.js";
import { $, goTo, h, say } from "../dom.js";

let orders = [];
let editingId = null;
let hooks = { getCustomBooks: () => [], onIssue: () => {}, onChange: () => {} };

/* ---------- 저장 ---------- */
function load() {
  let raw = null;
  try { raw = localStorage.getItem(ORDERS_KEY); } catch { return; }
  if (!raw) { orders = []; return; }
  try {
    const list = JSON.parse(raw);
    if (!Array.isArray(list) || !list.every((o) => validateOrder(o).ok)) throw new Error("bad");
    orders = list;
  } catch {
    // 읽지 못한 대장을 새 내용으로 덮어쓰지 않도록 따로 보관한다.
    orders = [];
    try { localStorage.setItem(`${ORDERS_KEY}.broken`, raw); } catch { /* 보관 실패 */ }
    say($("#ledgerState"), "저장된 주문 대장을 읽지 못했습니다. 최근 JSON 백업으로 복원해 주세요. 읽지 못한 내용은 이 브라우저에 따로 보관했습니다.", "warn");
  }
}

function commit(next) {
  try { localStorage.setItem(ORDERS_KEY, JSON.stringify(next)); }
  catch {
    renderTable();
    say($("#ledgerState"), "브라우저에 저장하지 못했습니다. 저장 공간을 확인해 주세요. 바꾼 내용은 적용하지 않았습니다.", "warn");
    return false;
  }
  orders = next;
  render();
  hooks.onChange();
  return true;
}

export const getOrders = () => orders;
export const findOrder = (id) => orders.find((o) => o.id === id);
export function updateOrder(id, patch) {
  return !!findOrder(id) && commit(orders.map((o) => (o.id === id ? { ...o, ...patch } : o)));
}

/* ---------- 대시보드 ---------- */
function kpi(label, value, note, main = false) {
  return h("div", { class: `kpi${main ? " main" : ""}` }, h("span", {}, label), h("b", {}, value), note && h("em", {}, note));
}

function renderDash() {
  const s = summarize(orders);
  const row = (name, value) => h("li", {}, h("span", {}, name), h("b", {}, value));
  const none = () => h("p", {}, "입금 확인된 주문이 아직 없습니다.");
  $("#dash").replaceChildren(
    h("div", { class: "kpis" },
      kpi("입금 확인 매출", formatWon(s.paidAmount), `${s.paidCount}건 · 환불 ${s.refundCount}건 제외`, true),
      kpi("전체 주문", `${s.count}건`),
      kpi("입금 대기", `${s.pendingCount}건`, formatWon(s.pendingAmount)),
      kpi("발급 대기", `${s.unissuedCount}건`, "입금확인 · 미발급"),
      kpi("발급·전달 완료", `${s.doneCount}건`)),
    h("div", { class: "breakdowns" },
      h("div", { class: "card" }, h("h3", {}, "권별 현황"),
        s.byBook.length ? h("ul", {}, s.byBook.map((b) => row(b.title + (b.multi ? " *" : ""), `${b.paidCount}건 · ${formatWon(b.paidAmount)}`))) : none(),
        s.byBook.some((b) => b.multi) && h("p", { class: "hint" }, "* 다권 주문 포함. 여러 권 주문은 각 도서에 주문 합계가 함께 잡혀, 더하면 매출보다 클 수 있습니다.")),
      h("div", { class: "card" }, h("h3", {}, "월별 매출"),
        s.byMonth.length ? h("ul", {}, s.byMonth.map((m) => row(m.month, `${formatWon(m.amount)} · ${m.count}건`))) : none())));
}

/* ---------- 목록 ---------- */
function stateSelect(order, field, states, label) {
  const key = `${order.id}:${field}`;
  return h("select", {
    "aria-label": `${order.buyerName} ${label}`, "data-key": key,
    onchange: (e) => {
      if (updateOrder(order.id, { [field]: e.target.value })) say($("#ledgerState"), `${order.orderNo} ${label}를 바꿨어요.`);
      $(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
    }
  }, states.map((s) => h("option", { selected: s === order[field] }, s)));
}

function renderTable() {
  const list = filterOrders(orders, { query: $("#ledgerSearch").value, deposit: $("#filterDeposit").value, issue: $("#filterIssue").value });
  const button = (text, fn, extra = "") => h("button", { type: "button", class: `btn btn-line btn-small ${extra}`, onclick: fn }, text);
  $("#orderTable tbody").replaceChildren(...list.map((o) => h("tr", { "data-order": o.orderNo },
    h("td", { class: "nowrap" }, o.orderNo),
    h("td", { class: "nowrap" }, o.date),
    h("td", {}, h("b", {}, o.buyerName)),
    h("td", {}, o.contact),
    h("td", { class: "books" }, joinBooks(o.books)),
    h("td", { class: "num nowrap" }, formatWon(o.amount)),
    h("td", {}, stateSelect(o, "deposit", DEPOSIT_STATES, "입금 상태")),
    h("td", {}, stateSelect(o, "issue", ISSUE_STATES, "발급 상태")),
    h("td", { class: "note" }, o.note),
    h("td", {}, h("div", { class: "row-actions" },
      button("발급", () => hooks.onIssue(o.id)),
      button("편집", () => startEdit(o)),
      button("삭제", () => removeOrder(o), "danger"))))));
  const empty = $("#tableEmpty");
  empty.hidden = list.length > 0;
  empty.textContent = orders.length ? "조건에 맞는 주문이 없습니다." : "아직 주문이 없습니다. 위에서 첫 주문을 추가해 주세요.";
  $(".table-scroll").hidden = !list.length;
}

function render() { renderDash(); renderTable(); }

function removeOrder(o) {
  if (!confirm(`${o.orderNo} ${o.buyerName} 님 주문을 삭제할까요?`)) return;
  if (editingId === o.id) resetForm();
  if (commit(orders.filter((x) => x.id !== o.id))) say($("#ledgerState"), "주문을 삭제했어요.");
}

/* ---------- 추가·편집 폼 ---------- */
const bookBoxes = () => [...$("#oBooks").querySelectorAll("input")];
const knownBooks = () => [...BOOKS, ...hooks.getCustomBooks()];

export function renderBookChecks() {
  const checked = new Set(bookBoxes().filter((b) => b.checked).map((b) => b.value));
  $("#oBooks").replaceChildren(...knownBooks().map((b) => h("label", { class: b.status === "soon" ? "off" : "" },
    h("input", { type: "checkbox", value: b.title, disabled: b.status === "soon", checked: checked.has(b.title), onchange: fillAmount }),
    h("span", {}, b.title, b.status === "soon" ? " (준비 중)" : b.price ? ` · ${formatWon(b.price)}` : ""))));
}

function fillAmount() {
  const picked = new Set(bookBoxes().filter((b) => b.checked).map((b) => b.value));
  $("#oAmount").value = String(knownBooks().filter((b) => picked.has(b.title)).reduce((sum, b) => sum + (b.price || 0), 0));
}

function resetForm() {
  editingId = null;
  $("#addOrderForm").reset();
  $("#oDate").value = todayKst();
  $("#formTitle").textContent = "주문 추가";
  $("#btnSaveOrder").textContent = "주문 추가";
  $("#btnCancelEdit").hidden = true;
  say($("#formState"), "");
}

function startEdit(o) {
  resetForm();
  editingId = o.id;
  const boxes = bookBoxes();
  boxes.forEach((b) => { b.checked = !b.disabled && o.books.includes(b.value); });
  $("#oBookManual").value = joinBooks(o.books.filter((t) => !boxes.some((b) => b.checked && b.value === t)));
  $("#oNo").value = o.orderNo;
  $("#oDate").value = o.date;
  $("#oBuyer").value = o.buyerName;
  $("#oContact").value = o.contact;
  $("#oAmount").value = String(o.amount);
  $("#oDeposit").value = o.deposit;
  $("#oIssue").value = o.issue;
  $("#oNote").value = o.note;
  $("#formTitle").textContent = `주문 편집 · ${o.orderNo}`;
  $("#btnSaveOrder").textContent = "변경 내용 저장";
  $("#btnCancelEdit").hidden = false;
  goTo($("#oBuyer"));
}

function submitOrder(e) {
  e.preventDefault();
  const state = $("#formState");
  const stop = (text, el) => { say(state, text, "warn"); goTo(el); };
  const buyerName = $("#oBuyer").value.trim();
  const date = $("#oDate").value;
  const amount = $("#oAmount").value.replace(/[,\s원]/g, "");
  const books = [...new Set([...bookBoxes().filter((b) => b.checked).map((b) => b.value), ...splitBooks($("#oBookManual").value)])];
  if (!buyerName) return stop("구매자명을 입력해 주세요.", $("#oBuyer"));
  if (!date) return stop("날짜를 선택해 주세요.", $("#oDate"));
  if (!books.length) return stop("도서를 고르거나 직접 입력해 주세요.", $("#oBookManual"));
  if (!/^\d*$/.test(amount)) return stop("금액은 숫자만 입력해 주세요.", $("#oAmount"));
  const orderNo = $("#oNo").value.trim() || nextOrderNo(orders, date);
  if (orders.some((o) => o.orderNo === orderNo && o.id !== editingId)) return stop("이미 같은 주문번호가 있습니다.", $("#oNo"));
  const order = {
    id: editingId ?? makeId(), orderNo, date, buyerName, contact: $("#oContact").value.trim(), books,
    amount: Number(amount || 0), deposit: $("#oDeposit").value, issue: $("#oIssue").value, note: $("#oNote").value
  };
  const edited = editingId !== null;
  if (!commit(edited ? orders.map((o) => (o.id === editingId ? order : o)) : [...orders, order])) {
    say(state, "저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.", "warn");
    return undefined;
  }
  resetForm();
  say(state, edited ? `${orderNo} 주문을 고쳤어요.` : `${orderNo} 주문을 추가했어요.`);
  return undefined;
}

/* ---------- 파일 ---------- */
async function readInput(input) {
  const file = input.files[0];
  const buffer = file ? await file.arrayBuffer() : null;
  input.value = "";
  return buffer;
}

async function importCsv(e) {
  const state = $("#backupState");
  try {
    const buffer = await readInput(e.target);
    if (!buffer) return;
    let text;
    try { text = new TextDecoder("utf-8", { fatal: true }).decode(buffer); }
    catch { text = new TextDecoder("euc-kr").decode(buffer); } // 엑셀에서 다시 저장한 한글 CSV
    const parsed = parseCsv(text);
    const result = parsed.errors.length ? { orders: [], errors: parsed.errors } : csvRowsToOrders(parsed.rows, orders);
    if (!result.orders.length) {
      say(state, `가져올 주문이 없습니다. ${result.errors[0] ?? "머리글 아래에 주문이 있는지 확인해 주세요."}`, "warn");
      return;
    }
    const merged = mergeOrders(orders, result.orders);
    if (!commit(merged.orders)) { say(state, "브라우저에 저장하지 못해 가져오지 않았습니다.", "warn"); return; }
    const done = `${merged.total}건을 가져왔어요 (새 주문 ${merged.added}건 · 갱신 ${merged.updated}건).`;
    if (result.errors.length) say(state, `${done} 건너뛴 줄 ${result.errors.length}개 — ${result.errors.slice(0, 3).join(" / ")}`, "warn");
    else say(state, done);
  } catch { say(state, "CSV 파일을 읽지 못했습니다. 파일을 확인해 주세요.", "warn"); }
}

async function importJson(e) {
  const state = $("#backupState");
  const bad = "복원할 수 없는 파일입니다. 이 앱에서 내보낸 백업 JSON을 확인해 주세요.";
  try {
    const buffer = await readInput(e.target);
    if (!buffer) return;
    const result = parseBackup(new TextDecoder().decode(buffer));
    if (!result.ok) { say(state, bad, "warn"); return; }
    if (!confirm(`현재 주문 ${orders.length}건을 백업 파일의 ${result.orders.length}건으로 바꿀까요?`)) { say(state, "복원을 취소했어요. 주문 대장은 그대로입니다."); return; }
    if (commit(result.orders)) { resetForm(); say(state, `${result.orders.length}건을 복원했어요.`); }
    else say(state, "브라우저에 저장하지 못해 복원하지 않았습니다.", "warn");
  } catch { say(state, bad, "warn"); }
}

export function initLedger(options) {
  hooks = { ...hooks, ...options };
  const fill = (id, states, all) => $(id).replaceChildren(...(all ? [h("option", { value: "" }, "전체")] : []), ...states.map((s) => h("option", {}, s)));
  fill("#oDeposit", DEPOSIT_STATES); fill("#oIssue", ISSUE_STATES);
  fill("#filterDeposit", DEPOSIT_STATES, true); fill("#filterIssue", ISSUE_STATES, true);
  load();
  renderBookChecks();
  resetForm();
  render();
  $("#addOrderForm").addEventListener("submit", submitOrder);
  $("#btnCancelEdit").addEventListener("click", resetForm);
  $("#ledgerSearch").addEventListener("input", renderTable);
  $("#filterDeposit").addEventListener("change", renderTable);
  $("#filterIssue").addEventListener("change", renderTable);
  $("#btnExportCsv").addEventListener("click", () => {
    downloadFile(CSV_FILE_NAME, serializeCsv(orders), "text/csv;charset=utf-8");
    say($("#backupState"), `주문 ${orders.length}건을 CSV로 내보냈어요.`);
  });
  $("#btnBackupJson").addEventListener("click", () => {
    downloadFile(backupFileName(), JSON.stringify(buildBackup(orders), null, 2), "application/json");
    say($("#backupState"), `주문 ${orders.length}건을 백업했어요. 책 원본은 들어 있지 않습니다.`);
  });
  $("#importCsv").addEventListener("change", importCsv);
  $("#importJson").addEventListener("change", importJson);
  // 다른 탭에서 대장을 바꾸면 이 탭도 따라간다.
  window.addEventListener("storage", (e) => { if (e.key === ORDERS_KEY) { load(); render(); hooks.onChange(); } });
}

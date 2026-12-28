import { BOOKS, MAX_FILE_BYTES, SLOTS_KEY, THEME_KEY, downloadFile } from "../data/books.js";
import { joinTitles } from "../core/cart.js";
import { buildBuyerFileName, buildDeliveryMessage, buildMailto, isEmail } from "../core/delivery.js";
import { formatBytes, formatWon, isValidDate, todayKst } from "../core/format.js";
import { nextOrderNo } from "../core/ledger.js";
import { buildBuyerHtml, countForbidden, detectType, parseHtml } from "../core/watermark.js";
import { deleteOriginal, loadOriginals, saveOriginal } from "../store-idb.js";
import { $, copyText, goTo, h, initTheme, say } from "../dom.js";
import { findOrder, getOrders, initLedger, renderBookChecks, updateOrder } from "./ledger-ui.js";

const TYPE_NAME = { garden: "정원형", wind: "바람형", generic: "일반" };
const TYPE_DETAIL = {
  garden: "정원형(owner·편집 모달 감지)",
  wind: "바람형(#admin·exportBuyer 감지)",
  generic: "일반 HTML(일반 스트립 모드)"
};
const originals = new Map(); // 슬롯 id → { id, html, name, size, sha, title, type, found, cached, fromCache }
const issuedNos = [];        // 대장에 없는 직접 발급 번호도 이번 화면에서는 겹치지 않게
const downloaded = new Map(); // 주문 id → 이번 화면에서 내려받은 도서 제목
let customSlots = [];
let result = null;           // 마지막 발급 결과
let autoNo = "";
let toastTimer;

function toast(text) {
  $("#toast").textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $("#toast").textContent = ""; }, 4500);
}

/* ---------- ① 도서 슬롯 ---------- */
const allSlots = () => [...BOOKS, ...customSlots];
const slotById = (id) => allSlots().find((s) => s.id === id);
const slotState = (slot) => $(`#state-${CSS.escape(slot.id)}`);

function loadCustomSlots() {
  try {
    const list = JSON.parse(localStorage.getItem(SLOTS_KEY) || "[]");
    customSlots = Array.isArray(list) ? list.filter((s) => s && [s.id, s.title, s.short].every((v) => typeof v === "string")) : [];
  } catch { customSlots = []; }
}
function storeCustomSlots(next) {
  try { localStorage.setItem(SLOTS_KEY, JSON.stringify(next)); } catch { return false; }
  customSlots = next;
  return true;
}

function describe(record) {
  const doc = parseHtml(record.html);
  return { ...record, title: doc.title.trim() || "(제목 없음)", type: detectType(doc), found: countForbidden(record.html).total };
}

async function sha256(buffer) {
  if (!globalThis.crypto?.subtle) return "";
  const hash = await crypto.subtle.digest("SHA-256", buffer);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function detectText(rec) {
  if (rec.type !== "generic") return `감지됨 · ${TYPE_DETAIL[rec.type]} (제거 대상)`;
  return rec.found ? `관련 글자 ${rec.found}건 감지 · ${TYPE_DETAIL.generic} (제거 대상)` : `감지 안 됨 · ${TYPE_DETAIL.generic}`;
}

function slotCard(slot) {
  const rec = originals.get(slot.id);
  const cacheBox = h("input", { type: "checkbox", id: `cache-${slot.id}`, checked: !!rec?.cached });
  const small = (text, fn, extra = "") => h("button", { type: "button", class: `btn btn-line btn-small ${extra}`, onclick: fn }, text);
  return h("article", { class: "card slot", "data-slot": slot.id },
    h("h3", {}, slot.title),
    h("p", { class: "meta" }, slot.meta || "커스텀 도서"),
    h("label", { class: `btn file-btn btn-wide ${rec ? "btn-line" : "btn-main"}` }, rec ? "다른 원본 HTML 파일 선택" : "원본 HTML 파일 선택",
      h("input", { type: "file", id: `file-${slot.id}`, accept: ".html,.htm,text/html", "aria-label": `${slot.title} 원본 HTML 파일 선택`, onchange: (e) => pickFile(slot, e.target) })),
    rec && h("dl", { class: "file-meta" },
      h("dt", {}, "파일"), h("dd", {}, rec.name, rec.fromCache && h("b", {}, " · 캐시에서 불러옴")),
      h("dt", {}, "용량"), h("dd", {}, formatBytes(rec.size)),
      h("dt", {}, "SHA-256"), h("dd", {}, rec.sha ? rec.sha.slice(0, 8) : "이 환경에서는 계산할 수 없음"),
      h("dt", {}, "문서 제목"), h("dd", {}, rec.title),
      h("dt", {}, "관리자 코드"), h("dd", { class: "detect" }, detectText(rec))),
    h("p", { class: "state", id: `state-${slot.id}`, role: "status", "aria-live": "polite" }),
    h("label", { class: "cache-row" }, cacheBox, h("span", {}, "이 브라우저에만 캐시 저장 (IndexedDB)")),
    h("div", { class: "btn-row" },
      small("캐시 저장", () => saveCache(slot, cacheBox.checked)),
      small("캐시 삭제", () => removeCache(slot)),
      customSlots.includes(slot) && small("슬롯 삭제", () => removeSlot(slot), "danger")),
    h("p", { class: "hint" }, "저장하지 않으면 새로고침할 때 사라집니다. 원본은 이 브라우저 밖으로 나가지 않습니다."));
}

function renderSlots() {
  $("#slotGrid").replaceChildren(...allSlots().map(slotCard));
  const select = $("#wmSlot");
  const current = select.value;
  select.replaceChildren(...allSlots().map((s) => h("option", { value: s.id }, `${s.title}${originals.has(s.id) ? "" : " (원본 미등록)"}`)));
  if (slotById(current)) select.value = current;
}
function refreshSlot(slot, text, tone) {
  renderSlots();
  say(slotState(slot), text, tone);
}

async function pickFile(slot, input) {
  const file = input.files[0];
  if (!file) return;
  const stop = (text) => { input.value = ""; say(slotState(slot), text, "warn"); };
  if (file.size > MAX_FILE_BYTES) return stop(`파일이 너무 큽니다 (${formatBytes(file.size)}). 5MB 이하의 HTML 파일을 골라 주세요.`);
  if (!/\.html?$/i.test(file.name) && file.type !== "text/html") return stop("HTML 파일(.html)만 불러올 수 있습니다.");
  try {
    const buffer = await file.arrayBuffer();
    let html;
    try { html = new TextDecoder("utf-8", { fatal: true }).decode(buffer); }
    catch { return stop("글자 형식이 UTF-8이 아닌 파일입니다. UTF-8로 저장한 HTML 파일을 골라 주세요."); }
    if (!html.trim()) return stop("내용이 없는 파일입니다.");
    const wasCached = !!originals.get(slot.id)?.cached;
    originals.set(slot.id, describe({ id: slot.id, html, name: file.name, size: file.size, sha: await sha256(buffer) }));
    if (result?.slotId === slot.id) clearResult();
    refreshSlot(slot, wasCached
      ? "새 원본을 불러왔어요. 캐시에는 이전 파일이 남아 있으니, 바꾸려면 체크한 뒤 [캐시 저장]을 다시 눌러 주세요."
      : "원본을 불러왔어요. ②에서 전용 파일을 만들 수 있습니다.");
  } catch { return stop("파일을 읽지 못했습니다. 다시 선택해 주세요."); }
  return undefined;
}

async function saveCache(slot, agreed) {
  const rec = originals.get(slot.id);
  if (!rec) { say(slotState(slot), "먼저 원본 HTML 파일을 선택해 주세요.", "warn"); return; }
  if (!agreed) { say(slotState(slot), "먼저 ‘이 브라우저에만 캐시 저장’에 체크해 주세요.", "warn"); return; }
  try {
    const { id, html, name, size, sha } = rec;
    await saveOriginal({ id, html, name, size, sha });
    rec.cached = true;
    refreshSlot(slot, "이 브라우저에 저장했어요. 다음에 열 때 자동으로 불러옵니다.");
  } catch { say(slotState(slot), "브라우저에 저장하지 못했습니다. 저장 공간이나 시크릿 모드인지 확인해 주세요.", "warn"); }
}

async function removeCache(slot) {
  try {
    await deleteOriginal(slot.id);
    const rec = originals.get(slot.id);
    if (rec) { rec.cached = false; rec.fromCache = false; }
    refreshSlot(slot, rec ? "캐시를 삭제했어요. 지금 화면에서는 계속 쓸 수 있고, 새로고침하면 사라집니다." : "저장된 캐시가 없습니다.");
  } catch { say(slotState(slot), "캐시를 삭제하지 못했습니다. 다시 시도해 주세요.", "warn"); }
}

async function removeSlot(slot) {
  if (!confirm(`‘${slot.title}’ 슬롯과 저장된 원본 캐시를 삭제할까요?`)) return;
  try { await deleteOriginal(slot.id); }
  catch { say(slotState(slot), "캐시를 삭제하지 못해 슬롯을 그대로 두었습니다.", "warn"); return; }
  if (!storeCustomSlots(customSlots.filter((s) => s !== slot))) return;
  originals.delete(slot.id);
  if (result?.slotId === slot.id) clearResult();
  renderSlots();
  renderBookChecks();
}

function toggleCustom(open) {
  $("#customFields").hidden = !open;
  $("#openCustom").setAttribute("aria-expanded", String(open));
  if (open) $("#customTitle").focus();
}

function addCustomSlot(e) {
  e.preventDefault();
  const state = $("#customState");
  const title = $("#customTitle").value.trim();
  if (!title) { say(state, "제목을 입력해 주세요.", "warn"); goTo($("#customTitle")); return; }
  if (allSlots().some((s) => s.title === title)) { say(state, "같은 제목의 도서가 이미 있습니다.", "warn"); return; }
  const slot = { id: `custom-${Date.now().toString(36)}`, title, short: title.replace(/\s+/g, "").slice(0, 20), meta: "커스텀 도서" };
  if (!storeCustomSlots([...customSlots, slot])) { say(state, "브라우저에 저장하지 못했습니다.", "warn"); return; }
  $("#customTitle").value = "";
  toggleCustom(false);
  say(state, `‘${title}’ 슬롯을 추가했어요.`);
  renderSlots();
  renderBookChecks();
}

/* ---------- ② 발급 ---------- */
const linkedOrder = () => findOrder($("#orderSelect").value);
const issueButtons = ["#btnDownload", "#btnCopyDelivery", "#btnMailto", "#btnMarkDelivered"].map((s) => $(s));

function renderOrderSelect() {
  const select = $("#orderSelect");
  const current = select.value;
  select.replaceChildren(h("option", { value: "" }, "직접 입력"),
    ...[...getOrders()].reverse().map((o) => h("option", { value: o.id }, `${o.orderNo} · ${o.buyerName} · ${o.deposit} · ${o.issue}`)));
  select.value = findOrder(current) ? current : "";
}

function fillFromOrder() {
  clearResult();
  const o = linkedOrder();
  const state = $("#orderState");
  $("#wmBuyerName").value = o?.buyerName ?? "";
  $("#wmOrderNo").value = o?.orderNo ?? "";
  if (!o) { say(state, ""); return; }
  const slot = o.books.map((t) => allSlots().find((s) => s.title === t)).find(Boolean);
  if (slot) $("#wmSlot").value = slot.id;
  const info = [o.books.join(" / "), formatWon(o.amount), o.contact].filter(Boolean).join(" · ");
  if (o.deposit !== "입금확인") say(state, `${info} — ${o.deposit === "환불" ? "환불된 주문입니다." : "아직 입금 확인 전인 주문입니다."} 발급 전에 확인해 주세요.`, "warn");
  else if (!slot) say(state, `${info} — 이 도서와 이름이 같은 슬롯이 없습니다. 도서 슬롯을 직접 골라 주세요.`, "warn");
  else say(state, info);
}

function clearResult() {
  result = null;
  issueButtons.forEach((b) => b.classList.add("is-off"));
  say($("#issueState"), "");
  say($("#deliverState"), "");
  $("#safetyReport").replaceChildren(h("h3", {}, "안전 검사 리포트"), h("p", { class: "verdict idle" }, "전용 HTML을 만들면 검사 결과가 나옵니다"));
}

function renderReport(report) {
  const { before, after } = report;
  $("#safetyReport").replaceChildren(
    h("h3", {}, "안전 검사 리포트"),
    h("p", { class: `verdict ${report.ok ? "pass" : "fail"}` }, report.ok ? "안전 검증 통과 — 다운로드 가능" : "검사 실패 — 다운로드 잠금"),
    h("p", {}, "사용한 엔진: ", h("b", { id: "engineType" }, TYPE_NAME[report.type])),
    h("ul", { class: "checks" }, report.checks.map((c) => h("li", { class: c.pass ? "" : "bad", "data-check": c.id },
      h("span", { class: "mark" }, c.pass ? "✓" : "✕"),
      h("div", {}, h("b", {}, c.label), h("span", {}, c.detail))))),
    ...(report.ok ? [] : [h("p", {}, "아래 표에서 ‘발급 후’가 0이 아닌 글자가 남아 있습니다. 책 본문에 같은 문구가 있거나 처음 보는 구조일 수 있습니다.")]),
    h("details", { open: !report.ok },
      h("summary", {}, "금지 글자 상세 표"),
      h("table", {},
        h("thead", {}, h("tr", {}, h("th", {}, "글자"), h("th", { class: "num" }, "발급 전"), h("th", { class: "num" }, "발급 후"))),
        h("tbody", {}, Object.keys(before.byToken).map((t) => h("tr", {},
          h("td", {}, t), h("td", { class: "num" }, String(before.byToken[t])), h("td", { class: "num" }, String(after.byToken[t]))))))));
}

function generate() {
  clearResult();
  const state = $("#issueState");
  const slot = slotById($("#wmSlot").value);
  const rec = originals.get(slot.id);
  if (!rec) {
    const text = "먼저 ①에서 이 도서의 원본 HTML 파일을 불러와 주세요.";
    say(state, text, "warn");
    say(slotState(slot), text, "warn");
    goTo($(`#file-${CSS.escape(slot.id)}`));
    return;
  }
  const buyerName = $("#wmBuyerName").value.trim();
  if (!buyerName) { say(state, "구매자명(워터마크 이름)을 입력해 주세요.", "warn"); goTo($("#wmBuyerName")); return; }
  const issueDate = $("#wmDate").value;
  if (!isValidDate(issueDate)) { say(state, "발급일을 선택해 주세요.", "warn"); goTo($("#wmDate")); return; }
  if (!$("#wmOrderNo").value.trim()) {
    autoNo = nextOrderNo([...getOrders(), ...issuedNos.map((orderNo) => ({ orderNo }))], todayKst());
    $("#wmOrderNo").value = autoNo;
  }
  const orderNo = $("#wmOrderNo").value.trim();
  const order = linkedOrder();
  try {
    const { html, report } = buildBuyerHtml(rec.html, { buyerName, orderNo, issueDate, bookTitle: slot.title, bookId: slot.id });
    result = {
      html, report, buyerName, orderNo, slotId: slot.id, bookTitle: slot.title, orderId: order?.id ?? "",
      bookTitles: order?.books.includes(slot.title) ? order.books : [slot.title],
      contact: order?.contact ?? "", fileName: buildBuyerFileName({ bookShort: slot.short, buyerName, orderNo })
    };
  } catch (err) {
    say(state, `전용 파일을 만들지 못했습니다. ${err.message}`, "warn");
    return;
  }
  issuedNos.push(orderNo);
  renderReport(result.report);
  issueButtons.forEach((b) => b.classList.toggle("is-off", !result.report.ok || (b.id === "btnMarkDelivered" && !result.orderId)));
  if (result.report.ok) say(state, `전용 파일을 만들었어요: ${result.fileName}`);
  else say(state, "검사를 통과하지 못해 다운로드를 잠갔습니다. 리포트를 확인해 주세요.", "warn");
}

function ready() {
  if (result?.report.ok) return true;
  say($("#deliverState"), result ? "안전 검사를 통과하지 못한 파일은 내보낼 수 없습니다." : "먼저 [전용 HTML 만들기]를 눌러 주세요.", "warn");
  return false;
}

function download() {
  if (!ready()) return;
  const state = $("#deliverState");
  downloadFile(result.fileName, result.html, "text/html;charset=utf-8");
  const order = findOrder(result.orderId);
  if (!order) { toast("전용 파일을 내려받았어요."); say(state, "전용 파일을 내려받았어요."); return; }
  const done = downloaded.get(order.id) ?? new Set();
  downloaded.set(order.id, done.add(result.bookTitle));
  // 이미 전달완료인 주문을 다시 내려받을 때는 상태를 되돌리지 않는다.
  const delivered = order.issue === "전달완료";
  if (!delivered && !updateOrder(order.id, { issue: "발급완료" })) {
    say(state, "파일은 내려받았지만 주문 대장에 기록하지 못했습니다. 대장에서 직접 바꿔 주세요.", "warn");
    return;
  }
  const text = delivered ? "전용 파일을 내려받았어요. 대장은 ‘전달완료’ 그대로입니다." : "주문 대장에 ‘발급완료’로 기록했어요.";
  const rest = order.books.filter((t) => !done.has(t));
  toast(text);
  if (rest.length) say(state, `${text} 이 주문에는 ${joinTitles(rest)}도 있습니다. 도서 슬롯을 바꿔 이어서 만들어 주세요.`, "warn");
  else say(state, text);
}

async function copyDelivery() {
  if (!ready()) return;
  if (await copyText(buildDeliveryMessage(result))) say($("#deliverState"), "전달 문안을 복사했어요. 카카오톡·문자·메일에 붙여넣어 주세요.");
  else say($("#deliverState"), "복사하지 못했어요. 다시 한 번 눌러 주세요.", "warn");
}

function openMail() {
  if (!ready()) return;
  location.href = buildMailto({
    to: result.contact,
    subject: `[한솔 통합 서점] ${result.buyerName} 님 전용 파일 (${result.orderNo})`,
    body: buildDeliveryMessage(result)
  });
  say($("#deliverState"), `메일 앱을 열고 있어요. ${isEmail(result.contact) ? "" : "받는 사람 주소를 넣고, "}내려받은 전용 HTML을 직접 첨부해 주세요.`);
}

function markDelivered() {
  if (!ready()) return;
  if (!result.orderId) { say($("#deliverState"), "연결된 주문이 없습니다. ‘주문 불러오기’에서 주문을 고른 뒤 만들어 주세요.", "warn"); return; }
  if (updateOrder(result.orderId, { issue: "전달완료" })) say($("#deliverState"), "주문 대장에 ‘전달완료’로 기록했어요.");
  else say($("#deliverState"), "주문 대장에 기록하지 못했습니다. 대장에서 직접 바꿔 주세요.", "warn");
}

/* ---------- 시작 ---------- */
async function restoreCache() {
  try {
    for (const rec of await loadOriginals()) {
      if (slotById(rec.id) && !originals.has(rec.id)) originals.set(rec.id, { ...describe(rec), cached: true, fromCache: true });
    }
    if (originals.size) renderSlots();
  } catch { /* 시크릿 모드 등 IndexedDB를 못 쓰는 환경: 메모리로만 동작 */ }
}

initTheme($("#themeToggle"), THEME_KEY);
loadCustomSlots();
renderSlots();
initLedger({
  getCustomBooks: () => customSlots,
  onIssue: (id) => {
    $("#orderSelect").value = id;
    fillFromOrder();
    $("#issue").scrollIntoView({ behavior: "smooth", block: "start" });
    $("#btnGenerate").focus({ preventScroll: true });
  },
  onChange: () => {
    renderOrderSelect();
    // 발급에 연결된 주문이 삭제·교체되면 결과도 비운다.
    if (result?.orderId && !findOrder(result.orderId)) clearResult();
  }
});
renderOrderSelect();
clearResult();
$("#wmDate").value = todayKst();
$("#openCustom").addEventListener("click", () => toggleCustom($("#customFields").hidden));
$("#customSlotForm").addEventListener("submit", addCustomSlot);
$("#orderSelect").addEventListener("change", fillFromOrder);
$("#wmBuyerName").addEventListener("input", () => {
  // 자동으로 붙은 번호는 다른 구매자에게 넘어가지 않게 비운다.
  if (autoNo && $("#wmOrderNo").value === autoNo && !linkedOrder()) $("#wmOrderNo").value = "";
  clearResult();
});
["#wmOrderNo", "#wmDate", "#wmSlot"].forEach((s) => $(s).addEventListener("input", clearResult));
$("#btnGenerate").addEventListener("click", generate);
$("#btnDownload").addEventListener("click", download);
$("#btnCopyDelivery").addEventListener("click", copyDelivery);
$("#btnMailto").addEventListener("click", openMail);
$("#btnMarkDelivered").addEventListener("click", markDelivered);
restoreCache();

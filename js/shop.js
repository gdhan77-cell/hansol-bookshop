import { BOOKS, BANK_ACCOUNT, PHONE_DIGITS, PHONE_DISPLAY, THEME_KEY } from "./data/books.js";
import { cartTotal, pickBooks } from "./core/cart.js";
import { formatWon } from "./core/format.js";
import { buildOrderMessage, buildSmsHref, isIOS } from "./core/sms.js";
import { contactGuide, contactMissing } from "./core/contact.js";
import { $, copyText, fallbackCopy, goTo, h, initTheme, say } from "./dom.js";

const ios = isIOS();
const grid = $("#bookGrid");
const compareGrid = $("#compareGrid");
const fName = $("#fName"), fWay = $("#fWay"), fContact = $("#fContact");
const msgOut = $("#msgOut"), msgState = $("#msgState"), smsSend = $("#smsSend"), copyMsg = $("#copyMsg");
const pickBoth = $("#pickBoth"), bundleState = $("#bundleState");

function bookCard(book, index) {
  const onSale = book.status === "on";
  const pickId = `pick-${book.id}`;
  const card = h("article", { class: `book-card ${onSale ? "can-pick" : "is-soon"}`, "data-book": book.id },
    h("div", { class: "book-top" },
      h("div", { class: "cover", "aria-hidden": "true" }, book.short),
      h("div", { class: "book-head" },
        h("p", { class: "book-no" }, `${index + 1}`, h("span", { class: `badge ${onSale ? "badge-on" : "badge-soon"}` }, onSale ? "판매 중" : "준비 중")),
        h("h3", {}, onSale ? h("label", { for: pickId }, book.title) : book.title),
        h("p", { class: "author" }, book.author),
        h("p", { class: "meta" }, book.meta))),
    h("p", {}, book.blurb),
    onSale && h("p", { class: "sample" }, book.sample),
    onSale && h("ul", { class: "features" }, book.features.map((f) => h("li", {}, f))),
    onSale
      ? h("p", { class: "price" }, h("strong", {}, formatWon(book.price)))
      : h("p", { class: "price soon" }, book.sample),
    h("div", { class: "card-actions" },
      onSale && h("a", { class: "btn btn-line", href: book.detailUrl, target: "_blank", rel: "noopener", "aria-label": `${book.title} 맛보기 · 상세 보기 (새 창)` }, "맛보기 · 상세 보기 →"),
      h("label", { class: `pick ${onSale ? "" : "is-disabled"}` },
        h("input", { type: "checkbox", name: "pick", value: book.id, id: pickId, disabled: !onSale, "aria-label": `${book.title} ${onSale ? "신청에 담기" : "준비 중"}` }),
        h("span", {}, onSale ? "신청에 담기" : "준비 중"))));
  if (onSale) {
    card.addEventListener("click", (e) => {
      if (e.target.closest("a, label, input") || String(getSelection())) return;
      $("input[name=pick]", card).click();
    });
  }
  return card;
}

function compareCard(book) {
  const c = book.compare || {};
  return h("article", { class: "compare-card", "data-compare": book.id },
    h("p", { class: "compare-kicker" }, c.kicker || book.meta),
    h("h3", {}, book.title),
    h("p", { class: "author" }, book.author),
    h("p", { class: "compare-price" }, h("strong", {}, formatWon(book.price)), h("span", {}, ` · ${book.meta}`)),
    h("dl", { class: "compare-facts" },
      c.route && h("div", {}, h("dt", {}, "걷는 길"), h("dd", {}, c.route)),
      c.forWhom && h("div", {}, h("dt", {}, "이런 분께"), h("dd", {}, c.forWhom)),
      c.parts && h("div", {}, h("dt", {}, "수록"), h("dd", {}, c.parts)),
      c.sample && h("div", {}, h("dt", {}, "맛보기 3편"), h("dd", {}, c.sample))),
    h("a", { class: "btn btn-line btn-wide", href: book.detailUrl, target: "_blank", rel: "noopener", "aria-label": `${book.title} 맛보기 · 상세 보기 (새 창)` }, "맛보기 3편 읽어 보기 →"));
}

const boxes = () => [...grid.querySelectorAll("input[name=pick]:not(:disabled)")];
const selectedBooks = () => pickBooks(BOOKS, boxes().filter((b) => b.checked).map((b) => b.value));
const allPicked = () => { const list = boxes(); return list.length > 0 && list.every((b) => b.checked); };
const currentMessage = () => buildOrderMessage({ books: selectedBooks(), buyerName: fName.value, way: fWay.value, contact: fContact.value });

function renderCart() {
  const books = selectedBooks();
  const total = books.length ? formatWon(cartTotal(books)) : "—";
  $("#cartList").replaceChildren(...books.map((b) => h("li", {}, `『${b.title}』`)));
  $("#cartCount").textContent = books.length ? `선택한 책 ${books.length}권` : "아직 선택한 책이 없습니다.";
  $("#cartTotal").textContent = total;
  $("#acctTotal").textContent = total;
  $("#clearCart").hidden = !books.length;
  boxes().forEach((box) => {
    box.closest(".book-card").classList.toggle("is-picked", box.checked);
    box.nextElementSibling.textContent = box.checked ? "신청에 담았어요" : "신청에 담기";
  });

  const both = allPicked();
  pickBoth.textContent = both ? "두 권 선택 해제" : "두 권 모두 선택 · 27,000원";
  pickBoth.setAttribute("aria-pressed", String(both));

  if (books.length === 2) say(bundleState, `두 권을 담았어요 · 합계 ${total}. 아래 ‘신청 문안 만들기’에서 구매자명을 넣어 주세요.`);
  else if (books.length === 1) say(bundleState, `『${books[0].title}』 한 권을 담았어요 · ${total}. 두 권 함께는 27,000원입니다.`);
  else say(bundleState, "");
}

function renderMessage() {
  const ready = selectedBooks().length > 0 && fName.value.trim() !== "" && !contactMissing(fWay.value, fContact.value);
  msgOut.value = currentMessage();
  smsSend.setAttribute("href", ready ? buildSmsHref(msgOut.value, ios) : "#");
  [copyMsg, smsSend].forEach((b) => b.classList.toggle("is-off", !ready));
  say(msgState, "");
}

function refresh() { renderCart(); renderMessage(); }

/** 빠진 것이 있으면 안내하고 그 자리로 데려간다. */
function blocked(event) {
  if (!selectedBooks().length) {
    event.preventDefault();
    say(msgState, "먼저 위에서 신청할 책을 선택해 주세요.", "warn");
    goTo(boxes()[0]);
    return true;
  }
  if (!fName.value.trim()) {
    event.preventDefault();
    say(msgState, "먼저 위의 ‘구매자명’을 입력해 주세요.", "warn");
    goTo(fName);
    return true;
  }
  if (contactMissing(fWay.value, fContact.value)) {
    event.preventDefault();
    say(msgState, "이메일로 받으실 주소를 입력해 주세요.", "warn");
    goTo(fContact);
    return true;
  }
  return false;
}

function applyContactGuide() {
  const guide = contactGuide(fWay.value);
  $("#fContactLabel").textContent = guide.label;
  $("#fContactHint").textContent = guide.hint;
  fContact.placeholder = guide.placeholder;
  fContact.inputMode = guide.inputMode;
  fContact.setAttribute("inputmode", guide.inputMode);
  fContact.setAttribute("autocomplete", guide.autocomplete);
}

grid.append(...BOOKS.map(bookCard));
compareGrid.append(...BOOKS.filter((b) => b.status === "on").map(compareCard));
grid.addEventListener("change", refresh);

pickBoth.addEventListener("click", () => {
  const list = boxes();
  const both = list.every((b) => b.checked);
  list.forEach((b) => { b.checked = !both; });
  refresh();
});

$("#clearCart").addEventListener("click", () => {
  boxes().forEach((b) => { b.checked = false; });
  refresh();
  boxes()[0].focus({ preventScroll: true });
});
[fName, fContact].forEach((el) => el.addEventListener("input", renderMessage));
fWay.addEventListener("change", () => {
  applyContactGuide();
  renderMessage();
});

copyMsg.addEventListener("click", async (e) => {
  if (blocked(e)) return;
  if (await copyText(currentMessage())) say(msgState, "문안을 복사했어요. 카카오톡 대화방이나 문자에 붙여넣어 주세요.");
  else say(msgState, "복사하지 못했어요. 위 문안을 길게 눌러 직접 복사해 주세요.", "warn");
});

smsSend.addEventListener("click", (e) => {
  if (blocked(e)) return;
  const msg = currentMessage();
  // 문자 앱으로 넘어가기 전에, 누른 순간 안에서 먼저 복사해 둔다.
  fallbackCopy(msg);
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(msg).catch(() => {});
  smsSend.setAttribute("href", buildSmsHref(msg, ios));
  say(msgState, `문자 앱을 열고 있어요. 문안도 복사해 두었으니, 앱이 안 열리거나 내용이 비면 ${PHONE_DISPLAY}로 붙여넣어 보내 주세요.`);
});

$("#copyAcct").addEventListener("click", async () => {
  if (await copyText(BANK_ACCOUNT)) say($("#acctState"), "계좌번호를 복사했어요. 카카오뱅크 앱에 붙여넣어 주세요.");
  else say($("#acctState"), `복사하지 못했어요. 계좌번호 ${BANK_ACCOUNT}을(를) 직접 적어 주세요.`, "warn");
});
$("#copyNum").addEventListener("click", async () => {
  if (await copyText(PHONE_DIGITS)) say($("#numState"), `수신 번호 ${PHONE_DISPLAY}를 복사했어요.`);
  else say($("#numState"), `복사하지 못했어요. 수신 번호는 ${PHONE_DISPLAY}입니다.`, "warn");
});

initTheme($("#themeToggle"), THEME_KEY);
applyContactGuide();
refresh();

if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});

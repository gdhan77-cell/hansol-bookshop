import { cartTotal, joinTitles } from "./cart.js";
import { formatWon } from "./format.js";

export const SMS_NUMBER = "01087109935";

export function buildOrderMessage({ books = [], buyerName = "", way = "카카오톡", contact = "" } = {}) {
  const name = buyerName.trim() || "(구매자명)";
  const reach = contact.trim() ? ` (${contact.trim()})` : "";
  const total = formatWon(cartTotal(books));
  let what = "(책을 선택해 주세요)";
  if (books.length) {
    const amount = books.length > 1 ? `합계 ${total}` : total;
    what = `${joinTitles(books.map((b) => b.title))} ${books.length}권(${amount})`;
  }
  return `안녕하세요, ${what} 입금했습니다. 워터마크 이름: ${name} / 전달: ${way}${reach}`;
}

export function isIOS(nav = globalThis.navigator) {
  if (!nav) return false;
  return /iPad|iPhone|iPod/.test(nav.userAgent || "") || (nav.platform === "MacIntel" && nav.maxTouchPoints > 1);
}

export function buildSmsHref(message, ios = false) {
  return `sms:${SMS_NUMBER}${ios ? "&" : "?"}body=${encodeURIComponent(message)}`;
}

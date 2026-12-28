import { joinTitles } from "./cart.js";

const EMAIL = /^[^\s@?&,;<>"]+@[^\s@?&,;<>"]+\.[^\s@?&,;<>"]+$/;

export function isEmail(value) {
  return EMAIL.test(String(value ?? "").trim());
}

export function buildDeliveryMessage({ buyerName, bookTitles, orderNo }) {
  return `안녕하세요, 한솔 한경동입니다.
${joinTitles(bookTitles)} 구매자 ${buyerName} 님 전용 파일(주문번호 ${orderNo})을 보내드립니다.

첨부한 파일을 다운로드한 뒤 크롬(Chrome)에서 열어 주세요.
- 휴대전화: 파일을 다운로드한 뒤 크롬 앱으로 열기
- PC: 내려받은 파일을 크롬 창에 끌어다 놓기

이 파일에는 구매자 ${buyerName} 님 이름이 표시되는 워터마크가 들어 있으며, 본인만 사용해 주세요. 선물하시려면 받는 분 이름으로 새 파일을 만들어 드리겠습니다.
음성이 나오지 않거나 파일이 열리지 않으면 편하게 알려 주세요.
감사합니다.`;
}

/** 공백은 없애고, 파일명에 쓸 수 없는 문자는 _ 로 바꾼다. */
export function safeFilePart(value) {
  return String(value ?? "").replace(/\s+/g, "").replace(/[/\\?%*:|"<>\u0000-\u001f\u007f]/g, "_");
}

export function buildBuyerFileName({ bookShort, buyerName, orderNo }) {
  return `${[bookShort, buyerName, orderNo].map(safeFilePart).join("-")}.html`;
}

export function buildMailto({ to = "", subject, body }) {
  const address = isEmail(to) ? to.trim() : "";
  return `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

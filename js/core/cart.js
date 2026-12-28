/** 판매 중인 도서만 골라 진열 순서대로 돌려준다. */
export function pickBooks(books, ids) {
  const wanted = new Set(ids);
  return books.filter((b) => b.status === "on" && wanted.has(b.id));
}

export function cartTotal(selected) {
  return selected.reduce((sum, b) => sum + (b.price || 0), 0);
}

export function joinTitles(titles) {
  return titles.map((t) => `『${t}』`).join(", ");
}

export function formatOrderNo(dateStr, seq) {
  return `HS-${dateStr.slice(2).replaceAll("-", "")}-${String(seq).padStart(3, "0")}`;
}

/** 그 날짜의 가장 큰 번호 + 1. 없으면 001 */
export function nextOrderNo(orders, dateStr) {
  const prefix = formatOrderNo(dateStr, 0).slice(0, -3);
  let max = 0;
  for (const { orderNo } of orders) {
    if (typeof orderNo !== "string" || !orderNo.startsWith(prefix)) continue;
    const tail = orderNo.slice(prefix.length);
    if (/^\d+$/.test(tail)) max = Math.max(max, Number(tail));
  }
  return formatOrderNo(dateStr, max + 1);
}

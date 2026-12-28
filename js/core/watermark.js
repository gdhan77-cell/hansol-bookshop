// 워터마크 HTML 엔진. 위쪽은 문자열 순수 함수(Node에서도 동작), 아래쪽은 DOMParser가 필요한 함수.

export const FORBIDDEN_TOKENS = [
  "관리자 모드","이 글 수정","수정 저장","JSON 내보내기","구매자용 HTML 내보내기",
  "toggleAdmin","editPiece","saveEdit","exportBuyer","exportJSON","importJSON",
  'id="editor"','class="owner"','id="admin"',"buyerName","editKey","__BUYER_NAME__","garden.author"
];
export const ADMIN_FUNCTIONS = ["toggleAdmin", "editPiece", "saveEdit", "exportJSON", "importJSON", "exportBuyer"];
const ADMIN_LABELS = FORBIDDEN_TOKENS.slice(0, 5);
const PLACEHOLDER = "__BUYER_NAME__";

export function countOccurrences(text, needle) {
  return needle ? text.split(needle).length - 1 : 0;
}

export function countForbidden(html) {
  const byToken = {};
  let total = 0;
  for (const token of FORBIDDEN_TOKENS) total += byToken[token] = countOccurrences(html, token);
  return { total, byToken };
}

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/** <script> 안에 넣어도 안전한 JS 문자열 리터럴 */
export function jsString(value) {
  return JSON.stringify(String(value)).replaceAll("<", "\\u003c").replaceAll("\u2028", "\\u2028").replaceAll("\u2029", "\\u2029");
}
/** 어떤 따옴표 안에 들어가도 안전한 조각(따옴표 없이) */
const jsFragment = (value) => jsString(value).slice(1, -1).replaceAll("'", "\\u0027").replaceAll("`", "\\u0060").replaceAll("$", "\\u0024");

/* ---------- 작은 JS 스캐너 ---------- */
const isSpace = (c) => c === " " || c === "\t" || c === "\n" || c === "\r" || c === "\u00a0" || c === "\uFEFF";

function regexAllowed(src, prev) {
  if (prev < 0) return true;
  if ("(,=:[!&|?{;+-*%~^<>".includes(src[prev])) return true;
  const word = src.slice(Math.max(0, prev - 11), prev + 1).match(/(?:^|[^\w$.])([a-z]+)$/);
  return !!word && ["return", "typeof", "case", "in", "of", "void", "delete", "throw", "new", "else", "do", "yield", "await"].includes(word[1]);
}

/** i에서 문자열·템플릿·주석·정규식이 시작되면 그 끝 위치, 아니면 i, 닫히지 않으면 -1 */
function skipLiteral(src, i, prev) {
  const c = src[i];
  if (c === '"' || c === "'") {
    for (let k = i + 1; k < src.length; k += 1) {
      if (src[k] === "\\") k += 1;
      else if (src[k] === c) return k + 1;
    }
    return -1;
  }
  if (c === "`") {
    for (let k = i + 1; k < src.length; k += 1) {
      if (src[k] === "\\") k += 1;
      else if (src[k] === "`") return k + 1;
      else if (src[k] === "$" && src[k + 1] === "{") {
        const end = readBalanced(src, k + 1);
        if (end < 0) return -1;
        k = end - 1;
      }
    }
    return -1;
  }
  if (c !== "/") return i;
  if (src[i + 1] === "/") { const end = src.indexOf("\n", i); return end < 0 ? src.length : end; }
  if (src[i + 1] === "*") { const end = src.indexOf("*/", i + 2); return end < 0 ? -1 : end + 2; }
  if (!regexAllowed(src, prev)) return i;
  let inClass = false;
  for (let k = i + 1; k < src.length && src[k] !== "\n"; k += 1) {
    if (src[k] === "\\") k += 1;
    else if (src[k] === "[") inClass = true;
    else if (src[k] === "]") inClass = false;
    else if (src[k] === "/" && !inClass) {
      k += 1;
      while (/[a-z]/.test(src[k] ?? "")) k += 1;
      return k;
    }
  }
  return i;
}
const isComment = (src, i) => src[i] === "/" && (src[i + 1] === "/" || src[i + 1] === "*");

/** 여는 괄호 위치에서 짝이 맞는 닫는 괄호 다음 위치. 짝이 없으면 -1 */
function readBalanced(src, start) {
  let depth = 0;
  let prev = -1;
  let i = start;
  while (i < src.length) {
    const c = src[i];
    if (isSpace(c)) { i += 1; continue; }
    const end = skipLiteral(src, i, prev);
    if (end < 0) return -1;
    if (end > i) {
      if (!isComment(src, i)) prev = end - 1;
      i = end;
      continue;
    }
    if (c === "{" || c === "(" || c === "[") depth += 1;
    else if (c === "}" || c === ")" || c === "]") {
      depth -= 1;
      if (depth === 0) return i + 1;
    }
    prev = i;
    i += 1;
  }
  return -1;
}

function skipBlank(src, i) {
  while (i < src.length) {
    if (isSpace(src[i])) i += 1;
    else if (isComment(src, i)) {
      const end = skipLiteral(src, i, -1);
      if (end < 0) return src.length;
      i = end;
    } else break;
  }
  return i;
}

function cut(src, start, end) {
  const left = src.slice(0, start).replace(/[ \t]+$/, "");
  let right = src.slice(end).replace(/^[ \t]*(?:;[ \t]*)*/, "");
  if (left === "" || left.endsWith("\n")) right = right.replace(/^(?:[ \t]*\r?\n)+/, "");
  // 선언이 사라지면서 앞줄과 뒷줄이 한 문장으로 이어지는 것을 막는다.
  const last = left.trimEnd().slice(-1);
  const glue = last && !";{}".includes(last) && /^\s*[([`+\-/]/.test(right) ? ";" : "";
  return left + glue + right;
}

/** function 이름(...) {...} 을 통째로 제거. 대입형(const 이름 = () => {...})도 처리한다. */
export function removeJsFunction(src, name) {
  const id = name.replace(/[$]/g, "\\$&");
  const pattern = new RegExp(
    `(?:\\bexport\\s+)?(?:\\basync\\s+)?\\bfunction\\s*\\*?\\s*${id}\\s*(?=\\()` +
    `|(?:\\b(?:const|let|var)\\s+|\\bwindow\\.)${id}\\s*=\\s*(?:async\\s+)?(?:function\\b\\s*\\*?\\s*[\\w$]*\\s*)?(?=\\()`, "g");
  let out = src;
  let m;
  while ((m = pattern.exec(out))) {
    const declared = !m[0].includes("=");
    const params = readBalanced(out, m.index + m[0].length);
    if (params < 0) continue;
    let body = skipBlank(out, params);
    if (!declared && out.startsWith("=>", body)) body = skipBlank(out, body + 2);
    if (out[body] !== "{") continue;
    const end = readBalanced(out, body);
    if (end < 0) continue;
    if (!declared && /^\s*[,.([]/.test(out.slice(end, end + 40))) continue;
    out = cut(out, m.index, end);
    pattern.lastIndex = Math.max(0, m.index - 1);
  }
  return out;
}

/** 금지 토큰이 들어 있는 주석만 제거 */
export function removeTokenComments(src) {
  const hasToken = (s) => FORBIDDEN_TOKENS.some((t) => s.includes(t));
  if (!hasToken(src)) return src;
  let out = "";
  let from = 0;
  let prev = -1;
  let i = 0;
  while (i < src.length) {
    if (isSpace(src[i])) { i += 1; continue; }
    const end = skipLiteral(src, i, prev);
    if (end < 0) break;
    if (end === i) { prev = i; i += 1; continue; }
    if (!isComment(src, i)) prev = end - 1;
    else if (hasToken(src.slice(i, end))) { out += src.slice(from, i) + " "; from = end; }
    i = end;
  }
  return out + src.slice(from);
}

/** 실행 스크립트 한 개에서 관리자 코드를 걷어 내고 구매자명을 채운다. */
export function transformScript(src, buyerName) {
  let out = src;
  for (const name of ADMIN_FUNCTIONS) {
    out = removeJsFunction(out, name);
    out = out.replace(new RegExp(`\\bwindow\\.${name}\\s*=\\s*${name}\\s*;?`, "g"), "");
    out = out.replace(new RegExp(`[\\w$.]+(?:\\([^()\\n]*\\))?\\??\\.(?:addEventListener\\(\\s*['"]\\w+['"]\\s*,\\s*${name}\\s*\\)|on\\w+\\s*=\\s*${name}\\b(?!\\s*\\())\\s*;?`, "g"), "");
  }
  // 관리자에게만 보이던 템플릿 조각: ${admin?'...':''} / ${admin&&'...'}
  out = out.replace(/\$\{\s*admin\s*\?\s*(['"`])(?:\\[\s\S]|(?!\1)[^\\])*\1\s*:\s*(['"`])\2\s*\}/g, "");
  out = out.replace(/\$\{\s*admin\s*&&\s*(['"`])(?:\\[\s\S]|(?!\1)[^\\])*\1\s*(?:\|\|\s*(['"`])\2\s*)?\}/g, "");
  // 선언 제거. 다른 곳에서 아직 admin을 읽으면 책이 멈추므로 그때는 false 선언을 남긴다.
  const undeclared = out
    .replace(/\b(?:let|var)\s+admin\s*=\s*false\s*(?:;|(?=\r?\n))/g, "")
    .replace(/\b(let|var)\s+admin\s*=\s*false\s*,\s*/g, "$1 ")
    .replace(/,\s*admin\s*=\s*false\b/g, "");
  if (!/(?:^|[^\w$#.'"-])admin(?![\w$'":-])/.test(undeclared)) out = undeclared;

  out = out.replace(/(\bBUYER\s*=\s*)(?:"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\$])*`)/g, (_, head) => head + jsString(buyerName));
  out = out.replaceAll(PLACEHOLDER, () => jsFragment(buyerName));
  return removeTokenComments(out);
}

/* ---------- DOM 함수 ---------- */
const STRIP_SELECTOR = [
  ".owner", "script.owner", "dialog#editor", "#admin", "button.manage", "#editHere",
  ...ADMIN_FUNCTIONS.flatMap((f) => [`[onclick*="${f}"]`, `[onchange*="${f}"]`])
].join(",");
const ADMIN_LEFT_SELECTOR = '#editor,#admin,script.owner,[onclick*="exportBuyer"],[onclick*="toggleAdmin"]';
const NOTICE = "본인 전용/재배포 금지";

const STYLE = `
#hs-buyer-banner{position:sticky;top:0;z-index:9999;display:block;background:#253931;color:#fcfbf6;font:500 13px/1.5 "Noto Sans KR",sans-serif;text-align:center;padding:6px 10px;letter-spacing:-.01em;pointer-events:none}
#hs-buyer-footer{display:block;background:#f5eddd;color:#14110e;border-top:1px solid rgba(37,57,49,.15);font:500 13px/1.7 "Noto Sans KR",sans-serif;text-align:center;padding:16px 12px;letter-spacing:-.01em}
#hs-buyer-wm{position:fixed;inset:0;z-index:40;display:flex;align-items:center;justify-content:center;pointer-events:none;transform:rotate(-24deg);font:700 clamp(22px,5vw,40px)/1 "Noto Sans KR",sans-serif;color:#253931;opacity:.055;white-space:nowrap;letter-spacing:.04em}
body.dark #hs-buyer-wm{color:#fcfbf6;opacity:.06}
#wm~#hs-buyer-wm{padding-top:36vh}
@media print{#hs-buyer-banner,#hs-buyer-footer,#hs-buyer-wm{display:block!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}}
`;

const isJsonScript = (s) => /json/i.test(s.type || "");
const codeScripts = (doc) => [...doc.querySelectorAll("script")].filter((s) => !isJsonScript(s) && !s.hasAttribute("src"));

function readBookJson(doc) {
  const el = doc.querySelector("#book");
  if (!el) return null;
  try {
    const data = JSON.parse(el.textContent);
    return data && typeof data === "object" && !Array.isArray(data) ? { el, data } : null;
  } catch { return null; }
}

export function parseHtml(html, Parser = globalThis.DOMParser) {
  if (!Parser) throw new Error("이 기능은 브라우저에서만 쓸 수 있습니다.");
  return new Parser().parseFromString(html, "text/html");
}

export function detectType(doc) {
  if (doc.querySelector("dialog#editor.owner, script.owner")) return "garden";
  const book = readBookJson(doc);
  if (book && "buyer" in book.data) return "garden";
  if (doc.querySelector("#admin")) return "wind";
  if (codeScripts(doc).some((s) => /exportBuyer\s*\(|__BUYER_NAME__/.test(s.textContent))) return "wind";
  return "generic";
}

function strip(doc, type, buyerName) {
  doc.querySelectorAll("#hs-buyer-style,#hs-buyer-banner,#hs-buyer-footer,#hs-buyer-wm,meta[name='hs-buyer'],meta[name='hs-order']").forEach((el) => el.remove());
  doc.querySelectorAll(STRIP_SELECTOR).forEach((el) => el.remove());

  const scripts = codeScripts(doc);
  for (const s of scripts) {
    const next = transformScript(s.textContent, buyerName);
    if (next !== s.textContent) s.textContent = next;
  }
  if (type === "wind" && scripts.length && !scripts.some((s) => /\bBUYER\s*=(?!=)/.test(s.textContent))) {
    scripts[0].textContent = `const BUYER=${jsString(buyerName)};{const w=document.getElementById('wm');if(w)w.textContent=BUYER}\n${scripts[0].textContent}`;
  }
  if (type === "garden") {
    const book = readBookJson(doc);
    if (book) {
      book.data.buyer = buyerName;
      book.el.textContent = JSON.stringify(book.data).replaceAll("<", "\\u003c");
    }
  }

  // 이름표가 관리자용인 버튼. 남은 스크립트가 id로 찾는 버튼은 지우면 책이 멈출 수 있어 두고, 검사에서 잠근다.
  const code = scripts.map((s) => s.textContent).join("\n");
  doc.querySelectorAll("button, a, [role=button]").forEach((el) => {
    if (ADMIN_LABELS.some((t) => el.textContent.includes(t)) && !(el.id && code.includes(el.id))) el.remove();
  });

  const comments = [];
  const walker = doc.createTreeWalker(doc, 128);
  while (walker.nextNode()) comments.push(walker.currentNode);
  comments.filter((c) => countForbidden(c.data).total).forEach((c) => c.remove());
  doc.querySelectorAll("style").forEach((s) => {
    if (countForbidden(s.textContent).total) s.textContent = s.textContent.replace(/\/\*[\s\S]*?\*\//g, "");
  });

  // 본문·속성·JSON에 남은 이름 자리표시자
  const texts = doc.createTreeWalker(doc, 4);
  while (texts.nextNode()) {
    const node = texts.currentNode;
    if (!node.data.includes(PLACEHOLDER)) continue;
    const inScript = node.parentNode.nodeName === "SCRIPT";
    node.data = node.data.replaceAll(PLACEHOLDER, () => (inScript ? jsFragment(buyerName) : buyerName));
  }
  doc.querySelectorAll("*").forEach((el) => {
    for (const a of el.attributes) {
      if (!a.value.includes(PLACEHOLDER)) continue;
      const value = /^on/i.test(a.name) ? jsFragment(buyerName) : buyerName;
      el.setAttribute(a.name, a.value.replaceAll(PLACEHOLDER, () => value));
    }
  });
}

function inject(doc, { buyerName, orderNo, issueDate, bookTitle }) {
  const name = escapeHtml(buyerName);
  const no = escapeHtml(orderNo);
  const date = escapeHtml(issueDate);
  if (!doc.querySelector("meta[charset], meta[http-equiv='Content-Type' i]")) {
    doc.head.insertAdjacentHTML("afterbegin", '<meta charset="utf-8">');
  }
  doc.head.insertAdjacentHTML("beforeend",
    `<meta name="hs-buyer" content="구매자: ${name} · 주문번호: ${no} · 발급일: ${date} · ${NOTICE}">` +
    `<meta name="hs-order" content="${no}">`);
  const style = doc.createElement("style");
  style.id = "hs-buyer-style";
  style.textContent = STYLE;
  doc.head.append(style);
  doc.body.insertAdjacentHTML("afterbegin",
    `<div id="hs-buyer-banner" role="note">구매자 전용 · <b>${name}</b> · ${no} · ${date} · 본인 전용 / 재배포 금지</div>`);
  doc.body.insertAdjacentHTML("beforeend",
    `<div id="hs-buyer-wm" aria-hidden="true">한솔 한경동 글 · ${name}</div>` +
    `<footer id="hs-buyer-footer">구매자: ${name} · 주문번호: ${no} · 발급일: ${date} · ${NOTICE}<br>` +
    `『${escapeHtml(bookTitle)}』 한솔 한경동 글 · 문의 010-8710-9935</footer>`);
}

function inspect(html, before, type, { buyerName, orderNo, issueDate }, Parser) {
  const after = countForbidden(html);
  const doc = parseHtml(html, Parser);
  const adminElementsAfter = doc.querySelectorAll(ADMIN_LEFT_SELECTOR).length;
  // 특수문자가 이스케이프되어도 정확히 세도록, 다시 읽은 문서의 글자에서 센다.
  const text = `${doc.documentElement.textContent}\n${[...doc.querySelectorAll("meta[name^='hs-']")].map((m) => m.content).join("\n")}`;
  const names = countOccurrences(text, buyerName);
  const orders = countOccurrences(text, orderNo);
  const dates = countOccurrences(text, issueDate);
  const notices = countOccurrences(text, NOTICE);
  const checks = [
    { id: "forbidden", label: "관리자·편집·내보내기 코드 제거", pass: after.total === 0 && adminElementsAfter === 0, detail: `발급 전 ${before.total}건 → 발급 후 ${after.total}건` },
    { id: "name", label: "워터마크 이름 삽입", pass: names >= 2, detail: `이름 ${names}회` },
    { id: "order", label: "주문번호 삽입", pass: orders >= 1, detail: orders >= 1 ? "1회 이상" : "0회" },
    { id: "date", label: "발급일 삽입", pass: dates >= 1, detail: issueDate },
    { id: "notice", label: "재배포 금지 문구", pass: notices >= 1, detail: NOTICE }
  ];
  return {
    ok: checks.every((c) => c.pass),
    type,
    before: { forbiddenTotal: before.total, byToken: before.byToken },
    after: { forbiddenTotal: after.total, byToken: after.byToken },
    adminElementsAfter,
    checks
  };
}

export function buildBuyerHtml(originalHtml, { buyerName, orderNo, issueDate, bookTitle = "", bookId = "" }, Parser = globalThis.DOMParser) {
  const info = {
    buyerName: String(buyerName ?? "").trim(),
    orderNo: String(orderNo ?? "").trim(),
    issueDate: String(issueDate ?? "").trim(),
    bookTitle: String(bookTitle || bookId)
  };
  if (!info.buyerName) throw new Error("구매자명(워터마크 이름)을 입력해 주세요.");
  if (!info.orderNo) throw new Error("주문번호가 없습니다.");
  if (!info.issueDate) throw new Error("발급일을 입력해 주세요.");

  const before = countForbidden(originalHtml);
  const doc = parseHtml(originalHtml, Parser);
  const type = detectType(doc);
  strip(doc, type, info.buyerName);
  inject(doc, info);
  const html = `<!doctype html>\n${doc.documentElement.outerHTML}`;
  return { html, report: inspect(html, before, type, info, Parser) };
}

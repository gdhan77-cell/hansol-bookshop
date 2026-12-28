// 두 화면이 함께 쓰는 작은 DOM 도우미.
export const $ = (selector, root = document) => root.querySelector(selector);

/** h("button", { class:"btn", onclick: fn }, "글자") — 글자는 항상 텍스트로 들어가므로 HTML로 해석되지 않는다. */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith("on")) el.addEventListener(key.slice(2), value);
    else if (key === "value" || key === "checked" || key === "disabled") el[key] = value;
    else el.setAttribute(key, value === true ? "" : value);
  }
  el.append(...children.flat().filter((c) => c !== undefined && c !== null && c !== false));
  return el;
}

export function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text).then(() => true, () => fallbackCopy(text));
  }
  return Promise.resolve(fallbackCopy(text));
}

export function fallbackCopy(text) {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed"; ta.style.top = "0"; ta.style.left = "0"; ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch { ok = false; }
  document.body.removeChild(ta);
  return ok;
}

export function say(el, text, tone = "") {
  el.textContent = text;
  el.classList.toggle("is-warn", tone === "warn");
}

export function goTo(el) {
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.focus({ preventScroll: true });
}

export function initTheme(button, key) {
  const apply = (dark) => {
    document.body.classList.toggle("dark", dark);
    button.textContent = dark ? "☀ 밝게" : "🌙 다크";
    button.setAttribute("aria-pressed", String(dark));
  };
  let saved = null;
  try { saved = localStorage.getItem(key); } catch { /* 저장이 막힌 브라우저 */ }
  apply(saved === "dark");
  button.addEventListener("click", () => {
    const dark = !document.body.classList.contains("dark");
    apply(dark);
    try { localStorage.setItem(key, dark ? "dark" : "light"); } catch { /* 이번 화면에서만 적용 */ }
  });
}

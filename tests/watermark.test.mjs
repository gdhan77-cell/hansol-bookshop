import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ADMIN_FUNCTIONS, FORBIDDEN_TOKENS, countForbidden, escapeHtml, jsString, removeJsFunction, removeTokenComments, transformScript } from "../js/core/watermark.js";

const fixture = (name) => readFileSync(new URL(`./fixtures/sample-book-${name}-dummy.html`, import.meta.url), "utf8");
const wind = fixture("wind");
const windScript = wind.match(/<script>([\s\S]*?)<\/script>/)[1];
const parses = (src) => assert.doesNotThrow(() => new Function(src));

test("금지 토큰은 18개", () => {
  assert.equal(FORBIDDEN_TOKENS.length, 18);
  assert.equal(new Set(FORBIDDEN_TOKENS).size, 18);
});
test("더미 원본에서 관리자 토큰을 감지한다", () => {
  const g = countForbidden(fixture("garden")).byToken;
  for (const t of ["관리자 모드", "buyerName", "수정 저장", "JSON 내보내기", "editKey", 'id="editor"', 'class="owner"', "garden.author"]) assert.ok(g[t] > 0, t);
  const w = countForbidden(wind).byToken;
  for (const t of ["관리자 모드", ...ADMIN_FUNCTIONS, "__BUYER_NAME__", 'id="admin"']) assert.ok(w[t] > 0, t);
});
test("깨끗한 글은 0건", () => assert.equal(countForbidden("<p>바람이 분다</p>").total, 0));

for (const name of ["exportBuyer", "editPiece", "saveEdit"]) {
  test(`더미에서 ${name}만 빠지고 나머지는 산다`, () => {
    const out = removeJsFunction(windScript, name);
    assert.doesNotMatch(out, new RegExp(`function ${name}\\(`));
    for (const keep of ["download", "renderList", "openPiece", "speak", "toggleAdmin"]) assert.match(out, new RegExp(`function ${keep}\\(`));
    assert.match(out, /renderList\(\);\s*$/);
    parses(out);
  });
}
test("문자열·주석 안의 중괄호는 세지 않는다", () => {
  const src = `function x(){const a="}";const b='}\\'}';// }\n/* } */return a+b}\nfunction y(){return 1}`;
  assert.equal(removeJsFunction(src, "x"), "function y(){return 1}");
});
test("중첩 템플릿 리터럴", () => {
  const src = "function x(o){return `}${o.map(p=>`{${p?{a:'}'}.a:'{'}`).join('')}{`}\nlet z=1;";
  assert.equal(removeJsFunction(src, "x"), "let z=1;");
});
test("정규식 안의 중괄호·따옴표·대괄호", () => {
  const src = "function x(s){return s.replace(/[}/\"'`]{1,2}/g,'').split(/\\}/)}\nlet z=1;";
  assert.equal(removeJsFunction(src, "x"), "let z=1;");
});
test("나눗셈을 정규식으로 오해하지 않는다", () => {
  assert.equal(removeJsFunction("function x(a,b){return (a+b)/2+a/b}\nlet z='}';", "x"), "let z='}';");
});
test("기본값 객체 매개변수와 async", () => {
  assert.equal(removeJsFunction("async function x({a={}}={}){await a}\nlet z=1;", "x"), "let z=1;");
});
test("화살표·함수 대입형도 제거한다", () => {
  assert.equal(removeJsFunction("const x = async (e) => { return {e} };\nlet z=1;", "x"), "let z=1;");
  assert.equal(removeJsFunction("window.x=function(){ return 1 };\nlet z=1;", "x"), "let z=1;");
});
test("없는 이름은 원본 그대로, 비슷한 이름은 건드리지 않는다", () => {
  const src = "function saveEditor(){};;\n\n\nlet a=1;";
  assert.equal(removeJsFunction(src, "saveEdit"), src);
  assert.equal(removeJsFunction("function f(){", "f"), "function f(){");
});
test("뒤에 남는 세미콜론과 빈 줄을 정리한다", () => {
  assert.equal(removeJsFunction("let a=1;\nfunction x(){};;\n\n\nlet b=2;", "x"), "let a=1;\nlet b=2;");
});
test("제거 뒤 앞뒤 문장이 이어 붙지 않는다", () => {
  const out = removeJsFunction("let a=b\nfunction x(){}\n(function(){})()", "x");
  assert.match(out, /b\s*;\s*\(function/);
});
test("바람형 스크립트 변환: 금지 토큰 0, 문법 정상, 이름 삽입", () => {
  const out = transformScript(windScript, "홍길동");
  assert.equal(countForbidden(out).total, 0);
  assert.match(out, /const BUYER="홍길동";/);
  assert.match(out, /let filter=0, cur=null;/);
  assert.doesNotMatch(out, /\badmin\b/);
  parses(out);
});
test("따옴표·</script>·$&·역슬래시가 든 이름도 안전하다", () => {
  const name = `"'\`$&</script>\\\${1}`;
  for (const q of ['"', "'", "`"]) {
    const out = transformScript(`const BUYER=${q}__BUYER_NAME__${q};const t=${q}__BUYER_NAME__${q};`, name);
    assert.doesNotMatch(out, /<\/script/i);
    assert.deepEqual(new Function(`${out}return [BUYER,t]`)(), [name, name]);
  }
});
test("admin 선언의 여러 모양", () => {
  assert.equal(transformScript("let admin=false;go();", "홍").trim(), "go();");
  assert.equal(transformScript("let admin = false, x=1;", "홍"), "let x=1;");
  const out = transformScript('let x=1, admin=false;\nconst b=`${ admin ? `<button onclick="editPiece()">이 글 수정</button>` : "" }`;', "홍");
  assert.equal(out, "let x=1;\nconst b=``;");
});
test("다른 코드가 admin을 읽으면 false 선언을 남긴다", () => {
  assert.match(transformScript("let x=1, admin=false; if(admin) x=2;", "홍"), /admin=false/);
});
test("토큰이 든 주석만 제거한다", () => {
  const out = removeTokenComments("// 관리자 모드 함수\nlet a='http://x';/* editKey */ // 남길 주석\nlet b=1;");
  assert.equal(countForbidden(out).total, 0);
  assert.match(out, /http:\/\/x/);
  assert.match(out, /남길 주석/);
});
test("HTML·JS 이스케이프", () => {
  assert.equal(escapeHtml(`<b a="1">&'`), "&lt;b a=&quot;1&quot;&gt;&amp;&#39;");
  assert.equal(jsString("</script>"), '"\\u003c/script>"');
});

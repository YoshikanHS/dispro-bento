// 見出し（すべて・弁当・丼…）で しぼれるかの 試験（カード278・1.10 で .item { display:flex } が [hidden] に 勝って しぼれなくなった）
// 使い方：node tools/見出しの試験.mjs   （bento-order のフォルダで・copy-screens の あと。npm run build の はじめ〔prebuild〕でも 動く）
// ・jsdom の 中で 本物と 同じ mountScreen に 注文の画面を 出し、見出しを 押して 見えている 品（CSS で かくれていない .item）を 数える
// ・jsdom は Shadow DOM の 中の CSS を 当てない（!important・セレクタの 強さも 見ない）ので、この 試験が CSS を 読んで 計算する：
//   部品に 入った CSS（style の 文字）から display を 決める ルールを ひろい（@media は はば VIEW_W の 画面として）、
//   !important → 強さ（id・class・型）→ 後に 書いた もの の 順に 決める（ブラウザと 同じ 決め方）
// ・答え：すべて33・弁当13・丼8・カレー3・麺とご飯4・おにぎりとパック5（src/screens/元/データ/メニュー.js）
// ・CSS の [hidden] の 直しを 外した 形でも 動かし、× に なること（この 試験が こわれを 見つけられること）も 確かめる
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const require = createRequire(import.meta.url);
const ts = require(path.join(ROOT, "node_modules", "typescript"));
const { JSDOM } = require(path.join(ROOT, "node_modules", "jsdom"));
const { parse: parseSel } = require(path.join(ROOT, "node_modules", "css-what"));
const tr = (f) => ts.transpileModule(fs.readFileSync(path.join(ROOT, f), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
if (!fs.existsSync(path.join(ROOT, "src/screens/generated/order.ts"))) { console.error("先に copy-screens（src/screens/generated が 無い）"); process.exit(1); }

const dom = new JSDOM('<!doctype html><html><body><div id="host"></div></body></html>', { url: "https://fake.example/sites/test/SitePages/a.aspx", runScripts: "outside-only", pretendToBeVisual: true });
const w = dom.window;
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; };
w.HTMLElement.prototype.scrollIntoView = function () {};
w.matchMedia = w.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
w.print = () => {};
w.eval(fs.readFileSync(path.join(ROOT, "src/screens/元/データ/メニュー.js"), "utf8") + "\n;" + fs.readFileSync(path.join(ROOT, "src/screens/元/data.js"), "utf8") + "\n;window.OrderData = OrderData;");
const OrderData = w.OrderData;
const mods = {};
const load = (file, deps) => {
  const module = { exports: {} };
  const fn = new w.Function("exports", "require", "module", tr(file));
  fn(module.exports, (n) => deps(n), module);
  return module.exports;
};
mods["./generated/order"] = load("src/screens/generated/order.ts", () => ({}));
const ms = load("src/screens/mountScreen.ts", (n) => mods[n] || {});
const host = w.document.getElementById("host");
const C = { NOSHOW_DAYS: 30, NOSHOW_LIMIT: 3, PICKUP_DEADLINE: "13:00", POINT_USE: 20, POINT_MIN_YEN: 400, IN_PART: true };
const mount = async (mode) => ms.mountScreen(host, mode, OrderData, C, await ms.loadScreen(mode));

let bad = 0;
const ok = (label, expected, actual) => { const good = JSON.stringify(expected) === JSON.stringify(actual); if (!good) bad += 1; console.log("  " + (good ? "○" : "×") + " " + label + (good ? "" : "（答え " + JSON.stringify(expected) + " ／ 画面 " + JSON.stringify(actual) + "）")); };
const sh = () => host.shadowRoot;

// ---- CSS を 読んで display を 決める ----
const VIEW_W = 820; // iPad 縦
const mediaOk = (text) => text.replace(/^@media\s*/i, "").split(",").some((q) => {
  q = q.trim().toLowerCase();
  if (/print|prefers-|hover|pointer|orientation|reduced|not /.test(q)) return false;
  const conds = q.match(/\((min|max)-width:\s*(\d+)px\)/g) || [];
  return conds.every((c) => { const [, k, v] = c.match(/(min|max)-width:\s*(\d+)px/); return k === "min" ? VIEW_W >= Number(v) : VIEW_W <= Number(v); });
});
const spec = (tokens) => {
  const out = [0, 0, 0];
  for (const t of tokens) {
    if (t.type === "attribute") { if (t.name === "id" && t.action === "equals") out[0] += 1; else out[1] += 1; }
    else if (t.type === "pseudo") {
      if (Array.isArray(t.data)) {
        if (t.name === "where") continue;
        const best = t.data.map(spec).sort((x, y) => y[0] - x[0] || y[1] - x[1] || y[2] - x[2])[0] || [0, 0, 0];
        out[0] += best[0]; out[1] += best[1]; out[2] += best[2];
      } else out[1] += 1;
    } else if (t.type === "tag" || t.type === "pseudo-element") out[2] += 1;
  }
  return out;
};
// style の 文字を 読む（{ } の 入れ子・@media・@keyframes など）
function parseCss(text) {
  const rules = [];
  let order = 0;
  const walk = (s, active) => {
    let i = 0;
    while (i < s.length) {
      const open = s.indexOf("{", i);
      if (open < 0) break;
      const head = s.slice(i, open).replace(/\/\*[\s\S]*?\*\//g, "").trim();
      // 対に なる } を さがす
      let depth = 1;
      let j = open + 1;
      for (; j < s.length && depth > 0; j++) { if (s[j] === "{") depth += 1; else if (s[j] === "}") depth -= 1; }
      const body = s.slice(open + 1, j - 1);
      if (head.startsWith("@media")) walk(body, active && mediaOk(head));
      else if (head.startsWith("@supports")) walk(body, active);
      else if (head.startsWith("@")) { /* @keyframes・@font-face など：見ない */ }
      else if (active) {
        const m = body.match(/(?:^|;)\s*display\s*:\s*([^;!]+?)\s*(!\s*important)?\s*(?:;|$)/i);
        if (m) for (const sel of head.split(/,(?![^(]*\))/)) {
          let sp = [0, 0, 0];
          try { sp = spec(parseSel(sel.trim())[0]); } catch { /* そのまま */ }
          rules.push({ sel: sel.trim(), v: m[1].trim(), imp: !!m[2], sp, order: order++ });
        }
      }
      i = j;
    }
  };
  walk(text, true);
  return rules;
}
let RULES = null;
const rules = () => RULES || (RULES = parseCss([...sh().querySelectorAll("style")].map((s) => s.textContent).join("\n")));
const displayOf = (el) => {
  let best = null;
  for (const r of rules()) {
    let m = false;
    try { m = el.matches(r.sel); } catch { m = false; }
    if (!m) continue;
    const d = !best ? 1 : r.imp !== best.imp ? (r.imp ? 1 : -1) : (r.sp[0] - best.sp[0] || r.sp[1] - best.sp[1] || r.sp[2] - best.sp[2] || r.order - best.order);
    if (d > 0) best = r;
  }
  const inline = el.style.getPropertyValue("display");
  if (inline && !(best && best.imp)) return inline;
  if (best) return best.v;
  return el.hidden ? "none" : "block"; // ブラウザの はじめの 決まり（[hidden] は かくす）
};
const shown = (el) => { for (let e = el; e && e.nodeType === 1 && !e.classList.contains("bento-root"); e = e.parentElement) if (displayOf(e) === "none") return false; return true; };

const TABS = [["all", "すべて"], ["bento", "弁当"], ["don", "丼"], ["curry", "カレー"], ["men", "麺とご飯"], ["side", "おにぎりとパック"]];
const counts = () => {
  const out = {};
  for (const [id, name] of TABS) {
    sh().getElementById("tab-" + id).click();
    out[name] = [...sh().querySelectorAll(".item")].filter(shown).length;
  }
  sh().getElementById("tab-all").click();
  return out;
};
const ANSWER = { すべて: 33, 弁当: 13, 丼: 8, カレー: 3, 麺とご飯: 4, おにぎりとパック: 5 };

console.log("\n【場面1：見出しで しぼれる（今の CSS）】");
await mount("order");
RULES = null;
console.log("  （display を 決める ルール：" + rules().length + "）");
ok("見出しごとの 品の数", ANSWER, counts());

console.log("\n【場面2：[hidden] の 直しを 外すと この 試験が 見つける】");
const files = mods["./generated/order"].FILES;
const before = files["style.css"];
files["style.css"] = before.replace(/\.item\[hidden\],\[hidden\]\{display:none!important\}/g, "").replace(/(^|\})\[hidden\]\{display:none!important\}/g, "$1");
await mount("order");
RULES = null;
const broken = counts();
console.log("  （直しを 外した 形：" + JSON.stringify(broken) + "）");
ok("直しを 外した 形では しぼれない（× に なる）", false, JSON.stringify(broken) === JSON.stringify(ANSWER));
files["style.css"] = before;

console.log("\n" + (bad === 0 ? "ぜんぶ ○" : bad + "件 ×"));
process.exit(bad === 0 ? 0 : 1);

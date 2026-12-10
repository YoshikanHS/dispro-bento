// 📣 報告の 試験（カード291・11/24 先生「バグなどを 報告できる 仕組みを。ボタンを押すと 画面写真が撮られて、ひとこと書いて共有」）
// 使い方：node tools/報告の試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・jsdom の 中で 本物と 同じ mountScreen に 4つの 画面を 出す。データは src/screens/元/data.js（架空）
// ・jsdom では 絵に できないので「写真なしで 送る」の 道（撮れない 端末と 同じ）を 確かめる（止まらない こと）
// ・① 4画面に 📣 ② 押す → 窓（しゅるい・ひとこと・ほかの人の情報は書かないでね）③ 送る → 受け取りました・版・画面が 入る ④ 事務室の 一覧に 出る
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const require = createRequire(import.meta.url);
const ts = require(path.join(ROOT, "node_modules", "typescript"));
const { JSDOM } = require(path.join(ROOT, "node_modules", "jsdom"));
const tr = (f) => ts.transpileModule(fs.readFileSync(path.join(ROOT, f), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
if (!fs.existsSync(path.join(ROOT, "src/screens/generated/order.ts"))) { console.error("先に npm run build（src/screens/generated が 無い）"); process.exit(1); }

const dom = new JSDOM('<!doctype html><html><body><div id="host"></div></body></html>', { url: "https://fake.example/sites/test/SitePages/a.aspx", runScripts: "outside-only", pretendToBeVisual: true });
const w = dom.window;
const RealDate = w.Date;
let NOW = RealDate.now();
class FakeDate extends RealDate { constructor(...a) { if (a.length === 0) super(NOW); else super(...a); } static now() { return NOW; } }
w.Date = FakeDate;
const setNow = (iso) => { NOW = new RealDate(iso).getTime(); };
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
for (const m of ["order", "office", "shop", "label", "bill"]) mods["./generated/" + m] = load("src/screens/generated/" + m + ".ts", () => ({}));
const ms = load("src/screens/mountScreen.ts", (n) => mods[n] || {});
const host = w.document.getElementById("host");
const C = { NOSHOW_DAYS: 30, NOSHOW_LIMIT: 3, PICKUP_DEADLINE: "13:00", POINT_USE: 20, POINT_MIN_YEN: 400, IN_PART: true };
const mount = async (mode) => ms.mountScreen(host, mode, OrderData, C, await ms.loadScreen(mode));
const wait = (ms2) => new Promise((r) => setTimeout(r, ms2));

let bad = 0;
const ok = (label, expected, actual) => { const good = JSON.stringify(expected) === JSON.stringify(actual); if (!good) bad += 1; console.log("  " + (good ? "○" : "×") + " " + label + (good ? "" : "（答え " + JSON.stringify(expected) + " ／ 画面 " + JSON.stringify(actual) + "）")); };
const sh = () => host.shadowRoot;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const M = {};
OrderData.getMenu().forEach((m) => { M[m.id] = m; });
OrderData.login({ account: "test", class: "1年1組", number: "3", name: "" });
const person = OrderData.getUser();
const mine = () => OrderData.getOrdersByPerson(person).length;
const cart = () => [...sh().querySelectorAll("#cart-list > li[data-item]")].map((li) => li.dataset.item + ":" + (li.dataset.size || "-") + " x" + li.dataset.qty);
// iOS（iPad・iPhone の Safari・Teams）と 同じ できごとの 順（カード281）：
//   指を 置く → pointerdown（touch）・touchstart → 0.5秒で pointercancel（iOS が 出す）→ はなす → touchend → click
const pev = (el, type, pt) => { const e = new w.MouseEvent(type, { bubbles: true, composed: true, cancelable: true, clientX: 10, clientY: 10, button: 0 }); Object.defineProperty(e, "pointerType", { value: pt }); el.dispatchEvent(e); return e; };
const tev = (el, type) => { const e = new w.Event(type, { bubbles: true, composed: true, cancelable: true }); const t = type === "touchend" || type === "touchcancel" ? [] : [{ clientX: 10, clientY: 10 }]; Object.defineProperty(e, "touches", { value: t }); el.dispatchEvent(e); return e; };
const click = (el) => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, composed: true, detail: 1 }));
const iosPress = async (el, ms) => {
  pev(el, "pointerdown", "touch");
  const start = tev(el, "touchstart");
  await sleep(Math.min(ms, 500));
  if (ms > 500) { pev(el, "pointercancel", "touch"); await sleep(ms - 500); }
  tev(el, "touchend");
  click(el); // iOS は はなしたあと click も 出すことが ある
  await sleep(200);
  return start.defaultPrevented;
};
const $ = (id) => sh().getElementById(id);
console.log("\n【① 4画面に 📣】");
for (const m of ["order", "office", "shop", "label"]) {
  await mount(m);
  await sleep(20);
  ok(m + "：📣 が ある", true, !!$("report-open"));
}

console.log("\n【② ③ 注文の画面で 送る】");
await mount("order");
click($("report-open"));
await sleep(4300); // 絵に できない（jsdom）→ 4秒で あきらめて 写真なし
const dlg = $("report-dialog");
ok("窓が 出る・写真なしで 送ります・注意書き", [true, true, true], [!!dlg && dlg.open, /写真なしで 送ります/.test($("report-shot-msg").textContent), /ほかの人の情報は書かないでね/.test(dlg.textContent)]);
ok("しゅるいは 3つ", ["こわれている", "使いにくい", "アイデア"], [...dlg.querySelectorAll('input[name="report-kind"]')].map((r) => r.value));
click($("report-send"));
ok("ひとことも 写真も 無い ときは 送らない", true, /ひとことを 書いてね/.test($("report-message").textContent));
$("report-kind-1").checked = true;
$("report-text").value = "カートの 字が 小さい";
click($("report-send"));
await sleep(30);
ok("受け取りました", true, /✅ 受け取りました/.test(dlg.textContent));
const rows = await OrderData.readReports();
ok("報告に 1つ（しゅるい・ひとこと・画面・版）", [1, "使いにくい", "カートの 字が 小さい", "注文", true], [rows.length, rows[0].kind, rows[0].text, rows[0].screen, /^\d+\.\d+$/.test(rows[0].version)]);

console.log("\n【④ 事務室の 一覧】");
await mount("office");
await sleep(20);
click($("report-load"));
await sleep(50);
ok("事務室の 一覧に 出る", true, /【使いにくい】注文の 画面・v/.test($("report-list").textContent) && /カートの 字が 小さい/.test($("report-list").textContent));

console.log("\n【⑤ 窓の 外を 押すと 閉じる・書きかけは のこる（カード359）】");
// jsdom は 形を 計算しないので、窓の 四角を 100〜300 に する。外＝(5,5)・中＝(150,150)
const rect = (d) => { d.getBoundingClientRect = () => ({ left: 100, top: 100, right: 300, bottom: 300, width: 200, height: 200 }); };
const at = (d, x, y) => d.dispatchEvent(new w.MouseEvent("click", { bubbles: true, composed: true, detail: 1, clientX: x, clientY: y }));
await mount("order");
click($("report-open"));
await sleep(4300);
const d5 = $("report-dialog");
rect(d5);
$("report-text").value = "書きかけの 文";
$("report-text").dispatchEvent(new w.Event("input", { bubbles: true }));
at(d5, 150, 150);
ok("窓の 中（ふち）を 押しても 閉じない", true, d5.open);
at(d5, 5, 5);
ok("窓の 外（まわりの 暗い所）を 押すと 閉じる", false, d5.open);
click($("report-open"));
await sleep(4300);
ok("もう一度 開くと 書きかけの 文が のこっている", [true, "書きかけの 文"], [$("report-dialog").open, $("report-text").value]);
$("report-dialog").close();
// Esc で 閉じない 窓（cancel を 止める）は 外を 押しても 閉じない（取り消しの お知らせ など）
const keep = w.document.createElement("dialog");
sh().querySelector(".bento-main, main, body") ? (sh().querySelector(".bento-main") || sh().firstElementChild).appendChild(keep) : sh().appendChild(keep);
keep.addEventListener("cancel", (e) => e.preventDefault());
keep.showModal(); rect(keep);
at(keep, 5, 5);
ok("Esc で 閉じない 窓は 外を 押しても 閉じない", true, keep.open);
const plain = w.document.createElement("dialog");
(sh().querySelector(".bento-main") || sh().firstElementChild).appendChild(plain);
plain.showModal(); rect(plain);
at(plain, 5, 5);
ok("ほかの 窓も 外を 押すと 閉じる（報告.js が どの 画面にも 入っている）", false, plain.open);

console.log(bad ? "\n× " + bad + "こ" : "\nぜんぶ ○");
process.exit(bad ? 1 : 0);

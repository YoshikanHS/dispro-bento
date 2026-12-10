// 🖨 先生の分の 一覧表の 試験（カード313・11/25 事務室の先生「先生 1人ひとりの 1か月の 合計金額と、先生の 注文の 一覧表の 出力」）
// 使い方：node tools/先生の一覧表の試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・jsdom の 中で 本物と 同じ mountScreen に 事務室の画面を 出す。データは src/screens/元/data.js（架空）。時計は にせ（11/25）
// ・11月を えらぶ → 先生A の 合計が 手で 足した 数と 合う・取り消し／生徒／12月 は 入らない・一覧に 日付・品・量・A4 縦で 印刷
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
const $ = (id) => sh().getElementById(id);
const click = (el) => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, composed: true, detail: 1 }));
setNow("2026-11-25T15:00:00+09:00");
const mk = (date, who, id, size, qty, staff) => ({ shop: "bento", date, items: [{ id, name: M[id].name, size, price: M[id].price, qty }], totalCount: qty, totalPrice: M[id].price * qty, orderedAt: new Date().toISOString(), person: who, personClass: staff ? "職員室" : "1年1組", personNumber: "1", personName: "", buyer: staff ? "staff" : "" });
OrderData.addOrders([
  mk("2026-11-04", "先生A", "chickennanban", "normal", 1, true),
  mk("2026-11-12", "先生A", "katsudon", "large", 1, true),
  mk("2026-11-13", "先生A", "katsucurry", "normal", 1, true),
  mk("2026-11-06", "先生B", "toriten", "small", 2, true),
  mk("2026-11-06", "1年1組 1番", "chickennanban", "normal", 1, false),
  mk("2026-12-01", "先生A", "chickennanban", "normal", 1, true),
  { ...mk("2026-11-10", "事務室の人", "toriten", "normal", 1, false), buyer: "office" }, // カード332：事務室の分（現金）は 請求に 出ない
]);
const cc = OrderData.getOrders().find((o) => o.person === "先生A" && o.items[0].id === "katsucurry");
OrderData.addStatus(cc.id, OrderData.STATUS.canceled, { by: "事務室" });
await mount("office"); await sleep(30);
$("bill-month").value = "2026-11";
$("bill-month").dispatchEvent(new w.Event("change", { bubbles: true, composed: true }));
await sleep(20);
let printed = 0;
w.print = () => { printed += 1; };
const frame = $("bill-sheet-frame");
if (frame && frame.contentWindow) frame.contentWindow.print = () => { printed += 1; };
console.log("\n【先生の 一覧表（11月）】");
ok("「🖨 先生の一覧表を印刷」が ある（CSV の となり）", true, !!$("bill-sheet-print"));
click($("bill-sheet-print")); await sleep(20);
ok("印刷する（見えない iframe の 中）", 1, printed);
const doc = new w.DOMParser().parseFromString(frame.printHtml || "", "text/html");
ok("見出し「先生の分（月末の請求）2026年11月」", "先生の分（月末の請求）2026年11月", doc.querySelector("h1").textContent);
const sumRows = [...doc.querySelectorAll("table.sum tbody tr")].map((tr) => [...tr.children].map((td) => td.textContent));
const handA = M.chickennanban.price + M.katsudon.price; // 手で 足す（取り消した かつカレー・12月は 入れない）
ok("先生A の 合計が 手で 足した 数と 合う（2回・2個・" + handA + "円）", ["先生A", "2回", "2個", handA.toLocaleString("ja-JP") + "円"], sumRows.find((r) => r[0] === "先生A"));
ok("先生B（1回・2個）", ["先生B", "1回", "2個"], (sumRows.find((r) => r[0] === "先生B") || []).slice(0, 3));
ok("生徒の 分は 出ない", false, /1年1組/.test(doc.body.textContent));
ok("事務室の分（buyer: office）も 出ない（カード332）", false, /事務室の人/.test(doc.body.textContent));
ok("取り消した かつカレーは 入らない", false, /かつカレー/.test(doc.body.textContent));
ok("一覧に 日付・品・量（11/12（木） H かつ丼 大盛り）", true, [...doc.querySelectorAll("section tbody tr")].some((tr) => /^11\/12（木）H かつ丼大盛り1/.test(tr.textContent)));
ok("A4 縦", true, /size:A4 portrait/.test((doc.querySelector("style") || {}).textContent || ""));

console.log(bad ? "\n× " + bad + "こ" : "\nぜんぶ ○");
process.exit(bad ? 1 : 0);

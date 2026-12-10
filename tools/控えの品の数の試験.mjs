// 今日の控えの 帯で「品の 数」と「個数」を 分ける 試験（カード408・役の通し 6回目 B3）
// 使い方：node tools/控えの品の数の試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・jsdom の 中で 本物と 同じ mountScreen に 注文の 画面を 出す。データは src/screens/元/data.js（架空）。時計は にせ
// ・かつカレー ×2 だけ →「2個」（品 2つ と 出さない）／3品 ×1 →「品 3つ」／2品で 3個 →「品 2つ・3個」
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
const DAY = "2026-11-25";
const bento = Object.keys(M).filter((k) => M[k].shop === "bento");
const line = (k, qty) => ({ id: k, name: M[k].name, size: "normal", price: M[k].price, qty });
const who = (n) => { OrderData.logout && OrderData.logout(); OrderData.login({ account: "t408-" + n, class: "1年4組", number: String(n), name: "" }); };
const order = (lines) => OrderData.addOrders([{ shop: "bento", date: DAY, items: lines, totalCount: lines.reduce((s, l) => s + l.qty, 0), totalPrice: lines.reduce((s, l) => s + l.price * l.qty, 0), orderedAt: new w.Date().toISOString() }]);
const band = async () => { await mount("order"); await sleep(80); return ($("receipt-band") || { textContent: "" }).textContent; };
setNow(DAY + "T08:00:00+09:00");

console.log("\n【カード408：今日の控えの 品の 数 と 個数】");
who(1); order([line(bento[0], 2)]);
let t = await band();
ok("1品 ×2 →「2個」・「品 2つ」と 出さない", [true, false], [/・2個）/.test(t), /品 [0-9]+つ/.test(t)]);
who(2); order([line(bento[0], 1), line(bento[1], 1), line(bento[2], 1)]);
t = await band();
ok("3品 ×1 →「品 3つ」（個数は 足さない）", [true, false], [/・品 3つ）/.test(t), /個）/.test(t)]);
who(3); order([line(bento[0], 2), line(bento[1], 1)]);
t = await band();
ok("2品で 3個 →「品 2つ・3個」", true, /・品 2つ・3個）/.test(t));
who(4); order([line(bento[0], 1)]);
t = await band();
ok("1品 ×1 → 品の 数も 個数も 出さない", [false, false], [/品 [0-9]+つ/.test(t), /[0-9]個）/.test(t)]);
who(5); order([line(bento[0], 1)]); order([line(bento[0], 1)]); // 同じ No（377）で 同じ 品を 2回
t = await band();
ok("同じ 品を 2回に 分けて 1個ずつ →「2個」", [true, false], [/・2個）/.test(t), /品 [0-9]+つ/.test(t)]);

console.log(bad ? "\n× " + bad + "こ" : "\nぜんぶ ○");
process.exit(bad ? 1 : 0);

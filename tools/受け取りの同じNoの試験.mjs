// 🧾 受け取りの 同じ No の 試験（カード397・役の通し 5回目 B1）
// 使い方：node tools/受け取りの同じNoの試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・同じ人が 同じ日に 2回 注文（同じ No）→ 弁当屋さんの「🧾 受け取り」で 1行・人数は No の 数・押すと 2つとも 受け取り済・元にもどすで 2つとも もどる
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

let bad = 0;
const ok = (label, expected, actual) => { const good = JSON.stringify(expected) === JSON.stringify(actual); if (!good) bad += 1; console.log("  " + (good ? "○" : "×") + " " + label + (good ? "" : "（答え " + JSON.stringify(expected) + " ／ 画面 " + JSON.stringify(actual) + "）")); };
const sh = () => host.shadowRoot;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const M = {};
OrderData.getMenu().forEach((m) => { M[m.id] = m; });
const $ = (id) => sh().getElementById(id);
const click = (el) => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, composed: true, detail: 1 }));
setNow("2026-11-24T09:00:00+09:00");
const DAY = "2026-11-24";
const mk = (cls, num, id, qty, hour) => ({ shop: "bento", date: DAY, items: [{ id, name: M[id].name, size: "normal", price: M[id].price, qty }], totalCount: qty, totalPrice: M[id].price * qty, orderedAt: DAY + "T0" + hour + ":10:00+09:00", personClass: cls, personNumber: num, personName: "", buyer: "" });
// 3人。1年1組3番 だけ 2回（チキン南蛮 → 焼おにぎり）
const people = [["1年1組", "3"], ["1年2組", "12"], ["2年1組", "5"]];
for (const [cls, num] of people) {
  OrderData.login({ account: cls + num, class: cls, number: num, name: "" });
  OrderData.addOrders([mk(cls, num, "chickennanban", 1, 8)]);
}
OrderData.login({ account: "1年1組3", class: "1年1組", number: "3", name: "" });
OrderData.addOrders([mk("1年1組", "3", "yakionigiri", 2, 9)]);
const mine = OrderData.getOrdersByDate(DAY).filter((o) => o.personClass === "1年1組");
ok("同じ人の 2つの 注文は 同じ No", true, mine.length === 2 && mine[0].no === mine[1].no);
const NO = mine[0].no;

console.log("\n【弁当屋さんの「🧾 受け取り」】");
await mount("shop"); await sleep(50);
const v = $("view-pickup"); if (v) click(v); await sleep(30);
const rows = () => [...sh().querySelectorAll("#pickup-list .pickup-row")].filter((r) => r.dataset.no === String(NO));
ok("No." + NO + " は 1行", 1, rows().length);
ok("人数は No の 数「0／3人」", "受け取り済 0 ／ 3人", ($("pickup-count") || {}).textContent);
const r = rows()[0];
ok("品は 2つとも 出る", true, !!r && /チキン南蛮/.test(r.textContent) && /焼おにぎり/.test(r.textContent));
const yen = M.chickennanban.price + M.yakionigiri.price * 2;
ok("金額は 足した 数", yen.toLocaleString("ja-JP") + "円", r ? r.querySelector(".pickup-price").textContent : "");

console.log("\n【押すと 2つとも 受け取り済・元にもどす で 2つとも もどる】");
click($("pickup-done-" + NO)); await sleep(30);
const st = () => OrderData.getOrdersByDate(DAY).filter((o) => o.no === NO).map((o) => o.status);
ok("2つとも 受け取り済", [OrderData.STATUS.received, OrderData.STATUS.received], st());
ok("「1／3人」", "受け取り済 1 ／ 3人", ($("pickup-count") || {}).textContent);
ok("受け取り済の あとも 1行", 1, rows().length);
const undo = sh().querySelector(".pickup-undo-btn");
if (undo) click(undo); await sleep(30);
ok("元にもどす で 2つとも まだ に もどる", false, st().some((s) => s === OrderData.STATUS.received));
ok("「0／3人」に もどる", "受け取り済 0 ／ 3人", ($("pickup-count") || {}).textContent);

console.log(bad ? "\n× " + bad + "こ" : "\nぜんぶ ○");
process.exit(bad ? 1 : 0);

// 🎟 ポイントの オン／オフの 試験（カード357・11/26 先生「画面で 操作する 前提で 作っておく」）
// 使い方：node tools/ポイントのオンオフの試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・jsdom の 中で 本物と 同じ mountScreen に 事務室・注文の画面を 出す。データは src/screens/元/data.js（架空）。時計は にせ
// ・事務室で オフ → 生徒の画面に ポイントカードが 出ない・0。オフの 日の 注文では たまらない。オン → 前の 数が もどる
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
const storage = () => w.dispatchEvent(new w.StorageEvent("storage", { key: "bento-orders" }));
const DAY = "2026-11-24";
setNow(DAY + "T09:00:00+09:00");
const id = Object.keys(M).find((k) => M[k].shop === "bento" && M[k].price >= 500);
const buy = (date) => {
  OrderData.addOrders([{ shop: "bento", date, items: [{ id, name: M[id].name, size: "normal", price: M[id].price, qty: 1 }], totalCount: 1, totalPrice: M[id].price, orderedAt: new w.Date().toISOString() }]);
  const o = OrderData.getOrdersByPerson(person).pop();
  OrderData.addStatus(o.id, OrderData.STATUS.received);
};

console.log("\n【① はじめは オン・受け取ると 1ポイント】");
buy(DAY);
ok("はじめは オン・1ポイント", [true, 1], [OrderData.getPointsOn(), OrderData.getPoints(person)]);
await mount("order"); await sleep(50);
ok("注文の画面に ポイントカードが 出る", false, $("point-card").hidden);

console.log("\n【② 次の日 事務室で オフ → 生徒の画面に 出ない・0】");
setNow("2026-11-25T09:00:00+09:00");
await mount("office"); await sleep(50);
ok("事務室に「🎟 ポイント：オン（押すと オフ）」", [true, "true"], [/ポイント：オン/.test($("office-points").textContent), $("office-points").getAttribute("aria-pressed")]);
click($("office-points")); await sleep(20);
ok("押すと オフ・ボタンも「オフ」", [false, "false", true], [OrderData.getPointsOn(), $("office-points").getAttribute("aria-pressed"), /ポイント：オフ/.test($("office-points").textContent)]);
buy("2026-11-25"); // オフの 日の 注文
ok("オフの あいだは 0（交換も できない）", [0, null], [OrderData.getPoints(person), OrderData.requestSwap ? OrderData.requestSwap() : null]);
await mount("order"); await sleep(50);
ok("注文の画面に ポイントカードが 出ない", true, $("point-card").hidden);

console.log("\n【③ その次の日 オン → 前の 数が もどる・オフの日の 分は たまらない】");
setNow("2026-11-26T09:00:00+09:00");
await mount("office"); await sleep(50);
click($("office-points")); await sleep(20);
ok("オンに もどる・1ポイント（11/24 の 分だけ・11/25 は オフ）", [true, 1], [OrderData.getPointsOn(), OrderData.getPoints(person)]);
buy("2026-11-26");
ok("オンの 日の 注文は また たまる（2）", 2, OrderData.getPoints(person));
await mount("order"); await sleep(50);
ok("注文の画面に ポイントカードが また 出る", false, $("point-card").hidden);

console.log(bad ? "\n× " + bad + "こ" : "\nぜんぶ ○");
process.exit(bad ? 1 : 0);

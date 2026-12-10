// 🚫 来なかった の 数え：オン／オフの 試験（カード368・11/27 先生 OK「本物に入れて」）
// 使い方：node tools/来なかったのオンオフの試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・jsdom の 中で 本物と 同じ mountScreen に 事務室・注文の画面を 出す。データは src/screens/元/data.js（架空）。時計は にせ
// ・はじめは オフ：3日 受け取り済なし → 来なかった 0・注文が 止まらない。オン → 今まで どおり 3回で 止まる。オフに もどすと また 止まらない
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
const id = Object.keys(M).find((k) => M[k].shop === "bento" && M[k].price >= 500);
const buy = (date) => {
  OrderData.addOrders([{ shop: "bento", date, items: [{ id, name: M[id].name, size: "normal", price: M[id].price, qty: 1 }], totalCount: 1, totalPrice: M[id].price, orderedAt: new w.Date().toISOString() }]);
};
const noshows = () => OrderData.getOrdersByPerson(person).filter((o) => o.status === OrderData.STATUS.noshow).length;

console.log("\n【① はじめは オフ・3日 受け取り済なし → 来なかった 0・止まらない】");
for (const d of ["2026-11-24", "2026-11-25", "2026-11-26"]) { setNow(d + "T09:00:00+09:00"); buy(d); }
setNow("2026-11-27T14:00:00+09:00");
ok("はじめは オフ", false, OrderData.getNoShowOn());
await mount("order"); await sleep(50);
ok("注文の画面を 開いても 来なかった 0・止まらない", [0, false, 0], [noshows(), OrderData.isPersonStopped(person), OrderData.getNoShowPeople().length]);
await mount("office"); await sleep(50);
ok("事務室にも つけない（0）", 0, noshows());
ok("事務室に「🚫 来なかった の 数え：オフ（押すと オン）」", [true, "false"], [/数え：オフ/.test($("office-noshow").textContent), $("office-noshow").getAttribute("aria-pressed")]);
ok("事務室の 止まっている人の 一覧も 0", 0, OrderData.getNoShowPeople().length);

console.log("\n【② オンに すると 今まで どおり（3回で 止まる）】");
click($("office-noshow")); await sleep(20);
ok("押すと オン・ボタンも「オン」", [true, "true", true], [OrderData.getNoShowOn(), $("office-noshow").getAttribute("aria-pressed"), /数え：オン/.test($("office-noshow").textContent)]);
ok("来なかった 3・止まる", [3, true], [noshows(), OrderData.isPersonStopped(person)]);

console.log("\n【③ オフに もどす → 自動の 来なかった は 出ない・止まらない（行は 消さない）】");
click($("office-noshow")); await sleep(20);
ok("オフ・来なかった 0・止まらない", [false, 0, false], [OrderData.getNoShowOn(), noshows(), OrderData.isPersonStopped(person)]);
await mount("order"); await sleep(50);
ok("注文の画面を 開いても 0・止まらない", [0, false], [noshows(), OrderData.isPersonStopped(person)]);

console.log("\n【④ もう一度 オン → 前の 3回が もどる】");
await mount("office"); await sleep(50);
click($("office-noshow")); await sleep(20);
ok("オン・3・止まる", [true, 3, true], [OrderData.getNoShowOn(), noshows(), OrderData.isPersonStopped(person)]);

console.log(bad ? "\n× " + bad + "こ" : "\nぜんぶ ○");
process.exit(bad ? 1 : 0);

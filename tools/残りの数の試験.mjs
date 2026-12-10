// 残りの数の 試験（カード303・301・11/24 先生「のこり2個 と 売り場にのこり2個 の 違いは？ 1つに」「カートに 在庫以上は 入れられない仕組みに」「売り切れた メニューは 消していく」）
// 使い方：node tools/残りの数の試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・jsdom の 中で 本物と 同じ mountScreen に 注文の画面を 出す。データは src/screens/元/data.js（架空）。時計は にせ（11/25 水 10:00）
// ・303：この日だけ（2）が いつもの数（10）より 優先・出るのは 値段の となりの「残り2個」だけ（🏪 売り場の札・きょうは3個 注文ずみ は 出ない）
// ・301：残り2の品は カートに 2つまで・3つめで その品の カードに「⛔ 残り2個までです」／1日3個 も 同じ／売り切れの品は 一覧から かくれ、下に「売り切れ 1品（…）」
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
const DAY = "2026-11-25";
setNow(DAY + "T10:00:00+09:00");
const ids = OrderData.getMenu().filter((m) => m.shop === "bento").map((m) => m.id);
const [X, Y] = ids;
OrderData.setUsualLimits && OrderData.setUsualLimits({ [X]: 10 });
OrderData.addLimits(DAY, { [X]: 2 });
await mount("order");
const add = async (id, n) => { for (let i = 0; i < n; i++) { click($("add-" + id)); await sleep(20); } };
const inCart = (id) => cart().filter((c) => c.startsWith(id + ":")).reduce((s, c) => s + Number(c.split(" x")[1]), 0);

console.log("\n【303：残りは 1つ】");
ok("値段の となりに「残り2個」（この日だけ 2 が いつもの 10 より 優先）", "残り2個", ($("left-" + X) || {}).textContent);
ok("🏪 売り場の札は 出ない", 0, sh().querySelectorAll(".leftover-label").length);

console.log("\n【301：カートに 残りより 多くは 入らない】");
await add(X, 3);
ok("3回 押しても カートは 2つ", 2, inCart(X));
ok("3つめで その品の カードに わけ", "⛔ 残り2個までです", ((sh().querySelector("#item-" + X + " .cap-note")) || {}).textContent);
click($("cart-hold")); // （注文は しない・カートを からに するため 下で saveCart）
OrderData.saveCart({});
await mount("order");
await add(Y, 4);
ok("1日3個：4回 押しても 3つ・わけ", [3, "⛔ 1日に ぜんぶで 3個までです"], [inCart(Y), ((sh().querySelector("#item-" + Y + " .cap-note")) || {}).textContent]);
OrderData.saveCart({});
OrderData.addOrders([{ shop: "bento", date: DAY, items: [{ id: Y, name: "", size: "normal", price: 500, qty: 1 }], totalCount: 1, totalPrice: 500, orderedAt: new Date().toISOString(), person, personClass: "1年1組", personNumber: "3", personName: "", buyer: "" }]);
await mount("order");
ok("注文したあとも 品ごとの「きょうは〇個 注文ずみ」は 出ない", 0, sh().querySelectorAll(".day-left").length);

console.log("\n【301：売り切れの品は かくす】");
OrderData.addLimits(DAY, { [X]: 0 });
await mount("order");
ok("売り切れの品は 一覧に 出ない", "none", $("item-" + X).style.display);
ok("下に「売り切れ 1品（…）」", true, /^売り切れ 1品（.+）$/.test(($("soldout-summary") || {}).textContent || ""));
OrderData.addLimits(DAY, { [X]: 5 });
w.dispatchEvent(new w.StorageEvent("storage", { key: "bento-orders" }));
await sleep(30);
ok("数を もどすと また 出る・下の 1行も 消える", ["", true], [$("item-" + X).style.display, $("soldout-summary").hidden]);

console.log(bad ? "\n× " + bad + "こ" : "\nぜんぶ ○");
process.exit(bad ? 1 : 0);

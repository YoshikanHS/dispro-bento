// 🐔 とり天なしの 試験（カード308・11/25 事務室の先生「弁当屋さんから『鳥無くなりました』と連絡が来たときだけ。ボタン1つで全部売り切れに」）
// 使い方：node tools/とり天なしの試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・jsdom の 中で 本物と 同じ mountScreen に 事務室・注文・弁当屋さんの画面を 出す。データは src/screens/元/data.js（架空）。時計は にせ（11/24 火 9:00）
// ・場面1：事務室で「🐔 とり天なし」→ 確かめの窓 →「やめる」では 何も しない →「売り切れにする」で 8品が 売り切れ（ほかの品は そのまま）
// ・場面2：注文の画面：8品は かくれて 札は「売り切れ」・カートにも 入らない。ほかの品は 頼める。もう入っていた 注文は のこる
// ・場面3：弁当屋さんの画面にも ボタン（もどす）→ もどすと また 頼める
// ・場面4：🐔 に入る品を 変える（2品）→ その2品だけ 売り切れ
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
setNow("2026-11-24T09:00:00+09:00");
const DAY = "2026-11-24";
const EIGHT = ["toritennanban", "toriten", "mix1", "hamkatsu", "toritencurry", "chikichikidon", "onitoripack", "onitorinanpack"];
const stopped = () => Object.keys(OrderData.getStops(DAY)).sort();
OrderData.addOrders([{ shop: "bento", date: DAY, items: [{ id: "toriten", name: M.toriten.name, size: "normal", price: M.toriten.price, qty: 1 }], totalCount: 1, totalPrice: M.toriten.price, orderedAt: new Date().toISOString(), person: "1年2組 1番", personClass: "1年2組", personNumber: "1", personName: "", buyer: "" }]);

console.log("\n【場面1：事務室で 🐔 とり天なし】");
await mount("office"); await sleep(30);
ok("ボタンが ある（8品）", [true, "8"], [!!$("toriten-stop") && !$("toriten-stop").hidden, $("toriten-count").textContent]);
click($("toriten-stop")); await sleep(20);
ok("確かめの窓が 出る（8品の 名前）", [false, true], [$("toriten-confirm").hidden, /8品（B とり天南蛮弁当.*OP /.test($("toriten-ask").textContent)]);
click($("toriten-no")); await sleep(20);
ok("「やめる」では 何も 売り切れに しない", [true, []], [$("toriten-confirm").hidden, stopped()]);
click($("toriten-stop")); await sleep(20);
click($("toriten-yes")); await sleep(30);
ok("8品が 売り切れ（ほかは そのまま）", EIGHT.slice().sort(), stopped());
ok("「もどす」に かわる", [true, false], [$("toriten-stop").hidden, $("toriten-back").hidden]);

console.log("\n【場面2：注文の画面】");
await mount("order"); await sleep(30);
ok("8品は 売り切れ（かくれる）", EIGHT.map(() => true), EIGHT.map((id) => $("item-" + id).classList.contains("is-soldout")));
ok("札は「売り切れ」", "売り切れ", ($("item-toriten").querySelector(".soldout-label") || {}).textContent);
click($("add-toriten")); await sleep(30);
ok("とり天は カートに 入らない", 0, Object.keys(OrderData.getCart()).filter((k) => k.startsWith("toriten|")).length);
click($("add-chickennanban")); await sleep(30);
ok("チキン南蛮は 入る", 1, Object.keys(OrderData.getCart()).filter((k) => k.startsWith("chickennanban|")).length);
OrderData.saveCart({});
ok("もう入っていた とり天の 注文は のこる", 1, OrderData.getOrdersByDate(DAY).filter((o) => o.status !== OrderData.STATUS.canceled && o.items[0].id === "toriten").length);

console.log("\n【場面3：弁当屋さんで もどす】");
await mount("shop"); await sleep(30);
if ($("view-limits")) { click($("view-limits")); await sleep(30); }
ok("弁当屋さんにも「もどす」", false, !$("toriten-back") || $("toriten-back").hidden);
click($("toriten-back")); await sleep(30);
ok("もどすと 売り切れは なし", [], stopped());
await mount("order"); await sleep(30);
ok("とり天を また 頼める", false, $("item-toriten").classList.contains("is-soldout"));

console.log("\n【場面4：🐔 に入る品を 変える】");
await mount("office"); await sleep(30);
for (const op of $("toriten-items").options) op.selected = op.value === "toriten" || op.value === "toritennanban";
click($("toriten-items-save")); await sleep(30);
ok("2品に なる", "2", $("toriten-count").textContent);
click($("toriten-stop")); await sleep(20);
click($("toriten-yes")); await sleep(30);
ok("その2品だけ 売り切れ", ["toriten", "toritennanban"], stopped());
ok("いつもの数の まとめ（カード307）は のこる", 6, (OrderData.getGroupLimits(DAY)[0] || {}).limit);

console.log(bad ? "\n× " + bad + "こ" : "\nぜんぶ ○");
process.exit(bad ? 1 : 0);

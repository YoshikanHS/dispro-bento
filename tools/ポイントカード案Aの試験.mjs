// ポイントカード 案A「実績画面」の 試験（カード383・11/27 16:3x 決定）
// 使い方：node tools/ポイントカード案Aの試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・jsdom の 中で 本物と 同じ mountScreen に 注文の画面を 出す。データは src/screens/元/data.js（架空）。時計は にせ
// ・7こ たまる → 🔑 7・マスを 選んで 開ける → 1まい・🔑 6・開きなおしても おぼえている → 20こ で ぜんぶ 開いて 🎉 → 使ったら 0 に もどる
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
setNow("2026-11-27T09:00:00+09:00");
let day = 1;
const receive = (n) => { for (let i = 0; i < n; i++) { const d = "2026-11-" + String(day++).padStart(2, "0"); OrderData.addOrders([{ shop: "bento", date: d, items: [{ id, name: M[id].name, size: "normal", price: M[id].price, qty: 1 }], totalCount: 1, totalPrice: M[id].price, orderedAt: new w.Date().toISOString() }]); const o = OrderData.getOrdersByPerson(person).pop(); OrderData.addStatus(o.id, OrderData.STATUS.received); } };
const keys = () => Number(($("mosaic-keys") || { textContent: "" }).textContent.replace(/[^0-9]/g, ""));
const opened = () => sh().querySelectorAll(".mosaic-tile.is-open").length;

console.log("\n【① 7こ たまる → 案A の 形・🔑 7】");
receive(7);
await mount("order"); await sleep(50);
ok("案A（is-mosaic）・マス 20・開けた 0・🔑 7・前の パズルは 無い", [true, 20, 0, 7, 0], [$("point-card").classList.contains("is-mosaic"), sh().querySelectorAll(".mosaic-tile").length, opened(), keys(), sh().querySelectorAll(".point-piece").length]);
ok("マスを 選ぶ 前は「開ける」を 押せない", true, $("point-open").disabled);
ok("カード393：大きい 数字は ポイント（7）・開けた 数は 小さく（0／20まい）", ["7", "開けた 0／20まい"], [$("mosaic-count").textContent, $("mosaic-opened").textContent]);

console.log("\n【② 9ばんを 選んで 開ける → 1まい・🔑 6】");
click($("point-tile-9")); await sleep(20);
ok("9ばんを 選ぶと「まだ」と 開ける 条件", [true, false], [/9ばんの マス：まだ/.test($("mosaic-pick").textContent) && /🔑 1つ/.test($("mosaic-pick").textContent), $("point-open").disabled]);
click($("point-open")); await sleep(20);
ok("9ばんが 開く・1まい・🔑 6", [true, 1, 6], [$("point-tile-9").classList.contains("is-open"), opened(), keys()]);

console.log("\n【③ 開きなおしても おぼえている】");
await mount("order"); await sleep(50);
ok("9ばんは 開いた まま・🔑 6", [true, 1, 6], [$("point-tile-9").classList.contains("is-open"), opened(), keys()]);

console.log("\n【④ 20こ → ぜんぶ 開いて 🎉】");
receive(13);
await mount("order"); await sleep(50);
ok("20まい・🎉 絵が そろいました・「開ける」は 出ない", [20, true, true], [opened(), /絵が そろいました/.test($("mosaic-pick").textContent), $("point-open").hidden]);

console.log("\n【⑤ 使ったら（20 へる）新しい カード：0 に もどる】");
if (OrderData.usePoints) OrderData.usePoints(person, 20, "試験");
await mount("order"); await sleep(50);
ok("開けた 0・🔑 0", [0, 0], [opened(), keys()]);

console.log(bad ? "\n× " + bad + "こ" : "\nぜんぶ ○");
process.exit(bad ? 1 : 0);

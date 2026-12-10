// 季節の カードの 試験（カード295・11/24 放課後 生徒「春のカードの途中で夏になったら、背景だけ変わって引きつがれるように」→ 先生 OK）
// 使い方：node tools/季節のカードの試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・jsdom の 中で 本物と 同じ mountScreen に 注文の画面を 出す。データは src/screens/元/data.js（架空）。時計は にせ（setNow）
// ・場面1：11/30 に 15個 → 秋の絵・15個 ／ 12/1 に 開くと 冬の絵・15個の まま（スタンプは 引きつぐ）
// ・場面2：3/1 春・6/1 夏・9/1 秋・2/28 冬（区切りは app.js の POINT_SEASON_MONTHS）
// ・場面3：20個で 使用（293番）→ 11/30 に OK されたら 集めたカードに 秋・使用済みの束も 🍁。12/1 は 冬の絵（今の季節）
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
const give = (n) => {
  const before = new Set(OrderData.getOrdersByPerson(person).map((o) => o.id));
  for (let i = 0; i < n; i++) OrderData.addOrders([{ shop: "bento", date: "2026-10-" + String(1 + (i % 28)).padStart(2, "0"), items: [{ id: "tonkatsu", name: M.tonkatsu.name, size: "normal", price: 500, qty: 1 }], totalCount: 1, totalPrice: 500, orderedAt: "2026-10-01T00:00:00.000Z", person, personClass: "1年1組", personNumber: "3", personName: "", buyer: "" }]);
  for (const o of OrderData.getOrdersByPerson(person)) if (!before.has(o.id)) OrderData.addStatus(o.id, OrderData.STATUS.received, { by: "弁当屋さん" });
};
const $ = (id) => sh().getElementById(id);
const look = () => ({ season: $("point-card").dataset.season, name: $("point-season-name").textContent, count: Number($("point-count").textContent), pieces: Number((($("mosaic-keys") || {}).textContent || "").replace(/[^0-9]/g, "")) + sh().querySelectorAll(".mosaic-tile.is-open").length }); // カード383：案A は 🔑 のこり＋開けた マス（前は パズルの ピース）

console.log("\n【場面1：11/30 → 12/1】");
give(15);
setNow("2026-11-30T09:00:00+09:00");
await mount("order");
ok("11/30：秋の絵・15個（🔑＋開けた マスも 15）", { season: "autumn", name: "秋のカード", count: 15, pieces: 15 }, look());
setNow("2026-12-01T09:00:00+09:00");
await mount("order");
ok("12/1：冬の絵・15個の まま", { season: "winter", name: "冬のカード", count: 15, pieces: 15 }, look());

console.log("\n【場面2：季節の 区切り】");
for (const [d, s] of [["2027-02-28", "winter"], ["2027-03-01", "spring"], ["2027-05-31", "spring"], ["2027-06-01", "summer"], ["2027-08-31", "summer"], ["2027-09-01", "autumn"]]) {
  setNow(d + "T09:00:00+09:00");
  await mount("order");
  ok(d + " は " + s + "（15個の まま）", [s, 15], [look().season, look().count]);
}

console.log("\n【場面3：使った カードの 季節】");
setNow("2026-11-30T09:00:00+09:00");
give(5);
await mount("order");
ok("20個：秋のカード 完成！", ["autumn", "🎉 秋のカード 完成！"], [look().season, look().name]);
ok("集めたカード 0（まだ 使っていない）", "0", $("point-album-count").textContent);
click($("point-exchange-btn"));
await sleep(50);
const code = $("point-exchange-no").textContent.trim();
await mount("office"); // カード349：承認は 事務室だけ
click($("office-swap-approve-" + code));
await sleep(50);
setNow("2026-12-01T09:00:00+09:00");
await mount("order");
ok("12/1：0個・冬の絵", ["winter", 0], [look().season, look().count]);
ok("集めたカード 1（秋）・今は 冬", ["1", true, false, true], [$("point-album-count").textContent, $("point-album-autumn").classList.contains("is-got"), $("point-album-winter").classList.contains("is-got"), $("point-album-winter").classList.contains("is-now")]);
ok("使用済みの束に 秋の 1枚", ["1", "autumn"], [$("point-used-count").textContent, (sh().querySelector("#point-used-list > li") || { dataset: {} }).dataset.season]);

console.log(bad ? "\n× " + bad + "こ" : "\nぜんぶ ○");
process.exit(bad ? 1 : 0);

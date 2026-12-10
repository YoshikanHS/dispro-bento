// 📦 作れる数の 試験（カード296・11/24 16:57 先生「とり天南蛮弁当に 10 と入れて、次に とり天弁当に入れようとすると、とり天南蛮の 10 が 消える」）
// 使い方：node tools/作れる数の試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・jsdom の 中で 本物と 同じ mountScreen に 弁当屋さん・事務室の画面を 出す。データは src/screens/元/data.js（架空）
// ・本物では 次の マスに 指を 置くと 読みなおし（mountScreen の watchLeft）→ 画面が 出しなおされる。ここでは その 知らせ（storage）を 1マスごとに 出す
// ・場面1（弁当屋さん・いつもの数）：A に 10 → B に 10 → C に 5（1マスごとに 読みなおし）→ 3つとも のこる → 保存 → 開きなおしても のこる
// ・場面2（弁当屋さん・この日だけ）：同じ。日を かえたら 保存していない「この日だけ」は 消して 知らせる
// ・場面3（事務室）：同じ表で A・B・C
// ・場面4：Enter で 保存（先生「Enter も押せない」）・25 のような 大きい数も 入る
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
const storage = () => w.dispatchEvent(new w.StorageEvent("storage", { key: "bento-orders" }));
const bento = OrderData.getMenu().filter((m) => m.shop === "bento").slice(0, 3).map((m) => m.id);
const [IA, IB, IC] = bento;
// マスに 打つ（本物の 順：指を 置く → 読みなおし → 字を 入れる）
const type = async (id, v) => {
  const el = $(id);
  storage(); // 次の マスに 指を 置いた ときの 読みなおし
  await sleep(20);
  el.focus();
  el.value = String(v);
  el.dispatchEvent(new w.Event("input", { bubbles: true, composed: true }));
  // カード324：change（マスから はなれる）は 出さない（出すと すぐ 保存される）。はなれるのは 場面5 の leave()
  await sleep(20);
};
const vals = (pre) => [IA, IB, IC].map((id) => $(pre + id).value);
const openShop = async () => { await mount("shop"); click($("view-limits")); await sleep(30); };

console.log("\n【場面1：弁当屋さん・いつもの数】");
await openShop();
await type("usual-" + IA, 10);
await type("usual-" + IB, 10);
await type("usual-" + IC, 5);
storage(); await sleep(30); // 30秒ごとの 読みなおし も
ok("A・B・C 3つとも のこる（保存の前）", ["10", "10", "5"], vals("usual-"));
ok("保存していない 知らせ", true, /まだ 保存していない 数が 3こ/.test($("limit-message").textContent));
click($("usual-save")); await sleep(30);
ok("保存した", true, /✓ いつもの数を保存しました/.test($("limit-message").textContent));
await openShop();
ok("開きなおしても のこる", ["10", "10", "5"], vals("usual-"));

console.log("\n【場面2：弁当屋さん・この日だけ】");
await type("limit-" + IA, 8);
await type("limit-" + IB, 7);
await type("limit-" + IC, 6);
storage(); await sleep(30);
ok("A・B・C 3つとも のこる（保存の前）", ["8", "7", "6"], vals("limit-"));
click($("limit-save")); await sleep(30);
await openShop();
ok("開きなおしても のこる", ["8", "7", "6"], vals("limit-"));
await type("limit-" + IA, 1);
click($("shop-date-next")); await sleep(30);
ok("日を かえたら 保存していない「この日だけ」は 消して 知らせる", [true, ""], [/日を かえたので/.test($("limit-message").textContent), $("limit-" + IA).value]);

console.log("\n【場面3：事務室】");
await mount("office");
await sleep(30);
await type("usual-" + IA, 3);
await type("usual-" + IB, 4);
await type("usual-" + IC, 2);
storage(); await sleep(30);
ok("事務室でも 3つとも のこる", ["3", "4", "2"], vals("usual-"));
click($("usual-save")); await sleep(30);
await mount("office"); await sleep(30);
ok("事務室：開きなおしても のこる", ["3", "4", "2"], vals("usual-"));

console.log("\n【場面4：Enter で 保存・大きい数】");
await openShop();
await type("usual-" + IA, 25);
$("usual-" + IA).dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true, composed: true }));
await sleep(30);
ok("Enter で 保存した", true, /✓ いつもの数を保存しました/.test($("limit-message").textContent));
await openShop();
ok("25 も のこる（ほかは そのまま）", ["25", "4", "2"], vals("usual-"));

console.log("\n【場面5（カード324）：Enter なしでも マスから はなれたら 保存・✓】");
// 本物の ブラウザでは Tab・ほかのマス・タブを 押すと マスから はなれて change が 出る。ここでは その change を 出す
const leave = (id) => $(id).dispatchEvent(new w.Event("change", { bubbles: true, composed: true }));
await openShop();
await type("usual-" + IA, 12);
leave("usual-" + IA); await sleep(30);
ok("はなれたら いつもの数を 保存（Enter なし）", [true, "✓"], [/✓ いつもの数を保存しました/.test($("limit-message").textContent), ($("usual-" + IA).parentNode.querySelector(".saved-mark") || {}).textContent]);
await type("limit-" + IB, 9);
leave("limit-" + IB); await sleep(30);
click($("view-table")); await sleep(30); // タブを 切りかえる
await openShop();
ok("タブを 切りかえて 開きなおしても のこる（いつもの 12・この日だけ 9）", ["12", "9"], [$("usual-" + IA).value, $("limit-" + IB).value]);
await type("usual-" + IA, 7);
leave("usual-" + IA); await sleep(30);
await type("usual-" + IA, 6);
ok("また 数を かえたら ✓ は 消える", true, $("usual-" + IA).parentNode.querySelector(".saved-mark").hidden);
w.dispatchEvent(new w.Event("pagehide")); await sleep(30); // ページを はなれる（はなれずに）
await openShop();
ok("ページを はなれる ときも 保存（6）", "6", $("usual-" + IA).value);
await type("usual-" + IA, 8);
$("usual-" + IA).dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true, composed: true }));
leave("usual-" + IA); await sleep(30);
ok("Enter の あとの はなれる で 2回 保存しない（8 の 保存は 1回）", 1, (() => { try { return JSON.parse(w.localStorage.getItem("bento-usual-limits")).filter((r) => r.limits[IA] === 8).length; } catch (e) { return -1; } })());

console.log(bad ? "\n× " + bad + "こ" : "\nぜんぶ ○");
process.exit(bad ? 1 : 0);

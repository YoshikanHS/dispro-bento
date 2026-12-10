// 🍚 大盛・小盛なし の 試験（カード309・11/25 事務室の先生「BB 焼うどん・O チャーハン・EP エビピラフ は 大盛・小盛なし」）
// 使い方：node tools/大盛なしの試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・jsdom の 中で 本物と 同じ mountScreen に 注文・事務室の画面を 出す。データは src/screens/元/data.js（架空）。時計は にせ（11/24 火 9:00）
// ・場面1：3品の カードに 小・大の ボタンが 無い（ほかの品には ある）
// ・場面2：3品は カートでも 量を かえられない（「普通」で 入る・量の ボタンが 無い）。前に 大盛りで 入れていても 普通に そろえる
// ・場面3：事務室で「普通だけ」を チャーハン 1品に すると、焼うどんは また 量を えらべる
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
setNow("2026-11-24T09:00:00+09:00");
const THREE = ["yakiudon", "chahan", "ebipilaf"];
const hasSizeBtns = (id) => !!$("item-" + id).querySelector(".size-buttons .size-btn");
const li = (id) => sh().querySelector('#cart-list > li[data-item="' + id + '"]');
const liSizeUi = (id) => { const x = li(id); return !!x && !!x.querySelector(".cart-size-buttons, .cart-size-swipe, .cart-size-btn, .cart-size-text"); };

console.log("\n【場面1：カードの 小・大の ボタン】");
await mount("order"); await sleep(30);
ok("3品には 無い", [false, false, false], THREE.map(hasSizeBtns));
ok("チキン南蛮にも 無い（カード379：品の カードの 量の ボタンは 出さない・量は カートで）", false, hasSizeBtns("chickennanban"));

console.log("\n【場面2：カート】");
click($("add-yakiudon")); await sleep(30);
click($("add-chickennanban")); await sleep(30);
ok("焼うどんは「普通」で 入る", ["yakiudon|normal"], Object.keys(OrderData.getCart()).filter((k) => k.startsWith("yakiudon|")));
ok("カートで 焼うどんは 量を かえる所が 無い・チキン南蛮は ある", [false, true], [liSizeUi("yakiudon"), liSizeUi("chickennanban")]);
// カード379：写真を 押すと 普通 → カートの [大] で 大盛りに・金額も かわる
{
  const priceOf = () => Number(($("total-price") || { textContent: "" }).textContent.replace(/[^0-9]/g, "")) || 0;
  const before = priceOf();
  ok("チキン南蛮は 写真で「普通」", ["chickennanban|normal"], Object.keys(OrderData.getCart()).filter((k) => k.startsWith("chickennanban|")));
  const big = li("chickennanban").querySelector('.cart-size-btn[data-size="large"]');
  click(big); await sleep(50);
  ok("カートの [大] で 大盛りに", ["chickennanban|large"], Object.keys(OrderData.getCart()).filter((k) => k.startsWith("chickennanban|")));
  ok("金額は 量の差の とおり（今は 量の差 0円 なので 同じ・app.js の SIZE_PRICE）", before, priceOf());
}
OrderData.saveCart({ "chahan|large": 1 });
await mount("order"); await sleep(30);
ok("前に 大盛りで 入れていた チャーハンは 普通に そろえる", ["chahan|normal"], Object.keys(OrderData.getCart()));
OrderData.saveCart({});

console.log("\n【場面3：事務室で 変える】");
await mount("office"); await sleep(30);
ok("事務室に「大盛・小盛なし（3品…）」", true, /大盛・小盛なし（3品：BB 焼うどん・O チャーハン・EP エビピラフ）/.test($("nosize-summary").textContent));
for (const op of $("nosize-items").options) op.selected = op.value === "chahan";
click($("nosize-save")); await sleep(30);
ok("保存した（1品）", true, /✓ 大盛・小盛なし の品を 保存しました（1品/.test($("toriten-status").textContent));
await mount("order"); await sleep(30);
// カード379：量を えらべるかは カートの 行で 見る
click($("add-yakiudon")); await sleep(30);
click($("add-chahan")); await sleep(30);
ok("焼うどんは また 量を えらべる・チャーハンは 普通だけ（カートの 行）", [true, false], [liSizeUi("yakiudon"), liSizeUi("chahan")]);
OrderData.saveCart({});
ok("まとめの上限（カード307）は のこる", 6, (OrderData.getGroupLimits("2026-11-24")[0] || {}).limit);

console.log(bad ? "\n× " + bad + "こ" : "\nぜんぶ ○");
process.exit(bad ? 1 : 0);

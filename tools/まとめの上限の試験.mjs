// 🍛 まとめの上限の 試験（カード307・11/25 事務室の先生「カレー3種を まとめて6食で 自動で SOLD OUT」）
// 使い方：node tools/まとめの上限の試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・jsdom の 中で 本物と 同じ mountScreen に 注文・事務室の画面を 出す。データは src/screens/元/data.js（架空）。時計は にせ（11/24 火 9:00）
// ・場面1：ほかの人が M 4・CC 2 → N も「売り切れ」（3種とも かくれる）
// ・場面2：CC を 1つ 取り消す → 3種とも もどる（「🔗 カレー 残り1食」）
// ・場面3：事務室の 📦 作れる数で まとめを 6 → 8 → また 頼める（「🔗 カレー 残り3食」）
// ・場面4：カートでも 3種の合計で 止める（残り3食：M 2 → CC 1 → N は 入らない・わけに「合わせて」）
// ・場面5：事務室で まとめを やめる／新しく 作る
// ・場面6：本物の spData（overOrders）：3種 合わせて 6 を こえた 注文は ID の 小さい順で「売り切れ」で 取り消し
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
const G = "g:curryrice,katsucurry,toritencurry";
setNow("2026-11-24T09:00:00+09:00");
const DAY = "2026-11-24";
const other = (n, id, qty) => ({ shop: "bento", date: DAY, items: [{ id, name: M[id].name, size: "normal", price: M[id].price, qty }], totalCount: qty, totalPrice: M[id].price * qty, orderedAt: new Date().toISOString(), person: "1年2組 " + n + "番", personClass: "1年2組", personNumber: String(n), personName: "", buyer: "" });
const soldout = (id) => $("item-" + id).classList.contains("is-soldout");
const tag = (id) => { const t = $("left-" + id); return t && !t.hidden ? t.textContent : ""; };

console.log("\n【場面1：M 4・CC 2 で N も 売り切れ】");
OrderData.addOrders([other(1, "curryrice", 2), other(2, "curryrice", 2), other(3, "katsucurry", 2)]);
await mount("order");
await sleep(30);
ok("はじめは カレー3種で 6食（getGroupLimits）", [{ key: G, ids: ["curryrice", "katsucurry", "toritencurry"], limit: 6, usual: 6 }], OrderData.getGroupLimits(DAY));
ok("M・CC・N の 3つとも 売り切れ", [true, true, true], ["curryrice", "katsucurry", "toritencurry"].map(soldout));
ok("ほかの品は 売り切れでない（チキン南蛮）", false, soldout("chickennanban"));

console.log("\n【場面2：CC を 1つ 取り消すと 3種とも もどる】");
const cc = OrderData.getOrdersByDate(DAY).find((o) => o.items[0].id === "katsucurry");
OrderData.addStatus(cc.id, OrderData.STATUS.canceled, { by: "事務室" });
OrderData.addOrders([other(4, "katsucurry", 1)]); // 取り消した 2 の かわりに 1（合わせて 5食）
storage(); await sleep(30);
ok("3種とも もどる", [false, false, false], ["curryrice", "katsucurry", "toritencurry"].map(soldout));
ok("カード364：3つとも 同じ 文「🔗 カレー 残り1食」・同じ 色", [["🔗 カレー 残り1食", "0"], ["🔗 カレー 残り1食", "0"], ["🔗 カレー 残り1食", "0"]], ["curryrice", "katsucurry", "toritencurry"].map((id) => [tag(id), (sh().getElementById("left-" + id) || { dataset: {} }).dataset.group]));
ok("カード364：まとめで ない 品は 色なし", false, !!(sh().getElementById("left-chickennanban") || { classList: { contains: () => false } }).classList.contains("is-group"));

console.log("\n【場面3：事務室で 6 → 8 にすると また頼める】");
await mount("office"); await sleep(30);
const gu = $("usual-" + G);
ok("事務室の 作れる数に まとめの行（いつもの数 6・この日の注文 5）", ["6", "5"], [gu && gu.value, gu && gu.closest("tr").querySelector("td.num").textContent]);
gu.value = "8"; gu.dispatchEvent(new w.Event("input", { bubbles: true, composed: true }));
click($("usual-save")); await sleep(30);
ok("保存した", [true, 8], [/✓ いつもの数を保存しました/.test($("limit-message").textContent), OrderData.getGroupLimits(DAY)[0].limit]);
ok("品ごとの いつもの数は そのまま（チキン南蛮）", M.chickennanban.dailyLimit, OrderData.getMenu().find((m) => m.id === "chickennanban").dailyLimit);
await mount("order"); await sleep(30);
ok("「🔗 カレー 残り3食」", "🔗 カレー 残り3食", tag("toritencurry"));

console.log("\n【場面4：カートでも 3種の合計で 止める】");
click($("add-curryrice")); await sleep(30);
click($("add-curryrice")); await sleep(30);
click($("add-katsucurry")); await sleep(30);
const before = OrderData.getCart();
click($("add-toritencurry")); await sleep(30);
const after = OrderData.getCart();
const toast = $("toast") ? $("toast").textContent : "";
ok("M 2・CC 1 の あと N は 入らない", [3, 3], [Object.values(before).reduce((a, b) => a + b, 0), Object.values(after).reduce((a, b) => a + b, 0)]);
ok("わけに「合わせて」", true, /合わせて/.test(toast) || /合わせて/.test(($("item-toritencurry").querySelector(".cap-note") || {}).textContent || ""));
ok("N は カードに のこる（自分の カートの せいで 売り切れに 見せない）", false, soldout("toritencurry"));
OrderData.saveCart({});

console.log("\n【場面5：まとめを やめる・新しく 作る】");
await mount("office"); await sleep(30);
click($("usual-" + G).closest("tr").querySelector(".group-remove")); await sleep(30);
ok("やめると 上限なし（行も 消える）", [null, null], [OrderData.getGroupLimits(DAY)[0].limit, $("usual-" + G)]);
const sel = $("group-new-items");
for (const op of sel.options) op.selected = op.value === "toriten" || op.value === "toritennanban";
$("group-new-limit").value = "5";
click($("group-new-add")); await sleep(30);
const made = OrderData.getGroupLimits(DAY).find((g) => g.limit === 5);
ok("新しい まとめ（とり天・とり天南蛮で 5食）", true, !!made && made.ids.length === 2 && made.ids.includes("toriten") && made.ids.includes("toritennanban"));
ok("表に 行が 出る", "5", ($("usual-" + (made && made.key)) || {}).value);
for (const op of sel.options) op.selected = op.value === "toriten";
$("group-new-limit").value = "5";
click($("group-new-add")); await sleep(30);
ok("1品だけでは 作らない（わけ）", true, /2つ以上/.test($("limit-message").textContent));

console.log("\n【場面6：本物の spData（overOrders）で 6食を こえた 注文は 取り消し】");
{
  const sp = load("src/data/spData.ts", (n) => (n === "../lists/listSchema" || n.endsWith("listSchema") ? new Proxy({}, { get: () => () => ({}) }) : {}));
  const S = Object.create(sp.SpData.prototype);
  S.menu = [{ id: "curryrice" }, { id: "katsucurry" }, { id: "toritencurry" }, { id: "karaage", dailyLimit: 20 }];
  S.usual = {}; S.limits = {}; S.statusRows = [];
  const tk = (sp_, oid, id, qty) => ({ date: DAY, spId: sp_, orderId: oid, lines: [{ id, qty }] });
  const tickets = [tk(1, "a", "curryrice", 3), tk(2, "b", "katsucurry", 2), tk(3, "c", "toritencurry", 2), tk(4, "d", "karaage", 3), tk(5, "e", "curryrice", 1)];
  S.uniqTickets = () => tickets;
  S.countableTickets = () => ({ a: 1, b: 1, c: 1, d: 1, e: 1 });
  S.stoppedReason = () => "";
  ok("M3＋CC2 で 5 → N2 は こえる（c）・からあげは 関係ない・あとの M1 は 6食目で 入る（e）", ["c"], S.overOrders(DAY));
  S.statusRows = [{ orderId: "b", status: "取り消し" }];
  ok("CC2 を 取り消すと N2 も 入る", [], S.overOrders(DAY));
  S.statusRows = [];
  S.usual = { [G]: 8 };
  ok("いつもの数で 8 に すると 入る", [], S.overOrders(DAY));
  S.limits = { [DAY]: { [G]: 4 } };
  ok("この日だけ 4 なら M3 の あと CC2・N2 は こえる（b・c）・M1 は 4食目で 入る", ["b", "c"], S.overOrders(DAY));
}

console.log("\n【場面7（カード326）：6食 入ると 弁当屋さん・事務室の 表に「売り切れ（3種で6食）」・🐔 は「🐔 とり天なし」】");
{
  const D7 = "2026-11-25";
  OrderData.setUsualLimits({ ...OrderData.getUsualLimits(), [G]: 6 }); // 場面5 で やめた カレー3種を もどす
  setNow(D7 + "T09:00:00+09:00");
  const o7 = (n, id, qty) => ({ ...other(n, id, qty), date: D7 });
  OrderData.addOrders([o7(11, "curryrice", 3), o7(12, "katsucurry", 2), o7(13, "toritencurry", 1)]);
  await mount("shop"); await sleep(30);
  const rowTag = (id) => { const r = $("shop-row-" + id); return r && r.classList.contains("is-soldout") ? (r.querySelector(".soldout-tag") || {}).textContent : ""; };
  ok("弁当屋さんの 表：3品に「売り切れ（3種で6食）」", ["売り切れ（3種で6食）", "売り切れ（3種で6食）", "売り切れ（3種で6食）"], ["curryrice", "katsucurry", "toritencurry"].map(rowTag));
  ok("ほかの品には 出ない", "", rowTag("chickennanban"));
  await mount("office"); await sleep(30);
  const offTag = (id) => { const t = sh().querySelector("#limit-row-" + id + " .sold-why"); return t && !t.hidden ? t.textContent : ""; };
  ok("事務室の 作れる数の 表にも", ["売り切れ（3種で6食）", "売り切れ（3種で6食）", "売り切れ（3種で6食）"], ["curryrice", "katsucurry", "toritencurry"].map(offTag));
  // 🐔 とり天なし（toritencurry は カレーでも あるので、ここでは とり天 で 見る）
  click($("toriten-stop")); await sleep(20);
  click($("toriten-yes")); await sleep(30);
  ok("🐔 を 押すと 事務室の 表に「🐔 とり天なし」", "🐔 とり天なし", offTag("toriten"));
  await mount("shop"); await sleep(30);
  ok("弁当屋さんの 表にも「🐔 とり天なし」", "🐔 とり天なし", rowTag("toriten"));
}

console.log(bad ? "\n× " + bad + "こ" : "\nぜんぶ ○");
process.exit(bad ? 1 : 0);

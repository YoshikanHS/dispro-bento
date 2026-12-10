// 控えの番号の 試験（カード300・11/24 17:3x 先生「控えの番号が 下の方で パッと分からない。いちばん目立つ所か オーバーレイで」）
// 使い方：node tools/控えの番号の試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・jsdom の 中で 本物と 同じ mountScreen に 注文の画面を 出す。データは src/screens/元/data.js（架空）。時計は にせ（11/25 水 9:00）
// ・① 注文 → 大きな窓に「✅ 注文できました」と 番号 ② 開きなおす → いちばん上の 帯に「🎫 今日の控え 〇番」
// ・③ 受け取り済 → 帯が 消える ④ あしたの分 → 「あした 11/26 の控え」 ⑤ 事務室の「代わりに注文」の分も 本人の 帯に 出る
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
setNow(DAY + "T09:00:00+09:00");
OrderData.setSetting("notice-hide:" + person, DAY); // 注意書きの 窓は 「もう表示しない」（この試験では 見ない）
OrderData.addOrders([{ shop: "bento", date: "2026-11-20", items: [{ id: "tonkatsu", name: M.tonkatsu.name, size: "normal", price: 500, qty: 1 }], totalCount: 1, totalPrice: 500, orderedAt: new Date().toISOString(), person, personClass: "1年1組", personNumber: "3", personName: "", buyer: "" }]);
OrderData.addStatus(OrderData.getOrdersByPerson(person)[0].id, OrderData.STATUS.received, { by: "弁当屋さん" });
const band = () => { const b = $("receipt-band"); return b && !b.hidden ? b.textContent : ""; };

console.log("\n【① 注文 → 大きな窓に 番号】");
OrderData.saveCart({ "tonkatsu|normal": 1 });
await mount("order");
ok("はじめは 帯なし（受け取り済だけ）", "", band());
await iosPress($("cart-hold"), 1500);
await sleep(50);
const mineNow = OrderData.getOrdersByPerson(person).filter((o) => o.date === DAY)[0];
// カード363：注文できたら すぐ 画面いっぱいの 引換券（🎫 受け取りの画面と 同じ 形）
const dlg = $("pickup-dialog");
ok("画面いっぱいの 引換券が 出る・「✅ 注文できました」・番号（" + "No." + mineNow.no + "）・品", [true, true, true, true], [!!dlg && dlg.open, /✅ 注文できました/.test(dlg.textContent), (dlg.querySelector(".pickup-no") || {}).textContent === "No." + mineNow.no, dlg.textContent.includes(M.tonkatsu.name)]);
ok("画面いっぱい（はば・高さ 100%）", ["100%", "100%"], [dlg.style.width, dlg.style.height]);
ok("「お昼に この 画面を 見せてね」（「番号を 言って」は 出ない）", [true, false], [/お昼に この 画面を 見せてね/.test(dlg.textContent), /番号を 言って/.test(dlg.textContent)]);
click($("pickup-close"));
await sleep(20);
ok("とじる", false, dlg.open);

console.log("\n【② 開きなおす → いちばん上の 帯】");
await mount("order");
ok("帯に「🎫 今日の控え 〇番（とんかつ弁当）」", "🎫 今日の控え" + "No." + mineNow.no + "（" + M.tonkatsu.name + "）", band());
const before = (a, b) => !!(a && b && (a.compareDocumentPosition(b) & w.Node.DOCUMENT_POSITION_FOLLOWING));
ok("帯は いちばん上（ポイントカード・メニューより 上）", [true, true], [before($("receipt-band"), $("point-card")), before($("receipt-band"), $("menu-list"))]);

console.log("\n【③ 受け取り済 → 帯が 消える】");
OrderData.addStatus(mineNow.id, OrderData.STATUS.received, { by: "弁当屋さん" });
await mount("order");
ok("帯は 消える", "", band());

console.log("\n【④ あしたの分・⑤ 事務室の 代わりに注文】");
OrderData.addOrders([{ shop: "bento", date: "2026-11-26", items: [{ id: "tonkatsu", name: M.tonkatsu.name, size: "normal", price: 500, qty: 1 }], totalCount: 1, totalPrice: 500, orderedAt: new Date().toISOString(), person, personClass: "1年1組", personNumber: "3", personName: "", buyer: "", enteredBy: "事務室" }]);
const proxy = OrderData.getOrdersByPerson(person).filter((o) => o.date === "2026-11-26")[0];
await mount("order");
ok("「🎫 あした 11/26 の控え 〇番」（事務室が 入れた 分も）", "🎫 あした 11/26の控え" + "No." + proxy.no + "（" + M.tonkatsu.name + "）", band());

console.log("\n【⑥ カード363：あとから 取り消された（売り切れ・同時で 負けた）→ 画面いっぱいの 赤い 窓・カートが もどる】");
OrderData.saveCart({ "tonkatsu|normal": 1 });
await mount("order");
await iosPress($("cart-hold"), 1500);
await sleep(50);
const just = OrderData.getOrdersByPerson(person).filter((o) => o.date === DAY && o.items[0].id === "tonkatsu").pop();
ok("注文できて 引換券が 出る・カートは からに", [true, true], [!!just && $("pickup-dialog").open, !sh().querySelector('#cart-list > li[data-item="tonkatsu"]')]);
// 本物の spData が 読みなおして 上限を こえた と 分かった ときと 同じ：取り消しの 行を 足して お知らせ
OrderData.addStatus(just.id, OrderData.STATUS.canceled, { by: "売り切れ", auto: true });
OrderData.onNotice("⛔ 売り切れでした（No." + just.no + " " + M.tonkatsu.name + "・この注文は 取り消しました）", "failed");
await sleep(30);
const fail = $("cancel-dialog"); // 前から ある 画面いっぱいの 赤い 窓（カード290）を 使う
ok("赤い 窓が 出る・「❌ 注文できませんでした（キャンセルされました）」・わけ（売り切れ）", [true, true, true], [!!fail && fail.open, /❌ 注文できませんでした（キャンセルされました）/.test(fail.textContent), /売り切れ/.test(fail.textContent)]);
ok("画面いっぱい（はば・高さ 100%）・引換券は 閉じる", ["100%", "100%", false], [fail.style.width, fail.style.height, $("pickup-dialog").open]);
ok("カートが もどる（1つ）・「カートは もとに もどしました」", [true, true], [!!sh().querySelector('#cart-list > li[data-item="tonkatsu"]'), /カートは もとに もどしました/.test(fail.textContent)]);
click($("cancel-close"));
ok("「とじる」で 閉じる", false, fail.open);

console.log("\n【⑦ カード363：送れなかった（注文が できていない）→ 画面いっぱいの 赤い 窓】");
OrderData.onNotice("⚠ 注文を 送れませんでした（注文・403）。この注文は 入っていません。事務室に 伝えてください", "failed");
await sleep(30);
const f2 = $("order-fail-dialog");
ok("「❌ 注文できませんでした」の 窓・わけ", [true, true], [!!f2 && f2.open, /送れませんでした/.test(f2.textContent)]);
click($("order-fail-close"));
ok("「わかった」で 閉じる", false, f2.open);

console.log("\n【⑧ カード369：カートに 入れて いる 間に だれかが 先に 頼んで 売り切れ → 押すと 画面いっぱいの 赤い 窓（だまって 空に しない）】");
{
  const id = "toriten";
  OrderData.addLimits(DAY, { [id]: 2 });
  OrderData.saveCart({ [id + "|normal"]: 2 });
  await mount("order");
  // ほかの 人（別の 機械）が 先に 2個
  OrderData.addOrders([{ shop: "bento", date: DAY, items: [{ id, name: M[id].name, size: "normal", price: M[id].price, qty: 2 }], totalCount: 2, totalPrice: M[id].price * 2, orderedAt: new Date().toISOString(), person: "2年1組 7番", personClass: "2年1組", personNumber: "7", personName: "", buyer: "", enteredBy: "事務室" }]);
  w.dispatchEvent(new w.StorageEvent("storage", { key: "bento-orders" })); // 読みなおし（のこり 0 → カートが へる）
  await sleep(50);
  const before = OrderData.getOrdersByPerson(person).length;
  await iosPress($("cart-hold"), 1500);
  await sleep(50);
  const f3 = $("order-fail-dialog");
  ok("押すと 画面いっぱいの 赤い 窓・わけ（売り切れ・カートから へらしました）・注文は ふえない", [true, true, true, before], [!!f3 && f3.open, !!f3 && /売り切れ/.test(f3.textContent), !!f3 && /カートから へらしました/.test(f3.textContent), OrderData.getOrdersByPerson(person).length]);
  if (f3) click($("order-fail-close"));
}

console.log(bad ? "\n× " + bad + "こ" : "\nぜんぶ ○");
process.exit(bad ? 1 : 0);

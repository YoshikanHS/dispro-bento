// 注文できなかった わけを かならず見せる 試験（カード290・11/24 10:4x 先生「時間外の発注は 注文が入らなかったのに 知らされていない。不誠実」）
// 使い方：node tools/注文できないわけの試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・jsdom の 中で 本物と 同じ mountScreen に 注文の画面を 出す。データは src/screens/元/data.js（架空）。時計は にせ（setNow・11/25 水）
// ・① 注文する前：時間外（10:45 のあと・8:00 の前）・土日・休みの日・止めた・売り切れ で、カートの「長押しで注文」の上（cart-why）に わけ（カード305：今日の分だけ なので「あしたなら」は 出さない）
// ・② 送ったあと：取り消しの お知らせ（本物は spData の onNotice）が カートの 帯（cart-sticky）に ✕ まで のこる（12秒で 消えない）。
//      「注文したもの」の その行にも わけ（締め切り・止めた・売り切れ・1日3個）
// ・④（カード327）：窓に No. と 量（かつカレー 大盛り ×2）・しめ切りの あとは「ほかの品を えらぶ」を 出さず、とじても カートに 入れない
// ・③ 赤い 窓（11/24 17:5x）：自分で 取り消して いない 取り消しは 画面の いちばん手前に 赤い 窓。とじるまで 消えない（Esc でも）。見たら おぼえ、開きなおして まだ 見ていない 取り消しが あれば また 出る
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
const why = () => { const p = $("cart-why"); return p && !p.hidden ? p.textContent : ""; };
const storage = () => w.dispatchEvent(new w.StorageEvent("storage", { key: "bento-orders" }));
const DAY = "2026-11-25"; // 水よう
const putCart = () => OrderData.saveCart({ "tonkatsu|normal": 1 });

console.log("\n【① 注文する前】");
setNow(DAY + "T10:30:00+09:00");
putCart();
await mount("order");
ok("10:30：今日（11/25）の分・わけは 出ない", "", why());
setNow(DAY + "T10:50:00+09:00");
storage();
await sleep(50);
ok("時間外（10:50）：しめ切り（カード305：あしたの分は 頼めないので「あしたなら」は 出さない）", "⛔ 今日の分は 10:45 で 締め切りました", why());
setNow(DAY + "T07:59:00+09:00");
putCart();
await mount("order");
ok("時間外（7:59）：受付の 前（時刻は 今のまま）", "⛔ 今日の分は 8:00 から 注文できます", why());
ok("7:59：注文ボタンは 押せない（帯に わけ）", ["今日の分は 8:00 から 注文できます", false], [sh().getElementById("order-closed-why").textContent, sh().getElementById("order-closed").hidden]);
setNow(DAY + "T08:00:00+09:00");
putCart();
await mount("order");
ok("8:00：注文できる（わけは 出ない）", "", why());
ok("📅 を 押しても 日付の 窓は 開かない（今日の分だけ）", true, (click(sh().getElementById("date-chip")), sh().getElementById("date-pop").hidden));
setNow("2026-11-28T09:00:00+09:00");
putCart();
await mount("order");
ok("土曜日：今日は 注文できません", "⛔ 今日は 注文できません（土曜日）", why());
setNow("2026-11-23T09:00:00+09:00");
putCart();
await mount("order");
ok("休みの日（11/23）：今日は 注文できません", "⛔ 今日は 注文できません（休みの日）", why());
setNow(DAY + "T10:00:00+09:00");
putCart();
await mount("order");
OrderData.setClosed(DAY, true, "事務室");
storage();
await sleep(50);
ok("止めた：わけ", "⛔ 今日の注文は止まっています", why());
OrderData.setClosed(DAY, false, "事務室");
storage();
await sleep(50);
ok("止めたのを もどす → わけは 消える", "", why());
OrderData.setStop(DAY, "tonkatsu", true);
storage();
await sleep(50);
const sticky = () => [...sh().querySelectorAll("#cart-sticky .cart-sticky-text")].map((x) => x.textContent);
ok("売り切れ（止めた品）：カートから へらした わけが 帯に のこる", ["⛔ " + M.tonkatsu.name + "は 11/25 は 止まっているので、カートから 1個 へらしました"], sticky());
OrderData.setStop(DAY, "tonkatsu", false);

console.log("\n【② 送ったあと（取り消し）】");
setNow(DAY + "T10:00:00+09:00");
OrderData.saveCart({});
await mount("order");
const add = (by) => {
  OrderData.addOrders([{ shop: "bento", date: DAY, items: [{ id: "tonkatsu", name: M.tonkatsu.name, size: "normal", price: 500, qty: 1 }], totalCount: 1, totalPrice: 500, orderedAt: new Date().toISOString(), person, personClass: "1年1組", personNumber: "3", personName: "", buyer: "" }]);
  const o = OrderData.getOrdersByPerson(person).slice(-1)[0];
  OrderData.addStatus(o.id, OrderData.STATUS.canceled, { by, auto: true });
  return o;
};
const cases = [["締め切り", "⛔ 10:45 の 締め切りの あとでした（この注文は 取り消しました）", "受付の 時間（8:00〜10:45）の 外に 届いたので 入りませんでした"],
  ["止めた", "⛔ 今日の注文は 止まっています（この注文は 取り消しました）", "その日の 注文が 止まっていたので 入りませんでした"],
  ["売り切れ", "⛔ 売り切れでした（とんかつ弁当・この注文は 取り消しました）", "売り切れで 入りませんでした"],
  ["1日3個まで", "⛔ 1日に ぜんぶの品で 3個までです（この注文は 取り消しました）", "1日に 3個を こえたので 入りませんでした"]];
for (const [by, notice, rowWhy] of cases) {
  const o = add(by);
  OrderData.onNotice(notice, "failed"); // 本物では spData が 送り終わったあとに 呼ぶ
  await sleep(30);
  ok(by + "：帯に のこる", true, sticky().includes(notice));
  const li = [...sh().querySelectorAll("#history-list > li")].find((x) => x.querySelector(".history-why") && x.textContent.includes(rowWhy));
  ok(by + "：注文したもの の 行に わけ", true, !!li);
}
await sleep(13000); // 前の 帯（cart-alert）は 12秒で 消えていた
ok("13秒 たっても 4つとも のこる", 4, sticky().length);
click(sh().querySelector("#cart-sticky .cart-sticky-close"));
await sleep(30);
ok("✕ で 1つ 消える", 3, sticky().length);
OrderData.onNotice("⛔ 売り切れでした（とんかつ弁当・この注文は 取り消しました）", "failed");
ok("同じ わけは 2回 足さない", 3, sticky().length);

console.log("\n【③ 赤い 窓（まだ 見ていない 取り消し）】");
const red = () => $("cancel-dialog");
const redOpen = () => !!red() && red().open;
const redLines = () => [...(red() ? red().querySelectorAll(".cancel-list li") : [])].map((x) => x.textContent);
ok("取り消しが 来たら 赤い 窓が 出る", true, redOpen());
ok("1つめ：締め切りの わけ", true, /^⛔ 11\/25（水） .+は 受付の 時間（8:00〜10:45）の 外に 届いたので 入りませんでした$/.test(redLines()[0] || ""));
click($("cancel-close"));
await sleep(30);
storage(); await sleep(50); // 出しなおし → まだ 見ていない 3つ
ok("とじたあと：まだ 見ていない 3つが 出る（売り切れ を ふくむ）", [true, 3, true], [redOpen(), redLines().length, redLines().some((t) => /は 売り切れで 取り消しに なりました$/.test(t))]);
click($("cancel-close"));
await sleep(30);
await mount("order");
ok("開きなおしても 見た 取り消しは 出ない", false, redOpen());
add("売り切れ");
await mount("order");
ok("開きなおしたとき まだ 見ていない 取り消しが あれば 出る", [true, 1], [redOpen(), redLines().length]);
// カード367（11/26 本物の通し 1.25）：開いた ときの 前の 取り消しは 小さめの 窓「🔔 …」・画面いっぱい では ない・Esc でも とじられる・出した ときに 見たことに なる
const esc = new w.Event("cancel", { cancelable: true });
red().dispatchEvent(esc);
ok("カード367：前の 取り消しは 小さめの 窓（🔔・画面いっぱい ではない・Esc で とじられる）", [true, false, false], [/^🔔/.test(($("cancel-title") || {}).textContent || ""), red().style.height === "100%", esc.defaultPrevented]);
click($("cancel-pick"));
await sleep(30);
ok("「ほかの品を えらぶ」で とじて おぼえる", false, redOpen());
await mount("order");
ok("もう 出ない", false, redOpen());
{
  // カード367：事務室が 取り消した 分は「🔔 事務室が 取り消しました」・1回 出たら とじなくても もう 出ない
  add("事務室");
  await mount("order");
  ok("カード367：「🔔 事務室が 取り消しました」", [true, "🔔 事務室が 取り消しました"], [redOpen(), ($("cancel-title") || {}).textContent]);
  red().close(); // ボタンを 押さずに 閉じても
  await mount("order");
  ok("カード367：1回 出たら もう 出ない（とじる を 押さなくても）", false, redOpen());
}

console.log("\n【④（カード327）：窓に No. と 量・しめ切りの あとは「ほかの品を えらぶ」を 出さず カートにも 入れない】");
{
  setNow(DAY + "T10:00:00+09:00");
  OrderData.addOrders([{ shop: "bento", date: DAY, items: [{ id: "katsucurry", name: M.katsucurry.name, size: "large", price: M.katsucurry.price, qty: 2 }], totalCount: 2, totalPrice: M.katsucurry.price * 2, orderedAt: new Date().toISOString(), person, personClass: "1年1組", personNumber: "3", personName: "", buyer: "" }]);
  const kc = OrderData.getOrdersByPerson(person).slice(-1)[0];
  OrderData.addStatus(kc.id, OrderData.STATUS.canceled, { by: "事務室", auto: true });
  await mount("order");
  ok("10:00：窓に「No.〇 かつカレー 大盛り ×2」", true, redOpen() && new RegExp("No\." + kc.no + " かつカレー 大盛り ×2は 事務室が 取り消しました$").test(redLines()[0] || ""));
  ok("10:00（しめ切りの 前）は「ほかの品を えらぶ」が ある", true, !!$("cancel-pick"));
  click($("cancel-close")); await sleep(30);
  // しめ切りの あと
  setNow(DAY + "T10:50:00+09:00");
  OrderData.addOrders([{ shop: "bento", date: DAY, items: [{ id: "tonkatsu", name: M.tonkatsu.name, size: "normal", price: 500, qty: 1 }], totalCount: 1, totalPrice: 500, orderedAt: new Date().toISOString(), person, personClass: "1年1組", personNumber: "3", personName: "", buyer: "" }]);
  const tk = OrderData.getOrdersByPerson(person).slice(-1)[0];
  OrderData.addStatus(tk.id, OrderData.STATUS.canceled, { by: "事務室", auto: true });
  OrderData.saveCart({});
  await mount("order");
  ok("10:50：「ほかの品を えらぶ」は 出ない・かわりに「今日の分は 10:45 で 締め切りました」", [true, null, true], [redOpen(), $("cancel-pick"), /今日の分は 10:45 で 締め切りました/.test(($("cancel-shut") || {}).textContent || "")]);
  click($("cancel-close")); await sleep(30);
  click($("add-chickennanban")); await sleep(30);
  ok("10:50：窓を とじても カートに 入れられない", [], Object.keys(OrderData.getCart()));
}

console.log(bad ? "\n× " + bad + "こ" : "\nぜんぶ ○");
process.exit(bad ? 1 : 0);

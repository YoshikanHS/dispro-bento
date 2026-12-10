// 「⚡ いつもの」の 試験（カード276・11/23 19時 iPad で 長押しが カートに入れるだけ だった）
// 使い方：node tools/いつものの試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・jsdom の 中で 本物と 同じ mountScreen に 注文の画面を 出す。データは src/screens/元/data.js（架空）
// ・場面1：タップ → カートに 入る（注文は ふえない）
// ・場面2：長押し（指）→ 注意の窓（247）→「注文を確定する」→ 注文済み（控えの番号）。2回目からは 窓なしで 注文まで
// ・場面3：字を えらばない・長押しの メニューを 出さない（iPad で 長押しが 止まらないように）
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
// カード305 で 注文は 今日の分だけ・8:00〜10:45 なので、時計は にせ（11/24 火 9:00。ほんとうの 時刻だと 10:45 の あと・土日に 注文できない・カード324 で 気づいた）
const RealDate = w.Date;
const NOW = new RealDate("2026-11-24T09:00:00+09:00").getTime();
w.Date = class FakeDate extends RealDate { constructor(...a) { if (a.length === 0) super(NOW); else super(...a); } static now() { return NOW; } };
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
OrderData.addOrders([{ shop: "bento", date: "2026-11-20", items: [{ id: "tonkatsu", name: M.tonkatsu.name, size: "large", price: M.tonkatsu.price, qty: 1 }], totalCount: 1, totalPrice: M.tonkatsu.price, orderedAt: new Date().toISOString(), person, personClass: "1年1組", personNumber: "3", personName: "", buyer: "" }]);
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
const usual = () => sh().getElementById("order-usual");
const tap = async () => { await iosPress(usual(), 80); };
const hold = async () => { await iosPress(usual(), 1500); };
const mouseHold = async (el) => { pev(el, "pointerdown", "mouse"); await sleep(1000); pev(el, "pointerup", "mouse"); click(el); await sleep(200); };

await mount("order");
console.log("\n【場面1：タップ → カート】");
let n0 = mine();
await tap();
ok("カートに とんかつ弁当 大盛り", ["tonkatsu:large x1"], cart());
ok("注文は ふえない", n0, mine());
sh().querySelectorAll("#cart-list .cart-remove").forEach((b) => b.click());
await sleep(100);

console.log("\n【場面2：長押し → 注文まで】");
await hold();
const dlg = sh().getElementById("notice-dialog");
if (dlg && dlg.open) {
  dlg.querySelectorAll("input[type=checkbox]").forEach((c) => { c.checked = true; c.dispatchEvent(new w.Event("change", { bubbles: true })); });
  sh().getElementById("notice-ok").click();
  await sleep(200);
}
ok("注文が 1つ ふえた", n0 + 1, mine());
ok("注文済み（控えの番号）", true, /^✅ 注文済み：.*控えの番号 No\.\d+/.test((sh().getElementById("order-message") || {}).textContent || ""));
ok("カートは 空", [], cart());
await hold();
await hold(); // カード320：今日 もう 同じ注文 → 1回目は 知らせだけ、10秒の うちに もう一度 長押しで 注文
ok("2回目：窓なしで 注文まで", n0 + 2, mine());

console.log("\n【場面3：iPad で 長押しが 止まらないように】");
const u = sh().getElementById("order-usual");
ok("字を えらばない（ボタンに）", "none", u.style.getPropertyValue("user-select"));
ok("長押しの メニューを 出さない（style.css・Safari だけが わかる 書き方）", true, /\.tabbar \.order-usual \{[^}]*-webkit-touch-callout: none/.test(fs.readFileSync(path.join(ROOT, "src/screens/元/style.css"), "utf8")));
ok("長押しの 輪と「長押しで注文」の 字", [true, "長押しで注文"], [!!u.querySelector(".order-usual-ring"), (u.querySelector(".order-usual-go") || {}).textContent]);

console.log("\n【場面4（カード280）：注意の窓が 要らない人は 長押しで 注文済み まで（カートには 入れない）】");
{
  // 前の注文が ある（受け取り済・来なかった なし）人：「はじめて」でも「来なかったの あと」でも ない → 窓は 出ない
  OrderData.logout();
  OrderData.login({ account: "test2", class: "1年1組", number: "4", name: "" });
  const p2 = OrderData.getUser();
  OrderData.addOrders([{ shop: "bento", date: "2026-11-20", items: [{ id: "chickennanban", name: M.chickennanban.name, size: "normal", price: M.chickennanban.price, qty: 1 }], totalCount: 1, totalPrice: M.chickennanban.price, orderedAt: new Date().toISOString(), person: p2, personClass: "1年1組", personNumber: "4", personName: "", buyer: "" }]);
  OrderData.addStatus(OrderData.getOrdersByPerson(p2)[0].id, OrderData.STATUS.received, { by: "弁当屋さん" });
  // カード297：ふだんは 窓が 出る。この人は 前に「もう表示しない」を えらんだ（最後の 注文から 30日 たっていない）
  OrderData.setSetting("notice-hide:" + p2, "2026-11-19");
  await mount("order");
  const n2 = OrderData.getOrdersByPerson(p2).length;
  const toasts = [];
  const toastEl = () => sh().querySelector(".toast, #toast");
  const watch = new w.MutationObserver(() => { const t = toastEl(); if (t && t.textContent) toasts.push(t.textContent); });
  watch.observe(sh(), { subtree: true, childList: true, characterData: true });
  await hold();
  watch.disconnect();
  const d2 = sh().getElementById("notice-dialog");
  ok("注意の窓は 出ない", false, !!(d2 && d2.open));
  ok("長押し 1回で 注文済み", n2 + 1, OrderData.getOrdersByPerson(p2).length);
  ok("「カートに入れました」は 出ない", false, toasts.some((t) => /カートに入れました/.test(t)));
  ok("カートは 0 の まま", [], cart());
  await hold();
  await hold(); // カード320：同じ注文 → もう一度 長押し
  ok("2回目の 注文でも 窓は 出ない", [false, n2 + 2], [!!(sh().getElementById("notice-dialog") && sh().getElementById("notice-dialog").open), OrderData.getOrdersByPerson(p2).length]);
}

console.log("\n【場面5（カード281）：iOS の できごとの 順（0.5秒で pointercancel → touchend → click）でも 長押しで 注文済み】");
{
  OrderData.logout();
  OrderData.login({ account: "test3", class: "1年1組", number: "5", name: "" });
  OrderData.setSetting("notice-hide:" + OrderData.getUser(), "2026-11-19"); // カード297：前に「もう表示しない」を えらんだ 人
  const p3 = OrderData.getUser();
  OrderData.addOrders([{ shop: "bento", date: "2026-11-20", items: [{ id: "chickennanban", name: M.chickennanban.name, size: "normal", price: M.chickennanban.price, qty: 1 }], totalCount: 1, totalPrice: M.chickennanban.price, orderedAt: new Date().toISOString(), person: p3, personClass: "1年1組", personNumber: "5", personName: "", buyer: "" }]);
  OrderData.addStatus(OrderData.getOrdersByPerson(p3)[0].id, OrderData.STATUS.received, { by: "弁当屋さん" });
  await mount("order");
  const n3 = OrderData.getOrdersByPerson(p3).length;
  const prevented = await iosPress(usual(), 1500);
  ok("いつもの：長押し 1.5秒 → 注文済み・カート 0", [n3 + 1, []], [OrderData.getOrdersByPerson(p3).length, cart()]);
  ok("touchstart で 長押しの メニュー・字の えらびを 止める（preventDefault）", true, prevented);
  ok("輪は 止まっている（is-holding なし）", false, usual().classList.contains("is-holding"));
  await iosPress(usual(), 80);
  ok("いつもの：指の タップ → カートに 入る（1回だけ）", ["chickennanban:normal x1"], cart());
  // カートの「長押しで注文」も 同じ 順で
  const holdBtn = sh().getElementById("cart-hold");
  ok("カートの 長押しの ボタンが ある", true, !!holdBtn);
  if (holdBtn) {
    await iosPress(holdBtn, 1500);
    ok("カートの 長押し：注文済み・カート 0", [n3 + 2, []], [OrderData.getOrdersByPerson(p3).length, cart()]);
    await iosPress(holdBtn, 80);
    ok("カートの タップ：注文しない（お知らせだけ）", n3 + 2, OrderData.getOrdersByPerson(p3).length);
  }
  // 途中で 指を 動かした（スクロール）→ 長押しに しない
  const u = usual();
  pev(u, "pointerdown", "touch");
  tev(u, "touchstart");
  await sleep(200);
  const mv = new w.Event("touchmove", { bubbles: true, composed: true, cancelable: true });
  Object.defineProperty(mv, "touches", { value: [{ clientX: 10, clientY: 60 }] });
  u.dispatchEvent(mv);
  await sleep(1000);
  tev(u, "touchend");
  click(u);
  await sleep(200);
  ok("指を 動かしたら 注文も カートも しない", [n3 + 2, []], [OrderData.getOrdersByPerson(p3).length, cart()]);
  // マウス（PC）でも 今までどおり
  await mouseHold(usual());
  await mouseHold(usual()); // カード320：同じ注文 → もう一度 長押し
  ok("マウスの 長押し → 注文済み（クリックで カートに 入らない）", [n3 + 3, []], [OrderData.getOrdersByPerson(p3).length, cart()]);
}

let day = null; // 場面6 で 止めた日（場面7 で もどす）
console.log("\n【場面6（カード283）：長押しで 注文が 止まった わけが カートの 上の 帯に 出る】");
{
  const alertText = () => { const b = sh().getElementById("cart-alert"); return b && !b.hidden ? b.textContent : ""; };
  // ① 1日3個：場面5 で その日に 3つ 注文した → もう 入らない
  const before = OrderData.getOrdersByPerson(OrderData.getUser()).length;
  await iosPress(usual(), 1500);
  ok("1日3個：わけ（3個まで）が 帯に 出る（カード320 の 形）", true, /1日3個までなので いつもの（.品）は 入りません/.test(alertText()));
  ok("1日3個：注文は ふえない", before, OrderData.getOrdersByPerson(OrderData.getUser()).length);
  // ② 注文を 止めた日（事務室の「今日の注文を止める」）：カートには 入るが 注文は 止まる → わけ ＋「カートに 入れてあります」
  OrderData.logout();
  OrderData.login({ account: "test4", class: "1年1組", number: "6", name: "" });
  OrderData.setSetting("notice-hide:" + OrderData.getUser(), "2026-11-19"); // カード297：前に「もう表示しない」を えらんだ 人
  const p4 = OrderData.getUser();
  OrderData.addOrders([{ shop: "bento", date: "2026-11-20", items: [{ id: "chickennanban", name: M.chickennanban.name, size: "normal", price: M.chickennanban.price, qty: 1 }], totalCount: 1, totalPrice: M.chickennanban.price, orderedAt: new Date().toISOString(), person: p4, personClass: "1年1組", personNumber: "6", personName: "", buyer: "" }]);
  OrderData.addStatus(OrderData.getOrdersByPerson(p4)[0].id, OrderData.STATUS.received, { by: "弁当屋さん" });
  await mount("order");
  day = (sh().querySelector("#date-list .date.is-selected") || {}).dataset;
  OrderData.setClosed(day && day.date, true, "事務室");
  await mount("order");
  const n4 = OrderData.getOrdersByPerson(p4).length;
  await iosPress(usual(), 1500);
  const t = alertText();
  console.log("  （帯：" + t + "）");
  ok("止めた日：注文は ふえない", n4, OrderData.getOrdersByPerson(p4).length);
  ok("止めた日：わけ と「カートに 入れてあります」が 帯に 出る", true, /^⚠ 注文できませんでした：.+。カートに 入れてあります$/.test(t) || /入れられませんでした/.test(t) || /今日の注文は止まっています/.test(t) /* カード327：止めた日は カートにも 入れず わけ */);
}

console.log("\n【場面7（カード285 → 320）：いつもの（×2）が 1つしか 入らないときは 何も 注文しない・わけを 帯に】");
{
  const alertText = () => { const b = sh().getElementById("cart-alert"); return b && !b.hidden ? b.textContent : ""; };
  OrderData.logout();
  OrderData.login({ account: "test5", class: "1年1組", number: "7", name: "" });
  OrderData.setSetting("notice-hide:" + OrderData.getUser(), "2026-11-19"); // カード297：前に「もう表示しない」を えらんだ 人
  const p5 = OrderData.getUser();
  OrderData.addOrders([{ shop: "bento", date: "2026-11-20", items: [{ id: "chickennanban", name: M.chickennanban.name, size: "normal", price: M.chickennanban.price, qty: 2 }], totalCount: 2, totalPrice: M.chickennanban.price * 2, orderedAt: new Date().toISOString(), person: p5, personClass: "1年1組", personNumber: "7", personName: "", buyer: "" }]);
  OrderData.addStatus(OrderData.getOrdersByPerson(p5)[0].id, OrderData.STATUS.received, { by: "弁当屋さん" });
  // 場面6 の あと：止めた日を もどし、カートを 空に
  OrderData.setClosed(day && day.date, false, "事務室");
  await mount("order");
  sh().querySelectorAll("#cart-list .cart-remove").forEach((b) => b.click());
  await sleep(50);
  const n5 = OrderData.getOrdersByPerson(p5).length;
  await iosPress(usual(), 1500); // ×2 → 2つ 注文（あと 1つ）
  ok("1回目：×2 を 注文", n5 + 1, OrderData.getOrdersByPerson(p5).length);
  await iosPress(usual(), 1500); // ×2 → 1つしか 入らない → カード320：何も 注文しない
  const t = alertText();
  console.log("  （帯：" + t + "）");
  ok("2回目（カード320）：全部は 入らないので 何も 注文しない", n5 + 1, OrderData.getOrdersByPerson(p5).length);
  ok("帯に「1日3個までなので いつもの（1品）は 入りません」", true, /^⛔ 1日3個までなので いつもの（1品）は 入りません。何も 注文していません（カートは 前の まま）$/.test(t)); // カード369：「カートは 前の まま」を 足した
  ok("カートは 0（入れかけた 分も もどす）", [], cart());
}

console.log("\n【場面8（カード320）：今日 もう 同じ注文が あるときは すぐ 注文しない（10秒の うちに もう一度 長押しで 注文）】");
{
  const alertText = () => { const b = sh().getElementById("cart-alert"); return b && !b.hidden ? b.textContent : ""; };
  OrderData.logout();
  OrderData.login({ account: "test6", class: "1年1組", number: "8", name: "" });
  OrderData.setSetting("notice-hide:" + OrderData.getUser(), "2026-11-19");
  const p6 = OrderData.getUser();
  OrderData.addOrders([{ shop: "bento", date: "2026-11-20", items: [{ id: "chickennanban", name: M.chickennanban.name, size: "normal", price: M.chickennanban.price, qty: 1 }], totalCount: 1, totalPrice: M.chickennanban.price, orderedAt: new Date().toISOString(), person: p6, personClass: "1年1組", personNumber: "8", personName: "", buyer: "" }]);
  OrderData.addStatus(OrderData.getOrdersByPerson(p6)[0].id, OrderData.STATUS.received, { by: "弁当屋さん" });
  await mount("order");
  sh().querySelectorAll("#cart-list .cart-remove").forEach((b) => b.click());
  await sleep(50);
  const n6 = OrderData.getOrdersByPerson(p6).length;
  await iosPress(usual(), 1500);
  ok("1回目：注文", n6 + 1, OrderData.getOrdersByPerson(p6).length);
  await iosPress(usual(), 1500);
  ok("2回目：注文しない・「今日 もう 同じ注文が あります」", [n6 + 1, true, []], [OrderData.getOrdersByPerson(p6).length, /^⚠ 今日 もう 同じ注文が あります.*もう一度 長押し$/.test(alertText()), cart()]);
  await iosPress(usual(), 1500);
  ok("10秒の うちに もう一度 長押し：注文（3個まで に 入るので）", n6 + 2, OrderData.getOrdersByPerson(p6).length);
}

console.log("\n【場面9（カード345）：いつもの の お知らせは 上の 帯（画面の 中）にも・カートの 分も 数えると 書く】");
{
  OrderData.logout();
  OrderData.login({ account: "test7", class: "1年1組", number: "9", name: "" });
  OrderData.setSetting("notice-hide:" + OrderData.getUser(), "2026-11-19");
  const p7 = OrderData.getUser();
  OrderData.addOrders([{ shop: "bento", date: "2026-11-20", items: [{ id: "chickennanban", name: M.chickennanban.name, size: "normal", price: M.chickennanban.price, qty: 2 }], totalCount: 2, totalPrice: M.chickennanban.price * 2, orderedAt: new Date().toISOString(), person: p7, personClass: "1年1組", personNumber: "9", personName: "", buyer: "" }]);
  OrderData.addStatus(OrderData.getOrdersByPerson(p7)[0].id, OrderData.STATUS.received, { by: "弁当屋さん" });
  OrderData.saveCart({ "tonkatsu|normal": 2 }); // カートに とんかつ 2個
  await mount("order");
  await iosPress(usual(), 1500);
  // カード369（11/27 役の通し B7）：長押しで 注文するのは いつもの だけ。カートの とんかつ 2 は 注文しないで カートに のこる
  const mine = OrderData.getOrdersByPerson(p7);
  const last = mine[mine.length - 1];
  ok("カード369：いつもの だけ 注文（チキン南蛮 ×2・とんかつ は 入らない）", [2, ["chickennanban x2"]], [mine.length, last.items.map((l) => l.id + " x" + l.qty)]);
  ok("カード369：カートの とんかつ 2 は のこる", ["tonkatsu:normal x2"], cart());
  // もう一度（今日は 4個目に なるので 入らない）→ 何も 注文せず、お知らせは 上の 帯の 中・カートは 前の まま
  await sleep(11000); // 「同じ 注文が あります」の 10秒を すぎてから
  await iosPress(usual(), 1500);
  const note = sh().getElementById("usual-note");
  ok("入らないときの お知らせは 上の 帯（tabbar）の 中に 出る", [true, true], [!!note && !note.hidden, !!note && !!note.closest("#tabbar")]);
  ok("入らないとき：注文は ふえない・カートは 前の まま（とんかつ 2）", [2, ["tonkatsu:normal x2"]], [OrderData.getOrdersByPerson(p7).length, cart()]);
}

console.log("\n" + (bad === 0 ? "ぜんぶ ○" : bad + "件 ×"));
// カード392（役の通し 4回目 B6）：同じ 日に 2回目で 小さな 品を 足しても「いつもの」は かわらない
console.log("");
console.log("【カード392：2回目の 追加（焼おにぎり）で いつもの が かわらない】");
{
  OrderData.logout && OrderData.logout();
  OrderData.login({ account: "test392", class: "1年2組", number: "9", name: "" });
  const p9 = OrderData.getUser();
  const add = (id, at) => OrderData.addOrders([{ shop: "bento", date: "2026-11-21", items: [{ id, name: M[id].name, size: "normal", price: M[id].price, qty: 1 }], totalCount: 1, totalPrice: M[id].price, orderedAt: at, person: p9, personClass: "1年2組", personNumber: "9", personName: "", buyer: "" }]);
  add("chickennanban", "2026-11-21T08:00:00+09:00");
  add("yakionigiri", "2026-11-21T09:30:00+09:00");
  await mount("order");
  const txt = (sh().getElementById("order-usual-items") || { textContent: "" }).textContent;
  ok("いつもの は チキン南蛮（さいしょの 注文）・焼おにぎり では ない", [true, false], [/チキン南蛮/.test(txt), /焼おにぎり/.test(txt)]);
  console.log(bad === 0 ? "（カード392 まで ○）" : bad + "件 ×");
}
process.exit(bad === 0 ? 0 : 1);

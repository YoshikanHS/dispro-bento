// 🎁 ポイントの交換の 画面の 試験（カード293）
// 使い方：node tools/ポイントの交換の画面の試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・jsdom の 中で 本物と 同じ mountScreen に 注文・弁当屋さん・事務室の画面を 出す。データは src/screens/元/data.js（架空）
// ・場面1：20ポイントの 生徒の画面には「🎁 交換する」だけ（承認・取り消しの ボタンは 出ない）→ 押すと「⏳ 承認待ち」と 3文字
// ・場面2：弁当屋さんの画面に 頼みが出て「✅ 承認する」→ 生徒は 20ポイント（1枚 使った）・「✅ 承認されました」・使用済みの束に 1枚
// ・場面3：のこりの 1枚分を 事務室の画面から 取り消し・承認 が できる → 0ポイント・使用済み 2枚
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
// 受け取り済の 注文（500円以上）を n 回分 足す（日は 先月。ポイントの 数え方は data.js の getPoints）
const give = (n, tag) => {
  for (let i = 0; i < n; i++) OrderData.addOrders([{ shop: "bento", date: "2026-10-" + String(1 + (i % 28)).padStart(2, "0"), items: [{ id: "tonkatsu", name: M.tonkatsu.name, size: "normal", price: 500, qty: 1 }], totalCount: 1, totalPrice: 500, orderedAt: "2026-10-01T00:00:00.000Z", person, personClass: "1年1組", personNumber: "3", personName: "", buyer: "", note: tag + i }]);
  for (const o of OrderData.getOrdersByPerson(person)) if (o.status !== OrderData.STATUS.received) OrderData.addStatus(o.id, OrderData.STATUS.received, { by: "弁当屋さん" });
};
const $ = (id) => sh().getElementById(id);
const btn = () => $("point-exchange-btn");
const shown = (el) => !!el && !el.hidden && !el.closest("[hidden]");
const codeNow = () => (($("point-exchange-no") || {}).textContent || "").trim();
give(40, "a");
ok("はじめ 40ポイント（200円引き 2枚分 ためている）", 40, OrderData.getPoints(person));

console.log("\n【場面1：生徒の画面】");
await mount("order");
ok("カードの上に「20個で 200円引き・ためておける・OK が いる」", true, /20.*個で.*200円引き.*ためておけて.*OK/.test($("point-exchange-note").textContent));
ok("「🎁 使用する」が 出ている（1行・枚数は カードの ×2 に）", [true, "🎁 使用する（200円引き）", true], [shown(btn()), btn().textContent, /200円引き ×2/.test($("point-card").textContent)]);
ok("交換の所の ボタンは 1つだけ（承認・取り消し・数を変える は 出さない）", 1, $("point-exchange").querySelectorAll("button").length);
ok("画面のどこにも 承認の ボタンが 無い", 0, sh().querySelectorAll(".swap-approve, .swap-cancel, .point-use").length);
click(btn());
await sleep(50);
const code = codeNow();
ok("「⏳ …頼みました（まだ）」と 3文字・事務室が OK したら（カード340）", [true, true, true], [shown($("point-exchange-status")), /^[A-Z0-9]{3}$/.test(code), /事務室が OK したら/.test($("point-exchange-status").textContent)]);
ok("カード340：「お店で」「弁当屋さんが OK」「番号を 言って」は 画面の どこにも 出ない", false, /お店で|弁当屋さんか事務室が OK|弁当屋さんが OK|番号を 言って/.test([...sh().querySelectorAll("*")].filter((e) => !e.closest("script,style")).map((e) => e.childNodes.length ? [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("") : "").join("|")));
ok("承認待ちの間は ボタンが かくれる・is-pending", [false, true], [shown(btn()), $("point-card").classList.contains("is-pending")]);
ok("まだ 40ポイント", 40, OrderData.getPoints(person));

console.log("\n【場面2（カード349）：弁当屋さんの画面には 承認が 無い → 事務室で 承認】");
await mount("shop");
ok("弁当屋さんの画面に 承認待ちの 一覧・承認の ボタンは 無い", [null, 0], [$("shop-swaps"), sh().querySelectorAll(".swap-approve, .swap-cancel").length]);
await mount("office");
const ap = $("office-swap-approve-" + code);
ok("事務室に「🎁 ポイントの 承認待ち」（だれ・1枚め・申しこみ 時刻）", true, !!ap && /1年1組/.test(ap.closest("li").textContent) && /1枚め/.test(ap.closest("li").textContent) && /申しこみ \d+:\d\d/.test(ap.closest("li").textContent) && /ポイントの 承認待ち/.test(($("office-swaps-title") || {}).textContent || ""));
ok("「ことわる」ボタン", "ことわる", ($("office-swap-cancel-" + code) || {}).textContent);
if (ap) click(ap);
await sleep(50);
ok("20ポイントに なった（1枚 使った）", 20, OrderData.getPoints(person));
ok("頼みは 一覧から 消える", 0, sh().querySelectorAll("#office-swap-list > li").length);
await mount("order");
ok("生徒の画面：「✅ 200円引きが 承認されました（事務室）」", true, /✅ 200円引きが 承認されました（事務室）/.test(($("point-exchange-done") || {}).textContent || ""));
ok("のこり 1枚分 ためているので また 使える", [true, "🎁 使用する（200円引き）"], [shown(btn()), btn().textContent]);
ok("使用済みの束に 1枚", [true, "1"], [shown($("point-used")), $("point-used-count").textContent]);

console.log("\n【場面3：事務室から 取り消し・承認】");
click(btn());
await sleep(50);
let c = codeNow();
await mount("office");
const cn = $("office-swap-cancel-" + c);
ok("事務室に 頼みが出る", true, !!cn);
if (cn) click(cn);
await sleep(50);
ok("事務室が 取り消し → 20ポイントの まま", 20, OrderData.getPoints(person));
await mount("order");
ok("生徒の画面：取り消されました・また 使える", [true, true], [/取り消されました/.test(($("point-exchange-done") || {}).textContent || ""), shown(btn())]);
click(btn());
await sleep(50);
c = codeNow();
await mount("office");
const ap2 = $("office-swap-approve-" + c);
if (ap2) click(ap2);
await sleep(50);
ok("事務室が 承認 → 0ポイント", 0, OrderData.getPoints(person));
await mount("order");
ok("0ポイント：ボタンは 出ない・使用済み 2枚", [false, "2"], [shown(btn()), $("point-used-count").textContent]);

console.log(bad ? "\n× " + bad + "こ" : "\nぜんぶ ○");
process.exit(bad ? 1 : 0);

// 🎁 ポイントの 200円引きの 試験（カード314・11/25 事務室の先生「ポイントは 自動で 付く？ 200円引きは 料金に 反映される？ 弁当屋さんには どう 知らせる？」→ 受付表と 食札の 両方）
// 使い方：node tools/ポイントの200円引きの試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・jsdom の 中で 本物と 同じ mountScreen に 事務室・食札・注文の画面を 出す。データは src/screens/元/data.js（架空）。時計は にせ（11/24 火 9:00）
// ・20ポイント → 生徒が 使用する → 弁当屋さんが 承認 → 600円の 注文に 200円引き：受付表・食札・注文したもの に 引いたあと 400円／受け取り済で ポイントが 1つ ふえる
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
const DAY = "2026-11-24";
const P = person;
const mk = (date, id, qty) => ({ shop: "bento", date, items: [{ id, name: M[id].name, size: "normal", price: M[id].price, qty }], totalCount: qty, totalPrice: M[id].price * qty, orderedAt: new Date(date + "T08:30:00+09:00").toISOString(), person: P, personClass: "1年1組", personNumber: "3", personName: "", buyer: "" });
// 10月に 20回 受け取った（500円の チキン南蛮）→ 20ポイント
const past = [];
for (let i = 1; i <= 20; i++) past.push(mk("2026-10-" + String(i).padStart(2, "0"), "chickennanban", 1));
OrderData.addOrders(past);
for (const o of OrderData.getOrdersByPerson(P)) OrderData.addStatus(o.id, OrderData.STATUS.received, { by: "弁当屋さん" });

console.log("\n【④ ポイントは 受け取り済で 自動で 付く】");
ok("10月に 20回 受け取って 20ポイント", 20, OrderData.getPoints(P));
OrderData.addOrders([mk(DAY, "katsucurry", 1)]); // 600円
const today = OrderData.getOrdersByPerson(P).find((o) => o.date === DAY);
ok("今日の 注文（まだ 受け取って いない）では ふえない", 20, OrderData.getPoints(P));

console.log("\n【200円引きを 頼んで 弁当屋さんが 承認】");
const req = OrderData.requestSwap();
ok("生徒が「使用する」（承認待ち）", true, !!req);
ok("事務室が 承認（カード349：承認は 事務室だけ）", true, OrderData.approveSwap(req.id, "事務室"));
ok("その日の 600円の 注文に 200円引き（getPointDiscounts）", 200, OrderData.getPointDiscounts()[today.id]);

console.log("\n【① 受付表】");
await mount("office"); await sleep(30);
$("office-date").value = DAY; $("office-date").dispatchEvent(new w.Event("change", { bubbles: true, composed: true }));
$("print-kind").value = "reception"; $("print-kind").dispatchEvent(new w.Event("change", { bubbles: true, composed: true }));
await sleep(30);
const rec = new w.DOMParser().parseFromString($("print-frame").printHtml || "", "text/html");
const yenCell = [...rec.querySelectorAll("td.yen")].map((x) => x.textContent).find((x) => /ポイント/.test(x)) || "";
ok("その人の 行に「600円 ポイント −200円 400円」", "600円ポイント −200円400円", yenCell);
ok("生徒の 合計は 払う 金額（400円）", true, /^生徒（1件・1個・400円）/.test(rec.querySelector("h2").textContent));
{
  // カード391（B9）：事務室の 人ごとの 一覧も 引いた 金額（受付表と そろえる）
  const priceTxt = [...$("order-list").querySelectorAll("li")].filter((li) => li.textContent.includes(P)).map((li) => (li.querySelector(".order-price") || {}).textContent).join(",");
  ok("人ごとの 金額は 400円（−200円）", true, /400円（−200円）/.test(priceTxt));
}

console.log("\n【② 食札】");
await mount("label"); await sleep(50);
const disc = sh().querySelector(".label-discount");
ok("札に「ポイント−200円」", "ポイント−200円", disc ? disc.textContent : "");
ok("札の 金額は 払う 金額（400円）", "400円", disc ? disc.closest(".label").querySelector(".label-price").textContent : "");

console.log("\n【②' 食札（FAX 用）にも（カード337）】");
{
  // 食札の画面の「📠 FAX 用」
  const faxBtn = sh().querySelector('#label-view [data-value="fax"]');
  if (faxBtn) faxBtn.dispatchEvent(new w.MouseEvent("click", { bubbles: true, composed: true, detail: 1 }));
  await sleep(50);
  const lf = new w.DOMParser().parseFromString(($("label-fax-frame") || {}).printHtml || "", "text/html");
  const pt = lf.querySelector(".fx-pt");
  ok("食札（FAX 用）に「ポイント−200円」", "ポイント−200円", pt ? pt.textContent : "");
  ok("食札（FAX 用）の 金額は 払う 金額（400円）", "400円", pt ? pt.closest(".fx-foot").querySelector(".fx-price").textContent : "");
  // 事務室の「注文表＋食札」（FAX）
  await mount("office"); await sleep(30);
  $("office-date").value = DAY; $("office-date").dispatchEvent(new w.Event("change", { bubbles: true, composed: true }));
  $("print-kind").value = "order-labels"; $("print-kind").dispatchEvent(new w.Event("change", { bubbles: true, composed: true }));
  await sleep(30);
  const ol = new w.DOMParser().parseFromString($("print-frame").printHtml || "", "text/html");
  ok("事務室の 注文表＋食札 の 食札にも「ポイント−200円」", true, [...ol.querySelectorAll(".fx-pt")].some((x) => x.textContent === "ポイント−200円"));
}

console.log("\n【③ 注文の画面（注文したもの）】");
await mount("order"); await sleep(50);
ok("「600円 → ポイント −200円で 400円」", true, sh().body ? false : /600円 → ポイント −200円で 400円/.test(sh().textContent || [...sh().querySelectorAll("*")].map((x) => x.textContent).join("")));

console.log("\n【③' 弁当屋さんの「🧾 受け取り」（カード396・役の通し 5回目 A2）】");
{
  await mount("shop"); await sleep(50);
  const v = $("view-pickup"); if (v) click(v); await sleep(30);
  const pr = $("pickup-row-" + today.no) && $("pickup-row-" + today.no).querySelector(".pickup-price");
  const dc = pr && pr.querySelector(".pickup-discount");
  ok("受け取りの 金額は 払う 金額（400円）・下に「ポイント −200円」", ["400円", "ポイント −200円"], [pr ? pr.firstChild.textContent : "", dc ? dc.textContent : ""]);
}

console.log("\n【④ 受け取り済で 1つ ふえる・引いた あと 400円 でも 400円以上 なので 付く】");
const before = OrderData.getPoints(P);
OrderData.addStatus(today.id, OrderData.STATUS.received, { by: "弁当屋さん" });
ok("受け取り済に すると ポイントが 1つ ふえる（20 − 20 ＋ 1）", before + 1, OrderData.getPoints(P));

console.log("\n【⑤ カード371：CSV にも 200円引き・古い「🎉 特典を使った」は 出さない・ポイントが オフなら 承認できない と 書く】");
{
  const rows = OrderData.exportRows({ from: DAY, to: DAY, kinds: ["order"] });
  const r = rows.find((x) => x.no === today.no);
  ok("CSV の 金額は 引いた あと（600 − 200 ＝ 400）・ポイント引きの 列に −200", [400, -200], [r && r.yen, r && r.point]);
  await mount("office"); await sleep(30);
  $("office-date").value = DAY; $("office-date").dispatchEvent(new w.Event("change", { bubbles: true, composed: true })); await sleep(20);
  ok("事務室の 一覧に「🎉 特典を使った」の ボタンは 出ない", 0, sh().querySelectorAll(".office-point-use").length);
  // ポイントを オフ → 新しい 交換の 頼みの 承認ボタンは 押せず「ポイントが オフなので」
  for (let i = 1; i <= 20; i++) OrderData.addOrders([mk("2026-09-" + String(i).padStart(2, "0"), "chickennanban", 1)]);
  for (const o of OrderData.getOrdersByPerson(P)) if (o.date < "2026-10-01") OrderData.addStatus(o.id, OrderData.STATUS.received, { by: "弁当屋さん" });
  const req2 = OrderData.requestSwap();
  OrderData.setPointsOn(false, "事務室");
  await mount("office"); await sleep(30);
  const btn = req2 ? sh().getElementById("office-swap-approve-" + req2.code) : null;
  ok("オフの あいだ 承認ボタンは 押せず「ポイントが オフなので 承認できません」", [true, true, true], [!!req2, !!btn && btn.disabled, !!btn && /ポイントが オフなので 承認できません/.test(btn.textContent)]);
  OrderData.setPointsOn(true, "事務室");
}

console.log(bad ? "\n× " + bad + "こ" : "\nぜんぶ ○");
process.exit(bad ? 1 : 0);

// 🎫 受け取りの 本人確認の 試験（カード360・11/26 生徒「番号の 下に 注文した人の 名前を 書けば 照らし合わせられる」）
// 使い方：node tools/受け取りの名前の試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・引換券（🎫 受け取りの画面）の 番号の 下に「1年1組 3番 生徒Q・注文 9:00」
// ・食札の 名前は はじめは 出ない（FAX で 学校の 外に 出る）。事務室で オンに すると 出る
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
const DAY = "2026-11-24";
setNow(DAY + "T09:00:00+09:00");
const doc = () => new w.DOMParser().parseFromString($("fax-frame").printHtml || "", "text/html");
OrderData.login({ account: "生徒Q", class: "1年1組", number: "3", name: "生徒Q" });
const me = OrderData.getUser();
OrderData.saveCart({});
OrderData.addOrders([{ shop: "bento", date: DAY, items: [{ id: "chickennanban", name: M.chickennanban.name, size: "normal", price: M.chickennanban.price, qty: 1 }], totalCount: 1, totalPrice: M.chickennanban.price, orderedAt: new w.Date().toISOString() }]);

console.log("\n【① 引換券の 番号の 下に 名前と 注文した 時刻】");
await mount("order"); await sleep(50);
const btn = $("pickup-open") || sh().querySelector(".pickup-open, [id^='pickup-open']");
click(btn);
await sleep(30);
let dlg = $("pickup-dialog");
ok("引換券が 開く", true, !!dlg && dlg.open);
ok("「1年1組 3番 生徒Q・注文 9:00」", "1年1組 3番 生徒Q・注文 9:00", ((dlg && dlg.querySelector(".pickup-who")) || {}).textContent);

console.log("\n【② 食札の 名前は はじめは 出ない・事務室で オンに すると 出る】");
await mount("office"); await sleep(50);
ok("事務室に「🏷 食札に 名前：オフ」", [true, "false"], [/食札に 名前：オフ/.test($("office-label-names").textContent), $("office-label-names").getAttribute("aria-pressed")]);
ok("はじめは 食札に 名前が 出ない", [true, 0], [doc().querySelectorAll(".fx-label").length > 0, doc().querySelectorAll(".fx-name").length]);
click($("office-label-names")); await sleep(50);
ok("オンに すると 食札に 名前（生徒Q）・⚠ の ひとこと", [true, "生徒Q", true], [OrderData.getLabelNames(), (doc().querySelector(".fx-name") || {}).textContent, /弁当屋さんに 送られます/.test($("office-label-names-note").textContent)]);
click($("office-label-names")); await sleep(50);
ok("オフに もどすと 出ない", 0, doc().querySelectorAll(".fx-name").length);

console.log("\n【③ カード373：先生の 札・キャンセル表】");
{
  OrderData.login({ account: "先生Z", class: "", number: "", name: "先生Z", role: "staff" });
  OrderData.addOrders([{ shop: "bento", date: DAY, items: [{ id: "toriten", name: M.toriten.name, size: "normal", price: M.toriten.price, qty: 1 }], totalCount: 1, totalPrice: M.toriten.price, orderedAt: new w.Date().toISOString() }]);
  await mount("office"); await sleep(50);
  const staffWho = () => [...doc().querySelectorAll(".fx-who")].map((x) => x.textContent).filter((t) => /^先生/.test(t));
  ok("食札の 名前 オフ：先生の 札は「先生」だけ（名前の 1文字めも 出ない）", ["先生"], staffWho());
  // カード394：食札の 画面（label）の 先生の 札も「先生」だけ
  await mount("label"); await sleep(50);
  const labelStaff = () => [...sh().querySelectorAll(".label-who")].map((x) => x.textContent).filter((t) => /^先生/.test(t));
  ok("カード394：食札の 画面も 名前 オフで「先生」だけ", ["先生"], labelStaff());
  await mount("office"); await sleep(50);
  click($("office-label-names")); await sleep(50);
  ok("オン：名前は 1回だけ（「先生 先生Z」）", ["先生 先生Z"], staffWho());
  click($("office-label-names")); await sleep(50);
  // キャンセル表：本人・事務室の 取り消しは 出る／売り切れ（入らなかった）は 出ない
  OrderData.login({ account: "生徒R", class: "1年2組", number: "4", name: "生徒R" });
  const mk2 = (id) => ({ shop: "bento", date: DAY, items: [{ id, name: M[id].name, size: "normal", price: M[id].price, qty: 1 }], totalCount: 1, totalPrice: M[id].price, orderedAt: new w.Date().toISOString() });
  OrderData.addOrders([mk2("chickennanban"), mk2("toriten")]);
  const mine = OrderData.getOrdersByPerson(OrderData.getUser());
  OrderData.addStatus(mine[0].id, OrderData.STATUS.canceled, { by: "事務室" });
  OrderData.addStatus(mine[1].id, OrderData.STATUS.canceled, { by: "売り切れ", auto: true });
  await mount("office"); await sleep(50);
  const sel = $("print-kind");
  sel.value = "cancel"; sel.dispatchEvent(new w.Event("change", { bubbles: true })); await sleep(30);
  const cd = new w.DOMParser().parseFromString($("print-frame").printHtml || "", "text/html");
  const rows = [...cd.querySelectorAll("tbody tr")].map((tr) => tr.textContent);
  ok("キャンセル表：事務室の 取り消しは 出る・売り切れ（入らなかった）は 出ない", [1, true, false], [rows.length, rows.some((t) => /事務室が 取り消し/.test(t)), rows.some((t) => /売り切れ/.test(t))]);
}

console.log(bad ? "\n× " + bad + "こ" : "\nぜんぶ ○");
process.exit(bad ? 1 : 0);

// 🧪 練習の 注文が 生徒の 画面で 本当の 注文と まざらない 試験（カード398・役の通し 5回目 B3）
// 使い方：node tools/練習の注文の生徒の画面の試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・jsdom の 中で 本物と 同じ mountScreen に 注文の 画面を 出す。データは src/screens/元/data.js（架空）。時計は にせ
// ・本当の 注文 1つ＋練習の 注文 1つ → 控えの帯・今月の 金額は 本当の 分だけ・注文したもの の 練習の 行に 🧪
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
const DAY = "2026-11-25";
const pick = (shop, min) => Object.keys(M).find((k) => M[k].shop === shop && M[k].price >= min);
const id1 = pick("bento", 500);
const id2 = Object.keys(M).find((k) => k !== id1 && M[k].shop === "bento");
const line = (k) => ({ id: k, name: M[k].name, size: "normal", price: M[k].price, qty: 1 });

setNow(DAY + "T08:00:00+09:00");
OrderData.addOrders([{ shop: "bento", date: DAY, items: [line(id1)], totalCount: 1, totalPrice: M[id1].price, orderedAt: new w.Date().toISOString() }]);
setNow(DAY + "T08:30:00+09:00");
OrderData.setPractice(true, "事務室");
setNow(DAY + "T08:31:00+09:00");
OrderData.addOrders([{ shop: "bento", date: DAY, items: [line(id2), line(id1)], totalCount: 2, totalPrice: M[id2].price + M[id1].price, orderedAt: new w.Date().toISOString() }]);
setNow(DAY + "T08:40:00+09:00");
OrderData.setPractice(false, "事務室");
setNow(DAY + "T09:00:00+09:00");

const mineAll = OrderData.getOrdersByPerson(person).filter((o) => o.date === DAY);
const real = mineAll.find((o) => !OrderData.isPracticeOrder(o));
const prac = mineAll.find((o) => OrderData.isPracticeOrder(o));
console.log("\n【じゅんび：本当 1つ・練習 1つ】");
ok("本当 1つ・練習 1つ", [true, true], [!!real, !!prac]);

console.log("\n【カード398：生徒の 画面】");
await mount("order"); await sleep(80);
const band = ($("receipt-band") || { textContent: "" }).textContent;
ok("控えの帯は 本当の No だけ（No." + real.no + "）", [true, false], [band.includes("No." + real.no), prac.no !== real.no && band.includes("No." + prac.no)]);
ok("控えの帯の 品の 数は 本当の 分（品 1つ → 「品 〇つ」が 出ない）", false, /品 [0-9]+つ/.test(band));
const month = ($("receipt-month") || { textContent: "" }).textContent.replace(/,/g, "");
ok("今月の 金額は 本当の 分だけ（" + real.totalPrice + "円）", [true, false], [month.includes(String(real.totalPrice)), month.includes(String(real.totalPrice + prac.totalPrice))]);
const rows = [...($("history-list") || { querySelectorAll: () => [] }).querySelectorAll("li")];
const pracRow = rows.find((li) => li.dataset.practice === "1");
ok("注文したもの：練習の 行だけ 🧪（1行）", [1, true], [rows.filter((li) => /🧪/.test(li.textContent)).length, !!pracRow && pracRow.textContent.includes("No." + prac.no)]);

console.log("\n【練習の 注文 だけの 日は 練習の 控えを 出す（カード363）】");
OrderData.addStatus(real.id, OrderData.STATUS.canceled, { by: "生徒" });
await mount("order"); await sleep(80);
const band2 = ($("receipt-band") || { textContent: "", hidden: true });
ok("本当の 注文を 取り消すと 帯は 練習の No（No." + prac.no + "）", true, !band2.hidden && band2.textContent.includes("No." + prac.no));

console.log(bad ? "\n× " + bad + "こ" : "\nぜんぶ ○");
process.exit(bad ? 1 : 0);

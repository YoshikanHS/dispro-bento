// 取り消しの 確かめの 試験（カード322・11/25 役の通し「取り消しが 1回 押すだけで 決まる。取り消しますか？ も もどす も 無い」）
// 使い方：node tools/取り消しの確かめの試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・jsdom の 中で 本物と 同じ mountScreen に 注文・事務室の画面を 出す。データは src/screens/元/data.js（架空）。時計は にせ（11/24 火 9:00）
// ・場面1（生徒）：「取り消す」→ 確かめ（品・量・番号）→「やめる」で 何も かわらない →「取り消す」→ 5秒「もとにもどす」で もどる → もう一度 決めて 5秒 たつと 取り消し
// ・場面2（カード347）：事務室の画面には「取り消す」「受け取り済にする」が 無い（一覧と 状態は のこる）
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
const add = (who, cls, num, id, size) => { OrderData.addOrders([{ shop: "bento", date: DAY, items: [{ id, name: M[id].name, size, price: M[id].price, qty: 1 }], totalCount: 1, totalPrice: M[id].price, orderedAt: new Date().toISOString(), person: who, personClass: cls, personNumber: num, personName: "", buyer: "" }]); return OrderData.getOrdersByPerson(who).slice(-1)[0]; };
const statusOf = (o) => OrderData.getOrdersByPerson(o.person).find((x) => x.id === o.id).status;

console.log("\n【場面1：生徒の「取り消す」】");
const mineO = add(person, "1年1組", "3", "chickennanban", "large");
await mount("order"); await sleep(30);
const q = (sel) => sh().querySelector(sel);
click(q(".history-cancel")); await sleep(20);
ok("確かめが 出る（品・量・番号）・まだ 取り消さない", [true, "未払い"], [/チキン南蛮弁当（大盛り） ×1 を 取り消しますか？/.test((q(".history-cancel-ask") || {}).textContent || ""), statusOf(mineO)]);
click(q(".history-cancel-no")); await sleep(20);
ok("「やめる」：何も かわらない（取り消すの ボタンに もどる）", ["未払い", true, null], [statusOf(mineO), !!q(".history-cancel"), q(".history-cancel-ask")]);
click(q(".history-cancel")); await sleep(20);
click(q(".history-cancel-yes")); await sleep(20);
ok("決めると 5秒「もとにもどす」・まだ 取り消さない", [true, "未払い"], [!!q(".history-cancel-undo"), statusOf(mineO)]);
click(q(".history-cancel-undo")); await sleep(5300);
ok("「もとにもどす」：5秒 たっても 取り消さない", "未払い", statusOf(mineO));
click(q(".history-cancel")); await sleep(20);
click(q(".history-cancel-yes")); await sleep(5300);
ok("5秒 たつと 取り消し", "取り消し", statusOf(mineO));

console.log("\n【場面2（カード347）：事務室の画面には「取り消す」「受け取り済にする」が 無い（一覧は のこる）】");
const other = add("1年2組 4番", "1年2組", "4", "toriten", "normal");
await mount("office"); await sleep(30);
const no = other.no;
const row = [...sh().querySelectorAll("li")].find((li) => li.dataset.order === String(no));
ok("一覧に その 注文の 行は ある（No・人・品）", true, !!row && /1年2組 4番/.test(row.textContent) && /とり天弁当/.test(row.textContent));
ok("「取り消す」の ボタンは 無い", [null, 0], [$("office-cancel-" + no), sh().querySelectorAll("button.office-cancel").length]);
ok("「受け取り済にする」「受け取り前にもどす」の ボタンは 無い", [0, 0], [sh().querySelectorAll("button.office-receive").length, sh().querySelectorAll("button.office-unreceive").length]);
ok("事務室の 画面の ボタンの 字に「取り消す」「受け取り済にする」が 1つも 無い（ポイントの 使用の「取り消す」を のぞく）", 0, [...sh().querySelectorAll("button")].filter((b) => !b.closest("#swap-list, .swap-list, [id$=swaps]") && /^(取り消す|受け取り済にする)$/.test(b.textContent.trim())).length);
ok("状態の 札（未払い）は のこる", "未払い", (row && row.querySelector(".history-status") || {}).textContent);

console.log(bad ? "\n× " + bad + "こ" : "\nぜんぶ ○");
process.exit(bad ? 1 : 0);

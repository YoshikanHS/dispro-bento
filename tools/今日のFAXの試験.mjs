// 📠 今日の FAX の 試験（カード348・11/25 16時40分 先生「FAX の 紙は いつも 最新・事務室は ボタン 1つで 印刷」）
// 使い方：node tools/今日のFAXの試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・jsdom の 中で 本物と 同じ mountScreen に 事務室の画面を 出す。データは src/screens/元/data.js（架空）。時計は にせ（11/24 火 9:00）
// ・いちばん上に 今日の FAX の 見本と 印刷ボタン 1つ／注文が 来たら 見本が 最新／印刷の あと 変わったら「〇件 変わりました」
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
const mk = (cls, num, id, qty) => ({ shop: "bento", date: DAY, items: [{ id, name: M[id].name, size: "normal", price: M[id].price, qty }], totalCount: qty, totalPrice: M[id].price * qty, orderedAt: new w.Date().toISOString(), person: cls + " " + num + "番", personClass: cls, personNumber: String(num), personName: "", buyer: "" });
OrderData.addOrders([mk("1年1組", 1, "chickennanban", 1), mk("1年2組", 2, "toriten", 1)]);
await mount("office"); await sleep(50);
const doc = () => new w.DOMParser().parseFromString($("fax-frame").printHtml || "", "text/html");
const total = (d) => Number(([...d.querySelectorAll("table.big tfoot td")].pop() || {}).textContent);

console.log("\n【① 事務室を 開くと いちばん上に 今日の FAX と 印刷ボタン 1つ】");
const main = sh().querySelector(".office-main");
ok("いちばん上（office-main の 1つめ）に「📠 今日の FAX」", true, !!main && main.firstElementChild === $("fax-today"));
ok("「🖨 FAX を 印刷」ボタンは 1つ（カード381：となりに 受付表・キャンセル表）", [1, true, true], [[...$("fax-today").querySelectorAll("button")].filter((b) => /FAX を 印刷/.test(b.textContent)).length, !!$("fax-today").querySelector("#print-reception"), !!$("fax-today").querySelector("#print-cancel")]);
let d = doc();
ok("見本は 注文表（FAX の 頭つき）＋食札", [true, true, 2], [!!d.querySelector("table.fax-head"), d.querySelectorAll(".fx-label").length > 0, total(d)]);
// カード356：注文表 → 食札 → 注文表（控え）の 順。控えは 新しい ページから・FAX の 頭は つけない・送るのは 1〜2枚め
{
  const kids = [...d.body.children].map((e) => (e.classList.contains("fx-copy") ? "控え" : e.classList.contains("fx-page") ? "食札" : e.querySelector("table.fax-head") ? "注文表" : "?"));
  const copy = d.querySelector(".fx-copy");
  ok("356：中身は 注文表 → 食札 → 注文表（控え）の 順", ["注文表", "食札", "控え"], kids);
  ok("356：控えは 新しい ページから・「控え（事務室で 持っておく」・FAX の 頭なし・合計は 同じ 2", [true, true, false, "2"],
    [/break-before:\s*page/.test(copy.getAttribute("style") || ""), /控え（事務室で 持っておく/.test(copy.textContent), !!copy.querySelector("table.fax-head"), ([...copy.querySelectorAll("table.big tfoot td")].pop() || {}).textContent]);
  ok("356：FAX の 頭に「送るのは 1〜2枚め」・ボタンの 下に「片面で 印刷してね」", [true, true], [/送るのは 1〜2枚め/.test(d.querySelector("table.fax-head").textContent), /片面で 印刷してね/.test(($("fax-oneside") || {}).textContent || "")]);
}
console.log("  （upto：" + $("fax-upto").textContent + "）");
ok("「9:00 の 注文まで 入っています」", true, /^9:00 の 注文まで 入っています/.test($("fax-upto").textContent));
ok("まだ 印刷して いない", "今日は まだ 印刷して いません", $("fax-last").textContent);

console.log("\n【③ 印刷 → そのあと 注文が ふえる・取り消す と「〇件 変わりました」】");
let printed = 0;
w.print = () => { printed += 1; };
const f = $("fax-frame"); if (f.contentWindow) f.contentWindow.print = () => { printed += 1; };
click($("fax-print")); await sleep(30);
ok("印刷した（見本だけ）・前に 印刷した 時刻 9:00", [1, true, true], [printed, /前に 印刷した 時刻：9:00/.test($("fax-last").textContent), $("fax-changed").hidden]);
setNow(DAY + "T09:05:00+09:00");
OrderData.addOrders([mk("1年3組", 3, "katsudon", 1)]);
storage(); await sleep(30);
d = doc();
ok("② 新しい 注文が 来たら 見本が 自動で 最新（合計 3・9:05 の 注文まで）", [3, true], [total(d), /^9:05 の 注文まで/.test($("fax-upto").textContent)]);
ok("「前の FAX（9:00）の あと 1件 変わりました」", true, !$("fax-changed").hidden && /前の FAX（9:00）の あと 1件 変わりました/.test($("fax-changed").textContent));
const first = OrderData.getOrdersByDate(DAY).find((o) => o.items[0].id === "chickennanban");
OrderData.addStatus(first.id, OrderData.STATUS.canceled);
storage(); await sleep(30);
ok("取り消しも 数える（2件）・見本の 合計は 2", [true, 2], [/2件 変わりました/.test($("fax-changed").textContent), total(doc())]);
click($("fax-print")); await sleep(30);
ok("もう一度 印刷すると「変わりました」は 消える", [true, 2], [$("fax-changed").hidden, printed]);
setInterval(() => {}, 1000); // （試験の 終わりを 待たない）

console.log(bad ? "\n× " + bad + "こ" : "\nぜんぶ ○");
process.exit(bad ? 1 : 0);

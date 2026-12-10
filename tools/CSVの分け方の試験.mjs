// 🗂 CSV を だれの分で 分ける 試験（カード355・11/26 放課後 生徒「CSV は 生徒・先生・事務室と 分けて」）
// 使い方：node tools/CSVの分け方の試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・jsdom の 中で 本物と 同じ mountScreen に 事務室の画面を 出す。データは src/screens/元/data.js（架空）。時計は にせ（11/24 火 9:00）
// ・生徒・先生・事務室 が 1つずつ 注文 →「だれの分」を えらんで 書き出すと その人の 分だけ・ファイル名に 名前・日付は 2026/11/24・列の名前は 日本語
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
const mk = (who, id, qty) => ({ shop: "bento", date: DAY, items: [{ id, name: M[id].name, size: "normal", price: M[id].price, qty }], totalCount: qty, totalPrice: M[id].price * qty, orderedAt: new w.Date().toISOString() });
const ID = Object.keys(M).filter((k) => M[k].shop === "bento").slice(0, 3);
OrderData.login({ account: "生徒Z", class: "1年1組", number: "7", name: "生徒Z" }); OrderData.addOrders([mk("s", ID[0], 1)]);
OrderData.login({ account: "先生Z", class: "", number: "", name: "先生Z", role: "staff" }); OrderData.addOrders([mk("t", ID[1], 2)]);
OrderData.login({ account: "事務室Z", class: "", number: "", name: "事務室Z", role: "office" }); OrderData.addOrders([mk("o", ID[2], 1)]);
await mount("office"); await sleep(50);

// 書き出した ファイル（名前と 中身）を つかまえる
let lastBlob = null, lastName = "";
w.URL.createObjectURL = (b) => { lastBlob = b; return "blob:fake"; };
w.URL.revokeObjectURL = () => {};
w.HTMLAnchorElement.prototype.click = function () { lastName = this.download; };
const blobText = (b) => new Promise((r) => { const fr = new w.FileReader(); fr.onload = () => r(String(fr.result)); fr.readAsText(b); });
const csvOf = async (who) => {
  $("export-who").value = who;
  click($("export-csv")); await sleep(20);
  const text = (await blobText(lastBlob)).replace(/^\ufeff/, "");
  const lines = text.split("\r\n");
  return { name: lastName, head: lines[0], rows: lines.slice(1), msg: $("export-message").textContent };
};

console.log("\n【① 期間の 横に「だれの分」（生徒・先生・事務室）】");
ok("export-who が ある・はじめは 生徒・えらべるのは 3つ", [true, "student", ["生徒", "先生", "事務室"]], [!!$("export-who"), ($("export-who") || {}).value, [...(($("export-who") || {}).options || [])].map((o) => o.textContent)]);

console.log("\n【② えらんだ 人の 分だけ・ファイル名に 名前】");
const only = (c, yes, nos) => c.rows.length > 0 && c.rows.every((l) => l.includes(yes)) && nos.every((n) => !c.rows.some((l) => l.includes(n)));
const s = await csvOf("student"), t = await csvOf("staff"), o = await csvOf("office");
ok("生徒：生徒Z だけ・ファイル名「書き出し_生徒_」・お知らせ「生徒の分」", [true, true, true], [only(s, "生徒Z", ["先生Z", "事務室Z"]), s.name.startsWith("書き出し_生徒_"), s.msg.startsWith("生徒の分")]);
ok("先生：先生Z だけ・ファイル名「書き出し_先生_」", [true, true], [only(t, "先生Z", ["生徒Z", "事務室Z"]), t.name.startsWith("書き出し_先生_")]);
ok("事務室：事務室Z だけ・ファイル名「書き出し_事務室_」", [true, true], [only(o, "事務室Z", ["生徒Z", "先生Z"]), o.name.startsWith("書き出し_事務室_")]);

console.log("\n【③ Excel で 読める 日付・日本語の 列の名前】");
ok("日付「2026/11/24」・した日時「2026/11/24 9:00」", [true, true], [s.rows[0].includes('"2026/11/24"'), s.rows[0].includes('"2026/11/24 9:00"')]);
ok("列の名前：しゅるい・お弁当の日・注文した人・金額（円・ポイント引きの あと）・ポイント引き（円）・した日時", true, ["しゅるい", "お弁当の日", "注文した人", "金額（円・ポイント引きの あと）", "ポイント引き（円）", "した日時"].every((h) => s.head.includes(h))); // カード371
ok("個数・金額は 数のまま（\" で かこまない）", true, new RegExp(",1," + M[ID[0]].price + ",").test(s.rows[0]));

console.log(bad ? "\n× " + bad + "こ" : "\nぜんぶ ○");
process.exit(bad ? 1 : 0);

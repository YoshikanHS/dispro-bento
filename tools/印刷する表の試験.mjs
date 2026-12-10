// 📄 印刷する表の 試験（カード312・11/25 事務室の先生「CSV で エクセルは 見にくい。生徒・先生・事務室に 分けて。キャンセルは 別の 表。FAX は 今まで通り」）
// 使い方：node tools/印刷する表の試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・jsdom の 中で 本物と 同じ mountScreen に 事務室の画面を 出す。データは src/screens/元/data.js（架空）。時計は にせ（11/24 火 9:00）
// ・注文表：取り消しを 入れず・量の 無い品は 普通・合計は 弁当屋さんの 表と 同じ／受付表：生徒・先生・事務室の 見出し・取り消しは 出ない／キャンセル表：取り消しだけ・わけ／印刷は 見本（iframe）だけ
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
const mk = (cls, num, items, extra) => ({ shop: "bento", date: DAY, items: items.map(([id, size, qty]) => ({ id, name: M[id].name, ...(size ? { size } : {}), price: M[id].price, qty })), totalCount: items.reduce((s, x) => s + x[2], 0), totalPrice: items.reduce((s, x) => s + M[x[0]].price * x[2], 0), orderedAt: new Date().toISOString(), person: cls + " " + num + "番", personClass: cls, personNumber: String(num), personName: "", buyer: "", ...(extra || {}) });
OrderData.addOrders([
  mk("1年1組", 3, [["chickennanban", "normal", 1], ["yakionigiri", undefined, 2]]),
  mk("2年3組", 21, [["katsudon", "small", 1]]),
  mk("3年2組", 8, [["chickennanban", "large", 1]]),
  mk("職員室", 1, [["toriten", "normal", 1]], { buyer: "staff" }),
  mk("事務室", 1, [["chickennanban", "normal", 1]], { buyer: "office" }), // カード332：事務室の グループの 人
  mk("1年4組", 9, [["katsucurry", "large", 1]]),
]);
const kc = OrderData.getOrdersByDate(DAY).find((o) => o.items[0].id === "katsucurry");
OrderData.addStatus(kc.id, OrderData.STATUS.canceled, { by: "事務室" });
await mount("office"); await sleep(30);
$("office-date").value = DAY;
$("office-date").dispatchEvent(new w.Event("change", { bubbles: true, composed: true }));
await sleep(30);
const frameDoc = () => new w.DOMParser().parseFromString($("print-frame").printHtml || "", "text/html"); // 本物の ブラウザでは iframe の 中に 出る
const showKind = async (k, who) => {
  if (who) { $("print-who").value = who; $("print-who").dispatchEvent(new w.Event("change", { bubbles: true, composed: true })); }
  $("print-kind").value = k; $("print-kind").dispatchEvent(new w.Event("change", { bubbles: true, composed: true }));
  await sleep(20);
  return frameDoc();
};

console.log("\n【注文表（FAX）】");
let d = await showKind("order-labels", "all");
ok("見出し「注文表 2026年11月24日（火）」", true, /^注文表2026年11月24日（火）/.test(d.querySelector("h1").textContent));
const foot = [...d.querySelector("tfoot").querySelectorAll("td")].map((x) => x.textContent); // カード353：見本は 注文表＋食札（356 で 最後に 注文表の 控えも 出る）→ 1つめの 表で 見る
ok("合計の 行（小 1・普 5・大 1・合計 7）：取り消しは 入らない・焼おにぎりは 普通", ["1", "5", "1", "7"], foot);
const shopTotal = OrderData.getOrdersByDate(DAY).filter((o) => o.status !== OrderData.STATUS.canceled).reduce((s, o) => s + o.items.reduce((a, l) => a + l.qty, 0), 0);
ok("合計は 弁当屋さんの 表の 数え方と 合う", String(shopTotal), foot[3]);
ok("品の 行に 記号と 名前（A チキン南蛮弁当）", true, [...d.querySelectorAll("tbody td.item")].some((x) => /^A チキン南蛮弁当/.test(x.textContent)));

console.log("\n【受付表】");
d = await showKind("reception", "all");
ok("生徒・先生・事務室 の 見出しで 分かれる", ["生徒", "先生", "事務室"], [...d.querySelectorAll("h2")].map((x) => x.textContent.replace(/（.*$/, "")));
ok("取り消した 注文（かつカレー）は 受付表に 出ない", false, /かつカレー/.test(d.body.textContent));
ok("生徒は 3件", true, /^生徒（3件・/.test(d.querySelectorAll("h2")[0].textContent));
d = await showKind("reception", "先生");
ok("先生だけ を えらぶと 先生の 見出しだけ", ["先生"], [...d.querySelectorAll("h2")].map((x) => x.textContent.replace(/（.*$/, "")));

console.log("\n【キャンセル表】");
d = await showKind("cancel", "all");
ok("取り消しだけ・わけ（事務室が 取り消し）・量", true, /かつカレー 大盛り ×1/.test(d.body.textContent) && /事務室が 取り消し/.test(d.body.textContent) && !/チキン南蛮/.test(d.body.textContent));
ok("1件", true, /1件$/.test(d.querySelector(".total").textContent));

console.log("\n【カード333：FAX の 頭・受付表の 記号】");
{
  // 架空の あて先・送り元（本物の 名前・番号は 使わない）
  const set = (id, v) => { $(id).value = v; };
  set("fax-to", "架空弁当"); set("fax-to-fax", "000-111-2222"); set("fax-from", "架空高校 事務室"); set("fax-from-tel", "000-333-4444");
  $("fax-head-save").dispatchEvent(new w.MouseEvent("click", { bubbles: true, composed: true, detail: 1 }));
  await sleep(20);
  ok("保存した（この 端末に おぼえる）", true, /保存しました/.test($("fax-head-msg").textContent));
  let d3 = await showKind("order-labels", "all");
  const head = d3.querySelector("table.fax-head");
  const ht = head ? head.textContent : "";
  ok("注文表の いちばん上に FAX の 頭", true, !!head && d3.body.firstElementChild.firstElementChild === head);
  ok("あて先・送り元・送った 時刻・1／1枚", [true, true, true, true], [/架空弁当 御中　FAX 000-111-2222/.test(ht), /架空高校 事務室　TEL・FAX 000-333-4444/.test(ht), /11月24日（火） 9:00/.test(ht), /1／\d+枚/.test(ht)]); // カード353：注文表だけの 見本は 無くなった → 1／（1＋食札の ページ）枚
  d3 = await showKind("order-labels", "all");
  const ht2 = (d3.querySelector("table.fax-head") || {}).textContent || "";
  const lp = d3.querySelectorAll(".fx-page").length;
  ok("注文表＋食札：枚数は 1＋食札の ページ数（1／" + (1 + lp) + "枚）", true, new RegExp("1／" + (1 + lp) + "枚").test(ht2) && lp >= 1);
  // カード356：「注文表＋食札を つづけて印刷」も 最後に 注文表の 控え（FAX の 頭なし）
  const last = d3.body.lastElementChild;
  const officeFax399 = { body: d3.body.innerHTML, head: ht2, pages: d3.querySelectorAll(".fx-page").length };
  ok("356：注文表＋食札の 最後は 注文表の 控え（頭なし・注文表の 表あり）", [true, false, true], [!!last && last.classList.contains("fx-copy"), !!(last && last.querySelector("table.fax-head")), !!(last && last.querySelector("table.big"))]);
  d3 = await showKind("reception", "all");
  ok("受付表の 品に 記号「A チキン南蛮弁当」", true, [...d3.querySelectorAll("td")].some((td) => td.textContent === "A チキン南蛮弁当"));
  d3 = await showKind("cancel", "all");
  ok("キャンセル表には FAX の 頭を 出さない", null, d3.querySelector("table.fax-head"));
  // 食札の画面の FAX 用 にも 同じ 頭（1枚め の いちばん上）
  await mount("label"); await sleep(50);
  const faxBtn = sh().querySelector('#label-view [data-value="fax"]');
  if (faxBtn) faxBtn.dispatchEvent(new w.MouseEvent("click", { bubbles: true, composed: true, detail: 1 }));
  await sleep(50);
  const lf = new w.DOMParser().parseFromString(($("label-fax-frame") || {}).printHtml || "", "text/html");
  const lh = lf.querySelector("table.fax-head");
  ok("食札（FAX 用）の 1枚めにも 同じ 頭（架空弁当・1／〇枚）", true, !!lh && /架空弁当 御中/.test(lh.textContent) && /1／\d+枚/.test(lh.textContent));
  // カード399（役の通し 5回目 B6）：食札の画面の FAX と 事務室の FAX は 同じ 紙（注文表＋食札＋控え・同じ 枚数）
  console.log("");
  console.log("【カード399：食札の画面の FAX ＝ 事務室の FAX】");
  ok("送信票の 枚数が 同じ（" + officeFax399.head.match(/1／\d+枚/) + "）", (officeFax399.head.match(/1／\d+枚/) || [""])[0], ((lh || {}).textContent || "").match(/1／\d+枚/)?.[0]);
  ok("1枚めに 注文表・食札の ページ数・最後の 控え が 同じ", [true, officeFax399.pages, true], [!!lf.querySelector("table.big"), lf.querySelectorAll(".fx-page").length, !!(lf.body.lastElementChild && lf.body.lastElementChild.classList.contains("fx-copy"))]);
  ok("中身 ぜんぶ 同じ", officeFax399.body, lf.body.innerHTML);
  await mount("office"); await sleep(30);
  $("office-date").value = DAY; $("office-date").dispatchEvent(new w.Event("change", { bubbles: true, composed: true }));
  await sleep(20);
  ok("事務室を 開きなおしても 入れた 頭が のこる", "架空弁当", $("fax-to").value);
}

console.log("\n【カード332：事務室の分は グループ（buyer: office）で 見分ける】");
{
  OrderData.addOrders([mk("3年1組", 30, [["toriten", "normal", 1]], { personClass: "事務の手伝い" })]); // クラスに「事務」が 入っていても グループで なければ 生徒
  const d2 = await showKind("reception", "事務室");
  ok("事務室の 見出しは buyer: office の 注文 だけ（クラスの 字では 見分けない）", [true, false], [/（1件/.test(d2.querySelector("h2").textContent), /事務の手伝い/.test(d2.body.textContent)]);
  const sp = load("src/data/spData.ts", () => new Proxy({}, { get: () => () => ({}) }));
  const S = Object.create(sp.SpData.prototype);
  S.inGroup = (kind, id) => (kind === "office" ? id === 7 : kind === "staff" ? id === 7 || id === 8 : undefined);
  ok("本物（spData）：事務室の グループの 人（先生の グループにも いる）が 入れた 注文は office", "office", S.buyerOf("staff", 7, false));
  ok("本物：先生の グループ だけの 人は staff", "staff", S.buyerOf("", 8, false));
  ok("本物：事務室が 代わりに 入れた 注文（entered）は office に しない", "student", S.buyerOf("student", 7, true));
  await showKind("order-labels", "all");
}

console.log("\n【カード339：FAX（注文表＋食札）は いつも ぜんぶ】");
{
  const d4 = await showKind("order-labels", "生徒");
  const total = Number(([...d4.querySelectorAll("table.big tfoot td")].pop() || {}).textContent);
  const labels = d4.querySelectorAll(".fx-label").length; // 食札 1枚 ＝ .fx-label 1つ
  ok("「生徒」を えらんでも 注文表＋食札は ぜんぶ（見出しは 生徒・先生・事務室）", true, /生徒・先生・事務室/.test(d4.querySelector("h1").textContent));
  ok("注文表の 合計 ＝ 食札の 枚数（" + total + "）", true, total > 0 && total === labels);
  const d5 = await showKind("order-labels", "先生");
  ok("注文表（FAX）だけ でも ぜんぶ", true, /生徒・先生・事務室/.test(d5.querySelector("h1").textContent));
  const d6 = await showKind("reception", "先生");
  ok("受付表は 今までどおり しぼれる（先生だけ）", ["先生"], [...d6.querySelectorAll("h2")].map((x) => x.textContent.replace(/（.*$/, "")));
  await showKind("order-labels", "all");
}

console.log("\n【印刷ボタン】");
let printed = 0;
const pf = $("print-frame"); if (pf.contentWindow) pf.contentWindow.print = () => { printed += 1; }; else w.print = () => { printed += 1; };
ok("カード353・381：「🖨 注文表を印刷」も 下の「注文表＋食札」も 無い（FAX は 上の 1つ）・受付表・キャンセル表は ある", [false, false, true, true], [!!$("print-order"), !!$("print-order-labels"), !!$("print-reception"), !!$("print-cancel")]);
ok("カード381：受付表・キャンセル表の ボタンは 上の「📠 FAX と 印刷する表」の 箱の 中・下の 箱は 無い", [true, true, false], [!!$("fax-today").querySelector("#print-reception"), !!$("fax-today").querySelector("#print-cancel"), !!sh().querySelector("section#print-sheets")]);
click($("print-reception")); await sleep(20);
ok("「受付表」で 見本（iframe）だけを 印刷する", [1, "reception"], [printed, $("print-frame").dataset.kind]);
const css = (frameDoc().querySelector("style") || {}).textContent || "";
ok("A4 縦・白黒（色は 黒だけ）", true, /size:A4 portrait/.test(css) && !/color:#(?!000|fff)/.test(css));

console.log("");
console.log("【カード388：同じ No（同じ人の 2回め）は 受付表で 1行・金額は 合計・件数は 人の 数】");
{
  const first = OrderData.getOrdersByDate(DAY).find((o) => o.person && o.person.indexOf("1年1組 3番") === 0);
  OrderData.addOrders([mk("1年1組", 3, [["toriten", "normal", 1]])]);
  const both = OrderData.getOrdersByDate(DAY).filter((o) => o.person && o.person.indexOf("1年1組 3番") === 0);
  ok("1年1組 3番の 注文は 2つ・同じ No", [2, true], [both.length, both[0].no === both[1].no]);
  const d = await showKind("reception", "生徒");
  const noCells = [...d.querySelectorAll("td.no")].filter((td) => td.textContent === "No." + first.no);
  const sum = both.reduce((s, o) => s + o.totalPrice, 0);
  ok("No." + first.no + " は 1行（品は 3つ ならぶ）", [1, "3"], [noCells.length, noCells[0] && noCells[0].getAttribute("rowspan")]);
  ok("金額は 合計（" + sum + "円）", true, !!noCells[0] && noCells[0].parentNode.querySelector("td.yen").textContent.replace(/[^0-9]/g, "") === String(sum));
  const people = new Set(OrderData.getOrdersByDate(DAY).filter((o) => o.status !== OrderData.STATUS.canceled && !o.buyer).map((o) => o.person)).size;
  const notes = OrderData.getOrdersByDate(DAY).filter((o) => o.status !== OrderData.STATUS.canceled && !o.buyer).length;
  ok("生徒の 件数は 人の 数（" + people + "件・注文は " + notes + "）", true, people < notes && new RegExp("生徒（" + people + "件").test(d.body.textContent));
}

console.log(bad ? "\n× " + bad + "こ" : "\nぜんぶ ○");
process.exit(bad ? 1 : 0);

// 🎫 受け取りの画面の 試験（カード335・11/25 13時「口で 番号は NG・画面を 見せる」・13:1x 先生「いちばん手前に 画面全面で 大きく」）
// 使い方：node tools/受け取りの画面の試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・jsdom の 中で 本物と 同じ mountScreen に 注文の画面を 出す。データは src/screens/元/data.js（架空）。時計は にせ（11/24 火 9:00）
// ・今日の 控え → 画面いっぱいの 窓（日付・番号・品と量・動く 時計・日ごとの 色の 帯）／次の日・受け取り済 は「この控えは 使えません」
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
OrderData.addOrders([{ shop: "bento", date: DAY, items: [{ id: "katsudon", name: M.katsudon.name, size: "large", price: M.katsudon.price, qty: 1 }], totalCount: 1, totalPrice: M.katsudon.price, orderedAt: new Date().toISOString(), person, personClass: "1年1組", personNumber: "3", personName: "", buyer: "" }]);
const mineO = OrderData.getOrdersByPerson(person).slice(-1)[0];
await mount("order"); await sleep(50);
const dlg = () => $("pickup-dialog");
const text = () => (dlg() ? dlg().textContent : "");

console.log("\n【① 今日の 控え → いちばん手前に 画面いっぱいの 窓】");
ok("控えの帯の となりに「🎫 受け取りの画面」", true, !!$("pickup-open") && !$("pickup-open").hidden);
click($("pickup-open")); await sleep(30);
ok("窓が 開く（画面いっぱい）", [true, "100%", "100%"], [!!dlg() && dlg().open, dlg().style.width, dlg().style.height]);
ok("今日の 日付と 曜日「11月24日（火）」", "11月24日（火）", $("pickup-date").textContent);
ok("大きな 控えの番号", true, new RegExp("No\\." + mineO.no).test($("pickup-dialog").querySelector(".pickup-no").textContent));
ok("品と 量「［H］かつ丼 大盛り ×1」（記号つき・カード343）", ["H", "Hかつ丼 大盛り ×1"], [(dlg().querySelector(".pickup-items .pickup-code") || {}).textContent, dlg().querySelector(".pickup-items").textContent]);
ok("とじる ボタンは 小さく 右上の 角", [true, "absolute", "8px", "8px"], [!!$("pickup-close"), $("pickup-close").style.position, $("pickup-close").style.top, $("pickup-close").style.right]);

console.log("\n【② 動く しるし（はじめは 時計と 色の 帯の 両方）】");
ok("時計が 秒まで「9:00:00」", "9:00:00", $("pickup-clock").textContent);
setNow("2026-11-24T09:00:01+09:00"); await sleep(1100);
ok("1秒 たつと「9:00:01」に 動く", "9:00:01", $("pickup-clock").textContent);
const stripe = dlg().querySelector(".pickup-stripe");
ok("色の 帯が 流れる（animation）", true, !!stripe && /pickup-flow/.test(stripe.style.animation));
const hueOf = () => (stripe.style.background.match(/hsl\((\d+)/) || [])[1];
const h1 = hueOf();
// カード338：帯の 中に 日付の 数字・となりの 日とは はっきり ちがう 色
ok("帯の 中に「24日」", "24日", (stripe.querySelector(".pickup-stripe-day") || {}).textContent);
{
  const hueAt = (date) => { const [y, m, d] = date.split("-").map(Number); return Math.round((Math.floor(Date.UTC(y, m - 1, d) / 86400000) * 137.508) % 360); };
  const gap = (a, b) => { const x = Math.abs(a - b) % 360; return Math.min(x, 360 - x); };
  const hs = ["2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27"].map(hueAt);
  ok("画面の 色相は 決まり どおり（11/24 = " + hs[0] + "）", String(hs[0]), h1);
  ok("となりの 日とは 色相が 60度 以上 ちがう（" + hs.join("・") + "）", true, gap(hs[0], hs[1]) >= 60 && gap(hs[1], hs[2]) >= 60 && gap(hs[2], hs[3]) >= 60);
}

console.log("\n【③ 次の日・受け取り済の あとは 使えない】");
setNow("2026-11-25T09:00:00+09:00"); await sleep(1100);
ok("次の日に なると 灰色で「この控えは 使えません」", [true, true], [/この控えは 使えません/.test(text()), /grayscale/.test(dlg().querySelector(".pickup-box").style.filter)]);
const s2 = dlg().querySelector(".pickup-stripe");
ok("帯の 色は 日ごとに かわる", true, !!s2 && (s2.style.background.match(/hsl\((\d+)/) || [])[1] !== h1);
setNow("2026-11-24T09:00:05+09:00"); await sleep(1100);
ok("今日に もどすと また 使える", false, /この控えは 使えません/.test(text()));
OrderData.addStatus(mineO.id, OrderData.STATUS.received, { by: "弁当屋さん" });
await sleep(1100);
ok("受け取り済の あとは「この控えは 使えません」", true, /この控えは 使えません/.test(text()));
click($("pickup-close")); await sleep(20);
ok("「✕ とじる」で とじる", false, dlg().open);

console.log("\n【あしたの 控えだけの とき】");
OrderData.addOrders([{ shop: "bento", date: "2026-11-25", items: [{ id: "toriten", name: M.toriten.name, size: "normal", price: M.toriten.price, qty: 1 }], totalCount: 1, totalPrice: M.toriten.price, orderedAt: new Date().toISOString(), person, personClass: "1年1組", personNumber: "3", personName: "", buyer: "" }]);
await mount("order"); await sleep(50);
ok("今日の 控えが 無いと「🎫 受け取りの画面」は 出ない", true, !$("pickup-open") || $("pickup-open").hidden);

console.log("\n【カード336：払う 金額】");
{
  setNow("2026-11-26T09:00:00+09:00");
  const D = "2026-11-26";
  const mk = (who, id, qty, extra) => ({ shop: "bento", date: D, items: [{ id, name: M[id].name, size: "normal", price: M[id].price, qty }], totalCount: qty, totalPrice: M[id].price * qty, orderedAt: new Date().toISOString(), person: who, personClass: "1年1組", personNumber: "3", personName: "", buyer: "", ...(extra || {}) });
  const payText = () => { const p = dlg() && dlg().querySelector(".pickup-pay"); return p ? p.textContent : ""; };
  // ① ふつうの 注文（チキン南蛮 ×2）
  OrderData.addOrders([mk(person, "chickennanban", 2)]);
  await mount("order"); await sleep(50);
  click($("pickup-open")); await sleep(30);
  const yen2 = (M.chickennanban.price * 2).toLocaleString("ja-JP") + "円";
  ok("「お支払い " + yen2 + "」", "お支払い " + yen2, payText());
  const fs2 = (el) => parseFloat(((el && el.style.fontSize) || "").replace(/^clamp\(([\d.]+)px.*$/, "$1"));
  ok("字は 品と量より 大きい", true, fs2(dlg().querySelector(".pickup-pay")) > fs2(dlg().querySelector(".pickup-items")));
  click($("pickup-close")); await sleep(20);
  // ② 200円引き（20ポイント → 使用する → 承認）
  const past = [];
  for (let i = 1; i <= 20; i++) past.push({ ...mk(person, "chickennanban", 1), date: "2026-10-" + String(i).padStart(2, "0") });
  OrderData.addOrders(past);
  for (const o of OrderData.getOrdersByPerson(person)) if (o.date < "2026-11-01") OrderData.addStatus(o.id, OrderData.STATUS.received, { by: "弁当屋さん" });
  const req = OrderData.requestSwap();
  OrderData.approveSwap(req.id, "事務室"); // カード349
  await mount("order"); await sleep(50);
  click($("pickup-open")); await sleep(30);
  const after = (M.chickennanban.price * 2 - 200).toLocaleString("ja-JP") + "円";
  ok("200円引き：「お支払い " + yen2 + " − 200円 ＝ " + after + "」", "お支払い " + yen2 + " − 200円 ＝ " + after, payText());
  click($("pickup-close")); await sleep(20);
  // ③ 先生（掛け）
  OrderData.logout();
  OrderData.login({ account: "teacherP", class: "職員室", number: "", name: "先生P", role: "staff" });
  OrderData.addOrders([mk(OrderData.getUser(), "toriten", 1, { buyer: "staff", personClass: "職員室", personNumber: "" })]);
  await mount("order"); await sleep(50);
  click($("pickup-open")); await sleep(30);
  ok("先生は「月末に まとめて請求」（金額は 出さない）", ["月末に まとめて請求", false], [payText(), /円/.test(payText())]);
}

console.log(bad ? "\n× " + bad + "こ" : "\nぜんぶ ○");
process.exit(bad ? 1 : 0);

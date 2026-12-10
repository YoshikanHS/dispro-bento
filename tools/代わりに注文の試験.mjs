// 事務室の「代わりに注文」の 試験（カード304・303／301 の つづき・11/23 先生「事務室から全部」）
// 使い方：node tools/代わりに注文の試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・jsdom の 中で 本物と 同じ mountScreen に 事務室の画面を 出す。データは src/screens/元/data.js（架空）。時計は にせ（11/25 水 9:00）
// ・① 残り2 の 品を 3つ → 入らず「あと 2個まで…上限を こえます。入れますか？」と「上限を こえて 入れる」→ 押すと 入る
// ・② 売り切れの品は 一覧で「・売り切れ」・選べない。残りの ある品は「・残り〇個」
// ・③ その生徒の 1日3個 も 同じ（こえて 入れる で 入る）／ 行事・過ぎた日 は こえて 入れられない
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
const $ = (id) => sh().getElementById(id);
const DAY = "2026-11-25";
setNow(DAY + "T09:00:00+09:00");
const ids = OrderData.getMenu().filter((m) => m.shop === "bento").map((m) => m.id);
const [X, Y, Z] = ids;
OrderData.addLimits(DAY, { [X]: 2, [Z]: 0 });
await mount("office");
await sleep(20);
$("office-date").value = DAY;
$("office-date").dispatchEvent(new w.Event("change", { bubbles: true }));
await sleep(20);
const fill = (cls, no, id, qty) => { $("office-order-class").value = cls; $("office-order-no").value = String(no); $("office-order-item").value = id; $("office-order-qty").value = String(qty); };
const msg = () => $("office-order-message").textContent;
const force = () => { const b = $("office-order-force"); return !!b && !b.hidden; };
const count = (id) => OrderData.getOrdersByDate(DAY).filter((o) => o.status !== OrderData.STATUS.canceled).reduce((s, o) => s + o.items.filter((l) => l.id === id).reduce((a, l) => a + l.qty, 0), 0);
const opt = (id) => [...$("office-order-item").options].find((o) => o.value === id);

console.log("\n【② 一覧】");
ok("売り切れの品は「・売り切れ」で 選べない", [true, true], [/・売り切れ$/.test(opt(Z).textContent), opt(Z).disabled]);
ok("残りの ある品は「・残り2個」", true, /・残り2個$/.test(opt(X).textContent));

console.log("\n【① 残りを こえる】");
fill("1年1組", 5, X, 3);
click($("office-order"));
await sleep(20);
ok("入らない・わけと 確かめ・こえて 入れる", [0, true, true], [count(X), /あと 2個までです。上限を こえます。入れますか？/.test(msg()), force()]);
click($("office-order-force"));
await sleep(20);
ok("「上限を こえて 入れる」で 入る", [3, true, false], [count(X), /上限を こえて 入れました/.test(msg()), force()]);

console.log("\n【③ 1日3個】");
fill("1年1組", 6, Y, 2);
click($("office-order"));
await sleep(20);
fill("1年1組", 6, Y, 2);
click($("office-order"));
await sleep(20);
ok("4個めで 確かめ", [true, true], [/1日に ぜんぶの品で 3個まで/.test(msg()), force()]);
fill("1年1組", 6, Y, 3);
click($("office-order-force"));
await sleep(20);
ok("中身を かえたら こえて 入れない（もう一度 確かめる）", [2, true, true], [count(Y), force(), /あと1個/.test(msg())]);
click($("office-order"));
await sleep(20);
ok("ふつうの「注文する」では 入らない（確かめた ことに しない）", 2, count(Y));
click($("office-order-force"));
await sleep(20);
ok("同じ 中身で「こえて 入れる」を 押すと 入る", 5, count(Y));
OrderData.setEvent && OrderData.setEvent(DAY, "行事", true);
fill("1年1組", 7, Y, 1);
click($("office-order"));
await sleep(20);
ok("行事の日は こえて 入れる ボタンが 出ない", [true, false], [/行事の日/.test(msg()), force()]);

console.log("\n【場面（カード323）：代わりに注文すると 控えの番号が 大きく 出る】");
{
  OrderData.setEvent && OrderData.setEvent(DAY, "行事", false); // 前の 場面の 行事の日を もどす
  await mount("office"); await sleep(30);
  $("office-date") && ($("office-date").value = DAY);
  fill("3年2組", 17, "katsucurry", 1);
  if ($("office-order-size")) $("office-order-size").value = "large";
  click($("office-order"));
  await sleep(30);
  const made = OrderData.getOrdersByPerson("3年2組 17番").slice(-1)[0];
  const done = $("office-order-done");
  console.log("  （出た：" + (done ? done.textContent : "なし") + "）");
  ok("「✅ No.〇（3年2組 17番）かつカレー 大盛り ×1」が 大きく 出る", true, !!done && !done.hidden && new RegExp("^✅ No\." + made.no + "（3年2組 17番）かつカレー 大盛り ×1$").test(done.textContent));
  ok("その 番号は 一覧の 番号と 同じ", true, [...sh().querySelectorAll("li")].some((li) => li.dataset.order === String(made.no))); // カード347：取り消すの ボタンは 無いので 行で 見る
  // カード341：事務室の 画面で その 注文の 受け取りの画面（iPad を 忘れた 生徒の 代わり）
  const pk = $("office-pickup-" + made.no);
  ok("その 注文の 行に「🎫 受け取りの画面」", true, !!pk);
  click(pk); await sleep(30);
  const pd = $("office-pickup-dialog");
  const pt = pd ? pd.textContent : "";
  ok("画面いっぱいの 窓（今日の 日付・番号・品と量・お支払い・時計）", [true, "100%", true, true, true, true], [!!pd && pd.open, pd && pd.style.width, /11月25日（水）/.test(pt), new RegExp("No\\." + made.no).test(pt), /かつカレー 大盛り ×1/.test(pt), /お支払い 600円/.test(pt)]);
  ok("時計が 動く（9:00:00）", "9:00:00", ($("office-pickup-clock") || {}).textContent);
  OrderData.addStatus(made.id, OrderData.STATUS.received, { by: "弁当屋さん" });
  await sleep(1100);
  ok("受け取り済の あとは「この控えは 使えません」", true, /この控えは 使えません/.test($("office-pickup-dialog").textContent));
  click($("office-pickup-close")); await sleep(20);
  ok("とじる", false, $("office-pickup-dialog").open);
}

console.log(bad ? "\n× " + bad + "こ" : "\nぜんぶ ○");
process.exit(bad ? 1 : 0);

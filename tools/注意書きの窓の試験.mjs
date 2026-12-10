// 注意書きの 窓の 試験（カード297・11/24 17:1x 先生「はじめての注文で ポップアップ。『もう表示しない』を押すと しばらく出ない。しばらく注文が無かったら また出す」
//   17:3x「先生のスマホで 注文できなかったのは 下の ☐ に チェックしていなかったから。だまって 止めない」）
// 使い方：node tools/注意書きの窓の試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・jsdom の 中で 本物と 同じ mountScreen に 注文の画面を 出す。データは src/screens/元/data.js（架空）。時計は にせ（setNow）
// ・場面1：はじめて → 窓が 出る（確認しました を チェックするまで 注文できない）→ 確定で 注文。窓は bento-main に うつされない（うつると 手前から 外れて いちばん下に 出ていた）
// ・場面2：2回め（もう表示しない なし）→ 出る ／ もう表示しない に チェックして 確定 → 3回めは 出ない
// ・場面3：31日 あいた → また 出る ／ 来なかったが ついた → 出る
// ・場面4：もどる で とじる → カートの そばに「⚠ 注意書きを 確認してから」と 出る（だまって 止めない）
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
const dlgOpen = () => { const d = $("notice-dialog"); return !!d && d.open; };
// カートに 1つ 入れて「長押しで注文」（ふつうの マウスで 長押し）
const order = async () => {
  OrderData.saveCart({ "tonkatsu|normal": 1 });
  await mount("order");
  await iosPress($("cart-hold"), 1500);
  await sleep(50);
};
const agree = async (hide) => {
  const c = $("notice-check"); c.checked = true; c.dispatchEvent(new w.Event("change", { bubbles: true }));
  if (hide) $("notice-hide").checked = true;
  click($("notice-ok"));
  await sleep(50);
};
const alertText = () => { const p = $("cart-alert"); return p && !p.hidden ? p.textContent : ""; };
// カード375：場面1〜5 は「🚫 来なかった の 数え」オン（今まで どおり）で 見る。オフは 場面6
OrderData.setNoShowOn(true, "試験");

console.log("\n【場面1：はじめて】");
setNow("2026-11-24T09:00:00+09:00");
await order();
ok("窓が 出る・まだ 注文は ふえない", [true, 0], [dlgOpen(), mine()]);
ok("「確認しました」の 前は 確定できない", true, $("notice-ok").disabled);
ok("窓は うつされない（bento-main に うつると 手前から 外れて いちばん下に 出ていた・本当の わけ）", "bento-body", $("notice-dialog").parentNode.className.split(" ")[0]);
await agree(false);
ok("確定で 注文", 1, mine());

console.log("\n【場面2：もう表示しない】");
await order();
ok("2回めも 出る（もう表示しない を 押していない）", true, dlgOpen());
await agree(true);
ok("もう表示しない に して 注文", 2, mine());
await order();
ok("3回めは 出ない（そのまま 注文）", [false, 3], [dlgOpen(), mine()]);

console.log("\n【場面3：しばらく 注文が 無い・来なかった】");
for (const o of OrderData.getOrdersByPerson(person)) OrderData.addStatus(o.id, OrderData.STATUS.received, { by: "弁当屋さん" }); // 受け取った（来なかった に ならない）
setNow("2026-12-28T09:00:00+09:00"); // 最後の 注文から 34日（12/26 は 土曜日で 注文できない・カード305 で 今日の分だけ に なったので 月曜に）
await order();
ok("31日 あいた → また 出る（しばらく 注文が ありませんでした）", [true, true], [dlgOpen(), /しばらく 注文が ありませんでした/.test($("notice-why").textContent)]);
await agree(true);
const last = OrderData.getOrdersByPerson(person).slice(-1)[0];
OrderData.addStatus(last.id, OrderData.STATUS.noshow, { by: "弁当屋さん" });
await order();
ok("来なかったが ついた → もう表示しない でも 出る", [true, true], [dlgOpen(), /来なかった日/.test($("notice-why").textContent)]);

console.log("\n【場面4：もどる で とじる】");
const n = mine();
click($("notice-back"));
await sleep(50);
ok("注文は ふえない・カートの そばに わけ", [n, true], [mine(), /⚠ 注意書きを 確認してから 注文してね/.test(alertText())]);

console.log("\n【場面5（カード331）：先生には 先生向けの 注意書き】");
{
  // 生徒の 窓の 中身（今のまま）
  const studentText = $("notice-dialog") ? $("notice-dialog").textContent : "";
  ok("生徒：「30日で 3回」が 出る（今のまま）", true, /30日で 3回/.test(studentText));
  OrderData.logout();
  OrderData.login({ account: "teacherT", class: "職員室", number: "", name: "先生T", role: "staff" });
  setNow("2026-12-28T09:30:00+09:00");
  await order();
  const tText = $("notice-dialog") ? $("notice-dialog").textContent : "";
  ok("先生：はじめての 注文で 窓が 出る", true, dlgOpen());
  ok("先生：「30日で 3回」は 出ない", false, /日で 3回/.test(tText));
  ok("先生：「月末に まとめて 請求」が 出る", true, /月末に まとめて 請求/.test(tText));
  const note = ($("confirm-noshow") || $("noshow-note") || { textContent: "" }).textContent;
  ok("先生：確認の 窓の 1行も 先生向け（来なかった 回数は 数えません）", true, /月末に まとめて 請求/.test(note) && !/日で3回/.test(note));
}

console.log("");
console.log("【場面6（カード375）：来なかった の 数え オフ → 生徒の 窓に「3回で 止まる」を 出さない】");
{
  OrderData.logout();
  OrderData.login({ account: "studentS", class: "2年3組", number: "5", name: "" });
  OrderData.setNoShowOn(false, "試験");
  setNow("2026-12-28T09:40:00+09:00");
  await order();
  const offText = $("notice-dialog") ? $("notice-dialog").textContent : "";
  ok("オフ：はじめての 注文で 窓が 出る", true, dlgOpen());
  ok("オフ：窓に「3回」「止まります」が 無い", [false, false], [/3回/.test(offText), /止まります/.test(offText)]);
  ok("オフ：「かならず 受け取りに 来てください」は のこる", true, /かならず 受け取りに 来てください/.test(offText));
  const note = ($("confirm-noshow") || $("noshow-note") || { textContent: "" }).textContent;
  ok("オフ：確認の 窓の 1行にも「3回」「止まり」が 無い", [false, false, true], [/3回/.test(note), /止まり/.test(note), /取り消してね/.test(note)]);
  click($("notice-back")); await sleep(50);
  OrderData.setNoShowOn(true, "試験");
  await order();
  const onText = $("notice-dialog") ? $("notice-dialog").textContent : "";
  ok("オンに もどすと 今まで どおり「30日で 3回」「止まります」", [true, true], [/30日で 3回/.test(onText), /止まります/.test(onText)]);
}

console.log(bad ? "\n× " + bad + "こ" : "\nぜんぶ ○");
process.exit(bad ? 1 : 0);

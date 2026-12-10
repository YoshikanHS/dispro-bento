// 事務室が 番号で「来なかった」を 入れる 試験（カード384・11/27 16:3x 決定）
// 使い方：node tools/事務室の来なかったの試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・jsdom の 中で 本物と 同じ mountScreen に 事務室の 画面を 出す。データは src/screens/元/data.js（架空）。時計は にせ
// ・数え（自動・止める）は オフの まま：事務室の「🚫 来なかった」→ その人の 来なかった 1回（把握）・注文は 止まらない → もどすと 0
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
const id = Object.keys(M).find((k) => M[k].shop === "bento" && M[k].price >= 500);
const DAY = "2026-11-25";
setNow(DAY + "T09:00:00+09:00");
OrderData.addOrders([{ shop: "bento", date: DAY, items: [{ id, name: M[id].name, size: "normal", price: M[id].price, qty: 1 }], totalCount: 1, totalPrice: M[id].price, orderedAt: new w.Date().toISOString() }]);
const mine = () => OrderData.getOrdersByPerson(person).find((o) => o.date === DAY);
const row = () => [...$("order-list").querySelectorAll("li")].find((li) => li.textContent.includes(person));

console.log("\n【① 13時まえ：まだ「🚫 来なかった」は 出ない】");
setNow(DAY + "T12:00:00+09:00");
await mount("office"); await sleep(50);
ok("数えは オフ", false, OrderData.getNoShowOn());
ok("13時まえは ボタンが 出ない", false, !!row().querySelector(".office-noshow-mark"));

console.log("\n【② 13時すぎ：番号を 見て「🚫 来なかった」→ 回数 1・止まらない】");
setNow(DAY + "T15:00:00+09:00");
await mount("office"); await sleep(50);
const mark = row().querySelector(".office-noshow-mark");
ok("ボタンが 出る（No." + mine().no + " の 行）", true, !!mark && row().textContent.includes("No." + mine().no));
click(mark); await sleep(50);
ok("来なかった に なる・人ごとに「🚫 来なかった 1回」", ["来なかった", true], [mine().status, /🚫 来なかった 1回/.test(row().textContent)]);
ok("注文は 止まらない（数えが オフ）", [false, 0], [OrderData.isPersonStopped(person), OrderData.getNoShowPeople().length]);
console.log("");
console.log("【カード386：生徒の 画面には 出ない（数え オフ）】");
await mount("order"); await sleep(50);
ok("注文の 画面では 来なかった に ならない・「注文したもの」にも 出ない", [false, false], [mine().status === "来なかった", /来なかった/.test(($("history-list") || { textContent: "" }).textContent)]);
await mount("office"); await sleep(50);
ok("事務室に もどると 来なかった（1回）", ["来なかった", true], [mine().status, /来なかった 1回/.test(row().textContent)]);

console.log("\n【③ まちがえたら もどす → 0】");
click(row().querySelector(".office-noshow-undo")); await sleep(50);
ok("未払い に もどる・回数の 表示が 消える", ["未払い", false], [mine().status, /来なかった [0-9]+回/.test(row().textContent)]);
ok("もう一度「🚫 来なかった」を 押せる", true, !!row().querySelector(".office-noshow-mark"));

console.log("");
console.log("【カード387：同じ No の 2つの 注文 → ボタン 1つ・押すと 2つとも・回数は 1】");
{
  const D2 = "2026-11-26";
  setNow(D2 + "T09:00:00+09:00");
  const one = { shop: "bento", date: D2, items: [{ id, name: M[id].name, size: "normal", price: M[id].price, qty: 1 }], totalCount: 1, totalPrice: M[id].price, orderedAt: new w.Date().toISOString() };
  OrderData.addOrders([one]); OrderData.addOrders([{ ...one }]);
  const two = () => OrderData.getOrdersByPerson(person).filter((o) => o.date === D2);
  ok("同じ No の 注文が 2つ", [2, true], [two().length, two()[0].no === two()[1].no]);
  setNow(D2 + "T15:00:00+09:00");
  await mount("office"); await sleep(50);
  const d = $("office-date"); d.value = D2; d.dispatchEvent(new w.Event("change")); await sleep(50);
  const marks = () => [...$("order-list").querySelectorAll(".office-noshow-mark")];
  ok("「🚫 来なかった」の ボタンは 1つ", 1, marks().length);
  click(marks()[0]); await sleep(50);
  ok("2つとも 来なかった・回数は 1（日で 数える）", [["来なかった", "来なかった"], true], [two().map((o) => o.status), /来なかった 1回/.test($("order-list").textContent)]);
  // カード391（B4）：2つの ボタンの ちがいが 字で 分かる
  const fixTxt = ($("order-list").querySelector(".office-noshow-fix") || {}).textContent || "";
  const undoTxt = ($("order-list").querySelector(".office-noshow-undo") || {}).textContent || "";
  ok("「受け取り済に」と「まだ 受け取っていない に もどす」と 書いてある", [true, true], [/受け取り済に/.test(fixTxt), /まだ 受け取っていない に もどす/.test(undoTxt)]);
  ok("「↩ もどす」も 1つ", 1, $("order-list").querySelectorAll(".office-noshow-undo").length);
  click($("order-list").querySelector(".office-noshow-undo")); await sleep(50);
  ok("もどすと 2つとも 未払い", ["未払い", "未払い"], two().map((o) => o.status));

  console.log("");
  console.log("【カード395（A1）：同じ No の「✓ 来て 受け取っていた」→ ボタン 1つ・押すと 2つとも・来なかった 0回・もどせる】");
  click(marks()[0]); await sleep(50);
  const fixes = () => [...$("order-list").querySelectorAll(".office-noshow-fix")];
  ok("「✓ 来て 受け取っていた」は 1つ・id も 1つ", [1, 1], [fixes().length, $("order-list").querySelectorAll("#office-noshow-fix-" + two()[0].no).length]);
  click(fixes()[0]); await sleep(50);
  ok("2つとも 受け取り済", ["受け取り済", "受け取り済"], two().map((o) => o.status));
  ok("「🚫 来なかった 〇回」が 消える（0回）", false, /来なかった [0-9]+回/.test($("order-list").textContent));
  const backs = () => [...$("order-list").querySelectorAll(".office-fix-undo")];
  ok("「↩ まちがえた（来なかった に もどす）」が 1つ", 1, backs().length);
  click(backs()[0]); await sleep(50);
  ok("もどすと 2つとも 来なかった・回数 1", [["来なかった", "来なかった"], true], [two().map((o) => o.status), /来なかった 1回/.test($("order-list").textContent)]);
  ok("もう一度「✓ 来て 受け取っていた」を 押せる", 1, fixes().length);
  click(fixes()[0]); await sleep(50);
  ok("もう一度 押すと 2つとも 受け取り済", ["受け取り済", "受け取り済"], two().map((o) => o.status));
}

console.log(bad ? "\n× " + bad + "こ" : "\nぜんぶ ○");
process.exit(bad ? 1 : 0);

// 🧪 練習モードの 試験（カード351・352）
// 使い方：node tools/練習モードの試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・事務室で オン → 17:00 に 注文の画面で 練習の注文 → 事務室に 🧪 付きで 出る・FAX の 食数は 変わらない・ぜんぶ消す・オフで もどる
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
const fax = () => total(doc());
const before = fax();

console.log("\n【① 事務室：🧪 練習モードの オン／オフ（止めるボタンとは 別）】");
ok("はじめは オフ・帯なし・練習の箱なし", ["false", true, true], [$("office-practice").getAttribute("aria-pressed"), $("office-practice-band").hidden, $("practice-box").hidden]);
setNow(DAY + "T09:05:00+09:00"); // 9:00 の ふつうの 注文の あとに オン
click($("office-practice")); await sleep(30);
ok("押すと オン・帯が 出る・練習の箱が 出る（0件）", ["true", false, false, "0件"], [$("office-practice").getAttribute("aria-pressed"), $("office-practice-band").hidden, $("practice-box").hidden, $("practice-count").textContent]);
ok("「止める」は 押されていない（別の ボタン）", "false", $("office-stop").getAttribute("aria-pressed"));

// カード363（11/26 18:0x 先生の 決定）：練習モードは「注文の 時間の 制限を なくす」だけ。ほかは ぜんぶ 本番と 同じ
console.log("\n【② 17:00（しめ切りの あと）でも 注文できる・ふつうの 注文と 同じに 入る】");
setNow(DAY + "T17:00:00+09:00");
await mount("order"); await sleep(50);
ok("注文の画面に「🧪 練習中」の帯・止まっている帯は 出ない", [false, false], [!!$("practice-band") && $("practice-band").hidden, !!$("order-closed") && !$("order-closed").hidden]);
const p = mk("1年1組", 3, "chickennanban", 2); p.orderedAt = new w.Date().toISOString();
ok("17:00 に 注文できる", true, !!OrderData.addOrders([p]));
const pO = OrderData.getOrdersByDate(DAY).find((o) => o.person === "1年1組 3番");
ok("ふつうの 注文と 同じ（3件・o- の 番号・控えの番号 3）", [3, true, 3], [OrderData.getOrdersByDate(DAY).length, !!pO && /^o-/.test(pO.id), pO && pO.no]);

console.log("\n【③ 事務室：練習の箱に 🧪・本物の 一覧と FAX にも 入る】");
await mount("office"); await sleep(50);
ok("練習の箱に 1件・🧪 練習 の札", ["1件", 1, "🧪 練習"], [$("practice-count").textContent, $("practice-list").querySelectorAll("li[data-practice]").length, ($("practice-list").querySelector(".practice-tag") || {}).textContent]);
ok("本物の 一覧（人ごと）にも 入る", true, /1年1組 3番/.test($("order-list").textContent));
ok("📠 今日の FAX の 食数も ふえる（" + (before + 2) + "）", before + 2, fax());

console.log("\n【④ ぜんぶ消す（2回押し）＝ 練習中の 注文を 取り消しに する】");
const stOf = () => OrderData.getOrdersByDate(DAY).find((o) => o.id === pO.id).status;
click($("office-practice-clear")); await sleep(20);
ok("1回目は「もう一度 押すと 消します」・まだ 取り消して いない", ["もう一度 押すと 消します", true], [$("office-practice-clear").textContent, stOf() !== OrderData.STATUS.canceled]);
setNow(DAY + "T17:00:01+09:00");
click($("office-practice-clear")); await sleep(30);
ok("2回目で 練習の 注文は 取り消し・ほかの 2件は そのまま・FAX は もとに（" + before + "）", [OrderData.STATUS.canceled, 2, before], [stOf(), OrderData.getOrdersByDate(DAY).filter((o) => o.status !== OrderData.STATUS.canceled).length, fax()]);
ok("カード367：ぜんぶ消す の すぐ あとに「0件」", "0件", $("practice-count").textContent);
// カード370：練習の 注文の しるし・キャンセル表に 出さない・事務室の 帯の 文
{
  ok("カード370：練習中の 注文（isPracticeOrder）・ほかの 注文は ちがう", [true, false], [OrderData.isPracticeOrder(pO), OrderData.isPracticeOrder(OrderData.getOrdersByDate(DAY).find((o) => o.id !== pO.id))]);
  const sel = $("print-kind");
  sel.value = "cancel"; sel.dispatchEvent(new w.Event("change", { bubbles: true })); await sleep(30);
  const cd = new w.DOMParser().parseFromString($("print-frame").printHtml || "", "text/html");
  ok("カード370：ぜんぶ消す で 取り消した 練習の 注文は キャンセル表に 出ない", true, /取り消しは ありません/.test(cd.body.textContent));
  ok("カード370：事務室の 帯は「注文は 本当に 入ります」（「入りません」は 書かない）", [true, false], [/注文は 本当に 入ります/.test($("office-practice-band").textContent), /入りません/.test($("office-practice-band").textContent)]);
}

console.log("\n【⑤ オフに すると 注文の画面は いつもの しめ切り】");
click($("office-practice")); await sleep(30);
ok("オフ・帯なし", ["false", true], [$("office-practice").getAttribute("aria-pressed"), $("office-practice-band").hidden]);
await mount("order"); await sleep(50);
ok("練習の帯は かくれ・止まっている帯が 出る", [true, false], [!$("practice-band") || $("practice-band").hidden, !$("order-closed") || $("order-closed").hidden]);

console.log("\n【⑥ カード370：オンの まま 切り忘れても 日付が かわると 自動で オフ】");
setNow(DAY + "T17:30:00+09:00");
await mount("office"); await sleep(30);
click($("office-practice")); await sleep(30);
ok("17:30 に もう一度 オン", true, OrderData.getPractice());
setNow("2026-11-25T08:30:00+09:00"); // 次の日
ok("次の日は 自動で オフ（次の日の 注文は 練習に ならない）", false, OrderData.getPractice());
const q2 = { shop: "bento", date: "2026-11-25", items: [{ id: "chickennanban", name: M.chickennanban.name, size: "normal", price: M.chickennanban.price, qty: 1 }], totalCount: 1, totalPrice: M.chickennanban.price, orderedAt: new w.Date().toISOString(), person: "1年1組 5番", personClass: "1年1組", personNumber: "5", personName: "", buyer: "" };
OrderData.addOrders([q2]);
ok("次の日の 注文は 練習の 注文に 数えない", 0, OrderData.getPracticeOrders("2026-11-25").length);

console.log("\n【カード382：練習中の 注文は しめ切り（10:45）の あとでも 自分で 取り消せる】");
{
  setNow(DAY + "T17:20:00+09:00");
  if (!OrderData.getPractice()) OrderData.setPractice(true, "試験");
  OrderData.logout && OrderData.logout();
  OrderData.login({ account: "s1", class: "1年1組", number: "1", name: "" }); // 9:00 に ふつうの 注文（練習で ない）が ある 人
  const pr = mk("1年1組", 1, "toriten", 1); pr.orderedAt = new w.Date().toISOString();
  OrderData.addOrders([pr]); // 17:20 の 練習の 注文
  await mount("order"); await sleep(50);
  const mine = OrderData.getOrdersByPerson(OrderData.getUser()).filter((o) => o.date === DAY && o.status !== OrderData.STATUS.canceled);
  const practice = mine.filter((o) => OrderData.isPracticeOrder(o)).length;
  const btns = sh().querySelectorAll(".history-cancel").length;
  ok("その日の 注文 2つ（ふつう 1・練習 1）", [2, 1], [mine.length, practice]);
  ok("「取り消す」は 練習の 1つだけ（ふつうの 注文は 10:45 すぎで 出ない）", 1, btns);
}

console.log("");
console.log("【カード389：練習の 注文は 本当の 注文と 同じ No に しない】");
{
  // 1年1組 1番：9:00 の 本当の 注文（No.1）と 17:20 の 練習の 注文（上の 382 の 場面）
  const mineD = OrderData.getOrdersByPerson("1年1組 1番").filter((o) => o.date === DAY);
  const real = mineD.find((o) => !OrderData.isPracticeOrder(o));
  const prac = mineD.filter((o) => OrderData.isPracticeOrder(o));
  ok("本当の 注文と 練習の 注文は 別の No", true, !!real && prac.length > 0 && prac.every((p) => p.no !== real.no));
  const p2 = mk("1年1組", 1, "toriten", 1); p2.orderedAt = new w.Date().toISOString();
  OrderData.addOrders([p2]); // もう1つ 練習
  const prac2 = OrderData.getOrdersByPerson("1年1組 1番").filter((o) => o.date === DAY && OrderData.isPracticeOrder(o));
  ok("練習 どうしは 同じ No", 1, new Set(prac2.map((o) => o.no)).size);
}

console.log(bad ? "\n× " + bad + "こ" : "\nぜんぶ ○");
process.exit(bad ? 1 : 0);

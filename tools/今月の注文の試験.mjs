// 「🧾 今月の注文」の 試験（カード268・11/23 先生「受け取らなかった・お金を払わなかったものは 注文してないので 入れる必要はない」）
// 使い方：node tools/今月の注文の試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・jsdom の 中で 本物と 同じ mountScreen に 注文の画面を 出す。データは src/screens/元/data.js（架空）
// ・来なかった分は 一覧・合計（回数・金額）に 入らない／下に「⚠ 来なかった 〇回（日付 品）」・金額は 出さない
// ・合計は 受け取った分＋これから 受け取る分（事務室の 売り上げ〔受け取り済〕と 同じ 数え方）
// ・来なかったを「受け取っていた」に 直すと 合計に もどり、⚠ は 消える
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
// 画面の JS が つかう ブラウザの 道具（jsdom に 無いもの）
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; };
w.HTMLElement.prototype.scrollIntoView = function () {};
w.matchMedia = w.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
w.print = () => {};
// データ（架空）：元の メニュー.js と data.js を この 窓の中で 動かす
// 1つの まとまりで 動かす（メニュー.js の const MENU_DATA を data.js が 見る）
w.eval(fs.readFileSync(path.join(ROOT, "src/screens/元/データ/メニュー.js"), "utf8") + "\n;" + fs.readFileSync(path.join(ROOT, "src/screens/元/data.js"), "utf8") + "\n;window.OrderData = OrderData;");
const OrderData = w.OrderData;

// mountScreen を この 窓の中で 動かす（document・window は この窓の もの）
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
const pad = (n) => String(n).padStart(2, "0");
const now = new Date();
const ym = now.getFullYear() + "-" + pad(now.getMonth() + 1);
// 今月の 過ぎた日（1日・2日）と 今月の 先の日（28日）。月の はじめ（1〜2日）・終わり（28日より後）に 動かすと 日が そろわないので とばす
if (now.getDate() <= 2 || now.getDate() >= 28) { console.log("（今日が 月の はじめ・終わりなので とばします）"); process.exit(0); }
const [past1, past2, later] = [ym + "-01", ym + "-02", ym + "-28"];
const M = {};
OrderData.getMenu().forEach((m) => { M[m.id] = m; });
OrderData.login({ account: "test", class: "1年1組", number: "3", name: "" });
const person = OrderData.getUser();
const mk = (date, id) => ({ shop: "bento", date, items: [{ id, name: M[id].name, size: "normal", price: M[id].price, qty: 1 }], totalCount: 1, totalPrice: M[id].price, orderedAt: new Date().toISOString(), person, personClass: "1年1組", personNumber: "3", personName: "", buyer: "" });
OrderData.addOrders([mk(past1, "chickennanban"), mk(past2, "tonkatsu"), mk(later, "yakinikudon")]);
const byDate = (d) => OrderData.getOrders().find((o) => o.date === d);
// カード386（11/28）から：「🚫 来なかった の 数え」が オフの 間は、事務室が 入れた「来なかった」を 生徒の 画面に 出さない。
// この試験は 数えが オンの ときの 今月の注文を 見るので、先に オンにする（12/9 この試験が 古いままで × になっていたのを 直した）
OrderData.setNoShowOn(true, "試験");
OrderData.addStatus(byDate(past1).id, OrderData.STATUS.noshow);
OrderData.addStatus(byDate(past2).id, OrderData.STATUS.received);
const yen = (n) => n.toLocaleString("ja-JP") + "円";
const read = () => ({
  rows: [...sh().querySelectorAll("#receipt-month-list li")].map((li) => li.textContent),
  sum: (sh().getElementById("receipt-month") || {}).textContent,
  note: sh().getElementById("receipt-noshow") && !sh().getElementById("receipt-noshow").hidden ? sh().getElementById("receipt-noshow").textContent : "",
});
const d1 = Number(past1.slice(8)), mo = now.getMonth() + 1;

console.log("\n【場面1：来なかった分は 合計に 入らず、下に ⚠】");
await mount("order");
let r = read();
ok("一覧は 2回（受け取った分・これから）", 2, r.rows.length);
ok("来なかった日は 一覧に 無い", false, r.rows.some((t) => t.startsWith(mo + "/" + d1 + "（")));
ok("合計：2回・" + yen(M.tonkatsu.price + M.yakinikudon.price), "合計（2回）" + yen(M.tonkatsu.price + M.yakinikudon.price), r.sum);
ok("⚠ 来なかった 1回（日付 品・金額なし）", "⚠ 来なかった 1回（" + mo + "/" + d1 + " " + M.chickennanban.name + "）", r.note);
// 事務室の 売り上げと 同じ 数え方：過ぎた日は 受け取り済だけ
const officeWay = OrderData.getOrders().filter((o) => o.person === person && o.date.slice(0, 7) === ym && (o.status === OrderData.STATUS.received || (o.date > now.toISOString().slice(0, 10) && o.status !== OrderData.STATUS.canceled && o.status !== OrderData.STATUS.noshow))).reduce((s, o) => s + o.totalPrice, 0);
ok("事務室の 売り上げ（受け取り済）＋これから と 同じ 金額", yen(officeWay), r.sum.replace(/^合計（\d+回）/, ""));

console.log("\n【場面2：「受け取っていた」に 直すと 合計に もどる】");
OrderData.addStatus(byDate(past1).id, OrderData.STATUS.received, { fix: true });
await mount("order");
r = read();
ok("合計：3回", "合計（3回）" + yen(M.chickennanban.price + M.tonkatsu.price + M.yakinikudon.price), r.sum);
ok("⚠ は 出ない", "", r.note);

console.log("\n" + (bad === 0 ? "ぜんぶ ○" : bad + "件 ×"));
process.exit(bad === 0 ? 0 : 1);

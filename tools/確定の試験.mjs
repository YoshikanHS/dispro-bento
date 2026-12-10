// 「確定」の帯の 試験（カード275）
// 使い方：node tools/確定の試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・jsdom の 中で 本物と 同じ mountScreen に 事務室・弁当屋さんを 出す。データは src/screens/元/data.js（架空）。時計は にせ（11/24 10:00 → 10:46 → 10:52）
// ・場面1：10:00 は「⏳ 受付中：あと 45分・今 3個」
// ・場面2：10:46 は「✅ 確定（10:45）合計 3個：小 0・普 2・大 1」・事務室に「⚠ 弁当屋さんが まだ 確認していません」
// ・場面3：10:52 に 取り消す → 赤い「⚠ 確定のあと 1件 変わりました（10:52 No.〇 取り消し）」→「見ました」で 消える・記録が のこる
// ・場面4：弁当屋さんで「確認しました」→ 事務室に「✓ 弁当屋さん 確認済み（10:5x）」
// ・場面5：開いたまま 新しい注文（代わりの注文）が 入ると「🆕 新しい注文 1件」・確定のあとの 変更にも 数える
// ・場面6（カード321）：量の無い品（焼おにぎり）も 普通に 数えて 小＋普＋大＝合計・事務室で 取り消すと 開きなおさずに 帯が へる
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
// にせの 時計（画面の JS も data.js も この窓の Date を 使う）
let NOW = new Date(2026, 10, 24, 10, 0, 0).getTime();
const RealDate = w.Date;
class FakeDate extends RealDate { constructor(...a) { if (a.length === 0) super(NOW); else super(...a); } static now() { return NOW; } }
w.Date = FakeDate;
w.eval("Date = window.Date;");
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
const txt = (id) => { const e = sh().getElementById(id); return e && !e.hidden ? e.textContent : ""; };
const at = (h, m) => { NOW = new Date(2026, 10, 24, h, m, 0).getTime(); };
const M = {};
OrderData.getMenu().forEach((m) => { M[m.id] = m; });
const mk = (person, id, size, extra) => ({ shop: "bento", date: "2026-11-24", items: [{ id, name: M[id].name, size, price: M[id].price, qty: 1 }], totalCount: 1, totalPrice: M[id].price, orderedAt: new w.Date().toISOString(), person, personClass: person.split(" ")[0], personNumber: person.split(" ")[1].replace("番", ""), personName: "", buyer: "", ...(extra || {}) });

console.log("\n【場面1：しめ切りの前は 受付中】");
at(9, 0);
OrderData.addOrders([mk("1年1組 1番", "chickennanban", "normal"), mk("1年1組 2番", "chickennanban", "normal"), mk("1年1組 3番", "tonkatsu", "large")]);
at(10, 0);
await mount("office");
ok("受付中：あと 45分・今 3個", "⏳ 11/24（火） 受付中：あと 45分・今 3個（まだ ふえます）", txt("kakutei-main"));
ok("カード350：事務室の 帯は 確定の 前から「今日の FAX：まだ 印刷していません」", "📠 今日の FAX：まだ 印刷していません", txt("kakutei-shop"));

console.log("\n【場面2：10:45 を すぎると 確定】");
at(10, 46);
await mount("office");
ok("確定 合計 3個・量ごと", "✅ 11/24（火） 確定（10:45）合計 3個：小 0・普 2・大 1", txt("kakutei-main"));
ok("品ごと", true, /チキン南蛮弁当 ×2/.test(txt("kakutei-items")) && /大盛り ×1/.test(txt("kakutei-items")));
ok("カード350：事務室に「弁当屋さんが まだ 確認していません」は 出さない（今日の FAX の ようす）", [false, true], [/弁当屋さんが まだ/.test(txt("kakutei-shop")), /^📠 今日の FAX：/.test(txt("kakutei-shop"))]);
ok("最終更新が 出る", true, /^最終更新 \d+:\d\d:\d\d（自動・30秒ごと）/.test(txt("kakutei-updated")));

console.log("\n【場面3：確定の あとの 取り消しは 赤で →「見ました」で 消える】");
at(10, 52);
const one = OrderData.getOrdersByDate("2026-11-24")[0];
OrderData.addStatus(one.id, OrderData.STATUS.canceled, { by: "事務室" });
w.dispatchEvent(new w.StorageEvent("storage", { key: "bento-orders" }));
ok("赤い お知らせ", true, /^⚠ 確定のあと 1件 変わりました（10:52 .*取り消し）見ました$/.test(txt("kakutei-change")));
ok("合計は 2個に", true, /合計 2個/.test(txt("kakutei-main")));
ok("取り消しの 知らせに 品と 量（カード329）「No.〇 品 量×1 取り消し」", true, (() => { const l = one.items[0]; const s = OrderData.SIZE_NAMES[l.size] ? " " + OrderData.SIZE_NAMES[l.size] : ""; return txt("kakutei-change").includes(l.name + s + "×1 取り消し"); })());
sh().getElementById("kakutei-seen").click();
ok("見ました → 消える", "", txt("kakutei-change"));
ok("だれが いつ 見たかの 記録", [["見ました", "事務室"]], OrderData.getDayLog("2026-11-24").filter((r) => r.orderId === "day:2026-11-24").map((r) => [r.status, r.by]));
await mount("office");
ok("開きなおしても 出ない", "", txt("kakutei-change"));

console.log("\n【場面4：弁当屋さんの「確認しました」→ 事務室に ✓】");
at(10, 55);
await mount("shop");
ok("弁当屋さんにも 確定", true, /^✅ 11\/24（火） 確定（10:45）合計 2個/.test(txt("kakutei-main")));
ok("弁当屋さんにも 赤い お知らせ（弁当屋さんは まだ 見ていない）", true, /確定のあと 1件/.test(txt("kakutei-change")));
sh().getElementById("kakutei-shop-ok").click();
ok("弁当屋さん：確認済み", "✓ 弁当屋さん 確認済み（10:55）", txt("kakutei-shop"));
await mount("office");
// カード350：事務室は 弁当屋さんの 確認では なく 今日の FAX の ようす。印刷すると「10:55 に 印刷・そのあと 変わっていません」
const fp = sh().getElementById("fax-frame"); if (fp && fp.contentWindow) fp.contentWindow.print = () => {}; w.print = () => {};
sh().getElementById("fax-print").click();
await wait(30);
ok("事務室：今日の FAX を 印刷すると 帯も「10:55 に 印刷・そのあと 変わっていません」", "📠 今日の FAX：10:55 に 印刷・そのあと 変わっていません", txt("kakutei-shop"));

console.log("\n【場面5：開いたまま 新しい注文が 入ると 光る】");
at(11, 0);
OrderData.addOrders([mk("1年2組 4番", "chickennanban", "small", { enteredBy: "事務室" })]);
w.dispatchEvent(new w.StorageEvent("storage", { key: "bento-orders" }));
ok("🆕 新しい注文 1件", true, /^🆕 新しい注文 1件/.test(txt("kakutei-new")));
ok("確定の あとの 変更にも 数える（事務室は 10:52 の 取り消しを 見たので 1件）", true, /^⚠ 確定のあと 1件 変わりました（11:00 .*代わりの注文）見ました$/.test(txt("kakutei-change")));
ok("合計 3個・小 1", true, /合計 3個：小 1・普 1・大 1/.test(txt("kakutei-main")));

console.log("\n【場面6（カード321）：量の無い品も「普通」に 数える・取り消すと すぐ 帯が へる】");
{
  OrderData.addOrders([{ ...mk("1年4組 2番", "yakionigiri", undefined), items: [{ id: "yakionigiri", name: M.yakionigiri.name, price: M.yakionigiri.price, qty: 2 }], totalCount: 2, totalPrice: M.yakionigiri.price * 2 }]);
  await mount("office");
  await wait(30);
  const m6 = txt("kakutei-main").match(/合計 (\d+)個：小 (\d+)・普 (\d+)・大 (\d+)/);
  ok("小＋普＋大 ＝ 合計（焼おにぎり 2 は 普通に）", true, !!m6 && Number(m6[1]) === Number(m6[2]) + Number(m6[3]) + Number(m6[4]));
  ok("合計 5個：小 1・普 3・大 1", true, /合計 5個：小 1・普 3・大 1/.test(txt("kakutei-main")));
  // カード347：事務室は 取り消さない → 生徒が 自分の 画面で 取り消した（ほかの 画面の 変更は storage の 知らせで くる）
  const live6 = OrderData.getOrdersByDate("2026-11-24").find((o) => o.status !== OrderData.STATUS.canceled);
  ok("取り消す 注文が ある", true, !!live6);
  OrderData.addStatus(live6.id, OrderData.STATUS.canceled);
  w.dispatchEvent(new w.StorageEvent("storage", { key: "bento-orders" }));
  await wait(30);
  const m6b = txt("kakutei-main").match(/合計 (\d+)個/);
  ok("取り消すと すぐ 帯の 合計が へる（開きなおさない）", true, !!m6b && Number(m6b[1]) < 5);
  // カード350：10:55 に FAX を 印刷した あと 注文が ふえて・取り消しも あった → 帯に「そのあと 〇件 変わりました（もう一度 印刷）」
  ok("カード350：帯に「10:55 に 印刷・そのあと 〇件 変わりました（もう一度 印刷）」", true, /^📠 今日の FAX：10:55 に 印刷・そのあと \d+件 変わりました（もう一度 印刷）$/.test(txt("kakutei-shop")));
}

console.log("\n" + (bad === 0 ? "ぜんぶ ○" : bad + "件 ×"));
process.exit(bad === 0 ? 0 : 1);

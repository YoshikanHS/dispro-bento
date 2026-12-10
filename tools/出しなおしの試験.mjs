// 画面を 出しなおしても ボタンが 動くかの 試験（カード264・11/23 Teams の中だけ 📅・🔍・⚙️ が 開かなかった）
// 使い方：node tools/出しなおしの試験.mjs   （bento-order のフォルダで・npm run build の あと〔src/screens/generated が 要る〕）
// ・jsdom の 中で 本物と 同じ mountScreen（Shadow DOM）に 画面を 出す。データは src/screens/元/data.js（ブラウザの保存・架空）
// ・Teams と 同じ形：おぼえた答えで 1回 出したあと、読みなおして 同じ場所に もう一度 出す（256番）
// ・場面1：注文の画面を 2回・5回 出しなおしても 📅・🔍・⚙️ が 開く（前は 前の画面の「外を押したら閉じる」が すぐ 閉じた）
// ・場面2：事務室を 2回 出して「直す（受け取っていた）」→ 受け取り済に 変わる
// ・場面3：事務室で 書きこめなかった お知らせ → いちばん上に 出る
// ・場面4：前の画面の できごと（storage など）は 外れている（前の画面の 関数は 動かない）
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
const panels = () => {
  const out = {};
  for (const [b, p] of [["date-chip", "date-pop"], ["search-toggle", "search-box"], ["dev-toggle", "dev-panel"]]) {
    sh().getElementById(b).click();
    out[b] = !sh().getElementById(p).hidden;
    sh().getElementById(b).click();
  }
  return out;
};
// カード305：注文は 今日の分だけ なので 📅 は 日付の 窓を 開かない（押すと「今日の分だけ」）。🔍・⚙️ は 開く
const ALL_OPEN = { "date-chip": false, "search-toggle": true, "dev-toggle": true };

console.log("\n【場面1：注文の画面を 出しなおしても 📅・🔍・⚙️ が 開く】");
await mount("order");
ok("1回目", ALL_OPEN, panels());
await mount("order");
ok("2回目（おぼえた答えの あと 読みなおし）", ALL_OPEN, panels());
for (let i = 0; i < 3; i++) await mount("order");
ok("5回目", ALL_OPEN, panels());

console.log("\n【場面2：事務室を 出しなおしても「直す（受け取っていた）」が 効く】");
{
  const M = {};
  OrderData.getMenu().forEach((m) => { M[m.id] = m; });
  OrderData.addOrders([{ shop: "bento", date: "2026-11-20", items: [{ id: "katsudon", name: M.katsudon.name, size: "normal", price: M.katsudon.price, qty: 1 }], totalCount: 1, totalPrice: M.katsudon.price, orderedAt: new Date().toISOString(), person: "1年1組 3番", personClass: "1年1組", personNumber: "3", personName: "", buyer: "" }]);
  const o = OrderData.getOrders().find((x) => x.date === "2026-11-20");
  OrderData.addStatus(o.id, OrderData.STATUS.noshow);
  await mount("office");
  await mount("office");
  const d = sh().getElementById("office-date");
  d.value = "2026-11-20";
  d.dispatchEvent(new w.Event("change"));
  const fix = sh().querySelector(".office-noshow-fix");
  ok("「直す」が ある", true, !!fix);
  if (fix) fix.click();
  await wait(50);
  ok("受け取り済に 変わる（画面にも データにも）", ["受け取り済", "受け取り済"], [sh().querySelector("#order-list li") && sh().querySelector("#order-list li").dataset.status, OrderData.getOrders().find((x) => x.id === o.id).status]);
}

console.log("\n【場面3：事務室で 書きこめなかった お知らせが いちばん上に 出る】");
OrderData.onNotice && OrderData.onNotice("⚠ 送れなかったものが あります（状態の記録・403）。事務室に 伝えてください", "failed");
ok("お知らせの 帯", "⚠ 送れなかったものが あります（状態の記録・403）。事務室に 伝えてください", (sh().getElementById("bento-notice") || {}).textContent || "");

console.log("\n【場面4：前の画面の できごとは 外れている】");
{
  // 前の画面（事務室）の storage の できごとが のこっていると、前の 関数が 動く。今の画面（注文）だけが 動くことを 見る
  await mount("order");
  let threw = 0;
  const onErr = () => { threw += 1; };
  w.addEventListener("error", onErr);
  w.dispatchEvent(new w.StorageEvent("storage", { key: "bento-orders" }));
  w.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
  await wait(50);
  w.removeEventListener("error", onErr);
  ok("前の画面の できごとで エラーが 出ない", 0, threw);
  ok("注文の画面の 📅・🔍・⚙️ は 開く", ALL_OPEN, panels());
}

console.log("\n" + (bad === 0 ? "ぜんぶ ○" : bad + "件 ×"));
process.exit(bad === 0 ? 0 : 1);

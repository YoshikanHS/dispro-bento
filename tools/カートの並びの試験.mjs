// カートの並びの 試験（カード292・11/24 生徒「いちばん上を大盛りにすると下に行く。気持ち悪い」）
// 使い方：node tools/カートの並びの試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・jsdom の 中で 本物と 同じ mountScreen に 注文の画面を 出す。データは src/screens/元/data.js（架空）
// ・場面1：量を選べる品を 3つ（小盛り）入れ、1つめ・2つめ・3つめを 順に 大盛りに → 並びは 入れた順のまま
// ・場面2：1つめを 大→普→小 と 何回 かえても 動かない。数（−）を かえても 動かない
// ・場面3：同じ品の 2行（小・大）で、下の行を 上の行と 同じ量に → 上の行に まとまる（場所は 上の行のまま）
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
OrderData.addOrders([{ shop: "bento", date: "2026-11-20", items: [{ id: "tonkatsu", name: M.tonkatsu.name, size: "large", price: M.tonkatsu.price, qty: 1 }], totalCount: 1, totalPrice: M.tonkatsu.price, orderedAt: "2026-11-19T00:00:00.000Z", person, personClass: "1年1組", personNumber: "3", personName: "", buyer: "" }]);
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

// 量を選べる お弁当を 3つ（画面に ある品から）
const sized = OrderData.getMenu().filter((m) => m.shop !== "pan" && m.category !== "side").map((m) => m.id);
const [a, b, c] = sized;
OrderData.saveCart({ [a + "|small"]: 1, [b + "|small"]: 1, [c + "|small"]: 1 });
await mount("order");
const order = () => [...sh().querySelectorAll("#cart-list > li[data-item]")].map((li) => li.dataset.item);
const rowOf = (i) => sh().querySelectorAll("#cart-list > li[data-item]")[i];
const setSize = async (i, s) => { click(rowOf(i).querySelector('.cart-size-btn[data-size="' + s + '"]')); await sleep(50); };

console.log("\n【場面1：1つめ・2つめ・3つめを 順に 大盛り】");
ok("はじめの並び", [a, b, c], order());
for (let i = 0; i < 3; i++) {
  await setSize(i, "large");
  ok((i + 1) + "つめを 大盛り → 並びは そのまま", [a, b, c], order());
}
ok("3つとも 大盛り", ["large", "large", "large"], cart().map((x) => x.split(":")[1].split(" ")[0]));

console.log("\n【場面2：何回 かえても・数を かえても 動かない】");
for (const s of ["normal", "small", "large", "small"]) {
  await setSize(0, s);
  ok("1つめを " + s + " → そのまま", [a, b, c], order());
}
await setSize(1, "normal");
ok("2つめを 普通 → そのまま", [a, b, c], order());
const minus = rowOf(0).querySelector(".cart-minus");
if (minus) { click(minus); await sleep(50); ok("1つめを −（0 で 消える）→ のこりは 入れた順", [b, c], order()); }

console.log("\n【場面3：同じ品の 2行を まとめる】");
OrderData.saveCart({ [a + "|small"]: 1, [b + "|normal"]: 1, [a + "|large"]: 1 });

await mount("order");
ok("はじめ", [a + ":small x1", b + ":normal x1", a + ":large x1"], cart());
await setSize(2, "small");
ok("下の 大盛りを 小盛りに → 上の行に まとまる", [a + ":small x2", b + ":normal x1"], cart());

console.log(bad ? "\n× " + bad + "こ" : "\n○ ぜんぶ");
process.exit(bad ? 1 : 0);

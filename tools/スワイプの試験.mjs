// カード全体の スワイプの 試験（カード289・指に 吸いつくように）
// 使い方：node tools/スワイプの試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・jsdom の 中で 本物と 同じ mountScreen に 注文の画面を 出し、指（pointerType touch）の 動きを 時間つきで 作る
// ・場面1：ゆっくり 遠くまで（100px を 0.6秒）→ 大盛り 1
// ・場面2：さっと 短く はらう（30px を 0.04秒）→ 大盛り 1／左へ さっと → 小盛り 1
// ・場面3：ゆっくり 短く（40px を 0.5秒）→ 入らない・バネで もどる
// ・場面4：しきいを こえてから 逆に さっと もどす → 入らない
// ・場面5：動いている とちゅう：縦にも 少し ついてきて かたむく・しきいの 手前は ゴム（1:1 より 小さく）・こえたら カチッと 札が 光る
// ・場面6：はじめに 縦 → スクロール（入らない）／マウス → 動かない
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
if (!fs.existsSync(path.join(ROOT, "src/screens/generated/order.ts"))) { console.error("先に npm run build"); process.exit(1); }

const dom = new JSDOM('<!doctype html><html><body><div id="host"></div></body></html>', { url: "https://fake.example/sites/test/SitePages/a.aspx", runScripts: "outside-only", pretendToBeVisual: true });
const w = dom.window;
// カード327：しめ切りの あとは カートに 入らないので、時計は にせ（11/24 火 9:00。ほんとうの 時刻だと 10:45 の あと・土日に × に なる）
const RealDate = w.Date;
const NOW = new RealDate("2026-11-24T09:00:00+09:00").getTime();
w.Date = class FakeDate extends RealDate { constructor(...a) { if (a.length === 0) super(NOW); else super(...a); } static now() { return NOW; } };
// カード385：スワイプの 速さは app.js が performance.now() で はかる。ほんとうの 時計だと 待ち時間（sleep）の ゆれで「さっと（0.04秒）」が
// 遅く 見えて ときどき × に なっていた → にせの 時計（PERF）に して、指を 動かす たびに 決まった 分だけ 進める（何回 動かしても 同じ 結果）
let PERF = 1000;
Object.defineProperty(w.performance, "now", { value: () => PERF, configurable: true });
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; };
w.HTMLElement.prototype.scrollIntoView = function () {};
const ANIMS = [];
w.HTMLElement.prototype.animate = function (frames, opt) { ANIMS.push({ el: this, frames, opt }); const a = { cancel() {}, onfinish: null }; setTimeout(() => a.onfinish && a.onfinish(), (opt && opt.duration) || 0); return a; };
w.HTMLElement.prototype.setPointerCapture = function () {};
w.matchMedia = w.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
w.print = () => {};
// 音（カチッ）を 数える にせの AudioContext
let OSC = 0;
const param = () => ({ value: 0, setValueAtTime() { return this; }, exponentialRampToValueAtTime() { return this; }, linearRampToValueAtTime() { return this; }, cancelScheduledValues() { return this; } });
const node = () => ({ connect(t) { return t || this; }, start() {}, stop() {} });
w.AudioContext = class { constructor() { this.currentTime = 0; this.sampleRate = 44100; this.state = "running"; this.destination = node(); } resume() {} createOscillator() { OSC += 1; const o = node(); o.frequency = param(); return o; } createGain() { const g = node(); g.gain = param(); return g; } createBiquadFilter() { const b = node(); b.Q = {}; b.frequency = param(); return b; } createBuffer(c, n) { return { length: n, getChannelData: () => new Float32Array(n) }; } createBufferSource() { return node(); } };

w.eval(fs.readFileSync(path.join(ROOT, "src/screens/元/データ/メニュー.js"), "utf8") + "\n;" + fs.readFileSync(path.join(ROOT, "src/screens/元/data.js"), "utf8") + "\n;window.OrderData = OrderData;");
const OrderData = w.OrderData;
const mods = {};
const load = (file, deps) => { const module = { exports: {} }; const fn = new w.Function("exports", "require", "module", tr(file)); fn(module.exports, (n) => deps(n), module); return module.exports; };
mods["./generated/order"] = load("src/screens/generated/order.ts", () => ({}));
const ms = load("src/screens/mountScreen.ts", (n) => mods[n] || {});
const host = w.document.getElementById("host");
const C = { NOSHOW_DAYS: 30, NOSHOW_LIMIT: 3, PICKUP_DEADLINE: "13:00", POINT_USE: 20, POINT_MIN_YEN: 400, IN_PART: true };
const sleep = (t) => new Promise((r) => setTimeout(r, t));
const sh = () => host.shadowRoot;
let bad = 0;
const ok = (label, expected, actual) => { const good = JSON.stringify(expected) === JSON.stringify(actual); if (!good) bad += 1; console.log("  " + (good ? "○" : "×") + " " + label + (good ? "" : "（答え " + JSON.stringify(expected) + " ／ 画面 " + JSON.stringify(actual) + "）")); };

OrderData.setSetting("sound", "on");
await (async () => ms.mountScreen(host, "order", OrderData, C, await ms.loadScreen("order")))();
const card = () => sh().getElementById("add-chickennanban").closest(".item");
const cart = () => [...sh().querySelectorAll("#cart-list > li[data-item]")].map((li) => li.dataset.item + ":" + (li.dataset.size || "-") + " x" + li.dataset.qty);
const clear = async () => { sh().querySelectorAll("#cart-list .cart-remove").forEach((b) => b.click()); await sleep(30); };
const pev = (el, type, x, y, pt = "touch") => { const e = new w.MouseEvent(type, { bubbles: true, composed: true, cancelable: true, clientX: x, clientY: y, button: 0 }); Object.defineProperty(e, "pointerType", { value: pt }); Object.defineProperty(e, "pointerId", { value: 7 }); el.dispatchEvent(e); };
// 指で ずらす：path は [x, y] の 点（はじめの 点から）・each は 1点ごとの 間（ミリ秒）
const swipe = async (pathPts, each, pt = "touch", mid) => {
  const el = card();
  pev(el, "pointerdown", 100, 100, pt);
  for (let i = 0; i < pathPts.length; i++) {
    await sleep(each);
    PERF += each; // にせの 時計を ちょうど each ミリ秒 すすめる（カード385）
    pev(el, "pointermove", 100 + pathPts[i][0], 100 + pathPts[i][1], pt);
    if (mid && i === mid.at) { await sleep(30); PERF += 30; mid.fn(); }
  }
  const lastPt = pathPts[pathPts.length - 1];
  pev(el, "pointerup", 100 + lastPt[0], 100 + lastPt[1], pt);
  el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, composed: true, detail: 1 })); // はなしたあとの click（普通は 入らない はず）
  await sleep(420); // バネで もどる 0.32秒
  PERF += 420;
};
const line = (toX, n, toY = 0) => Array.from({ length: n }, (_, i) => [Math.round((toX * (i + 1)) / n), Math.round((toY * (i + 1)) / n)]);

console.log("\n【場面1：ゆっくり 遠くまで（100px を 0.6秒）→ 大盛り】");
await clear();
await swipe(line(100, 10), 60);
ok("大盛り 1", ["chickennanban:large x1"], cart());
ok("はなしたら バネで もどる（行きすぎて もどる 形の 動き）", true, ANIMS.some((a) => a.frames.length === 3 && /rotate/.test(a.frames[1].transform) && a.opt.duration === 320));
ok("もどった あとは 形が もとどおり", ["", ""], [card().style.transform, card().style.willChange]);

console.log("\n【場面2：さっと 短く はらう → 入る】");
await clear();
await swipe(line(30, 3), 12);
ok("右へ さっと（30px を 0.04秒）→ 大盛り", ["chickennanban:large x1"], cart());
await clear();
await swipe(line(-30, 3), 12);
ok("左へ さっと → 小盛り", ["chickennanban:small x1"], cart());

console.log("\n【場面3：ゆっくり 短く（40px を 0.5秒）→ 入らない】");
await clear();
await swipe(line(40, 10), 50);
ok("入らない", [], cart());

console.log("\n【場面4：しきいを こえてから 逆に さっと もどす → やめる】");
await clear();
await swipe(line(140, 10, 0).concat([[120, 0], [95, 0]]), 40); // 終わりは 95px（しきい 70 より 先）でも 逆に さっと もどした
// 最後の 2点は 速く 戻す
ok("入らない（逆に はらった）", [], cart());

console.log("\n【場面5：動いている とちゅうの 形（縦にも 少し・かたむく・ゴム・カチッ）】");
await clear();
let midPose = "";
let midBack = "";
let oscBefore = 0;
let oscAtPass = 0;
await swipe(line(120, 12, 40), 40, "touch", {
  at: 5, // 60px（しきいの 手前）
  fn: () => { midPose = card().style.transform; oscBefore = OSC; },
});
const m = /translate3d\(([-\d.]+)px,([-\d.]+)px,0\) rotate\(([-\d.]+)deg\)/.exec(midPose);
console.log("  （60px の ときの 形：" + midPose + "）");
ok("縦にも 少し ついてくる（0 より 大きく 12px まで）", true, !!m && Number(m[2]) > 0 && Number(m[2]) <= 12);
ok("かたむく（右へ 動くと 右に 回る・6度 まで）", true, !!m && Number(m[3]) > 0 && Number(m[3]) <= 6);
ok("しきいの 手前は ゴム（指 60px → 60px より 小さい）", true, !!m && Number(m[1]) < 60 && Number(m[1]) > 40);
// しきいを こえた 回の 音（カチッ）：同じ 動きを もう一度 見る
await clear();
OSC = 0;
let passCount = -1;
await swipe(line(120, 12), 40, "touch", { at: 7, fn: () => { passCount = OSC; const b = sh().querySelector(".card-swipe-back"); midBack = b ? (b.classList.contains("is-passed") ? "光る" : "光らない") : "無し"; } });
ok("しきいを こえたら カチッ（音を 作った）", true, passCount > 0);
ok("こえたら うしろの 札が 光る", "光る", midBack);
void oscAtPass; void oscBefore;

console.log("\n【場面6：縦の スクロール・マウス】");
await clear();
await swipe(line(15, 6, 120), 40);
ok("はじめに 縦 → スクロール（入らない・動かない）", [[], ""], [cart(), card().style.transform]);
await clear();
await swipe(line(120, 8), 40, "mouse");
ok("マウスでは 動かない（大盛りは 入らない）", true, !cart().some((x) => /large|small/.test(x)));

console.log("\n【場面7（カード362）：縦か 横かは はじめに 1回だけ・ななめは 縦】");
await clear();
// スクロールの とちゅうで 横に ずれる：はじめは ななめ（横 8・縦 10 ずつ）→ あとで 横に 大きく
await swipe([[8, 10], [16, 20], [60, 24], [120, 26], [160, 28]], 40);
ok("はじめが ななめ（横が 縦の 2倍 より 小さい）→ あとで 横に 動いても 入らない", [[], ""], [cart(), card().style.transform]);
await clear();
await swipe([[14, 9], [28, 18], [90, 30], [130, 36]], 40);
ok("横 14・縦 9（2倍 より 小さい）は 縦 → 入らない", [], cart());
await clear();
await swipe(line(-120, 8, -20), 40);
ok("横が 縦の 2倍 より 大きい（左へ 120・上へ 20）→ 小盛り", ["chickennanban:small x1"], cart());
await clear();
await swipe([[4, 4], [8, 6], [60, 6], [120, 6]], 40, "touch", { at: 0, fn: () => w.dispatchEvent(new w.Event("scroll")) });
ok("決まる 前に 画面が スクロールした → 入らない", [], cart());

console.log("\n【場面8（カード362）：大盛り＝暖色・小盛り＝寒色】");
await clear();
let bigBack = null;
await swipe(line(120, 12), 40, "touch", { at: 8, fn: () => { const b = sh().querySelector(".card-swipe-back"); bigBack = b && [b.dataset.dir, b.style.background]; } });
let smallBack = null;
await clear();
await swipe(line(-120, 12), 40, "touch", { at: 8, fn: () => { const b = sh().querySelector(".card-swipe-back"); smallBack = b && [b.dataset.dir, b.style.background]; } });
console.log("  （大盛り：" + JSON.stringify(bigBack) + "／小盛り：" + JSON.stringify(smallBack) + "）");
const rgb = (s) => (/rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(s || "") || []).slice(1).map(Number);
const warm = (c) => c.length === 3 && c[0] > c[2] + 60;
const cool = (c) => c.length === 3 && c[2] > c[0] + 60;
ok("大盛りへは 暖色（赤 ＞ 青）", ["large", true], [bigBack && bigBack[0], !!bigBack && warm(rgb(bigBack[1]))]);
ok("小盛りへは 寒色（青 ＞ 赤）", ["small", true], [smallBack && smallBack[0], !!smallBack && cool(rgb(smallBack[1]))]);

console.log("\n" + (bad === 0 ? "ぜんぶ ○" : bad + "件 ×"));
process.exit(bad === 0 ? 0 : 1);

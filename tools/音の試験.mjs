// 音の 試験（カード282・くせになる 音・3つの 組・7つの 場面）
// 使い方：node tools/音の試験.mjs   （bento-order のフォルダで・npm run build の あと）
// ・jsdom の 中で 本物と 同じ mountScreen に 注文の画面を 出す。jsdom には 音が 無いので、にせの AudioContext で「どんな 音を 作ったか」を 記録する
// ・場面1：7つの 場面（入れる・量／−・長押し→決まる・注文完了・ピース／完成・おいしそう・スワイプ）で それぞれ 音を 作る
// ・場面2：入れるたびに 音が 少しずつ 高くなる
// ・場面3：組 A・B・C で 音色が ちがう（⚙️ の ボタンで 選べる）
// ・場面4：🔇（音なし）では 何も 作らない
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
// カード305：注文は 今日の分だけ・7:00〜10:45 なので、時計は にせ（11/24 火 9:00。ほんとうの 時刻だと 夜・土日に 注文できない）
const RealDate = w.Date;
const NOW = new RealDate("2026-11-24T09:00:00+09:00").getTime();
w.Date = class FakeDate extends RealDate { constructor(...a) { if (a.length === 0) super(NOW); else super(...a); } static now() { return NOW; } };
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; };
w.HTMLElement.prototype.scrollIntoView = function () {};
w.HTMLElement.prototype.animate = function () { return { cancel() {} }; };
w.matchMedia = w.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
w.print = () => {};

// ---- にせの AudioContext（作った 音を 記録する）----
const LOG = [];
const param = (owner, name) => ({ value: 0, setValueAtTime(v) { if (owner.kind === "osc" && name === "frequency" && owner.first === undefined) { owner.first = v; LOG.push({ kind: "osc", type: owner.type, f: v }); } return this; }, exponentialRampToValueAtTime() { return this; }, linearRampToValueAtTime() { return this; }, cancelScheduledValues() { return this; } });
const node = (kind) => { const n = { kind, connect(t) { return t || n; }, disconnect() {}, start() {}, stop() {} }; return n; };
class FakeAC {
  constructor() { this.currentTime = 0; this.sampleRate = 44100; this.state = "running"; this.destination = node("dest"); }
  resume() { return Promise.resolve(); }
  createOscillator() { const o = node("osc"); o.type = "sine"; o.frequency = param(o, "frequency"); return o; }
  createGain() { const g = node("gain"); g.gain = param(g, "gain"); return g; }
  createBiquadFilter() { const b = node("filter"); b.Q = { value: 1 }; b.frequency = param(b, "frequency"); return b; }
  createBuffer(ch, n) { return { length: n, getChannelData: () => new Float32Array(n) }; }
  createBufferSource() { const s = node("src"); const self = this; Object.defineProperty(s, "buffer", { set(b) { if (b.length > 1) LOG.push({ kind: "noise" }); }, get() { return null; } }); void self; return s; }
}
w.AudioContext = FakeAC;

w.eval(fs.readFileSync(path.join(ROOT, "src/screens/元/データ/メニュー.js"), "utf8") + "\n;" + fs.readFileSync(path.join(ROOT, "src/screens/元/data.js"), "utf8") + "\n;window.OrderData = OrderData;");
const OrderData = w.OrderData;
const mods = {};
const load = (file, deps) => { const module = { exports: {} }; const fn = new w.Function("exports", "require", "module", tr(file)); fn(module.exports, (n) => deps(n), module); return module.exports; };
mods["./generated/order"] = load("src/screens/generated/order.ts", () => ({}));
const ms = load("src/screens/mountScreen.ts", (n) => mods[n] || {});
const host = w.document.getElementById("host");
const C = { NOSHOW_DAYS: 30, NOSHOW_LIMIT: 3, PICKUP_DEADLINE: "13:00", POINT_USE: 20, POINT_MIN_YEN: 400, IN_PART: true };
const mount = async () => ms.mountScreen(host, "order", OrderData, C, await ms.loadScreen("order"));
const sleep = (t) => new Promise((r) => setTimeout(r, t));
const sh = () => host.shadowRoot;
let bad = 0;
const ok = (label, expected, actual) => { const good = JSON.stringify(expected) === JSON.stringify(actual); if (!good) bad += 1; console.log("  " + (good ? "○" : "×") + " " + label + (good ? "" : "（答え " + JSON.stringify(expected) + " ／ 画面 " + JSON.stringify(actual) + "）")); };
// その 動きの 間に 作った 音
const during = async (fn) => { const a = LOG.length; await fn(); await sleep(30); return LOG.slice(a); };
const made = (l) => l.length > 0;
const pev = (el, type, pt, x = 10, y = 10) => { const e = new w.MouseEvent(type, { bubbles: true, composed: true, cancelable: true, clientX: x, clientY: y, button: 0 }); Object.defineProperty(e, "pointerType", { value: pt }); el.dispatchEvent(e); };
const tev = (el, type) => { const e = new w.Event(type, { bubbles: true, composed: true, cancelable: true }); Object.defineProperty(e, "touches", { value: type === "touchend" ? [] : [{ clientX: 10, clientY: 10 }] }); el.dispatchEvent(e); };
const M = {};
OrderData.getMenu().forEach((m) => { M[m.id] = m; });
const mk = (date, person, status) => ({ shop: "bento", date, items: [{ id: "chickennanban", name: M.chickennanban.name, size: "normal", price: M.chickennanban.price, qty: 1 }], totalCount: 1, totalPrice: M.chickennanban.price, orderedAt: "2026-11-01T00:00:00.000Z", person, personClass: "1年1組", personNumber: "3", personName: "", buyer: "", _st: status });

OrderData.setSetting("sound", "on");
OrderData.login({ account: "t", class: "1年1組", number: "3", name: "" });
const me = OrderData.getUser();
// ポイント 19（あと 1 で 完成）：受け取り済の 注文 19こ（別の日）
const past = [];
for (let i = 1; i <= 19; i++) past.push(mk("2026-10-" + String(i).padStart(2, "0"), me));
OrderData.addOrders(past);
for (const o of OrderData.getOrdersByPerson(me)) OrderData.addStatus(o.id, OrderData.STATUS.received, { by: "弁当屋さん" });
await mount();

console.log("\n【場面1：7つの 場面で 音を 作る（組 A）】");
const addBtn = () => sh().getElementById("add-chickennanban");
const r1 = await during(() => addBtn().click());
ok("① カートに 入れる（ポンッ）", true, made(r1));
const r2 = await during(() => sh().getElementById("minus-chickennanban").click());
ok("② −（へらす）", true, made(r2));
addBtn().click(); addBtn().click();
await sleep(50);
const sizeBtn = [...sh().querySelectorAll("#cart-list .cart-size-btn")].find((b) => b.textContent.endsWith("大"));
const r3 = await during(() => sizeBtn && sizeBtn.click());
ok("② 量を かえる（カチッ）", true, made(r3));
const like = sh().querySelector(".like");
const r6 = await during(() => like && like.click());
ok("⑥ おいしそう（ポッ）", true, made(r6) && r6.length >= 2);
// スワイプ（指）
const card = addBtn().closest(".item");
const r7 = await during(async () => { pev(card, "pointerdown", "touch", 50, 50); for (let i = 1; i <= 8; i++) pev(card, "pointermove", "touch", 50 + i * 15, 50); pev(card, "pointerup", "touch", 170, 50); });
ok("⑦ スワイプ（シュッ＝ノイズ）", true, r7.some((x) => x.kind === "noise"));
// 長押し → 注文完了（カートの 長押しで 注文）
const hold = sh().getElementById("cart-hold");
const r4 = await during(async () => { pev(hold, "pointerdown", "touch"); tev(hold, "touchstart"); await sleep(1000); tev(hold, "touchend"); });
const dlg = sh().getElementById("notice-dialog");
let r5 = [];
if (dlg && dlg.open) {
  dlg.querySelectorAll("input[type=checkbox]").forEach((c) => { c.checked = true; c.dispatchEvent(new w.Event("change", { bubbles: true })); });
  r5 = await during(() => sh().getElementById("notice-ok").click());
}
ok("③ 長押しの 間の 音 → 決まった しゅんかんの 音", true, r4.length >= 3);
const doneSound = r4.concat(r5);
ok("④ 注文完了（ド・ミ・ソ＝3つ以上 上がる）", true, doneSound.filter((x) => x.kind === "osc").length >= 5 && /注文済み/.test((sh().getElementById("order-message") || {}).textContent || ""));
// ピース・完成：注文を 受け取り済に して ポイントが ふえる
const todayOrder = OrderData.getOrdersByPerson(me).find((o) => o.status !== OrderData.STATUS.received);
const r8 = await during(async () => { OrderData.addStatus(todayOrder.id, OrderData.STATUS.received, { by: "弁当屋さん" }); w.dispatchEvent(new w.StorageEvent("storage", { key: "bento-orders" })); });
ok("⑤ パズルの ピース（パチッ＋キラッ）・完成の ファンファーレ", true, r8.some((x) => x.kind === "noise") && r8.filter((x) => x.kind === "osc").length >= 6);

console.log("\n【場面2：入れるたびに 少しずつ 高くなる】");
// 場面1 で 注文した日は 1日3個で もう 入らない → カード305 で ほかの 日は 選べないので、場面1 の 注文を 取り消す
for (const o of OrderData.getOrdersByPerson(me)) if (o.date === "2026-11-24") OrderData.addStatus(o.id, OrderData.STATUS.canceled, { by: "事務室" });
w.dispatchEvent(new w.StorageEvent("storage", { key: "bento-orders" }));
await sleep(50);
addBtn().click(); // 日の 窓を 閉じる だけの 1回目（数えない）
await sleep(50);
sh().querySelectorAll("#cart-list .cart-remove").forEach((b) => b.click());
await sleep(50);
const f1 = (await during(() => addBtn().click())).find((x) => x.kind === "osc");
const f2 = (await during(() => sh().getElementById("add-toritennanban").click())).find((x) => x.kind === "osc");
ok("2つめは 1つめより 高い", true, !!(f1 && f2) && f2.f > f1.f);

console.log("\n【場面3：組 A・B・C で 音色が ちがう（⚙️ の ボタン）】");
const kindsOf = async (k) => { sh().getElementById("sound-set-" + k).click(); await sleep(400); sh().querySelectorAll("#cart-list .cart-remove").forEach((b) => b.click()); const l = await during(() => addBtn().click()); return [...new Set(l.filter((x) => x.kind === "osc").map((x) => x.type))].sort().join("+") + ":" + l.filter((x) => x.kind === "osc").length; };
ok("⚙️ に A・B・C の ボタン", ["A ぽこぽこ木琴", "B ガラスのベル", "C 8ビット"], ["A", "B", "C"].map((k) => (sh().getElementById("sound-set-" + k) || {}).textContent));
const looks = { A: await kindsOf("A"), B: await kindsOf("B"), C: await kindsOf("C") };
console.log("  （入れる 音：" + JSON.stringify(looks) + "）");
ok("3つとも ちがう", 3, new Set(Object.values(looks)).size);
ok("選んだ 組を おぼえる", "C", OrderData.getSetting("sound-set"));

console.log("\n【場面4：🔇 では 鳴らない】");
OrderData.setSetting("sound", "off");
sh().querySelectorAll("#cart-list .cart-remove").forEach((b) => b.click());
const r9 = await during(() => addBtn().click());
ok("音を 作らない", [], r9);

console.log("\n【場面5（カード284）：iPhone の 消音スイッチ・Teams でも 鳴らす 準備・鳴らせない ときは ⚙️ に わけ】");
{
  w.URL.createObjectURL = () => "blob:silent";
  const plays = [];
  w.Audio = class { constructor(src) { this.src = src; this.volume = 1; } setAttribute() {} play() { plays.push(this.src); return Promise.resolve(); } };
  OrderData.setSetting("sound", "on");
  // ① iOS 16.4〜（audioSession が ある）：さいしょの タッチで "playback"（消音スイッチでも 鳴る）
  Object.defineProperty(w.navigator, "audioSession", { value: { type: "auto" }, configurable: true });
  await mount();
  tev(sh().getElementById("add-chickennanban"), "touchend");
  await sleep(50);
  ok("audioSession を playback に", "playback", w.navigator.audioSession.type);
  ok("audioSession が あるときは 無音の <audio> は 使わない", 0, plays.length);
  // ② audioSession が 無い（iOS 16.3 まで・Teams の 中）：無音の <audio> を 1回 鳴らす
  delete w.navigator.audioSession;
  await mount();
  tev(sh().getElementById("add-chickennanban"), "touchend");
  await sleep(50);
  ok("無音の <audio> を 鳴らして 音の 準備", ["blob:silent"], plays);
  // ③ 音の 出口が 開かない（消音・Teams が 止めている）：⚙️ の 音の組の 下に わけ
  const real = FakeAC;
  w.AudioContext = class extends real { constructor() { super(); this.state = "suspended"; } resume() { return Promise.resolve(); } };
  await mount();
  tev(sh().getElementById("add-chickennanban"), "touchend");
  await sleep(500);
  const note = () => { const n = sh().getElementById("sound-note"); return n && !n.hidden ? n.textContent : ""; };
  ok("鳴らせない わけが ⚙️ に 出る", true, /^🔇 この端末では 今 音が 出ません/.test(note()));
  // 🔇 に したら わけは 消える
  sh().getElementById("sound-toggle").click();
  await sleep(50);
  ok("🔇 に したら わけは 出さない", "", note());
  // 鳴らせる 端末（running）では わけは 出ない
  w.AudioContext = real;
  OrderData.setSetting("sound", "on");
  await mount();
  tev(sh().getElementById("add-chickennanban"), "touchend");
  await sleep(500);
  ok("鳴らせる 端末では わけは 出ない", "", note());
}

console.log("\n" + (bad === 0 ? "ぜんぶ ○" : bad + "件 ×"));
process.exit(bad === 0 ? 0 : 1);

// 前に読んだ答えで すぐ出す の試験（カード256）
// 使い方：node tools/すぐ出す試験.mjs   （bento-order のフォルダで）
// ・spData.ts を そのまま JS にして、にせ SharePoint（返事に clone あり・おそさ 300ms）で 動かす
// ・場面1：1回目（ふつうに 読む）の答えを おぼえる → 2回目は おぼえた答えだけで init（通信 0回・すぐ）→ 品・自分の注文が 同じ
// ・場面2：うらで 読みなおすと 新しい値段・新しい注文に なり、指紋（fingerprint）が かわる（画面を 出しなおす しるし）
// ・場面3：おぼえた答えで init している間は 送らない（送る箱に のこったまま）→ 読みなおしの あとで 送る
// ・場面4：事務室・持ち主の画面（ほかの人の 注文を 読む）は おぼえない
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const require = createRequire(import.meta.url);
const ts = require(path.join(ROOT, "node_modules", "typescript"));
const tr = (f) => ts.transpileModule(fs.readFileSync(path.join(ROOT, f), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const SRC = { sp: tr("src/data/spData.ts"), schema: tr("src/data/listSchema.ts") };
const now = new Date();
const M = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0");
const USERS = { "DX ラボ": 1, 生徒A: 21 };
const LATENCY = 300;
const tomorrow = (() => { const d = new Date(Date.now() + 24 * 3600 * 1000); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); })();

let lists, nextId, gets;
function reset() {
  nextId = 1;
  gets = 0;
  const owner = { Title: "DX ラボ", Id: 1 };
  lists = {
    メニュー: [{ ID: nextId++, Title: "チキン南蛮弁当", ItemId: "chickennanban", Price: 500, Shop: "bento", Category: "bento", SortOrder: 1, Created: new Date(Date.now() - 86400000).toISOString(), Author: owner }],
    上限: [], 売り切れ: [], 止めた日: [], 行事の日: [], 来なかったの解除: [], ポイント使用: [],
    ["注文_" + M]: [], ["受付_" + M]: [], ["状態の記録_" + M]: [],
  };
}
async function fake(method, url, user, body) {
  if (method === "GET") gets += 1;
  await new Promise((r) => setTimeout(r, LATENCY));
  const res = (status, obj = {}) => {
    const r = { ok: status >= 200 && status < 300, status, headers: { get: () => null }, json: async () => JSON.parse(JSON.stringify(obj)) };
    r.clone = () => ({ json: async () => JSON.parse(JSON.stringify(obj)) });
    return r;
  };
  const u = decodeURIComponent(url);
  if (u.includes("/_api/web/currentuser")) return res(200, { Id: USERS[user] });
  const m = u.match(/lists\/getbytitle\('(.+?)'\)\/items/);
  if (!m || !lists[m[1]]) return res(404);
  const t = m[1];
  if (method === "GET") {
    let rows = lists[t];
    if (/^注文_/.test(t) && user !== "DX ラボ") rows = rows.filter((r) => r.Author.Id === USERS[user]);
    const f = u.match(/\$filter=OrderDate (eq|ge) '([^']+)'/);
    if (f) rows = rows.filter((r) => (f[1] === "eq" ? r.OrderDate === f[2] : r.OrderDate >= f[2]));
    return res(200, { value: rows });
  }
  const row = { ...JSON.parse(body), ID: nextId++, Created: new Date().toISOString(), Author: { Title: user, Id: USERS[user] } };
  lists[t].push(row);
  return res(201, row);
}
function browser(name, store = new Map()) {
  const localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const http = { get: (url) => fake("GET", url, name), post: (url, _c, o) => fake("POST", url, name, o && o.body) };
  const ctx = vm.createContext({ localStorage, console, Promise, JSON, Date, Math, setTimeout, encodeURIComponent });
  const load = (code, deps) => { const module = { exports: {} }; vm.runInContext("(function (exports, require, module) {" + code + "\n})", ctx)(module.exports, (n) => deps[n], module); return module.exports; };
  const schema = load(SRC.schema, {});
  const sp = load(SRC.sp, { "@microsoft/sp-http": { SPHttpClient: { configurations: { v1: {} } } }, "./listSchema": schema });
  const d = new sp.SpData(http, "https://fake.example/sites/test", { displayName: name, loginName: name });
  if (name === "DX ラボ") d.readsAllOrders = true;
  return d;
}
let bad = 0;
const ok = (label, expected, actual) => { const good = JSON.stringify(expected) === JSON.stringify(actual); if (!good) bad += 1; console.log("  " + (good ? "○" : "×") + " " + label + (good ? "" : "（答え " + JSON.stringify(expected) + " ／ 画面 " + JSON.stringify(actual) + "）")); };
const order = (d) => d.addOrders({ shop: "bento", date: tomorrow, items: [{ id: "chickennanban", name: "チキン南蛮弁当", size: "normal", price: 500, qty: 1 }], totalCount: 1, totalPrice: 500 });

reset();
const store = new Map();
console.log("\n【場面1：2回目は おぼえた答えで すぐ（通信 0回）】");
const a1 = browser("生徒A", store);
a1.recordAnswers(true);
let t0 = Date.now();
await a1.init([M]);
const firstMs = Date.now() - t0;
a1.login({ account: "生徒A", class: "1年1組", number: "3", name: "生徒A" });
order(a1);
await a1.flushOutbox();
a1.recordAnswers(true); // 送ったあとの 答えを おぼえなおす（部品では 読みなおしの たびに おぼえる）
await a1.init([M]);
const answers = await a1.answersJson(1500000);
ok("生徒の 答えを おぼえた", true, typeof answers === "string" && answers.length > 0);
const a2 = browser("生徒A", store);
ok("おぼえた答えを 使える", true, a2.useAnswers(answers));
gets = 0;
t0 = Date.now();
await a2.init([M]);
const quickMs = Date.now() - t0;
a2.stopAnswers();
ok("通信 0回", 0, gets);
console.log("  （1回目 " + firstMs + "ms → 2回目 " + quickMs + "ms・返事の おそさ " + LATENCY + "ms）");
ok("2回目は 0.5秒より はやい", true, quickMs < 500);
ok("品が 同じ（チキン南蛮弁当 500円）", ["チキン南蛮弁当", 500], [a2.getMenu()[0] && a2.getMenu()[0].name, a2.getMenu()[0] && a2.getMenu()[0].price]);
ok("自分の注文が 見える（1件）", 1, a2.getOrdersByPerson(a2.getUser()).length);

console.log("\n【場面2：うらで 読みなおすと 新しくなり、指紋が かわる】");
const before = a2.fingerprint();
lists["メニュー"].push({ ID: nextId++, Title: "チキン南蛮弁当", ItemId: "chickennanban", Price: 550, Shop: "bento", Category: "bento", SortOrder: 1, Created: new Date().toISOString(), Author: { Title: "DX ラボ", Id: 1 } });
const same = a2.fingerprint();
ok("読みなおす前は 同じ 指紋", before, same);
await a2.init([M]);
ok("読みなおしたら 新しい 値段（550円）", 550, a2.getMenu()[0].price);
ok("指紋が かわった（画面を 出しなおす）", true, a2.fingerprint() !== before);

console.log("\n【場面3：おぼえた答えで init している間は 送らない】");
const a3 = browser("生徒A", store);
a3.useAnswers(answers);
const posted = lists["注文_" + M].length;
order(a3); // 送る箱に 入る（おぼえた答えの 間は 送らない）
const boxBefore = a3.getOutbox().length;
await a3.init([M]);
await a3.flushOutbox();
ok("おぼえた答えの 間は 送っていない", posted, lists["注文_" + M].length);
a3.stopAnswers();
await a3.init([M]);
await a3.flushOutbox();
ok("読みなおしの あとで 送った（1件 ふえる）", posted + 1, lists["注文_" + M].length);
ok("送る箱が からになった", [true, 0], [boxBefore > 0, a3.getOutbox().length]);

console.log("\n【場面4：持ち主・事務室の 画面は おぼえない】");
const o1 = browser("DX ラボ");
o1.recordAnswers(true);
await o1.init([M]);
ok("持ち主の 答えは おぼえない", undefined, await o1.answersJson(1500000));

console.log("\n" + (bad === 0 ? "ぜんぶ ○" : bad + "件 ×"));
process.exit(bad === 0 ? 0 : 1);

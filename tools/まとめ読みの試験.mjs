// まとめ読み（$batch）と 注文の画面の 読み方の 試験（カード263）
// 使い方：node tools/まとめ読みの試験.mjs   （bento-order のフォルダで）
// ・spData.ts を そのまま JS にして、にせ SharePoint（/_api/$batch も 答える・返事 300ms）で 動かす
// ・場面1：useBatch で init → 通信の回数が へる・品と 自分の注文が 1つずつ 読んだときと 同じ
// ・場面2：$batch が 断られる（500）→ 1つずつ 読みなおして 同じ 中身（画面は 止まらない）
// ・場面4（カード265）：生徒の 注文の画面 → 品が出るまでの 問い合わせ（$batch の 中身も 数える）10回以下・D の表は 読まない・あとで 自分の注文・読み終わる前は 注文しない
// ・場面3：持ち主が 注文の画面（orderView）→ ほかの人の 注文は 読まない・おぼえた答えが できる → 事務室に 切りかえ（orderView を やめて 読みなおす）→ ぜんぶの注文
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
const USERS = { "DX ラボ": 1, 生徒A: 21, 生徒B: 22 };
const LATENCY = 300;
const tomorrow = (() => { const d = new Date(Date.now() + 24 * 3600 * 1000); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); })();

let lists, nextId, requests, batchFails, gets = [];
function reset() {
  nextId = 1;
  requests = 0;
  batchFails = false;
  const owner = { Title: "DX ラボ", Id: 1 };
  lists = {
    メニュー: [{ ID: nextId++, Title: "チキン南蛮弁当", ItemId: "chickennanban", Price: 500, Shop: "bento", Category: "bento", SortOrder: 1, Created: new Date(Date.now() - 86400000).toISOString(), Author: owner }],
    上限: [], 売り切れ: [], 止めた日: [], 行事の日: [], 来なかったの解除: [], ポイント使用: [],
    ["注文_" + M]: [], ["受付_" + M]: [], ["状態の記録_" + M]: [],
  };
}
// 1つの GET に 答える（返事の 中身だけ）
function answer(url, user) {
  const u = decodeURIComponent(url);
  gets.push(u);
  if (u.includes("/_api/web/currentuser")) return { status: 200, body: { Id: USERS[user] } };
  const m = u.match(/lists\/getbytitle\('(.+?)'\)\/items/);
  if (!m || !lists[m[1]]) return { status: 404, body: {} };
  let rows = lists[m[1]];
  if (/^注文_/.test(m[1]) && user !== "DX ラボ") rows = rows.filter((r) => r.Author.Id === USERS[user]);
  const af = u.match(/\$filter=AuthorId eq (\d+)/);
  if (af) rows = rows.filter((r) => r.Author.Id === Number(af[1]));
  const f = u.match(/\$filter=OrderDate (eq|ge) '([^']+)'/);
  if (f) rows = rows.filter((r) => (f[1] === "eq" ? r.OrderDate === f[2] : r.OrderDate >= f[2]));
  return { status: 200, body: { value: rows } };
}
const res = (status, obj, text) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => null }, json: async () => JSON.parse(JSON.stringify(obj)), text: async () => text, clone() { return { json: async () => JSON.parse(JSON.stringify(obj)) }; } });
async function fake(method, url, user, body, headers) {
  requests += 1;
  await new Promise((r) => setTimeout(r, LATENCY));
  if (method === "GET") { const a = answer(url, user); return res(a.status, a.body, JSON.stringify(a.body)); }
  if (/\/_api\/\$batch$/.test(url)) {
    if (batchFails) return res(500, {}, "");
    // SharePoint と 同じ形の 返事（multipart/mixed・パートごとに HTTP/1.1 の 数と JSON）
    const b = (headers["Content-Type"] || "").match(/boundary=(.+)$/)[1];
    const gets = body.split("--" + b).map((p) => (p.match(/GET (\S+) HTTP\/1\.1/) || [])[1]).filter(Boolean);
    const rb = "batchresponse_test";
    const text = gets.map((g) => {
      const a = answer(g, user);
      return "--" + rb + "\r\nContent-Type: application/http\r\nContent-Transfer-Encoding: binary\r\n\r\nHTTP/1.1 " + a.status + (a.status === 200 ? " OK" : " Not Found") + "\r\nCONTENT-TYPE: application/json;odata=nometadata;streaming=true;charset=utf-8\r\n\r\n" + JSON.stringify(a.body) + "\r\n";
    }).join("") + "--" + rb + "--\r\n";
    return res(200, {}, text);
  }
  const m = decodeURIComponent(url).match(/lists\/getbytitle\('(.+?)'\)\/items/);
  if (!m || !lists[m[1]]) return res(404, {}, "");
  const row = { ...JSON.parse(body), ID: nextId++, Created: new Date().toISOString(), Author: { Title: user, Id: USERS[user] } };
  lists[m[1]].push(row);
  return res(201, row, "");
}
function browser(name) {
  const store = new Map();
  const localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const http = { get: (url) => fake("GET", url, name), post: (url, _c, o) => fake("POST", url, name, o && o.body, (o && o.headers) || {}) };
  const ctx = vm.createContext({ localStorage, console: { ...console, warn: () => {} }, Promise, JSON, Date, Math, setTimeout, clearTimeout, encodeURIComponent });
  const load = (code, deps) => { const module = { exports: {} }; vm.runInContext("(function (exports, require, module) {" + code + "\n})", ctx)(module.exports, (n) => deps[n], module); return module.exports; };
  const schema = load(SRC.schema, {});
  const sp = load(SRC.sp, { "@microsoft/sp-http": { SPHttpClient: { configurations: { v1: {} } } }, "./listSchema": schema });
  return new sp.SpData(http, "https://fake.example/sites/test", { displayName: name, loginName: name });
}
let bad = 0;
const ok = (label, expected, actual) => { const good = JSON.stringify(expected) === JSON.stringify(actual); if (!good) bad += 1; console.log("  " + (good ? "○" : "×") + " " + label + (good ? "" : "（答え " + JSON.stringify(expected) + " ／ 画面 " + JSON.stringify(actual) + "）")); };
const order = (d) => d.addOrders({ shop: "bento", date: tomorrow, items: [{ id: "chickennanban", name: "チキン南蛮弁当", size: "normal", price: 500, qty: 1 }], totalCount: 1, totalPrice: 500 });
const view = (d) => [d.getMenu().map((m) => m.name + m.price), d.getOrdersByPerson(d.getUser()).length];

reset();
console.log("\n【場面1：まとめ読みで 通信が へり、中身は 同じ】");
{
  const s = browser("生徒A");
  await s.init([M]);
  s.login({ account: "生徒A", class: "1年1組", number: "3", name: "生徒A" });
  order(s);
  await s.flushOutbox();
  const one = browser("生徒A");
  one.login({ account: "生徒A", class: "1年1組", number: "3", name: "生徒A" });
  requests = 0;
  let t0 = Date.now();
  await one.init([M]);
  const oneReq = requests, oneMs = Date.now() - t0;
  const b = browser("生徒A");
  b.login({ account: "生徒A", class: "1年1組", number: "3", name: "生徒A" });
  b.useBatch = true;
  requests = 0;
  t0 = Date.now();
  await b.init([M]);
  const bReq = requests, bMs = Date.now() - t0;
  console.log("  （1つずつ：通信 " + oneReq + "回・" + oneMs + "ms → まとめ読み：通信 " + bReq + "回・" + bMs + "ms・返事 " + LATENCY + "ms）");
  ok("通信が 10回以下", true, bReq <= 10);
  ok("1つずつより 速い", true, bMs < oneMs);
  ok("中身が 同じ（品・自分の注文）", view(one), view(b));
}

console.log("\n【場面2：$batch が 断られても 1つずつ 読んで 同じ】");
{
  const b = browser("生徒A");
  b.login({ account: "生徒A", class: "1年1組", number: "3", name: "生徒A" });
  b.useBatch = true;
  batchFails = true;
  await b.init([M]);
  ok("止まらずに 読めた（品・自分の注文）", [["チキン南蛮弁当500"], 1], view(b));
  ok("この画面では もう まとめない", false, b.useBatch);
  batchFails = false;
}

console.log("\n【場面3：持ち主の 注文の画面は 自分の分だけ → 事務室で ぜんぶ】");
{
  const st = browser("生徒B");
  await st.init([M]);
  order(st);
  await st.flushOutbox();
  const o = browser("DX ラボ");
  o.useBatch = true;
  o.orderView = true;
  o.readsAllOrders = false;
  o.recordAnswers(true);
  await o.init([M]);
  await o.later; // カード265：注文と 受付は あとで（B）
  ok("注文の画面：生徒の 読み方（studentView）", true, o.studentView);
  ok("ほかの人の 注文（名前つき）は 読まない（のこりの 数は 受付から）", [0, 2], [o.getOrdersByDate(tomorrow).filter((x) => x.person).length, o.getOrdersByDate(tomorrow).length]);
  ok("おぼえた答えが できる（次は すぐ出せる）", true, typeof (await o.answersJson(1500000)) === "string");
  o.orderView = false;
  o.readsAllOrders = true;
  await o.init([M]);
  ok("事務室に 切りかえ：ぜんぶの注文（名前つき 2件）", 2, o.getOrdersByDate(tomorrow).filter((x) => x.person).length);
  ok("事務室の 読み方は おぼえない", undefined, await o.answersJson(1500000));
}

console.log("\n【場面4：生徒の 注文の画面は 品が出るまで 10回以下（A）→ のこりは あとで（B）】");
{
  const b = browser("生徒A");
  b.login({ account: "生徒A", class: "1年1組", number: "3", name: "生徒A" });
  b.useBatch = true;
  b.orderView = true;
  const months = [M, M.slice(0, 4) + "-" + String(Number(M.slice(5)) % 12 + 1).padStart(2, "0")];
  gets = [];
  requests = 0;
  const t0 = Date.now();
  await b.init(months);
  const aGets = gets.length, aReq = requests, aMs = Date.now() - t0;
  ok("品が 出せる（A のあと）", ["チキン南蛮弁当500"], b.getMenu().map((m) => m.name + m.price));
  ok("品が出るまでの 問い合わせ 10回以下（$batch の 中身も 数える）", true, aGets <= 10);
  ok("読み終わる前の 注文は 入れない（C：先生の分か・1日3個を 確かめる もとが まだ）", false, order(b));
  await b.later;
  console.log("  （A：問い合わせ " + aGets + "回・通信 " + aReq + "回・" + aMs + "ms → B のあと 問い合わせ " + gets.length + "回）");
  ok("あとで 自分の注文（場面1 の 1件）", 1, b.getOrdersByPerson(b.getUser()).length);
  ok("D の表は 読まない（注文の確かめ・感想・声・請求済・消した記録）", [], gets.filter((u) => /getbytitle\('(注文の確かめ_|感想|声|請求済|消した記録)/.test(u)));
  ok("1週間より 先の月は 読まない（1週間先が 来月に 入るときだけ）", true, gets.some((u) => u.includes(months[1])) === (new Date(Date.now() + 7 * 86400000).getMonth() !== new Date().getMonth()));
  ok("読み終わったら 注文できる", true, order(b));
}

console.log("\n" + (bad === 0 ? "ぜんぶ ○" : bad + "件 ×"));
process.exit(bad === 0 ? 0 : 1);

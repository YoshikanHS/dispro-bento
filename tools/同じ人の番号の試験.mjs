// 同じ日・同じ人の 注文は 同じ 控えの番号の 試験（カード377・11/27 先生の 決定）
// 使い方：node tools/同じ人の番号の試験.mjs   （bento-order のフォルダで）
// ・spData.ts を そのまま JS にして、にせ SharePoint（本人の試験 と 同じ）で 動かす ＋ data.js（ローカル）も 見る
// ・場面1：A → B → A（2回目）→ A が 1回目を 取り消して もう一度 → A は ぜんぶ 同じ No・B は 別の No（A・B・持ち主・C の 画面で そろう）
// ・場面2：次の日は 新しい No（B が 先なら B が 1）
// ・場面3：事務室の 代わりの 注文：まだ 分からない 人（D）を 2回 → 同じ No／B の 分 → B と 同じ No
// ・場面4：data.js（ローカル）でも 同じ きまり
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
// カード287（286 と 同じ）：日付を 決めうち しない。注文の日は「今の 次の日」、前の 注文（来なかった など）は 14・13・12日 前（前は 11/24 と 11/10〜12）
// NOW_AT（例 2026-11-24T00:10:00）で にせの 時計（部品〔vm の中〕と にせ SharePoint の 両方）。何も 付けない ときは
// 今の 時刻の あと 0:00:30・0:30・10:44・10:46・23:59 でも 自分を 動かし、どの 時刻でも 同じ 結果か 確かめる
const RealDate = Date;
const NOW_AT = process.env.NOW_AT ? new RealDate(process.env.NOW_AT).getTime() : 0;
const START = RealDate.now();
class TDate extends RealDate {
  constructor(...a) { if (a.length === 0 && NOW_AT) super(NOW_AT + (RealDate.now() - START)); else super(...a); }
  static now() { return NOW_AT ? NOW_AT + (RealDate.now() - START) : RealDate.now(); }
}
const pad2 = (n) => String(n).padStart(2, "0");
const dayKeyOf = (d) => d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
const dayFromNow = (n) => dayKeyOf(new TDate(TDate.now() + n * 24 * 60 * 60 * 1000));

const D = dayFromNow(1); // 注文の日
const PAST = [dayFromNow(-14), dayFromNow(-13), dayFromNow(-12)]; // 前の 注文の日（30日の 中・来なかったを 数える）
const M = D.slice(0, 7);
const MONTHS = [...new Set(PAST.map((p) => p.slice(0, 7)).concat([M]))].sort(); // 読む月（前の 注文の 月も）
const USERS = { "DX ラボ": 1, 生徒A: 21, 生徒B: 22, 生徒C: 23, 生徒D: 24 };

let lists, nextId;
// カード368：来なかった の 数えは はじめ オフ。この試験は 今まで どおりの 動き（オン）を 見るので、事務室が オンに した 行を 入れておく
const NOSHOW_ON_ROW = () => ({ ID: 0, Title: "noshow-on", ClosedDate: "noshow-on", Closed: true, Created: "2026-11-01T00:00:00Z", Author: { Title: "DX ラボ", Id: 1 } });
function reset() {
  nextId = 1;
  const owner = { Title: "DX ラボ", Id: 1 };
  lists = {
    メニュー: [{ ID: nextId++, Title: "チキン南蛮弁当", ItemId: "chickennanban", Price: 500, Shop: "bento", Category: "bento", SortOrder: 1, Created: new TDate().toISOString(), Author: owner }],
    上限: [], 売り切れ: [], 止めた日: [NOSHOW_ON_ROW()], 来なかったの解除: [], ポイント使用: [],
  };
  for (const m of MONTHS) { lists["注文_" + m] = []; lists["受付_" + m] = []; lists["状態の記録_" + m] = []; }
}
async function fake(method, url, user, body) {
  const res = (status, obj = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => JSON.parse(JSON.stringify(obj)) });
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
  const row = { ...JSON.parse(body), ID: nextId++, Created: new TDate().toISOString(), Author: { Title: user, Id: USERS[user] } };
  lists[t].push(row);
  return res(201, row);
}
// ブラウザ：name の人が 開く。store を わたすと 同じブラウザ（ログインの記録などが のこる）
function browser(name, store = new Map()) {
  const localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const http = { get: (url) => fake("GET", url, name), post: (url, _c, o) => fake("POST", url, name, o && o.body) };
  const ctx = vm.createContext({ localStorage, console, Promise, JSON, Date: TDate, Math, setTimeout, encodeURIComponent });
  const load = (code, deps) => { const module = { exports: {} }; vm.runInContext("(function (exports, require, module) {" + code + "\n})", ctx)(module.exports, (n) => deps[n], module); return module.exports; };
  const schema = load(SRC.schema, {});
  const sp = load(SRC.sp, { "@microsoft/sp-http": { SPHttpClient: { configurations: { v1: {} } } }, "./listSchema": schema });
  const d = new sp.SpData(http, "https://fake.example/sites/test", { displayName: name, loginName: name });
  if (name === "DX ラボ") d.readsAllOrders = true; // 持ち主は ぜんぶの注文を 読む画面（部品の BentoOrderWebPart と同じ・カード223）
  d.store = store;
  return d;
}
const order = (d, date) => d.addOrders({ shop: "bento", date, items: [{ id: "chickennanban", name: "チキン南蛮弁当", size: "normal", price: 500, qty: 1 }], totalCount: 1, totalPrice: 500 });
let bad = 0;
const ok = (label, expected, actual) => { const good = JSON.stringify(expected) === JSON.stringify(actual); if (!good) bad += 1; console.log("  " + (good ? "○" : "×") + " " + label + (good ? "" : "（答え " + JSON.stringify(expected) + " ／ 画面 " + JSON.stringify(actual) + "）")); };

const nos = (d, date) => d.getOrdersByDate(date).filter((o) => o.status !== "取り消し").map((o) => o.no);
const mineNos = (d, date) => d.getOrdersByPerson(d.getUser()).filter((o) => o.date === date).map((o) => o.no);

console.log("\n【場面1：A → B → A → A（取り消して もう一度）】");
reset();
const A = browser("生徒A"); await A.init(MONTHS); A.login({ account: "生徒A", class: "1年1組", number: "3", name: "生徒A" });
const B = browser("生徒B"); await B.init(MONTHS); B.login({ account: "生徒B", class: "2年1組", number: "5", name: "生徒B" });
order(A, D); await A.flushOutbox();
order(B, D); await B.flushOutbox();
ok("（送る前でも）A の 2回目は 1回目と 同じ No", [1, 1], (order(A, D), mineNos(A, D)));
await A.flushOutbox();
ok("A の 2回目（送ったあと）も No.1", [1, 1], mineNos(A, D));
const first = A.getOrdersByPerson(A.getUser()).filter((o) => o.date === D)[0];
A.addStatus(first.id, "取り消し"); await A.flushOutbox();
order(A, D); await A.flushOutbox();
ok("A：取り消した あとに また 頼んでも No.1", [1, 1, 1], mineNos(A, D));
const B2 = browser("生徒B"); await B2.init(MONTHS);
ok("B は No.2（開きなおしても）", [2], mineNos(B2, D));
const own = browser("DX ラボ"); await own.init(MONTHS);
ok("持ち主（事務室）の 画面：A は 1・B は 2（取り消しを のぞく）", [1, 1, 2], nos(own, D).sort());
const C = browser("生徒C"); await C.init(MONTHS); C.login({ account: "生徒C", class: "1年2組", number: "1", name: "生徒C" });
ok("C の 画面の その日の 注文（ほかの人の 受付）も 1・1・2", [1, 1, 2], nos(C, D).sort());
order(C, D); await C.flushOutbox();
ok("C は No.3", [3], mineNos(C, D));

console.log("\n【場面2：次の日は 新しい No】");
const D2 = dayFromNow(2);
if (D2.slice(0, 7) !== M) { lists["注文_" + D2.slice(0, 7)] = []; lists["受付_" + D2.slice(0, 7)] = []; lists["状態の記録_" + D2.slice(0, 7)] = []; }
order(B, D2); await B.flushOutbox();
order(A, D2); await A.flushOutbox();
ok("次の日：B が 1・A が 2", [[1], [2]], [mineNos(B, D2), mineNos(A, D2)]);

console.log("\n【場面3：事務室の 代わりの 注文】");
const office = browser("DX ラボ"); office.by = "事務室"; await office.init(MONTHS);
const proxy = (cls, num, name) => office.addOrders({ shop: "bento", date: D, items: [{ id: "chickennanban", name: "チキン南蛮弁当", size: "normal", price: 500, qty: 1 }], totalCount: 1, totalPrice: 500, enteredBy: "事務室", personClass: cls, personNumber: num, person: cls + " " + num + "番", buyer: "" });
proxy("3年1組", "9"); await office.flushOutbox();
proxy("3年1組", "9"); await office.flushOutbox();
proxy("2年1組", "5"); await office.flushOutbox();
const of2 = browser("DX ラボ"); await of2.init(MONTHS);
const byPerson = (d) => { const m = {}; for (const o of d.getOrdersByDate(D)) if (o.status !== "取り消し") (m[o.person] = m[o.person] || []).push(o.no); return m; };
const bp = byPerson(of2);
ok("まだ 分からない 人（3年1組 9番）の 2回は 同じ No（4）", [4, 4], bp["3年1組 9番"]);
ok("B（2年1組 5番）の 代わりの 注文は B と 同じ No.2", [2], bp["2年1組 5番"]);
const B3 = browser("生徒B"); await B3.init(MONTHS);
ok("B の 画面：自分の 注文 2つ（自分の分＋代わりの分）とも No.2", [2, 2], mineNos(B3, D));
const C2 = browser("生徒C"); await C2.init(MONTHS);
ok("C の 画面でも 番号が そろう（1,1,2,2,3,4,4）", [1, 1, 2, 2, 3, 4, 4], nos(C2, D).sort());

console.log("\n【場面4：data.js（ローカル）】");
{
  const { JSDOM } = require(path.join(ROOT, "node_modules", "jsdom"));
  const dom = new JSDOM("<!doctype html><body></body>", { url: "https://fake.example/", runScripts: "outside-only" });
  const w = dom.window;
  w.eval(fs.readFileSync(path.join(ROOT, "src/screens/元/データ/メニュー.js"), "utf8") + "\n;" + fs.readFileSync(path.join(ROOT, "src/screens/元/data.js"), "utf8") + "\n;window.OrderData = OrderData;");
  const OD = w.OrderData;
  const one = { shop: "bento", date: "2026-12-01", items: [{ id: "chickennanban", name: "チキン南蛮弁当", size: "normal", price: 500, qty: 1 }], totalCount: 1, totalPrice: 500 };
  const as = (cls, n) => { OD.logout && OD.logout(); OD.login({ account: cls + n, class: cls, number: n, name: "" }); };
  as("1年1組", "3"); OD.addOrders([one]);
  as("2年1組", "5"); OD.addOrders([one]);
  as("1年1組", "3"); OD.addOrders([one]);
  OD.addOrders([one, one]); // 1回で 2つ
  const list = OD.getOrdersByDate("2026-12-01").map((o) => o.person + ":" + o.no);
  ok("A は ぜんぶ 1・B は 2", ["1年1組 3番:1", "2年1組 5番:2", "1年1組 3番:1", "1年1組 3番:1", "1年1組 3番:1"], list);
  as("2年1組", "5"); OD.addOrders([{ ...one, date: "2026-12-02" }]);
  ok("次の日は 新しい No.1", [1], OD.getOrdersByDate("2026-12-02").map((o) => o.no));
}

console.log("");
console.log("【カード389：練習中の 注文は 本当の 注文と 同じ No に しない（本物）】");
{
  reset();
  const E = browser("生徒A"); await E.init(MONTHS); E.login({ account: "生徒A", class: "1年1組", number: "3", name: "生徒A" });
  order(E, D); await E.flushOutbox(); // 本当の 注文
  // 12/9：本当の 注文と「練習 オン」が 同じ ミリ秒に なると、本当の 注文も 練習（オンの 時刻 ≦ 注文の 時刻）と 数えられ、ときどき × に なっていた。
  // 本物では 同じ ミリ秒には ならないので、試験の 中で 少し 間を あける
  await new Promise((r) => setTimeout(r, 5));
  lists["止めた日"].push({ ID: nextId++, Title: "practice", ClosedDate: "practice", Closed: true, Created: new TDate().toISOString(), Author: { Title: "DX ラボ", Id: 1 } }); // 事務室が 練習モード オン
  await new Promise((r) => setTimeout(r, 5));
  const E2 = browser("生徒A", E.store); await E2.init(MONTHS);
  order(E2, D); await E2.flushOutbox(); // 練習の 注文
  order(E2, D); await E2.flushOutbox(); // もう1つ 練習
  const E3 = browser("生徒A", E.store); await E3.init(MONTHS);
  const mineE = E3.getOrdersByPerson(E3.getUser()).filter((o) => o.date === D);
  const realE = mineE.filter((o) => !E3.isPracticeOrder(o)).map((o) => o.no);
  const pracE = mineE.filter((o) => E3.isPracticeOrder(o)).map((o) => o.no);
  ok("本当 1つ・練習 2つ", [1, 2], [realE.length, pracE.length]);
  ok("練習は 本当と 別の No・練習 どうしは 同じ No", [true, 1], [pracE.every((n) => n !== realE[0]), new Set(pracE).size]);
}

console.log(bad ? "\n× " + bad + "こ" : "\nぜんぶ ○");
process.exit(bad ? 1 : 0);

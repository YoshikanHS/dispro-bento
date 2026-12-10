// 生徒が 開きなおしても 自分の注文が見えるかの試験（カード189）
// 使い方：node tools/本人の試験.mjs   （bento-order のフォルダで）
// ・spData.ts を そのまま JS にして、にせ SharePoint（作成者は Author の Title と Id・生徒は 注文リストの 自分の行だけ読める）で動かす
// ・場面1：ログインして クラス・番号を入れた生徒が 注文 → 弁当屋さんで受け取り済 → 開きなおす → 自分の注文・ポイント・1人の個数
// ・場面2：ログインしない生徒（名前だけ）も 同じ
// ・場面3：来なかった 3回で 止まる → 事務室が 解除 → 生徒の画面で 止まりが とける
// ・場面4：ポイントは 受け取り済の あとだけ（カード206・11/19 夜 決定⑫）：注文しただけ 0 → 受け取り済 1 → 取り消し 0／来なかった 0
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

async function scene12(label, name, info) {
  reset();
  console.log("\n【" + label + "】");
  const store = new Map();
  const s1 = browser(name, store);
  await s1.init(MONTHS);
  if (info) s1.login(info);
  order(s1, D);
  await s1.flushOutbox();
  const shop = browser("DX ラボ");
  shop.by = "弁当屋さん";
  await shop.init(MONTHS);
  for (const o of shop.getOrdersByDate(D)) shop.addStatus(o.id, "受け取り済");
  await shop.flushOutbox();
  ok("事務室から見た 名前", info ? info.class + " " + info.number + "番 " + name : name, shop.getOrdersByDate(D)[0].person);
  const s2 = browser(name, store); // 同じブラウザで 開きなおす
  await s2.init(MONTHS);
  const me = s2.getUser();
  ok("開きなおした 自分の注文（今月の注文）", 1, s2.getOrdersByPerson(me).length);
  ok("ポイント（500円を受け取り済で 1）", 1, s2.getPoints(me));
  ok("1人の個数（その日の 自分の分）", 1, s2.getOrdersByPerson(me).filter((o) => o.date === D).reduce((a, o) => a + o.totalCount, 0));
}

await scene12("場面1：ログインして クラス・番号を入れた生徒", "生徒A", { account: "生徒A", class: "1年1組", number: "3", name: "生徒A" });
await scene12("場面2：ログインしない生徒（名前だけ）", "生徒B", null);

// 場面3：来なかった 3回 → 止まる → 事務室が 解除 → とける
reset();
console.log("\n【場面3：来なかった 3回で止まり、事務室の解除で とける】");
const store = new Map();
const c1 = browser("生徒C", store);
await c1.init(MONTHS);
c1.login({ account: "生徒C", class: "2年2組", number: "7", name: "生徒C" });
// その日の朝（9:00）に 注文していた 3回（いま 送るのではなく、前に 入った行として リストに入れる。
// 過ぎた日の注文を いま送ると、192番から「日が過ぎたので 送らない」になるため）
for (const d of PAST) {
  const id = "o-" + d;
  const at = new TDate(d + "T09:00:00+09:00").toISOString();
  const who = { Title: "生徒C", Id: USERS.生徒C };
  lists["注文_" + d.slice(0, 7)].push({ ID: nextId++, OrderId: id, OrderDate: d, Shop: "bento", ItemsJson: JSON.stringify([{ id: "chickennanban", name: "チキン南蛮弁当", size: "normal", price: 500, qty: 1 }]), TotalCount: 1, TotalPrice: 500, PersonClass: "2年2組", PersonNumber: "7", PersonName: "生徒C", Buyer: "student", EnteredBy: "", Created: at, Author: who });
  lists["受付_" + d.slice(0, 7)].push({ ID: nextId++, OrderId: id, OrderDate: d, LinesJson: JSON.stringify([{ id: "chickennanban", qty: 1 }]), Created: at, Author: who });
}
// カード368：数えが オフ（はじめ）なら 来なかった に しない・止めない
lists.止めた日 = [];
const off = browser("生徒C", store);
await off.init(MONTHS);
off.markNoShows();
await off.flushOutbox();
const off2 = browser("生徒C", store);
await off2.init(MONTHS);
ok("（カード368）数えが オフ なら 止まらない・来なかった 0", [false, 0, 0], [off2.isPersonStopped(off2.getUser()), off2.getOrdersByPerson(off2.getUser()).filter((o) => o.status === "来なかった").length, off2.getNoShowPeople().length]);
lists.止めた日 = [NOSHOW_ON_ROW()];
const c2 = browser("生徒C", store);
await c2.init(MONTHS);
c2.markNoShows();
await c2.flushOutbox();
const c3 = browser("生徒C", store);
await c3.init(MONTHS);
ok("生徒の画面で 止まっている", true, c3.isPersonStopped(c3.getUser()));
const office = browser("DX ラボ");
office.by = "事務室";
await office.init(MONTHS);
const people = office.getNoShowPeople().map((p) => p.person);
ok("事務室の「止まっている人」に出る", ["2年2組 7番 生徒C"], people);
office.releasePerson(people[0], "事務室");
await office.flushOutbox();
const c4 = browser("生徒C", store);
await c4.init(MONTHS);
ok("解除のあと 生徒の画面で とけている", false, c4.isPersonStopped(c4.getUser()));

// 場面4：ポイントは 受け取り済の あとだけ（決定⑫）
reset();
console.log("\n【場面4：ポイントは 受け取り済の あとだけ（取り消し・来なかった では たまらない／もどる）】");
{
  const store4 = new Map();
  const d1 = browser("生徒D", store4);
  await d1.init(MONTHS);
  d1.login({ account: "生徒D", class: "3年1組", number: "4", name: "生徒D" });
  order(d1, D);
  await d1.flushOutbox();
  ok("注文しただけ（まだ 受け取っていない）→ 0ポイント", 0, d1.getPoints(d1.getUser()));
  // 前に 来なかった 注文（11/12・その日の朝に 入った行）→ 13:00 を すぎて「来なかった」
  const at = new TDate(PAST[2] + "T09:00:00+09:00").toISOString();
  const who = { Title: "生徒D", Id: USERS.生徒D };
  lists["注文_" + PAST[2].slice(0, 7)].push({ ID: nextId++, OrderId: "o-d-1112", OrderDate: PAST[2], Shop: "bento", ItemsJson: JSON.stringify([{ id: "chickennanban", name: "チキン南蛮弁当", size: "normal", price: 500, qty: 1 }]), TotalCount: 1, TotalPrice: 500, PersonClass: "3年1組", PersonNumber: "4", PersonName: "生徒D", Buyer: "student", EnteredBy: "", Created: at, Author: who });
  lists["受付_" + PAST[2].slice(0, 7)].push({ ID: nextId++, OrderId: "o-d-1112", OrderDate: PAST[2], LinesJson: JSON.stringify([{ id: "chickennanban", qty: 1 }]), Created: at, Author: who });
  const shop = browser("DX ラボ");
  shop.by = "弁当屋さん";
  await shop.init(MONTHS);
  shop.markNoShows();
  const o24 = shop.getOrdersByDate(D)[0];
  shop.addStatus(o24.id, "受け取り済");
  await shop.flushOutbox();
  const d2 = browser("生徒D", store4);
  await d2.init(MONTHS);
  ok("来なかった 注文は 0・受け取り済の 注文で 1ポイント", 1, d2.getPoints(d2.getUser()));
  ok("事務室から見ても 1ポイント", 1, shop.getPoints(o24.person));
  const office = browser("DX ラボ");
  office.by = "事務室";
  await office.init(MONTHS);
  office.addStatus(o24.id, "取り消し", { by: "事務室" }); // 受け取り済の あとで 取り消し（まちがい・返金 など）
  await office.flushOutbox();
  const d3 = browser("生徒D", store4);
  await d3.init(MONTHS);
  ok("受け取り済の あとで 取り消し → 0ポイント（もどる）", 0, d3.getPoints(d3.getUser()));
  const o12 = d3.getOrders().find((o) => o.id === "o-d-1112");
  ok("11/12 は「来なかった」のまま", "来なかった", o12 && o12.status);
}

// 場面5：事務室の「代わりに注文」が 本人の「注文したもの」に出て、本人が 取り消せる。ほかの生徒には 出ない（カード246）
reset();
console.log("\n【場面5：事務室の 代わりの注文が 本人だけに 見え、本人が 取り消せる】");
{
  // 生徒A（1年1組 12番）は 前に 1回 自分で 注文している（事務室が 本人の ID を 知るため）
  const at = new TDate(PAST[0] + "T09:00:00+09:00").toISOString();
  const who = { Title: "生徒A", Id: USERS.生徒A };
  lists["注文_" + PAST[0].slice(0, 7)].push({ ID: nextId++, OrderId: "o-a-1110", OrderDate: PAST[0], Shop: "bento", ItemsJson: JSON.stringify([{ id: "chickennanban", name: "チキン南蛮弁当", size: "normal", price: 500, qty: 1 }]), TotalCount: 1, TotalPrice: 500, PersonClass: "1年1組", PersonNumber: "12", PersonName: "生徒A", Buyer: "student", EnteredBy: "", Created: at, Author: who });
  lists["受付_" + PAST[0].slice(0, 7)].push({ ID: nextId++, OrderId: "o-a-1110", OrderDate: PAST[0], LinesJson: JSON.stringify([{ id: "chickennanban", qty: 1 }]), Created: at, Author: who });
  const office = browser("DX ラボ");
  office.by = "事務室";
  await office.init(MONTHS);
  office.addOrders({ shop: "bento", date: D, items: [{ id: "chickennanban", name: "チキン南蛮弁当", size: "large", price: 500, qty: 1 }], totalCount: 1, totalPrice: 500,
    person: "1年1組 12番", personClass: "1年1組", personNumber: "12", personName: "", buyer: "", enteredBy: "事務室" });
  await office.flushOutbox();
  const tk = lists["受付_" + M].find((r) => r.OrderDate === D);
  ok("受付に 本人の ID（ForUser）・名前は 書かない", [USERS.生徒A, undefined, undefined], [tk && tk.ForUser, tk && tk.PersonClass, tk && tk.PersonName]);
  const storeA = new Map();
  const a1 = browser("生徒A", storeA);
  await a1.init(MONTHS);
  a1.login({ account: "生徒A", class: "1年1組", number: "12", name: "生徒A" });
  const a2 = browser("生徒A", storeA);
  await a2.init(MONTHS);
  const mine = a2.getOrdersByPerson(a2.getUser()).filter((o) => o.date === D);
  ok("本人の「注文したもの」に出る（大盛り・事務室）", [1, "large", "事務室"], [mine.length, mine[0] && mine[0].items[0].size, mine[0] && mine[0].enteredBy]);
  const b1 = browser("生徒B");
  await b1.init(MONTHS);
  b1.login({ account: "生徒B", class: "1年1組", number: "13", name: "生徒B" });
  const b2 = browser("生徒B");
  await b2.init(MONTHS);
  ok("ほかの生徒の画面には 出ない", 0, b2.getOrders().filter((o) => o.date === D).length);
  if (mine[0]) a2.addStatus(mine[0].id, "取り消し");
  await a2.flushOutbox();
  const office2 = browser("DX ラボ");
  await office2.init(MONTHS);
  const seen = office2.getOrdersByDate(D)[0];
  ok("本人が 取り消す → 事務室でも 取り消し", "取り消し", seen && seen.status);
  const a3 = browser("生徒A", storeA);
  await a3.init(MONTHS);
  const again = a3.getOrdersByPerson(a3.getUser()).find((o) => o.date === D);
  ok("本人の画面でも 取り消し", "取り消し", again && again.status);
}

console.log("\n" + (bad === 0 ? "ぜんぶ ○" : bad + "件 ×"));

// カード384：数えが オフの あいだ、事務室が 手で 入れた「来なかった」は 事務室だけ（生徒の 画面は かえない）
console.log("");
console.log("【カード384：事務室が 入れた 来なかった（数え オフ）】");
{
  reset();
  lists.止めた日 = []; // 数えは オフ（はじめの まま）
  const store = new Map();
  const s = browser("生徒D", store);
  await s.init(MONTHS);
  s.login({ account: "生徒D", class: "3年3組", number: "8", name: "生徒D" });
  const d0 = PAST[0];
  const at = new TDate(d0 + "T09:00:00+09:00").toISOString();
  const who = { Title: "生徒D", Id: USERS.生徒D };
  lists["注文_" + d0.slice(0, 7)].push({ ID: nextId++, OrderId: "o-x384", OrderDate: d0, Shop: "bento", ItemsJson: JSON.stringify([{ id: "chickennanban", name: "チキン南蛮弁当", size: "normal", price: 500, qty: 1 }]), TotalCount: 1, TotalPrice: 500, PersonClass: "3年3組", PersonNumber: "8", PersonName: "生徒D", Buyer: "student", Created: at, Author: who });
  lists["受付_" + d0.slice(0, 7)].push({ ID: nextId++, OrderId: "o-x384", OrderDate: d0, LinesJson: JSON.stringify([{ id: "chickennanban", qty: 1 }]), Created: at, Author: who });
  const off = browser("DX ラボ"); off.by = "事務室";
  await off.init(MONTHS);
  off.addStatus("o-x384", "来なかった", { by: "事務室" });
  await off.flushOutbox();
  const off2 = browser("DX ラボ"); await off2.init(MONTHS);
  const s2 = browser("生徒D", store); await s2.init(MONTHS);
  const mineD = s2.getOrdersByPerson(s2.getUser()).find((o) => o.id === "o-x384");
  ok("事務室では 来なかった・止まらない", ["来なかった", false], [(off2.getOrders().find((o) => o.id === "o-x384") || {}).status, off2.isPersonStopped("3年3組 8番 生徒D")]);
  ok("生徒の 画面は かわらない（来なかった に ならない）", true, !!mineD && mineD.status !== "来なかった");
}

console.log(bad === 0 ? "（カード384 まで ○）" : bad + "件 ×");

// 何も 付けない ときは、ほかの 時刻でも 自分を 動かす（カード287）
if (!process.env.NOW_AT) {
  const { spawnSync } = await import("node:child_process");
  const today = dayKeyOf(new RealDate());
  console.log("\n【ほかの 時刻でも（カード287）】");
  for (const t of ["00:00:30", "00:30:00", "10:44:00", "10:46:00", "23:59:00"]) {
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], { env: { ...process.env, NOW_AT: today + "T" + t }, encoding: "utf8", timeout: 900000 });
    const good = r.status === 0;
    if (!good) bad += 1;
    console.log("  " + (good ? "○" : "×") + " " + t + "：" + String(r.stdout || "").trim().split("\n").slice(-1)[0]);
  }
}
process.exit(bad === 0 ? 0 : 1);

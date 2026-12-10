// 値段の履歴・先生の分・ポイントのまとめ を 注文の日の形で のこす試験（カード224・11/20 先生の決定）
// 使い方：node tools/履歴の試験.mjs   （bento-order のフォルダで）
// ・spData.ts を そのまま JS にして、にせ SharePoint（グループ・持ち主・作成者 つき）で動かす
// ・場面1：値段を 500 → 550円に かえる行を 足すと、かえる前の日の注文は 500円・あとは 550円（メニューも 550円）
// ・場面2：先生の注文を 事務室の画面が 確かめたあと、先生グループから 外しても 前の注文は 先生の分のまま。代わりの注文も 同じ
//          生徒は「確かめ」の リストに 足せない（403・本物の 権限と 同じ）
// ・場面3：4か月前に ためた ポイントが 3か月分しか 読まない画面でも のこる（持ち主・生徒の画面とも）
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

const two = (n) => String(n).padStart(2, "0");
const dayOf = (d) => d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate());
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d; };
const monthAgo = (n) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - n); return dayOf(d).slice(0, 7); };
const NOW_MONTHS = [monthAgo(1), monthAgo(0), monthAgo(-1)];
const TODAY = dayOf(new Date());

const USERS = { "DX ラボ": 1, 事務室X: 41, 先生T: 31, 生徒S: 21, 生徒U: 22 };
const GROUPS = { お弁当_先生: [31], お弁当_事務室: [41], お弁当_弁当屋さん: [] };
const OWNERS = [1];

const schemaCtx = vm.createContext({});
const loadIn = (ctx, code, deps) => { const module = { exports: {} }; vm.runInContext("(function (exports, require, module) {" + code + "\n})", ctx)(module.exports, (n) => deps[n], module); return module.exports; };
const SCHEMA = loadIn(schemaCtx, SRC.schema, {});
const defOf = (title) => SCHEMA.LISTS.find((d) => d.title === title.replace(/_\d{4}-\d{2}$/, ""));

let lists, nextId;
function reset() {
  nextId = 1;
  lists = {
    メニュー: [{ ID: nextId++, Title: "チキン南蛮弁当", ItemId: "chickennanban", Price: 500, Shop: "bento", Category: "bento", SortOrder: 1, Created: "2026-01-01T00:00:00Z", Author: { Title: "DX ラボ", Id: 1 } }],
  };
  GROUPS.お弁当_先生 = [31];
  GROUPS.お弁当_事務室 = [41];
}
const list = (t) => (lists[t] = lists[t] || []);
async function fake(method, url, user, body) {
  const res = (status, obj = {}) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => null }, json: async () => JSON.parse(JSON.stringify(obj)) });
  const u = decodeURIComponent(url);
  const uid = USERS[user];
  if (u.includes("/_api/web/currentuser/groups")) return res(200, { value: Object.keys(GROUPS).filter((g) => GROUPS[g].includes(uid)).map((g, i) => ({ Id: 100 + i, Title: g })) });
  if (u.includes("/_api/web/currentuser")) return res(200, { Id: uid });
  if (u.includes("/_api/web/associatedownergroup/users")) return res(200, { value: OWNERS.map((Id) => ({ Id, Title: "" })) });
  const g = u.match(/sitegroups\/getbyname\('(.+?)'\)\/users/);
  if (g) return GROUPS[g[1]] ? res(200, { value: GROUPS[g[1]].map((Id) => ({ Id, Title: "" })) }) : res(404);
  const m = u.match(/lists\/getbytitle\('(.+?)'\)\/items/);
  if (!m) return res(404);
  const t = m[1].replace(/''/g, "'");
  const def = defOf(t);
  if (!def) return res(404);
  if (method === "GET") {
    let rows = list(t);
    if (def.studentAdds && !def.allRead && !OWNERS.includes(uid) && !GROUPS.お弁当_事務室.includes(uid)) rows = rows.filter((r) => r.Author.Id === uid); // 自分の行だけ 読める（事務室は ぜんぶ 読める）
    const f = u.match(/\$filter=(\w+) (eq|ge) '([^']+)'/);
    if (f) rows = rows.filter((r) => (f[2] === "eq" ? String(r[f[1]]) === f[3] : String(r[f[1]]) >= f[3]));
    return res(200, { value: rows });
  }
  // 生徒（持ち主・グループの人 でない）は「足すだけ」の リストにしか 足せない（本物の 権限と 同じ）
  if (!def.studentAdds && !OWNERS.includes(uid) && !GROUPS.お弁当_事務室.includes(uid)) return res(403);
  const row = { ...JSON.parse(body), ID: nextId++, Created: new Date().toISOString(), Author: { Title: user, Id: uid } };
  list(t).push(row);
  return res(201, row);
}
function browser(name, owner = false) {
  const store = new Map();
  const localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const http = { get: (url) => fake("GET", url, name), post: (url, _c, o) => fake("POST", url, name, o && o.body) };
  const ctx = vm.createContext({ localStorage, console, Promise, JSON, Date, Math, setTimeout, encodeURIComponent });
  const schema = loadIn(ctx, SRC.schema, {});
  const sp = loadIn(ctx, SRC.sp, { "@microsoft/sp-http": { SPHttpClient: { configurations: { v1: {} } } }, "./listSchema": schema });
  const d = new sp.SpData(http, "https://fake.example/sites/test", { displayName: name, loginName: name });
  if (owner) d.readsAllOrders = true;
  return d;
}
// 前に 入った 注文の行（いま 送るのではなく リストに 入れる）
function putOrder({ id, date, created, who, cls = "", no = "", buyer = "student", entered = "", qty = 1 }) {
  const author = { Title: who, Id: USERS[who] };
  const m = date.slice(0, 7);
  list("注文_" + m).push({ ID: nextId++, OrderId: id, OrderDate: date, Shop: "bento", ItemsJson: JSON.stringify([{ id: "chickennanban", name: "チキン南蛮弁当", size: "normal", price: 1, qty }]), TotalCount: qty, TotalPrice: 1, PersonClass: cls, PersonNumber: no, PersonName: entered ? "" : who, Buyer: buyer, EnteredBy: entered, Created: created, Author: author });
  list("受付_" + m).push({ ID: nextId++, OrderId: id, OrderDate: date, LinesJson: JSON.stringify([{ id: "chickennanban", qty }]), Created: created, Author: author });
}
const putStatus = (id, date, status) => list("状態の記録_" + date.slice(0, 7)).push({ ID: nextId++, OrderId: id, OrderDate: date, Status: status, By: "弁当屋さん", Created: new Date(date + "T03:00:00Z").toISOString(), Author: { Title: "DX ラボ", Id: 1 } });

let bad = 0;
const ok = (label, expected, actual) => { const good = JSON.stringify(expected) === JSON.stringify(actual); if (!good) bad += 1; console.log("  " + (good ? "○" : "×") + " " + label + (good ? "" : "（答え " + JSON.stringify(expected) + " ／ 画面 " + JSON.stringify(actual) + "）")); };
const find = (d, id) => d.getOrders().find((o) => o.id === id);

// ---- 場面1：値段の履歴 ----
reset();
console.log("\n【場面1：値段を 500 → 550円に かえる行を 足す】");
const before = dayOf(daysAgo(6)), changeDay = dayOf(daysAgo(3)), after = dayOf(daysAgo(1));
putOrder({ id: "o-before", date: before, created: new Date(before + "T00:30:00Z").toISOString(), who: "生徒S", cls: "1年1組", no: "3", qty: 2 });
putOrder({ id: "o-after", date: after, created: new Date(after + "T00:30:00Z").toISOString(), who: "生徒S", cls: "1年1組", no: "3", qty: 2 });
list("値段の履歴").push({ ID: nextId++, ItemId: "chickennanban", Price: 550, FromDate: changeDay, Created: new Date().toISOString(), Author: { Title: "DX ラボ", Id: 1 } });
const o1 = browser("DX ラボ", true);
await o1.init(NOW_MONTHS);
ok("かえる前の日の注文（2個）＝ 1,000円", 1000, find(o1, "o-before") && find(o1, "o-before").totalPrice);
ok("かえた あとの注文（2個）＝ 1,100円", 1100, find(o1, "o-after") && find(o1, "o-after").totalPrice);
ok("メニューの 値段＝ 550円", 550, o1.getMenu ? o1.getMenu().find((x) => x.id === "chickennanban").price : (o1.menu || []).find((x) => x.id === "chickennanban").price);
const s1 = browser("生徒S");
await s1.init(NOW_MONTHS);
s1.login({ account: "生徒S", class: "1年1組", number: "3", name: "生徒S" });
s1.addOrders({ shop: "bento", date: TODAY, items: [{ id: "chickennanban", name: "チキン南蛮弁当", size: "normal", price: 500, qty: 1 }], totalCount: 1, totalPrice: 500 });
await s1.flushOutbox();
const s1b = browser("生徒S");
await s1b.init(NOW_MONTHS);
ok("今日の 新しい注文は 550円", [550], s1b.getOrders().filter((o) => o.date === TODAY).map((o) => o.totalPrice));
ok("生徒の画面でも 前の注文は 1,000円のまま", 1000, find(s1b, "o-before") && find(s1b, "o-before").totalPrice);

// ---- 場面2：先生の分・代わりの注文 ----
reset();
console.log("\n【場面2：先生グループから 外しても 前の注文は 先生の分】");
const t0 = new Date().toISOString();
putOrder({ id: "o-teacher", date: TODAY, created: t0, who: "先生T", buyer: "staff" });
putOrder({ id: "o-proxy", date: TODAY, created: t0, who: "事務室X", cls: "2年1組", no: "5", entered: "事務室" });
putOrder({ id: "o-old", date: dayOf(daysAgo(2)), created: new Date(daysAgo(2)).toISOString(), who: "先生T", buyer: "staff" }); // この しくみの前の注文（確かめていない）
putOrder({ id: "o-sneak", date: TODAY, created: t0, who: "生徒U", buyer: "student" });
const off1 = browser("事務室X");
await off1.init(NOW_MONTHS);
await off1.flushOutbox();
ok("確かめの行が 1行 入った", 1, list("注文の確かめ_" + TODAY.slice(0, 7)).length);
ok("事務室の画面：先生の注文は 先生の分", "staff", find(off1, "o-teacher").buyer);
ok("事務室の画面：代わりの注文は クラス＋番号", "2年1組 5番", find(off1, "o-proxy").person);
// 年度がわり：先生T を 先生グループから、事務室X を 事務室グループから 外す
GROUPS.お弁当_先生 = [];
GROUPS.お弁当_事務室 = [];
const own2 = browser("DX ラボ", true);
await own2.init(NOW_MONTHS);
ok("外したあと：前の注文は 先生の分のまま", "staff", find(own2, "o-teacher").buyer);
ok("外したあと：代わりの注文は クラス＋番号のまま", "2年1組 5番", find(own2, "o-proxy").person);
ok("確かめていない 古い注文は 今までどおり（いまの グループ）", "student", find(own2, "o-old").buyer);
ok("生徒の注文は 生徒の分", "student", find(own2, "o-sneak").buyer);
const r403 = await fake("POST", "https://fake.example/sites/test/_api/web/lists/getbytitle('注文の確かめ_" + TODAY.slice(0, 7) + "')/items", "生徒U", JSON.stringify({ ChecksJson: "{}" }));
ok("生徒は 確かめの リストに 足せない（403）", 403, r403.status);

// ---- 場面3：ポイントのまとめ ----
reset();
console.log("\n【場面3：4か月前に ためた ポイントが のこる】");
const m4 = monthAgo(4);
for (let i = 0; i < 3; i++) {
  const date = m4 + "-1" + i;
  putOrder({ id: "o-m4-" + i, date, created: new Date(date + "T00:30:00Z").toISOString(), who: "生徒S", cls: "1年1組", no: "3" });
  putStatus("o-m4-" + i, date, "受け取り済");
}
// 4か月前の 次の月に 持ち主が 開いた（その月を 読む はんいに 入れて）→ まとめが のこる
const own3 = browser("DX ラボ", true);
await own3.init([m4, monthAgo(3), monthAgo(2)]);
await own3.flushOutbox();
ok("まとめの行が 足された", 1, list("ポイントのまとめ").filter((r) => r.SumMonth === m4).length);
ok("まとめ：1年1組 3番 は 3ポイント", 3, (JSON.parse((list("ポイントのまとめ").find((r) => r.SumMonth === m4) || {}).PointsJson || "{}"))["1年1組 3番"]);
const own4 = browser("DX ラボ", true);
await own4.init(NOW_MONTHS); // いま（3か月分だけ 読む）
ok("持ち主の画面：4か月前の ポイントが のこる", 3, own4.getPoints("1年1組 3番 生徒S"));
own4.usePoints === undefined || ok("使うと 引かれる（20 たまっていないので 使えない）", false, own4.usePoints("1年1組 3番 生徒S", "事務室"));
const s3 = browser("生徒S");
await s3.init(NOW_MONTHS);
s3.login({ account: "生徒S", class: "1年1組", number: "3", name: "生徒S" });
ok("生徒の画面：4か月前の ポイントが のこる", 3, s3.getPoints(s3.getUser()));
const own5 = browser("DX ラボ", true);
await own5.init([m4, monthAgo(3), monthAgo(2)]);
await own5.flushOutbox();
ok("同じ まとめは 2回 足さない", 1, list("ポイントのまとめ").filter((r) => r.SumMonth === m4).length);
const r403b = await fake("POST", "https://fake.example/sites/test/_api/web/lists/getbytitle('ポイントのまとめ')/items", "生徒S", JSON.stringify({ SumMonth: m4, PointsJson: "{}" }));
ok("生徒は まとめの リストに 足せない（403）", 403, r403b.status);

console.log("\n" + (bad === 0 ? "ぜんぶ ○" : "× が " + bad + "こ あります"));
process.exit(bad === 0 ? 0 : 1);

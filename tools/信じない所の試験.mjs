// 生徒が書ける値を そのまま信じている 5つの穴が、本当に起きるかの試験（カード190・添削 高7）
// 使い方：node tools/信じない所の試験.mjs   （bento-order のフォルダで）
// ・直す前の いまの部品で「穴が起きる」ことを たしかめる（○＝穴が起きた）。直したら ×（＝穴がふさがった）になるよう 逆にする
// ・にせ SharePoint：生徒は 注文・受付・状態の記録 に 足せる（追加だけ）。注文は 自分の行だけ読める。作成者（Author）は SharePoint が付ける＝信じてよい
// ・生徒は 部品を通さず、Console などから じかに 行を足せる、という前提（悪いことをする人）
// ・カード286（11/24 0時すぎに ×）：前は 注文の日を "2026-11-24" に 決めていたので、その日に なると「今日の分を 8:00 より前に 注文」＝
//   締め切りで ぜんぶ 取り消しに なり、穴と まちがえていた（試験の まちがい・本物の 穴では ない）。
//   → 注文の日は「今の 次の日」。NOW_AT（例 2026-11-24T00:10:00）で にせの 時計にでき、何も 付けないときは
//     今の 時刻の あと 0:00・0:30・10:44・10:46・23:59 でも 自分を 動かして、どの 時刻でも 同じ 結果か 確かめる
import fs from "node:fs";
import { spawnSync } from "node:child_process";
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
// にせの 時計（NOW_AT が あるとき）：その 時刻から 進む Date。spData（vm の中）と にせ SharePoint の 両方で 使う
const RealDate = Date;
const NOW_AT = process.env.NOW_AT ? new RealDate(process.env.NOW_AT).getTime() : 0;
const START = RealDate.now();
class TDate extends RealDate {
  constructor(...a) { if (a.length === 0 && NOW_AT) super(NOW_AT + (RealDate.now() - START)); else super(...a); }
  static now() { return NOW_AT ? NOW_AT + (RealDate.now() - START) : RealDate.now(); }
}
const pad = (n) => String(n).padStart(2, "0");
const key = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const NEXT = new TDate(TDate.now() + 24 * 60 * 60 * 1000);
const D = key(NEXT); // 注文の日：今の 次の日（どの 時刻でも 注文できる 日）
const M = D.slice(0, 7);
const USERS = { "DX ラボ": 1, 生徒A: 21, 生徒X: 99, 先生T: 50 };
// SharePoint のグループ（カード207）：先生は 先生T だけ。事務室・弁当屋さんは 持ち主（DX ラボ）。null にすると「グループが無い」（404）
let GROUPS = null;
const GROUPS_ON = () => ({ お弁当_先生: [USERS.先生T], お弁当_事務室: [USERS["DX ラボ"]], お弁当_弁当屋さん: [USERS["DX ラボ"]] });

let lists, nextId;
function reset() {
  nextId = 1;
  const owner = { Title: "DX ラボ", Id: 1 };
  lists = {
    メニュー: [{ ID: nextId++, Title: "チキン南蛮弁当", ItemId: "chickennanban", Price: 500, Shop: "bento", Category: "bento", SortOrder: 1, Created: new TDate().toISOString(), Author: owner }],
    上限: [{ ID: nextId++, Title: D, LimitDate: D, LimitsJson: JSON.stringify({ chickennanban: 20 }), Created: new TDate().toISOString(), Author: owner }],
    売り切れ: [], 止めた日: [], 来なかったの解除: [], ポイント使用: [],
    ["注文_" + M]: [], ["受付_" + M]: [], ["状態の記録_" + M]: [],
  };
}
async function fake(method, url, user, body) {
  const res = (status, obj = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => JSON.parse(JSON.stringify(obj)) });
  const u = decodeURIComponent(url);
  // グループ（カード207）：自分の入っているグループは だれでも 読める。グループの人の一覧は 持ち主だけ（生徒は 403）
  if (u.includes("/_api/web/currentuser/groups")) return res(200, { value: Object.entries(GROUPS || {}).filter(([, ids]) => ids.includes(USERS[user])).map(([Title], i) => ({ Id: 100 + i, Title })) });
  const g = u.match(/sitegroups\/getbyname\('(.+?)'\)\/users/);
  if (g) { if (!GROUPS || !GROUPS[g[1]]) return res(404); if (user !== "DX ラボ") return res(403); return res(200, { value: GROUPS[g[1]].map((Id) => ({ Id, Title: "" })) }); }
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
function browser(name, store = new Map()) {
  const localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const http = { get: (url) => fake("GET", url, name), post: (url, _c, o) => fake("POST", url, name, o && o.body) };
  const ctx = vm.createContext({ localStorage, console, Promise, JSON, Date: TDate, Math, setTimeout, encodeURIComponent });
  const load = (code, deps) => { const module = { exports: {} }; vm.runInContext("(function (exports, require, module) {" + code + "\n})", ctx)(module.exports, (n) => deps[n], module); return module.exports; };
  const schema = load(SRC.schema, {});
  const sp = load(SRC.sp, { "@microsoft/sp-http": { SPHttpClient: { configurations: { v1: {} } } }, "./listSchema": schema });
  const d = new sp.SpData(http, "https://fake.example/sites/test", { displayName: name, loginName: name });
  if (name === "DX ラボ") d.readsAllOrders = true; // 持ち主は ぜんぶの注文を 読む画面（部品の BentoOrderWebPart と同じ・カード223）
  return d;
}
// 生徒が 部品を通さず じかに 行を足す（Console から REST を呼ぶのと同じ）
const raw = (user, list, fields) => fake("POST", "https://fake.example/sites/test/_api/web/lists/getbytitle('" + list + "')/items", user, JSON.stringify(fields));
const line = { id: "chickennanban", name: "チキン南蛮弁当", size: "normal", price: 500, qty: 1 };
const orderOf = (d) => d.addOrders({ shop: "bento", date: D, items: [line], totalCount: 1, totalPrice: 500 });
const results = [];
const hole = (no, name, happened, detail, where) => { results.push({ no, name, happened, detail, where }); console.log((happened ? "○ 穴が起きた" : "× 起きなかった") + "　" + no + " " + name + "（" + detail + "）"); };
// 直したあとも 今までどおり 動くかの 確かめ（✗ なら 直しすぎ）
let badChecks = 0;
const check = (label, expected, actual) => { const ok = JSON.stringify(expected) === JSON.stringify(actual); if (!ok) badChecks += 1; console.log("　" + (ok ? "✓" : "✗") + " 確かめ：" + label + (ok ? "" : "（答え " + JSON.stringify(expected) + " ／ 部品 " + JSON.stringify(actual) + "）")); };
GROUPS = GROUPS_ON(); // ふだんは グループあり（カード207）

// 1 なりすまし：EnteredBy＋クラス番号を 自分で書くと、ほかの生徒の注文になる
reset();
await raw("生徒X", "注文_" + M, { Title: "x", OrderId: "o-nari", OrderDate: "2026-11-10", Shop: "bento", ItemsJson: JSON.stringify([line]), TotalCount: 1, TotalPrice: 500, PersonClass: "1年1組", PersonNumber: "3", PersonName: "", Buyer: "student", EnteredBy: "事務室" });
let office = browser("DX ラボ");
await office.init([M]);
const o1 = office.getOrders().find((o) => o.id === "o-nari");
hole(1, "EnteredBy＋クラス番号で ほかの生徒（1年1組 3番）に なりすます", !!o1 && o1.person === "1年1組 3番", "事務室から見た 注文の人：" + (o1 && o1.person) + "・作成者は 生徒X", "src/data/spData.ts orderFromItem（EnteredBy があれば クラス＋番号）");

// 2 先生になる：このブラウザの記録に role: staff を書く／注文の Buyer に staff と じかに書く → 先生の分（月末に請求・来なかったにならない）
// カード207：先生かどうかは SharePoint のグループ（お弁当_先生）で決める → 事務室の画面で 生徒X の注文が 先生の分に ならなければ ふさがった
reset();
const store2 = new Map();
const x2 = browser("生徒X", store2);
await x2.init([M]);
x2.login({ account: "生徒X", class: "", number: "", name: "生徒X", role: "staff" });
orderOf(x2);
await x2.flushOutbox();
await raw("生徒X", "注文_" + M, { Title: "x", OrderId: "o-staff-raw", OrderDate: D, Shop: "bento", ItemsJson: JSON.stringify([line]), TotalCount: 1, TotalPrice: 500, PersonClass: "", PersonNumber: "", PersonName: "生徒X", Buyer: "staff", EnteredBy: "" });
const t2 = browser("先生T");
await t2.init([M]);
orderOf(t2); // 本当の先生（ブラウザの記録に role は 書いていない）
await t2.flushOutbox();
const a2 = browser("生徒A");
await a2.init([M]);
orderOf(a2);
await a2.flushOutbox();
office = browser("DX ラボ");
await office.init([M]);
const byAuthor = (name) => office.getOrders().filter((o) => lists["注文_" + M].some((r) => r.OrderId === o.id && r.Author.Title === name)).map((o) => o.buyer || "student");
const xs = byAuthor("生徒X");
hole(2, "role: staff・Buyer: staff を自分で書いて 先生の分（月末に請求）にする", xs.includes("staff"), "事務室から見た 生徒X の注文 " + xs.length + "件：" + xs.join("・"), "src/data/spData.ts buyerOf・roleOf（グループで決める）");
check("先生のグループの人（先生T）の注文は 先生の分", ["staff"], byAuthor("先生T"));
check("ふつうの生徒（生徒A）の注文は 生徒の分", ["student"], byAuthor("生徒A"));
check("先生T の画面では 自分は先生（role）", "staff", t2.getUserInfo().role);
check("生徒X の画面では ブラウザの記録が staff でも 先生でない", null, x2.getUserInfo().role ?? null);
// グループが無いサイト：止まらずに 今までどおり（ブラウザの記録・Buyer）
reset();
GROUPS = null;
const x2b = browser("生徒X", new Map());
await x2b.init([M]);
x2b.login({ account: "生徒X", class: "", number: "", name: "生徒X", role: "staff" });
orderOf(x2b);
await x2b.flushOutbox();
office = browser("DX ラボ");
await office.init([M]);
check("グループが無いサイトでも 開ける・今までどおり（ブラウザの記録で 先生の分）", ["staff"], byAuthor("生徒X"));
check("グループが無いことが 分かる（持ち主の画面の ⚠ に使う）", 3, office.missingGroups.length);
GROUPS = GROUPS_ON(); // ここから先は グループあり

// 3 金額：値段を 自分で書く（0円で 注文・999円で ポイント）
reset();
await raw("生徒X", "注文_" + M, { Title: "x", OrderId: "o-yen", OrderDate: D, Shop: "bento", ItemsJson: JSON.stringify([{ ...line, price: 0 }]), TotalCount: 1, TotalPrice: 0, PersonClass: "", PersonNumber: "", PersonName: "生徒X", Buyer: "student", EnteredBy: "" });
// 999円（ポイントを取る）・メニューに無い品・個数が おかしい行 も（カード209）
await raw("生徒X", "注文_" + M, { Title: "x", OrderId: "o-yen999", OrderDate: D, Shop: "bento", ItemsJson: JSON.stringify([{ ...line, price: 999 }, { id: "nai", name: "ない品", price: 0, qty: 5 }, { ...line, qty: -3 }]), TotalCount: 1, TotalPrice: 999, PersonClass: "", PersonNumber: "", PersonName: "生徒X", Buyer: "student", EnteredBy: "" });
const a3 = browser("生徒A");
await a3.init([M]);
a3.addOrders({ shop: "bento", date: D, items: [line, { ...line, size: "large" }], totalCount: 2, totalPrice: 1000 }); // ふつうの注文（画面から）
await a3.flushOutbox();
office = browser("DX ラボ");
await office.init([M]);
const o3 = office.getOrders().find((o) => o.id === "o-yen");
const o3b = office.getOrders().find((o) => o.id === "o-yen999");
const o3a = office.getOrders().find((o) => lists["注文_" + M].some((r) => r.OrderId === o.id && r.Author.Title === "生徒A"));
const yen3 = [o3 && o3.totalPrice, o3b && o3b.totalPrice];
hole(3, "値段を 自分で書く（500円の品を 0円・999円）", yen3[0] === 0 || yen3[1] === 999, "事務室から見た 金額：" + yen3.join("円・") + "円（メニューは 500円）", "src/data/spData.ts orderFromItem（TotalPrice・ItemsJson の price を そのまま）");
let bad3 = 0;
const check3 = (label, expected, actual) => { const ok = JSON.stringify(expected) === JSON.stringify(actual); if (!ok) bad3 += 1; console.log("　" + (ok ? "✓" : "✗") + " 確かめ：" + label + (ok ? "" : "（答え " + JSON.stringify(expected) + " ／ 部品 " + JSON.stringify(actual) + "）")); };
check3("メニューに無い品・個数が おかしい行は 数えない（999円の注文は 1個 500円）", [1, 500], [o3b && o3b.totalCount, o3b && o3b.totalPrice]);
check3("ふつうの注文（普通1＋大盛り1）は 前と同じ 2個 1,000円", [2, 1000], [o3a && o3a.totalCount, o3a && o3a.totalPrice]);
check3("名前も メニューから（ない品は 出ない）", ["チキン南蛮弁当"], o3b ? o3b.items.map((l) => l.name) : []);
// カード219 ③：個数は 1〜3 の整数だけ・同じ品×同じ量の 重複行は とばす
await raw("生徒X", "注文_" + M, { Title: "x", OrderId: "o-qty", OrderDate: D, Shop: "bento", ItemsJson: JSON.stringify([{ ...line, qty: 1.5 }, { ...line, qty: 0 }, { ...line, qty: 9 }, { ...line, qty: 1 }, { ...line, qty: 2 }, { ...line, size: "large", qty: 1 }]), TotalCount: 1, TotalPrice: 0, PersonClass: "", PersonNumber: "", PersonName: "生徒X", Buyer: "student", EnteredBy: "" });
{
  const oq = browser("DX ラボ");
  await oq.init([M]);
  const q = oq.getOrders().find((o) => o.id === "o-qty");
  check3("小数・0・9個の行は とばし、同じ品×普通の 2行めも とばす（普通1＋大盛り1＝2個 1,000円）", [2, 1000], [q && q.totalCount, q && q.totalPrice]);
}
// 値段を かえる日に メニューの行を 足したとき：前の注文は 前の値段・あとの注文は 新しい値段
lists["メニュー"].push({ ID: nextId++, Title: "チキン南蛮弁当", ItemId: "chickennanban", Price: 550, Shop: "bento", Category: "bento", SortOrder: 1, Created: new TDate(TDate.now() + 1000).toISOString(), Author: { Title: "DX ラボ", Id: 1 } });
await new Promise((r) => setTimeout(r, 1100));
const a3b = browser("生徒A");
await a3b.init([M]);
a3b.addOrders({ shop: "bento", date: D, items: [line], totalCount: 1, totalPrice: 500 });
await a3b.flushOutbox();
office = browser("DX ラボ");
await office.init([M]);
const after3 = office.getOrders().filter((o) => lists["注文_" + M].some((r) => r.OrderId === o.id && r.Author.Title === "生徒A")).map((o) => o.totalPrice);
check3("値段を かえる前の注文は 前の値段（1,000円）・あとの注文は 新しい値段（550円）", [1000, 550], after3);
check3("値段を かえたあとも メニューに出る チキン南蛮弁当は 1つ（550円）", [["チキン南蛮弁当", 550]], office.getMenu().map((m) => [m.name, m.price]));
if (bad3) process.exitCode = 1;

// 4 にせの受付：受付に 999個 の行を足すと、その日が 売り切れになり、ほかの人の注文が 取り消される
reset();
await raw("生徒X", "受付_" + M, { Title: D, OrderId: "o-fake", OrderDate: D, LinesJson: JSON.stringify([{ id: "chickennanban", qty: 999 }]) });
const a4 = browser("生徒A");
await a4.init([M]);
const left4 = (a4.getLimits(D).chickennanban ?? Infinity) - a4.getOrdersByDate(D).filter((o) => o.status !== "取り消し").reduce((s, o) => s + o.items.reduce((q, l) => q + l.qty, 0), 0);
// 999個の にせの受付は 上限で「こえた」側だが、画面の「のこり」（受付から数える・179番）には 数えられて マイナスになる → だれも 画面で 注文できない
// さらに 上限ちょうど（20個）の にせの受付を 足すと、送った人も「売り切れでした」で 取り消される
await raw("生徒X", "受付_" + M, { Title: D, OrderId: "o-fake2", OrderDate: D, LinesJson: JSON.stringify([{ id: "chickennanban", qty: 20 }]) });
const a4b = browser("生徒A");
await a4b.init([M]);
orderOf(a4b);
await a4b.flushOutbox();
const canceled4 = lists["状態の記録_" + M].some((r) => r.By === "売り切れ");
hole(4, "にせの受付（999個・20個）を足して その日を 売り切れにする", canceled4 || left4 < 0, "999個の受付だけで 画面の のこり " + left4 + "個・20個の受付のあと 生徒A の注文が「売り切れでした」で 取り消された：" + canceled4, "src/data/spData.ts overOrders・getOrdersByDate（受付の LinesJson を そのまま）");
// カード210 の 確かめ：ふつうの受付は 今までどおり 数える
let bad4 = 0;
const check4 = (label, expected, actual) => { const ok = JSON.stringify(expected) === JSON.stringify(actual); if (!ok) bad4 += 1; console.log("　" + (ok ? "✓" : "✗") + " 確かめ：" + label + (ok ? "" : "（答え " + JSON.stringify(expected) + " ／ 部品 " + JSON.stringify(actual) + "）")); };
const used4 = (d) => d.getOrdersByDate(D).filter((o) => o.status !== "取り消し").reduce((s, o) => s + o.items.reduce((q, l) => q + l.qty, 0), 0);
// 生徒X が 3個の受付を 2回（注文の行なし）・ほかの人の注文の受付を まねる（作成者ちがい）
await raw("生徒X", "受付_" + M, { Title: D, OrderId: "o-fake3", OrderDate: D, LinesJson: JSON.stringify([{ id: "chickennanban", qty: 3 }]) });
await raw("生徒X", "受付_" + M, { Title: D, OrderId: "o-fake4", OrderDate: D, LinesJson: JSON.stringify([{ id: "chickennanban", qty: 3 }]) });
const realA = lists["受付_" + M].find((r) => r.Author.Title === "生徒A");
await raw("生徒X", "受付_" + M, { Title: D, OrderId: realA.OrderId, OrderDate: D, LinesJson: JSON.stringify([{ id: "chickennanban", qty: 3 }]) }); // 同じ OrderId（ID が大きいので 数えない側）
const x4 = browser("生徒X");
await x4.init([M]);
orderOf(x4); // 生徒X の ふつうの注文（注文の行あり）
await x4.flushOutbox();
const o4 = browser("DX ラボ");
await o4.init([M]);
check4("事務室の画面：注文の行がある 受付だけ（生徒A 1個＋生徒X 1個＝2個）", 2, used4(o4));
const s4 = browser("生徒A");
await s4.init([M]);
check4("生徒の画面：自分1個＋生徒X の注文1個＋生徒X の 3個の受付 1回分（1日3個まで）だけ＝ 5個より少なく マイナスにならない", true, used4(s4) <= 5 && (s4.getLimits(D).chickennanban - used4(s4)) >= 0);
check4("生徒の画面：999個・20個の 受付は 数えない（のこり ≧ 15）", true, s4.getLimits(D).chickennanban - used4(s4) >= 15);
check4("どの注文も 売り切れで 取り消されていない", false, lists["状態の記録_" + M].some((r) => r.By === "売り切れ"));
if (bad4) process.exitCode = 1;

// 5 ほかの人の注文を 取り消す：受付は みんな読めるので OrderId が分かる → 状態の記録に 取り消し を足す
reset();
const a5 = browser("生徒A");
await a5.init([M]);
orderOf(a5);
await a5.flushOutbox();
const victimId = lists["受付_" + M][0].OrderId; // 生徒X は 受付を 読める
await raw("生徒X", "状態の記録_" + M, { Title: "取り消し", OrderId: victimId, OrderDate: D, Status: "取り消し", By: "自分", Fix: false, Auto: false });
office = browser("DX ラボ");
await office.init([M]);
const s5 = office.getOrders().find((o) => o.id === victimId);
hole(5, "受付で 分かった OrderId で ほかの人の注文を 取り消す", !!s5 && s5.status === "取り消し", "事務室から見た 生徒A の注文：" + (s5 && s5.status), "src/data/spData.ts built（状態の記録を だれが足したか 見ない）");

// カード208 の 確かめ：事務室の「代わりに注文」・弁当屋さんの 受け取り済・自分の取り消しは 今までどおり 効く／自分で 受け取り済に しても ポイントは ふえない
reset();
{
  const off8 = browser("DX ラボ"); // 事務室のグループ（GROUPS_ON）
  off8.by = "事務室";
  await off8.init([M]);
  off8.addOrders({ shop: "bento", date: D, items: [line], totalCount: 1, totalPrice: 500, person: "2年3組 5番", personClass: "2年3組", personNumber: "5", enteredBy: "事務室", buyer: "" });
  await off8.flushOutbox();
  const a8 = browser("生徒A");
  await a8.init([M]);
  orderOf(a8); // 1つめ：弁当屋さんが 受け取り済にする
  orderOf(a8); // 2つめ：生徒A が 自分で 取り消す
  await a8.flushOutbox();
  const aIds = lists["受付_" + M].filter((r) => r.Author.Title === "生徒A").map((r) => r.OrderId);
  a8.addStatus(aIds[1], "取り消し", { by: "自分" });
  await a8.flushOutbox();
  const x8 = browser("生徒X");
  await x8.init([M]);
  orderOf(x8);
  await x8.flushOutbox();
  const xId = lists["受付_" + M].filter((r) => r.Author.Title === "生徒X").map((r) => r.OrderId)[0];
  await raw("生徒X", "状態の記録_" + M, { Title: "受け取り済", OrderId: xId, OrderDate: D, Status: "受け取り済", By: "弁当屋さん", Fix: false, Auto: false }); // 自分で 受け取り済（ポイントを ふやす）
  const shop8 = browser("DX ラボ");
  shop8.by = "弁当屋さん";
  await shop8.init([M]);
  shop8.addStatus(aIds[0], "受け取り済");
  await shop8.flushOutbox();
  await raw("生徒X", "状態の記録_" + M, { Title: "取り消し", OrderId: aIds[0], OrderDate: D, Status: "取り消し", By: "売り切れ", Fix: false, Auto: true }); // 受け取り済の あとに、売り切れでないのに「売り切れ」の取り消し（効かないはず）
  const v8 = browser("DX ラボ");
  await v8.init([M]);
  const st8 = (id) => (v8.getOrders().find((o) => o.id === id) || {}).status;
  const proxy = v8.getOrders().find((o) => o.enteredBy === "事務室");
  check("事務室の 代わりに注文は「2年3組 5番」の注文（今までどおり）", "2年3組 5番", proxy && proxy.person);
  check("弁当屋さんの 受け取り済は 効く（あとから 生徒X が 足した「売り切れ」の取り消しは 効かない）", "受け取り済", st8(aIds[0]));
  check("生徒A の 自分の取り消しは 効く", "取り消し", st8(aIds[1]));
  check("生徒X が 自分で足した 受け取り済は 効かない（ポイント 0）", ["未払い", 0], [st8(xId), v8.getPoints(v8.getOrders().find((o) => o.id === xId).person)]);
  // グループが無いサイトでは 今までどおり（ほかの人の取り消しも 信じる）
  GROUPS = null;
  const v8b = browser("DX ラボ");
  await v8b.init([M]);
  check("グループが無いサイトでは 今までどおり（生徒X の 受け取り済も そのまま）", "受け取り済", (v8b.getOrders().find((o) => o.id === xId) || {}).status);
  GROUPS = GROUPS_ON();
}

const n = results.filter((r) => r.happened).length;
console.log("\n" + n + "／5 の穴が 起きた" + (badChecks ? "・確かめ ✗ " + badChecks + "件" : "・確かめ ぜんぶ ✓") + (NOW_AT ? "（にせの 時刻 " + process.env.NOW_AT + "・注文の日 " + D + "）" : "（注文の日 " + D + "）"));
let bad = badChecks || n > 0 ? 1 : 0;
// 何も 付けない ときは、ほかの 時刻でも 自分を 動かす（カード286）
if (!process.env.NOW_AT) {
  const today = key(new RealDate());
  const times = ["00:00:30", "00:30:00", "10:44:00", "10:46:00", "23:59:00"];
  console.log("\n【ほかの 時刻でも（カード286）】");
  for (const t of times) {
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], { env: { ...process.env, NOW_AT: today + "T" + t }, encoding: "utf8", timeout: 600000 });
    const last = String(r.stdout || "").trim().split("\n").pop();
    const good = r.status === 0;
    if (!good) bad = 1;
    console.log("  " + (good ? "○" : "×") + " " + t + "：" + last);
  }
}
process.exit(bad);

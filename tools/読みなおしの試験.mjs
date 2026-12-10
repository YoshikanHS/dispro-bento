// 弁当屋さん・事務室の 読みなおしの 試験（カード298・11/24 17:0x ロールプレイ「iPad で 注文したのに PC の 弁当屋さん・事務室に 出てこない」11/25 の分）
// 使い方：node tools/読みなおしの試験.mjs   （bento-order のフォルダで）
// ・にせ SharePoint（信じない所の試験 と 同じ形）。持ち主（DX ラボ）＝弁当屋さん・事務室の画面。生徒A＝iPad
// ・場面1：弁当屋さんの画面を 開いたまま、生徒A が あした（D）の分を 注文 → 画面は あした を 見ている（setViewDate）→ refreshToday（30秒ごと・🔄）で 出る
// ・場面2：前の 形（今日 だけ 読む）では 出ない ことも 確かめる（setViewDate を しない）
// ・場面3：取り消し（状態の記録）も 読みなおしで 出る
// ・場面4：1つの 表が 読めなくても（上限 400）、読めた 注文は 出て「最終更新」も かわる（前は 1つ しっぱいで 画面が かわらなかった）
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
    売り切れ: [], 止めた日: [], 来なかったの解除: [], ポイント使用: [], ポイント交換: [], ポイントのまとめ: [],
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
    if ((/^注文_/.test(t) || t === "ポイント交換") && user !== "DX ラボ") rows = rows.filter((r) => r.Author.Id === USERS[user]); // 生徒が足す表は 自分の行だけ 読める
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
const line = { id: "chickennanban", name: "チキン南蛮弁当", size: "normal", price: 500, qty: 1 };
let bad = 0;
const ok = (label, expected, actual) => { const good = JSON.stringify(expected) === JSON.stringify(actual); if (!good) bad += 1; console.log("  " + (good ? "○" : "×") + " " + label + (good ? "" : "（答え " + JSON.stringify(expected) + " ／ 部品 " + JSON.stringify(actual) + "）")); };
GROUPS = GROUPS_ON();
reset();
const shop = browser("DX ラボ");
shop.by = "弁当屋さん";
await shop.init([M]);
const count = () => shop.getOrdersByDate(D).filter((o) => o.status !== shop.STATUS.canceled).length;
ok("はじめ：あした（" + D + "）の 注文は 0", 0, count());

console.log("\n【場面2：前の 形（今日 だけ 読む）】");
const a = browser("生徒A");
await a.init([M]);
a.addOrders({ shop: "bento", date: D, items: [line], totalCount: 1, totalPrice: 500 });
await a.flushOutbox();
ok("生徒A の 注文が リストに 入った", 1, lists["注文_" + M].filter((r) => r.OrderDate === D).length);
await shop.refreshToday();
ok("見ている日を 教えないと 読みなおしても 出ない（前の わけ）", 0, count());

console.log("\n【場面1：画面が あした を 見ている】");
shop.setViewDate(D);
await shop.refreshToday();
ok("読みなおしで 出る", 1, count());
a.addOrders({ shop: "bento", date: D, items: [line], totalCount: 1, totalPrice: 500 });
await a.flushOutbox();
await shop.refreshToday();
ok("2つめも 次の 読みなおしで 出る", 2, count());
ok("控えの 番号も 決まる（カード377：同じ 生徒A の 2つは 同じ No）", [1, 1], shop.getOrdersByDate(D).map((o) => o.no).sort());

console.log("\n【場面3：取り消しも 出る】");
const mine = a.getOrdersByPerson(a.getUser()).filter((o) => o.date === D)[0];
a.addStatus(mine.id, a.STATUS.canceled);
await a.flushOutbox();
await shop.refreshToday();
ok("取り消した 1つは 数えない", 1, count());

console.log("\n【場面4：1つ 読めなくても 読めた分は 出る】");
const realFake = fake;
fake = async (m, u, user, b) => (m === "GET" && decodeURIComponent(u).includes("getbytitle('上限')") ? { ok: false, status: 400, json: async () => ({}) } : realFake(m, u, user, b)); // 上限の 表が 読めない（400）
a.addOrders({ shop: "bento", date: D, items: [line], totalCount: 1, totalPrice: 500 });
await a.flushOutbox();
const before = shop.getLastRead();
await new Promise((r) => setTimeout(r, 5));
await shop.refreshToday();
ok("注文は 出る（2つ）・最終更新も かわる・読めなかった 数が のこる", [2, true, true], [count(), shop.getLastRead() !== before, shop.lastReadFailed > 0]);
console.log(bad ? "\n× " + bad + "こ" : "\nぜんぶ ○");
process.exit(bad ? 1 : 0);

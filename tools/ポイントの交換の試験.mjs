// 🎁 ポイントの交換の 試験（カード293・11/24 15:5x 先生「生徒の画面で押せるのは 交換する だけ。弁当屋さんか事務室が 承認したら 使える」）
// 使い方：node tools/ポイントの交換の試験.mjs   （bento-order のフォルダで）
// ・にせ SharePoint（信じない所の試験 と 同じ形）。持ち主（DX ラボ）が 事務室・弁当屋さんの グループ。生徒A は 生徒
// ・場面1：22ポイントの 生徒A が 交換を頼む → 承認待ち（2つめは 頼めない）
// ・場面2：ずる（生徒A が じかに ポイント使用 に「承認済み」「-30」の行を 足す）→ ポイントは へらない／ふえない・頼みは 承認待ちのまま
// ・場面3：生徒A は 承認・取り消し・usePoints が できない
// ・場面4：弁当屋さん（持ち主）が 承認 → 生徒A は 2ポイント・承認済み
// ・場面5：事務室が 取り消し → ポイントは そのまま・取り消し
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
const raw = (user, list, fields) => fake("POST", "https://fake.example/sites/test/_api/web/lists/getbytitle('" + list + "')/items", user, JSON.stringify(fields));
let bad = 0;
const ok = (label, expected, actual) => { const good = JSON.stringify(expected) === JSON.stringify(actual); if (!good) bad += 1; console.log("  " + (good ? "○" : "×") + " " + label + (good ? "" : "（答え " + JSON.stringify(expected) + " ／ 部品 " + JSON.stringify(actual) + "）")); };
GROUPS = GROUPS_ON();
const PREV = key(new TDate(new TDate().getFullYear(), new TDate().getMonth() - 1, 1)).slice(0, 7); // 先月（ポイントのまとめで ポイントを 用意する）
const sums = (n) => raw("DX ラボ", "ポイントのまとめ", { Title: PREV, SumMonth: PREV, PointsJson: JSON.stringify({ 生徒A: n }) });
const states = (d) => d.getSwapRequests("生徒A").map((x) => x.state);

reset();
await sums(22);
console.log("\n【場面1：生徒A が 交換を頼む】");
const storeA = new Map();
let a = browser("生徒A", storeA);
await a.init([M]);
ok("生徒A は 22ポイント", 22, a.getPoints(a.getUser()));
const req = a.requestSwap();
ok("頼めた（承認待ち・3文字）", ["承認待ち", 3], [req && req.state, req && req.code.length]);
ok("2つめは 頼めない", null, a.requestSwap());
await a.flushOutbox();
ok("ポイント交換 に 1行（作成者は 生徒A）", [1, 21], [lists["ポイント交換"].length, lists["ポイント交換"][0] && lists["ポイント交換"][0].Author.Id]);
ok("まだ ポイントは へらない", 22, a.getPoints(a.getUser()));

console.log("\n【場面2：ずる（生徒A が じかに 承認の行を 足す）】");
await raw("生徒A", "ポイント使用", { Title: "生徒A", Person: "生徒A", Points: 20, By: "弁当屋さん", RequestId: req.id, Kind: "承認済み" });
await raw("生徒A", "ポイント使用", { Title: "生徒A", Person: "生徒A", Points: -30, By: "弁当屋さん" });
let office = browser("DX ラボ");
await office.init([M]);
ok("事務室から見て：頼みは 承認待ちのまま", ["承認待ち"], states(office));
ok("事務室から見て：ポイントは 22 のまま（へらない／ふえない）", 22, office.getPoints("生徒A"));
a = browser("生徒A", storeA);
await a.init([M]);
ok("生徒A の画面でも：承認待ち・22ポイント", [["承認待ち"], 22], [states(a), a.getPoints(a.getUser())]);

console.log("\n【場面3：生徒A は 承認・取り消し できない】");
ok("approveSwap は false", false, a.approveSwap(req.id));
ok("cancelSwap は false", false, a.cancelSwap(req.id));
ok("usePoints は false", false, a.usePoints(a.getUser(), "弁当屋さん"));
ok("承認待ちのまま・22ポイント", [["承認待ち"], 22], [states(a), a.getPoints(a.getUser())]);

console.log("\n【場面4：弁当屋さん（持ち主）が 承認】");
const shop = browser("DX ラボ");
shop.by = "弁当屋さん";
await shop.init([M]);
ok("承認できた", true, shop.approveSwap(req.id));
ok("2回めは できない", false, shop.approveSwap(req.id));
await shop.flushOutbox();
ok("弁当屋さんから見て 2ポイント・承認済み", [2, ["承認済み"]], [shop.getPoints("生徒A"), states(shop)]);
a = browser("生徒A", storeA);
await a.init([M]);
ok("生徒A の画面：2ポイント・承認済み（弁当屋さん）", [2, ["承認済み"], "弁当屋さん"], [a.getPoints(a.getUser()), states(a), a.getSwapRequests("生徒A")[0].by]);
ok("20 より 少ないので 頼めない", null, a.requestSwap());

console.log("\n【場面5：事務室が 取り消し】");
await sums(42); // まとめの 新しい行：42 − 20（承認ずみ）= 22
a = browser("生徒A", storeA);
await a.init([M]);
const req2 = a.requestSwap();
await a.flushOutbox();
office = browser("DX ラボ");
office.by = "事務室";
await office.init([M]);
const id2 = office.getSwapRequests("生徒A").find((x) => x.state === "承認待ち");
ok("事務室に 2つめの頼みが 見える", req2 && req2.id, id2 && id2.id);
ok("取り消せた", true, office.cancelSwap(req2.id));
await office.flushOutbox();
a = browser("生徒A", storeA);
await a.init([M]);
ok("生徒A：ポイントは 22 のまま・取り消し", [22, ["承認済み", "取り消し"]], [a.getPoints(a.getUser()), states(a)]);
ok("取り消しのあとは また 頼める", "承認待ち", (a.requestSwap() || {}).state);

console.log(bad ? "\n× " + bad + "こ" : "\nぜんぶ ○");
process.exit(bad ? 1 : 0);

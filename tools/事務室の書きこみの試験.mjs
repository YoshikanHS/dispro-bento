// 事務室の「直す」「受け取り済にする」が 画面に 出るかの 試験（カード274・11/23 iPad の Teams で 押しても 表示が 変わらなかった）
// 使い方：node tools/事務室の書きこみの試験.mjs   （bento-order のフォルダで）
// ・spData.ts を そのまま JS にして、にせ SharePoint で 動かす（読む返事は 遅く 400ms・書く返事は 速く 50ms ＝ iPad・Teams の ような 回線）
// ・場面1：押す直前の 読みなおし（mountScreen が 指を置いたときに 呼ぶ refreshToday）が、書きこみより 前に 始まって あとに 返ってくる
//          → 前は 書いたばかりの「受け取り済」が 読みなおしで 消え、画面が もとに もどった
// ・場面2：サイトの 管理者（サイトコレクションの管理者）だが 持ち主の グループに 入っていない人の「受け取り済」も 信じる
// ・場面3：事務室・弁当屋さん・持ち主の どれでもない人の「受け取り済」は 信じない → 画面に わけを 出す（前は 何も 出なかった）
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
const pad = (n) => String(n).padStart(2, "0");
const now = new Date();
const today = now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate());
const M = today.slice(0, 7);
const USERS = { 持ち主: 1, 管理者: 5, 手伝い: 6, 生徒A: 21 };
const OWNERS = [1];
const ADMINS = [1, 5];

let lists, nextId;
let PHOTO_LIB = false;
function reset() {
  nextId = 1;
  const owner = { Title: "持ち主", Id: 1 };
  lists = {
    メニュー: [{ ID: nextId++, Title: "チキン南蛮弁当", ItemId: "chickennanban", Price: 500, Shop: "bento", Category: "bento", SortOrder: 1, Created: new Date(Date.now() - 86400000).toISOString(), Author: owner }],
    上限: [], 売り切れ: [], 止めた日: [], 行事の日: [], 来なかったの解除: [], ポイント使用: [],
    ["注文_" + M]: [], ["受付_" + M]: [], ["状態の記録_" + M]: [],
  };
}
function answer(url, user) {
  const u = decodeURIComponent(url);
  if (u.includes("/_api/web/currentuser/groups")) return { status: 200, body: { value: [] } };
  if (u.includes("/_api/web/currentuser")) return { status: 200, body: { Id: USERS[user] } };
  if (u.includes("associatedownergroup/users")) return { status: 200, body: { value: OWNERS.map((Id) => ({ Id, Title: "" })) } };
  if (u.includes("siteusers") && u.includes("IsSiteAdmin")) return { status: 200, body: { value: ADMINS.map((Id) => ({ Id, Title: "" })) } };
  if (u.includes("sitegroups/getbyname")) return { status: 200, body: { value: [] } }; // グループは あるが だれも 入っていない
  if (u.includes("/RootFolder")) return PHOTO_LIB ? { status: 200, body: { ServerRelativeUrl: "/sites/test/DocLib" } } : { status: 404, body: {} }; // お弁当の写真 ライブラリ（カード278）
  const m = u.match(/lists\/getbytitle\('(.+?)'\)\/items/);
  if (!m || !lists[m[1]]) return { status: 404, body: {} };
  let rows = lists[m[1]];
  const f = u.match(/\$filter=OrderDate (eq|ge) '([^']+)'/);
  if (f) rows = rows.filter((r) => (f[1] === "eq" ? r.OrderDate === f[2] : r.OrderDate >= f[2]));
  return { status: 200, body: { value: JSON.parse(JSON.stringify(rows)) } };
}
const res = (status, obj) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => null }, json: async () => JSON.parse(JSON.stringify(obj)), text: async () => "", clone() { return { json: async () => JSON.parse(JSON.stringify(obj)) }; } });
const GET_MS = 400;
const POST_MS = 50;
async function fake(method, url, user, body) {
  if (method === "GET") {
    const a = answer(url, user); // 聞いた ときの 中身（返事は あとで 届く）
    await new Promise((r) => setTimeout(r, GET_MS));
    return res(a.status, a.body);
  }
  await new Promise((r) => setTimeout(r, POST_MS));
  const m = decodeURIComponent(url).match(/lists\/getbytitle\('(.+?)'\)\/items/);
  if (!m || !lists[m[1]]) return res(404, {});
  const row = { ...JSON.parse(body), ID: nextId++, Created: new Date().toISOString(), Author: { Title: user, Id: USERS[user] } };
  lists[m[1]].push(row);
  return res(201, row);
}
function browser(name) {
  const store = new Map();
  const localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const http = { get: (url) => fake("GET", url, name), post: (url, _c, o) => fake("POST", url, name, o && o.body) };
  const ctx = vm.createContext({ localStorage, console: { ...console, warn: () => {}, info: () => {} }, Promise, JSON, Date, Math, setTimeout, clearTimeout, encodeURIComponent });
  const load = (code, deps) => { const module = { exports: {} }; vm.runInContext("(function (exports, require, module) {" + code + "\n})", ctx)(module.exports, (n) => deps[n], module); return module.exports; };
  const schema = load(SRC.schema, {});
  const sp = load(SRC.sp, { "@microsoft/sp-http": { SPHttpClient: { configurations: { v1: {} } } }, "./listSchema": schema });
  const d = new sp.SpData(http, "https://fake.example/sites/test", { displayName: name, loginName: name });
  d.notices = [];
  d.onNotice = (t) => d.notices.push(t);
  return d;
}
let bad = 0;
const ok = (label, expected, actual) => { const good = JSON.stringify(expected) === JSON.stringify(actual); if (!good) bad += 1; console.log("  " + (good ? "○" : "×") + " " + label + (good ? "" : "（答え " + JSON.stringify(expected) + " ／ 画面 " + JSON.stringify(actual) + "）")); };
const statusOf = (d) => (d.getOrders().find((o) => o.date === today) || {}).status;

// 生徒A が 今日の分を 1つ 注文してある（きのう 入れた 形・締め切り前）
async function seed() {
  reset();
  const y = new Date(Date.now() - 86400000).toISOString();
  const a = { Title: "生徒A", Id: USERS.生徒A };
  lists["注文_" + M].push({ ID: nextId++, Title: "チキン南蛮弁当", OrderId: "o-test-1", OrderDate: today, Shop: "bento", ItemsJson: JSON.stringify([{ id: "chickennanban", name: "チキン南蛮弁当", size: "normal", price: 500, qty: 1 }]), TotalCount: 1, TotalPrice: 500, PersonClass: "1年1組", PersonNumber: "3", PersonName: "生徒A", Buyer: "student", EnteredBy: "", Created: y, Author: a });
  lists["受付_" + M].push({ ID: nextId++, Title: today, OrderId: "o-test-1", OrderDate: today, LinesJson: JSON.stringify([{ id: "chickennanban", qty: 1 }]), Created: y, Author: a });
}
async function office(name) {
  const o = browser(name);
  o.readsAllOrders = true;
  await o.init([M]);
  return o;
}

console.log("\n【場面1：押す直前の 読みなおしが 書きこみと すれちがっても「受け取り済」が 消えない】");
{
  await seed();
  const o = await office("持ち主");
  ok("はじめは 未払い", "未払い", statusOf(o));
  const reread = o.refreshToday(); // 指を置いた（pointerdown）：読みなおしが 先に 出る
  const id = o.getOrders().find((x) => x.date === today).id;
  o.addStatus(id, "受け取り済", { by: "事務室" }); // そのあと click
  ok("押した すぐあと：受け取り済", "受け取り済", statusOf(o));
  await o.flushOutbox();
  await reread; // 読みなおしの 返事（書く前の 中身）が あとで 届く
  ok("読みなおしの 返事が 届いても：受け取り済", "受け取り済", statusOf(o));
  ok("リストにも 書けた", 1, lists["状態の記録_" + M].filter((r) => r.Status === "受け取り済").length);
  await o.refreshToday();
  ok("もう一度 読みなおしても：受け取り済", "受け取り済", statusOf(o));
}

console.log("\n【場面2：サイトの 管理者（持ち主の グループの 外）の「受け取り済」も 信じる】");
{
  await seed();
  const o = await office("管理者");
  const id = o.getOrders().find((x) => x.date === today).id;
  o.addStatus(id, "受け取り済", { by: "事務室" });
  await o.flushOutbox();
  await o.refreshToday();
  ok("管理者の 画面：受け取り済", "受け取り済", statusOf(o));
  const s = browser("生徒A");
  s.login({ account: "生徒A", class: "1年1組", number: "3", name: "生徒A" });
  await s.init([M]);
  ok("生徒の 画面でも：受け取り済", "受け取り済", statusOf(s));
}

console.log("\n【場面3：どの グループでもない人の「受け取り済」は 信じない → わけを 出す】");
{
  await seed();
  const o = await office("手伝い");
  const id = o.getOrders().find((x) => x.date === today).id;
  o.addStatus(id, "受け取り済", { by: "事務室" });
  ok("画面に わけ（グループ）", true, o.notices.some((t) => /グループ/.test(t)));
}

console.log("\n【場面4（カード275）：確定の 印（見ました・弁当屋さん確認）が 状態の記録に のこり、ほかの 画面でも 読める】");
{
  await seed();
  const o = await office("持ち主");
  ok("しめ切りの 時刻", "10:45", o.getDeadline());
  o.addDayMark(today, "弁当屋さん確認", "弁当屋さん");
  await o.flushOutbox();
  ok("リストに 1行（OrderId day:日付）", [["day:" + today, "弁当屋さん確認", "弁当屋さん"]], lists["状態の記録_" + M].filter((r) => r.OrderId.indexOf("day:") === 0).map((r) => [r.OrderId, r.Status, r.By]));
  const o2 = await office("管理者");
  ok("ほかの 画面で 読める", [["弁当屋さん確認", "弁当屋さん"]], o2.getDayLog(today).filter((r) => r.orderId === "day:" + today).map((r) => [r.status, r.by]));
  ok("最終更新の 時刻が ある", true, !!o2.getLastRead());
  const h = await office("手伝い");
  h.addDayMark(today, "見ました", "事務室");
  await h.flushOutbox();
  const o3 = await office("持ち主");
  ok("グループの外の人の 印は 数えない", ["弁当屋さん確認"], o3.getDayLog(today).filter((r) => r.orderId === "day:" + today).map((r) => r.status));
  ok("注文の 状態は かわらない", "未払い", statusOf(o3));
}

console.log("\n【場面5（カード278）：ポイントカードの 季節の絵の アドレス（お弁当の写真 ライブラリ・メニューに 写真が 無くても）】");
{
  await seed();
  PHOTO_LIB = false;
  const a = await office("持ち主");
  ok("ライブラリが 無い：''（画面は 絵なし）", "", a.getPointImgBase());
  PHOTO_LIB = true;
  const b = await office("持ち主");
  ok("ライブラリが ある：その アドレス", "https://fake.example/sites/test/DocLib/", b.getPointImgBase());
  const c = browser("生徒A");
  c.login({ account: "生徒A", class: "1年1組", number: "3", name: "生徒A" });
  c.orderView = true;
  await c.init([M]);
  await c.later;
  ok("注文の画面（あとで 読む分）でも 分かる", "https://fake.example/sites/test/DocLib/", c.getPointImgBase());
  PHOTO_LIB = false;
}

console.log("\n" + (bad === 0 ? "ぜんぶ ○" : bad + "件 ×"));
process.exit(bad === 0 ? 0 : 1);

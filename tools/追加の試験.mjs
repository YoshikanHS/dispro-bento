// 追加の試験（Mac の Claude の添削・11/20 の 場面101〜108 を 入れた・カード217）
// 使い方：node tools/追加の試験.mjs [回数=5] [場面の番号=ぜんぶ]   （bento-order のフォルダで）
//   例：node tools/追加の試験.mjs 5 105   … 場面105 を 5回
// ・しくみは 意地悪な試験（tools/意地悪な試験.mjs）と同じ：部品の本物の src/data/spData.ts を にせ SharePoint で動かす。時計は にせもの・乱数は 種から
// ・ちがい：にせ SharePoint が 作成者の ID（Author.Id）と 自分の ID（currentuser）を 返す（globalThis.WITH_ME = false で 返さない）
// ・場面：101 2台で2個ずつ／102 3個→取り消し→3個／103 日をまたぐ／104 受け取り済→元にもどす→受け取り済／105 弁当屋さんを開いたまま1時間（217番）
//         106 翌日分が送る箱に のこる／107 送った直後に閉じる／108 自分の ID が読めない（218〜221番で 直す 場面も ある）
// ・結果は 画面に出すだけ
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const require = createRequire(import.meta.url);
const ts = require(path.join(ROOT, "node_modules", "typescript"));

// ---------- 引数 ----------
const argv = process.argv.slice(2);
let fixedSeed = null;
if (argv[0] === "--seed") { fixedSeed = Number(argv[1]); argv.splice(0, 2); }
const ROUNDS = fixedSeed !== null ? 1 : Number(argv[0] || 20);
const ONLY = fixedSeed !== null ? (argv[0] ? Number(argv[0]) : null) : argv[1] ? Number(argv[1]) : null;

// ---------- 乱数（種から）・時計 ----------
function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const SCALE = 1 / 40; // にせの1ミリ秒 ＝ 本当の 1/40 ミリ秒
const RealDate = Date;
function makeClock(startLocal) {
  const realStart = performance.now();
  let base = new RealDate(startLocal).getTime();
  const clock = {
    now: () => base + (performance.now() - realStart) / SCALE,
    jump: (ms) => { base += ms; },
  };
  class FakeDate extends RealDate { constructor(...a) { if (a.length === 0) super(clock.now()); else super(...a); } static now() { return clock.now(); } }
  clock.Date = FakeDate;
  return clock;
}
const sleepV = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms * SCALE)));

// ---------- spData.ts を JS に ----------
function transpile(file) {
  return ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
}
const SRC = { spData: transpile(path.join(ROOT, "src/data/spData.ts")), listSchema: transpile(path.join(ROOT, "src/data/listSchema.ts")) };
const where = (needle) => { const lines = fs.readFileSync(path.join(ROOT, "src/data/spData.ts"), "utf8").split(/\r?\n/); const i = lines.findIndex((l) => l.includes(needle)); return "src/data/spData.ts:" + (i + 1); };

const OWNER = "DX ラボ";
const MENU = [
  { id: "chickennanban", name: "チキン南蛮弁当", price: 500 },
  { id: "karaage", name: "からあげ弁当", price: 450 },
];

// ---------- にせ SharePoint（1回ごとに 作りなおす）----------
// net：{ latency: [min,max], spike: 確率（5秒）, fail500, fail429, timeout（返事がこない＝届いていない）, lost（届いたのに 返事がこない）}
function makeServer(rand, clock, net, setup) {
  let nextId = 1;
  const lists = {};
  const uid = (u) => { let h = 7; for (const ch of String(u)) h = (h * 31 + ch.charCodeAt(0)) % 100000; return 10 + h; };
  const row = (fields, user) => ({ ...fields, ID: nextId++, Created: new clock.Date().toISOString(), Author: { Title: user, Id: uid(user) } });
  const ensure = (t) => (lists[t] = lists[t] || []);
  for (const [t, rows] of Object.entries(setup)) { ensure(t); for (const r of rows) lists[t].push(row(r, OWNER)); }
  const ownOnly = (t) => /^注文_/.test(t);
  const stats = { requests: 0, e500: 0, e429: 0, timeouts: 0, lost: 0 };
  const blockPosts = new Set(); // その人だけ 送れない（電波が弱い・カード192）
  const denyGet = {};           // 生徒には その表を 読ませない（403・カード192）
  async function handle(method, url, user, body) {
    stats.requests += 1;
    let wait = net.latency[0] + rand() * (net.latency[1] - net.latency[0]);
    if (net.spike && rand() < net.spike) wait += 5000;
    await sleepV(wait);
    const reply = (status, obj, headers = {}) => ({ ok: status >= 200 && status < 300, status, headers: { get: (k) => headers[k] }, json: async () => JSON.parse(JSON.stringify(obj)) });
    const u = decodeURIComponent(url);
    if (globalThis.WITH_ME !== false && u.includes('/_api/web/currentuser')) return reply(200, { Id: uid(user) });
    const m = u.match(/\/_api\/web\/lists\/getbytitle\('(.+?)'\)\/items/);
    if (!m) return reply(404, {});
    const title = m[1].replace(/''/g, "'");
    if (/^禁止/.test(title)) return reply(403, { error: "権限が無い" }); // カード188 の 403 の行
    if (method === "POST" && blockPosts.has(user)) throw new Error("時間切れ（電波が弱い）");
    if (method === "GET" && denyGet[title] && user !== OWNER) return reply(403, { error: "読めない" });
    if (net.fail500 && rand() < net.fail500) { stats.e500 += 1; return reply(500, { error: "サーバーのまちがい" }); }
    if (net.fail429 && rand() < net.fail429) { stats.e429 += 1; return reply(429, { error: "混んでいる" }, { "Retry-After": "2" }); }
    if (net.timeout && rand() < net.timeout) { stats.timeouts += 1; await sleepV(10000); throw new Error("時間切れ（届いていない）"); }
    if (method === "GET") {
      if (!lists[title]) return reply(404, {});
      let rows = lists[title];
      if (ownOnly(title) && user !== OWNER) rows = rows.filter((r) => r.Author.Title === user);
      const f = u.match(/\$filter=(\w+) (eq|ge) '([^']+)'/); // OrderDate eq／ge・OrderId eq（カード186）
      if (f) rows = rows.filter((r) => (f[2] === "eq" ? String(r[f[1]]) === f[3] : String(r[f[1]]) >= f[3]));
      return reply(200, { value: rows });
    }
    if (!lists[title]) return reply(404, {});
    const r = row(JSON.parse(body), user);
    lists[title].push(r);
    if (net.lost && rand() < net.lost) { stats.lost += 1; await sleepV(10000); throw new Error("時間切れ（届いたのに 返事がこない）"); }
    return reply(201, r);
  }
  return { lists, handle, stats, ensure, blockPosts, denyGet };
}

// ---------- ブラウザ（1人＝1台）----------
function makeBrowser(server, clock, name, info, errors, store = new Map()) {
  const localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const httpClient = { get: (url) => server.handle("GET", url, name), post: (url, _c, opt) => server.handle("POST", url, name, opt && opt.body) };
  const ctx = vm.createContext({ localStorage, console, Promise, JSON, Date: clock.Date, Math, setTimeout, encodeURIComponent });
  const load = (code, deps) => { const module = { exports: {} }; vm.runInContext("(function (exports, require, module) {" + code + "\n})", ctx)(module.exports, (n) => deps[n], module); return module.exports; };
  const schema = load(SRC.listSchema, {});
  const sp = load(SRC.spData, { "@microsoft/sp-http": { SPHttpClient: { configurations: { v1: {} } } }, "./listSchema": schema });
  const data = new sp.SpData(httpClient, "https://fake.example/sites/test", { displayName: name, loginName: name });
  if (info) data.login(info);
  data.who = name;
  if (name === OWNER) data.readsAllOrders = true; // 持ち主は ぜんぶの注文を 読む画面（部品の BentoOrderWebPart と同じ・カード223）
  data.store = store; // 同じブラウザの 画面2つ（カード188）は 同じ store を わたす
  data.notices = [];
  data.onNotice = (text, result) => data.notices.push({ text, result });
  data.safe = async (label, fn) => { try { return await fn(); } catch (e) { if (!/時間切れ|読めませんでした/.test(String(e && e.message))) errors.push(label + "：" + (e && e.stack ? e.stack.split("\n").slice(0, 2).join(" ") : e)); return undefined; } };
  return data;
}

// 開く：読みこみ（init）に 失敗したら 開きなおす（本物では 部品に「データを読めませんでした」と出て 画面が出ないので、人が もう一度開く）。10回 だめなら null
async function openWithRetry(server, clock, name, info, errors, months, tries = 10, store) {
  for (let k = 0; k < tries; k++) {
    const b = makeBrowser(server, clock, name, info, errors, store);
    const ok = await b.safe("開く", async () => { await b.init(months); return true; });
    if (ok) return b;
    await sleepV(2000);
  }
  return null;
}

// 注文画面と同じ確かめ（試作の app.js の checkOrder・leftOf と同じ考え）をしてから 注文を足す。lines：[{ id, qty }]
function screenOrder(data, clock, date, lines) {
  const now = new clock.Date();
  const today = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
  const hm = now.getHours() * 60 + now.getMinutes();
  if (date === today && hm >= 10 * 60 + 45) return { ok: false, why: "しめ切り" };
  if (date === today && hm < 8 * 60) return { ok: false, why: "8:00から" };
  if (data.getClosed(date)) return { ok: false, why: "止めている" };
  const stops = data.getStops(date);
  const limits = data.getLimits(date);
  for (const l of lines) {
    if (stops[l.id]) return { ok: false, why: "売り切れ（止めた）" };
    const used = data.getOrdersByDate(date).filter((o) => o.status !== "取り消し").reduce((s, o) => s + o.items.filter((x) => x.id === l.id).reduce((a, x) => a + x.qty, 0), 0);
    const lim = limits[l.id];
    if (lim !== null && lim !== undefined && used + l.qty > lim) return { ok: false, why: "売り切れ（画面）" };
  }
  const items = lines.map((l) => { const m = MENU.find((x) => x.id === l.id); return { id: m.id, name: m.name, size: "normal", price: m.price, qty: l.qty }; });
  data.addOrders({ shop: "bento", date, items, totalCount: items.reduce((s, x) => s + x.qty, 0), totalPrice: items.reduce((s, x) => s + x.price * x.qty, 0) });
  const mine = data.getOrders().filter((o) => o.date === date);
  return { ok: true, id: mine[mine.length - 1].id, pressedAt: now.getTime() };
}

// 送る（返事を待つ）。auto＝画面が自分で送る分だけ（注文したときの1回）。そのあと「送りなおし」を 何回か
async function sendAll(data) {
  await data.safe("送る", () => data.flushOutbox());
}
// 画面が 30秒ごとに 送る（186番の D）のと同じ：ぜんぶの画面で 送る（送る箱が 空でも、読みなおしが 終わっていない分を やりなおす）
// 送る箱に のこりが無く、読みなおしの のこり（unsettled）も無くなったら おわり
const busy = (b) => b.getOutbox().length > 0 || Object.keys(b.unsettled || {}).length > 0;
async function resend(browsers) {
  for (let k = 0; k < 12; k++) {
    if (!browsers.some(busy)) return;
    await sleepV(3000);
    await Promise.all(browsers.map((b) => sendAll(b)));
  }
}

// ---------- 1回 動かして たしかめる ----------
async function runOnce(scene, seed) {
  const rand = mulberry32(seed);
  const s = scene.make(rand);
  const clock = makeClock(s.start || "2026-11-24T09:30:00");
  const months = s.months || ["2026-11"];
  const setup = { 声: [], メニュー: MENU.map((m, i) => ({ Title: m.name, ItemId: m.id, Code: "AB"[i], Price: m.price, Shop: "bento", Category: "bento", SortOrder: i + 1 })), 上限: [], 売り切れ: [], 止めた日: [] };
  for (const [date, lim] of Object.entries(s.limits || {})) setup.上限.push({ Title: date, LimitDate: date, LimitsJson: JSON.stringify(lim) });
  for (const m of months) { setup["注文_" + m] = []; setup["受付_" + m] = []; setup["状態の記録_" + m] = []; }
  const server = makeServer(rand, clock, s.net || { latency: [40, 160] }, setup);
  const errors = [];
  const browsers = [];
  const placed = []; // { browser, id, date, lines, pressedAt }
  const ctx = { rand, clock, server, errors, browsers, placed, months, limits: s.limits || {},
    open: async (name, info, store) => { const b = await openWithRetry(server, clock, name, info, errors, months, 10, store); if (b) browsers.push(b); return b; },
    order: async (b, date, lines) => {
      if (!b) return null; // 開けなかった
      // 押す直前に 読みなおす（本物の画面：指を置いたとき・181番。187番から 売り切れ・止めた日 も）
      if (typeof b.refreshTickets === "function") await b.safe("読みなおす", () => b.refreshTickets());
      const r = await b.safe("注文", async () => screenOrder(b, clock, date, lines));
      if (r && r.ok) { placed.push({ browser: b, id: r.id, date, lines, pressedAt: r.pressedAt }); await sendAll(b); }
      return r;
    },
    student: (i) => ({ name: "生徒" + String(i + 1).padStart(3, "0"), info: { account: "生徒" + (i + 1), class: ["1年", "2年", "3年"][i % 3] + (1 + (i % 4)) + "組", number: String(i + 1), name: "生徒" + String(i + 1).padStart(3, "0") } }),
  };
  await s.run(ctx);
  const autoLeft = browsers.reduce((a, b) => a + b.getOutbox().length, 0); // 送りなおしの前に 残っていた数（画面が自分で送りなおさない分）
  await resend(browsers);
  // 事務室（ぜんぶ読める）で 開きなおして たしかめる
  const office = await openWithRetry(server, clock, OWNER, null, errors, months, 40); // たしかめる側は 40回まで
  if (!office) throw new Error("事務室が 40回 開けなかった");
  const res = { checks: [], info: { requests: server.stats.requests, e500: server.stats.e500, e429: server.stats.e429, timeouts: server.stats.timeouts, lost: server.stats.lost, autoLeft, placed: placed.length } };
  const check = (name, ok, detail, at) => res.checks.push({ name, ok, detail, at });
  const dates = [...new Set(placed.map((p) => p.date).concat(Object.keys(s.limits || {})))];
  // 1 番号の重なり
  let dup = 0;
  for (const d of dates) { const nos = office.getOrdersByDate(d).map((o) => o.no).filter((n) => typeof n === "number"); dup += nos.length - new Set(nos).size; }
  check("番号の重なり 0", dup === 0, dup + "件", where("private ranks()"));
  // 2 上限こえ（取り消していない注文の数 ≦ 上限）
  let over = 0;
  for (const d of dates) {
    const lim = (s.limits || {})[d] || {};
    const live = office.getOrdersByDate(d).filter((o) => o.status !== "取り消し");
    for (const [item, n] of Object.entries(lim)) { if (n === null) continue; const used = live.reduce((a, o) => a + o.items.filter((x) => x.id === item).reduce((q, x) => q + x.qty, 0), 0); over += Math.max(0, used - n); }
  }
  check("上限こえ 0", over === 0, over + "個", where("private overOrders("));
  // 3 「売り切れでした」が出た注文 ＝ 売り切れで取り消された注文
  const soldCanceled = new Set();
  for (const m of months) for (const r of server.lists["状態の記録_" + m] || []) if (r.By === "売り切れ" && r.Status === "取り消し") soldCanceled.add(r.OrderId);
  const failedNotice = new Set();
  for (const p of placed) if (p.browser.notices.some((n) => n.result === "failed" && /売り切れ/.test(n.text) && n.orderId === undefined)) { /* 下で 注文ごとに見る */ }
  let noticeMismatch = 0;
  for (const p of placed) {
    const said = p.browser.notices.filter((n) => n.result === "failed" && /売り切れ/.test(n.text)).length > 0;
    const canceled = soldCanceled.has(p.id);
    if (canceled) failedNotice.add(p.id);
    // 同じ人が2つ注文した場面もあるので、その人の注文のうち 取り消された数と「売り切れでした」の数で くらべる
    if (canceled && !said) noticeMismatch += 1;
  }
  for (const b of browsers) {
    const mine = placed.filter((p) => p.browser === b);
    const nCanceled = mine.filter((p) => soldCanceled.has(p.id)).length;
    const nSaid = b.notices.filter((n) => n.result === "failed" && /売り切れ/.test(n.text)).length;
    if (nSaid > nCanceled) noticeMismatch += nSaid - nCanceled;
  }
  check("「売り切れでした」＝売り切れで取り消された", noticeMismatch === 0, noticeMismatch + "件ずれ", where("this.notice('⛔ 売り切れでした"));
  // 4 送れずに残った（送りなおしのあと）
  const left = browsers.reduce((a, b) => a + b.getOutbox().length, 0);
  check("送れずに残った 0（送りなおしのあと）", left === 0, left + "件", where("public flushOutbox()"));
  // 5 同じ注文が2回入らない（注文・受付の OrderId が重ならない）
  let twice = 0;
  for (const m of months) for (const t of ["注文_" + m, "受付_" + m]) { const ids = (server.lists[t] || []).map((r) => r.OrderId); twice += ids.length - new Set(ids).size; }
  check("同じ注文が2回入らない", twice === 0, twice + "行", where("public flushOutbox()"));
  // 6 事務室・生徒で 番号が同じ（生徒は 自分の画面の 自分の注文の番号）
  const officeNo = {};
  for (const d of dates) for (const o of office.getOrdersByDate(d)) officeNo[o.id] = o.no;
  let noDiff = 0;
  for (const p of placed) { const mine = p.browser.getOrders().find((o) => o.id === p.id); if (mine && officeNo[p.id] !== undefined && mine.no !== officeNo[p.id]) noDiff += 1; }
  check("事務室と生徒で 番号が同じ", noDiff === 0, noDiff + "件ちがう", where("private async settle("));
  // 7 数が同じ（開きなおした生徒の「のこり」＝事務室の「のこり」）
  let leftDiff = 0;
  const sampleDates = dates.filter((d) => (s.limits || {})[d]);
  if (sampleDates.length) {
    const reopen = (await Promise.all(browsers.slice(0, 10).map((b) => openWithRetry(server, clock, b.who, null, errors, months)))).filter(Boolean);
    for (const d of sampleDates) for (const item of Object.keys(s.limits[d])) {
      const count = (x) => x.getOrdersByDate(d).filter((o) => o.status !== "取り消し").reduce((a, o) => a + o.items.filter((y) => y.id === item).reduce((q, y) => q + y.qty, 0), 0);
      const truth = count(office);
      for (const x of reopen) if (count(x) !== truth) leftDiff += 1;
    }
  }
  check("事務室と生徒で 数が同じ", leftDiff === 0, leftDiff + "件ちがう", where("public getOrdersByDate("));
  // 8 例外 0
  check("例外 0", errors.length === 0, errors.length ? errors[0].slice(0, 160) : "0件", "");
  // 9 場面ごとの たしかめ
  if (s.extra) for (const c of s.extra(ctx, server, office)) check(c.name, c.ok, c.detail, c.at);
  if (scene.no === 20) { const v = office.getVoices().map((x) => x.text); check("声が 事務室で 見える", v.indexOf("からあげ弁当を ふやしてほしい") >= 0, v.length + "件", where("o('声'")); }
  return res;
}

// ---------- 10 の場面 ----------
const D = "2026-11-24";
const lines1 = [{ id: "chickennanban", qty: 1 }];
const crowd = async (ctx, n, date, lines, spread = 2000, openSpread = 500) => {
  await Promise.all(Array.from({ length: n }, async (_, i) => {
    await sleepV(ctx.rand() * openSpread);
    const p = ctx.student(i);
    const b = await ctx.open(p.name, p.info);
    await sleepV(ctx.rand() * spread);
    await ctx.order(b, date, typeof lines === "function" ? lines(i) : lines);
  }));
};
const GRID = [];
for (const n of [10, 50, 100, 200]) for (const lim of [1, 5, 20, null]) GRID.push({ n, lim });
// ===================== 追加の場面（Mac の Claude・11/20）=====================
const chick = (n) => [{ id: "chickennanban", qty: n }];
const authorOfOrder = (server, id) => { for (const t of Object.keys(server.lists)) if (/^注文_/.test(t)) { const r = server.lists[t].find((x) => x.OrderId === id); if (r) return r.Author.Title; } return null; };
const statusOf = (server, id) => { const rows = []; for (const t of Object.keys(server.lists)) if (/^状態の記録_/.test(t)) rows.push(...server.lists[t].filter((x) => x.OrderId === id)); return rows; };
const SCENES = [
  { no: 101, name: "1日3個：同じ人が2台で同時に2個ずつ（2台目はクラス・番号を入れていない）", make: () => ({ label: "2台・クラスちがい", limits: { [D]: { chickennanban: 100 } }, run: async (c) => {
    const p = c.student(300);
    const b1 = await c.open(p.name, p.info);
    const b2 = await c.open(p.name, { ...p.info, class: "", number: "" });
    const [r1, r2] = await Promise.all([c.order(b1, D, chick(2)), c.order(b2, D, chick(2))]);
    c.ids = [r1 && r1.id, r2 && r2.id];
  }, extra: (c, server) => {
    const live = c.ids.filter((id) => id && !statusOf(server, id).some((s) => s.Status === "取り消し"));
    const n = live.length * 2;
    return [{ name: "のこった数 3個以下（作成者で数える）", ok: n <= 3, detail: "のこった " + n + "個（注文 " + live.length + "件）", at: where("private overPerPerson(") }];
  } }) },
  { no: 102, name: "1日3個：3個 → 送り終わる前に取り消し → 3個", make: () => ({ label: "すぐ取り消し", limits: { [D]: { chickennanban: 100 } }, run: async (c) => {
    const p = c.student(301);
    const b = await c.open(p.name, p.info);
    const r1 = await b.safe("注文1", async () => screenOrder(b, c.clock, D, chick(3)));
    c.placed.push({ browser: b, id: r1.id, date: D, lines: chick(3), pressedAt: r1.pressedAt });
    const sending = sendAll(b);
    await b.safe("取り消す", async () => b.addStatus(r1.id, "取り消し", { by: "自分" }));
    await sending;
    const r2 = await c.order(b, D, chick(3));
    c.ids = [r1.id, r2 && r2.id];
  }, extra: (c, server) => {
    const [a, b] = c.ids;
    const aCancel = statusOf(server, a).some((s) => s.Status === "取り消し");
    const bCancel = statusOf(server, b).filter((s) => s.Status === "取り消し").map((s) => s.By);
    return [{ name: "1回目は取り消し・2回目はのこる", ok: aCancel && bCancel.length === 0, detail: "1回目 取り消し " + aCancel + "・2回目の取り消し［" + bCancel.join("、") + "］", at: where("private overPerPerson(") }];
  } }) },
  { no: 103, name: "1日3個：23:59 に翌日分3個 → 翌日 8:01 に1個（同じ台・開きなおした台）", make: (rand) => { const reopen = rand() < 0.5; return { label: reopen ? "開きなおす" : "同じ台", start: "2026-11-24T23:59:00", limits: { "2026-11-25": { chickennanban: 100 } }, run: async (c) => {
    const p = c.student(302);
    const b = await c.open(p.name, p.info);
    const r1 = await c.order(b, "2026-11-25", chick(3));
    c.clock.jump((8 * 60 + 2) * 60 * 1000);
    const b2 = reopen ? await c.open(p.name, p.info) : b;
    const r2 = await c.order(b2, "2026-11-25", chick(1));
    c.ids = [r1 && r1.id, r2 && r2.id];
  }, extra: (c, server) => {
    const [a, b] = c.ids;
    const bBy = statusOf(server, b).filter((s) => s.Status === "取り消し").map((s) => s.By);
    const aBy = statusOf(server, a).filter((s) => s.Status === "取り消し").map((s) => s.By);
    return [{ name: "4個目（翌日 8:01）が「1日3個まで」で取り消し・前の3個はのこる", ok: !!b && bBy.indexOf("1日3個まで") >= 0 && aBy.length === 0, detail: "前の3個［" + aBy.join("、") + "］・4個目［" + bBy.join("、") + "］", at: where("private overPerPerson(") }];
  } }; } },
  { no: 104, name: "受け取り済 → 元にもどす → 受け取り済（生徒は開いたまま読みなおす）", make: () => ({ label: "行き来", limits: { [D]: { chickennanban: 100 } }, run: async (c) => {
    const p = c.student(303);
    const b = await c.open(p.name, p.info);
    const r = await c.order(b, D, chick(1));
    await sendAll(b);
    await b.safe("読みなおす", () => b.refreshTickets());
    const shop = await c.open(OWNER, null);
    shop.by = "弁当屋さん";
    for (const st of ["受け取り済", "未払い", "受け取り済"]) { await shop.safe("状態", async () => shop.addStatus(r.id, st)); await sendAll(shop); await sleepV(1500); await b.safe("読みなおす", () => b.refreshTickets()); }
    c.id = r.id; c.stu = b;
    const fresh = await c.open(p.name, p.info);
    c.freshStatus = fresh && fresh.getOrders().find((o) => o.id === r.id)?.status;
  }, extra: (c) => {
    const st = c.stu.getOrders().find((o) => o.id === c.id)?.status;
    return [
      { name: "開いたままの生徒の画面で 最後の状態が 受け取り済", ok: st === "受け取り済", detail: "生徒の画面：" + st + "・開きなおすと：" + c.freshStatus, at: where("if (!this.statusRows.some((x) => x.orderId === row.orderId && x.status === row.status))") },
    ];
  } }) },
  { no: 105, name: "弁当屋さんの画面を 9:00 に開いたまま1時間（あいだに 注文・もう1台の受け取り済・売り切れ・停止）", make: () => ({ label: "1時間", start: "2026-11-24T09:00:00", limits: { [D]: { chickennanban: 100 } }, run: async (c) => {
    const shop1 = await c.open(OWNER, null); shop1.by = "弁当屋さん";
    await crowd(c, 10, D, chick(1));
    const shop2 = await c.open(OWNER, null); shop2.by = "弁当屋さん";
    const first = shop2.getOrdersByDate(D)[0];
    if (first) { await shop2.safe("受け取り", async () => shop2.addStatus(first.id, "受け取り済")); await sendAll(shop2); }
    await shop2.safe("売り切れ", async () => shop2.setStop(D, "karaage", true)); await sendAll(shop2);
    await shop2.safe("止める", async () => shop2.setClosed(D, true, "事務室")); await sendAll(shop2);
    c.clock.jump(60 * 60 * 1000);
    await sleepV(30000); await sendAll(shop1); // 弁当屋さんの 10秒ごとの 送る
    if (typeof shop1.refreshToday === "function") await shop1.safe("読みなおす", () => shop1.refreshToday()); // 画面の 30秒ごとの 読みなおし（mountScreen の watchLeft・カード217）
    c.shop1 = shop1; c.firstId = first && first.id;
  }, extra: (c) => {
    const n = c.shop1.getOrdersByDate(D).length;
    const st = c.shop1.getOrders().find((o) => o.id === c.firstId)?.status;
    const stop = !!c.shop1.getStops(D).karaage, closed = c.shop1.getClosed(D);
    return [{ name: "開いたままの弁当屋さんに 新しい注文・受け取り済・売り切れ・停止が 出る", ok: n === 10 && st === "受け取り済" && stop && closed, detail: "注文 " + n + "／10件・1件目 " + st + "・売り切れ " + stop + "・停止 " + closed, at: "src/screens/mountScreen.ts:203（watchLeft）" }];
  } }) },
  { no: 106, name: "送る箱に 翌日分の注文が のこったまま、翌日 9:00 に開く", make: () => ({ label: "翌日に送る", start: "2026-11-24T10:00:00", limits: { "2026-11-25": { chickennanban: 100 } }, run: async (c) => {
    const p = c.student(304);
    const store = new Map();
    const b = await c.open(p.name, p.info, store);
    c.server.blockPosts.add(p.name);
    const r = await b.safe("注文", async () => screenOrder(b, c.clock, "2026-11-25", chick(1)));
    c.placed.push({ browser: b, id: r.id, date: "2026-11-25", lines: chick(1), pressedAt: r.pressedAt });
    await sendAll(b);
    c.server.blockPosts.delete(p.name);
    c.clock.jump(23 * 60 * 60 * 1000);
    const b2 = await c.open(p.name, p.info, store);
    await sendAll(b2); await sleepV(3000); await sendAll(b2);
    c.id = r.id; c.b2 = b2;
  }, extra: (c, server) => {
    const t = (server.lists["受付_2026-11"] || []).filter((x) => x.OrderId === c.id).length;
    const cancel = statusOf(server, c.id).map((s) => s.By);
    const no = c.b2.getOrders().find((o) => o.id === c.id)?.no;
    return [{ name: "翌日 9:00 に1回だけ届き、取り消されず、番号が決まる", ok: t === 1 && cancel.length === 0 && typeof no === "number", detail: "受付 " + t + "行・取り消し［" + cancel.join("、") + "］・番号 " + no, at: where("private stoppedReason(") }];
  } }) },
  { no: 107, name: "1日3個：3個 → 1個を送った直後に iPad を閉じる（読みなおしの前）", make: () => ({ label: "すぐ閉じる", limits: { [D]: { chickennanban: 100 } }, run: async (c) => {
    const p = c.student(305);
    const b = await c.open(p.name, p.info);
    const r1 = await c.order(b, D, chick(3));
    c.server.denyGet["受付_2026-11"] = true; // 送れたあとの 読みなおしだけ 失敗させる（＝ 読みなおす前に 閉じたのと同じ）
    const r2 = await b.safe("注文2", async () => screenOrder(b, c.clock, D, chick(1)));
    await sendAll(b);
    delete c.server.denyGet["受付_2026-11"];
    c.browsers.splice(c.browsers.indexOf(b), 1); // 閉じた（この画面は もう 送りなおさない・読みなおさない）
    c.ids = [r1 && r1.id, r2 && r2.id];
  }, extra: (c, server, office) => {
    const live = c.ids.filter((id) => id && office.getOrdersByDate(D).some((o) => o.id === id && o.status !== "取り消し"));
    const n = live.reduce((a, id) => a + office.getOrdersByDate(D).find((o) => o.id === id).totalCount, 0);
    return [{ name: "事務室の画面で その人の のこりが 3個以下", ok: n <= 3, detail: "事務室で のこった " + n + "個", at: where("private overPerPerson(") + "（事務室では 使われない）" }];
  } }) },
  { no: 108, name: "1日3個：自分の ID が読めない（currentuser 失敗）＋ 2台でクラスの入れ方がちがう", make: () => ({ label: "ID なし", limits: { [D]: { chickennanban: 100 } }, run: async (c) => {
    globalThis.WITH_ME = false;
    try {
      const p = c.student(306);
      const b1 = await c.open(p.name, p.info);
      const b2 = await c.open(p.name, { ...p.info, class: p.info.class.replace("年", "-").replace("組", "") });
      const r1 = await c.order(b1, D, chick(2));
      const r2 = await c.order(b2, D, chick(2));
      c.ids = [r1 && r1.id, r2 && r2.id];
    } finally { globalThis.WITH_ME = true; }
  }, extra: (c, server) => {
    const live = c.ids.filter((id) => id && !statusOf(server, id).some((s) => s.Status === "取り消し"));
    return [{ name: "のこった数 3個以下（作成者で数える）", ok: live.length * 2 <= 3, detail: "のこった " + live.length * 2 + "個", at: where("private orderFromItem(") + "・personKey" }];
  } }) },
  // カード220：自分の ID が 読めるとき、2台で クラスの書き方が ちがっても（1年1組／1-1）同じ人として 数える
  { no: 109, name: "1日3個：2台でクラスの入れ方がちがう（自分の ID は 読める）", make: () => ({ label: "書き方ちがい", limits: { [D]: { chickennanban: 100 } }, run: async (c) => {
    const p = c.student(307);
    const b1 = await c.open(p.name, p.info);
    const b2 = await c.open(p.name, { ...p.info, class: p.info.class.replace("年", "-").replace("組", "") });
    const r1 = await c.order(b1, D, chick(2));
    // 2台目は 送った直後に 閉じる（読みなおして 取り消しの行を 足す前・107番と同じ しかけ）→ 事務室の 計算だけが たより
    c.server.denyGet["受付_2026-11"] = true;
    const r2 = await b2.safe("注文2", async () => screenOrder(b2, c.clock, D, chick(2)));
    await sendAll(b2);
    delete c.server.denyGet["受付_2026-11"];
    c.browsers.splice(c.browsers.indexOf(b2), 1);
    c.ids = [r1 && r1.id, r2 && r2.id];
  }, extra: (c, server, office) => {
    const placed = c.ids.filter(Boolean).length;
    // 事務室の画面（219番：事務室でも 1人3個を 数える）：クラスの書き方が ちがっても 作成者の ID で 同じ人
    const offLive = c.ids.filter((id) => id && (office.getOrders().find((o) => o.id === id) || {}).status !== "取り消し");
    return [{ name: "2つとも 送れて、事務室の画面で のこったのは 1つ（2個）だけ", ok: placed === 2 && offLive.length === 1, detail: "送れた " + placed + "・事務室で のこった " + offLive.length * 2 + "個", at: where("private overPerPerson(") }];
  } }) },
  // ---- カード221 の 場面 ----
  { no: 110, name: "送る箱：注文の行が 404（リストが無い）→ 受付も 送らず、送れなかった箱に 2行（消さない）", make: () => ({ label: "注文が404", limits: { [D]: { chickennanban: 100 } }, run: async (c) => {
    const p = c.student(310);
    const store = new Map();
    const b = await c.open(p.name, p.info, store);
    const keep = c.server.lists["注文_2026-11"];
    delete c.server.lists["注文_2026-11"]; // 送る直前に 注文のリストが 無くなる
    const r = await b.safe("注文", async () => screenOrder(b, c.clock, D, chick(1)));
    await sendAll(b);
    c.server.lists["注文_2026-11"] = keep;
    c.id = r && r.id; c.b = b;
    c.failed = b.getFailed(); // 送れなかった箱（名前は サイトつき・カード222）
  }, extra: (c, server) => {
    const t = (server.lists["受付_2026-11"] || []).filter((x) => x.OrderId === c.id).length;
    const failed = c.failed.filter((f) => f.row && f.row.body && f.row.body.OrderId === c.id).map((f) => f.row.list.replace(/_.*/, "")).sort();
    const said = c.b.notices.some((n) => /注文を 送れませんでした/.test(n.text));
    const onScreen = c.b.getOrders().some((o) => o.id === c.id);
    return [{ name: "受付は 送らない・送れなかった箱に 注文と受付・知らせる・画面に のこさない", ok: t === 0 && failed.join() === "受付,注文" && said && !onScreen, detail: "受付 " + t + "行・送れなかった箱［" + failed.join("、") + "］・知らせ " + said + "・画面に " + onScreen, at: where("private dropPair(") }];
  } }) },
  { no: 111, name: "送る箱：注文は 届いて 受付だけ のこったまま 日をまたぐ → 受付も 送る（番号の無い注文を 作らない）", make: () => ({ label: "受付だけ", start: "2026-11-24T10:00:00", limits: { [D]: { chickennanban: 100 } }, run: async (c) => {
    const p = c.student(311);
    const store = new Map();
    const b = await c.open(p.name, p.info, store);
    const r = await c.order(b, D, chick(1));
    await sendAll(b);
    // 受付だけ 届かなかった ことにする（サーバーから 外して 送る箱に もどす）
    const rows = c.server.lists["受付_2026-11"];
    const i = rows.findIndex((x) => x.OrderId === r.id);
    const t = rows.splice(i, 1)[0];
    const body = { Title: t.Title, OrderId: t.OrderId, OrderDate: t.OrderDate, LinesJson: t.LinesJson };
    store.set("bento-sp-outbox:" + p.name, JSON.stringify([{ list: "受付_2026-11", body }]));
    c.clock.jump(24 * 60 * 60 * 1000); // 次の日
    const b2 = await c.open(p.name, p.info, store);
    await sendAll(b2); await sleepV(3000); await sendAll(b2);
    c.id = r.id; c.b2 = b2;
  }, extra: (c, server, office) => {
    const t = (server.lists["受付_2026-11"] || []).filter((x) => x.OrderId === c.id).length;
    const no = (office.getOrders().find((o) => o.id === c.id) || {}).no;
    return [{ name: "次の日でも 受付が 1回 届き、事務室で 番号が 決まる", ok: t === 1 && typeof no === "number", detail: "受付 " + t + "行・番号 " + no, at: where("const orderSent =") }];
  } }) },
  { no: 112, name: "今月の 注文のリストが 無い（持ち主が まだ開いていない）→ 空の画面でなく わけを出す", make: () => ({ label: "リストなし", limits: { [D]: { chickennanban: 100 } }, run: async (c) => {
    const keep = c.server.lists["注文_2026-11"];
    delete c.server.lists["注文_2026-11"];
    const b = makeBrowser(c.server, c.clock, "生徒112", null, c.errors);
    try { await b.init(c.months); c.msg = "（開けた）"; } catch (e) { c.msg = String(e && e.message); }
    c.server.lists["注文_2026-11"] = keep;
  }, extra: (c) => [{ name: "「11月の リストが ありません …持ち主が 一度 開いてください」と出る", ok: /11月の リストが ありません/.test(c.msg) && /持ち主/.test(c.msg), detail: c.msg, at: where("private checkRequiredLists(") }] }) },
  // ---- カード222 の 場面 ----
  { no: 113, name: "ポイント使用：届いたのに 返事が来なかった（届いたかも）→ 送りなおしても 2回 入らない（20 が 40 引かれない）", make: () => ({ label: "ポイント", limits: { [D]: { chickennanban: 100 } }, run: async (c) => {
    const shop = await c.open(OWNER, null);
    shop.by = "弁当屋さん";
    c.server.ensure("ポイント使用"); // にせ SharePoint に リストを 用意
    // usePoints は ポイントが足りないと 足さないので、じかに 1行 足す（add と同じ道）
    shop.add("ポイント使用", { Title: "1年1組 3番", Person: "1年1組 3番", Points: 20, By: "弁当屋さん" });
    await sendAll(shop);
    const sent = c.server.lists["ポイント使用"].slice(-1)[0];
    // 届いたのに 返事が来なかった ことにする：同じ行を「届いたかも」の印つきで 送る箱に もどす
    const body = { Title: sent.Title, Person: sent.Person, Points: sent.Points, By: sent.By, ClientRowId: sent.ClientRowId };
    shop.queueRows([{ list: "ポイント使用", body, maybeSent: true }]);
    await sendAll(shop);
    c.rowId = sent.ClientRowId;
  }, extra: (c, server) => {
    const n = (server.lists["ポイント使用"] || []).filter((r) => r.ClientRowId && r.ClientRowId === c.rowId).length;
    return [{ name: "行の見分け（ClientRowId）が付き、送りなおしても 1行だけ", ok: !!c.rowId && n === 1, detail: "見分け " + (c.rowId || "なし") + "・" + n + "行", at: where("const rowId = str(r.body.ClientRowId)") }];
  } }) },
  { no: 114, name: "保存（setItem）が いっぱいで 失敗 → 注文しないで 知らせる（送る箱にも 画面にも 入れない）", make: () => ({ label: "保存できない", limits: { [D]: { chickennanban: 100 } }, run: async (c) => {
    const p = c.student(314);
    const full = new Map();
    const b = await c.open(p.name, p.info, full);
    const set = full.set.bind(full);
    full.set = (k, v) => { if (String(k).indexOf("bento-sp-outbox") === 0) throw new Error("QuotaExceededError"); return set(k, v); };
    const before = b.getOrders().length;
    c.ok = b.addOrders({ shop: "bento", date: D, items: [{ id: "chickennanban", name: "チキン南蛮弁当", size: "normal", price: 500, qty: 1 }], totalCount: 1, totalPrice: 500 });
    c.added = b.getOrders().length - before;
    c.said = b.notices.some((n) => /保存が できませんでした/.test(n.text));
    full.set = set;
    await sendAll(b);
  }, extra: (c, server) => [{ name: "addOrders が false・画面に 入らない・知らせる・サーバーにも 入らない", ok: c.ok === false && c.added === 0 && c.said && (server.lists["注文_2026-11"] || []).length === 0, detail: "返り " + c.ok + "・画面 +" + c.added + "・知らせ " + c.said + "・注文の行 " + (server.lists["注文_2026-11"] || []).length, at: where("const saved = this.queueRows(") }] }) },
  { no: 115, name: "送る箱の名前に サイト：同じブラウザ・同じ人で ちがうサイトの 部品の箱は まざらない", make: () => ({ label: "2サイト", limits: { [D]: { chickennanban: 100 } }, run: async (c) => {
    const p = c.student(315);
    const store = new Map();
    const b = await c.open(p.name, p.info, store);
    c.server.blockPosts.add(p.name);
    await b.safe("注文", async () => screenOrder(b, c.clock, D, chick(1)));
    c.keys = [...store.keys()].filter((k) => k.indexOf("bento-sp-outbox") === 0);
    c.server.blockPosts.delete(p.name);
    await sendAll(b);
  }, extra: (c) => [{ name: "送る箱の名前に サイトの アドレスが 入っている", ok: c.keys.length > 0 && c.keys.every((k) => k.indexOf("fake.example/sites/test") > 0), detail: c.keys.join("・"), at: where("private key(k: string)") }] }) },
  { no: 116, name: "古い名前の箱（アカウントなし）に ほかの人の注文 → 今の人の箱へ うつさない（自分の分だけ うつす）", make: () => ({ label: "古い箱", limits: { [D]: { chickennanban: 100 } }, run: async (c) => {
    const p = c.student(316);
    const store = new Map();
    const other = { Title: "x", OrderId: "o-other", OrderDate: D, Shop: "bento", ItemsJson: JSON.stringify(chick(1)), TotalCount: 1, TotalPrice: 500, PersonClass: "", PersonNumber: "", PersonName: "ほかの人", Buyer: "student", EnteredBy: "" };
    const mine = { ...other, OrderId: "o-mine", PersonName: p.name };
    store.set("bento-sp-outbox", JSON.stringify([
      { list: "注文_2026-11", body: other }, { list: "受付_2026-11", body: { Title: D, OrderId: "o-other", OrderDate: D, LinesJson: JSON.stringify(chick(1)) } },
      { list: "注文_2026-11", body: mine }, { list: "受付_2026-11", body: { Title: D, OrderId: "o-mine", OrderDate: D, LinesJson: JSON.stringify(chick(1)) } },
    ]));
    const b = await c.open(p.name, null, store);
    await sendAll(b);
    c.left = JSON.parse(store.get("bento-sp-outbox") || "[]").map((r) => r.body.OrderId);
  }, extra: (c, server) => {
    const sent = (server.lists["注文_2026-11"] || []).map((r) => r.OrderId);
    return [{ name: "自分の組だけ 送り、ほかの人の組は 古い箱に のこる", ok: sent.includes("o-mine") && !sent.includes("o-other") && c.left.join() === "o-other,o-other", detail: "送った［" + sent.join("、") + "］・古い箱［" + c.left.join("、") + "］", at: where("private migrateOldBox(") }];
  } }) },
];

process.on("unhandledRejection", (e) => { console.error("見のがした例外：", e); });
const ROUNDS2 = Number(process.argv[2] || 5);
for (const scene of SCENES.filter((x) => !process.argv[3] || String(x.no) === process.argv[3])) {
  const bad = [];
  for (let k = 0; k < ROUNDS2; k++) {
    const seed = 100 * scene.no + k + 1;
    let r;
    try { r = await runOnce(scene, seed); } catch (e) { r = { checks: [{ name: "最後まで動いた", ok: false, detail: String(e && e.stack || e).split("\n").slice(0, 2).join(" ") }] }; }
    const f = r.checks.filter((x) => !x.ok);
    process.stdout.write(f.length ? "×" : "○");
    if (f.length) bad.push({ seed, label: scene.make(mulberry32(seed)).label, f });
  }
  console.log("  場面" + scene.no + "「" + scene.name + "」：" + (ROUNDS2 - bad.length) + "／" + ROUNDS2);
  for (const b of bad.slice(0, 3)) for (const x of b.f) console.log("     ×（種 " + b.seed + "・" + b.label + "）" + x.name + "：" + x.detail + (x.at ? "　← " + x.at : ""));
}

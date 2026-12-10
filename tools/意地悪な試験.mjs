// 「同時に注文・売り切れ」の 意地悪な試験（カード180・11/19 10:00 先生「ここの挙動は非常に繊細。何度も挑戦して、エラーやバグが出ないか確かめて」）
// 使い方：node tools/意地悪な試験.mjs [回数=20] [場面の番号=ぜんぶ]   （bento-order のフォルダで）
//   例：node tools/意地悪な試験.mjs 1 3   … 場面③を 1回だけ（種は 1）
//   再現：node tools/意地悪な試験.mjs --seed 12345 3   … 場面③を 種 12345 で1回
// ・部品の本物の読み書き src/data/spData.ts を そのまま使う（TypeScript を その場で JS にして動かす。npm の部品は ふやさない）
// ・相手は この中の「にせ SharePoint」（リストの 読む／足す・生徒は 注文リストの 自分の行だけ読める）。どこにも つながない
// ・時計は にせもの（VIRTUAL）：返事のおそさ・時刻は この中の時計で数え、本当には 1/40 の速さで待つ（30分 待つ場面は 時計を進める）
// ・乱数は 種（seed）から作るので、同じ種なら 同じ場面を もう一度 動かせる（つうしんの順は ほぼ同じ）
// ・毎回 たしかめる：番号の重なり 0／上限こえ 0／「売り切れでした」が出た人＝売り切れで取り消された人／送れずに残った 0（送りなおしのあと）
//   ／同じ注文が2回入らない／事務室・生徒で 番号と数が同じ／例外 0。場面⑥⑦は「止めたあと・しめ切りのあとに 受け付けた注文 0」も
// ・結果：docs/意地悪な試験.md（場面ごとの ○× と、失敗の 種・再現のしかた）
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
  // 作成者の ID（カード220：本物の SharePoint と同じく 名前から 決まった数。部品は だれの注文かを この ID で 数える）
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
    if (/\/_api\/web\/currentuser\?/.test(u)) return reply(200, { Id: uid(user) }); // 自分の ID（カード220）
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
  // 1 番号の重なり（カード377：同じ日・同じ人の 注文は 同じ 番号。ちがう 人が 同じ 番号に ならない・同じ人が 2つの 番号に ならない）
  let dup = 0;
  for (const d of dates) {
    const byNo = {}, byWho = {};
    for (const o of office.getOrdersByDate(d)) {
      if (typeof o.no !== "number" || o.no >= 9000) continue;
      const who = o.person ? office.personKey(o.person) : "?" + o.id;
      (byNo[o.no] = byNo[o.no] || new Set()).add(who);
      (byWho[who] = byWho[who] || new Set()).add(o.no);
    }
    for (const s of Object.values(byNo)) dup += s.size - 1;
    for (const s of Object.values(byWho)) dup += s.size - 1;
  }
  check("番号の重なり 0（ちがう人で 同じ No・同じ人で ちがう No が 無い）", dup === 0, dup + "件", where("private ranks()"));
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
  const nowD = new clock.Date(); const todayD = nowD.getFullYear() + "-" + String(nowD.getMonth() + 1).padStart(2, "0") + "-" + String(nowD.getDate()).padStart(2, "0");
  const sampleDates = dates.filter((d) => (s.limits || {})[d] && d >= todayD); // 過ぎた日の のこりは 生徒は 読まない（カード223）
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
const SCENES = [
  { no: 1, name: "人数 10／50／100／200 × 上限 1／5／20／なし", make: (rand) => { const g = GRID[Math.floor(rand() * GRID.length)]; return { label: g.n + "人・上限" + (g.lim === null ? "なし" : g.lim), limits: { [D]: { chickennanban: g.lim } }, run: (c) => crowd(c, g.n, D, lines1) }; } },
  { no: 2, name: "返事のおそさ 40〜160ms／500〜2000ms／ときどき5秒", make: (rand) => { const k = Math.floor(rand() * 3); const net = [{ latency: [40, 160] }, { latency: [500, 2000] }, { latency: [40, 160], spike: 0.08 }][k]; return { label: ["ふつう", "おそい", "ときどき5秒"][k], net, limits: { [D]: { chickennanban: 20 } }, run: (c) => crowd(c, 50, D, lines1, 3000) }; } },
  { no: 3, name: "通信の失敗（500・429・時間切れ・同じ行が2回届く）→ 送りなおし", make: () => ({ label: "失敗まぜ", net: { latency: [40, 300], fail500: 0.05, fail429: 0.05, timeout: 0.03, lost: 0.03 }, limits: { [D]: { chickennanban: 20 } }, run: (c) => crowd(c, 50, D, lines1, 3000) }) },
  { no: 4, name: "同じ人の連打・同じ人が2台", make: () => ({ label: "連打と2台", limits: { [D]: { chickennanban: 10 } }, run: async (c) => {
    await Promise.all(Array.from({ length: 20 }, async (_, i) => {
      const p = c.student(i);
      const b1 = await c.open(p.name, p.info);
      if (!b1) return;
      if (i % 2 === 0) { await Promise.all([c.order(b1, D, lines1), c.order(b1, D, lines1)]); } // 連打（2回 注文する）
      else { const b2 = await c.open(p.name, p.info); await Promise.all([c.order(b1, D, lines1), c.order(b2, D, lines1)]); } // 2台
    }));
  } }) },
  { no: 5, name: "送ってすぐ自分で取り消す／売り切れの取り消しと同時", make: () => ({ label: "すぐ取り消す", limits: { [D]: { chickennanban: 10 } }, run: async (c) => {
    await Promise.all(Array.from({ length: 30 }, async (_, i) => {
      const p = c.student(i);
      const b = await c.open(p.name, p.info);
      if (!b) return;
      await sleepV(c.rand() * 1000);
      const r = await b.safe("注文", async () => screenOrder(b, c.clock, D, lines1));
      if (!r || !r.ok) return;
      c.placed.push({ browser: b, id: r.id, date: D, lines: lines1, pressedAt: r.pressedAt });
      const sending = sendAll(b);
      if (i % 3 === 0) { await sleepV(c.rand() * 200); const okc = await b.safe("取り消す", async () => b.addStatus(r.id, "取り消し", { by: "自分" })); if (okc) c.selfCancel = (c.selfCancel || 0) + 1; }
      await sending;
      await sendAll(b);
    }));
  }, extra: (c, server, office) => {
    // 自分で取り消した注文は、上限の数に入らない（取り消した人の分だけ ほかの人が入れる）。取り消しは どれも 届いている
    const sent = server.lists["状態の記録_2026-11"].filter((r) => r.By === "自分").length;
    const want = c.selfCancel || 0;
    return [{ name: "自分の取り消しが ぜんぶ届いた", ok: sent === want, detail: "押した " + want + "件・届いた " + sent + "件", at: where("public addStatus(") }];
  } }) },
  { no: 6, name: "途中で弁当屋さんが「売り切れにする」・事務室が「今日の注文を止める」", make: (rand) => { const which = rand() < 0.5 ? "stop" : "close"; return { label: which === "stop" ? "売り切れにする" : "注文を止める", limits: { [D]: { chickennanban: 100 } }, run: async (c) => {
    const shop = await c.open(OWNER, null);
    if (!shop) throw new Error("弁当屋さんが開けなかった");
    const crowdP = crowd(c, 50, D, lines1, 4000, 2000);
    await sleepV(1500 + c.rand() * 1000);
    await shop.safe("止める", async () => { if (which === "stop") shop.setStop(D, "chickennanban", true); else shop.setClosed(D, true, "事務室"); await shop.flushOutbox(); });
    c.stopId = (which === "stop" ? c.server.lists["売り切れ"] : c.server.lists["止めた日"]).slice(-1)[0];
    await crowdP;
  }, extra: (c, server, office) => {
    // 止めた行が SharePoint に入った あとに 入った注文（受付の ID が大きい）のうち、取り消されずに のこった数（187番：入っても 取り消されれば よい）
    const stopRow = c.stopId;
    const afterRows = stopRow ? server.lists["受付_2026-11"].filter((r) => r.ID > stopRow.ID) : [];
    const status = {};
    for (const o of office.getOrdersByDate(D)) status[o.id] = o.status;
    const live = afterRows.filter((r) => status[r.OrderId] !== "取り消し").length;
    return [{ name: "止めたあとに 受け付けて のこった注文 0", ok: live === 0, detail: "止めたあとに 入った " + afterRows.length + "件・のこった " + live + "件", at: where("private stoppedReason(") }];
  } }; } },
  { no: 7, name: "10:45 ちょうど・23:59:59→0:00 をまたぐ", make: (rand) => { const k = rand() < 0.5 ? "1045" : "0000"; return k === "1045"
    ? { label: "10:45", start: "2026-11-24T10:44:58", limits: { [D]: { chickennanban: 100 } }, run: (c) => crowd(c, 40, D, lines1, 4000, 200), extra: (c) => {
      const late = c.placed.filter((p) => p.date === D && p.pressedAt >= new Date("2026-11-24T10:45:00").getTime()).length;
      return [{ name: "10:45 のあとに押した 今日の注文 0", ok: late === 0, detail: late + "件", at: "screenOrder（試作 app.js の checkOrder）" }];
    } }
    : { label: "23:59→0:00", start: "2026-11-24T23:59:58", months: ["2026-11"], limits: { "2026-11-25": { chickennanban: 100 } }, run: (c) => crowd(c, 40, "2026-11-25", lines1, 4000, 200), extra: (c) => {
      const early = c.placed.filter((p) => p.pressedAt >= new Date("2026-11-25T00:00:00").getTime()).length;
      return [{ name: "0:00 のあと（25日の 8:00前）に押した 25日の注文 0", ok: early === 0, detail: early + "件", at: "screenOrder（試作 app.js の checkOrder）" }];
    } }; } },
  { no: 8, name: "1つの注文に2品（片方だけ上限こえ）", make: () => ({ label: "2品", limits: { [D]: { chickennanban: 5, karaage: null } }, run: (c) => crowd(c, 30, D, [{ id: "chickennanban", qty: 1 }, { id: "karaage", qty: 1 }]), extra: (c, server, office) => {
    // チキン南蛮が こえて取り消された注文は、からあげも 数に入らない（注文ごと 取り消し）
    const live = office.getOrdersByDate(D).filter((o) => o.status !== "取り消し");
    const kara = live.reduce((a, o) => a + o.items.filter((x) => x.id === "karaage").length, 0);
    const chick = live.reduce((a, o) => a + o.items.filter((x) => x.id === "chickennanban").length, 0);
    return [{ name: "取り消した注文の もう1品も 数に入らない", ok: kara === chick, detail: "チキン南蛮 " + chick + "・からあげ " + kara, at: where("private overOrders(") }];
  } }) },
  { no: 9, name: "月をまたぐ（受付が2か月）", make: () => ({ label: "11/30・12/1", start: "2026-11-27T09:30:00", months: ["2026-11", "2026-12"], limits: { "2026-11-30": { chickennanban: 10 }, "2026-12-01": { chickennanban: 10 } }, run: (c) => crowd(c, 40, null, null).catch(() => {}) }) },
  { no: 10, name: "開いたまま30分おいてから押す", make: () => ({ label: "30分", limits: { [D]: { chickennanban: 15 } }, run: async (c) => {
    const early = await Promise.all(Array.from({ length: 25 }, async (_, i) => { const p = c.student(i); return c.open(p.name, p.info); })); // 先に開いて おいておく
    // その間に ほかの 15人が注文
    await Promise.all(Array.from({ length: 15 }, async (_, i) => { const p = c.student(100 + i); const b = await c.open(p.name, p.info); await c.order(b, D, lines1); }));
    c.clock.jump(30 * 60 * 1000);
    await Promise.all(early.filter(Boolean).map(async (b) => { await sleepV(c.rand() * 500); await c.order(b, D, lines1); }));
  } }) },
];
// 場面⑨：日を 2つに分けて注文する（crowd の date=null を ここで 分ける）
// ---- カード188 の 場面 ----
SCENES.push(
  { no: 11, name: "箱が空のときに 送る（弁当屋さんの 10秒ごと）→ そのあと 受け取り済", make: () => ({ label: "空で送る", limits: { [D]: { chickennanban: 20 } }, run: async (c) => {
    await crowd(c, 10, D, lines1, 500);
    const shop = await c.open(OWNER, null);
    if (!shop) throw new Error("弁当屋さんが開けなかった");
    shop.by = "弁当屋さん";
    await shop.safe("空で送る", () => shop.flushOutbox()); // 箱は 空
    c.received = shop.getOrdersByDate(D).filter((o) => o.status !== "取り消し").slice(0, 3);
    for (const o of c.received) shop.addStatus(o.id, "受け取り済");
    await shop.safe("送る", () => shop.flushOutbox()); // 画面の 送り（弁当屋さんの sendNow と同じ）が 終わるまで
    c.shopLeft = shop.getOutbox().length; // 送りなおしの前（画面の 自分の送りだけで 届いたか）
  }, extra: (c, server) => {
    const got = (server.lists["状態の記録_2026-11"] || []).filter((r) => r.Status === "受け取り済").length;
    return [{ name: "受け取り済が 送りなおしを待たずに 届いた", ok: c.shopLeft === 0 && got === c.received.length, detail: "送る待ち " + c.shopLeft + "件・届いた " + got + "／" + c.received.length, at: where("public flushOutbox()") }];
  } }) },
  { no: 12, name: "箱の先頭に 403 の行（権限が無いリスト）", make: () => ({ label: "403 の行", limits: { [D]: { chickennanban: 20 } }, run: async (c) => {
    await Promise.all(Array.from({ length: 10 }, async (_, i) => {
      const p = c.student(i);
      const b = await c.open(p.name, p.info);
      if (!b) return;
      b.store.set(b.key("bento-sp-outbox"), /* カード192：箱は アカウントごと・222：サイトも */ JSON.stringify([{ list: "禁止_2026-11", body: { Title: "x" } }]));
      await c.order(b, D, lines1);
    }));
  }, extra: (c, server) => {
    const failed = c.browsers.reduce((a, b) => a + (typeof b.getFailed === "function" ? b.getFailed().length : 0), 0);
    const got = (server.lists["受付_2026-11"] || []).length;
    return [{ name: "403 の行は 外して 別の箱へ・ほかの注文は 届いた", ok: failed === 10 && got === c.placed.length, detail: "外した " + failed + "行・届いた受付 " + got + "／" + c.placed.length, at: where("private dropRow(") }];
  } }) },
  { no: 13, name: "同じブラウザの 画面2つ（タブ2つ）", make: () => ({ label: "タブ2つ", limits: { [D]: { chickennanban: 10 } }, run: async (c) => {
    await Promise.all(Array.from({ length: 20 }, async (_, i) => {
      const p = c.student(i);
      const store = new Map();
      const t1 = await c.open(p.name, p.info, store);
      const t2 = await c.open(p.name, p.info, store); // 同じ保存の箱
      if (!t1 || !t2) return;
      await sleepV(c.rand() * 1000);
      const r = await t1.safe("注文", async () => screenOrder(t1, c.clock, D, lines1));
      if (!r || !r.ok) return;
      c.placed.push({ browser: t1, id: r.id, date: D, lines: lines1, pressedAt: r.pressedAt });
      await Promise.all([sendAll(t1), sendAll(t2)]); // 2つの画面が 同時に 送る
    }));
  } }) },
);
// ---- カード192 の 場面 ----
const mine = (b) => b.getOrdersByPerson(b.getUser());
SCENES.push(
  { no: 14, name: "電波が弱くて 送れないまま 開きなおす（送る箱の注文が 見えて 送られる・日が過ぎた分は 送らない）", make: () => ({ label: "開きなおす", limits: { [D]: { chickennanban: 20 } }, run: async (c) => {
    // 生徒001：今日の分を 送れないまま → 開きなおすと 自分の注文に 出て、電波がもどると 1回だけ 送られる
    const p = c.student(0);
    const store = new Map();
    c.server.blockPosts.add(p.name);
    const a = await c.open(p.name, p.info, store);
    const r = await a.safe("注文", async () => screenOrder(a, c.clock, D, lines1));
    await sendAll(a);
    c.a1 = { left: a.getOutbox().length, id: r && r.id };
    const a2 = await c.open(p.name, p.info, store); // 開きなおす（まだ 送れない）
    c.a1.seen = a2 ? mine(a2).some((o) => o.id === c.a1.id) : false;
    c.server.blockPosts.delete(p.name);
    if (a2) { await sendAll(a2); c.placed.push({ browser: a2, id: c.a1.id, date: D, lines: lines1, pressedAt: 0 }); }
    // 生徒002：あした（11/25）の分を 送れないまま → 2日 たってから 開く → 送らない・知らせる
    const q = c.student(1);
    const store2 = new Map();
    c.server.blockPosts.add(q.name);
    const b = await c.open(q.name, q.info, store2);
    const r2 = await b.safe("注文", async () => screenOrder(b, c.clock, "2026-11-25", lines1));
    c.b1 = { id: r2 && r2.id };
    await sendAll(b); // 送ろうとして 送れない（返事を待ってから 時計を進める）
    c.clock.jump(2 * 24 * 3600 * 1000);
    c.server.blockPosts.delete(q.name);
    const b2 = await c.open(q.name, q.info, store2);
    if (b2) await sendAll(b2);
    c.b1.left = b2 ? b2.getOutbox().length : -1;
    c.b1.failed = b2 ? b2.getFailed().length : -1;
    c.b1.told = b2 ? b2.notices.some((n) => /日が 過ぎた/.test(n.text)) : false;
  }, extra: (c, server) => {
    const sentA = server.lists["受付_2026-11"].filter((t) => t.OrderId === c.a1.id).length;
    const sentB = server.lists["受付_2026-11"].filter((t) => t.OrderId === c.b1.id).length + server.lists["注文_2026-11"].filter((t) => t.OrderId === c.b1.id).length;
    return [
      { name: "開きなおしても 送れていない注文が 自分の注文に出る", ok: c.a1.left > 0 && c.a1.seen, detail: "送る待ち " + c.a1.left + "件・見えた " + c.a1.seen, at: where("private showOutboxOrders(") },
      { name: "電波がもどると 1回だけ 送られる", ok: sentA === 1, detail: "受付 " + sentA + "行", at: where("private showOutboxOrders(") },
      { name: "日が過ぎた 注文は 送らずに 知らせる", ok: sentB === 0 && c.b1.left === 0 && c.b1.failed >= 1 && c.b1.told, detail: "送った " + sentB + "行・のこり " + c.b1.left + "・外した " + c.b1.failed + "・知らせ " + c.b1.told, at: where("日付が 過ぎた 注文・受付は 送らない") },
    ];
  } }) },
  { no: 15, name: "締め切り：10:40 に 送れないまま 押し、11:30 に 送られる", make: () => ({ label: "10:40→11:30", start: "2026-11-24T10:40:00", limits: { [D]: { chickennanban: 20 } }, run: async (c) => {
    await Promise.all(Array.from({ length: 5 }, async (_, i) => {
      const p = c.student(i);
      c.server.blockPosts.add(p.name);
      const b = await c.open(p.name, p.info);
      if (!b) return;
      const r = await b.safe("注文", async () => screenOrder(b, c.clock, D, lines1));
      if (r && r.ok) c.placed.push({ browser: b, id: r.id, date: D, lines: lines1, pressedAt: r.pressedAt });
      await sendAll(b);
    }));
    c.clock.jump(50 * 60 * 1000); // 11:30
    for (let i = 0; i < 5; i++) c.server.blockPosts.delete(c.student(i).name);
    await Promise.all(c.browsers.map((b) => sendAll(b)));
  }, extra: (c, server, office) => {
    const live = office.getOrdersByDate(D).filter((o) => o.status !== "取り消し").length;
    const told = c.placed.filter((p) => p.browser.notices.some((n) => /締め切り/.test(n.text))).length;
    return [{ name: "締め切りのあとに 届いた注文は 取り消して 知らせる", ok: live === 0 && told === c.placed.length && c.placed.length > 0, detail: "のこった " + live + "件・知らせ " + told + "／" + c.placed.length, at: where("private stoppedReason(") }];
  } }) },
  { no: 16, name: "生徒は 表を2つ（請求済・来なかったの解除）読めない（403）", make: () => ({ label: "403 の表", limits: { [D]: { chickennanban: 10 } }, run: async (c) => {
    c.server.denyGet["請求済"] = true;
    c.server.denyGet["来なかったの解除"] = true;
    await crowd(c, 15, D, lines1, 1500);
  }, extra: (c) => {
    const told = c.browsers.filter((b) => (b.readIssues || []).some((x) => /請求済/.test(x))).length;
    return [{ name: "読めない表が あっても 開けて 注文できる（読めなかった表は 知らせる）", ok: c.placed.length > 0 && told === c.browsers.length, detail: "注文 " + c.placed.length + "件・知らせ " + told + "／" + c.browsers.length + "人", at: where("private optional(") }];
  } }) },
  { no: 17, name: "取り消しと のこり：上限2 で A・B・C（売り切れ）→ A が取り消す → D が注文", make: () => ({ label: "A取り消し→D", limits: { [D]: { chickennanban: 2 } }, run: async (c) => {
    for (let i = 0; i < 3; i++) { const p = c.student(i); const b = await c.open(p.name, p.info); await c.order(b, D, lines1); }
    const a = c.placed[0];
    a.browser.addStatus(a.id, "取り消し", { by: "自分" });
    await sendAll(a.browser);
    const p = c.student(3);
    const d = await c.open(p.name, p.info);
    c.dLeft = d ? (d.getLimits(D).chickennanban ?? 0) - d.getOrdersByDate(D).filter((o) => o.status !== "取り消し").length : -1;
    const before = c.placed.length;
    await c.order(d, D, lines1);
    c.dPlaced = c.placed.length > before ? c.placed[c.placed.length - 1] : null;
  }, extra: (c, server, office) => {
    const dStatus = c.dPlaced ? (office.getOrders().find((o) => o.id === c.dPlaced.id) || {}).status : "（注文できなかった）";
    const dSold = c.dPlaced ? c.dPlaced.browser.notices.some((n) => /売り切れ/.test(n.text)) : true;
    return [{ name: "のこり1個と出たら D は 注文できて 売り切れにならない", ok: c.dLeft === 1 && !!c.dPlaced && dStatus !== "取り消し" && !dSold, detail: "D の画面の のこり " + c.dLeft + "・D の注文 " + dStatus, at: where("private overOrders(") }];
  } }) },
  { no: 18, name: "上限を 途中で 上げる（3 → 6）", make: () => ({ label: "3→6", limits: { [D]: { chickennanban: 3 } }, run: async (c) => {
    for (let i = 0; i < 6; i++) { const p = c.student(i); const b = await c.open(p.name, p.info); await c.order(b, D, lines1); } // 3人は 売り切れ
    const office = await c.open(OWNER, null);
    office.addLimits(D, { chickennanban: 6 });
    await sendAll(office);
    c.later = [];
    for (let i = 6; i < 9; i++) { const p = c.student(i); const b = await c.open(p.name, p.info); const n = c.placed.length; await c.order(b, D, lines1); if (c.placed.length > n) c.later.push(c.placed[c.placed.length - 1]); }
    c.limits[D] = { chickennanban: 6 }; // たしかめる側の上限も 6
  }, extra: (c, server, office) => {
    const ok3 = c.later.filter((p) => (office.getOrders().find((o) => o.id === p.id) || {}).status !== "取り消し").length;
    return [{ name: "上げたあとの 3人は 入れる", ok: ok3 === 3, detail: "入れた " + ok3 + "／3人", at: where("private async readLimits(") }];
  } }) },
  { no: 19, name: "1台を 2人で使う（前の人の 送れていない注文・クラス番号）", make: () => ({ label: "1台を2人", limits: { [D]: { chickennanban: 20 } }, run: async (c) => {
    const store = new Map(); // 同じ iPad
    const pa = c.student(0), pb = c.student(1);
    c.server.blockPosts.add(pa.name);
    const a = await c.open(pa.name, pa.info, store);
    const r = await a.safe("注文", async () => screenOrder(a, c.clock, D, lines1));
    await sendAll(a);
    c.aId = r && r.id;
    const b = await c.open(pb.name, null, store); // 2人目（ログインの記録は 入れない）
    if (b) { await sendAll(b); c.bInfo = b.getUserInfo(); }
    c.server.blockPosts.delete(pa.name);
    const a2 = await c.open(pa.name, null, store); // 1人目が もどる
    if (a2) { await sendAll(a2); c.placed.push({ browser: a2, id: c.aId, date: D, lines: lines1, pressedAt: 0 }); }
  }, extra: (c, server) => {
    const rows = server.lists["受付_2026-11"].filter((t) => t.OrderId === c.aId);
    const byB = rows.filter((t) => t.Author.Title === c.student(1).name).length;
    const byA = rows.filter((t) => t.Author.Title === c.student(0).name).length;
    const cls = c.bInfo ? c.bInfo.class : "?";
    return [{ name: "前の人の注文は 次の人の名前で 送られない・クラス番号も 引きつがない", ok: byB === 0 && byA === 1 && cls === "", detail: "1人目の名前で " + byA + "行・2人目の名前で " + byB + "行・2人目のクラス「" + cls + "」", at: where("private key(") }];
  } }) },
  { no: 20, name: "声（生徒が送る → 事務室で見える）", make: () => ({ label: "声", limits: {}, run: async (c) => {
    const p = c.student(0);
    const b = await c.open(p.name, p.info);
    if (b) { b.addVoices({ text: "からあげ弁当を ふやしてほしい", kind: "want" }); await sendAll(b); }
  }, extra: () => [] }) },
);
// ---- カード198 の 場面（1人 1日 同じ品は 3個まで）----
// screenOrder は 1人の数を 見ないので、生徒が Console から 足したのと 同じ（画面の 確かめを 通らない）
const chick = (n) => [{ id: "chickennanban", qty: n }];
SCENES.push(
  { no: 21, name: "1日3個まで・全部の品の合計（2回に分けて4個・2台・Console で4個・別の日・ほかの品・自分で取り消し）", make: (rand) => { const bad = rand() < 0.5; return { label: bad ? "失敗まぜ" : "ふつう", net: bad ? { latency: [40, 300], fail500: 0.05, fail429: 0.05, timeout: 0.03, lost: 0.03 } : { latency: [40, 160] }, limits: { [D]: { chickennanban: 100, karaage: null } }, run: async (c) => {
    c.expect = []; // 取り消されるはずの注文（2台は どちらか1つ）
    c.keep = [];   // 取り消されては いけない注文
    const who = (i) => c.student(200 + i);
    const seq = async (i, steps) => { const p = who(i); const b = await c.open(p.name, p.info); if (!b) return []; const ids = []; for (const s of steps) { const r = await c.order(b, s.date || D, s.lines); ids.push(r && r.ok ? r.id : null); } return ids; };
    await Promise.all([
      // A：3個 → 1個（4個目）
      seq(0, [{ lines: chick(3) }, { lines: chick(1) }]).then(([a1, a2]) => { c.keep.push(a1); c.expect.push(a2); }),
      // B：2個 → 2個（あとの 2個の注文ごと）
      seq(1, [{ lines: chick(2) }, { lines: chick(2) }]).then(([b1, b2]) => { c.keep.push(b1); c.expect.push(b2); }),
      // D：1回で 4個（Console）
      seq(2, [{ lines: chick(4) }]).then(([d1]) => { c.expect.push(d1); }),
      // E：3個（24日）＋3個（25日）＝ のこる・からあげ3個（24日）＝ 全部の品で 6個に なるので 取り消し（カード219）
      seq(3, [{ lines: chick(3) }, { lines: chick(3), date: "2026-11-25" }, { lines: [{ id: "karaage", qty: 3 }] }]).then(([e1, e2, e3]) => { c.keep.push(e1, e2); c.expect.push(e3); }),
      // F：チキン1＋からあげ1（2個）→ チキン2＋からあげ3（合計 7個 → 注文ごと）
      seq(4, [{ lines: [{ id: "chickennanban", qty: 1 }, { id: "karaage", qty: 1 }] }, { lines: [{ id: "chickennanban", qty: 2 }, { id: "karaage", qty: 3 }] }]).then(([f1, f2]) => { c.keep.push(f1); c.expect.push(f2); }),
      // C：同じ人が 2台で 2個ずつ（どちらか1つ）
      (async () => { const p = who(5); const b1 = await c.open(p.name, p.info); const b2 = await c.open(p.name, p.info); if (!b1 || !b2) return; const [r1, r2] = await Promise.all([c.order(b1, D, chick(2)), c.order(b2, D, chick(2))]); c.pairC = [r1 && r1.id, r2 && r2.id]; })(),
      // G：3個 → 自分で取り消し → 3個（取り消した分は 数えない）
      (async () => { const p = who(6); const b = await c.open(p.name, p.info); if (!b) return; const r1 = await c.order(b, D, chick(3)); if (r1 && r1.ok) { await b.safe("取り消す", async () => b.addStatus(r1.id, "取り消し", { by: "自分" })); await sendAll(b); } const r2 = await c.order(b, D, chick(3)); c.keep.push(r2 && r2.id); })(),
    ]);
  }, extra: (c, server, office) => {
    const st = {};
    for (const d of [D, "2026-11-25"]) for (const o of office.getOrdersByDate(d)) st[o.id] = o.status;
    const byDay = new Set((server.lists["状態の記録_2026-11"] || []).filter((r) => r.Status === "取り消し" && r.By === "1日3個まで").map((r) => r.OrderId));
    // 1 1人・1日で 取り消していない数（全部の品）が 3個以下（カード219）
    let overN = 0;
    const sum = {};
    for (const d of [D, "2026-11-25"]) for (const o of office.getOrdersByDate(d)) { if (o.status === "取り消し") continue; for (const l of o.items) { const k = office.personKey(o.person) + "|" + d; sum[k] = (sum[k] || 0) + l.qty; } }
    for (const k of Object.keys(sum)) if (sum[k] > 3) overN += 1;
    // 2 取り消されるはずの注文が「1日3個まで」で 取り消された／のこるはずの注文は のこった
    const missed = c.expect.filter((id) => !id || !byDay.has(id)).length;
    const wrong = c.keep.filter((id) => !id || st[id] === "取り消し").length;
    const pair = (c.pairC || []).filter(Boolean);
    const pairCanceled = pair.filter((id) => byDay.has(id)).length;
    // 3 「1日3個までです」の知らせ ＝ その画面の 注文が「1日3個まで」で 取り消された数
    let noticeDiff = 0;
    for (const b of c.browsers) {
      const mine = c.placed.filter((p) => p.browser === b && byDay.has(p.id)).length;
      const said = b.notices.filter((n) => n.result === "failed" && /1日に ぜんぶの品で 3個までです/.test(n.text)).length;
      noticeDiff += Math.abs(mine - said);
    }
    return [
      { name: "1人・1日で のこった数（全部の品）3個以下", ok: overN === 0, detail: overN + "件 こえた", at: where("private overPerPerson(") },
      { name: "4個目の注文が 取り消され、ほかは のこる", ok: missed === 0 && wrong === 0 && pair.length === 2 && pairCanceled === 1 && byDay.size === c.expect.length + 1, detail: "取り消しもれ " + missed + "・取り消しすぎ " + wrong + "・2台で取り消し " + pairCanceled + "／" + pair.length + "・1日3個までの行 " + byDay.size, at: where("} else if (overDay[t.orderId]) {") },
      { name: "「1日3個までです」＝ 1日3個までで 取り消された", ok: noticeDiff === 0, detail: noticeDiff + "件ずれ", at: where("this.notice('⛔ 1日に") },
    ];
  } }; } },
);
// カード363（11/26 18:0x 先生が 本物 1.24 で 見つけた）：練習モードで 17:00 に 2人が 同時に、のこり 2個の 品を 2個ずつ
// → 練習でも ふつうの 注文と 同じ（受付・控えの番号・のこり）。1人は のこり、もう1人は 売り切れで 取り消し＋知らせ。締め切り・止めた では 取り消さない
SCENES.push(
  { no: 22, name: "練習モード：17:00 に 2人が 同時に のこり2個を 2個ずつ（1人は 入る・1人は 売り切れで 知らせ）", make: () => ({ label: "練習 17:00", start: "2026-11-24T17:00:00", limits: { [D]: { chickennanban: 2 } }, run: async (c) => {
    const owner = await c.open(OWNER, null);
    if (!owner) throw new Error("事務室が 開けなかった");
    await owner.safe("練習モード", async () => { owner.setPractice(true, "事務室"); await owner.flushOutbox(); });
    const m = MENU.find((x) => x.id === "chickennanban");
    const items = [{ id: m.id, name: m.name, size: "normal", price: m.price, qty: 2 }];
    const two = await Promise.all([0, 1].map(async (i) => { const p = c.student(i); const b = await c.open(p.name, p.info); if (b) await b.refreshTickets(true); return b; }));
    await Promise.all(two.filter(Boolean).map(async (b) => {
      const ok = await b.safe("注文", async () => b.addOrders({ shop: "bento", date: D, items, totalCount: 2, totalPrice: m.price * 2 }));
      if (ok) { const mine = b.getOrders().filter((o) => o.date === D); c.placed.push({ browser: b, id: mine[mine.length - 1].id, date: D, lines: [{ id: m.id, qty: 2 }] }); }
      await sendAll(b);
    }));
    await Promise.all(c.browsers.map((b) => sendAll(b)));
  }, extra: (c, server, office) => {
    const st = {};
    for (const o of office.getOrdersByDate(D)) st[o.id] = o.status;
    const live = c.placed.filter((p) => st[p.id] && st[p.id] !== "取り消し").length;
    const byTime = server.lists["状態の記録_2026-11"].filter((r) => r.By === "締め切り" || r.By === "止めた").length;
    const told = c.placed.filter((p) => st[p.id] === "取り消し" && p.browser.notices.some((n) => n.result === "failed" && /売り切れ/.test(n.text))).length;
    const tickets = server.lists["受付_2026-11"].filter((t) => c.placed.some((p) => p.id === t.OrderId)).length;
    return [
      { name: "練習中でも ふつうの 注文と 同じ（受付 2行・o- の 番号）", ok: c.placed.length === 2 && tickets === 2 && c.placed.every((p) => /^o-/.test(p.id)), detail: "注文 " + c.placed.length + "・受付 " + tickets, at: where("練習モードでも ふつうの 注文と 同じ 道") },
      { name: "1人だけ 入る・もう1人は 売り切れで 取り消し＋知らせ", ok: live === 1 && told === 1, detail: "のこった " + live + "・知らせ " + told, at: where("private overOrders(") },
      { name: "練習中は 締め切り・止めた で 取り消さない", ok: byTime === 0, detail: "締め切り・止めた の 取り消し " + byTime + "行", at: where("練習中なら、受付の 時刻・しめ切り・止めた日 は 見ない") },
    ];
  } }) },
);
SCENES[8].make = () => ({ label: "11/30・12/1", start: "2026-11-27T09:30:00", months: ["2026-11", "2026-12"], limits: { "2026-11-30": { chickennanban: 10 }, "2026-12-01": { chickennanban: 10 } }, run: async (c) => {
  await Promise.all(Array.from({ length: 40 }, async (_, i) => {
    const p = c.student(i);
    const b = await c.open(p.name, p.info);
    await sleepV(c.rand() * 2000);
    await c.order(b, i % 2 ? "2026-11-30" : "2026-12-01", lines1);
  }));
} });

// ---------- 動かす ----------
process.on("unhandledRejection", (e) => { console.error("見のがした例外：", e); });
const all = [];
const t0 = performance.now();
for (const scene of SCENES) {
  if (ONLY && scene.no !== ONLY) continue;
  const runs = [];
  for (let k = 0; k < ROUNDS; k++) {
    const seed = fixedSeed !== null ? fixedSeed : 1000 * scene.no + k + 1;
    let r;
    try { r = await runOnce(scene, seed); } catch (e) { r = { checks: [{ name: "試験が最後まで動いた", ok: false, detail: String(e && e.stack || e).split("\n").slice(0, 2).join(" "), at: "" }], info: {} }; }
    r.seed = seed;
    r.label = scene.make(mulberry32(seed)).label;
    runs.push(r);
    const bad = r.checks.filter((c) => !c.ok);
    process.stdout.write(bad.length ? "×" : "○");
  }
  const failed = runs.filter((r) => r.checks.some((c) => !c.ok));
  console.log(` ⑩`.replace("⑩", "") + ` 場面${scene.no}「${scene.name}」：${runs.length - failed.length}／${runs.length} 通った`);
  all.push({ scene, runs });
}
const secs = Math.round((performance.now() - t0) / 1000);

// ---------- docs/意地悪な試験.md ----------
const circled = (n) => "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳"[n - 1];
const md = [];
md.push("# 「同時に注文・売り切れ」の 意地悪な試験（カード180）", "");
md.push(`- 動かした日時：${new RealDate().toLocaleString("ja-JP")}（${secs}秒）・各場面 ${ROUNDS}回（乱数の種を 変えて）`);
md.push("- 動かし方：`node tools/意地悪な試験.mjs`（ぜんぶ）／`node tools/意地悪な試験.mjs 20 3`（場面③だけ 20回）／**再現**：`node tools/意地悪な試験.mjs --seed <種> <場面>`");
md.push("- 相手は にせ SharePoint（この PC の中だけ）。生徒は 注文リストの 自分の行だけ読める。時計は にせもの（1/40 の速さで待つ）");
md.push("- 毎回 たしかめる：番号の重なり 0／上限こえ 0／「売り切れでした」＝売り切れで取り消された／送れずに残った 0（送りなおしのあと）／同じ注文が2回入らない／事務室と生徒で 番号・数が同じ／例外 0（⑤〜⑧ は その場面の たしかめも）", "");
md.push("## 場面ごとの結果", "", "| 場面 | 通った | たしかめごとの ×の回数 |", "|---|---|---|");
for (const { scene, runs } of all) {
  const names = [...new Set(runs.flatMap((r) => r.checks.map((c) => c.name)))];
  const fails = names.map((n) => [n, runs.filter((r) => r.checks.some((c) => c.name === n && !c.ok)).length]).filter(([, k]) => k > 0);
  const ok = runs.filter((r) => r.checks.every((c) => c.ok)).length;
  md.push(`| ${circled(scene.no)} ${scene.name} | ${ok === runs.length ? "○" : "×"} ${ok}／${runs.length} | ${fails.length ? fails.map(([n, k]) => n + " ×" + k).join("<br>") : "—"} |`);
}
md.push("", "## 失敗の再現のしかた（種）", "");
let any = false;
for (const { scene, runs } of all) {
  const failed = runs.filter((r) => r.checks.some((c) => !c.ok));
  if (!failed.length) continue;
  any = true;
  md.push(`### ${circled(scene.no)} ${scene.name}`, "");
  const byCheck = {};
  for (const r of failed) for (const c of r.checks.filter((x) => !x.ok)) (byCheck[c.name] = byCheck[c.name] || []).push({ r, c });
  for (const [name, list] of Object.entries(byCheck)) {
    md.push(`- **${name}**（${list.length}回・場所の目安 ${list[0].c.at || "—"}）`);
    for (const { r, c } of list.slice(0, 3)) md.push(`  - 種 ${r.seed}（${r.label}）：${c.detail} ／ 再現 \`node tools/意地悪な試験.mjs --seed ${r.seed} ${scene.no}\`（通信：${r.info.requests || 0}回・500 ${r.info.e500 || 0}・429 ${r.info.e429 || 0}・時間切れ ${r.info.timeouts || 0}・返事なし ${r.info.lost || 0}・送りなおし前に残った ${r.info.autoLeft ?? "?"}）`);
  }
  md.push("");
}
if (!any) md.push("- 失敗は ありませんでした", "");
fs.writeFileSync(path.join(ROOT, "docs", "意地悪な試験.結果.md"), md.join("\n") + "\n", "utf8");
console.log(`\n${secs}秒 → docs/意地悪な試験.結果.md`);

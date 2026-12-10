// 「同時に注文」の試験（カード175 で作り、カード178 で 直したあとも 測れるようにした）
// 使い方：node tools/同時の試験.mjs   （bento-order のフォルダで）
// ・部品の本物の読み書き src/data/spData.ts を そのまま使う（TypeScript を その場で JS にして動かす。npm の部品は ふやさない）
// ・相手は この中の「にせ SharePoint」（_api の リストの 読む／足す を まねるだけ・返事の おそさ 40〜160ミリ秒）。どこにも つながない
//   本物と同じく、生徒は「注文」リストの 自分の行しか読めない（ReadSecurity 2）。「受付」「状態の記録」「上限」は みんな読める
// ・50人（架空の 生徒01〜50）＝ 50個のブラウザ（それぞれ 自分の localStorage）が、同じ日の注文を 同時に足す
//   場面A「みんな 画面を開いてから 同時に押す」／場面B「開くのも押すのも ばらばら（0〜3秒）」
// ・数えること（どれも 送り終わったあとに 事務室〔DX ラボ・ぜんぶ読める〕で開きなおして 見た数）：
//   控えの番号の重なり／生徒の画面の番号と 事務室の番号が ちがう数／その日の上限（20個）を こえた数／「売り切れでした」が出た人
// ・結果は 画面に出す（docs/同時の試験.md の「結果」に うつしてある）
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const require = createRequire(import.meta.url);
const ts = require(path.join(ROOT, "node_modules", "typescript"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rand = (a, b) => a + Math.random() * (b - a);

// カード287（286 と 同じ）：日付を 決めうち しない。注文の日は「今の 次の日」（前は "2026-11-24"・11/24 の 朝 8:00 前は ぜんぶ 締め切りで 取り消しに なった）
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

const PEOPLE = 50;
const DATE = dayFromNow(1);
const MONTH = DATE.slice(0, 7);
const ITEM = { id: "chickennanban", name: "チキン南蛮弁当", price: 500 };
const LIMIT = 20; // その日の上限（20個）
const LATENCY = [40, 160]; // にせ SharePoint の 返事の おそさ（ミリ秒）
const OWNER = "DX ラボ"; // サイトの持ち主（事務室）：ぜんぶ読める

// ---------- にせ SharePoint（リストの 読む・足す だけ）----------
let lists = {};
let nextId = 1;
function resetLists() {
  const now = new TDate().toISOString();
  lists = {
    メニュー: [{ ID: 1, Title: ITEM.name, ItemId: ITEM.id, Code: "A", Price: ITEM.price, Shop: "bento", Category: "bento", DailyLimit: null, SortOrder: 1, Created: now, Author: { Title: OWNER } }],
    上限: [{ ID: 2, Title: DATE, LimitDate: DATE, LimitsJson: JSON.stringify({ [ITEM.id]: LIMIT }), Created: now, Author: { Title: OWNER } }],
    ["注文_" + MONTH]: [],
    ["受付_" + MONTH]: [],
    ["状態の記録_" + MONTH]: [],
  };
  nextId = 3;
}
const ownOnly = (title) => /^注文_/.test(title); // 生徒は 自分の行だけ読める リスト
// 返事をする（ほんとうの通信は使わず、この中で じかに やりとりする。50人が一度に つなぐと この PC が断るため。
// 返事の おそさ（LATENCY）は まねる。返す形は fetch の返事と同じ ok・status・json()）
async function fakeSP(method, url, user, body) {
  await sleep(rand(...LATENCY));
  const reply = (status, obj) => ({ ok: status >= 200 && status < 300, status, json: async () => JSON.parse(JSON.stringify(obj)) });
  const u = decodeURIComponent(url);
  if (/\/_api\/web\/currentuser\?/.test(u)) { let h = 7; for (const ch of String(user)) h = (h * 31 + ch.charCodeAt(0)) % 100000; return reply(200, { Id: 10 + h }); } // 自分の ID（カード220）
  const m = u.match(/\/_api\/web\/lists\/getbytitle\('(.+?)'\)\/items/);
  if (!m) return reply(404, { error: "no" });
  const title = m[1].replace(/''/g, "'");
  if (!lists[title]) return reply(404, { error: "list" });
  if (method === "GET") {
    let rows = lists[title];
    if (ownOnly(title) && user !== OWNER) rows = rows.filter((r) => r.Author.Title === user);
    const f = u.match(/\$filter=OrderDate (eq|ge) '([^']+)'/);
    if (f) rows = rows.filter((r) => (f[1] === "eq" ? r.OrderDate === f[2] : r.OrderDate >= f[2]));
    return reply(200, { value: rows });
  }
  const row = { ...JSON.parse(body), ID: nextId++, Created: new TDate().toISOString(), Author: { Title: user, Id: (() => { let h = 7; for (const ch of String(user)) h = (h * 31 + ch.charCodeAt(0)) % 100000; return 10 + h; })() } }; // 作成者の ID も（カード220）
  lists[title].push(row);
  return reply(201, row);
}
const WEB = "https://fake.example/sites/test"; // どこにも つながない（fakeSP が返事をする）

// ---------- spData.ts を JS にして、ブラウザごとに 別の箱（vm）で動かす ----------
function transpile(file) {
  return ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
}
const SRC = { spData: transpile(path.join(ROOT, "src/data/spData.ts")), listSchema: transpile(path.join(ROOT, "src/data/listSchema.ts")) };

function makeBrowser(name, info) {
  const store = new Map();
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  // SPHttpClient の かわり（get／post だけ。だれか は にせ SharePoint に 名前で知らせる）
  const httpClient = {
    get: (url) => fakeSP("GET", url, name),
    post: (url, _cfg, opt) => fakeSP("POST", url, name, opt && opt.body),
  };
  const ctx = vm.createContext({ localStorage, console, Promise, JSON, Date: TDate, Math, setTimeout, encodeURIComponent });
  const load = (code, deps) => {
    const module = { exports: {} };
    vm.runInContext("(function (exports, require, module) {" + code + "\n})", ctx)(module.exports, (n) => deps[n], module);
    return module.exports;
  };
  const schema = load(SRC.listSchema, {});
  const sp = load(SRC.spData, { "@microsoft/sp-http": { SPHttpClient: { configurations: { v1: {} } } }, "./listSchema": schema });
  const data = new sp.SpData(httpClient, WEB, { displayName: name, loginName: name });
  if (name === OWNER) data.readsAllOrders = true; // 持ち主は ぜんぶの注文を 読む画面（部品の BentoOrderWebPart と同じ・カード223）
  if (info) data.login(info);
  data.store = store; // 試験で 送る箱を じかに見る・入れる
  data.notices = [];
  data.onNotice = (text, result) => data.notices.push({ text, result });
  return data;
}

// 注文画面の「のこり〇個」（試作の app.js の leftOf・orderedCount と同じ数え方）
const leftOf = (data) => Math.max(0, (data.getLimits(DATE)[ITEM.id] ?? Infinity) - data.getOrdersByDate(DATE).filter((o) => o.status !== "取り消し").reduce((s, o) => s + o.items.filter((l) => l.id === ITEM.id).reduce((a, l) => a + l.qty, 0), 0));
// 50人が 開いたときの「のこり〇個」が、事務室（ぜんぶ読める）の数と合うか（カード179）。合わなかった人数と 事務室の数を返す
async function leftCheck(people) {
  const office = makeBrowser(OWNER, null);
  await office.init([MONTH]);
  const truth = leftOf(office);
  const seen = await Promise.all(people.map(async (p) => { const d = makeBrowser(p.name, p.info); await d.init([MONTH]); return leftOf(d); }));
  return { truth, mismatch: seen.filter((v) => v !== truth).length, seen };
}

// 試作の画面（app.js）と同じ順で：上限を見て（leftOf）、入るなら 注文を足す
function tryOrder(data) {
  const left = leftOf(data);
  if (left < 1) return { ok: false, why: "売り切れ（画面で止まる）" };
  data.addOrders({ shop: "bento", date: DATE, items: [{ id: ITEM.id, name: ITEM.name, size: "normal", price: ITEM.price, qty: 1 }], totalCount: 1, totalPrice: ITEM.price });
  const mine = data.getOrders().filter((o) => o.date === DATE);
  return { ok: true, id: mine[mine.length - 1].id, pendingNo: mine[mine.length - 1].no };
}

// refresh：押す直前（長押しの始まり）に 受付を読みなおす（カード181・mountScreen の watchLeft と同じ）
async function scene(name, openAt, pressAt, refresh = false) {
  resetLists();
  const t0 = performance.now();
  const people = Array.from({ length: PEOPLE }, (_, i) => {
    const n = String(i + 1).padStart(2, "0");
    return { name: "生徒" + n, info: { account: "生徒" + n, class: "1年" + (1 + (i % 4)) + "組", number: String(i + 1), name: "生徒" + n } };
  });
  const results = await Promise.all(people.map(async (p, i) => {
    await sleep(openAt(i));
    const data = makeBrowser(p.name, p.info);
    await data.init([MONTH]); // 画面を開いた（リストを読んだ）
    await sleep(pressAt(i));
    if (refresh) await data.refreshTickets(); // 指を置いた → 読みなおす（長押しの 0.8秒の間に 終わる）
    const r = tryOrder(data); // 「注文する」を押した
    if (r.ok) await data.flushOutbox(); // SharePoint へ 送り終わるまで（番号が決まる・こえたら取り消す）
    const mine = r.ok ? data.getOrders().find((o) => o.id === r.id) : null;
    return { ...r, who: p.name, shownNo: mine ? mine.no : null, notices: data.notices, left: data.getOutbox().length };
  }));
  const ms = performance.now() - t0;
  // 事務室（DX ラボ）で 開きなおして見る
  const office = makeBrowser(OWNER, null);
  await office.init([MONTH]);
  const day = office.getOrdersByDate(DATE);
  const live = day.filter((o) => o.status !== "取り消し");
  const nos = day.map((o) => o.no);
  const counts = {};
  for (const n of nos) counts[n] = (counts[n] || 0) + 1;
  const officeNo = Object.fromEntries(day.map((o) => [o.id, o.no]));
  const total = live.reduce((s, o) => s + o.totalCount, 0);
  const lc = await leftCheck(people); // 送り終わったあと 50人が開きなおす
  const sold = results.filter((r) => r.notices.some((n) => n.result === "failed")).length;
  const doneMsg = results.filter((r) => r.notices.some((n) => n.result === "done")).length;
  const out = {
    name,
    people: PEOPLE,
    saved: day.length,
    stopped: results.filter((r) => !r.ok).length,
    unsent: results.reduce((s, r) => s + r.left, 0),
    pending: results.filter((r) => r.ok).every((r) => r.pendingNo === "…（番号を受け取り中）") ? "ぜんぶ" : "ちがう",
    distinctNo: Object.keys(counts).length,
    dupRows: Object.values(counts).filter((c) => c > 1).reduce((a, c) => a + c, 0),
    mismatch: results.filter((r) => r.ok && r.shownNo !== officeNo[r.id]).length,
    canceled: day.length - live.length,
    soldNotice: sold,
    doneNotice: doneMsg,
    total,
    over: Math.max(0, total - LIMIT),
    leftTruth: lc.truth,
    leftMismatch: lc.mismatch,
    ms: Math.round(ms),
  };
  console.log(`\n【${name}】${PEOPLE}人`);
  console.log(`  注文 ${out.saved}件（画面で止まった ${out.stopped}人・送れずに残った ${out.unsent}件）。押した直後の控えは「番号を受け取り中」：${out.pending}`);
  console.log(`  控えの番号：${out.distinctNo}種類 ／ 番号の重なり ${out.dupRows}件 ／ 生徒の画面と事務室で 番号がちがう ${out.mismatch}件`);
  console.log(`  上限 ${LIMIT}個：のこった注文 ${total}個 → 上限こえ ${out.over}個 ／ 取り消し ${out.canceled}件・「売り切れでした」が出た ${out.soldNotice}人・「番号が決まりました」${out.doneNotice}人`);
  console.log(`  開きなおした50人の「のこり〇個」：事務室 ${out.leftTruth}個 と ちがう人 ${out.leftMismatch}人`);
  console.log(`  かかった時間 ${(out.ms / 1000).toFixed(1)}秒`);
  return out;
}

// 場面C：7人が 1人ずつ注文したあと（送り終わってから）、50人が開く → みんな「のこり 13個」で 事務室と同じか（カード179）
async function sceneC() {
  resetLists();
  const people = Array.from({ length: PEOPLE }, (_, i) => {
    const n = String(i + 1).padStart(2, "0");
    return { name: "生徒" + n, info: { account: "生徒" + n, class: "2年" + (1 + (i % 4)) + "組", number: String(i + 1), name: "生徒" + n } };
  });
  for (const p of people.slice(0, 7)) {
    const d = makeBrowser(p.name, p.info);
    await d.init([MONTH]);
    tryOrder(d);
    await d.flushOutbox();
  }
  const lc = await leftCheck(people);
  console.log(`
【C：7人が注文したあと 50人が開く】事務室 ${lc.truth}個（答え ${LIMIT - 7}個）・ちがう人 ${lc.mismatch}人・生徒の画面 ${[...new Set(lc.seen)].join("／")}個`);
  return { truth: lc.truth, expected: LIMIT - 7, mismatch: lc.mismatch };
}

// どちらも 5回ずつ（ばらばらは 毎回 ちがうので、いちばん少ない〜いちばん多い で見る）
const ROUNDS = Number(process.env.ROUNDS) || 5; // ほかの 時刻で 動かす ときは 1回ずつ（カード287）
const run = async (name, openAt, pressAt, refresh) => { const r = []; for (let k = 0; k < ROUNDS; k++) r.push(await scene(name + "（" + (k + 1) + "回目）", openAt, pressAt, refresh)); return r; };
const A = await run("A：みんな 画面を開いてから 同時に押す", () => 0, () => rand(0, 50));
const B = await run("B：開くのも押すのも ばらばら（0〜3秒）", () => rand(0, 3000), () => rand(0, 3000));
const B2 = await run("B2：ばらばら＋押す直前に読みなおす（181番）", () => rand(0, 3000), () => rand(0, 3000), true);
const C = await sceneC();

// 場面D：弁当屋さんで「受け取り済」→ SharePoint に届くか（カード182）
// 試作の弁当屋さん（弁当屋さん.js の receiveOrder）と同じ順：addStatus のあと queueSend({ orderId, status, at })。
// 前に まざってしまった 形のおかしい行が 送る箱の先頭に 残っている ところから はじめる（本物の DX ラボ の ブラウザと同じ）
async function sceneD() {
  resetLists();
  const st = makeBrowser("生徒01", { account: "生徒01", class: "1年1組", number: "1", name: "生徒01" });
  await st.init([MONTH]);
  tryOrder(st);
  await st.flushOutbox();
  const shop = makeBrowser(OWNER, null);
  shop.by = "弁当屋さん"; // mountScreen が 弁当屋さんの画面で 入れる
  await shop.init([MONTH]);
  const o = shop.getOrdersByDate(DATE)[0];
  shop.store.set("bento-sp-outbox:" + OWNER, /* カード192：箱は アカウントごと */ JSON.stringify([{ orderId: "前の行", status: "受け取り済", at: new TDate(TDate.now() - 5 * 24 * 60 * 60 * 1000).toISOString() }]));
  const before = o.status;
  shop.addStatus(o.id, "受け取り済");
  shop.queueSend({ orderId: o.id, status: "受け取り済", at: new TDate().toISOString() });
  await shop.flushOutbox();
  const left1 = shop.getOutbox().length;
  const rows1 = lists["状態の記録_" + MONTH].map((r) => r.Status + "／" + r.By);
  const re1 = makeBrowser(OWNER, null);
  await re1.init([MONTH]);
  const after1 = re1.getOrdersByDate(DATE).find((x) => x.id === o.id).status;
  // 元にもどす（5秒の「元にもどす」と同じ順）
  shop.addStatus(o.id, before);
  shop.queueSend({ orderId: o.id, status: before, at: new TDate().toISOString(), undo: true });
  await shop.flushOutbox();
  const re2 = makeBrowser(OWNER, null);
  await re2.init([MONTH]);
  const after2 = re2.getOrdersByDate(DATE).find((x) => x.id === o.id).status;
  const ok = left1 === 0 && rows1.length === 1 && rows1[0] === "受け取り済／弁当屋さん" && after1 === "受け取り済" && shop.getOutbox().length === 0 && after2 === before;
  console.log(`
【D：弁当屋さんで受け取り済（前の おかしい行が 箱に残っている）】${ok ? "○" : "×"}`);
  console.log(`  送る待ち ${left1}件 ／ 状態の記録 ${rows1.length}行（${rows1.join("・")}）／ 開きなおすと「${after1}」／ 元にもどす → 送る待ち ${shop.getOutbox().length}件・開きなおすと「${after2}」`);
  return ok;
}
const Dok = await sceneD();
const range = (rs, k) => { const v = rs.map((r) => r[k]); return Math.min(...v) === Math.max(...v) ? String(v[0]) : Math.min(...v) + "〜" + Math.max(...v); };
console.log("\n===== まとめ（" + ROUNDS + "回ずつ）=====");
for (const [label, rs] of [["A 同時", A], ["B ばらばら", B], ["B2 ばらばら＋直前に読みなおす", B2]]) {
  console.log(label + "：画面で止まった " + range(rs, "stopped") + "人・注文 " + range(rs, "saved") + "件・番号の重なり " + range(rs, "dupRows") + "件・画面と事務室の番号ちがい " + range(rs, "mismatch") + "件・上限こえ " + range(rs, "over") + "個・取り消し " + range(rs, "canceled") + "件・売り切れでした " + range(rs, "soldNotice") + "人・番号が決まりました " + range(rs, "doneNotice") + "人・送れず " + range(rs, "unsent") + "件・開きなおした のこり〇個 事務室 " + range(rs, "leftTruth") + "個／ちがう人 " + range(rs, "leftMismatch") + "人");
}
console.log("D 弁当屋さんで受け取り済：" + (Dok ? "○ 送る待ち 0件・状態の記録に1行（受け取り済／弁当屋さん）・開きなおしても受け取り済・元にもどすも届く" : "×"));
console.log("C 7人のあと：事務室 " + C.truth + "個（答え " + C.expected + "個）・のこり〇個が ちがう人 " + C.mismatch + "人");

// カード287：よい 結果か（前は 数を 出すだけで 終わりの 数は いつも 0 だった）
let bad = 0;
for (const rs of [A, B, B2]) for (const r of rs) if (r.dupRows || r.mismatch || r.over || r.unsent || r.saved - r.canceled !== LIMIT || r.stopped + r.saved !== PEOPLE) bad += 1; // のこる 注文は 上限 ちょうど・止まった人＋注文した人＝みんな
if (!Dok) bad += 1;
if (C.truth !== C.expected || C.mismatch) bad += 1;
console.log("\n" + (bad === 0 ? "ぜんぶ ○" : bad + "件 ×") + "（注文の日 " + DATE + (NOW_AT ? "・にせの 時刻 " + process.env.NOW_AT : "") + "）");

// 何も 付けない ときは、ほかの 時刻でも 自分を 動かす（カード287）
if (!process.env.NOW_AT) {
  const { spawnSync } = await import("node:child_process");
  const today = dayKeyOf(new RealDate());
  console.log("\n【ほかの 時刻でも（カード287）】");
  for (const t of ["00:00:30", "00:30:00", "10:44:00", "10:46:00", "23:59:00"]) {
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], { env: { ...process.env, NOW_AT: today + "T" + t, ROUNDS: "1" }, encoding: "utf8", timeout: 900000 });
    const good = r.status === 0;
    if (!good) bad += 1;
    console.log("  " + (good ? "○" : "×") + " " + t + "：" + String(r.stdout || "").trim().split("\n").slice(-1)[0]);
  }
}
process.exit(bad === 0 ? 0 : 1);

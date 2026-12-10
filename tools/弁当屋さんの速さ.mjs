// 弁当屋さん（持ち主・事務室も同じ）が 開くまでの 通信を はかる（カード204）
// 使い方：node tools/弁当屋さんの速さ.mjs [1回の返事の おそさ ms=150] [1日の注文の数=300] [--before]   （bento-order のフォルダで）
// ・注文は「1日300件 × 20日 × 3か月」（カード223）。生徒は 自分の注文の行しか 読めない（にせ SharePoint も そうする）
// ・--before：いま コミットしてある spData.ts（HEAD）で はかる（直す前と くらべる・カード223）
// ・部品の本物の src/data/spData.ts を そのまま動かす（意地悪な試験と同じ やり方）。相手は この中の にせ SharePoint
// ・にせ SharePoint は どの返事も 同じ おそさ（ms）で 返す。本物の SharePoint は 1回 100〜300ms くらい（学校の Wi-Fi で もっと おそいことも）
// ・はかること：BentoOrderWebPart.load() と同じ順（ensureLists → init）で、通信の 回数・同時に 待った 段の数・かかった時間
//   持ち主（リストを作れる人＝弁当屋さん・事務室）と 生徒（作れない人）を くらべる
// ・結果は 画面に出すだけ（docs/弁当屋さんの速さ.md に 書きうつす）
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const require = createRequire(import.meta.url);
const ts = require(path.join(ROOT, "node_modules", "typescript"));
const ARGS = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const BEFORE = process.argv.includes("--before");
const LATENCY = Number(ARGS[0] || 150);
const PER_DAY = Number(ARGS[1] || 300);
const DAYS = 20;
const ORDERS = PER_DAY * DAYS;

const tsText = (file) => (BEFORE ? require("node:child_process").execFileSync("git", ["show", "HEAD:" + file], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 }) : fs.readFileSync(path.join(ROOT, file), "utf8"));
const transpileText = (text) => ts.transpileModule(text, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const SRC = { spData: transpileText(tsText("src/data/spData.ts")), listSchema: transpileText(tsText("src/data/listSchema.ts")) };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function load(code, deps, ctx) { const module = { exports: {} }; vm.runInContext("(function (exports, require, module) {" + code + "\n})", ctx)(module.exports, (n) => deps[n], module); return module.exports; }

// にせ SharePoint：どのリストも ある・列も そろっている（＝ふだんの日）。注文などは ORDERS 件
function makeServer(schema, months, userId) {
  const lists = {};
  for (const def of schema.LISTS) {
    const titles = def.monthly ? months.map((m) => schema.monthlyTitle ? schema.monthlyTitle(def.title, m) : def.title + "_" + m) : [def.title];
    for (const t of titles) lists[t] = { def, rows: [] };
  }
  let id = 1;
  for (const m of months) {
    const o = lists["注文_" + m], t = lists["受付_" + m], s = lists["状態の記録_" + m];
    for (let i = 0; i < ORDERS; i++) {
      const date = m + "-" + String(1 + (i % DAYS)).padStart(2, "0"); // 1日〜20日（学校の日）に PER_DAY 件ずつ
      const oid = "o-" + m + "-" + i;
      if (o) o.rows.push({ ID: id++, OrderId: oid, OrderDate: date, Shop: "bento", ItemsJson: JSON.stringify([{ id: "chickennanban", name: "チキン南蛮弁当", price: 500, qty: 1 }]), TotalCount: 1, TotalPrice: 500, Created: date + "T08:00:00Z", Author: { Title: "生徒" + (i % 300), Id: 100 + (i % 300) } });
      if (t) t.rows.push({ ID: id++, OrderId: oid, OrderDate: date, LinesJson: JSON.stringify([{ id: "chickennanban", qty: 1 }]), Created: date + "T08:00:00Z" });
      if (s && i % 2 === 0) s.rows.push({ ID: id++, OrderId: oid, OrderDate: date, Status: "受け取り済", Created: date + "T12:00:00Z" });
    }
  }
  const stats = { requests: 0, inFlight: 0, waves: 0, rows: 0, log: [] };
  let lastEnd = 0;
  async function handle(method, url) {
    stats.requests += 1;
    // 段の数：前の返事が ぜんぶ もどってから 出た通信は 新しい段（＝待たされた回数）
    if (stats.inFlight === 0) stats.waves += 1;
    stats.inFlight += 1;
    const u = decodeURIComponent(url);
    stats.log.push(method + " " + u.replace(/^.*\/_api\/web\//, "").replace(/\?.*$/, ""));
    await sleep(LATENCY);
    stats.inFlight -= 1;
    lastEnd = Date.now();
    const reply = (status, obj) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => null }, json: async () => obj });
    if (/currentuser/.test(u)) return reply(200, { Id: userId });
    const m = u.match(/lists\/getbytitle\('(.+?)'\)(\/(items|fields))?/);
    if (!m || !lists[m[1]]) return reply(404, {});
    const L = lists[m[1]];
    if (m[3] === "fields") return reply(200, { value: L.def.fields.map((f) => ({ InternalName: f.name })) });
    if (m[3] === "items") {
      if (method === "POST") return reply(201, { ID: id++ });
      let rows = L.rows;
      // 生徒は 読む権限 2（自分の行だけ）の リストでは 自分の行しか 読めない
      if (userId !== 1 && !L.def.allRead) rows = rows.filter((r) => !r.Author || r.Author.Id === userId);
      const f = u.match(/\$filter=(\w+) (eq|ge) '([^']+)'/);
      if (f) rows = rows.filter((r) => (f[2] === "eq" ? String(r[f[1]]) === f[3] : String(r[f[1]]) >= f[3]));
      stats.rows += rows.length;
      return reply(200, { value: rows });
    }
    return reply(200, { Id: "x", ReadSecurity: L.def.allRead ? 1 : 2, WriteSecurity: 2 });
  }
  return { handle, stats };
}

async function measure(label, canManage) {
  const now = new Date();
  const mk = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  const months = [mk(new Date(now.getFullYear(), now.getMonth() - 1, 1)), mk(now), mk(new Date(now.getFullYear(), now.getMonth() + 1, 1))];
  const store = new Map();
  const ctx = vm.createContext({ localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) }, console: { warn() {}, log() {} }, Promise, JSON, Date, Math, setTimeout, encodeURIComponent });
  const schema = load(SRC.listSchema, {}, ctx);
  const server = makeServer(schema, months, canManage ? 1 : 100); // 生徒は「生徒0」（ID 100）
  const http = { get: (url) => server.handle("GET", url), post: (url) => server.handle("POST", url) };
  const sp = load(SRC.spData, { "@microsoft/sp-http": { SPHttpClient: { configurations: { v1: {} } } }, "./listSchema": schema }, ctx);
  const data = new sp.SpData(http, "https://fake.example/sites/test", { displayName: "弁当屋さん", loginName: "shop" });
  data.readsAllOrders = canManage; // 持ち主は ぜんぶの注文を 読む画面（部品の BentoOrderWebPart と同じ・カード223）
  const t0 = Date.now();
  await data.ensureLists(canManage, months.slice(1));
  const t1 = Date.now(); const r1 = server.stats.requests, w1 = server.stats.waves, rows1 = server.stats.rows;
  await data.init(months);
  const t2 = Date.now();
  const s = server.stats;
  const init = { ms: t2 - t1, requests: s.requests - r1, waves: s.waves - w1, rows: s.rows - rows1 };
  // 注文画面の 30秒ごとの 読みなおし（refreshTickets）：4回 動かして 1回あたりの 通信の数・行の数（カード223 ④）
  let refresh = null;
  if (typeof data.refreshTickets === "function") {
    const q0 = s.requests, x0 = s.rows;
    for (let k = 0; k < 4; k++) await data.refreshTickets();
    refresh = { requests: (s.requests - q0) / 4, rows: (s.rows - x0) / 4 };
  }
  // 画面を作るときの 重さ：受け取りのタイル1枚ごとに getPoints（ポイント）を 聞く（300人分。注文が 多いと とても おそいので 10人 はかって 30倍する・カード223）
  const t3 = performance.now();
  for (let i = 0; i < 10; i++) data.getPoints("生徒" + i);
  const pointsMs = Math.round((performance.now() - t3) * 30);
  // カード211：弁当屋さんの 受け取りのタイルは 1回だけ getPointsMap を 呼び、タイルごとは 表を 引くだけ
  const t4 = performance.now();
  const map = data.getPointsMap();
  for (let i = 0; i < 300; i++) void (map[data.personKey("生徒" + i)] || 0);
  const mapMs = Math.round(performance.now() - t4);
  return { pointsMs, mapMs, label, ensure: { ms: t1 - t0, requests: r1, waves: w1 }, refresh, init, total: t2 - t0, lists: schema.LISTS.length };
}

const a = await measure("持ち主（弁当屋さん・事務室）", true);
const b = await measure("生徒（リストを作れない人）", false);
console.log(`${BEFORE ? "【直す前：HEAD の spData.ts】" : "【いまの spData.ts】"}返事の おそさ ${LATENCY}ms・注文 1日${PER_DAY}件×${DAYS}日×3か月（1か月 ${ORDERS}件）・リストの 種類 ${a.lists}`);
for (const r of [a, b]) {
  console.log(`\n${r.label}：ぜんぶで ${(r.total / 1000).toFixed(1)}秒`);
  console.log(`  ① リストを 確かめる（ensureLists）：${(r.ensure.ms / 1000).toFixed(1)}秒・通信 ${r.ensure.requests}回・待った段 ${r.ensure.waves}`);
  console.log(`  ② 読みこみ（init）　　　　　　　　：${(r.init.ms / 1000).toFixed(1)}秒・通信 ${r.init.requests}回・待った段 ${r.init.waves}・返ってきた行 ${r.init.rows}`);
  if (r.refresh) console.log(`  ④ 30秒ごとの 読みなおし 1回あたり：通信 ${r.refresh.requests}回・行 ${r.refresh.rows} → 300人が 30秒ごとだと 1秒あたり ${(r.refresh.requests * 300 / 30).toFixed(1)}本`);
  console.log(`  ③ 画面：受け取りのタイル 300枚ぶんの ポイント：getPoints×300 ${(r.pointsMs / 1000).toFixed(2)}秒 → getPointsMap 1回 ${(r.mapMs / 1000).toFixed(3)}秒（カード211）`);
}

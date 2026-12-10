// tools/本物の試験.js（本物の Console で動かすもの）を、この PC の中の にせ SharePoint（fetch の まね）で 先に動かして 確かめる（カード185）
// 使い方：node tools/本物の試験_にせで確かめる.mjs [人数=30] [回数=2] [429の割合=0] [部品=0]
//   部品=1：部品の「試験」画面（カード191）と同じく、spHttpClient を わたして 動かす（fetch ではなく）
//   2回 つづけて動かして「2回目も 前の回と まざらずに 数えられる」も 確かめる
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const [people = 30, rounds = 2, p429 = 0, asPart = 0] = process.argv.slice(2).map(Number);
const WEB = "https://fake.example/sites/test";
const code = fs.readFileSync(path.join(HERE, "本物の試験.js"), "utf8");

// にせ SharePoint：リストの 読む（$filter の eq／ge）・足す・contextinfo。返事は 30〜120ミリ秒。p429 の割合で「混んでいる」
let nextId = 1;
const now = () => new Date().toISOString();
const lists = {
  メニュー: [{ ID: nextId++, Title: "チキン南蛮弁当", ItemId: "chickennanban", Code: "A", Price: 500, Shop: "bento", Category: "bento", SortOrder: 1, Created: now(), Author: { Title: "DX ラボ" } }],
  上限: [], 売り切れ: [], 止めた日: [],
  "注文_2026-12": [], "受付_2026-12": [], "状態の記録_2026-12": [],
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function fakeFetch(url, init = {}) {
  await sleep(30 + Math.random() * 90);
  const res = (status, obj, headers = {}) => ({ ok: status >= 200 && status < 300, status, headers: { get: (k) => headers[k] ?? null }, json: async () => JSON.parse(JSON.stringify(obj)), text: async () => JSON.stringify(obj) });
  const u = decodeURIComponent(url);
  if (u.endsWith("/_api/contextinfo")) return res(200, { FormDigestValue: "にせの digest" });
  if (p429 && Math.random() < p429) return res(429, { error: "混んでいる" }, { "Retry-After": "1" });
  // 自分の ID（カード220 から 読めないと 開かない。前の 本物の試験.js は 古くて 聞いていなかった・カード223 で 作りなおして 分かった）
  if (/\/_api\/web\/currentuser/.test(u)) return res(200, { Id: 1 });
  const m = u.match(/\/_api\/web\/lists\/getbytitle\('(.+?)'\)\/items/);
  if (!m) return res(404, {});
  const title = m[1].replace(/''/g, "'");
  if (!lists[title]) return res(404, {});
  if ((init.method || "GET") === "GET") {
    let rows = lists[title];
    const f = u.match(/\$filter=OrderDate (eq|ge) '([^']+)'/);
    if (f) rows = rows.filter((r) => (f[1] === "eq" ? r.OrderDate === f[2] : r.OrderDate >= f[2]));
    return res(200, { value: rows });
  }
  const row = { ...JSON.parse(init.body), ID: nextId++, Created: now(), Author: { Title: "DX ラボ", Id: 1 } };
  lists[title].push(row);
  return res(201, row);
}

const window = {};
const ctx = vm.createContext({ fetch: fakeFetch, console, setTimeout, Math, Date, JSON, Promise, Map, Set, Object, Array, String, Number, encodeURIComponent, Infinity, location: { href: WEB + "/SitePages/test.aspx" }, window, _spPageContextInfo: { webAbsoluteUrl: WEB } });
window.本物の試験CONFIG = { people, spreadMs: 800 };
const logLines = [];
if (asPart) {
  // 部品の spHttpClient の かわり（get／post に 設定の v1 と { headers, body } が わたる）
  window.本物の試験SPHTTP = { SPHttpClient: { configurations: { v1: { name: "部品の v1" } } } };
  const v1 = window.本物の試験SPHTTP.SPHttpClient.configurations.v1;
  window.本物の試験HTTP = {
    get: (url, cfg, o) => { if (cfg !== v1) throw new Error("設定 v1 が ちがう"); return fakeFetch(url, { headers: o && o.headers }); },
    post: (url, cfg, o) => { if (cfg !== v1) throw new Error("設定 v1 が ちがう"); return fakeFetch(url, { method: "POST", headers: o && o.headers, body: o && o.body }); },
  };
  window.本物の試験WEB = WEB;
  window.本物の試験LOG = (line) => logLines.push(line);
}
let allOk = true;
for (let k = 0; k < rounds; k++) {
  const r = await vm.runInContext(code, ctx);
  if (!r) { console.log("× 試験が とちゅうで 止まった"); allOk = false; continue; }
  allOk = allOk && r.ok;
  await sleep(1100); // 回の印（時分秒）が かわるように
}
const raw = lists["受付_2026-12"].length;
if (asPart) console.log("部品の書き出し（本物の試験LOG）：" + logLines.length + "行");
console.log(`\nにせ SharePoint：受付 ${raw}行・注文 ${lists["注文_2026-12"].length}行・状態の記録 ${lists["状態の記録_2026-12"].length}行・上限 ${lists["上限"].length}行 → ${allOk ? "ぜんぶ ○" : "× があります"}`);
process.exit(allOk ? 0 : 1);

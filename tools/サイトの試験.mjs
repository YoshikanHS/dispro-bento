// 「使うサイトのアドレス」（siteUrl）の 試験（カード193）
// 使い方：node tools/サイトの試験.mjs   （bento-order のフォルダで）
// ・site.ts と spData.ts を そのまま JS にして、にせの通信で 動かす。SharePoint に 送った アドレスを ぜんぶ 見る
// ・アドレスは 架空（contoso.sharepoint.com）
// 場面1 設定に 試しのサイト → ほかのサイトのページに 置いても 試しのサイトの リストだけ 読む・送る
// 場面2 設定が 空 → 今までどおり 開いたページの サイト
// 場面3 Teams の左の列（ページは テナントの 一番上）・設定は 開けない → テナントの 保存場所の アドレスを 使う
// 場面4 設定が まちがった形 → 開いたページの サイト（欄に まちがいを 出す）
// 場面5 持ち主かどうかを 試しのサイトで 見る（manageLists・manageWeb）／読めなければ 持ち主ではない
// 場面6 保存（localStorage）も navigator.locks も 使えない 画面（Teams アプリの中 など）→ 止まらずに 送れる・「保存できない」と 分かる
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
const SRC = { schema: tr("src/data/listSchema.ts"), sp: tr("src/data/spData.ts"), site: tr("src/webparts/bentoOrder/site.ts") };

const TEST = "https://contoso.sharepoint.com/sites/bento-test";
const OTHER = "https://contoso.sharepoint.com/sites/class-2a";
const ROOTSITE = "https://contoso.sharepoint.com";

function setup(opt = {}) {
  const calls = [];
  const res = (status, obj = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => obj, headers: { get: () => null } });
  const http = {
    get: async (url) => {
      const u = decodeURIComponent(url);
      calls.push("GET " + u);
      if (u.includes("GetStorageEntity")) return opt.tenant ? res(200, { Value: opt.tenant }) : res(404);
      if (u.includes("effectiveBasePermissions")) return opt.perm === undefined ? res(403) : res(200, { High: "0", Low: String(opt.perm) });
      if (u.includes("currentuser")) return res(200, { Id: 7 });
      if (u.includes("/items")) return res(200, { value: [] });
      return res(200, { Id: "x" });
    },
    post: async (url) => { calls.push("POST " + decodeURIComponent(url)); return res(201, { Id: 1, Created: new Date().toISOString() }); },
  };
  const store = new Map();
  const globals = { console, Promise, JSON, Date, Math, setTimeout, clearTimeout, encodeURIComponent, decodeURIComponent, isFinite, Number, String };
  if (opt.noStorage) Object.defineProperty(globals, "localStorage", { get() { throw new Error("SecurityError：保存できない"); }, enumerable: true });
  else globals.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  if (opt.badLocks) globals.navigator = { locks: { request: () => { throw new Error("locks は 使えない"); } } };
  const ctx = vm.createContext(globals);
  const load = (code, deps) => { const module = { exports: {} }; vm.runInContext("(function (exports, require, module) {" + code + "\n})", ctx)(module.exports, (n) => deps[n], module); return module.exports; };
  const spHttp = { "@microsoft/sp-http": { SPHttpClient: { configurations: { v1: {} } } } };
  const schema = load(SRC.schema, {});
  const sp = load(SRC.sp, { ...spHttp, "./listSchema": schema });
  const site = load(SRC.site, spHttp);
  return { calls, http, sp, site };
}

const checks = [];
let bad = 0;
const ok = (label, cond, detail = "") => { checks.push((cond ? "○ " : "× ") + label + (detail ? "（" + detail + "）" : "")); if (!cond) bad++; return cond; };
const section = (t) => checks.push("\n【" + t + "】");
const sites = (calls) => [...new Set(calls.map((c) => c.replace(/^(GET|POST) /, "").replace(/\/_api\/.*$/, "")))];

async function openPart(t, pageUrl, prop, owner) {
  const s = await t.site.chooseSite(t.http, pageUrl, prop);
  const d = new t.sp.SpData(t.http, s.url, { displayName: "生徒001", loginName: "i:0#.f|membership|s001@contoso.example" });
  await d.ensureLists(!!owner, ["2026-11"]);
  await d.init(["2026-10", "2026-11", "2026-12"]);
  return { s, d };
}

// 場面1
section("場面1：設定に 試しのサイト・ほかのサイトの ページに 置く");
{
  const t = setup();
  const { s, d } = await openPart(t, OTHER, TEST + "/SitePages/Home.aspx ", false);
  t.calls.length = 0;
  await d.init(["2026-10", "2026-11", "2026-12"]);
  d.addVoices({ text: "試しの声", kind: "want" });
  await d.flushOutbox();
  ok("使うサイトは 試しのサイト（ページのアドレスや 空白は 取る）", s.url === TEST && s.other && s.from === "設定", s.url + "・" + s.from);
  ok("読む・送るは ぜんぶ 試しのサイト", sites(t.calls).length === 1 && sites(t.calls)[0] === TEST, sites(t.calls).join("・"));
  ok("送った（声 1行）", t.calls.some((c) => c.startsWith("POST " + TEST + "/_api/web/lists/getbytitle('声')/items")) && d.getOutbox().length === 0);
}
// 場面2
section("場面2：設定が 空（今までどおり）");
{
  const t = setup();
  const { s } = await openPart(t, OTHER + "/", "", false);
  ok("使うサイトは 開いたページの サイト", s.url === OTHER && !s.other && s.from === "ページ", s.url + "・" + s.from);
  ok("読むのは 開いたページの サイトだけ", sites(t.calls).every((x) => x === OTHER), sites(t.calls).join("・"));
}
// 場面3
section("場面3：Teams の左の列（設定を 開けない）・テナントの 保存場所に 試しのサイト");
{
  const t = setup({ tenant: TEST + "/" });
  const { s } = await openPart(t, ROOTSITE, undefined, false);
  ok("テナントの 保存場所の アドレスを 使う", s.url === TEST && s.from === "テナント", s.url + "・" + s.from);
  ok("リストを 読むのは 試しのサイトだけ（保存場所を 聞くのは 開いたページ）", t.calls.filter((c) => !c.includes("GetStorageEntity")).every((c) => c.includes(TEST + "/_api/")));
  const t2 = setup({ tenant: TEST });
  const { s: s2 } = await openPart(t2, OTHER, OTHER, false);
  ok("設定が 入っていれば 保存場所より 設定", s2.url === OTHER && s2.from === "設定", s2.url + "・" + s2.from);
  const t3 = setup({ tenant: "http://wrong.example/x" });
  const { s: s3 } = await openPart(t3, OTHER, "", false);
  ok("保存場所が まちがった形なら 開いたページの サイト", s3.url === OTHER && s3.from === "ページ", s3.url);
}
// 場面4
section("場面4：設定が まちがった形");
{
  const t = setup();
  for (const v of ["http://contoso.sharepoint.com/sites/bento-test", "https://example.com/sites/a", "bento-test"]) {
    const s = await t.site.chooseSite(t.http, OTHER, v);
    ok("「" + v + "」→ 開いたページの サイト・欄に まちがいを出す", s.url === OTHER && t.site.siteUrlError(v) !== "", s.url);
  }
  ok("正しい形は まちがいなし", t.site.siteUrlError(TEST) === "" && t.site.siteUrlError(TEST + "/SitePages/a.aspx?x=1") === "" && t.site.siteUrlError("") === "");
}
// 場面5
section("場面5：持ち主かどうかを 試しのサイトで 見る");
{
  const { site } = setup();
  const owner = setup({ perm: 0x800 | 0x40000000 | 0x1 });
  const lowOwner = await site.sitePermissionLow(owner.http, TEST);
  ok("持ち主：リストを作れる・試験を動かせる", site.hasBit(lowOwner, site.PERM_MANAGE_LISTS) && site.hasBit(lowOwner, site.PERM_MANAGE_WEB));
  ok("権限を 聞くのは 試しのサイト", owner.calls.every((c) => c.startsWith("GET " + TEST + "/_api/web/effectiveBasePermissions")));
  const student = setup({ perm: 0x1 | 0x2 | 0x4 });
  const lowStudent = await site.sitePermissionLow(student.http, TEST);
  ok("生徒：持ち主ではない", !site.hasBit(lowStudent, site.PERM_MANAGE_LISTS) && !site.hasBit(lowStudent, site.PERM_MANAGE_WEB));
  const none = setup({});
  ok("読めない（403）：持ち主ではない", (await site.sitePermissionLow(none.http, TEST)) === 0);
  const t = setup({ perm: 0x800 });
  const { d } = await openPart(t, OTHER, TEST, true);
  ok("持ち主が 開くと 試しのサイトで リストを 確かめる", t.calls.some((c) => c.includes(TEST + "/_api/web/lists/getbytitle('注文_2026-11')")) && !t.calls.some((c) => c.includes(OTHER + "/_api/web/lists")));
  void d;
}
// 場面6
section("場面6：保存も navigator.locks も 使えない 画面");
{
  const t = setup({ noStorage: true, badLocks: true });
  let thrown = null;
  let d;
  try { ({ d } = await openPart(t, OTHER, TEST, false)); d.addVoices({ text: "保存できない画面の声" }); await d.flushOutbox(); } catch (e) { thrown = e; }
  ok("止まらない（例外なし）", !thrown, thrown ? thrown.message : "");
  ok("「保存できない」と 分かる（画面に 知らせる）", d && typeof d.storageWorks === "function" && d.storageWorks() === false);
  ok("送れた（声 1行・送る箱は 空）", d && t.calls.some((c) => c.startsWith("POST " + TEST + "/_api/web/lists/getbytitle('声')/items")) && d.getOutbox().length === 0);
  const t2 = setup();
  const { d: d2 } = await openPart(t2, OTHER, TEST, false);
  ok("ふつうの 画面では「保存できる」", typeof d2.storageWorks === "function" && d2.storageWorks() === true);
}

for (const c of checks) console.log(c.startsWith("\n") ? c : "  " + c);
// 場面7（カード259）：作るときに入れた サイト（buildSite）。順番は 設定 → テナントの保存場所 → 作るとき → 開いたページ
{
  const extra = [];
  let extraBad = 0;
  const ok7 = (label, cond, detail = "") => { extra.push((cond ? "○ " : "× ") + label + (detail ? "（" + detail + "）" : "")); if (!cond) extraBad++; };
  const t = setup();
  const s1 = await t.site.chooseSite(t.http, ROOTSITE, "", TEST);
  ok7("ルートで 開いても 作るときの サイト（試しのサイト）", s1.url === TEST && s1.from === "作るとき" && s1.other === true, s1.url + "・" + s1.from);
  const s2 = await t.site.chooseSite(t.http, ROOTSITE, OTHER, TEST);
  ok7("部品の設定が あれば 設定が 先", s2.url === OTHER && s2.from === "設定", s2.url + "・" + s2.from);
  const t2 = setup({ tenant: OTHER });
  const s3 = await t2.site.chooseSite(t2.http, ROOTSITE, "", TEST);
  ok7("テナントの保存場所が あれば そちらが 先", s3.url === OTHER && s3.from === "テナント", s3.url + "・" + s3.from);
  const s4 = await t.site.chooseSite(t.http, ROOTSITE, "", "");
  ok7("作るときの サイトが 無ければ 今までどおり 開いたページ", s4.url === ROOTSITE && s4.from === "ページ", s4.url + "・" + s4.from);
  const s5 = await t.site.chooseSite(t.http, ROOTSITE, "", "http://wrong.example/x");
  ok7("作るときの サイトが まちがった形なら 開いたページ", s5.url === ROOTSITE && s5.from === "ページ", s5.url);
  const s6 = await t.site.chooseSite(t.http, TEST, "", TEST);
  ok7("試しのサイトで 開けば ほかのサイトでない（リストを 確かめられる）", s6.url === TEST && s6.other === false, String(s6.other));
  console.log("\n【場面7：作るときに入れた サイト（Teams の左の列＝ルートで 開いても 試しのサイト）】");
  for (const c of extra) console.log("  " + c);
  bad += extraBad;
}

console.log("\n" + (bad === 0 ? "ぜんぶ ○" : bad + "件 ×"));
process.exit(bad === 0 ? 0 : 1);

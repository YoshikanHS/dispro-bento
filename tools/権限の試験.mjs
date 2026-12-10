// 来月のリストを作るとき 生徒の「追加だけ」が付くかの試験（カード184）
// 使い方：node tools/権限の試験.mjs   （bento-order のフォルダで）
// ・spData.ts を そのまま JS にして、ensureLists(true, ['2027-01']) を にせの通信で動かし、SharePoint に 何を送ったかを 見る
// ・場面1「追加だけ」が もうある／場面2 まだ無い（作る）／場面3 継承を切れない（403）→ 部品は止まらず 記録だけ
// ・カード192 ⑥：場面4 今あるリストの 列が足りない・読む権限がちがう → 直す／場面5 列を足せない（400）→ 知らせる
//   今ある リストは 正しい 列と 読む権限を 返す（本物と同じ）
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

async function run(name, opt) {
  const calls = [];
  const made = new Set();
  const res = (status, obj = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => obj });
  let LISTS = [];
  const defOf = (title) => LISTS.find((d) => d.title === title.replace(/_\d{4}-\d{2}$/, ""));
  const broken = (title) => opt.broken && title === "受付_2026-12"; // 列 LinesJson が無い・ReadSecurity が 2（本当は 1）
  const http = {
    get: async (url) => {
      const u = decodeURIComponent(url);
      calls.push("GET " + u.replace(/^.*\/_api\/web\//, ""));
      const f = u.match(/lists\/getbytitle\('(.+?)'\)\/fields/);
      if (f) { const d = defOf(f[1]); const names = (d ? d.fields.map((x) => x.name) : []).filter((n) => !(broken(f[1]) && n === "LinesJson")); return res(200, { value: names.concat(["Title", "ID", "Created"]).map((n) => ({ InternalName: n })) }); }
      const m = u.match(/lists\/getbytitle\('(.+?)'\)\?\$select=Id/);
      if (m) {
        if (!made.has(m[1]) && /_2027-01$/.test(m[1])) return res(404);
        const d = defOf(m[1]) || {};
        return res(200, { Id: "x", ReadSecurity: broken(m[1]) ? 2 : d.studentAdds ? (d.allRead ? 1 : 2) : 1, WriteSecurity: d.studentAdds ? 2 : 1 });
      }
      if (u.includes("roledefinitions/getbyname")) return opt.roleExists ? res(200, { Id: 1073741924 }) : res(404);
      if (u.includes("associatedvisitorgroup")) return res(200, { Id: 5 });
      return res(404);
    },
    post: async (url, _c, o) => {
      const u = decodeURIComponent(url).replace(/^.*\/_api\/web\//, "");
      calls.push("POST " + u + (o && o.headers && o.headers["X-HTTP-Method"] ? "（" + o.headers["X-HTTP-Method"] + " " + o.body + "）" : ""));
      if (u === "lists") { made.add(JSON.parse(o.body).Title); return res(201); }
      if (u.includes("breakroleinheritance") && opt.breakFails) return res(403);
      if (u.includes("createfieldasxml") && opt.fieldFails) return res(400);
      if (u === "roledefinitions") return res(201, { Id: 1073741999 });
      return res(200);
    },
  };
  const store = new Map();
  const localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const warns = [];
  const ctx = vm.createContext({ localStorage, console: { ...console, warn: (m) => warns.push(m) }, Promise, JSON, Date, Math, setTimeout, encodeURIComponent });
  const load = (code, deps) => { const module = { exports: {} }; vm.runInContext("(function (exports, require, module) {" + code + "\n})", ctx)(module.exports, (n) => deps[n], module); return module.exports; };
  const schema = load(SRC.schema, {});
  LISTS = schema.LISTS;
  const sp = load(SRC.sp, { "@microsoft/sp-http": { SPHttpClient: { configurations: { v1: {} } } }, "./listSchema": schema });
  const d = new sp.SpData(http, "https://fake.example/sites/test", { displayName: "DX ラボ", loginName: "DX ラボ" });
  let thrown = null;
  let madeLists = [];
  try { madeLists = await d.ensureLists(true, opt.months || ["2027-01"]); } catch (e) { thrown = e; }
  const checks = [];
  const ok = (label, cond) => { checks.push((cond ? "○ " : "× ") + label); return cond; };
  ok("部品は 止まらない（例外なし）", !thrown);
  if (opt.broken) {
    const lp = "lists/getbytitle('受付_2026-12')";
    ok("足りない列（LinesJson）を 足す", calls.some((c) => c === "POST " + lp + "/fields/createfieldasxml"));
    ok("ちがう 読む権限を 直す（ReadSecurity 1）", calls.some((c) => c.startsWith("POST " + lp + "（MERGE") && c.includes('"ReadSecurity":1')));
    ok("ほかの 今あるリストには さわらない", !calls.some((c) => c.startsWith("POST ") && !c.includes("受付_2026-12")));
    ok("問題なし（permissionIssues 0）", d.permissionIssues.length === 0);
    return finish(name, checks);
  }
  if (opt.fieldFails) {
    ok("列を足せなかったことを のこす（permissionIssues・Console）", d.permissionIssues.some((x) => /列「/.test(x)) && warns.some((x) => /リストの つくり/.test(x)));
    return finish(name, checks);
  }
  ok("来月のリスト 3つ（注文・受付・状態の記録）を 作った", ["注文_2027-01", "受付_2027-01", "状態の記録_2027-01"].every((t) => madeLists.includes(t)));
  for (const t of ["注文_2027-01", "受付_2027-01", "状態の記録_2027-01"]) {
    const lp = "lists/getbytitle('" + t + "')";
    const sec = calls.find((c) => c.startsWith("POST " + lp + "（MERGE"));
    const read = t.startsWith("注文") ? 2 : 1;
    ok(t + "：ReadSecurity " + read + "・WriteSecurity 2", !!sec && sec.includes('"ReadSecurity":' + read) && sec.includes('"WriteSecurity":2'));
    if (opt.breakFails) continue;
    ok(t + "：権限の継承を切る", calls.some((c) => c.startsWith("POST " + lp + "/breakroleinheritance(copyRoleAssignments=true,clearSubscopes=true)")));
    const roleId = opt.roleExists ? 1073741924 : 1073741999;
    ok(t + "：閲覧者のグループ（5）に 追加だけ（" + roleId + "）", calls.some((c) => c === "POST " + lp + "/roleassignments/addroleassignment(principalid=5,roledefid=" + roleId + ")"));
  }
  if (!opt.roleExists && !opt.breakFails) ok("「追加だけ」が無いので 1回だけ作る", calls.filter((c) => c === "POST roledefinitions").length === 1);
  if (opt.breakFails) ok("付けられなかったことを のこす（permissionIssues と Console）", d.permissionIssues.length >= 3 && warns.length >= 3);
  ok("今の月のリスト（もうある）には さわらない", !calls.some((c) => c.includes("_2026-") && c.startsWith("POST ")));
  if (!opt.breakFails) ok("今あるリストの つくりは 問題なし（permissionIssues 0）", d.permissionIssues.length === 0);
  return finish(name, checks);
}
function finish(name, checks) {
  const bad = checks.filter((c) => c.startsWith("×")).length;
  console.log(`\n【${name}】${bad === 0 ? "ぜんぶ ○" : bad + "件 ×"}`);
  for (const c of checks) console.log("  " + c);
  return bad === 0;
}
const r1 = await run("場面1：「追加だけ」が もうある", { roleExists: true });
const r2 = await run("場面2：「追加だけ」が まだ無い（作る）", { roleExists: false });
const r3 = await run("場面3：継承を切れない（403）", { roleExists: true, breakFails: true });
const r4 = await run("場面4：今あるリストの 列が足りない・読む権限が ちがう → 直す", { roleExists: true, broken: true, months: ["2026-12"] });
const r5 = await run("場面5：列を 足せない（400）→ 知らせる", { roleExists: true, fieldFails: true });
process.exit(r1 && r2 && r3 && r4 && r5 ? 0 : 1);

// 本物の SharePoint の上で 試験をくり返す道具を 作る（カード185・165）
// 使い方：node tools/make-本物の試験.mjs  → tools/本物の試験.js ができる（spData.ts を直したら もう一度 動かす）
//         node tools/make-本物の試験.mjs --check → 作りなおさず、できている 2つのファイルが いまの spData.ts・listSchema.ts と 同じか 確かめる（ちがえば 止まる）
// ・npm run build の前（prebuild）に「作りなおす → 確かめる」が 動く（カード223：古い 本物の試験.js のまま 版を出さない）
// できた tools/本物の試験.js を、試しのサイトの ページ（お弁当_注文 など）を開いた Chrome の Console に はりつけて Enter
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const require = createRequire(import.meta.url);
const ts = require(path.join(ROOT, "node_modules", "typescript"));
// 改行を LF に そろえてから 変える（CRLF の 作業場所でも 同じ中身になり、--check が「古い」と まちがえない・カード228）
const js = (file) => ts.transpileModule(fs.readFileSync(path.join(ROOT, file), "utf8").replace(/\r\n/g, "\n"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const body = fs.readFileSync(path.join(HERE, "本物の試験.本体.js"), "utf8").replace(/\r\n/g, "\n"); // 本体も LF に（カード230：CRLF の 作業場所で \r\n が 中に入り「古い」と出ていた）
const filled = body
  .replace('"__LIST_SCHEMA__"', JSON.stringify(js("src/data/listSchema.ts")))
  .replace('"__SP_DATA__"', JSON.stringify(js("src/data/spData.ts")));
// 部品の「試験」画面（カード191）用：はじめの コメントの行を のぞいた 式（(async () => {…})();）を 文字で わたす
const expr = filled.slice(filled.indexOf("(async () => {")).trim().replace(/;\s*$/, "");
const OUT_JS = path.join(HERE, "本物の試験.js");
const OUT_TS = path.join(ROOT, "src", "test", "realTest.generated.ts");
const tsText = "export const REAL_TEST_CODE: string = " + JSON.stringify(expr) + ";\n";

const read = (f) => { try { return fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n"); } catch { return ""; } };
const sameJs = read(OUT_JS).endsWith(filled);
const sameTs = read(OUT_TS).endsWith(tsText);
if (process.argv.includes("--check")) {
  const bad = [];
  if (!sameJs) bad.push("tools/本物の試験.js");
  if (!sameTs) bad.push("src/test/realTest.generated.ts");
  if (bad.length) {
    console.error("× 本物の試験が 古い（spData.ts・listSchema.ts と ちがう）：" + bad.join("・") + "\n  → node tools/make-本物の試験.mjs で 作りなおしてから ビルドする");
    process.exit(1);
  }
  console.log("○ 本物の試験は いまの spData.ts・listSchema.ts と 同じ");
  process.exit(0);
}

// 中身が 同じなら 書きなおさない（日時の行だけ かわって git status に 出ないように・カード230）
if (sameJs && sameTs) {
  console.log("○ 本物の試験は もう 新しい（書きなおさない）");
  process.exit(0);
}
const out = "// このファイルは tools/make-本物の試験.mjs が作る（手で直さない）。もと：src/data/spData.ts・listSchema.ts（" + new Date().toLocaleString("ja-JP") + "）\n" + filled;
fs.writeFileSync(OUT_JS, out, "utf8");
fs.mkdirSync(path.dirname(OUT_TS), { recursive: true });
fs.writeFileSync(OUT_TS, "// このファイルは tools/make-本物の試験.mjs が作る（手で直さない）。もと：tools/本物の試験.本体.js と spData.ts（カード191）\n" + tsText, "utf8");
console.log("作った：src/test/realTest.generated.ts");
console.log("作った：tools/本物の試験.js（" + Math.round(out.length / 1024) + " KB）");

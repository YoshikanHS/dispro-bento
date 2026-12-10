// 版（バージョン）を 1か所から 合わせる（カード215）
// 使い方：node tools/版を合わせる.mjs [元の フォルダ＝src/screens/元]   （bento-order のフォルダで・npm run build の前に 自動で 動く）
// ・版は src/screens/元/データ/更新のきろく.js の APP_VERSION（例 "1.2"）だけに書く
// ・ここで config/package-solution.json の solution と feature の version を "1.2.0.0"、package.json の version を "1.2.0" に そろえる
//   （SharePoint は sppkg の版が 上がらないと「新しい版」と 分からない・11/20 先生「アップロードしても版が変わらない」）
// ・きまりは docs/版の上げ方.md
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const src = process.argv[2] || path.join(ROOT, "src", "screens", "元"); // カード244：画面の元は 本物の中
const file = path.join(src, "データ", "更新のきろく.js");
if (!fs.existsSync(file)) {
  console.error("更新のきろく.js が 見つかりません：" + file + "（画面の元の フォルダを 指定してください）");
  process.exit(1);
}
const m = fs.readFileSync(file, "utf8").match(/const APP_VERSION = "(\d+)\.(\d+)(?:\.(\d+))?";/);
if (!m) {
  console.error("APP_VERSION が 読めません（\"1.2\" の形で 書いてください）");
  process.exit(1);
}
const [maj, min, patch] = [m[1], m[2], m[3] || "0"];
const four = [maj, min, patch, "0"].join(".");
const three = [maj, min, patch].join(".");

// 改行（CRLF／LF）と 字下げは そのままにして、version の 値だけ 書きかえる
const setVersions = (p, re, value) => {
  const text = fs.readFileSync(p, "utf8");
  let n = 0;
  const out = text.replace(re, (all, before) => { n += 1; return before + value + '"'; });
  fs.writeFileSync(p, out);
  return n;
};
const ps = path.join(ROOT, "config", "package-solution.json");
const n1 = setVersions(ps, /("version":\s*")[^"]*"/g, four); // solution と features の version
JSON.parse(fs.readFileSync(ps, "utf8")); // こわれていないか
const pj = path.join(ROOT, "package.json");
const pjText = fs.readFileSync(pj, "utf8");
const pjOut = pjText.replace(/^(\s*"version":\s*")[^"]*"/m, "$1" + three + '"'); // いちばん上の version だけ
fs.writeFileSync(pj, pjOut);
JSON.parse(pjOut);
console.log("版 " + maj + "." + min + "（" + path.relative(ROOT, file) + "）→ package-solution.json " + four + "（" + n1 + "か所）・package.json " + three);

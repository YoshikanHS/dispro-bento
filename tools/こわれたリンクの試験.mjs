// こわれたリンクの試験（カード253・11/23 先生「つぎは 事務室で数を見る ▶ を押すと 真っ白なページ」）
// 使い方：node tools/こわれたリンクの試験.mjs   （bento-order のフォルダで・npm run build の前に 自動で 動く・prebuild）
// ・src/screens/元/ の HTML と JS に、ほかの ページへの リンク（〇〇.html・相対の アドレス）が のこっていたら 止める（終わりの 数 1）
//   部品の中では ほかの ページへ 行くと 真っ白に なる。画面を かえるときは BentoScreen.go("label", { date }) を 使う（mountScreen.ts）
// ・HTML：href が「#…」「https://…」「mailto:」以外（CSS の <link rel="stylesheet"> は のぞく）
// ・JS：「〇〇.html」の 文字・location.href への 代入・location.assign／replace・window.open
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.join(HERE, "..", "src", "screens", "元");
const bad = [];
const lineOf = (text, index) => text.slice(0, index).split("\n").length;
function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) { if (name !== "lib" && name !== "img") walk(p); continue; }
    const rel = path.relative(DIR, p).replace(/\\/g, "/");
    const text = fs.readFileSync(p, "utf8");
    if (/\.html$/.test(name)) {
      const re = /<(a|area|form)\b[^>]*\b(href|action)="([^"]*)"/gi;
      let m;
      while ((m = re.exec(text))) {
        const url = m[3];
        if (/^(#|https:\/\/|mailto:)/.test(url)) continue;
        bad.push(rel + ":" + lineOf(text, m.index) + "　" + m[2] + '="' + url + '"');
      }
    } else if (/\.js$/.test(name)) {
      const checks = [
        [/["'`][^"'`\s]*\.html(\?[^"'`]*)?["'`]/g, "〇〇.html の 文字"],
        [/\blocation\.href\s*=(?!=)/g, "location.href への 代入"],
        [/\blocation\.(assign|replace)\s*\(/g, "location.assign／replace"],
        [/\bwindow\.open\s*\(/g, "window.open"],
      ];
      for (const [re, what] of checks) {
        let m;
        while ((m = re.exec(text))) {
          const line = text.split("\n")[lineOf(text, m.index) - 1];
          if (/^\s*\/\//.test(line)) continue; // コメントの 行は 見ない
          bad.push(rel + ":" + lineOf(text, m.index) + "　" + what + "　" + line.trim().slice(0, 80));
        }
      }
    }
  }
}
walk(DIR);
if (bad.length) {
  console.error("× こわれたリンクが " + bad.length + "つ（部品の中では 真っ白に なる。画面を かえるときは BentoScreen.go を 使う・docs/こわれたリンク.md）");
  for (const b of bad) console.error("  " + b);
  process.exit(1);
}
console.log("○ こわれたリンク 0（src/screens/元/ の HTML・JS）");

// 作るときに 使うサイトを 部品に 入れる（カード259・11/23）
// 使い方：node tools/サイトを入れる.mjs   （npm run build の前に 自動で 動く・prebuild）
// ・この PC だけの ファイル config/site.local.json（GitHub に 上げない・.gitignore）に { "siteUrl": "https://〇〇.sharepoint.com/sites/△△" } と 書いておく
// ・あれば src/webparts/bentoOrder/buildSite.generated.ts（これも GitHub に 上げない）に そのアドレスを 入れる。無ければ 空（今までどおり）
// ・部品は「部品の設定 → テナントの 保存場所 → ここで入れた サイト → 開いたページの サイト」の 順で 使うサイトを 決める（site.ts の chooseSite）
// ・サイトの アドレスは GitHub・docs に 書かない（このファイルにも 書かない）
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const SRC = path.join(ROOT, "config", "site.local.json");
const DEST = path.join(ROOT, "src", "webparts", "bentoOrder", "buildSite.generated.ts");

let url = "";
if (fs.existsSync(SRC)) {
  try {
    const j = JSON.parse(fs.readFileSync(SRC, "utf8"));
    url = String((j && j.siteUrl) || "").trim().replace(/[?#].*$/, "").replace(/\/+$/, "");
  } catch (e) {
    console.error("× config/site.local.json が 読めません（{ \"siteUrl\": \"https://…\" } の形で）：" + (e && e.message));
    process.exit(1);
  }
  if (url && !/^https:\/\/[^/\s]+\.sharepoint\.com(\/(sites|teams)\/[^/\s]+)?$/i.test(url)) {
    console.error("× config/site.local.json の siteUrl は https://〇〇.sharepoint.com/sites/△△ の形で 書いてください");
    process.exit(1);
  }
}
const ts =
  "// このファイルは tools/サイトを入れる.mjs が作る（手で直さない・GitHub に 上げない・カード259）。もと：config/site.local.json（この PC だけ）\n" +
  "export const BUILD_SITE_URL: string = " + JSON.stringify(url) + ";\n";
const before = fs.existsSync(DEST) ? fs.readFileSync(DEST, "utf8") : "";
if (before !== ts) fs.writeFileSync(DEST, ts, "utf8");
console.log(url ? "○ 作るときの サイトを 部品に 入れた（config/site.local.json）" : "○ 作るときの サイトは なし（config/site.local.json が 無い・今までどおり）");

// 本物の メニュー（33品）と 写真を、サイトの「メニュー」リストと「お弁当の写真」ライブラリに 入れる 道具を 作る（カード231）
// 使い方：node tools/make-メニューと写真を入れる.mjs [元の フォルダ＝src/screens/元]
// ・画面の元の データ/メニュー.js（121番の 33品）と img/menu/<id>.webp（122番の 写真）を 読み、
//   tools/メニューと写真を入れる.console.js を 作る（中に 33品の 表が 入る。手で直さない。メニューが かわったら もう一度 動かす）
// ・その .console.js を、持ち主が サイトの ページの 開発者ツール（Console）に はりつけて 動かす（手順は docs/メニューと写真の入れ方.md）
// ・パン（架空の見本）は 入れない・さわらない
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const src = process.argv[2] || path.join(HERE, "..", "src", "screens", "元"); // カード244：画面の元は 本物の中
if (!src || !fs.existsSync(path.join(src, "データ", "メニュー.js"))) {
  console.error("画面の元の フォルダが ありません（データ/メニュー.js が あるところ）");
  process.exit(1);
}
const ctx = {};
vm.runInNewContext(fs.readFileSync(path.join(src, "データ", "メニュー.js"), "utf8") + "\nthis.MENU = MENU_DATA;", ctx);
const photoDir = path.join(src, "img", "menu");
const photos = fs.existsSync(photoDir) ? fs.readdirSync(photoDir).filter((f) => /\.webp$/.test(f)) : [];
const items = ctx.MENU.filter((m) => m.shop === "bento").map((m, i) => ({
  ItemId: m.id,
  Title: m.name,
  Code: m.code || "",
  Price: m.price,
  Shop: m.shop,
  Category: m.category,
  SortOrder: (i + 1) * 10,
  Photo: photos.includes(m.id + ".webp") ? m.id + ".webp" : "",
}));
const noPhoto = items.filter((m) => !m.Photo).map((m) => m.ItemId);
const extra = photos.filter((f) => !items.some((m) => m.Photo === f));

const body = fs.readFileSync(path.join(HERE, "メニューと写真を入れる.本体.js"), "utf8").replace(/\r\n/g, "\n");
const out =
  "// このファイルは tools/make-メニューと写真を入れる.mjs が作る（手で直さない）。もと：src/screens/元/データ/メニュー.js・img/menu（カード231・244）\n" +
  "// 使い方は docs/メニューと写真の入れ方.md（持ち主が サイトの ページの Console に はりつける）\n" +
  "(() => {\n" +
  "const MENU_ROWS = " + JSON.stringify(items, null, 1) + ";\n" +
  body +
  "})();\n";
const dest = path.join(HERE, "メニューと写真を入れる.console.js");
fs.writeFileSync(dest, out, "utf8");
console.log("作った：" + dest);
console.log("  品 " + items.length + "・写真 " + items.filter((m) => m.Photo).length + " 枚" + (noPhoto.length ? "・写真が無い品 " + noPhoto.join(",") : "") + (extra.length ? "・品の無い写真 " + extra.join(",") : ""));

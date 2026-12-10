// 画面の元（src/screens/元/）の HTML・CSS・JS を、部品の中に読みこめる形（src/screens/generated/〇〇.ts）にうつす（カード132）
// カード244（11/23 先生「試作をやめて本物だけ」）：元は 前の試作（dispro-studio の 注文/）から ここ（src/screens/元/）に 移した。画面を直すときは 元/ を直す
// カード251（11/23 先生「開くのを とにかく速く」）：
//   ・画面ごとに 別の ファイル（generated/order.ts・office.ts・shop.ts・label.ts）にする → 部品は 開いた画面の分だけ 読む（mountScreen の loadScreen）
//   ・コメント・空白を けずる（JS は terser・CSS は clean-css・HTML は html-minifier-terser）。名前（いちばん外の const・function）は かえない
//     （画面の JS は 1つの関数の中で つづけて動かし、ファイルの間で 名前を 見せあうため）
// 使い方：node tools/copy-screens.js [元の フォルダ＝src/screens/元]   （npm run build の前に 自動で 動く・prebuild）
// ・<body> の中（<script> はのぞく）・<link> の CSS・<script> の JS を、ページの順に つなぐ
// ・data.js と データ/メニュー.js は入れない（データの読み書きは src/data/spData.ts がする）
// ・写真（img/）は入れない（サイトの「お弁当の写真」ライブラリ・docs/メニューと写真の入れ方.md）
// ・元/ を直したら、もう一度 これを動かして 作りなおす（npm run build で 自動）（generated は 手で直さない）
'use strict';
const fs = require('fs');
const path = require('path');
const { minify: minifyJs } = require('terser');
const CleanCSS = require('clean-css');
const { minify: minifyHtml } = require('html-minifier-terser');

const src = process.argv[2] || path.join(__dirname, '..', 'src', 'screens', '元');
if (!src || !fs.existsSync(src)) {
  console.error('画面の元の フォルダが ありません：' + src);
  process.exit(1);
}

// mode → 元の ページ
const MODES = {
  order: 'index.html',
  office: '事務室.html',
  shop: '弁当屋さん.html',
  label: '食札.html',
  bill: '請求.html', // 先生の請求（封筒用）。事務室の「✉ 封筒用の明細」から 開く（カード253）
};
const SKIP_JS = ['data.js', 'データ/メニュー.js'];

// 比べるスイッチ（スイッチ.js）は、部品の中では いつも「はじめの値」で動く形に 置きかえる（カード161）
// （アドレスの ?〇〇= や ブラウザの保存で 切りかわらないように。はじめの値は 各ファイルの上の数・fallback）
const SWITCHES_STUB = [
  'const Switches = (() => {',
  '  const LIST = {};',
  '  const get = (key, fallback) => fallback;',
  '  const on = (key, fallback) => fallback === true || fallback === "on";',
  '  return { LIST, get, on, set: () => false, reset: () => false, saved: () => "" };',
  '})();',
  '',
].join('\n');

// けずる（カード251）。うまく けずれないときは そのまま（画面を こわさない）
async function smallJs(name, code) {
  try {
    const r = await minifyJs(code, {
      ecma: 2020,
      module: false,
      toplevel: false, // いちばん外の 名前は かえない・消さない（ほかの ファイルが 使う）
      compress: { toplevel: false, passes: 1, keep_fargs: true, keep_fnames: true },
      mangle: { toplevel: false, keep_fnames: true },
      format: { comments: false, ascii_only: false },
    });
    if (r && typeof r.code === 'string') return r.code;
  } catch (e) {
    console.warn('  JS を けずれなかった（そのまま）：' + name + '：' + (e && e.message));
  }
  return code;
}
function smallCss(name, css) {
  const r = new CleanCSS({ level: 1, inline: false, rebase: false }).minify(css);
  if (r.errors && r.errors.length) { console.warn('  CSS を けずれなかった（そのまま）：' + name); return css; }
  return r.styles;
}
async function smallHtml(html) {
  try {
    return await minifyHtml(html, { collapseWhitespace: true, conservativeCollapse: true, removeComments: true, keepClosingSlash: true, caseSensitive: true });
  } catch (e) {
    console.warn('  HTML を けずれなかった（そのまま）：' + (e && e.message));
    return html;
  }
}

async function main() {
  const out = {};
  const raw = {}; // ファイルの中身（けずる前）
  for (const [mode, page] of Object.entries(MODES)) {
    const html = fs.readFileSync(path.join(src, page), 'utf8');
    const css = [];
    const js = [];
    // <link rel="stylesheet" href="…"> と <script src="…"> を、書いてある順に
    const re = /<link[^>]+rel="stylesheet"[^>]*href="([^"]+)"[^>]*>|<script[^>]*src="([^"]+)"[^>]*><\/script>/g;
    let m;
    while ((m = re.exec(html))) {
      const file = m[1] || m[2];
      if (/^https?:/.test(file)) continue;
      if (!m[1] && SKIP_JS.includes(file)) continue;
      if (!(file in raw)) raw[file] = file === 'スイッチ.js' ? SWITCHES_STUB : fs.readFileSync(path.join(src, file), 'utf8');
      (m[1] ? css : js).push(file);
    }
    const bodyMatch = html.match(/<body([^>]*)>([\s\S]*)<\/body>/);
    const bodyAttrs = bodyMatch ? bodyMatch[1] : '';
    const cls = (bodyAttrs.match(/class="([^"]*)"/) || [])[1] || '';
    const body = (bodyMatch ? bodyMatch[2] : '').replace(/<script[\s\S]*?<\/script>/g, '');
    const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
    out[mode] = { page, title, bodyClass: cls, html: await smallHtml(body), css, js };
  }
  const files = {};
  for (const [name, text] of Object.entries(raw)) files[name] = /\.css$/.test(name) ? smallCss(name, text) : await smallJs(name, text);

  const dir = path.join(__dirname, '..', 'src', 'screens', 'generated');
  fs.mkdirSync(dir, { recursive: true });
  let total = 0;
  const sizes = [];
  for (const [mode, screen] of Object.entries(out)) {
    const mine = {};
    for (const f of screen.css.concat(screen.js)) mine[f] = files[f];
    const ts =
      '// このファイルは tools/copy-screens.js が作る（手で直さない）。もと：src/screens/元/' + screen.page + '（カード132・244・251）\n' +
      "import type { IScreenSource } from '../screenTypes';\n" +
      'export const SCREEN: IScreenSource = ' + JSON.stringify(screen) + ';\n' +
      'export const FILES: Record<string, string> = ' + JSON.stringify(mine) + ';\n';
    fs.writeFileSync(path.join(dir, mode + '.ts'), ts, 'utf8');
    const kb = Math.round(Buffer.byteLength(ts, 'utf8') / 1024);
    total += kb;
    sizes.push(mode + ' ' + kb + 'KB');
  }
  // 前の 1つの ファイル（screens.generated.ts）は もう使わない
  const old = path.join(__dirname, '..', 'src', 'screens', 'screens.generated.ts');
  if (fs.existsSync(old)) fs.unlinkSync(old);
  // ローカルで確かめる画面（tools/local-check.html）用に、元の data.js（ブラウザの保存・架空）と メニュー を そばに置く（部品には入らない）
  const local = path.join(__dirname, 'local-check');
  fs.mkdirSync(local, { recursive: true });
  for (const f of ['data.js', 'データ/メニュー.js']) fs.copyFileSync(path.join(src, f), path.join(local, path.basename(f)));
  const rawKb = Math.round(Object.values(raw).reduce((a, t) => a + Buffer.byteLength(t, 'utf8'), 0) / 1024);
  const smallKb = Math.round(Object.values(files).reduce((a, t) => a + Buffer.byteLength(t, 'utf8'), 0) / 1024);
  console.log('作った：' + dir + '（' + sizes.join('・') + '・JS と CSS は けずる前 ' + rawKb + 'KB → ' + smallKb + 'KB）');
  for (const [k, v] of Object.entries(out)) console.log('  ' + k + '：' + v.page + ' / CSS ' + v.css.join(',') + ' / JS ' + v.js.join(','));
}
main().catch((e) => { console.error(e); process.exit(1); });

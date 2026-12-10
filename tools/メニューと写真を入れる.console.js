// このファイルは tools/make-メニューと写真を入れる.mjs が作る（手で直さない）。もと：src/screens/元/データ/メニュー.js・img/menu（カード231・244）
// 使い方は docs/メニューと写真の入れ方.md（持ち主が サイトの ページの Console に はりつける）
(() => {
const MENU_ROWS = [
 {
  "ItemId": "chickennanban",
  "Title": "チキン南蛮弁当",
  "Code": "A",
  "Price": 500,
  "Shop": "bento",
  "Category": "bento",
  "SortOrder": 10,
  "Photo": "chickennanban.webp"
 },
 {
  "ItemId": "toritennanban",
  "Title": "とり天南蛮弁当",
  "Code": "B",
  "Price": 500,
  "Shop": "bento",
  "Category": "bento",
  "SortOrder": 20,
  "Photo": "toritennanban.webp"
 },
 {
  "ItemId": "toriten",
  "Title": "とり天弁当",
  "Code": "C",
  "Price": 500,
  "Shop": "bento",
  "Category": "bento",
  "SortOrder": 30,
  "Photo": "toriten.webp"
 },
 {
  "ItemId": "shogayaki",
  "Title": "生姜焼き弁当",
  "Code": "D",
  "Price": 500,
  "Shop": "bento",
  "Category": "bento",
  "SortOrder": 40,
  "Photo": "shogayaki.webp"
 },
 {
  "ItemId": "yasaiitame",
  "Title": "野菜炒め弁当",
  "Code": "E",
  "Price": 500,
  "Shop": "bento",
  "Category": "bento",
  "SortOrder": 50,
  "Photo": "yasaiitame.webp"
 },
 {
  "ItemId": "shiromifry",
  "Title": "白身フライ弁当",
  "Code": "F",
  "Price": 500,
  "Shop": "bento",
  "Category": "bento",
  "SortOrder": 60,
  "Photo": "shiromifry.webp"
 },
 {
  "ItemId": "tonkatsu",
  "Title": "とんかつ弁当",
  "Code": "U",
  "Price": 600,
  "Shop": "bento",
  "Category": "bento",
  "SortOrder": 70,
  "Photo": "tonkatsu.webp"
 },
 {
  "ItemId": "mix1",
  "Title": "ミックス①弁当（チキン南蛮×とり天南蛮）",
  "Code": "G",
  "Price": 500,
  "Shop": "bento",
  "Category": "bento",
  "SortOrder": 80,
  "Photo": "mix1.webp"
 },
 {
  "ItemId": "mix2",
  "Title": "ミックス②弁当（コロッケ×白身フライ）",
  "Code": "Z",
  "Price": 500,
  "Shop": "bento",
  "Category": "bento",
  "SortOrder": 90,
  "Photo": "mix2.webp"
 },
 {
  "ItemId": "mix3",
  "Title": "ミックス③弁当（とんかつ×生姜焼き）",
  "Code": "DD",
  "Price": 500,
  "Shop": "bento",
  "Category": "bento",
  "SortOrder": 100,
  "Photo": "mix3.webp"
 },
 {
  "ItemId": "hamkatsu",
  "Title": "ハムカツ弁当",
  "Code": "V",
  "Price": 500,
  "Shop": "bento",
  "Category": "bento",
  "SortOrder": 110,
  "Photo": "hamkatsu.webp"
 },
 {
  "ItemId": "chickenkatsu",
  "Title": "チキンカツ弁当",
  "Code": "W",
  "Price": 500,
  "Shop": "bento",
  "Category": "bento",
  "SortOrder": 120,
  "Photo": "chickenkatsu.webp"
 },
 {
  "ItemId": "croquette",
  "Title": "コロッケ弁当",
  "Code": "SP",
  "Price": 500,
  "Shop": "bento",
  "Category": "bento",
  "SortOrder": 130,
  "Photo": "croquette.webp"
 },
 {
  "ItemId": "yakinikudon",
  "Title": "焼肉丼",
  "Code": "AA",
  "Price": 500,
  "Shop": "bento",
  "Category": "don",
  "SortOrder": 140,
  "Photo": "yakinikudon.webp"
 },
 {
  "ItemId": "saucekatsudon",
  "Title": "ソースかつ丼",
  "Code": "R",
  "Price": 500,
  "Shop": "bento",
  "Category": "don",
  "SortOrder": 150,
  "Photo": "saucekatsudon.webp"
 },
 {
  "ItemId": "katsudon",
  "Title": "かつ丼",
  "Code": "H",
  "Price": 550,
  "Shop": "bento",
  "Category": "don",
  "SortOrder": 160,
  "Photo": "katsudon.webp"
 },
 {
  "ItemId": "oyakodon",
  "Title": "親子丼",
  "Code": "I",
  "Price": 500,
  "Shop": "bento",
  "Category": "don",
  "SortOrder": 170,
  "Photo": "oyakodon.webp"
 },
 {
  "ItemId": "butadon",
  "Title": "豚丼",
  "Code": "J",
  "Price": 500,
  "Shop": "bento",
  "Category": "don",
  "SortOrder": 180,
  "Photo": "butadon.webp"
 },
 {
  "ItemId": "chikichikidon",
  "Title": "チキチキ丼",
  "Code": "K",
  "Price": 500,
  "Shop": "bento",
  "Category": "don",
  "SortOrder": 190,
  "Photo": "chikichikidon.webp"
 },
 {
  "ItemId": "chukadon",
  "Title": "中華丼",
  "Code": "L",
  "Price": 500,
  "Shop": "bento",
  "Category": "don",
  "SortOrder": 200,
  "Photo": "chukadon.webp"
 },
 {
  "ItemId": "ebifurydon",
  "Title": "エビフライ丼",
  "Code": "Y",
  "Price": 500,
  "Shop": "bento",
  "Category": "don",
  "SortOrder": 210,
  "Photo": "ebifurydon.webp"
 },
 {
  "ItemId": "toritencurry",
  "Title": "とり天カレー",
  "Code": "N",
  "Price": 550,
  "Shop": "bento",
  "Category": "curry",
  "SortOrder": 220,
  "Photo": "toritencurry.webp"
 },
 {
  "ItemId": "curryrice",
  "Title": "カレーライス",
  "Code": "M",
  "Price": 500,
  "Shop": "bento",
  "Category": "curry",
  "SortOrder": 230,
  "Photo": "curryrice.webp"
 },
 {
  "ItemId": "katsucurry",
  "Title": "かつカレー",
  "Code": "CC",
  "Price": 600,
  "Shop": "bento",
  "Category": "curry",
  "SortOrder": 240,
  "Photo": "katsucurry.webp"
 },
 {
  "ItemId": "yakiudon",
  "Title": "焼うどん",
  "Code": "BB",
  "Price": 400,
  "Shop": "bento",
  "Category": "men",
  "SortOrder": 250,
  "Photo": "yakiudon.webp"
 },
 {
  "ItemId": "ankakeyakisoba",
  "Title": "あんかけ焼きそば",
  "Code": "P",
  "Price": 500,
  "Shop": "bento",
  "Category": "men",
  "SortOrder": 260,
  "Photo": "ankakeyakisoba.webp"
 },
 {
  "ItemId": "chahan",
  "Title": "チャーハン",
  "Code": "O",
  "Price": 450,
  "Shop": "bento",
  "Category": "men",
  "SortOrder": 270,
  "Photo": "chahan.webp"
 },
 {
  "ItemId": "ebipilaf",
  "Title": "エビピラフ",
  "Code": "EP",
  "Price": 450,
  "Shop": "bento",
  "Category": "men",
  "SortOrder": 280,
  "Photo": "ebipilaf.webp"
 },
 {
  "ItemId": "yakionigiri",
  "Title": "焼おにぎり",
  "Code": "SO",
  "Price": 100,
  "Shop": "bento",
  "Category": "side",
  "SortOrder": 290,
  "Photo": "yakionigiri.webp"
 },
 {
  "ItemId": "wakameonigiri",
  "Title": "わかめおにぎり",
  "Code": "SW",
  "Price": 100,
  "Shop": "bento",
  "Category": "side",
  "SortOrder": 300,
  "Photo": "wakameonigiri.webp"
 },
 {
  "ItemId": "onitoripack",
  "Title": "おにとりパック（おにぎり＋とり天）",
  "Code": "OT",
  "Price": 250,
  "Shop": "bento",
  "Category": "side",
  "SortOrder": 310,
  "Photo": "onitoripack.webp"
 },
 {
  "ItemId": "oninanpack",
  "Title": "おになんパック（おにぎり＋チキン南蛮）",
  "Code": "ON",
  "Price": 250,
  "Shop": "bento",
  "Category": "side",
  "SortOrder": 320,
  "Photo": "oninanpack.webp"
 },
 {
  "ItemId": "onitorinanpack",
  "Title": "おにとりなんパック（おにぎり＋とり天南蛮）",
  "Code": "OP",
  "Price": 250,
  "Shop": "bento",
  "Category": "side",
  "SortOrder": 330,
  "Photo": "onitorinanpack.webp"
 }
];
// メニューと写真を入れる（カード231）の 本体。make-メニューと写真を入れる.mjs が MENU_ROWS（33品）を 前に つけて .console.js にする
// ・持ち主が サイトの ページで 動かす（その人の ログインで SharePoint に 書く）。サイトの アドレスは 開いている ページから 決める（ここに 書かない）
// ・画面の 右上に 小さな 窓を出す：① 写真を えらぶ（注文/img/menu の .webp）② 「しらべる」で 何が かわるかを 出す ③ 「入れる」で 書く
// ・メニューの 行は 書きかえない（カード209・224：値段の もとに なる）。かわる品は 行を 足す。並び順・写真だけ ちがう品は その2つだけ 直す
// ・33品に 無い 昔の お弁当（架空の10品など）は、お店を "old" にした 行を 足して 注文の画面から かくす（消さない。前の注文の 名前・値段は のこる）
// ・パン（shop が pan）は さわらない
const LIB = "お弁当の写真";
const ctxUrl = window._spPageContextInfo && window._spPageContextInfo.webAbsoluteUrl;
const m0 = location.href.match(/^https:\/\/[^/]+\/(sites|teams)\/[^/?#]+/);
const WEB = String(ctxUrl || (m0 ? m0[0] : "")).replace(/\/$/, "");
const J = "application/json;odata=nometadata";
const api = (p) => WEB + "/_api/web/" + p;
const list = (t) => "lists/getbytitle('" + t.replace(/'/g, "''") + "')";

const box = document.createElement("div");
box.style.cssText = "position:fixed;top:12px;right:12px;z-index:2147483647;width:420px;max-height:80vh;overflow:auto;background:#fff;color:#222;border:2px solid #c60;border-radius:8px;padding:12px;font:14px/1.5 sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.3)";
box.innerHTML =
  '<b>メニューと写真を入れる（カード231）</b><div data-k="web"></div>' +
  '<p style="margin:8px 0 4px">① 写真（注文/img/menu の .webp・33枚）をえらぶ</p><input type="file" multiple accept=".webp" data-k="files">' +
  '<p style="margin:8px 0"><button type="button" data-k="check">② しらべる</button> <button type="button" data-k="go" disabled>③ 入れる</button> <button type="button" data-k="close">とじる</button></p>' +
  '<pre data-k="log" style="white-space:pre-wrap;margin:0;font-size:12px"></pre>';
document.body.appendChild(box);
const $ = (k) => box.querySelector('[data-k="' + k + '"]');
$("web").textContent = "サイト：" + (WEB || "（わからない。サイトの ページで 動かしてください）");
const log = (s) => { $("log").textContent += s + "\n"; };
$("close").onclick = () => box.remove();

async function digest() {
  const r = await fetch(WEB + "/_api/contextinfo", { method: "POST", headers: { Accept: J }, credentials: "include" });
  if (!r.ok) throw new Error("contextinfo " + r.status);
  return (await r.json()).FormDigestValue;
}
async function getJson(u) {
  const r = await fetch(u, { headers: { Accept: J }, credentials: "include" });
  if (!r.ok) throw new Error(r.status + " " + u.replace(WEB, ""));
  return r.json();
}
async function post(u, body, d, extra) {
  const r = await fetch(u, { method: "POST", credentials: "include", headers: Object.assign({ Accept: J, "Content-Type": J, "X-RequestDigest": d }, extra || {}), body: typeof body === "string" ? body : JSON.stringify(body) });
  if (!r.ok) throw new Error(r.status + " " + (await r.text()).slice(0, 200));
  return r;
}
const same = (a, b) => String(a === undefined || a === null ? "" : a) === String(b === undefined || b === null ? "" : b);

let plan = null;
async function check() {
  $("log").textContent = "";
  $("go").disabled = true;
  plan = null;
  if (!WEB) { log("× サイトが わかりません"); return; }
  let rows;
  try {
    rows = (await getJson(api(list("メニュー") + "/items?$top=5000&$select=ID,Title,ItemId,Code,Price,Shop,Category,DailyLimit,SortOrder,Photo,Created"))).value;
  } catch (e) {
    log("× メニューが 読めません（" + e.message + "）。Photo の 列が 無いときは、持ち主が 版1.4 の 部品の ページを 一度 開いてから（列と ライブラリが できます）");
    return;
  }
  try { await getJson(api(list(LIB) + "/RootFolder?$select=ServerRelativeUrl")); } catch (e) {
    log("× ライブラリ「" + LIB + "」が ありません（" + e.message + "）。持ち主が 版1.4 の 部品の ページを 一度 開いてください");
    return;
  }
  const latest = {};
  for (const r of rows) if (!latest[r.ItemId] || String(r.Created) >= String(latest[r.ItemId].Created)) latest[r.ItemId] = r;
  const files = Array.from($("files").files || []);
  const want = MENU_ROWS.map((m) => m.Photo).filter(Boolean);
  const upload = files.filter((f) => want.indexOf(f.name) >= 0);
  const skip = files.filter((f) => want.indexOf(f.name) < 0).map((f) => f.name);
  const missing = want.filter((n) => !files.some((f) => f.name === n));
  const add = [];
  const merge = [];
  for (const m of MENU_ROWS) {
    const r = latest[m.ItemId];
    if (!r || !same(r.Title, m.Title) || !same(r.Code, m.Code) || !same(r.Price, m.Price) || !same(r.Shop, m.Shop) || !same(r.Category, m.Category)) {
      add.push(Object.assign({}, m, r && r.DailyLimit !== null && r.DailyLimit !== undefined ? { DailyLimit: r.DailyLimit } : {}));
    } else if (!same(r.SortOrder, m.SortOrder) || !same(r.Photo, m.Photo)) {
      merge.push({ id: r.ID, ItemId: m.ItemId, SortOrder: m.SortOrder, Photo: m.Photo });
    }
  }
  const keep = {};
  for (const m of MENU_ROWS) keep[m.ItemId] = true;
  const hide = Object.keys(latest).map((k) => latest[k]).filter((r) => !keep[r.ItemId] && r.Shop === "bento");
  plan = { upload, add, merge, hide };
  log("今の メニューの 品：" + Object.keys(latest).length);
  log("写真を 上げる：" + upload.length + " 枚" + (missing.length ? "（えらんでいない：" + missing.join(",") + "）" : ""));
  if (skip.length) log("　上げない（品に 無い 名前）：" + skip.join(","));
  log("行を 足す（新しい品・名前／記号／値段／なかまが ちがう）：" + add.length + (add.length ? "\n　" + add.map((m) => m.Code + " " + m.Title + " " + m.Price + "円" + (latest[m.ItemId] ? "（前 " + latest[m.ItemId].Price + "円）" : "")).join("\n　") : ""));
  log("並び順・写真だけ 直す：" + merge.length);
  log("かくす（33品に 無い お弁当・お店を old に）：" + hide.length + (hide.length ? "\n　" + hide.map((r) => r.Title).join("・") : ""));
  log("パンは さわりません。よければ ③ 入れる");
  $("go").disabled = false;
}

async function go() {
  if (!plan) return;
  $("go").disabled = true;
  $("check").disabled = true;
  const p = plan;
  plan = null;
  try {
    const d = await digest();
    for (const f of p.upload) {
      await post(api(list(LIB) + "/RootFolder/Files/add(url='" + encodeURIComponent(f.name) + "',overwrite=true)"), await f.arrayBuffer(), d, { "Content-Type": "application/octet-stream" });
      log("写真 " + f.name);
    }
    for (const m of p.add) {
      await post(api(list("メニュー") + "/items"), m, d);
      log("足した " + m.Code + " " + m.Title);
    }
    for (const m of p.merge) {
      await post(api(list("メニュー") + "/items(" + m.id + ")"), { SortOrder: m.SortOrder, Photo: m.Photo }, d, { "X-HTTP-Method": "MERGE", "IF-MATCH": "*" });
      log("直した " + m.ItemId);
    }
    for (const r of p.hide) {
      await post(api(list("メニュー") + "/items"), { ItemId: r.ItemId, Title: r.Title, Code: r.Code || "", Price: r.Price, Shop: "old", Category: r.Category, SortOrder: 9000 + (Number(r.SortOrder) || 0) }, d);
      log("かくした " + r.Title);
    }
    log("○ できました。部品の ページを 開きなおすと 新しい メニューと 写真が 出ます（もう一度「しらべる」と 0 件に なるはず）");
  } catch (e) {
    log("× とちゅうで 止まりました（" + e.message + "）。もう一度「しらべる」→「入れる」で 続きから できます");
  }
  $("check").disabled = false;
}
$("check").onclick = () => { check().catch((e) => log("× " + e.message)); };
$("go").onclick = () => { go(); };
})();

// 🏷 食札（シール）を印刷する画面（カード124・11/18 夜 先生が形を決めた）
// ・選んだ日のお弁当の注文（取り消しをのぞく）を、お弁当1つにつき1枚の札にする（2個なら2枚）
// ・札の上＝渡す用：控えの番号（いちばん大きく）・トレイの印（No.1〜20＝①、21〜40＝② …）
//   札の下＝作る用：記号（A・AA など）と量（大盛り・小盛り）を大きく・金額は小さく
// ・11/25 カード310（事務室の先生「横1行4枚・市販の A4 タックシール・クラスと出席番号も」）：
//   札の いちばん上に クラス・出席番号（先生は「先生」と名前の頭）と 何回目の分か（306）、下のはしに 品の名前・金額・ポイント引き（314）・日付
// ・印刷の順番：品ごと＝記号ごと（作る順。記号はメニュー表の順）、同じ記号の中は番号順。番号順にも切りかえられる（label-order）
// ・「仕込みの表」（記号×量の数・label-prep）と「手書き用の一覧」（番号順・label-list。見せ方 label-view で切りかえ）
// ・市販のタックシール（A4）に合わせて並べる。用紙の形は LABEL_SHEETS。行・余白・すきまは「📏 用紙に合わせる」で直せて、この端末に おぼえる
// ※ 項目の名前は仮。生徒の話し合いで決まったら直す

// ---- ここを変えると 札の中身・並べ方が変わる ----
const TRAY_SIZE = 20;           // 何件ごとに トレイを分けるか（No.1〜20＝①、21〜40＝② …）
const LABEL_SHOW_DATE = true;   // 札に日付を出すか（11/18 夜は 出さない → 11/25 カード310 で 出す）
const LABEL_SHOW_CLASS = true;  // 札にクラス・出席番号を出すか（カード310 で 出す。名前は出さない）
const LABEL_SHOW_ITEM = false;  // 札に 品の名前を 小さく出すか（11/18 先生「作る人は記号で分かる」で 出さない。4列の札は せまいので そのまま）

// 市販のタックシール（A4 210×297mm）の形。シールの型番が分かったら、ここに1行足す（長さは すべて mm）
// 前提：数は よくある形に合わせた目安。本物の用紙の袋に書いてある寸法に合わせて直す（📏 用紙に合わせる でも直せる）
//   cols 列・rows 行・top 上の余白・left 左の余白・gapX 横のすきま・gapY 縦のすきま
//   1面の大きさは 上下・左右の余白が 同じとして 計算する（labelFace）
const LABEL_SHEETS = [
  { id: "40", name: "40面（4列×10行）", cols: 4, rows: 10, top: 0,   left: 0,   gapX: 0, gapY: 0 },
  { id: "44", name: "44面（4列×11行）", cols: 4, rows: 11, top: 8.8, left: 8.4, gapX: 0, gapY: 0 },
];
const LABEL_SHEET_DEFAULT = "40";
const LABEL_SETTING_KEY = "bento-label-sheet"; // 📏 で直した数を この端末に おぼえる（localStorage）
// ------------------------------------------------

const LABEL_SIZE_NAME = { small: "小盛り", normal: "普通", large: "大盛り" };
const LABEL_TRAY_MARK = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳";
const LABEL_WEEK = ["日", "月", "火", "水", "木", "金", "土"];

function labelKey(d) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function trayMark(no) {
  const n = Math.floor((no - 1) / TRAY_SIZE);
  return LABEL_TRAY_MARK[n] || "(" + (n + 1) + ")";
}
function yen(n) {
  return Number(n || 0).toLocaleString("ja-JP") + "円";
}

// メニュー表の 記号と順番
const labelMenu = {};
OrderData.getMenu().forEach((m, i) => (labelMenu[m.id] = { ...m, order: i }));
const codeOf = (line) => (labelMenu[line.id] && labelMenu[line.id].code) || line.name || line.id;
const menuOrder = (line) => (labelMenu[line.id] ? labelMenu[line.id].order : 9999);

// はじめの日：?date= ＞ 今日から先で注文が入っている いちばん近い日 ＞ 今日
function firstLabelDate() {
  const p = new URLSearchParams(location.search).get("date");
  if (/^\d{4}-\d{2}-\d{2}$/.test(p || "")) return p;
  const today = labelKey(new Date());
  const dates = OrderData.getOrders().map((o) => o.date).filter((d) => d >= today).sort();
  return dates[0] || today;
}

// 札に出す 人（カード310）：生徒＝「1年1組 3番」（名前は出さない）／先生＝「先生 た」（名前の頭 1字）
// 前提：本物で クラス・出席番号を どこから取るかは 先生に確かめる。今は 注文の personClass・personNumber（無ければ person の「〇組」「〇番」）
function labelWho(o) {
  if (o.buyer === "staff") {
    const name = String(o.personName || o.person || "").replace(/^先生\s*/, "").trim();
    // カード394（役の通し 4回目 B10）：先生の 札は「先生」だけ（FAX の 食札〔373〕と 同じ）。名前は 事務室で「食札に 名前」を オンに した ときだけ
    const showNames = !!(OrderData.getLabelNames && OrderData.getLabelNames());
    return "先生" + (showNames && name ? " " + name : "");
  }
  let cls = String(o.personClass || "").trim();
  let num = String(o.personNumber || "").trim();
  if (!cls || !num) {
    const parts = String(o.person || "").split(/\s+/);
    if (!cls) cls = parts.find((p) => /組$/.test(p)) || "";
    if (!num) num = (parts.find((p) => /^\d+番$/.test(p)) || "").replace(/番$/, "");
  }
  // カード342：事務室の 人の 注文（クラス・番号が 無い／クラスに「事務」）は「事務室」（FAX 用の 食札FAX.js と 同じ）
  if (/事務/.test(cls || o.person || "") || (!cls && !num)) return "事務室";
  return [cls, num ? num + "番" : ""].filter(Boolean).join(" ");
}

// 何回目の分か（カード306）：注文の round（1 か 2）。306 が 入るまでは 無いので 出さない
const labelRound = (o) => (Number(o.round) >= 1 ? Number(o.round) + "回目" : "");
// ポイントの 200円引き（カード314）：注文の pointDiscount（円・例 200）。314 が 入るまでは 無いので 出さない
//   前提：1つの注文に 1回だけ引く。札は お弁当ごとに 出るので、その注文の 1枚目の札にだけ 出す
// カード314：承認された 200円引きは データの getPointDiscounts（{ 注文の id: 円 }）から
let labelDiscounts = {};
const labelDiscount = (o) => Math.max(0, Number(o.pointDiscount) || labelDiscounts[o.id] || 0);

// その日の札（お弁当1つにつき1枚）
function makeLabels(date, sortBy) {
  labelDiscounts = OrderData.getPointDiscounts ? OrderData.getPointDiscounts() : {};
  const labels = [];
  for (const o of OrderData.getOrdersByDate(date)) {
    if (o.status === OrderData.STATUS.canceled) continue;
    if (o.shop && o.shop !== "bento") continue; // パンの注文は入れない
    let first = true;
    for (const line of o.items) {
      for (let k = 0; k < line.qty; k++) {
        const discount = first ? labelDiscount(o) : 0;
        first = false;
        labels.push({
          no: o.no,
          tray: o.buyer === "staff" ? "職" : trayMark(o.no), // 先生の分は「職」（職員室へ届ける・カード140）
          code: codeOf(line),
          name: line.name,
          size: LABEL_SIZE_NAME[line.size] || "",
          sizeKey: LABEL_SIZE_NAME[line.size] ? line.size : "", // 量を選べない品は ""
          price: Number(line.price) || 0,
          staff: o.buyer === "staff", // 先生の注文（カード138：値段のかわりに「月末に請求」）
          date: o.date,
          person: o.person || "",
          who: labelWho(o),
          round: labelRound(o),
          discount: discount,
          menuOrder: menuOrder(line),
          sizeOrder: ["small", "normal", "large"].indexOf(line.size),
        });
      }
    }
  }
  labels.sort((a, b) =>
    sortBy !== "item"
      ? a.no - b.no || a.menuOrder - b.menuOrder
      : a.menuOrder - b.menuOrder || a.sizeOrder - b.sizeOrder || a.no - b.no
  );
  return labels;
}

const $ = (id) => document.getElementById(id);
const sheetSelect = $("label-sheet");
const startInput = $("label-start");
const sheetArea = $("label-sheet-area");
const pagesBox = $("label-pages");
let labelDate = firstLabelDate();
let sortBy = "item"; // 11/18 夜 先生：印刷は 記号ごと（作る順）
let view = "sheet";

// ---- 用紙の形（カード310）：シールの種類（label-sheet）で 選ぶか、📏 用紙に合わせる で 数を直す ----
const SHEET_FIELDS = [
  // [入れる所の id, 形の名前, いちばん小さい, いちばん大きい]
  ["label-cols", "cols", 1, 6],
  ["label-rows", "rows", 1, 20],
  ["label-top", "top", 0, 40],
  ["label-left", "left", 0, 40],
  ["label-gap-x", "gapX", 0, 20],
  ["label-gap-y", "gapY", 0, 20],
];
const presetOf = (id) => LABEL_SHEETS.find((s) => s.id === id);
function loadSheet() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(LABEL_SETTING_KEY) || "null"); } catch (e) { saved = null; }
  const base = { ...presetOf(LABEL_SHEET_DEFAULT) };
  if (!saved || typeof saved !== "object") return base;
  const s = { ...base, id: saved.id || "custom" };
  for (const [, key, min, max] of SHEET_FIELDS) {
    const v = Number(saved[key]);
    if (Number.isFinite(v)) s[key] = Math.min(max, Math.max(min, v));
  }
  return s;
}
function saveSheet() {
  try { localStorage.setItem(LABEL_SETTING_KEY, JSON.stringify(sheet)); } catch (e) { /* おぼえられなくても 印刷はできる */ }
}
// 1面の大きさ（mm）：上下・左右の余白が 同じとして、A4 を 列・行で 分ける
function labelFace(s) {
  const r = (n) => Math.round(n * 10) / 10;
  return {
    w: r(Math.max(10, (210 - 2 * s.left - (s.cols - 1) * s.gapX) / s.cols)),
    h: r(Math.max(10, (297 - 2 * s.top - (s.rows - 1) * s.gapY) / s.rows)),
  };
}
let sheet = loadSheet();

// 🔰 はじめての人への 案内（カード319）：この端末で まだ 用紙を合わせていない（おぼえた数が 無い）ときは 目立たせる
function showFirst() {
  const box = $("label-first");
  if (!box) return;
  let done = false;
  try { done = !!localStorage.getItem(LABEL_SETTING_KEY); } catch (e) { done = false; }
  box.classList.toggle("is-done", done);
  const t = $("label-first-text");
  if (t) t.textContent = done
    ? "📏 この端末は 用紙を 合わせました（ずれたら 📏 で 直せます）"
    : "🔰 はじめての人は、下の 📏 を開いて 🧪 試しの1枚を ふつうの紙に印刷し、シールと重ねて ずれを見てね（倍率 100%）";
}

sheetSelect.innerHTML = "";
for (const s of LABEL_SHEETS.concat([{ id: "custom", name: "自分で合わせる（📏 で入れた数）" }])) {
  const opt = document.createElement("option");
  opt.value = s.id;
  opt.textContent = s.id === "custom" ? s.name : "A4 " + s.name;
  sheetSelect.appendChild(opt);
}
// 入れる所に いまの形を 出す
function showSheetFields() {
  sheetSelect.value = presetOf(sheet.id) ? sheet.id : "custom";
  for (const [id, key] of SHEET_FIELDS) { const el = $(id); if (el && document.activeElement !== el) el.value = sheet[key]; }
  const f = labelFace(sheet);
  const size = $("label-face-size");
  if (size) size.textContent = "1面 " + f.w + "×" + f.h + "mm・" + sheet.cols + "列×" + sheet.rows + "行";
}
sheetSelect.addEventListener("change", () => {
  const p = presetOf(sheetSelect.value);
  sheet = p ? { ...p } : { ...sheet, id: "custom" };
  if (!p) { const adj = $("label-adjust"); if (adj) adj.open = true; } // 自分で合わせる → 📏 を開く
  saveSheet();
  render();
});
for (const [id, key, min, max] of SHEET_FIELDS) {
  const el = $(id);
  if (!el) continue;
  el.addEventListener("input", () => {
    const v = Number(el.value);
    if (el.value === "" || !Number.isFinite(v)) return; // 打っている とちゅう
    sheet = { ...sheet, [key]: Math.min(max, Math.max(min, key === "cols" || key === "rows" ? Math.round(v) : v)) };
    const same = LABEL_SHEETS.find((p) => SHEET_FIELDS.every(([, k]) => p[k] === sheet[k]));
    sheet.id = same ? same.id : "custom";
    saveSheet();
    render();
  });
  el.addEventListener("change", showSheetFields); // はみ出た数を 直して 出しなおす
}
startInput.value = 1;
const sheetOf = () => ({ ...sheet, ...labelFace(sheet) });

// 2〜3択（label-order・label-view）：押した方に aria-checked="true"
function wireSeg(id, initial, onPick) {
  const seg = $(id);
  if (!seg) return;
  const mark = (v) => seg.querySelectorAll("button[data-value]").forEach((b) => b.setAttribute("aria-checked", b.dataset.value === v ? "true" : "false"));
  mark(initial);
  seg.querySelectorAll("button[data-value]").forEach((b) => b.addEventListener("click", () => { mark(b.dataset.value); onPick(b.dataset.value); }));
}

// 1枚の札（🎨デザイン 125番の形）
function labelEl(l) {
  const div = document.createElement("div");
  div.className = "label";
  if (l === undefined) {
    div.classList.add("is-empty"); // 札の無い 残りの面（印刷では 何も出ない）
    return div;
  }
  if (!l) {
    div.classList.add("is-blank"); // 使いかけのシートで もう使った面
    return div;
  }
  // 上から：人と 何回目（label-head）／控えの番号と トレイ（label-top）／記号・量と 金額・日付（label-bottom）
  div.innerHTML =
    '<div class="label-head"><span class="label-who"></span><span class="label-round"></span></div>' +
    '<div class="label-top"><span class="label-no"></span><span class="label-tray"></span></div>' +
    '<div class="label-bottom"><span class="label-code"></span><span class="label-size"></span><span class="label-foot"><span class="label-price"></span></span></div>';
  const who = div.querySelector(".label-who");
  if (LABEL_SHOW_CLASS && l.who) who.textContent = l.who; else who.remove();
  const round = div.querySelector(".label-round");
  if (l.round) round.textContent = l.round; else round.remove();
  if (!div.querySelector(".label-head").children.length) div.querySelector(".label-head").remove();
  div.querySelector(".label-no").textContent = l.no;
  const tray = div.querySelector(".label-tray");
  tray.textContent = l.tray;
  tray.setAttribute("aria-label", l.tray === "職" ? "職員室へ届ける" : "トレイ " + (Math.floor((l.no - 1) / TRAY_SIZE) + 1));
  div.querySelector(".label-code").textContent = l.code;
  const size = div.querySelector(".label-size");
  if (l.sizeKey) {
    size.dataset.size = l.sizeKey;
    size.textContent = l.size;
  } else {
    size.remove(); // 量を選べない品（おにぎり・パック）
  }
  // 金額：ポイント引きが ある札は 引いたあとの金額（払う金額）と「ポイント−200円」
  const foot = div.querySelector(".label-foot");
  foot.querySelector(".label-price").textContent = l.staff ? "月末に請求" : yen(Math.max(0, l.price - l.discount));
  if (l.discount && !l.staff) {
    const p = document.createElement("span");
    p.className = "label-discount";
    p.textContent = "ポイント−" + yen(l.discount);
    div.querySelector(".label-bottom").insertBefore(p, foot); // 記号と量の 行の 右はし（下の行は 金額と日付で いっぱい）
  }
  if (LABEL_SHOW_ITEM && l.name) {
    const it = document.createElement("span");
    it.className = "label-item";
    it.textContent = l.name;
    div.querySelector(".label-bottom").insertBefore(it, foot);
  }
  if (LABEL_SHOW_DATE) {
    const d = document.createElement("span");
    d.className = "label-date";
    d.textContent = l.date.slice(5).replace("-", "/").replace(/^0/, "");
    foot.appendChild(d);
  }
  return div;
}

// シール：A4 1枚＝1ページ。はじめの (何枚目から−1) 面は あける
function showSheets(labels) {
  const s = sheetOf();
  const per = s.cols * s.rows;
  startInput.max = per;
  const skip = Math.max(0, Math.min(per - 1, (parseInt(startInput.value, 10) || 1) - 1));
  const cells = Array(skip).fill(null).concat(labels);
  const vars = { "--cols": s.cols, "--rows": s.rows, "--label-w": s.w + "mm", "--label-h": s.h + "mm", "--gap-x": s.gapX + "mm", "--gap-y": s.gapY + "mm", "--margin-top": s.top + "mm", "--margin-left": s.left + "mm" };
  pagesBox.innerHTML = "";
  const pages = Math.max(1, Math.ceil(cells.length / per));
  while (cells.length < pages * per) cells.push(undefined); // 終わりの ページの 空いた面（試しの1枚で わく線を ぜんぶ出す）
  for (let p = 0; p < pages; p++) {
    const page = document.createElement("section");
    page.className = "label-page";
    page.setAttribute("aria-label", (p + 1) + "枚目");
    const area = document.createElement("div");
    area.className = "label-sheet-area";
    if (p === 0) area.id = "label-sheet-area";
    for (const [k, v] of Object.entries(vars)) area.style.setProperty(k, v);
    for (const l of cells.slice(p * per, (p + 1) * per)) area.appendChild(labelEl(l));
    page.appendChild(area);
    pagesBox.appendChild(page);
  }
  return pages;
}

// 仕込みの表：記号×量の数（メニュー表の順）
function showPrep(labels) {
  const body = $("label-prep-body");
  if (!body) return;
  body.innerHTML = "";
  const rows = {};
  const order = [];
  for (const l of labels.slice().sort((a, b) => a.menuOrder - b.menuOrder)) {
    if (!rows[l.code]) { rows[l.code] = { small: 0, normal: 0, large: 0, all: 0 }; order.push(l.code); }
    rows[l.code][l.sizeKey || "normal"] += 1;
    rows[l.code].all += 1;
  }
  for (const code of order) {
    const r = rows[code];
    const tr = document.createElement("tr");
    [code, r.small || "", r.normal || "", r.large || "", r.all].forEach((v, i) => {
      const td = document.createElement("td");
      td.className = i === 0 ? "lt-code" : "lt-price";
      td.textContent = v;
      tr.appendChild(td);
    });
    body.appendChild(tr);
  }
  const total = $("label-prep-total");
  if (total) total.textContent = labels.length;
}

// 手書き用の一覧：番号順（0ad8cc7 の 🎨デザイン の形）
function showList(labels) {
  const body = $("label-list-body");
  if (!body) return;
  body.innerHTML = "";
  for (const l of labels.slice().sort((a, b) => a.no - b.no || a.menuOrder - b.menuOrder)) {
    const tr = document.createElement("tr");
    tr.innerHTML = '<td class="lt-no"></td><td class="lt-code"></td><td class="lt-item"></td><td class="lt-size"></td><td class="lt-price"></td><td class="lt-check"></td>';
    tr.querySelector(".lt-no").textContent = l.no;
    tr.querySelector(".lt-code").textContent = l.code;
    tr.querySelector(".lt-item").textContent = l.name;
    const size = tr.querySelector(".lt-size");
    if (l.sizeKey) {
      const sp = document.createElement("span");
      sp.className = "label-size";
      sp.dataset.size = l.sizeKey;
      sp.textContent = l.size;
      size.appendChild(sp);
    } else size.textContent = "—";
    tr.querySelector(".lt-price").textContent = l.staff ? "月末に請求" : yen(Math.max(0, l.price - l.discount));
    body.appendChild(tr);
  }
}

function render() {
  showSheetFields();
  showFirst();
  const labels = makeLabels(labelDate, sortBy);
  const pages = showSheets(labels);
  showPrep(labels);
  showList(labels);
  pagesBox.hidden = view !== "sheet";
  const list = $("label-list");
  if (list) list.hidden = view !== "list";
  const fax = showFax();
  const empty = $("label-empty");
  if (empty) empty.hidden = labels.length > 0;
  const [y, m, d] = labelDate.split("-").map(Number);
  const day = $("label-day");
  if (day) day.textContent = m + "月" + d + "日（" + LABEL_WEEK[new Date(y, m - 1, d).getDay()] + "）・" + labels.length + "枚" +
    (view === "sheet" ? "（シート " + pages + " 枚）" : view === "fax" && fax ? "（FAX " + fax.pages + " 枚）" : "");
  // シールの 用紙を 合わせる 所は、FAX 用・一覧の ときは 出さない（ふつうの 紙なので 要らない）
  for (const id of ["label-adjust", "label-first", "label-sheet", "label-start"]) {
    const el = $(id);
    const box = el && (el.closest(".label-field") || el);
    if (box) box.hidden = view !== "sheet";
  }
  // FAX 用は いつも 品ごと（作る順）・仕込みの表は 出さない（見本が すぐ 見えるように）
  for (const id of ["label-order", "label-prep"]) { const el = $(id); if (el) el.hidden = view === "fax"; }
}

// 📠 FAX 用（カード334）：見本（iframe）に 食札FAX.js の ページを 書く。印刷は この 見本だけ
function showFax() {
  const box = $("label-fax");
  const frame = $("label-fax-frame");
  if (!box || !frame || typeof LabelFax === "undefined") return null;
  box.hidden = view !== "fax";
  if (view !== "fax") return null;
  // カード399（役の通し 5回目 B6）：事務室の「🖨 FAX を 印刷」と 同じ 紙（1枚め＝FAX の 頭＋注文表・2枚めから 食札・最後に 控え）。
  // 前は 食札だけで「1／1枚」に なり、事務室の「1／2枚」と ちがった
  const doc399 = LabelFax.faxDocument ? LabelFax.faxDocument(labelDate) : null;
  const pages = doc399 ? doc399.pages : LabelFax.pagesHtml(labelDate).pages;
  const html = doc399 ? doc399.html : LabelFax.page(labelDate);
  frame.printHtml = html; // 試験で 読む（jsdom は 部品の中の iframe に ページを 作らない）
  const doc = frame.contentDocument;
  if (doc) { doc.open(); doc.write(html); doc.close(); }
  return { pages };
}

startInput.addEventListener("input", render);
wireSeg("label-order", sortBy, (v) => { sortBy = v; render(); });
wireSeg("label-view", view, (v) => { view = v; render(); });

// 印刷：いま見せている方（シール／手書き用の一覧）。シールのときは 仕込みの表を出さない（1面目が ずれないように）
const prep = $("label-prep");
let testing = false; // 🧪 試しの1枚（1ページ目だけ・わく線つき）を 印刷している間
$("label-print").addEventListener("click", () => {
  if (view === "fax") { // 📠 FAX 用は 見本だけを 印刷する（カード334）
    const frame = $("label-fax-frame");
    try { frame.contentWindow.focus(); frame.contentWindow.print(); return; } catch (e) { /* 下の window.print へ */ }
  }
  window.print();
});
const testBtn = $("label-test-print");
if (testBtn) testBtn.addEventListener("click", () => {
  testing = true;
  pagesBox.classList.add("is-test");
  pagesBox.hidden = false;
  const list = $("label-list");
  if (list) list.hidden = true;
  window.print();
});
window.addEventListener("beforeprint", () => { if (prep) prep.hidden = testing || view === "sheet"; });
window.addEventListener("afterprint", () => {
  if (prep) prep.hidden = false;
  if (testing) { testing = false; pagesBox.classList.remove("is-test"); render(); }
});

render();
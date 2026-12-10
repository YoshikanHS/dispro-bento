// 📠 食札を「FAX で送れる形」に（カード334・11/25 13時 弁当屋さんの責任者の方・生徒・先生の 立ち話）
// 弁当屋さんは 食札を FAX で受け取り、その紙を 切って 貼る。→ ふつうの A4（白い紙）に 切り取り線つきで 札を 並べる
// ・FAX で つぶれないように：黒ぬりは 使わない（白地に 太い 黒わく）・細い線や うすい灰色を 使わない・字は 太く 大きく
// ・札と札の 間に 点線の 切り取り線と ✂。いちばん上に「食札 11/25（水）〇枚中〇枚め」
// ・食札の画面（📠 FAX 用）と 事務室の「📄 印刷する表」（注文表と つづけて 印刷）の 両方で 使う
//   → 外に 出す 名前は LabelFax だけ（ほかの ファイルの 名前と ぶつからないように）
// ・札の 中身は 食札.js（タックシール）と 同じ 決まり：取り消しと パンは 入れない・お弁当1つに 1枚・先生は「職」と「月末に請求」・
//   人は クラス・出席番号（名前は 出さない）・何回目（306 の round）・ポイント引き（314 の pointDiscount・その注文の 1枚目だけ）
// 前提：A4 縦・余白 12mm（事務室の 注文表と 同じ）。1ページ 3列×6行＝18枚（1枚 約62×43mm）。並べ方は 品ごと（作る順）
const LabelFax = (() => {
  const COLS = 3;
  const ROWS = 6;
  const PER = COLS * ROWS;
  const TRAY_SIZE = 20;
  const TRAY_MARK = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳";
  const SIZE_NAME = { small: "小盛り", normal: "普通", large: "大盛り" };
  const WEEK = ["日", "月", "火", "水", "木", "金", "土"];
  const esc = (s) => String(s === undefined || s === null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" })[c]);
  const yenOf = (n) => Number(n || 0).toLocaleString("ja-JP") + "円";
  const tray = (no) => { const n = Math.floor((Number(no) - 1) / TRAY_SIZE); return TRAY_MARK[n] || "(" + (n + 1) + ")"; };
  function who(o) {
    // カード373（11/27 役の通し B8）：先生の 札は「先生」だけ（前は 名前の 1文字めを 出していて、食札の 名前が オフでも 名前が 出た）。
    // 名前は「🏷 食札に 名前」が オンの ときだけ 1回（下の name）
    if (o.buyer === "staff") return "先生";
    let cls = String(o.personClass || "").trim();
    let num = String(o.personNumber || "").trim();
    if (!cls || !num) {
      const parts = String(o.person || "").split(/\s+/);
      if (!cls) cls = parts.find((p) => /組$/.test(p)) || "";
      if (!num) num = (parts.find((p) => /^\d+番$/.test(p)) || "").replace(/番$/, "");
    }
    // カード342：事務室の 人の 注文は クラス・番号が 無い（または クラスに「事務」）→「事務室」と 出す（上の行が 空に ならない）
    if (/事務/.test(cls || o.person || "") || (!cls && !num)) return "事務室";
    return [cls, num ? num + "番" : ""].filter(Boolean).join(" ");
  }
  function dayText(date) {
    const [y, m, d] = date.split("-").map(Number);
    return m + "/" + d + "（" + WEEK[new Date(y, m - 1, d).getDay()] + "）";
  }

  // その日の 札（品ごと＝作る順。同じ品の中は 量・番号の順）
  function labels(date) {
    const menu = {};
    OrderData.getMenu().forEach((m, i) => (menu[m.id] = { code: m.code, order: i }));
    const list = [];
    // カード337：承認された 200円引きは データの getPointDiscounts（{ 注文の id: 円 }）から（食札.js と 同じ。o.pointDiscount は だれも 入れない）
    const discounts = OrderData.getPointDiscounts ? OrderData.getPointDiscounts() : {};
    const showNames = !!(OrderData.getLabelNames && OrderData.getLabelNames()); // カード360
    for (const o of OrderData.getOrdersByDate(date)) {
      if (o.status === OrderData.STATUS.canceled) continue;
      if (o.shop && o.shop !== "bento") continue;
      let first = true;
      for (const line of o.items) {
        for (let k = 0; k < line.qty; k++) {
          const staff = o.buyer === "staff";
          list.push({
            no: Number(o.no) || 0,
            tray: staff ? "職" : tray(o.no),
            code: (menu[line.id] && menu[line.id].code) || line.name || line.id,
            sizeKey: SIZE_NAME[line.size] ? line.size : "",
            price: Number(line.price) || 0,
            staff: staff,
            date: o.date,
            who: who(o),
            // カード360：事務室で「食札に 名前」を オンに したときだけ（FAX で 学校の 外に 出るので はじめは 出さない）
            name: showNames ? String(o.personName || "").trim() : "",
            round: Number(o.round) >= 1 ? Number(o.round) + "回目" : "",
            discount: first ? Math.max(0, Number(o.pointDiscount) || discounts[o.id] || 0) : 0,
            order: menu[line.id] ? menu[line.id].order : 9999,
            sizeOrder: ["small", "normal", "large"].indexOf(line.size),
          });
          first = false;
        }
      }
    }
    return list.sort((a, b) => a.order - b.order || a.sizeOrder - b.sizeOrder || a.no - b.no);
  }

  // 札 1枚（白地に 太い 黒わく。黒ぬりは 使わない）
  function cell(l) {
    if (!l) return "<div class=\"fx-cell is-empty\"></div>";
    const size = l.sizeKey ? "<span class=\"fx-size fx-" + l.sizeKey + "\">" + SIZE_NAME[l.sizeKey] + "</span>" : "";
    const price = l.staff ? "月末に請求" : yenOf(Math.max(0, l.price - l.discount));
    const pt = l.discount && !l.staff ? "<span class=\"fx-pt\">ポイント−" + yenOf(l.discount) + "</span>" : "";
    const [, mm, dd] = String(l.date).split("-").map(Number);
    return "<div class=\"fx-cell\"><div class=\"fx-label\">" +
      // カード360：名前（オンの とき）は クラス・番号の となりに 小さく（行は 足さない＝札の 高さは かわらない）
      "<div class=\"fx-head\"><span class=\"fx-who\">" + esc(l.who) + (l.name ? " <span class=\"fx-name\">" + esc(l.name) + "</span>" : "") + "</span>" + (l.round ? "<span class=\"fx-round\">" + esc(l.round) + "</span>" : "") + "</div>" +
      "<div class=\"fx-mid\"><span class=\"fx-no\"><small>No.</small>" + esc(l.no) + "</span><span class=\"fx-tray\">" + esc(l.tray) + "</span></div>" +
      "<div class=\"fx-bottom\"><span class=\"fx-code\">" + esc(l.code) + "</span>" + size + "</div>" +
      // いちばん下：払う金額（ポイント引きの あと）・ポイント引き・日付（曜日は ページの 上に ある）
      "<div class=\"fx-foot\"><span class=\"fx-price\">" + price + "</span>" + pt + "<span class=\"fx-date\">" + mm + "/" + dd + "</span></div>" +
      "</div></div>";
  }

  // A4 の ページ（1ページ 18枚）。opts.head（333 の FAX の頭）を わたすと 1枚めの いちばん上に 入れる（その ページは 5行＝15枚）
  // カード342：ページの 数え方は FAX ぜんぶで「2／4枚」の 形（opts.pageStart＝この 食札の 1枚めが 何枚めか・opts.pageTotal＝FAX ぜんぶの 枚数）
  const FIRST_WITH_HEAD = COLS * (ROWS - 1);
  function pageCount(date, withHead) {
    const n = labels(date).length;
    const first = withHead ? FIRST_WITH_HEAD : PER;
    return n <= first ? 1 : 1 + Math.ceil((n - first) / PER);
  }
  function pagesHtml(date, opts) {
    const o = opts || {};
    const list = labels(date);
    const first = o.head ? FIRST_WITH_HEAD : PER;
    const pages = list.length <= first ? 1 : 1 + Math.ceil((list.length - first) / PER);
    const start = Number(o.pageStart) || 1;
    const total = Number(o.pageTotal) || start - 1 + pages;
    let html = "";
    for (let p = 0; p < pages; p++) {
      const from = p === 0 ? 0 : first + (p - 1) * PER;
      const size = p === 0 ? first : PER;
      const part = list.slice(from, from + size);
      while (part.length < size) part.push(null);
      html += "<section class=\"fx-page\">" + (p === 0 && o.head ? "<div class=\"fx-fax-head\">" + o.head + "</div>" : "") +
        "<p class=\"fx-title\"><b>食札　" + esc(dayText(date)) + "</b>　<b class=\"fx-count\">" + (start + p) + "／" + total + "枚</b>（食札 " + list.length + "枚）" +
        "<span class=\"fx-hint\">✂ 点線で 切って 貼る</span></p>" +
        (list.length ? "<div class=\"fx-grid\">" + part.map(cell).join("") + "</div>" : "<p class=\"fx-none\">この日の お弁当の 注文は ありません</p>") +
        "</section>";
    }
    return { html, count: list.length, pages };
  }

  // 白黒の FAX で つぶれない 見た目（線は 0.5mm 以上・灰色は 使わない・黒ぬりは 使わない）
  const css =
    ".fx-page{position:relative;box-sizing:border-box;height:272mm;margin:0;break-after:page;page-break-after:always;color:#000;background:#fff;font-family:'BIZ UDPGothic','Yu Gothic UI','Meiryo',sans-serif;}" +
    ".fx-page:last-child{break-after:auto;page-break-after:auto;}" +
    ".fx-fax-head{margin:0 0 2mm;}" +
    ".fx-title{display:flex;align-items:baseline;gap:3mm;margin:0 0 2mm;font-size:13pt;white-space:nowrap;}.fx-title b{font-size:16pt;}.fx-count{padding:0 2mm;border:0.6mm solid #000;}.fx-hint{margin-left:auto;font-size:11pt;font-weight:bold;}" +
    ".fx-grid{display:grid;grid-template-columns:repeat(" + COLS + ",1fr);grid-auto-rows:43mm;border-top:0.5mm dashed #000;border-left:0.5mm dashed #000;}" +
    ".fx-cell{position:relative;box-sizing:border-box;padding:2mm;border-right:0.5mm dashed #000;border-bottom:0.5mm dashed #000;}" +
    ".fx-cell::before{content:'✂';position:absolute;top:-3.2mm;left:-1.6mm;font-size:9pt;line-height:1;background:#fff;}" +
    ".fx-cell.is-empty::before{content:none;}" +
    ".fx-label{box-sizing:border-box;height:100%;display:flex;flex-direction:column;gap:.6mm;padding:1.2mm 2.2mm;border:0.9mm solid #000;border-radius:2mm;overflow:hidden;}" +
    ".fx-head{display:flex;justify-content:space-between;align-items:center;font-size:11pt;font-weight:bold;white-space:nowrap;}" +
    ".fx-who{overflow:hidden;text-overflow:ellipsis;}.fx-name{font-size:10pt;}" + // カード360：名前が 長いときは …で 切る
    ".fx-round{padding:0 1.2mm;border:0.5mm solid #000;border-radius:1mm;}" +
    ".fx-mid{display:flex;align-items:center;justify-content:space-between;border-bottom:0.8mm solid #000;padding-bottom:.4mm;}" +
    ".fx-no{font-size:30pt;font-weight:900;line-height:1;}.fx-no small{font-size:11pt;margin-right:1mm;vertical-align:.9em;}" +
    ".fx-tray{font-size:20pt;font-weight:900;line-height:1;}" +
    ".fx-bottom{display:flex;align-items:center;gap:2mm;flex-wrap:wrap;}" +
    ".fx-code{font-size:20pt;font-weight:900;line-height:1.1;}" +
    ".fx-size{padding:0 1.6mm;font-size:12pt;font-weight:bold;line-height:1.3;border-radius:99mm;white-space:nowrap;}" +
    ".fx-size.fx-large{border:1.2mm solid #000;font-weight:900;}" + // 大盛り：いちばん 太い わく（黒ぬりの かわり）
    ".fx-size.fx-small{border:0.5mm solid #000;}" +                  // 小盛り：ふつうの わく
    ".fx-size.fx-normal{border:0.5mm dashed #000;font-weight:normal;}" + // 普通：点線の わく
    ".fx-pt{padding:0 1mm;font-size:9.5pt;font-weight:900;border:0.7mm solid #000;border-radius:1mm;white-space:nowrap;}" +
    ".fx-foot{display:flex;align-items:center;gap:1.5mm;margin-top:auto;font-size:11pt;font-weight:bold;white-space:nowrap;}.fx-date{margin-left:auto;}" +
    ".fx-none{font-size:16pt;}";

  // 1つの 印刷用ページ（食札の画面の 見本・印刷）
  function page(date, opts) {
    const p = pagesHtml(date, opts);
    return "<!doctype html><html lang=\"ja\"><head><meta charset=\"utf-8\"><title>食札（FAX 用）</title><style>@page{size:A4 portrait;margin:12mm;}body{margin:0;background:#fff;}@media screen and (max-width:719px){body{width:718px;zoom:.47;}}" + css + "</style></head><body>" + p.html + "</body></html>";
  }

  // ---- 📠 FAX の 頭（カード333・⚙️プログラム）：あて先・送り元・送った 時刻・「1／2枚」----
  // あて先・送り元の 名前と 番号は 事務室の画面（📄 印刷する表 の「📠 FAX の 頭」）で 入れて、その 端末に おぼえる（設定 fax-head）
  // ※ コード・GitHub には 本物の 名前・FAX 番号を 書かない（入って いなければ「（事務室の画面で 入れてください）」）
  // 事務室の 注文表（いちばん上）と、食札の画面の FAX 用（1枚めの いちばん上）の 両方で 使う。字は 白黒・太く
  function faxHeadInfo() {
    try { return JSON.parse((typeof OrderData !== "undefined" && OrderData.getSetting && OrderData.getSetting("fax-head")) || "{}") || {}; } catch (e) { return {}; }
  }
  // withCopy（カード356）：最後に 注文表の 控え（事務室用）が つく ときは「送るのは 1〜〇枚め だけ」と 書く（行は 足さない＝1枚めの 高さを かえない）
  function faxHead(page, totalPages, now, withCopy) {
    const s = faxHeadInfo();
    const d = now || new Date();
    const at = (d.getMonth() + 1) + "月" + d.getDate() + "日（" + WEEK[d.getDay()] + "） " + d.getHours() + ":" + String(d.getMinutes()).padStart(2, "0");
    const none = "（事務室の画面で 入れてください）";
    const cell = "border:2px solid #000;padding:1.5mm 2.5mm;font-size:13pt;text-align:left;vertical-align:middle;";
    const th = cell + "width:22mm;font-weight:900;white-space:nowrap;";
    return "<table class=\"fax-head\" style=\"width:100%;border-collapse:collapse;margin:0 0 4mm;color:#000;\">" +
      "<tr><th colspan=\"2\" style=\"" + cell + "font-size:18pt;font-weight:900;\">FAX 送信票</th><td style=\"" + cell + "width:30mm;text-align:center;font-size:18pt;font-weight:900;white-space:nowrap;\">" + page + "／" + totalPages + "枚</td></tr>" +
      "<tr><th style=\"" + th + "\">あて先</th><td colspan=\"2\" style=\"" + cell + "font-weight:bold;\">" + esc(s.to || none) + (s.to ? " 御中" : "") + (s.toFax ? "　FAX " + esc(s.toFax) : "") + "</td></tr>" +
      "<tr><th style=\"" + th + "\">送り元</th><td colspan=\"2\" style=\"" + cell + "\">" + esc(s.from || none) + (s.fromTel ? "　TEL・FAX " + esc(s.fromTel) : "") + "</td></tr>" +
      "<tr><th style=\"" + th + "\">送った 時刻</th><td colspan=\"2\" style=\"" + cell + "\">" + at +
      (withCopy ? "<span class=\"fax-send-only\" style=\"margin-left:4mm;font-size:11pt;font-weight:bold;\">※ 送るのは 1〜" + totalPages + "枚め（注文表と 食札）だけ。最後の 控えは 送らない</span>" : "") + "</td></tr></table>";
  }

  // 注文表の 控え（カード356）の いちばん上：FAX では 送らない・事務室で 持っておく（白黒で 太く）
  function copyHead() {
    return "<p class=\"fx-copy-head\" style=\"margin:0 0 3mm;padding:1.5mm 3mm;border:0.8mm solid #000;font-size:13pt;font-weight:900;color:#000;\">控え（事務室で 持っておく・FAX では 送らない）</p>";
  }

  // ---- 📠 弁当屋さんへ 送る FAX の 紙 ぜんぶ（カード399・役の通し 5回目 B6）----
  // 前は 事務室（注文表＋食札＋控え・「1／2枚」）と 食札の画面（食札だけ・「1／1枚」）で 紙が ちがった。
  // → どちらの 画面も この faxDocument を 使う（同じ 中身・同じ 枚数）。1枚め＝FAX の 頭＋注文表、2枚めから 食札、最後に 注文表の 控え（送らない）
  // 注文表：品ごと（メニュー表の 順・注文の ある品だけ・パンは 入れない）。いつも ぜんぶの 分（カード339：注文表の 合計 ＝ 食札の 枚数）
  function orderSheet(date, fax) {
    const D = typeof OrderData !== "undefined" ? OrderData : null;
    const live = D ? D.getOrdersByDate(date).filter((o) => o.status !== D.STATUS.canceled && o.shop !== "pan") : [];
    const by = {};
    for (const o of live) for (const l of o.items) {
      const c = by[l.id] || (by[l.id] = { name: l.name, small: 0, normal: 0, large: 0 });
      const s = l.size === "small" || l.size === "large" ? l.size : "normal";
      c[s] += Number(l.qty) || 0;
    }
    const menu = D ? D.getMenu().filter((m) => m.shop === "bento") : [];
    const ids = menu.map((m) => m.id).filter((id) => by[id]).concat(Object.keys(by).filter((id) => !menu.some((m) => m.id === id)));
    const t = { small: 0, normal: 0, large: 0 };
    let body = "";
    for (const id of ids) {
      const c = by[id];
      const m = menu.find((x) => x.id === id);
      const sum = c.small + c.normal + c.large;
      for (const s of ["small", "normal", "large"]) t[s] += c[s];
      body += "<tr><td class=\"item\">" + esc((m && m.code ? m.code + " " : "") + c.name) + "</td><td class=\"num\">" + (c.small || "") + "</td><td class=\"num\">" + (c.normal || "") + "</td><td class=\"num\">" + (c.large || "") + "</td><td class=\"num sum\">" + sum + "</td></tr>";
    }
    const all = t.small + t.normal + t.large;
    // A4 1枚に 入るように、品の 数で 字の 大きさを かえる（少ない 日は 20pt・33品 ぜんぶでも 1枚）
    const rows = ids.length + (fax ? 6 : 0); // カード333：FAX の 頭が ある ときは その 分（約 6行）も 数える
    const fit = rows <= 16 ? "" : rows <= 22 ? " fit1" : rows <= 28 ? " fit2" : rows <= 34 ? " fit3" : " fit4";
    const html = "<table class=\"big" + fit + "\"><thead><tr><th>品</th><th>小盛り</th><th>普通</th><th>大盛り</th><th>合計</th></tr></thead><tbody>" +
      (body || "<tr><td colspan=\"5\" class=\"none\">注文は ありません</td></tr>") +
      "</tbody><tfoot><tr><th>合計</th><td class=\"num\">" + t.small + "</td><td class=\"num\">" + t.normal + "</td><td class=\"num\">" + t.large + "</td><td class=\"num sum\">" + all + "</td></tr></tfoot></table>";
    return { title: "注文表", html, total: all };
  }
  // 印刷する 表の 見た目（白黒・A4 縦・大きい字）。事務室の 受付表・キャンセル表 も 同じ
  const sheetCss = "@page{size:A4 portrait;margin:12mm;}body{margin:0;font-family:'BIZ UDPGothic','Yu Gothic UI','Meiryo',sans-serif;color:#000;background:#fff;font-size:14pt;}" +
    "h1{margin:0 0 4mm;font-size:22pt;}h1 small{font-size:14pt;font-weight:normal;margin-left:4mm;}h2{margin:5mm 0 2mm;font-size:16pt;border-bottom:2px solid #000;}" +
    "table{width:100%;border-collapse:collapse;}th,td{border:1px solid #000;padding:1.5mm 2mm;text-align:left;vertical-align:top;}thead th{border-bottom:2px solid #000;}" +
    ".num,.yen,.no{text-align:right;white-space:nowrap;}table.big{font-size:20pt;}table.big td.item{font-weight:bold;}table.big .num{text-align:center;min-width:22mm;}table.big .sum{font-weight:900;}" +
    "table.big.fit1{font-size:16pt;}table.big.fit2{font-size:13pt;}table.big.fit2 th,table.big.fit2 td{padding:1mm 2mm;}table.big.fit3{font-size:11.5pt;}table.big.fit3 th,table.big.fit3 td{padding:.6mm 2mm;line-height:1.25;}table.big.fit4{font-size:10pt;}table.big.fit4 th,table.big.fit4 td{padding:.3mm 2mm;line-height:1.2;}" +
    "tfoot th,tfoot td{border-top:3px double #000;font-weight:900;}.total{margin:3mm 0 0;font-size:16pt;font-weight:bold;text-align:right;}" +
    // 画面の 見本（iframe）が A4 より せまい とき（iPhone）は、A4 の はばの まま 小さく 見せる（印刷は そのまま・カード342）
    "@media screen and (max-width:719px){body{width:718px;zoom:.47;}}";
  function longDay(date) {
    const [y, m, d] = date.split("-").map(Number);
    return y + "年" + m + "月" + d + "日（" + WEEK[new Date(y, m - 1, d).getDay()] + "）";
  }
  // FAX の 紙 ぜんぶ（html）と、送る 枚数（pages・控えは 入れない）、注文表の 合計（total）
  function faxDocument(date, now) {
    const sheet = orderSheet(date, true);
    const labelPages = pageCount(date, false);
    const pages = 1 + labelPages;
    const lab = pagesHtml(date, { pageStart: 2, pageTotal: pages });
    const h1 = "<h1>" + sheet.title + "<small>" + longDay(date) + "・生徒・先生・事務室</small></h1>";
    const html = "<!doctype html><html lang=\"ja\"><head><meta charset=\"utf-8\"><title>" + sheet.title + "</title><style>" + sheetCss + css + "</style></head><body>" +
      "<div style=\"break-after:page;page-break-after:always;\">" + faxHead(1, pages, now, true) + h1 + sheet.html + "</div>" + lab.html +
      // カード356：食札を 切ると 注文表が のこらないので、最後に 注文表の 控え（事務室用・FAX では 送らない）を もう1枚。新しい ページから
      "<div class=\"fx-copy\" style=\"break-before:page;page-break-before:always;\">" + copyHead() + h1 + sheet.html + "</div></body></html>";
    return { html, pages, total: sheet.total, count: lab.count };
  }

  return { labels, pagesHtml, pageCount, css, page, PER, faxHead, faxHeadInfo, copyHead, orderSheet, sheetCss, faxDocument };
})();

// 💴 先生の請求（封筒用）の動き（カード137・見た目は 🎨デザイン 127番の 請求.html）
// ・月：?month=2026-11（事務室の「月末の請求」の ✉ 封筒用の明細 から渡す）＞ 今の月。月（bill-month）を変えると作りなおす
// ・先生の注文（buyer: "staff"・取り消しをのぞく）を、先生ごとに 1枚（bill-slip）。明細は 品ごとに 日付・記号・金額
//   記号が無い品（メニュー表に code が無い）は 品の名前
// ・形（bill-layout）：one＝A4 に1人分（1つの bill-page に全員・1人ずつ改ページ）／four＝A4 に4人分（4人ずつ bill-page）
// ・🖨 印刷する（bill-print）
// ※ 項目の名前は仮。生徒の話し合いで決まったら直す
(() => {
  const pages = document.getElementById("bill-pages");
  const monthInput = document.getElementById("bill-month");
  if (!pages || !monthInput) return;
  const WEEK_YEN = (n) => Number(n || 0).toLocaleString("ja-JP");

  const p = new URLSearchParams(location.search).get("month");
  const now = new Date();
  monthInput.value = /^\d{4}-\d{2}$/.test(p || "") ? p : now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0");
  let layout = pages.dataset.layout || "four";

  // 先生ごとの明細
  function slipsOf(month) {
    const menu = {};
    for (const m of OrderData.getMenu()) menu[m.id] = m;
    const by = {};
    for (const o of OrderData.getOrders()) {
      if (o.buyer !== "staff" || o.status === OrderData.STATUS.canceled) continue;
      if (!o.date || o.date.slice(0, 7) !== month) continue;
      const who = o.personName || o.person || "（名前なし）";
      const s = by[who] || (by[who] = { name: who, count: 0, total: 0, lines: [] });
      s.count += 1;
      s.total += Number(o.totalPrice) || 0;
      for (const l of o.items) {
        const code = (menu[l.id] && menu[l.id].code) || l.name;
        for (let k = 0; k < l.qty; k++) s.lines.push({ date: o.date, code: code, yen: Number(l.price) || 0 });
      }
    }
    return Object.values(by).sort((a, b) => a.name.localeCompare(b.name, "ja"));
  }

  function slipEl(s, month, i) {
    const art = document.createElement("article");
    art.className = "bill-slip";
    art.id = "bill-slip-" + (i + 1);
    const [y, m] = month.split("-").map(Number);
    art.innerHTML =
      '<header class="bs-head"><span class="bs-month"></span><span class="bs-name"></span></header>' +
      '<table class="bs-table"><thead><tr><th>日付</th><th>記号</th><th>金額</th></tr></thead><tbody></tbody></table>' +
      '<p class="bs-total"><span class="bs-total-label"></span><span class="bs-total-yen"></span></p>' +
      '<div class="bs-receipt"><span class="bs-check" aria-hidden="true"></span><span>受け取り</span><span class="bs-line">月　　日</span><span class="bs-line bs-sign">印</span></div>';
    art.querySelector(".bs-month").textContent = y + "年 " + m + "月分";
    art.querySelector(".bs-name").textContent = s.name;
    const body = art.querySelector("tbody");
    for (const l of s.lines) {
      const tr = document.createElement("tr");
      const [, mm, dd] = l.date.split("-").map(Number);
      [["bs-date", mm + "/" + dd], ["bs-code", l.code], ["bs-yen", WEEK_YEN(l.yen) + "円"]].forEach(([c, v]) => {
        const td = document.createElement("td");
        td.className = c;
        td.textContent = v;
        tr.appendChild(td);
      });
      body.appendChild(tr);
    }
    art.querySelector(".bs-total-label").textContent = "合計（" + s.count + "回）";
    const yen = art.querySelector(".bs-total-yen");
    yen.textContent = WEEK_YEN(s.total);
    const small = document.createElement("small");
    small.textContent = "円";
    yen.appendChild(small);
    return art;
  }

  function render() {
    const month = monthInput.value;
    const slips = slipsOf(month);
    pages.dataset.layout = layout;
    pages.innerHTML = "";
    const per = layout === "one" ? Math.max(1, slips.length) : 4;
    for (let i = 0; i < slips.length; i += per) {
      const page = document.createElement("section");
      page.className = "bill-page";
      slips.slice(i, i + per).forEach((s, k) => page.appendChild(slipEl(s, month, i + k)));
      pages.appendChild(page);
    }
    if (slips.length === 0) {
      const empty = document.createElement("p");
      empty.className = "bill-empty";
      empty.id = "bill-empty";
      empty.textContent = "この月の先生の注文は ありません";
      pages.appendChild(empty);
    }
    const sub = document.querySelector(".bill-sub");
    if (sub) sub.textContent = slips.length + "人・合計 " + WEEK_YEN(slips.reduce((a, s) => a + s.total, 0)) + "円";
  }

  monthInput.addEventListener("change", render);
  const seg = document.getElementById("bill-layout");
  if (seg) {
    const mark = () => seg.querySelectorAll("button[data-value]").forEach((b) => b.setAttribute("aria-checked", b.dataset.value === layout ? "true" : "false"));
    seg.querySelectorAll("button[data-value]").forEach((b) => b.addEventListener("click", () => { layout = b.dataset.value; mark(); render(); }));
    mark();
  }
  const print = document.getElementById("bill-print");
  if (print) print.addEventListener("click", () => window.print());
  render();
})();

// カレンダーと折れ線グラフ（カード90）。事務室の画面・弁当屋さんの画面の「📅 カレンダー」のタブで使う
// ・1か月のカレンダー（cal-grid）：日のマス cal-day-YYYY-MM-DD に、その日の注文（取り消しをのぞく）の個数（cal-count）と金額（cal-yen）を小さく出す
//   日を押すと、その日を「選んだ日」にする（事務室は品ごと・人ごとの表、弁当屋さんは作る数・受け取り が その日に変わる）
//   前後の月（cal-prev／cal-next）・月の名前（cal-month）
// ・折れ線グラフ（sales-chart）：その月の日ごとの売り上げ（受け取り済の金額）を、svg を JavaScript で作って描く（ライブラリは使わない）
// 前提：グラフの点は、その月で注文がある日だけ（土日・注文の無い日は とばす）。たては その日の受け取り済の金額（まだ受け取っていなければ 0円）
// 前提：灰色の「行事」は、事務室で入れた行事の日（data.js の getEvents）
// 使い方：画面の動き（事務室.js・弁当屋さん.js）が OrderCalendar.init({ getDate, setDate }) を呼ぶ。選んだ日が変わったら OrderCalendar.refresh()

const OrderCalendar = (() => {
  const WEEK_NAMES = ["日", "月", "火", "水", "木", "金", "土"];
  let getDate = () => "";
  let setDate = () => {};
  let year = 0;
  let month = 0; // 1〜12

  const key = (y, m, d) => y + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0");
  const todayKey = () => {
    const n = new Date();
    return key(n.getFullYear(), n.getMonth() + 1, n.getDate());
  };
  const yen = (n) => n.toLocaleString("ja-JP");
  // 先生の分を売り上げに入れるか（カード151）。11/19 夜の決定⑦（カード200）で はじめは 入れない（スイッチ.js が無い画面・本物の部品でも）
  // 入れないときは、売り上げ（グラフ）だけ 生徒の分にして、カレンダーの下に「先生の分（月末に請求）〇円」（cal-staff）を出す
  // カード225（Mac 添削 ③）：カレンダーの 個数・金額は 作る数なので 先生の分も 数える。先生の分は 請求と同じ（取り消し以外）
  const staffInSales = () => typeof Switches !== "undefined" && Switches.on("STAFF_IN_SALES", false);

  // その月の日ごとの 注文の個数・金額・売り上げ（受け取り済の金額）
  function statsOf(y, m) {
    const prefix = y + "-" + String(m).padStart(2, "0") + "-";
    const by = {};
    const staffIn = staffInSales();
    staffMonth = { count: 0, price: 0 };
    for (const o of OrderData.getOrders()) {
      if (!String(o.date).startsWith(prefix) || o.status === OrderData.STATUS.canceled) continue;
      const staffOut = !staffIn && o.buyer === "staff";
      if (staffOut) {
        // 先生の分は 別にも数える（月末に請求する分・取り消しはのぞく）
        staffMonth.count += o.totalCount || o.items.reduce((sum, l) => sum + l.qty, 0);
        staffMonth.price += o.totalPrice;
      }
      const s = by[o.date] || (by[o.date] = { count: 0, price: 0, sales: 0 });
      s.count += o.totalCount || o.items.reduce((sum, l) => sum + l.qty, 0);
      s.price += o.totalPrice;
      // 先生の分（buyer: "staff"）は、スイッチで「売り上げに入れない」にしたときは 足さない（カード151）
      if (o.status === OrderData.STATUS.received && !staffOut) s.sales += o.totalPrice; // 売り上げは 先生の分を 入れない
    }
    return by;
  }

  let staffMonth = { count: 0, price: 0 }; // 先生の分（スイッチで 入れないとき・statsOf で数える）

  // カレンダーの下の「先生の分（月末に請求）」。場所が無ければ カレンダーの下に いちばん少しの形で作る（見た目は 🎨デザイン にお願い）
  function drawStaff() {
    const grid = document.getElementById("cal-grid");
    if (!grid) return;
    let el = document.getElementById("cal-staff");
    const show = !staffInSales();
    if (!el) {
      if (!show) return;
      el = document.createElement("p");
      el.className = "sales-staff cal-staff";
      el.id = "cal-staff";
      grid.after(el);
    }
    el.hidden = !show;
    if (show) el.textContent = "🏫 先生の分（月末に請求）　" + month + "月 " + staffMonth.count + "個・" + yen(staffMonth.price) + "円（売り上げの グラフには 入れていない）";
  }

  // カレンダーを作りなおす
  function drawCalendar(stats) {
    const grid = document.getElementById("cal-grid");
    if (!grid) return;
    const title = document.getElementById("cal-month");
    if (title) title.textContent = year + "年 " + month + "月";
    const selected = getDate();
    const today = todayKey();
    const events = OrderData.getEvents ? OrderData.getEvents() : {};
    const days = new Date(year, month, 0).getDate();
    grid.innerHTML = "";
    for (let d = 1; d <= days; d++) {
      const k = key(year, month, d);
      const dow = new Date(year, month - 1, d).getDay();
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cal-day";
      btn.id = "cal-day-" + k;
      if (d === 1) btn.style.gridColumnStart = dow + 1; // 1日の曜日の列から並べる
      if (dow === 0) btn.classList.add("is-sun");
      if (dow === 6) btn.classList.add("is-sat");
      if (k === today) btn.classList.add("is-today");
      if (k > today) btn.classList.add("is-future");
      if (k in events) btn.classList.add("is-event");
      const on = k === selected;
      btn.classList.toggle("is-selected", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      const s = stats[k];
      const span = (cls, text) => {
        const el = document.createElement("span");
        el.className = cls;
        el.textContent = text;
        return el;
      };
      btn.appendChild(span("cal-date", d));
      if (s) btn.append(span("cal-count", s.count + "個"), span("cal-yen", yen(s.price) + "円"));
      else if (k in events) btn.appendChild(span("cal-note", "行事"));
      btn.setAttribute("aria-label", month + "月" + d + "日（" + WEEK_NAMES[dow] + "）" + (s ? " " + s.count + "個 " + yen(s.price) + "円" : ""));
      btn.addEventListener("click", () => {
        setDate(k);
        refresh();
      });
      grid.appendChild(btn);
    }
  }

  // 折れ線グラフ（svg）を作りなおす
  function drawChart(stats) {
    const box = document.getElementById("sales-chart");
    if (!box) return;
    const title = document.getElementById("sales-chart-title");
    if (title) title.textContent = "📈 売り上げの折れ線グラフ（" + month + "月）";
    const days = Object.keys(stats).sort();
    const NS = "http://www.w3.org/2000/svg";
    const el = (name, attrs, text) => {
      const e = document.createElementNS(NS, name);
      for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v);
      if (text !== undefined) e.textContent = text;
      return e;
    };
    const svg = el("svg", { viewBox: "0 0 1000 270", role: "img" });
    const L = 80, R = 960, T = 40, B = 220; // 描く場所（左・右・上・下）
    if (days.length === 0) {
      svg.setAttribute("aria-label", month + "月の売り上げは、まだありません");
      svg.appendChild(el("text", { x: 500, y: 140, "text-anchor": "middle", class: "chart-empty" }, "この月の注文は、まだありません"));
      box.innerHTML = "";
      box.appendChild(svg);
      return;
    }
    // たての いちばん上：いちばん多い売り上げを 1,000円 きざみで切り上げ（0円だけでも 1,000円）
    const max = Math.max(1000, Math.ceil(Math.max(...days.map((k) => stats[k].sales)) / 1000) * 1000);
    const y = (v) => B - (v / max) * (B - T);
    const x = (i) => (days.length === 1 ? (L + R) / 2 : L + (i * (R - L)) / (days.length - 1));
    // 目もりの線と、たての数
    const grid = el("g", { class: "chart-grid" });
    const axis = el("g", { class: "chart-axis" });
    for (const v of [max, (max * 2) / 3, max / 3, 0]) {
      grid.appendChild(el("line", { x1: L, y1: y(v), x2: R, y2: y(v) }));
      axis.appendChild(el("text", { x: L - 10, y: y(v) + 5, "text-anchor": "end" }, yen(Math.round(v)) + "円"));
    }
    svg.append(grid, axis);
    // 線と点
    const pts = days.map((k, i) => x(i) + "," + y(stats[k].sales));
    if (days.length > 1) svg.appendChild(el("polyline", { class: "chart-line", points: pts.join(" ") }));
    const dots = el("g", { class: "chart-dots" });
    const labels = el("g", { class: "chart-axis" });
    days.forEach((k, i) => {
      const d = Number(k.slice(8));
      const c = el("circle", { cx: x(i), cy: y(stats[k].sales), r: 6 });
      c.appendChild(el("title", {}, month + "月" + d + "日 " + yen(stats[k].sales) + "円"));
      dots.appendChild(c);
      labels.appendChild(el("text", { x: x(i), y: 252, "text-anchor": "middle" }, d));
    });
    svg.append(dots, labels);
    // 読み上げ用の説明（いちばん多い日）
    const best = days.reduce((a, b) => (stats[b].sales > stats[a].sales ? b : a));
    svg.setAttribute("aria-label", month + "月の日ごとの売り上げ（受け取り済）。いちばん多いのは" + Number(best.slice(8)) + "日の" + yen(stats[best].sales) + "円");
    box.innerHTML = "";
    box.appendChild(svg);
  }

  function refresh() {
    if (!year) return;
    const stats = statsOf(year, month);
    drawCalendar(stats);
    drawChart(stats);
    drawStaff();
  }

  // 選んだ日の月を出す（選んだ日が ほかの月に動いたら、その月にする）
  function follow() {
    const k = getDate();
    if (!k) return;
    const [y, m] = k.split("-").map(Number);
    if (y !== year || m !== month) {
      year = y;
      month = m;
    }
    refresh();
  }

  function step(diff) {
    const d = new Date(year, month - 1 + diff, 1);
    year = d.getFullYear();
    month = d.getMonth() + 1;
    refresh();
  }

  function init(opts) {
    getDate = opts.getDate;
    setDate = opts.setDate;
    const prev = document.getElementById("cal-prev");
    const next = document.getElementById("cal-next");
    if (prev) prev.addEventListener("click", () => step(-1));
    if (next) next.addEventListener("click", () => step(+1));
    follow();
    window.addEventListener("storage", refresh); // ほかのタブで注文が増えたら
  }

  return { init, refresh: follow };
})();

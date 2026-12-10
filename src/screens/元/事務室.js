// 事務室の画面の動き（事務室.html・事務室_案B.html の両方で使う）
// 注文は data.js（OrderData）から読む。状態を変えるときは、状態の行を1行足すだけ（注文は書きかえない）。
// ※ カード82から「支払済にする」は出さない（お金は受け取るときに弁当屋さんへ払う。受け取り済は弁当屋さんの画面で）
// ・品ごとの数：選んだ日の注文を、品ごとに 注文の数・そのうち支払済・合計金額 にまとめる（取り消しは入れない）
// ・注文の一覧：選んだ日の注文を、注文した順に No.1, No.2 … と並べ、状態の札を付ける
// ※ 状態の名前・「支払済」に数える状態は仮。生徒の話し合いで決まったら直す

// 「支払済」に数える状態（受け取り済も、もう払ってある）
const PAID_STATUSES = [OrderData.STATUS.paid, OrderData.STATUS.received];

const dateInput = document.getElementById("office-date");

// 日付を "2026-11-18" の形にする
function officeKey(d) {
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return d.getFullYear() + "-" + mm + "-" + dd;
}

// 金額を「1,350円」の形にする
function yen(n) {
  return n.toLocaleString("ja-JP") + "円";
}

// 選んだ日の注文（注文した順）
function ordersOf(date) {
  return OrderData.getOrdersByDate(date) // その日の分だけを頼む（カード108）
    .sort((a, b) => String(a.orderedAt).localeCompare(String(b.orderedAt)));
}

// 品ごとの数を出す（カード75：弁当屋さんの表と同じ列）
// 品・小盛り・普通・大盛り（td.size。0 と「—」は is-zero。量を選べない品は 小盛り・大盛りが「—」）・合計（td.num）・未払い（td.unpaid）・金額
// 売り切れの品（弁当屋さんが止めた品・その日の上限に達した品）は tr に is-soldout と「売り切れ」の札（soldout-tag）
// 前提：量の書いていない前の注文・量を選べない品は「普通」に数える／未払い ＝ まだ支払済・受け取り済になっていない数
const SUMMARY_SIZES = ["small", "normal", "large"];
function summaryHasSizes(m) {
  return !m || (m.category !== "side" && m.shop !== "pan");
}

function showSummary(orders) {
  const body = document.getElementById("summary-body");
  if (!body) return;
  const date = dateInput.value;
  // 品ごとにまとめる（並び順はメニュー表の順。メニュー表に無い品は、そのあと）
  const menu = OrderData.getMenu();
  const menuById = {};
  for (const m of menu) menuById[m.id] = m;
  const menuOrder = menu.map((m) => m.id);
  const rows = {};
  for (const o of orders) {
    if (o.status === OrderData.STATUS.canceled) continue; // 取り消しは数に入れない
    const paid = PAID_STATUSES.includes(o.status);
    for (const line of o.items) {
      const r = rows[line.id] || (rows[line.id] = { name: line.name, small: 0, normal: 0, large: 0, count: 0, paid: 0, price: 0 });
      const size = SUMMARY_SIZES.includes(line.size) ? line.size : "normal";
      r[size] += line.qty;
      r.count += line.qty;
      if (paid) r.paid += line.qty;
      r.price += line.price * line.qty; // 注文した時の値段で数える
    }
  }
  const ids = Object.keys(rows).sort((a, b) => {
    const ia = menuOrder.indexOf(a) === -1 ? 999 : menuOrder.indexOf(a);
    const ib = menuOrder.indexOf(b) === -1 ? 999 : menuOrder.indexOf(b);
    return ia - ib;
  });

  // 売り切れ：弁当屋さんが止めた品（カード60）・その日の上限（事務室で入れた数、無ければメニュー表の数）に達した品（カード69）
  const stops = OrderData.getStops ? OrderData.getStops(date) : {};
  const limits = OrderData.getLimits ? OrderData.getLimits(date) : {};
  const isSoldout = (id, count) => {
    if (stops[id]) return true;
    const m = menuById[id];
    const limit = id in limits ? limits[id] : m && m.dailyLimit ? Number(m.dailyLimit) : null;
    return limit !== null && count >= limit;
  };

  body.innerHTML = "";
  const total = { small: 0, normal: 0, large: 0, count: 0, paid: 0, price: 0 };
  const td = (text, cls) => {
    const el = document.createElement("td");
    el.textContent = text;
    if (cls) el.className = cls;
    return el;
  };
  for (const id of ids) {
    const r = rows[id];
    const dash = !summaryHasSizes(menuById[id]);
    const tr = document.createElement("tr");
    tr.dataset.item = id;
    tr.dataset.unpaid = r.count - r.paid; // まだ払っていない数（0 でなければ、うすいオレンジの行）
    const soldout = isSoldout(id, r.count);
    tr.classList.toggle("is-soldout", soldout);
    const name = td(r.name);
    if (soldout) {
      const tag = document.createElement("span");
      tag.className = "soldout-tag";
      tag.textContent = "売り切れ";
      name.appendChild(tag);
    }
    tr.appendChild(name);
    for (const s of SUMMARY_SIZES) {
      const isDash = dash && s !== "normal";
      tr.appendChild(td(isDash ? "—" : r[s], "size" + (isDash || r[s] === 0 ? " is-zero" : "")));
      total[s] += r[s];
    }
    tr.append(td(r.count, "num"), td(r.count - r.paid, "unpaid"), td(yen(r.price)));
    body.appendChild(tr);
    total.count += r.count;
    total.paid += r.paid;
    total.price += r.price;
  }
  if (ids.length === 0) {
    const tr = document.createElement("tr");
    const empty = td("この日の注文は、まだありません");
    empty.colSpan = 7;
    tr.appendChild(empty);
    body.appendChild(tr);
  }
  const set = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
  set("summary-total-small", total.small);
  set("summary-total-normal", total.normal);
  set("summary-total-large", total.large);
  set("summary-total-count", total.count);
  set("summary-total-unpaid", total.count - total.paid);
  set("summary-total-paid", total.paid); // 前の形の表（そのうち支払済）のときだけ
  set("summary-total-price", yen(total.price));
}

// カード384：その日の 受け取りの 時刻（PICKUP_DEADLINE・13:00）を すぎたか
function pickupPassed() {
  const [h, m] = (typeof PICKUP_DEADLINE === "undefined" ? "13:00" : PICKUP_DEADLINE).split(":").map(Number);
  const t = new Date();
  return t.getHours() * 60 + t.getMinutes() >= h * 60 + m;
}
// 注文の品を「からあげ弁当[大盛り]×1、うどん×1」の形で出す（大盛り・小盛りは小さな札 size-label。普通・量なしは付けない）
function itemsSpan(lines) {
  const s = document.createElement("span");
  s.className = "order-items";
  lines.forEach((l, i) => {
    if (i > 0) s.append("、");
    s.append(l.name);
    if (l.size && l.size !== "normal" && OrderData.SIZE_NAMES[l.size]) {
      const label = document.createElement("span");
      label.className = "size-label";
      label.dataset.size = l.size;
      label.textContent = OrderData.SIZE_NAMES[l.size];
      s.append(label);
    }
    s.append("×" + l.qty);
  });
  return s;
}

// 注文の一覧を出す
function showOrderList(orders) {
  const list = document.getElementById("order-list");
  if (!list) return;
  list.innerHTML = "";
  if (orders.length === 0) {
    const li = document.createElement("li");
    li.textContent = "この日の注文は、まだありません";
    list.appendChild(li);
    return;
  }
  // カード384：人ごとの「来なかった」回数（この 30日・把握 用）。事務室が 番号で 入れた 分も 入る（数えが オフでも 注文は 止めない）
  const noshowN = {};
  {
    const days = typeof NOSHOW_DAYS !== "undefined" ? NOSHOW_DAYS : 30;
    const t = new Date();
    const from = officeKey(new Date(t.getFullYear(), t.getMonth(), t.getDate() - (days - 1)));
    const seenDay = {}; // カード387：回数は「日」で 数える（同じ日・同じ No の 2つの 注文は 1回）
    for (const x of OrderData.getOrders()) {
      if (x.status !== OrderData.STATUS.noshow || !x.person || x.date < from) continue;
      const k = OrderData.personKey ? OrderData.personKey(x.person) : x.person;
      if (seenDay[k + "|" + x.date]) continue;
      seenDay[k + "|" + x.date] = true;
      noshowN[k] = (noshowN[k] || 0) + 1;
    }
  }
  // カード387：同じ 日・同じ No（377 で 同じ人の 注文は 同じ No）は 1つの まとまり。ボタンは まとまりの はじめの 行に 1つだけ
  const groupKey = (x) => x.date + "|" + x.no;
  const sameGroup = (x) => orders.filter((y) => groupKey(y) === groupKey(x));
  const firstOf = (x, test) => { const g = sameGroup(x).filter(test); return g.length ? g[0].id : ""; };
  const isLive = (y) => y.status === OrderData.STATUS.unpaid || y.status === OrderData.STATUS.paid;
  const isNoShow = (y) => y.status === OrderData.STATUS.noshow;
  const noshowOf = (person) => (person ? noshowN[OrderData.personKey ? OrderData.personKey(person) : person] || 0 : 0);
  const discounts391 = OrderData.getPointDiscounts ? OrderData.getPointDiscounts() : {}; // カード391（B9）
  // カード395（A1）：事務室が「✓ 来て 受け取っていた」で 直した 受け取り済（いちばん 新しい 状態の 行が 事務室の 受け取り済）。まちがえたとき 来なかった に もどせる
  const lastBy395 = {};
  if (OrderData.getDayLog) for (const d of [...new Set(orders.map((x) => x.date))]) for (const r of OrderData.getDayLog(d)) lastBy395[r.orderId] = r;
  const isFixed = (y) => y.status === OrderData.STATUS.received && !!lastBy395[y.id] && lastBy395[y.id].status === OrderData.STATUS.received && lastBy395[y.id].by === "事務室";
  orders.forEach((o) => {
    // No. は 注文したときに保存した番号（カード138）を使う。生徒の控え・弁当屋さんと同じになる（カード142：前は並びの何番目かで数えていた）
    const no = o.no;
    const li = document.createElement("li");
    li.dataset.status = o.status;
    li.dataset.order = no;
    const span = (cls, text) => {
      const s = document.createElement("span");
      s.className = cls;
      s.textContent = text;
      return s;
    };
    li.append(
      span("order-no", "No." + no),
      // 注文した人（ログインのしかたが決まるまでは、注文に名前が無いので「（名前なし）」）
      // 事務室が代わりに注文した分は「（事務室が入力）」を付ける（カード92）
      span("order-person", (o.person || "（名前なし）") + (o.enteredBy === "事務室" ? "（事務室が入力）" : "") + (noshowOf(o.person) ? "（🚫 来なかった " + noshowOf(o.person) + "回・30日）" : "")),
      itemsSpan(o.items),
      // カード391（B9）：200円引き（承認済み）の 人は 引いた 金額（受付表と 同じ「払う 金額」）
      span("order-price", discounts391[o.id] ? yen(Math.max(0, o.totalPrice - discounts391[o.id])) + "（−" + yen(discounts391[o.id]) + "）" : yen(o.totalPrice)),
      span("history-status", o.status)
    );
    // 「支払済にする」は出さない（カード82）：お金は 受け取るときに弁当屋さんへ払うため、
    // 事務室では払ったかをさわらない。受け取りは 弁当屋さんの画面の「受け取り」で「受け取り済」にする
    // （ならびをそろえるため、ボタンのあった場所は空けておく）
    // 「来なかった」（13:00 を過ぎた・カード97）の注文は、まちがいなら「受け取り済」に直せる（「直した」記録が残る）
    if (o.status === OrderData.STATUS.noshow) {
      const fix = document.createElement("button");
      fix.type = "button";
      fix.className = "office-noshow-fix";
      fix.id = "office-noshow-fix-" + no;
      fix.textContent = "✓ 来て 受け取っていた（受け取り済に）"; // カード391（B4）：となりの「もどす」との ちがいを 字で
      fix.title = "来て お弁当を 受け取っていた とき（受け取り済に なり ポイントも つく）";
      fix.addEventListener("click", () => {
        // カード395（A1）：同じ No の 来なかった を ぜんぶ 受け取り済に（来なかった の 数えも 消える）
        for (const y of sameGroup(o).filter(isNoShow)) OrderData.addStatus(y.id, OrderData.STATUS.received, { fix: true, by: "事務室" });
        showAll();
      });
      if (firstOf(o, isNoShow) === o.id) li.appendChild(fix); // カード395：同じ No は ボタン 1つ（id も 1つ）
      // カード384：事務室が まちがえて 入れた「来なかった」を もどす（受け取る 前＝未払い に。「直した」記録が 残る）
      const undo = document.createElement("button");
      undo.type = "button";
      undo.className = "office-noshow-undo";
      undo.id = "office-noshow-undo-" + o.id;
      undo.textContent = "↩ 入れまちがい（まだ 受け取っていない に もどす）"; // カード391（B4）
      undo.title = "来なかった を まちがえて 入れた とき（未払いに もどす・ポイントは つかない）";
      undo.style.cssText = "min-height:44px;margin-left:8px;padding:0 12px;font:inherit;font-size:var(--fs-s, 16px);font-weight:bold;border:2px solid #555;border-radius:22px;background:#fff;color:#333;cursor:pointer;white-space:nowrap;";
      undo.addEventListener("click", () => {
        // カード387：同じ No の 来なかった を ぜんぶ もどす
        for (const y of sameGroup(o).filter(isNoShow)) OrderData.addStatus(y.id, OrderData.STATUS.unpaid, { fix: true, by: "事務室" });
        showAll();
      });
      if (firstOf(o, isNoShow) === o.id) li.appendChild(undo); // 同じ No は 1つだけ（カード387）
    // カード384（11/27 16:3x 決定「受け取り済は だれも 押さない・来なかった 人は 把握したい → 弁当屋さんの 紙を 見て 事務室が 入れる」）：
    // その日の まだ 受け取って いない 注文に「🚫 来なかった」（その日の 受け取りの 時刻〔13:00〕の あとで・前の日も）。数え（自動・止める）は オフの まま
    } else if ((o.status === OrderData.STATUS.unpaid || o.status === OrderData.STATUS.paid) && o.person && o.buyer !== "staff" && (o.date < officeKey(new Date()) || (o.date === officeKey(new Date()) && pickupPassed())) && firstOf(o, isLive) === o.id) {
      const mark = document.createElement("button");
      mark.type = "button";
      mark.className = "office-noshow-mark";
      mark.id = "office-noshow-mark-" + o.id;
      mark.textContent = "🚫 来なかった";
      mark.style.cssText = "min-height:44px;margin-left:8px;padding:0 12px;font:inherit;font-size:var(--fs-s, 16px);font-weight:bold;border:2px solid #8a1c12;border-radius:22px;background:#fff;color:#8a1c12;cursor:pointer;white-space:nowrap;";
      mark.addEventListener("click", () => {
        // カード387：同じ No（同じ 人・同じ 日）の まだ 受け取って いない 注文を ぜんぶ 来なかった に（回数は 1日 1回）
        for (const y of sameGroup(o).filter(isLive)) OrderData.addStatus(y.id, OrderData.STATUS.noshow, { by: "事務室" });
        showAll();
      });
      li.appendChild(mark);
    // カード395（A1）：事務室が 直した 受け取り済は「来なかった」に もどせる（まちがえて 押したとき）
    } else if (isFixed(o)) {
      if (firstOf(o, isFixed) === o.id) {
        const back = document.createElement("button");
        back.type = "button";
        back.className = "office-fix-undo";
        back.id = "office-fix-undo-" + no;
        back.textContent = "↩ まちがえた（来なかった に もどす）";
        back.title = "「✓ 来て 受け取っていた」を まちがえて 押した とき（来なかった に もどる・ポイントも もどる）";
        back.style.cssText = "min-height:44px;margin-left:8px;padding:0 12px;font:inherit;font-size:var(--fs-s, 16px);font-weight:bold;border:2px solid #555;border-radius:22px;background:#fff;color:#333;cursor:pointer;white-space:nowrap;";
        back.addEventListener("click", () => {
          for (const y of sameGroup(o).filter(isFixed)) OrderData.addStatus(y.id, OrderData.STATUS.noshow, { by: "事務室" });
          showAll();
        });
        li.appendChild(back);
      } else {
        li.appendChild(span("office-paid-space", ""));
      }
    // カード347（11/25 16時40分 先生の決定）：事務室は お金も 受け取りも あつかわない → 「受け取り済にする」「受け取り前にもどす」は 出さない（受け取りは 弁当屋さん）
    } else {
      li.appendChild(span("office-paid-space", ""));
    }
    // カード347：事務室は「取り消す」を 出さない（取り消しは 生徒が 自分で・10:45 まで）。ならびを そろえる 空きだけ
    li.appendChild(span("office-cancel-space", ""));
    // 🎫 受け取りの画面（カード341）：今日の まだ 受け取って いない 注文だけ（iPad を 忘れた 生徒の 代わりに 事務室の 画面で 見せる）
    if (o.date === officeKey(new Date()) && o.person && (o.status === OrderData.STATUS.unpaid || o.status === OrderData.STATUS.paid)) {
      const pk = document.createElement("button");
      pk.type = "button";
      pk.className = "office-pickup";
      pk.id = "office-pickup-" + no;
      pk.textContent = "🎫 受け取りの画面";
      pk.style.cssText = "min-height:44px;margin-left:8px;padding:0 12px;font:inherit;font-size:var(--fs-s, 16px);font-weight:bold;border:2px solid #1b5e20;border-radius:22px;background:#fff;color:#1b5e20;cursor:pointer;white-space:nowrap;";
      pk.addEventListener("click", () => openOfficePickup(o.id, o.person));
      li.appendChild(pk);
    }
    // 🎉 特典を使った（カード243）は 出さない（カード371・11/27 役の通し A4：押すと 20ポイント 消えるのに 200円引きが 付かなかった）。
    // 200円引きは 生徒の「🎁 交換する」→ 上の「✅ 承認する」の 道だけ（受付表・食札・CSV に 同じ 200円引きが 付く）
    list.appendChild(li);
  });
}

// 選んだ日の表と一覧を、出しなおす
// ---- 💴 売り上げ（カード239・11/23 先生「売り上げの確認などが できる画面」）----
// 今日（上で選んだ日）／今月（その日の月）を 切りかえる。数え方は 弁当屋さんの画面と 同じ：
//   売り上げ＝生徒の 受け取り済の注文（先生の分は 入れない・カード200）／先生の分＝取り消し以外（月末の請求と同じ・カード225）
// 品ごと：売り上げの注文の 品ごとの 個数と金額を 多い順の 横棒に（いちばん多い品を 100%）
// 請求済み／まだ：その月の 先生ごと（月末の請求と同じ まとまり）。「請求した」は 月末の請求のタブで 押す
let salesRange = "day";
function showSales() {
  const bars = document.getElementById("sales-bars");
  if (!bars || !dateInput) return;
  const date = dateInput.value;
  const month = date.slice(0, 7);
  const inRange = (o) => (salesRange === "day" ? o.date === date : String(o.date).slice(0, 7) === month);
  const staffIn = typeof Switches !== "undefined" && Switches.on("STAFF_IN_SALES", false); // 弁当屋さんと同じ（はじめは 入れない）
  const menu = {};
  const order = {};
  OrderData.getMenu().forEach((m, i) => { menu[m.id] = m; order[m.id] = i; });
  const byItem = {};
  let yenSum = 0;
  let countSum = 0;
  const staff = { count: 0, yen: 0 };
  for (const o of OrderData.getOrders()) {
    if (!inRange(o) || o.status === OrderData.STATUS.canceled) continue;
    if (!staffIn && o.buyer === "staff") {
      staff.count += o.items.reduce((n, l) => n + l.qty, 0);
      staff.yen += Number(o.totalPrice) || 0;
      continue;
    }
    if (o.status !== OrderData.STATUS.received) continue;
    yenSum += Number(o.totalPrice) || 0;
    for (const l of o.items) {
      const g = byItem[l.id] || (byItem[l.id] = { id: l.id, name: (menu[l.id] && menu[l.id].name) || l.name, code: (menu[l.id] && menu[l.id].code) || "", count: 0, yen: 0 });
      g.count += l.qty;
      g.yen += (Number(l.price) || 0) * l.qty;
      countSum += l.qty;
    }
  }
  const [, m, d] = date.split("-").map(Number);
  const thisMonth = officeKey(new Date()).slice(0, 7);
  const isToday = date === officeKey(new Date());
  const rangeName = salesRange === "day" ? (isToday ? "今日" : m + "月" + d + "日") : (month === thisMonth ? "今月（" + m + "月）" : m + "月");
  for (const b of document.querySelectorAll("#sales-range .sales-range-btn")) {
    b.setAttribute("aria-pressed", b.dataset.range === salesRange ? "true" : "false");
    if (b.dataset.range === "day") b.textContent = isToday ? "今日" : m + "/" + d;
    if (b.dataset.range === "month") b.textContent = month === thisMonth ? "今月" : m + "月";
  }
  const label = document.getElementById("sales-total-label");
  if (label) label.textContent = rangeName + "の 売り上げ";
  document.getElementById("sales-total-yen").textContent = yen(yenSum);
  document.getElementById("sales-total-count").textContent = String(countSum);
  const pos = (id) => (id in order ? order[id] : 999);
  const list = Object.values(byItem).sort((a, b) => b.count - a.count || b.yen - a.yen || pos(a.id) - pos(b.id));
  const max = list.length ? list[0].count : 1;
  bars.innerHTML = "";
  for (const g of list) {
    const li = document.createElement("li");
    li.className = "sales-bar";
    li.id = "sales-bar-" + g.id;
    const name = document.createElement("span");
    name.className = "sales-bar-name";
    name.textContent = (g.code ? g.code + " " : "") + g.name;
    const track = document.createElement("span");
    track.className = "sales-bar-track";
    const fill = document.createElement("span");
    fill.className = "sales-bar-fill";
    fill.style.setProperty("--w", Math.max(4, Math.round((g.count / max) * 100)) + "%");
    track.appendChild(fill);
    const num = document.createElement("span");
    num.className = "sales-bar-num";
    num.textContent = g.count + "個・" + yen(g.yen);
    li.append(name, track, num);
    bars.appendChild(li);
  }
  const empty = document.getElementById("sales-empty");
  if (empty) empty.hidden = list.length > 0;
  const staffEl = document.getElementById("sales-staff");
  if (staffEl) {
    staffEl.hidden = staffIn;
    staffEl.textContent = "🏫 先生の分（月末に請求）" + rangeName + " " + staff.count + "個・" + yen(staff.yen);
  }
  // 請求済み／まだ（その月の 先生ごと）
  const billsEl = document.getElementById("sales-bills");
  if (billsEl) {
    const groups = billGroups(month);
    let doneN = 0;
    let doneYen = 0;
    let notN = 0;
    let notYen = 0;
    for (const g of groups) {
      if (billDone(g.person, month)) { doneN += 1; doneYen += g.total; } else { notN += 1; notYen += g.total; }
    }
    billsEl.textContent = groups.length === 0
      ? "🧾 " + m + "月の 先生の請求：まだ ありません"
      : "🧾 " + m + "月の 先生の請求：請求済み " + doneN + "人・" + yen(doneYen) + "／まだ " + notN + "人・" + yen(notYen) + "（「🧾 月末の請求」で「請求した」を押す）";
  }
}
for (const b of document.querySelectorAll("#sales-range .sales-range-btn")) {
  b.addEventListener("click", () => { salesRange = b.dataset.range; showSales(); });
}
{
  const salesTab = document.getElementById("tab-sales");
  if (salesTab) salesTab.addEventListener("click", showSales);
}

// カード298：今 見ている日を 部品に 教える（30秒ごと・「🔄 いま 読みなおす」で 今日と この日を 読みなおす）。日を かえたら すぐ 1回 読みなおす
function watchViewDate(date) {
  if (typeof OrderData.setViewDate !== "function" || OrderData.viewDate === date) return;
  const before = OrderData.viewDate;
  OrderData.setViewDate(date);
  if (before && typeof OrderData.refreshToday === "function") OrderData.refreshToday().catch(() => undefined);
}
// 代わりに注文で さいごに 足した 注文（カード323）。{ id, person, text }
let officeLastOrder = null;
// 足した 注文の 控えの番号を「代わりに注文」の 下に 大きく 出す（決まっていなければ「まもなく 決まります」）
function showOfficeOrderDone() {
  const msg = document.getElementById("office-order-message");
  if (!msg || !officeLastOrder) return;
  let box = document.getElementById("office-order-done");
  if (!box) {
    box = document.createElement("p");
    box.id = "office-order-done";
    box.className = "office-order-done";
    box.setAttribute("role", "status");
    box.style.cssText = "margin:12px 0 0;padding:12px 16px;border-radius:12px;background:#e6f4ea;color:#1e6b34;font-size:22px;font-weight:900;line-height:1.4;";
    msg.after(box);
  }
  const o = OrderData.getOrdersByPerson(officeLastOrder.person).find((x) => x.id === officeLastOrder.id);
  if (!o) { box.hidden = true; return; }
  box.hidden = false;
  const fixed = typeof o.no === "number" && o.no < 9000;
  if (o.status === OrderData.STATUS.canceled) {
    box.textContent = "⛔ " + (fixed ? "No." + o.no + "（" + officeLastOrder.person + "）" : officeLastOrder.person) + " " + officeLastOrder.text + " は 取り消されました";
    box.style.background = "#fde8e6";
    box.style.color = "#8a1c12";
    return;
  }
  box.style.background = "#e6f4ea";
  box.style.color = "#1e6b34";
  box.textContent = fixed
    ? "✅ No." + o.no + "（" + officeLastOrder.person + "）" + officeLastOrder.text
    : "✅ 入れました（" + officeLastOrder.person + "）" + officeLastOrder.text + "　No. は まもなく 決まります";
}
function showAll() {
  setTimeout(() => window.dispatchEvent(new Event("bento-refresh")), 0); // カード321：上の 確定の 帯（確定.js）も すぐ 出しなおす
  setTimeout(showOfficeOrderDone, 0); // カード323
  watchViewDate(dateInput.value); // カード298
  const orders = ordersOf(dateInput.value);
  showSummary(orders);
  showOrderList(orders);
  showLimits(orders);
  showNoShow();
  // 📅 カレンダーも、選んだ日に合わせる（カード90）
  if (typeof OrderCalendar !== "undefined") OrderCalendar.refresh();
  showOfficeStop();
  showPractice(); // カード352
  showSales(); // カード239
  showOfficeOrderItems(); // カード304
  showSwapRequests(document.getElementById("order-list"), "office-", "事務室"); // カード293
}

// ---- ⏸ 今日の注文を止める／再開する（カード63）----
// 上で選んだ日の受け付けを止める（data.js の setClosed に1行足す・足すだけ）。もう一度押すと再開（もう1行足す）
// 止めているあいだは is-stopped・aria-pressed="true"・「⏸ 止めています（押すと再開）」。見た目は 71番
// 前提：ボタンの文字の「今日」は、選んだ日が今日でないときは「11月24日」などにする
function showOfficeStop() {
  const btn = document.getElementById("office-stop");
  if (!btn || !dateInput) return;
  const date = dateInput.value;
  const closed = OrderData.getClosed(date);
  const [, m, d] = date.split("-").map(Number);
  const dayName = date === officeKey(new Date()) ? "今日" : m + "月" + d + "日";
  btn.classList.toggle("is-stopped", !!closed);
  btn.setAttribute("aria-pressed", closed ? "true" : "false");
  btn.textContent = closed ? "⏸ 止めています（押すと再開）" : "⏸ " + dayName + "の注文を止める";
  btn.title = closed && closed.by ? closed.by + "が止めました" : "";
}

// ---- 🧪 練習モード（カード351・352）----
// オン／オフ（office-practice）は 事務室だけが 押す。練習中に 入った 注文を 上の箱（practice-box）に 🧪 付きで 出す（カード363：本物の 一覧・数にも ふつうに 入る）
// 「ぜんぶ消す」は まちがえて押さないよう 2回押し（1回目で「もう一度 押すと 消します」・5秒で もどる）。確かめの窓は 出さない
let practiceClearArmed = 0;
function showPractice() {
  const on = !!(OrderData.getPractice && OrderData.getPractice());
  const btn = document.getElementById("office-practice");
  if (btn) {
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.textContent = on ? "🧪 練習モード：オン（押すと オフ）" : "🧪 練習モード：オフ（押すと オン）";
  }
  const band = document.getElementById("office-practice-band");
  if (band) band.hidden = !on;
  const box = document.getElementById("practice-box");
  const list = document.getElementById("practice-list");
  if (!box || !list || !dateInput) return;
  const orders = OrderData.getPracticeOrders ? OrderData.getPracticeOrders(dateInput.value) : [];
  box.hidden = !on && orders.length === 0;
  const count = document.getElementById("practice-count");
  // カード367：数は まだ 取り消して いない 練習の注文だけ（ぜんぶ消す の すぐ あとに 0 に なる）。取り消した 分は 下の 一覧に「取り消し」で のこる
  if (count) count.textContent = orders.filter((o) => o.status !== OrderData.STATUS.canceled).length + "件";
  const clear = document.getElementById("office-practice-clear");
  if (clear) clear.disabled = !orders.some((o) => o.status !== OrderData.STATUS.canceled); // 取り消す 物が 無ければ 押せない
  list.innerHTML = "";
  if (orders.length === 0) {
    const li = document.createElement("li");
    li.className = "practice-empty";
    li.textContent = "この日の 練習の注文は、まだありません";
    list.appendChild(li);
    return;
  }
  orders.forEach((o, i) => {
    const li = document.createElement("li");
    li.dataset.practice = "true";
    li.id = "practice-order-" + (i + 1);
    const span = (cls, text) => {
      const s = document.createElement("span");
      s.className = cls;
      s.textContent = text;
      return s;
    };
    const t = o.orderedAt ? new Date(o.orderedAt) : null;
    li.append(
      span("order-no practice-tag", "🧪 練習"),
      span("order-person", o.person || "（名前なし）"),
      itemsSpan(o.items),
      span("order-price", yen(o.totalPrice)),
      span("practice-time", t && !isNaN(t) ? t.getHours() + ":" + String(t.getMinutes()).padStart(2, "0") : ""),
      span("history-status", o.status) // カード363：取り消したかが 分かるように
    );
    list.appendChild(li);
  });
}
const officePractice = document.getElementById("office-practice");
if (officePractice) {
  officePractice.addEventListener("click", () => {
    if (OrderData.setPractice && OrderData.setPractice(!OrderData.getPractice(), "事務室")) showPractice();
  });
}
const officePracticeClear = document.getElementById("office-practice-clear");
function resetPracticeClear() {
  practiceClearArmed = 0;
  officePracticeClear.textContent = "🧪 練習の注文を ぜんぶ消す";
  officePracticeClear.classList.remove("is-armed");
}
if (officePracticeClear) {
  officePracticeClear.addEventListener("click", () => {
    if (Date.now() - practiceClearArmed > 5000) {
      const armed = (practiceClearArmed = Date.now());
      officePracticeClear.textContent = "もう一度 押すと 消します";
      officePracticeClear.classList.add("is-armed");
      setTimeout(() => { if (practiceClearArmed === armed) resetPracticeClear(); }, 5000);
      return;
    }
    resetPracticeClear();
    // カード363：「ぜんぶ消す」＝ 選んだ日の 練習中の 注文を 取り消しに する → 一覧・数・残りも 出しなおす
    if (OrderData.clearPractice && OrderData.clearPractice("事務室", dateInput.value)) showAll();
  });
}

const officeStop = document.getElementById("office-stop");
if (officeStop) {
  officeStop.addEventListener("click", () => {
    const date = dateInput.value;
    if (OrderData.setClosed(date, !OrderData.getClosed(date), "事務室")) showOfficeStop();
  });
}

// ---- 🚫 止まっている人（カード97）----
// 30日で3回「来なかった」人の一覧（noshow-list）と「解除する」（noshow-release-〇）、「直した」「解除した」の記録（noshow-log）
// 担任の先生への知らせは、今は ここに「担任に知らせる人」として出すだけ
// 前提：本当の知らせ方（メールや Teams など）は、学校の M365 につなぐときに決める
// 前提：一覧の場所が無い画面では、人ごとのタブ（無ければ注文の一覧）の下に最小限で作る（見た目は 🎨デザイン・カード98）
function noShowBox() {
  let box = document.getElementById("noshow-box");
  if (box) return box;
  const anchor = document.getElementById("order-list");
  if (!anchor) return null;
  box = document.createElement("section");
  box.className = "office-section noshow-box";
  box.id = "noshow-box";
  box.innerHTML =
    '<h2 id="noshow-title">🚫 止まっている人（担任に知らせる人）</h2>' +
    '<p class="limit-hint">30日で3回「来なかった」人は、注文が止まります。担任の先生に知らせてから「解除する」を押してね</p>' +
    '<ul class="noshow-list" id="noshow-list"></ul>' +
    '<h3>📝 直した・解除した記録</h3>' +
    '<ul class="noshow-log" id="noshow-log"></ul>';
  const section = anchor.closest("section");
  section.parentNode.insertBefore(box, section.nextSibling);
  return box;
}

function showNoShow() {
  if (!OrderData.getNoShowPeople || !noShowBox()) return;
  const list = document.getElementById("noshow-list");
  const people = OrderData.getNoShowPeople();
  list.innerHTML = "";
  if (people.length === 0) {
    const li = document.createElement("li");
    li.textContent = "止まっている人は いません";
    list.appendChild(li);
  }
  // 1人分は 🎨デザイン 98番の形（カード137）：li.noshow-row ＞ noshow-who・noshow-days（日ごとに span）・noshow-notify・noshow-actions ＞ 解除する
  people.forEach((p, i) => {
    const li = document.createElement("li");
    li.className = "noshow-row";
    li.id = "noshow-row-" + (i + 1);
    li.dataset.person = p.person;
    const who = document.createElement("span");
    who.className = "noshow-who";
    who.textContent = p.person;
    const dates = document.createElement("span");
    dates.className = "noshow-days";
    dates.setAttribute("aria-label", "来なかった日（" + p.count + "回）");
    for (const d of p.dates) {
      const s = document.createElement("span");
      s.textContent = Number(d.slice(5, 7)) + "/" + Number(d.slice(8));
      dates.appendChild(s);
    }
    const notify = document.createElement("span");
    notify.className = "noshow-notify";
    notify.textContent = "担任に知らせる";
    const actions = document.createElement("span");
    actions.className = "noshow-actions";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "noshow-release";
    btn.id = "noshow-release-" + (i + 1);
    btn.textContent = "解除する";
    btn.addEventListener("click", () => {
      if (OrderData.releasePerson(p.person, "事務室")) showAll();
    });
    actions.appendChild(btn);
    li.append(who, dates, notify, actions);
    list.appendChild(li);
  });
  const log = document.getElementById("noshow-log");
  log.innerHTML = "";
  const rows = OrderData.getNoShowLog();
  if (rows.length === 0) {
    const li = document.createElement("li");
    li.textContent = "まだ ありません";
    log.appendChild(li);
  }
  for (const r of rows.slice(0, 20)) {
    const at = new Date(r.at);
    const li = document.createElement("li");
    const time = document.createElement("span");
    time.className = "noshow-log-time"; // 🎨デザイン 98番の形（カード137）
    time.textContent = at.getMonth() + 1 + "/" + at.getDate() + " " + at.getHours() + ":" + String(at.getMinutes()).padStart(2, "0");
    li.append(time, r.person + "：" + (r.date ? Number(r.date.slice(5, 7)) + "/" + Number(r.date.slice(8)) + " の" : "") + r.what + (r.by ? "（" + r.by + "）" : ""));
    log.appendChild(li);
  }
}

// 開いたときに、受け取りの時刻（data.js の PICKUP_DEADLINE）を過ぎた注文を「来なかった」と数える（カード97）
if (OrderData.markNoShows) OrderData.markNoShows();

// ---- 📦 作れる数（カード237・前は「今日の上限」カード69）----
// 表と 保存は 作れる数.js（弁当屋さんの画面と 同じ）。事務室では「売り切れ」の列（243番）も 出す
// 上の日付（office-date）で 選んだ日の「この日だけ」を 入れる（先の日の分も 前もって 入れられる）
const officeLimits = typeof MakeLimits !== "undefined" && dateInput
  ? MakeLimits.mount(document.getElementById("make-limits"), { getDate: () => dateInput.value, withStop: true, onChange: () => showAll() })
  : { refresh() {} };
function showLimits() { officeLimits.refresh(); }

// 日付を1日ずらす（◀ ▶）
function stepDate(days) {
  const [y, m, d] = dateInput.value.split("-").map(Number);
  dateInput.value = officeKey(new Date(y, m - 1, d + days));
  showAll();
}

if (dateInput) {
  // はじめは、今日から先で注文が入っている いちばん近い日（無ければ今日）
  const todayKey = officeKey(new Date());
  const nextDates = OrderData.getOrders().map((o) => o.date).filter((d) => d >= todayKey).sort();
  dateInput.value = nextDates[0] || todayKey;
  dateInput.addEventListener("change", showAll);
  const prev = document.getElementById("office-date-prev");
  const next = document.getElementById("office-date-next");
  if (prev) prev.addEventListener("click", () => stepDate(-1));
  if (next) next.addEventListener("click", () => stepDate(+1));
  showAll();
  // ほかの画面（注文の画面）で注文が増えたら、出しなおす（同じブラウザの別のタブのとき）
  window.addEventListener("storage", showAll);
}

// ---- 見方のタブ（👤 人ごと／🍱 品ごと／⭐ みんなの感想）----
// タブ（tab-〇〇）を押すと、その中身（panel-〇〇）だけを出す。選んでいるタブに aria-selected="true"
// 「支払済にする」「取り消す」は人ごとの一覧から。どのタブを見ていても数は同じ注文から作るので、
// 人ごとで支払済にすると、品ごとの表の支払済の数も増えている
// タブの無いページ（案B など）では、何もしない
// 感想を出さないとき（REVIEWS が "off"・カード202 の続き・カード225 ⑫）：事務室の「⭐ みんなの感想」タブ・書き出しの「感想」も かくす（作ったものは 消さない）
// スイッチ.js が無い画面・本物の部品では はじめの値（off）
const officeReviewsOn = typeof Switches !== "undefined" && Switches.on("REVIEWS", "off");
if (!officeReviewsOn) {
  const t = document.getElementById("tab-review");
  if (t) { t.style.display = "none"; t.setAttribute("aria-selected", "false"); t.removeAttribute("role"); }
  const p = document.getElementById("panel-review");
  if (p) p.hidden = true;
  const ex = document.getElementById("export-kind-review");
  if (ex) { ex.checked = false; const l = ex.closest("label"); if (l) l.style.display = "none"; }
}
const officeTabs = [...document.querySelectorAll('.office-tabs [role="tab"]')];

function selectOfficeTab(tab) {
  for (const t of officeTabs) {
    const on = t === tab;
    t.setAttribute("aria-selected", on ? "true" : "false");
    t.tabIndex = on ? 0 : -1;
    const panel = document.getElementById(t.getAttribute("aria-controls"));
    if (panel) panel.hidden = !on;
  }
}

officeTabs.forEach((tab, i) => {
  tab.addEventListener("click", () => selectOfficeTab(tab));
  // キーボードの ← → でもタブを動かせる
  tab.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const next = officeTabs[(i + (e.key === "ArrowRight" ? 1 : -1) + officeTabs.length) % officeTabs.length];
    selectOfficeTab(next);
    next.focus();
  });
});
const firstTab = officeTabs.find((t) => t.getAttribute("aria-selected") === "true") || officeTabs[0];
if (firstTab) selectOfficeTab(firstTab);
// ---- ⭐ みんなの感想（品ごとの 星の平均・件数・ハッシュタグの数）----
// 感想は data.js（OrderData.getReviews）から。日付にかかわらず、今までの全部をまとめる
function showReviews() {
  const list = document.getElementById("review-summary");
  if (!list) return;
  const menuOrder = OrderData.getMenu().map((m) => m.id);
  const byItem = {};
  for (const r of OrderData.getReviews()) {
    const g = byItem[r.item] || (byItem[r.item] = { name: r.itemName || r.item, sum: 0, count: 0, tags: {} });
    g.sum += Number(r.stars) || 0;
    g.count += 1;
    for (const t of r.tags || []) g.tags[t] = (g.tags[t] || 0) + 1;
  }
  const ids = Object.keys(byItem).sort((a, b) => {
    const ia = menuOrder.indexOf(a) === -1 ? 999 : menuOrder.indexOf(a);
    const ib = menuOrder.indexOf(b) === -1 ? 999 : menuOrder.indexOf(b);
    return ia - ib;
  });
  list.innerHTML = "";
  if (ids.length === 0) {
    const li = document.createElement("li");
    li.textContent = "まだ感想はありません";
    list.appendChild(li);
    return;
  }
  for (const id of ids) {
    const g = byItem[id];
    const avg = g.sum / g.count;
    const li = document.createElement("li");
    li.className = "review-row";
    const name = document.createElement("span");
    name.className = "review-name";
    name.textContent = g.name;
    const score = document.createElement("span");
    score.className = "review-score";
    const bar = document.createElement("span");
    bar.className = "review-bar";
    bar.setAttribute("aria-hidden", "true");
    bar.style.setProperty("--avg", avg.toFixed(1));
    const avgEl = document.createElement("span");
    avgEl.className = "review-avg";
    avgEl.textContent = "★" + avg.toFixed(1);
    const count = document.createElement("span");
    count.className = "review-count";
    count.textContent = "（" + g.count + "件）";
    score.append(bar, avgEl, count);
    const tags = document.createElement("span");
    tags.className = "review-tags";
    // 多い順に並べる
    for (const [t, n] of Object.entries(g.tags).sort((a, b) => b[1] - a[1])) {
      const s = document.createElement("span");
      s.textContent = "#" + t + " " + n;
      tags.appendChild(s);
    }
    li.append(name, score, tags);
    list.appendChild(li);
  }
}
showReviews();
window.addEventListener("storage", showReviews);

// ---- 📅 行事の日（カード80）----
// 日付（event-date）と名前（event-name）を入れて「行事の日にする」（event-add）で data.js に1行足す（足すだけ）。
// えらんだ日がもう行事の日なら、ボタンは「もどす」になり、押すと「もどす」の行を足す
// 注文の画面では「今日は 注文できません（行事の日）」と出る（カード305：注文は 今日の分だけ）
// 前提：一覧（event-list）には、今日から先の行事の日だけを出す
const eventDate = document.getElementById("event-date");
const eventName = document.getElementById("event-name");
const eventAdd = document.getElementById("event-add");

function eventLabel(key) {
  const [y, m, d] = key.split("-").map(Number);
  const week = ["日", "月", "火", "水", "木", "金", "土"][new Date(y, m - 1, d).getDay()];
  return m + "/" + d + "（" + week + "）";
}

// ボタンの文字と、行事の日の一覧を出しなおす
function showEvents() {
  if (!eventDate || !eventAdd) return; // 行事の日の場所が無いページ
  const events = OrderData.getEvents();
  const on = eventDate.value && eventDate.value in events;
  eventAdd.textContent = on ? "行事の日をもどす" : "行事の日にする";
  if (on && eventName && !eventName.value) eventName.value = events[eventDate.value];
  const list = document.getElementById("event-list");
  if (!list) return;
  list.innerHTML = "";
  const todayKey = officeKey(new Date());
  const keys = Object.keys(events).filter((k) => k >= todayKey).sort();
  if (keys.length === 0) {
    const li = document.createElement("li");
    li.textContent = "これからの行事の日は、まだありません";
    list.appendChild(li);
  }
  for (const k of keys) {
    const li = document.createElement("li");
    li.textContent = eventLabel(k) + " " + events[k];
    list.appendChild(li);
  }
}

if (eventDate && eventAdd) {
  eventDate.value = dateInput ? dateInput.value : officeKey(new Date());
  eventDate.addEventListener("change", () => {
    if (eventName) eventName.value = "";
    showEvents();
  });
  eventAdd.addEventListener("click", () => {
    const msg = document.getElementById("event-message");
    const say = (text) => { if (msg) msg.textContent = text; };
    const key = eventDate.value;
    if (!key) return say("日付を選んでね");
    const on = !(key in OrderData.getEvents());
    const name = eventName ? eventName.value.trim() : "";
    if (!OrderData.setEvent(key, name || "行事", on)) return say("このブラウザでは保存できませんでした");
    say(eventLabel(key) + (on ? " を行事の日にしました" : " を行事の日からもどしました"));
    if (!on && eventName) eventName.value = "";
    showEvents();
  });
  showEvents();
  window.addEventListener("storage", showEvents);
}

// ---- 🧑‍💼 代わりに注文（カード92）----
// iPad を忘れた生徒の分を、事務室が入力する。上で選んだ日（office-date）の注文として data.js に足す（足すだけ）
// 注文した人（person）は「1年1組 3番」の形。だれが入力したか（enteredBy・仮）に「事務室」と残す
// カード238（11/23 先生 OK）：ふつうの注文と 同じ決まりで 確かめる（officeOrderProblem）
//   前の日・行事の日・止めた日・しめ切り（受け付けの前）・止まっている人・売り切れ（弁当屋さんが止めた／作れる数）・1日に ぜんぶの品で 3個まで（その人の分）
//   （カード92 では「事務室が決めて入れるので確かめない」だったのを やめた）
// 前提：量を選べない品（なかま が サイド・パン）は、量を付けない
// 前提：時刻と 3個は 注文の画面（app.js の ORDER_OPEN・ORDER_DEADLINE・MAX_PER_ITEM）と 同じ数（事務室の画面は app.js を読まないので ここにも書く）
const OFFICE_ORDER_OPEN = "08:00";
const OFFICE_ORDER_DEADLINE = "10:45";
const OFFICE_DAY_MAX = 3;
const officeOrderBtn = document.getElementById("office-order");
const officeItemSelect = document.getElementById("office-order-item");

// 代わりに注文できないわけ（できるなら ""）
function officeOrderProblem(date, m, qty, person) {
  const now = new Date();
  const today = officeKey(now);
  const [, mm, dd] = date.split("-").map(Number);
  const day = mm + "月" + dd + "日";
  const hhmm = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
  if (date < today) return day + "は もう過ぎた日です";
  if (date > today) return "注文は 今日の分だけです（" + day + "の分は その日の " + OFFICE_ORDER_OPEN.replace(/^0/, "") + "〜" + OFFICE_ORDER_DEADLINE + " に 入れてください）"; // カード305
  if (date in OrderData.getEvents()) return day + "は 行事の日なので 注文できません";
  if (OrderData.getClosed && OrderData.getClosed(date)) return day + "の注文は 止まっています";
  if (date === today && hhmm >= OFFICE_ORDER_DEADLINE) return "今日の分は " + OFFICE_ORDER_DEADLINE + " でしめ切りました";
  if (date === today && hhmm < OFFICE_ORDER_OPEN) return "今日の分は " + OFFICE_ORDER_OPEN.replace(/^0/, "") + " から注文できます";
  if (OrderData.isPersonStopped && OrderData.isPersonStopped(person)) return person + "は 注文が止まっています（下の「止まっている人」で 話を聞いてから 解除してください）";
  // ここから下は「こえて 入れる」こと が できる 決まり（カード304：事務室は 1回 確かめてから 入れられる）
  officeOrderProblem.soft = true;
  if (OrderData.getStops(date)[m.id]) return m.name + "は " + day + "は 売り切れです（弁当屋さんが止めています）";
  const limits = OrderData.getLimits(date);
  const limit = m.id in limits ? limits[m.id] : m.dailyLimit;
  if (limit !== null && limit !== undefined) {
    let ordered = 0;
    for (const o of OrderData.getOrdersByDate(date)) {
      if (o.status === OrderData.STATUS.canceled) continue;
      for (const line of o.items) if (line.id === m.id) ordered += line.qty;
    }
    if (ordered + qty > limit) return m.name + "は " + day + "は " + (limit - ordered <= 0 ? "売り切れです" : "あと " + (limit - ordered) + "個までです");
  }
  // まとめの上限（カード307：カレー3種で 合わせて6食 など）
  const g = officeGroupLeft(date, m);
  if (g.group && qty > g.left) return officeGroupName(g.group) + " は " + day + "は 合わせて " + (g.left <= 0 ? "売り切れです" : "あと " + g.left + "食までです");
  let mine = 0;
  for (const o of OrderData.getOrdersByPerson(person)) {
    if (o.date !== date || o.status === OrderData.STATUS.canceled) continue;
    for (const line of o.items) mine += line.qty;
  }
  if (mine + qty > OFFICE_DAY_MAX) return "1日に ぜんぶの品で " + OFFICE_DAY_MAX + "個までです（" + person + "は " + day + "は あと" + Math.max(0, OFFICE_DAY_MAX - mine) + "個）";
  return "";
}
// まとめの上限の のこり（カード307）。{ left, group }（まとめが 無ければ left は Infinity）
function officeGroupLeft(date, m) {
  let best = { left: Infinity, group: null };
  if (!OrderData.getGroupLimits) return best;
  for (const g of OrderData.getGroupLimits(date)) {
    if (g.limit === null || !g.ids.includes(m.id)) continue;
    let used = 0;
    for (const o of OrderData.getOrdersByDate(date)) {
      if (o.status === OrderData.STATUS.canceled) continue;
      for (const line of o.items) if (g.ids.includes(line.id)) used += line.qty;
    }
    const left = Math.max(0, g.limit - used);
    if (left < best.left) best = { left, group: g };
  }
  return best;
}
function officeGroupName(g) {
  return g.ids.map((id) => (OrderData.getMenu().find((x) => x.id === id) || { name: id }).name).join("・");
}
// 品の 残り（303番の「残り〇個」と 同じ 数：この日だけ が あれば それ・なければ いつもの数 − その日の注文）。上限なしは Infinity
function officeLeft(date, m) {
  if (OrderData.getStops(date)[m.id]) return 0;
  const groupLeft = officeGroupLeft(date, m).left; // カード307
  const limits = OrderData.getLimits(date);
  const limit = m.id in limits ? limits[m.id] : m.dailyLimit;
  if (limit === null || limit === undefined || limit === "") return groupLeft;
  let ordered = 0;
  for (const o of OrderData.getOrdersByDate(date)) {
    if (o.status === OrderData.STATUS.canceled) continue;
    for (const line of o.items) if (line.id === m.id) ordered += line.qty;
  }
  return Math.min(groupLeft, Math.max(0, Number(limit) - ordered));
}
// ② 選ぶ 一覧に「売り切れ」「残り〇個」を 出し、売り切れの品は 選べなく する（日を かえた とき・showAll のたび）
function showOfficeOrderItems() {
  const sel = document.getElementById("office-order-item");
  if (!sel || !dateInput) return;
  for (const opt of sel.options) {
    const m = OrderData.getMenu().find((x) => x.id === opt.value);
    if (!m) continue;
    const left = officeLeft(dateInput.value, m);
    opt.textContent = m.name + "（" + yen(m.price) + "）" + (left === 0 ? "・売り切れ" : left !== Infinity ? "・残り" + left + "個" : "");
    opt.disabled = left === 0;
  }
  if (sel.selectedOptions[0] && sel.selectedOptions[0].disabled) {
    const first = [...sel.options].find((o) => !o.disabled);
    if (first) sel.value = first.value;
  }
}

if (officeOrderBtn && officeItemSelect) {
  const menu = OrderData.getMenu();
  for (const m of menu) {
    const opt = document.createElement("option");
    opt.value = m.id;
    opt.textContent = m.name + "（" + yen(m.price) + "）";
    officeItemSelect.appendChild(opt);
  }
  const val = (id) => {
    const el = document.getElementById(id);
    return el ? el.value.trim() : "";
  };
  officeOrderBtn.addEventListener("click", () => {
    const msg = document.getElementById("office-order-message");
    // カード330：「足しました」の ときだけ 緑（できた色）。注意・まちがいは 赤（is-warn）
    const say = (text) => { if (msg) { msg.textContent = text; msg.classList.toggle("is-warn", !/足しました/.test(text)); } };
    const cls = val("office-order-class");
    const no = Number(val("office-order-no"));
    const qty = Number(val("office-order-qty"));
    const m = menu.find((x) => x.id === officeItemSelect.value);
    if (!cls) return say("クラスを入れてね（例：1年1組）");
    if (!Number.isInteger(no) || no < 1) return say("出席番号を入れてね");
    if (!m) return say("品を選んでね");
    if (!Number.isInteger(qty) || qty < 1) return say("個数を 1 以上で入れてね");
    const sized = m.category !== "side" && m.shop !== "pan";
    // カード309：大盛・小盛なし の品は 量を えらんでいても「普通」（作れる数.js・app.js と 同じ 決まり）
    const usualAll = OrderData.getUsualLimits ? OrderData.getUsualLimits() : {};
    let nosize = null;
    for (const k of Object.keys(usualAll || {})) if (k.indexOf("set:nosize:") === 0 && usualAll[k]) nosize = k.slice("set:nosize:".length).split(",");
    if (!nosize) nosize = menu.filter((x) => ["BB", "O", "EP"].includes(x.code)).map((x) => x.id);
    const size = sized ? (nosize.includes(m.id) ? "normal" : val("office-order-size") || "normal") : null;
    officeOrderProblem.soft = false;
    const problem = officeOrderProblem(dateInput.value, m, qty, cls + " " + no + "番");
    const force = document.getElementById("office-order-force");
    const key = [dateInput.value, cls, no, m.id, qty, size].join("|");
    if (problem && !(officeOrderProblem.soft && force && !force.hidden && force.dataset.key === key && officeForceOk)) {
      say("⚠ " + problem + (officeOrderProblem.soft ? "。上限を こえます。入れますか？" : ""));
      officeForceOk = false; // もう一度 確かめる（前の「こえて 入れる」は 使わない）
      // ④ こえて 入れる（事務室だけ・1回 確かめる）：「こえて 入れる」を 押すと、同じ 中身の ときだけ 1回 入れられる
      if (officeOrderProblem.soft) showForce(key);
      else hideForce();
      return;
    }
    const forced = !!problem;
    officeForceOk = false;
    hideForce();
    const line = { id: m.id, name: m.name, ...(size ? { size: size } : {}), price: m.price, qty: qty };
    const ok = OrderData.addOrders({
      shop: m.shop,
      date: dateInput.value,
      items: [line],
      totalCount: qty,
      totalPrice: m.price * qty,
      orderedAt: new Date().toISOString(),
      person: cls + " " + no + "番",
      // クラス・出席番号・名前を分けて残す（カード93）。事務室の入力では名前は入れない
      // （この画面でだれかがログインしていても、その人の名前が入らないように 3つとも書く）
      personClass: cls,
      personNumber: String(no),
      personName: "",
      // 代わりに注文した分は、ログイン中の人が先生でも「先生の分」（buyer: "staff"）にしない（カード143）
      buyer: "",
      enteredBy: "事務室",
    });
    if (!ok) return say("このブラウザでは保存できませんでした");
    const [, mm, dd] = dateInput.value.split("-").map(Number);
    say(mm + "月" + dd + "日の分に「" + cls + " " + no + "番 " + m.name + "×" + qty + "」を足しました" + (forced ? "（上限を こえて 入れました）" : ""));
    // カード323：足した 注文の 控えの番号を 大きく 出す（生徒の画面の 300番と 同じ形）。本物では 番号は 送ったあとに 決まるので、決まったら showAll で 出しなおす
    const mine = OrderData.getOrdersByPerson(cls + " " + no + "番").filter((o) => o.enteredBy === "事務室");
    const made = mine[mine.length - 1];
    officeLastOrder = made ? { id: made.id, person: cls + " " + no + "番", text: m.name + (size && OrderData.SIZE_NAMES && OrderData.SIZE_NAMES[size] && size !== "normal" ? " " + OrderData.SIZE_NAMES[size] : "") + " ×" + qty } : null;
    showAll();
  });
}
// ④ 「こえて 入れる」ボタン（office-order-force）。押すと もう一度「注文する」と 同じ ことを して 入れる
let officeForceOk = false;
function showForce(key) {
  let b = document.getElementById("office-order-force");
  const msg = document.getElementById("office-order-message");
  if (!b && msg) {
    b = document.createElement("button");
    b.type = "button";
    b.id = "office-order-force";
    b.className = "office-order-force";
    b.textContent = "上限を こえて 入れる";
    b.addEventListener("click", () => {
      officeForceOk = true;
      if (officeOrderBtn) officeOrderBtn.click();
    });
    msg.after(b);
  }
  if (b) { b.hidden = false; b.dataset.key = key; }
}
function hideForce() {
  const b = document.getElementById("office-order-force");
  if (b) b.hidden = true;
  officeForceOk = false;
}

// ---- 📅 カレンダーと折れ線グラフ（カード90・カレンダー.js）----
// カレンダーで日を押すと、上の日付（office-date）をその日にして、品ごと・人ごとの表を出しなおす
if (typeof OrderCalendar !== "undefined" && dateInput) {
  OrderCalendar.init({
    getDate: () => dateInput.value,
    setDate: (date) => {
      dateInput.value = date;
      showAll();
    },
  });
}

// ---- 💴 月末の請求（カード126）----
// 先生の注文（buyer: "staff"）を、選んだ月（bill-month）で 先生ごとに まとめる（取り消しは入れない）
// 先生ごと：回数・合計金額・明細（日付・記号・品・量・金額）。「請求した」（bill-done-〇）で「請求済」の行を足す（足すだけ・bento-bills）
// CSV（bill-csv）：先生・日付・記号・品・量・個数・金額 の表を書き出す
const billMonth = document.getElementById("bill-month");
const BILL_WEEK = ["日", "月", "火", "水", "木", "金", "土"];

// 選んだ月の 先生ごとの まとまり
function billGroups(month) {
  const menu = {};
  for (const m of OrderData.getMenu()) menu[m.id] = m;
  const groups = {};
  for (const o of OrderData.getOrders()) {
    if (o.buyer !== "staff" || o.status === OrderData.STATUS.canceled) continue;
    if (!o.date || o.date.slice(0, 7) !== month) continue;
    const who = o.person || "（名前なし）";
    const g = groups[who] || (groups[who] = { person: who, count: 0, total: 0, lines: [] });
    g.count += 1;
    g.total += Number(o.totalPrice) || 0;
    for (const l of o.items) {
      g.lines.push({
        date: o.date,
        code: (menu[l.id] && menu[l.id].code) || "",
        name: l.name,
        size: l.size && OrderData.SIZE_NAMES[l.size] ? OrderData.SIZE_NAMES[l.size] : "",
        qty: l.qty,
        yen: (Number(l.price) || 0) * l.qty,
      });
    }
  }
  return Object.values(groups).sort((a, b) => a.person.localeCompare(b.person, "ja"));
}

// 月のまとめ（カード200・11/19 夜 決定⑦）：弁当屋さんの売り上げは 生徒の分だけになったので、
// 月末の請求の下に「生徒＋先生」を 合わせた数を出す（bill-all・無ければ ぜんぶの合計の下に作る。見た目は 🎨デザイン にお願い）
// 前提：弁当屋さんの売り上げと 同じく「受け取り済」の注文で数える（先生の請求の合計は 上の「ぜんぶで」）
function showMonthAll(month) {
  const total = document.querySelector(".bill-total");
  let el = document.getElementById("bill-all");
  if (!el) {
    if (!total) return;
    el = document.createElement("p");
    el.className = "bill-total bill-all";
    el.id = "bill-all";
    total.after(el);
  }
  // カード225（Mac 添削 ②）：先生の分は 上の 請求と同じ（取り消し以外）。生徒の分は 売り上げと同じ（受け取り済）
  const sum = { student: { count: 0, yen: 0 }, staff: { count: 0, yen: 0 } };
  for (const o of OrderData.getOrders()) {
    if (!o.date || o.date.slice(0, 7) !== month || o.status === OrderData.STATUS.canceled) continue;
    const isStaff = o.buyer === "staff";
    if (!isStaff && o.status !== OrderData.STATUS.received) continue;
    const s = sum[isStaff ? "staff" : "student"];
    s.count += Number(o.totalCount) || o.items.reduce((n, l) => n + l.qty, 0);
    s.yen += Number(o.totalPrice) || 0;
  }
  const y = (n) => n.toLocaleString("ja-JP") + "円";
  el.textContent = "📊 " + Number(month.slice(5)) + "月の まとめ：生徒（受け取り済）" + sum.student.count + "個・" + y(sum.student.yen)
    + " ＋ 先生（請求と同じ）" + sum.staff.count + "個・" + y(sum.staff.yen)
    + " ＝ 合わせて " + (sum.student.count + sum.staff.count) + "個・" + y(sum.student.yen + sum.staff.yen);
}

function billDone(person, month) {
  return OrderData.getBills().filter((b) => b.person === person && b.month === month).pop();
}

function showBills() {
  const list = document.getElementById("bill-list");
  if (!list || !billMonth) return;
  const month = billMonth.value;
  const groups = billGroups(month);
  list.innerHTML = "";
  let all = 0;
  groups.forEach((g, i) => {
    all += g.total;
    const li = document.createElement("li");
    li.className = "bill-person";
    li.id = "bill-person-" + (i + 1);
    const h = document.createElement("h3");
    h.textContent = g.person + "：" + g.count + "回・" + g.total.toLocaleString("ja-JP") + "円";
    li.appendChild(h);
    const table = document.createElement("table");
    table.className = "bill-table";
    table.innerHTML = "<thead><tr><th>日付</th><th>記号</th><th>品</th><th>量</th><th>個数</th><th>金額</th></tr></thead><tbody></tbody>";
    for (const l of g.lines) {
      const [, m, d] = l.date.split("-").map(Number);
      const tr = document.createElement("tr");
      [m + "/" + d + "（" + BILL_WEEK[new Date(l.date + "T00:00").getDay()] + "）", l.code, l.name, l.size || "—", l.qty, l.yen.toLocaleString("ja-JP") + "円"].forEach((v) => {
        const td = document.createElement("td");
        td.textContent = v;
        tr.appendChild(td);
      });
      table.tBodies[0].appendChild(tr);
    }
    li.appendChild(table);
    const done = billDone(g.person, month);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "bill-done";
    btn.id = "bill-done-" + (i + 1);
    if (done) {
      li.classList.add("is-billed");
      btn.disabled = true;
      const at = new Date(done.at);
      btn.textContent = "✅ 請求済（" + (at.getMonth() + 1) + "/" + at.getDate() + "・" + Number(done.total).toLocaleString("ja-JP") + "円）";
    } else {
      btn.textContent = "請求した";
      btn.addEventListener("click", () => {
        if (!OrderData.addBill({ person: g.person, month: month, count: g.count, total: g.total })) return;
        const msg = document.getElementById("bill-message");
        if (msg) msg.textContent = g.person + " の " + Number(month.slice(5)) + "月分を 請求済にしました";
        showBills();
      });
    }
    li.appendChild(btn);
    list.appendChild(li);
  });
  document.getElementById("bill-total").textContent = all.toLocaleString("ja-JP") + "円";
  showMonthAll(month);
  const empty = document.getElementById("bill-empty");
  if (empty) empty.hidden = groups.length > 0;
}

// CSV の文字（Excel で文字化けしないよう、書き出すときに 頭へ BOM を付ける）
function billCsv(month) {
  const q = (v) => '"' + String(v).replace(/"/g, '""') + '"';
  const rows = [["先生", "日付", "記号", "品", "量", "個数", "金額"]];
  for (const g of billGroups(month)) {
    for (const l of g.lines) rows.push([g.person, l.date, l.code, l.name, l.size, l.qty, l.yen]);
    rows.push([g.person, "", "", "合計（" + g.count + "回）", "", "", g.total]);
  }
  return rows.map((r) => r.map(q).join(",")).join("\r\n");
}

if (billMonth) {
  // はじめの月：今の月
  const now = new Date();
  billMonth.value = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0");
  billMonth.addEventListener("change", showBills);
  const csvBtn = document.getElementById("bill-csv");
  if (csvBtn) {
    csvBtn.addEventListener("click", () => {
      const blob = new Blob([String.fromCharCode(0xfeff) + billCsv(billMonth.value)], { type: "text/csv" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "月末の請求_" + billMonth.value + ".csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
  }
  const billTab = document.getElementById("tab-bill");
  if (billTab) billTab.addEventListener("click", showBills);
  showBills();
}

// ---- 🖨 先生の分の 一覧表（カード313・11/25 事務室の先生「先生は 掛けで 1か月分 請求。先生 1人ひとりの 1か月の 合計金額と、先生の 注文の 一覧表の 出力が できたら よい」）----
// 「月末の請求」の 月（bill-month）で、① 先生ごとの 合計（回数・個数・金額）② 先生の 注文の 一覧（日付・品・量・個数・金額）を A4 縦・白黒で 印刷する
// ・取り消しは 入れない（billGroups と 同じ）。生徒・事務室の 分は 現金なので 出さない（buyer が staff の 注文だけ）
// ・今まで あった 物（画面の 先生ごとの まとめ・CSV・✉ 封筒用の明細・請求した）は そのまま。足りない「一覧表の 印刷」だけ 足す
// ・印刷は 見えない iframe の 中だけ（SharePoint・Teams の ページの まわりは 印刷しない）
function billEsc(s) {
  const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" };
  return String(s === undefined || s === null ? "" : s).replace(/[&<>"]/g, (c) => map[c]);
}
function billSheetHtml(month) {
  const groups = billGroups(month);
  const [y, m] = month.split("-").map(Number);
  let allCount = 0;
  let allQty = 0;
  let allYen = 0;
  let sum = "";
  let detail = "";
  for (const g of groups) {
    const qty = g.lines.reduce((s, l) => s + (Number(l.qty) || 0), 0);
    allCount += g.count;
    allQty += qty;
    allYen += g.total;
    sum += "<tr><td>" + billEsc(g.person) + "</td><td class=\"num\">" + g.count + "回</td><td class=\"num\">" + qty + "個</td><td class=\"num\">" + yen(g.total) + "</td></tr>";
    let rows = "";
    for (const l of g.lines.slice().sort((a, b) => a.date.localeCompare(b.date))) {
      const [, mm, dd] = l.date.split("-").map(Number);
      rows += "<tr><td>" + mm + "/" + dd + "（" + BILL_WEEK[new Date(y, mm - 1, dd).getDay()] + "）</td><td>" + billEsc((l.code ? l.code + " " : "") + l.name) + "</td><td>" + billEsc(l.size) + "</td><td class=\"num\">" + l.qty + "</td><td class=\"num\">" + yen(l.yen) + "</td></tr>";
    }
    detail += "<section><h2>" + billEsc(g.person) + "　" + g.count + "回・" + yen(g.total) + "</h2><table><thead><tr><th>日付</th><th>品</th><th>量</th><th>個数</th><th>金額</th></tr></thead><tbody>" + rows +
      "</tbody><tfoot><tr><th colspan=\"3\">合計</th><td class=\"num\">" + qty + "</td><td class=\"num\">" + yen(g.total) + "</td></tr></tfoot></table></section>";
  }
  const css = "@page{size:A4 portrait;margin:12mm;}body{margin:0;font-family:'BIZ UDPGothic','Yu Gothic UI','Meiryo',sans-serif;color:#000;background:#fff;font-size:12pt;}" +
    "h1{margin:0 0 4mm;font-size:20pt;}h2{margin:6mm 0 2mm;font-size:14pt;border-bottom:2px solid #000;}section{break-inside:avoid;}" +
    "table{width:100%;border-collapse:collapse;}th,td{border:1px solid #000;padding:1.2mm 2mm;text-align:left;}thead th{border-bottom:2px solid #000;}" +
    ".num{text-align:right;white-space:nowrap;}tfoot th,tfoot td{border-top:3px double #000;font-weight:900;}table.sum{font-size:14pt;}.none{font-size:14pt;}";
  const body = groups.length
    ? "<table class=\"sum\"><thead><tr><th>先生</th><th>回数</th><th>個数</th><th>金額</th></tr></thead><tbody>" + sum +
      "</tbody><tfoot><tr><th>合計（" + groups.length + "人）</th><td class=\"num\">" + allCount + "回</td><td class=\"num\">" + allQty + "個</td><td class=\"num\">" + yen(allYen) + "</td></tr></tfoot></table>" + detail
    : "<p class=\"none\">この月の 先生の 注文は ありません</p>";
  return "<!doctype html><html lang=\"ja\"><head><meta charset=\"utf-8\"><title>先生の分 " + y + "年" + m + "月</title><style>" + css + "</style></head><body><h1>先生の分（月末の請求）" + y + "年" + m + "月</h1>" + body + "</body></html>";
}
(() => {
  const csvBtn = document.getElementById("bill-csv");
  if (!csvBtn || !billMonth) return;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.id = "bill-sheet-print";
  btn.textContent = "🖨 先生の一覧表を印刷";
  csvBtn.after(" ", btn);
  const frame = document.createElement("iframe");
  frame.id = "bill-sheet-frame";
  frame.title = "先生の 一覧表（印刷用）";
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.style.cssText = "position:absolute;width:0;height:0;border:0;visibility:hidden;";
  btn.after(frame);
  btn.addEventListener("click", () => {
    const html = billSheetHtml(billMonth.value);
    frame.printHtml = html; // 試験で 読む（jsdom は 部品の中の iframe に ページを 作らない）
    const doc = frame.contentDocument;
    if (doc) { doc.open(); doc.write(html); doc.close(); }
    try { frame.contentWindow.focus(); frame.contentWindow.print(); } catch (e) { window.print(); }
  });
})();

// ---- 🗂 卒業した人の記録を消す（カード129）----
// 学年（purge-grade）を選ぶ → 「件数を見る」（purge-count）で 人数・注文・消す行の数を出す
// → 「もう一度確かめて消す」（purge-do）を押すと消える。消したことは「消した」の記録（purge-log）に残る
// 前提：ブラウザの確かめる窓（confirm）は使わず、2回目のボタンで確かめる（iPad で止まらないように）
(() => {
  const grade = document.getElementById("purge-grade");
  const countBtn = document.getElementById("purge-count");
  const doBtn = document.getElementById("purge-do");
  const msg = document.getElementById("purge-message");
  if (!grade || !countBtn || !doBtn || !OrderData.countGraduates) return;
  const showLog = () => {
    const list = document.getElementById("purge-log");
    if (!list) return;
    list.innerHTML = "";
    for (const p of OrderData.getPurges().slice().reverse()) {
      const li = document.createElement("li");
      const at = new Date(p.at);
      li.textContent = (at.getMonth() + 1) + "/" + at.getDate() + "　" + p.grade + "の記録を消した（" + p.people + "人・注文 " + p.orders + "件・ぜんぶで " + p.rows + "行）" + (p.by ? "・" + p.by : "");
      list.appendChild(li);
    }
  };
  const reset = () => { doBtn.hidden = true; };
  grade.addEventListener("change", () => { reset(); msg.textContent = ""; });
  countBtn.addEventListener("click", () => {
    const c = OrderData.countGraduates(grade.value);
    if (c.rows === 0) {
      msg.textContent = grade.value + "の人の記録は ありません";
      reset();
      return;
    }
    msg.textContent = grade.value + "の人：" + c.people + "人・注文 " + c.orders + "件（状態・ポイント・感想もふくめて " + c.rows + "行）。消すと もどせません";
    doBtn.textContent = "もう一度確かめて消す（" + grade.value + "・" + c.rows + "行）";
    doBtn.hidden = false;
  });
  doBtn.addEventListener("click", () => {
    const n = OrderData.deleteGraduates(grade.value, "事務室");
    reset();
    msg.textContent = n < 0 ? "消せませんでした" : grade.value + "の記録を消しました（" + n + "行）";
    showLog();
    if (typeof showAll === "function") showAll(); // 一覧と数を 作りなおす
  });
  reset();
  showLog();
})();

// ---- 🗂 書き出す（カード135）----
// 期間（export-from〜export-to）と 種類（export-kind-〇）を選んで CSV（BOM つき UTF-8）にする。data.js の exportRows を使う
// カード355：列の名前を 日本語で 分かる 言葉に・日付は Excel が そのまま 読める「2026/11/26」・時刻は「2026/11/26 9:05」
const EXPORT_HEAD = ["しゅるい", "お弁当の日（感想・ポイントは その日）", "控えの番号", "注文した人", "品", "量", "個数", "金額（円・ポイント引きの あと）", "ポイント引き（円）", "状態・中身", "だれが した", "した日時"];
// だれの分（export-who・カード355）の 名前（ファイル名にも 入れる）
const EXPORT_WHO = { student: "生徒", staff: "先生", office: "事務室" };
function csvDate(d) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(d || "")) ? String(d).replace(/-/g, "/") : d || "";
}
function csvTime(iso) {
  const t = iso ? new Date(iso) : null;
  if (!t || isNaN(t)) return iso || "";
  return t.getFullYear() + "/" + String(t.getMonth() + 1).padStart(2, "0") + "/" + String(t.getDate()).padStart(2, "0") + " " + t.getHours() + ":" + String(t.getMinutes()).padStart(2, "0");
}
function rowsToCsv(rows) {
  // 数（控えの番号・個数・金額）は " で かこまない（Excel で 数として 足せる）。「…（番号を受け取り中）」などの 文字は そのまま
  const q = (v) => (typeof v === "number" ? String(v) : '"' + String(v === undefined || v === null ? "" : v).replace(/"/g, '""') + '"');
  const lines = [EXPORT_HEAD.map(q).join(",")];
  for (const r of rows) lines.push([r.kind, csvDate(r.date), r.no, r.person, r.item, r.size, r.qty, r.yen, r.point, r.status, r.by, csvTime(r.at)].map(q).join(","));
  return lines.join("\r\n");
}
// CSV のファイルを このブラウザで保存する（Excel で文字化けしないよう 頭に BOM）
function saveCsv(fileName, csv) {
  const blob = new Blob([String.fromCharCode(0xfeff) + csv], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
(() => {
  const btn = document.getElementById("export-csv");
  if (!btn || !OrderData.exportRows) return;
  const from = document.getElementById("export-from");
  const to = document.getElementById("export-to");
  // はじめの期間：今の月の1日〜終わりの日
  const now = new Date();
  const ym = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0");
  if (from && !from.value) from.value = ym + "-01";
  if (to && !to.value) to.value = ym + "-" + String(new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()).padStart(2, "0");
  // だれの分（カード355）：期間の 横に「だれの分 [生徒／先生／事務室]」（export-who）。HTML に 無ければ ここで 作る
  let whoSel = document.getElementById("export-who");
  if (!whoSel && to && to.closest("label")) {
    const lab = document.createElement("label");
    lab.append("だれの分 ");
    whoSel = document.createElement("select");
    whoSel.id = "export-who";
    whoSel.className = "limit-input";
    for (const k of Object.keys(EXPORT_WHO)) {
      const op = document.createElement("option");
      op.value = k;
      op.textContent = EXPORT_WHO[k];
      whoSel.appendChild(op);
    }
    lab.appendChild(whoSel);
    to.closest("label").after(" ", lab);
  }
  btn.addEventListener("click", () => {
    const kinds = [...document.querySelectorAll('#export-kinds input[type="checkbox"]:checked')].map((c) => c.value);
    const msg = document.getElementById("export-message");
    if (kinds.length === 0) { msg.textContent = "種類を1つ以上 選んでね"; return; }
    const who = whoSel && EXPORT_WHO[whoSel.value] ? whoSel.value : "";
    const rows = OrderData.exportRows({ from: from.value, to: to.value, kinds: kinds, who: who });
    saveCsv("書き出し_" + (who ? EXPORT_WHO[who] + "_" : "") + (from.value || "はじめ") + "〜" + (to.value || "今") + ".csv", rowsToCsv(rows));
    msg.textContent = (who ? EXPORT_WHO[who] + "の分 " : "") + rows.length + "行を 書き出しました";
  });
})();

// ---- 🎟 ポイントの オン／オフ（カード357・11/26 先生「画面で 操作する 前提で 作っておく」）----
// 事務室だけが 切りかえる（data の setPointsOn・足すだけ）。オフの あいだは 生徒の 画面に ポイントカード・交換を 出さず、たまる 計算も 止める（行は 消さない → オンで もどる）
// 書き出す（export）の 前に いちばん少しの 形で 作る（見た目は 🎨デザイン）
function showPointsSwitch() {
  const btn = document.getElementById("office-points");
  if (!btn || !OrderData.getPointsOn) return;
  const on = OrderData.getPointsOn();
  btn.setAttribute("aria-pressed", on ? "true" : "false");
  btn.classList.toggle("is-on", on);
  btn.textContent = on ? "🎟 ポイント：オン（押すと オフ）" : "🎟 ポイント：オフ（押すと オン）";
  const note = document.getElementById("office-points-note");
  if (note) note.textContent = on ? "生徒の 画面に ポイントカードと 交換が 出ています" : "オフの あいだは 生徒の 画面に ポイントが 出ません・たまりません（今までの 数は のこっています）";
}
(() => {
  const exportBox = document.getElementById("export");
  if (!exportBox || !OrderData.setPointsOn) return;
  const sec = document.createElement("section");
  sec.className = "office-section points-switch";
  sec.id = "points-switch";
  sec.setAttribute("aria-labelledby", "points-switch-title");
  sec.innerHTML = "<h2 id=\"points-switch-title\">🎟 ポイント（20個で 200円引き）</h2>" +
    "<p><button class=\"limit-save office-points\" type=\"button\" id=\"office-points\" aria-pressed=\"true\">🎟 ポイント：オン</button> " +
    "<span class=\"limit-hint\" id=\"office-points-note\" role=\"status\"></span></p>";
  exportBox.before(sec);
  sec.querySelector("#office-points").addEventListener("click", () => {
    if (OrderData.setPointsOn(!OrderData.getPointsOn(), "事務室")) { showPointsSwitch(); if (typeof showAll === "function") showAll(); }
  });
  showPointsSwitch();
  window.addEventListener("storage", showPointsSwitch);
})();

// ---- 🚫 来なかった の 数え：オン／オフ（カード368・11/27 先生 OK「本物に入れて」）----
// 受け取り済を だれが 押すか 決まるまでの 安全策。はじめは オフ（13時を すぎても 自動では 来なかった に しない・注文を 止めない。手で 押した 分は 記録が 残る）
// オンに すると 今まで どおり（30日で 3回 来なかった → 止まる）。行は 消さないので、オフに もどすと 自動の「来なかった」は 出なくなる
function showNoShowSwitch() {
  const btn = document.getElementById("office-noshow");
  if (!btn || !OrderData.getNoShowOn) return;
  const on = OrderData.getNoShowOn();
  btn.setAttribute("aria-pressed", on ? "true" : "false");
  btn.classList.toggle("is-on", on);
  btn.textContent = on ? "🚫 来なかった の 数え：オン（押すと オフ）" : "🚫 来なかった の 数え：オフ（押すと オン）";
  const note = document.getElementById("office-noshow-note");
  if (note) note.textContent = on ? "受け取り済に ならないまま 13時を すぎると「来なかった」に なり、30日で 3回で 注文が 止まります" : "オフの あいだは 13時に 自動で「来なかった」に しません。注文も 止めません。手で「🚫 来なかった」を 押した 分は 記録だけ 残ります（受け取り済を 押す人が 決まるまで）"; // カード407（役の通し 6回目 B2）：手で 押す 動きと 合わせた
}
(() => {
  const anchor = document.getElementById("points-switch") || document.getElementById("export");
  if (!anchor || !OrderData.setNoShowOn) return;
  const sec = document.createElement("section");
  sec.className = "office-section points-switch noshow-switch";
  sec.id = "noshow-switch";
  sec.setAttribute("aria-labelledby", "noshow-switch-title");
  sec.innerHTML = "<h2 id=\"noshow-switch-title\">🚫 来なかった の 数え</h2>" +
    "<p><button class=\"limit-save office-points\" type=\"button\" id=\"office-noshow\" aria-pressed=\"false\">🚫 来なかった の 数え：オフ</button> " +
    "<span class=\"limit-hint\" id=\"office-noshow-note\" role=\"status\"></span></p>";
  anchor.before(sec);
  sec.querySelector("#office-noshow").addEventListener("click", () => {
    const next = !OrderData.getNoShowOn();
    if (OrderData.setNoShowOn(next, "事務室")) {
      if (next && OrderData.markNoShows) OrderData.markNoShows();
      showNoShowSwitch();
      if (typeof showAll === "function") showAll();
    }
  });
  showNoShowSwitch();
  window.addEventListener("storage", showNoShowSwitch);
})();

// 部品の中で 画面を かえる（カード253：〇〇.html へ 行くと 真っ白になるので、リンクは 使わない）。BentoScreen が 無い所では 何もしない
function officeGo(el, go) {
  if (!el) return;
  el.style.cursor = "pointer";
  el.addEventListener("click", (e) => { e.preventDefault(); if (typeof BentoScreen !== "undefined") go(); });
  el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (typeof BentoScreen !== "undefined") go(); } });
}
// 封筒用の明細（bill-print）：選んでいる月の 先生の請求（封筒用）の画面に かえる（カード135・253）
officeGo(document.getElementById("bill-print"), () => { const m = document.getElementById("bill-month"); BentoScreen.go("bill", { month: m ? m.value : "" }); });
// 🏷 食札（office-labels）：上で選んだ日の 食札の画面に かえる（カード124・253）
officeGo(document.getElementById("office-labels"), () => BentoScreen.go("label", { date: dateInput ? dateInput.value : "" }));

// 卒業した人の記録を消す前に、その学年を 必ず書き出す（カード135）
// 「件数を見る」のあと「⬇ 先にこの学年を書き出す」（purge-export）だけが出る。書き出したら「もう一度確かめて消す」（purge-do）が出る
(() => {
  const grade = document.getElementById("purge-grade");
  const countBtn = document.getElementById("purge-count");
  const exportBtn = document.getElementById("purge-export");
  const doBtn = document.getElementById("purge-do");
  if (!grade || !countBtn || !exportBtn || !doBtn || !OrderData.exportRows) return;
  let exported = ""; // 書き出した学年
  const hideAll = () => { exportBtn.hidden = true; doBtn.hidden = true; exported = ""; };
  grade.addEventListener("change", hideAll);
  // 「件数を見る」のあと（129番の動きが先に purge-do を出す）：書き出す前は 消すを かくす
  countBtn.addEventListener("click", () => {
    exported = "";
    const has = OrderData.countGraduates(grade.value).rows > 0;
    exportBtn.hidden = !has;
    doBtn.hidden = true;
  });
  exportBtn.addEventListener("click", () => {
    const rows = OrderData.exportRows({ grade: grade.value });
    const d = new Date();
    saveCsv("卒業した人_" + grade.value + "_" + d.getFullYear() + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0") + ".csv", rowsToCsv(rows));
    exported = grade.value;
    exportBtn.hidden = true;
    doBtn.hidden = false;
    const msg = document.getElementById("purge-message");
    if (msg) msg.textContent = grade.value + "の記録を書き出しました（" + rows.length + "行）。ファイルを確かめてから 消してね";
  });
  // 念のため：書き出していない学年は 消さない（ボタンが出ていても）
  doBtn.addEventListener("click", (e) => {
    if (exported !== grade.value) {
      e.stopImmediatePropagation();
      hideAll();
    }
  }, true);
  doBtn.addEventListener("click", () => { exported = ""; });
})();

// ---- 🎁 ポイントの交換の頼み（カード293・11/24 先生「弁当屋さんか事務室が 承認したら 使える」）----
// 生徒が「🎁 交換する」を押した 頼み（承認待ち）を 一覧に出す。1行：お店で見せる 3文字・人・ポイント・時刻・「✅ 承認する」「取り消す」
// 承認すると その人の ポイントが 20（POINT_USE）へる（ポイント使用 の行を 足す・足すだけ）。取り消しは ポイントを へらさない
// 弁当屋さん・事務室の どちらからも 承認・取り消し できる（11/23 先生「事務室は全部さわれる」）。見た目は 最小限（🎨デザイン にお願い）
function showSwapRequests(anchor, prefix, by) {
  if (!anchor || !OrderData.getSwapRequests || !OrderData.approveSwap) return;
  const waiting = OrderData.getSwapRequests().filter((x) => x.state === "承認待ち");
  let box = document.getElementById(prefix + "swaps");
  if (!box) {
    if (waiting.length === 0) return;
    box = document.createElement("section");
    box.className = "swap-requests";
    box.id = prefix + "swaps";
    box.setAttribute("aria-labelledby", prefix + "swaps-title");
    box.innerHTML = '<h3 id="' + prefix + 'swaps-title">🎁 ポイントの 承認待ち（20ポイントで 200円引き・承認は 事務室だけ）</h3><ul class="swap-list" id="' + prefix + 'swap-list"></ul>';
    anchor.before(box);
  }
  box.hidden = waiting.length === 0;
  const ul = document.getElementById(prefix + "swap-list");
  ul.innerHTML = "";
  const need = typeof POINT_USE === "undefined" ? 20 : POINT_USE;
  for (const x of waiting) {
    const li = document.createElement("li");
    li.className = "swap-row";
    li.dataset.code = x.code;
    const at = x.at ? new Date(x.at) : null;
    const points = OrderData.getPoints ? OrderData.getPoints(x.person) : 0;
    const text = document.createElement("span");
    text.className = "swap-text";
    const code = document.createElement("strong");
    code.className = "swap-code";
    code.textContent = "🎁 " + x.code;
    // カード349：だれ・何枚め（その人の 承認ずみ ＋1）・申しこんだ 時刻
    const nth = OrderData.getSwapRequests(x.person).filter((r) => r.state === "承認済み").length + 1;
    text.append(code, "　" + x.person + "（" + nth + "枚め・" + points + "ポイント）" + (at ? "　申しこみ " + at.getHours() + ":" + String(at.getMinutes()).padStart(2, "0") : ""));
    const ok = document.createElement("button");
    ok.type = "button";
    ok.className = "swap-approve";
    ok.id = prefix + "swap-approve-" + x.code;
    ok.textContent = "✅ 承認する（" + need + "ポイント へらす・200円引き）";
    ok.disabled = points < need;
    // カード371（B6）：ポイントが オフの あいだは 承認できない ことを 書く（オンで もどる）
    const pointsOff = !!(OrderData.getPointsOn && !OrderData.getPointsOn());
    if (pointsOff) { ok.disabled = true; ok.textContent = "ポイントが オフなので 承認できません（オンで もどります）"; }
    ok.addEventListener("click", (e) => {
      e.stopPropagation();
      if (OrderData.approveSwap(x.id, by)) swapNotice(prefix, "🎁 " + x.code + "（" + x.person + "）を 承認しました（200円引き・" + need + "ポイント へらしました・のこり " + OrderData.getPoints(x.person) + "）");
      else swapNotice(prefix, "⚠ 承認できませんでした（もう 決まっている・ポイントが 足りない・承認できる人で ない など）");
    });
    const no = document.createElement("button");
    no.type = "button";
    no.className = "swap-cancel";
    no.id = prefix + "swap-cancel-" + x.code;
    no.textContent = "ことわる"; // カード349
    no.addEventListener("click", (e) => {
      e.stopPropagation();
      if (OrderData.cancelSwap(x.id, by)) swapNotice(prefix, "🎁 " + x.code + "（" + x.person + "）の 使用を ことわりました（ポイントは そのまま）");
      else swapNotice(prefix, "⚠ 取り消せませんでした");
    });
    li.append(text, " ", ok, " ", no);
    ul.appendChild(li);
  }
}
function swapNotice(prefix, text) {
  let p = document.getElementById(prefix + "swap-message");
  const box = document.getElementById(prefix + "swaps");
  if (!p && box) {
    p = document.createElement("p");
    p.className = "swap-message";
    p.id = prefix + "swap-message";
    p.setAttribute("role", "status");
    box.after(p);
  }
  if (p) p.textContent = text;
  window.dispatchEvent(new StorageEvent("storage", { key: "bento-points" })); // 一覧・ポイントを 出しなおす
}

// ---- 📄 印刷する表（カード312・11/25 事務室の先生「CSV で エクセルに 出すのは 見にくい。生徒・先生・事務室と 分けて。キャンセルは 別の 表に。FAX は 今まで通り」）----
// 12時 先生の決定：弁当屋さんは FAX で 見る → 注文表は 白黒・大きい字・A4 1枚で 品ごとの 小・普・大・合計が ひと目で 分かる こと
// ・上で 選んだ日（office-date）の 分。①受付表（人ごと）②注文表（品ごと・FAX 用）③キャンセル表（取り消した 注文だけ・わけ・時刻）
// ・だれの 分：ぜんぶ（生徒／先生／事務室 の 見出しで 分ける）か、1つだけ
// ・印刷は 画面の 中の 見本（iframe）だけを 印刷する（SharePoint・Teams の ページの まわりは 印刷しない）
// 先生 ＝ buyer が staff。事務室 ＝ buyer が office（カード332・11/25 先生の決定：「お弁当_事務室」グループの 人の 注文。前は クラスに「事務」）
// 前提：1回目／2回目（306）は 保留中なので 分けない。量の 無い 品は「普通」に 数える（321・弁当屋さんの 表と 同じ）
const PRINT_GROUPS = ["生徒", "先生", "事務室"];
function printGroupOf(o) {
  if (o.buyer === "office") return "事務室"; // カード332：事務室の グループ（お弁当_事務室）の 人の 注文
  if (o.buyer === "staff") return "先生";
  return "生徒";
}
function printEsc(s) {
  const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" };
  return String(s === undefined || s === null ? "" : s).replace(/[&<>"]/g, (c) => map[c]);
}
function printDay(date) {
  const [y, m, d] = date.split("-").map(Number);
  return y + "年" + m + "月" + d + "日（" + ["日", "月", "火", "水", "木", "金", "土"][new Date(y, m - 1, d).getDay()] + "）";
}
const PRINT_SIZE = { small: "小盛り", normal: "普通", large: "大盛り" };
const printNo = (o) => (Number(o.no) > 0 && Number(o.no) < 9000 ? "No." + o.no : "");
const printSort = (a, b) => (Number(a.no) || 99999) - (Number(b.no) || 99999);
// 受付表：人ごと（控えの番号の 順）。取り消しは 出さない
function printReception(date, who) {
  const live = OrderData.getOrdersByDate(date).filter((o) => o.status !== OrderData.STATUS.canceled);
  const discounts = OrderData.getPointDiscounts ? OrderData.getPointDiscounts() : {}; // カード314
  const codeOf = {}; // カード333：品の 記号（A・SO など）
  for (const m of OrderData.getMenu()) if (m.code) codeOf[m.id] = m.code;
  let html = "";
  let allCount = 0;
  let allYen = 0;
  for (const g of PRINT_GROUPS) {
    if (who !== "all" && who !== g) continue;
    // カード388：同じ No（377・同じ 人の 同じ 日）は 1行に まとめる（品を ならべ、金額は 合計・件数は 人の 数）
    const rows = [];
    const at = {};
    for (const o of live.filter((x) => printGroupOf(x) === g).sort(printSort)) {
      const k = printNo(o) ? printNo(o) + "|" + (o.person || "") : "";
      if (k && at[k] !== undefined) {
        const m = rows[at[k]];
        m.items = m.items.concat(o.items);
        m.totalPrice = (Number(m.totalPrice) || 0) + (Number(o.totalPrice) || 0);
        m.ids.push(o.id);
      } else {
        if (k) at[k] = rows.length;
        rows.push({ ...o, items: o.items.slice(), ids: [o.id] });
      }
    }
    const discOf = (m) => m.ids.reduce((s, id) => s + (discounts[id] || 0), 0);
    let count = 0;
    let sum = 0;
    let body = "";
    for (const o of rows) {
      const n = o.items.length;
      o.items.forEach((l, i) => {
        count += Number(l.qty) || 0;
        body += "<tr>";
        if (i === 0) body += "<td class=\"no\" rowspan=\"" + n + "\">" + printNo(o) + "</td><td rowspan=\"" + n + "\">" + printEsc(o.personClass || "") + "</td><td class=\"num\" rowspan=\"" + n + "\">" + printEsc(o.personNumber || "") + "</td>";
        body += "<td>" + printEsc((codeOf[l.id] ? codeOf[l.id] + " " : "") + l.name) + "</td><td>" + (PRINT_SIZE[l.size] || "") + "</td><td class=\"num\">" + l.qty + "</td>"; // カード333：品に 記号（注文表と 見くらべやすく）
        // カード314：承認された 200円引きは「600円 ポイント −200円 → 400円」（払う 金額）
        const disc = discOf(o);
        if (i === 0) body += "<td class=\"yen\" rowspan=\"" + n + "\">" + (disc ? yen(o.totalPrice) + "<br>ポイント −" + yen(disc) + "<br><b>" + yen(Math.max(0, o.totalPrice - disc)) + "</b>" : yen(o.totalPrice)) + "</td>";
        body += "</tr>";
      });
      sum += Math.max(0, (Number(o.totalPrice) || 0) - discOf(o)); // 払う 金額の 合計（カード314）
    }
    allCount += count;
    allYen += sum;
    html += "<h2>" + g + "（" + rows.length + "件・" + count + "個・" + yen(sum) + "）</h2>";
    html += rows.length
      ? "<table><thead><tr><th>控え</th><th>クラス</th><th>番号</th><th>品</th><th>量</th><th>個数</th><th>金額</th></tr></thead><tbody>" + body + "</tbody></table>"
      : "<p class=\"none\">ありません</p>";
  }
  return { title: "受付表", html: html + "<p class=\"total\">合計 " + allCount + "個・" + yen(allYen) + "</p>", total: allCount };
}
// 注文表：品ごと（弁当屋さんへ FAX）。メニュー表の 順・注文の ある品だけ（パンは 入れない）
function printOrderSheet(date, who, fax) {
  // カード399：中身は 食札FAX.js の LabelFax.orderSheet（食札の画面の FAX と 同じ 紙に する）。いつも ぜんぶの 分（カード339）
  return LabelFax.orderSheet(date, fax);
}
// キャンセル表：取り消した 注文だけ（わけ・時刻）
function printCancelSheet(date, who) {
  const log = OrderData.getDayLog ? OrderData.getDayLog(date) : [];
  // カード370：練習中の 注文（ぜんぶ消す で 取り消した 分）は 本当の 取り消しでは ないので 出さない
  // カード373（11/27 役の通し B4）：キャンセル表は 受け付けた あとに 取り消した 注文だけ（本人・事務室・弁当屋さん）。
  // 売り切れ・締め切り・止めた日・1日3個で「入らなかった」注文（取り消しの 行が 無いもの も）は 弁当屋さんが 受けて いないので 出さない
  const firstCancelBy = (o) => {
    const r = log.filter((x) => x.orderId === o.id && x.status === OrderData.STATUS.canceled).sort((a, b) => String(a.at).localeCompare(String(b.at)))[0];
    return r ? String(r.by || "") : null;
  };
  const notTaken = (o) => {
    const by = firstCancelBy(o);
    return by === null || by === "売り切れ" || by === "締め切り" || by === "止めた" || /個まで/.test(by);
  };
  const canceled = OrderData.getOrdersByDate(date).filter((o) => o.status === OrderData.STATUS.canceled && !(OrderData.isPracticeOrder && OrderData.isPracticeOrder(o)) && !notTaken(o) && (who === "all" || printGroupOf(o) === who)).sort(printSort);
  const whyOf = (by) => (!by ? "本人" : by === "事務室" || by === "弁当屋さん" ? by + "が 取り消し" : by === "締め切り" ? "締め切りの あと" : by === "止めた" ? "注文を 止めた日" : /個まで/.test(by) ? "1日3個を こえた" : by);
  let body = "";
  for (const o of canceled) {
    const rs = log.filter((x) => x.orderId === o.id && x.status === OrderData.STATUS.canceled);
    const r = rs[rs.length - 1] || {};
    const at = r.at ? new Date(r.at) : null;
    body += "<tr><td class=\"no\">" + printNo(o) + "</td><td>" + printGroupOf(o) + "</td><td>" + printEsc((o.personClass || "") + " " + (o.personNumber ? o.personNumber + "番" : "")) + "</td><td>" +
      o.items.map((l) => printEsc(l.name) + (PRINT_SIZE[l.size] ? " " + PRINT_SIZE[l.size] : "") + " ×" + l.qty).join("<br>") + "</td><td>" + printEsc(whyOf(r.by)) + "</td><td class=\"num\">" +
      (at ? at.getHours() + ":" + String(at.getMinutes()).padStart(2, "0") : "") + "</td></tr>";
  }
  const html = canceled.length
    ? "<table><thead><tr><th>控え</th><th>だれ</th><th>クラス・番号</th><th>品</th><th>わけ</th><th>時刻</th></tr></thead><tbody>" + body + "</tbody></table>"
    : "<p class=\"none\">取り消しは ありません</p>";
  return { title: "キャンセル表", html: html + "<p class=\"total\">" + canceled.length + "件</p>", total: canceled.length };
}
// 印刷する ページ（白黒・A4 縦・大きい字）
function printPage(sheet, date, who) {
  // カード399：弁当屋さんへの FAX（注文表＋食札＋控え）は 食札の画面と 同じ LabelFax.faxDocument（同じ 中身・同じ 枚数）
  if (sheet.withLabels) return LabelFax.faxDocument(date).html;
  return "<!doctype html><html lang=\"ja\"><head><meta charset=\"utf-8\"><title>" + sheet.title + "</title><style>" + LabelFax.sheetCss + "</style></head><body><div>" +
    // カード333：FAX で 送る 注文表（食札なし）の いちばん上に FAX の 頭
    (sheet.fax && LabelFax.faxHead ? LabelFax.faxHead(1, 1, undefined, false) : "") +
    "<h1>" + sheet.title +
    "<small>" + printDay(date) + "・" + (who === "all" ? "生徒・先生・事務室" : who) + "</small></h1>" + sheet.html + "</div></body></html>";
}
// カード381（11/27 放課後「印刷する表の 機能を まるごと 上に。下と 同じ 項目が 2つ ある。ボタンは ぜんぶ 大きい」）：
// 下の「📄 印刷する表」の 箱は 作らず、上の「📠 今日の FAX」の 箱の 中に 入れる。ボタンは「🖨 FAX を 印刷」の となりに 小さめで
// （受付表・キャンセル表）。FAX（注文表＋食札）は 上の「🖨 FAX を 印刷」1つだけ（下の 同じ ボタンは なくした）。
// 見本は 1つの 場所で 切りかえ（FAX は 上の 見本・受付表／キャンセル表 は この 見本）。受付表・キャンセル表は 上で 選んだ日、FAX は 今日
(() => {
  if (!dateInput) return;
  const sec = document.createElement("div");
  sec.className = "print-sheets";
  sec.id = "print-sheets";
  const small = "min-height:44px;padding:0 14px;font:inherit;font-size:16px;font-weight:bold;";
  sec.innerHTML =
    "<p class=\"print-btns\" style=\"display:none;\"><button class=\"limit-save\" type=\"button\" id=\"print-reception\" style=\"" + small + "\">🖨 受付表</button> " +
    "<button class=\"limit-save\" type=\"button\" id=\"print-cancel\" style=\"" + small + "\">🖨 キャンセル表</button></p>" +
    "<p class=\"print-view\" style=\"display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;margin:0 0 8px;font-size:14px;\"><label>見本 <select id=\"print-kind\" class=\"limit-input\"><option value=\"order-labels\">FAX（注文表＋食札・今日）</option><option value=\"reception\">受付表</option><option value=\"cancel\">キャンセル表</option></select></label>" +
    "<label>だれの 分（受付表・キャンセル表は 下の 📅 日付の 分）<select id=\"print-who\" class=\"limit-input\"><option value=\"all\">ぜんぶ（生徒・先生・事務室で 分ける）</option><option value=\"生徒\">生徒</option><option value=\"先生\">先生</option><option value=\"事務室\">事務室</option></select></label></p>" +
    "<p class=\"print-msg\" id=\"print-msg\" role=\"status\"></p>" + // カード344：FAX の 頭が 空の ときの 注意
    // カード333：FAX の 頭の あて先・送り元（この 端末に おぼえる。本物の 名前・番号は コードに 書かない）
    "<details class=\"fax-head-edit\" id=\"fax-head-edit\"><summary>📠 FAX の 頭（あて先・送り元）を 入れる</summary>" +
    "<p><label>あて先（お店の 名前） <input class=\"limit-input\" id=\"fax-to\" type=\"text\" placeholder=\"例：〇〇弁当\"></label> <label>あて先の FAX <input class=\"limit-input\" id=\"fax-to-fax\" type=\"tel\" placeholder=\"例：000-000-0000\"></label></p>" +
    "<p><label>送り元（学校・事務室） <input class=\"limit-input\" id=\"fax-from\" type=\"text\" placeholder=\"例：〇〇高校 事務室\"></label> <label>送り元の TEL・FAX <input class=\"limit-input\" id=\"fax-from-tel\" type=\"tel\" placeholder=\"例：000-000-0000\"></label></p>" +
    "<p><button class=\"limit-save\" type=\"button\" id=\"fax-head-save\">FAX の 頭を 保存</button> <span id=\"fax-head-msg\" role=\"status\"></span></p></details>" +
    "<iframe id=\"print-frame\" class=\"print-frame\" title=\"印刷の 見本\" style=\"display:none;width:100%;max-width:820px;height:480px;border:1px solid #ccc;background:#fff;\"></iframe>";
  // 上の「📠 今日の FAX」の 箱は この あとで 作られる（下の かたまり）ので、作られてから 入れる
  const place = () => {
    const box = document.getElementById("fax-today");
    if (!box) return;
    const row = box.querySelector("#fax-print") && box.querySelector("#fax-print").parentNode;
    const btns = sec.querySelector(".print-btns");
    if (row && btns) { while (btns.firstChild) { const b = btns.firstChild; if (b.nodeType === 1) row.insertBefore(b, box.querySelector("#fax-upto")); else btns.removeChild(b); } btns.remove(); }
    const faxFrame = box.querySelector("#fax-frame");
    box.insertBefore(sec, faxFrame || null);
  };
  Promise.resolve().then(place);
  const frame = sec.querySelector("#print-frame");
  const kindSel = sec.querySelector("#print-kind");
  const whoSel = sec.querySelector("#print-who");
  const make = (kind) => {
    const date = dateInput.value;
    // カード339：弁当屋さんへの FAX（注文表・注文表＋食札）は いつも ぜんぶ（注文表の 合計 ＝ 食札の 枚数）。「だれの 分」は 受付表・キャンセル表 だけ
    const who = kind === "order" || kind === "order-labels" ? "all" : whoSel.value;
    const sheet = kind === "reception" ? printReception(date, who) : kind === "cancel" ? printCancelSheet(date, who) : printOrderSheet(date, who, kind === "order" || kind === "order-labels");
    if (kind === "order" || kind === "order-labels") sheet.fax = true; // カード333：FAX の 頭
    if (kind === "order-labels") { sheet.withLabels = true; sheet.title = "注文表"; } // カード334：食札は 「ぜんぶ」の 分（だれの 分で しぼらない）
    return printPage(sheet, date, who);
  };
  const show = (kind) => {
    kindSel.value = kind;
    const fax = kind === "order" || kind === "order-labels";
    frame.style.display = fax ? "none" : "block";
    const faxFrame = document.getElementById("fax-frame");
    if (faxFrame) faxFrame.style.display = fax ? "block" : "none";
    const html = make(kind);
    frame.dataset.kind = kind; frame.printHtml = html; // 試験で 読む（jsdom は 部品の中の iframe に ページを 作らない）
    const doc = frame.contentDocument;
    if (doc) {
      doc.open(); doc.write(html); doc.close();
      // カード381：上の 箱の 中は せまい（iPhone）ので、見本を はばに 合わせて 小さく 見せる（上の FAX の 見本と 同じ・画面だけ・印刷は A4 の まま）
      const k = Math.min(1, (frame.clientWidth || 820) / 820);
      if (k < 1 && doc.head) { const st = doc.createElement("style"); st.textContent = "@media screen{html{zoom:" + k.toFixed(3) + ";}}"; doc.head.appendChild(st); }
    }
  };
  // カード344：FAX で 送る 表（注文表・注文表＋食札）で、FAX の 頭（あて先・送り元）が 空なら 注意（それでも 印刷は できる）
  const faxHeadMissing = () => {
    const h = typeof LabelFax !== "undefined" && LabelFax.faxHeadInfo ? LabelFax.faxHeadInfo() : {};
    return !(h.to && h.from);
  };
  const warnFaxHead = (kind) => {
    const msg = sec.querySelector("#print-msg");
    if (!msg) return;
    const warn = (kind === "order" || kind === "order-labels") && faxHeadMissing();
    msg.textContent = warn ? "⚠ FAX の 頭（あて先・送り元）が 入っていません。下の「📠 FAX の 頭」で 入れてね（このまま 印刷も できます）" : "";
    msg.classList.toggle("is-warn", warn);
    if (warn) { const ed = sec.querySelector("#fax-head-edit"); if (ed) ed.open = true; }
  };
  const doPrint = (kind) => {
    warnFaxHead(kind);
    show(kind);
    try { frame.contentWindow.focus(); frame.contentWindow.print(); } catch (e) { window.print(); }
  };
  sec.querySelector("#print-reception").addEventListener("click", () => doPrint("reception"));
  // カード353（11/26 先生「注文表は もういらない」）：「🖨 注文表を印刷」は 消した。カード381：注文表＋食札（FAX）は 上の「🖨 FAX を 印刷」1つ
  sec.querySelector("#print-cancel").addEventListener("click", () => doPrint("cancel"));
  kindSel.addEventListener("change", () => show(kindSel.value));
  whoSel.addEventListener("change", () => show(kindSel.value));
  const again = () => { if (frame.isConnected) show(kindSel.value || "order-labels"); };
  const placedAgain = () => Promise.resolve().then(again);
  // カード333：FAX の 頭の 入力（この 端末に おぼえる）
  const faxIds = { to: "fax-to", toFax: "fax-to-fax", from: "fax-from", fromTel: "fax-from-tel" };
  const faxNow = typeof LabelFax !== "undefined" && LabelFax.faxHeadInfo ? LabelFax.faxHeadInfo() : {};
  for (const k of Object.keys(faxIds)) { const el = sec.querySelector("#" + faxIds[k]); if (el) el.value = faxNow[k] || ""; }
  sec.querySelector("#fax-head-save").addEventListener("click", () => {
    const v = {};
    for (const k of Object.keys(faxIds)) v[k] = sec.querySelector("#" + faxIds[k]).value.trim().slice(0, 60);
    const ok = OrderData.setSetting && OrderData.setSetting("fax-head", JSON.stringify(v)) !== false;
    sec.querySelector("#fax-head-msg").textContent = ok ? "✓ 保存しました（この 端末に おぼえます）" : "⚠ 保存できませんでした";
    if (!faxHeadMissing()) { const m = sec.querySelector("#print-msg"); if (m) { m.textContent = ""; m.classList.remove("is-warn"); } } // カード344
    again();
  });
  dateInput.addEventListener("change", again);
  window.addEventListener("storage", again);
  window.addEventListener("bento-refresh", again);
  setTimeout(again, 0);
  placedAgain();
})();

// ---- 🎫 事務室から 受け取りの画面（カード341・11/25 役の通し 2回目「iPad を 忘れた 生徒は 見せる 画面が 無い」）----
// 人ごとの 一覧の 今日の 注文（まだ 受け取って いない・取り消して いない）に「🎫 受け取りの画面」→ 事務室の 画面で その 注文の
// 受け取りの画面（注文の画面の 335・336 と 同じ：画面いっぱい・今日の 日付・大きな 番号・品と量・お支払い・秒まで 動く 時計・日ごとの 色の 帯）を 出す
// 前提：事務室の 画面は app.js を 読まないので、同じ 形を ここに 書いた（見た目を かえるときは 両方 → 🎨デザイン）
const OFFICE_WEEK = ["日", "月", "火", "水", "木", "金", "土"];
let officePickupTimer = 0;
// カード338：注文の画面（app.js の pickupHue）と 同じ 決まり（1日ごとに 137.5度 まわす）
function officePickupHue(date) {
  const [y, m, d] = date.split("-").map(Number);
  const n = Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  return Math.round((n * 137.508) % 360);
}
function officePickupEsc(s) {
  const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" };
  return String(s === undefined || s === null ? "" : s).replace(/[&<>"]/g, (c) => map[c]);
}
function openOfficePickup(orderId, person) {
  let dlg = document.getElementById("office-pickup-dialog");
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.id = "office-pickup-dialog";
    dlg.className = "pickup-dialog";
    dlg.setAttribute("aria-labelledby", "office-pickup-date");
    dlg.style.cssText = "width:100%;max-width:100%;height:100%;max-height:100%;margin:0;padding:0;border:none;background:#fff;color:#111;box-sizing:border-box;";
    dlg.addEventListener("close", () => { clearInterval(officePickupTimer); officePickupTimer = 0; });
    document.body.appendChild(dlg);
  }
  const render = (full) => {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const today = officeKey(now);
    const o = OrderData.getOrdersByPerson(person).find((x) => x.id === orderId);
    const S = OrderData.STATUS;
    const ok = !!o && o.date === today && o.status !== S.received && o.status !== S.canceled && o.status !== S.noshow;
    const key = today + String(ok) + (o ? o.no : "");
    if (full || dlg.dataset.key !== key) {
      dlg.dataset.key = key;
      const hue = officePickupHue(today);
      const [, m, d] = today.split("-").map(Number);
      const no = o && Number(o.no) > 0 && Number(o.no) < 9000 ? "No." + o.no : "番号を 受け取り中";
      const yen = (n) => Number(n || 0).toLocaleString("ja-JP") + "円";
      const disc = o && OrderData.getPointDiscounts ? OrderData.getPointDiscounts()[o.id] || 0 : 0;
      const pay = !o ? "" : o.buyer === "staff" ? "月末に まとめて請求" : "お支払い " + (disc ? yen(o.totalPrice) + " − " + yen(disc) + " ＝ " + yen(Math.max(0, o.totalPrice - disc)) : yen(o.totalPrice));
      dlg.innerHTML =
        "<div class=\"pickup-box\" style=\"min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:24px 16px 32px;box-sizing:border-box;text-align:center;" + (ok ? "" : "filter:grayscale(1);opacity:.55;") + "\">" +
        "<button type=\"button\" id=\"office-pickup-close\" class=\"pickup-close\" aria-label=\"とじる\" style=\"position:absolute;top:8px;right:8px;min-width:44px;min-height:44px;padding:0 10px;font:inherit;font-size:14px;border:1px solid #bbb;border-radius:22px;background:#fff;color:#333;cursor:pointer;\">✕ とじる</button>" +
        "<div class=\"pickup-stripe\" aria-hidden=\"true\" style=\"width:100%;height:44px;display:flex;align-items:center;justify-content:center;border-radius:22px;background:repeating-linear-gradient(90deg,hsl(" + hue + ",75%,50%) 0 24px,hsl(" + hue + ",75%,82%) 24px 48px);background-size:96px 44px;animation:pickup-flow 1.2s linear infinite;\"><span class=\"pickup-stripe-day\" style=\"padding:0 14px;border:2px solid #111;border-radius:14px;background:#fff;color:#111;font-size:24px;font-weight:900;line-height:32px;\">" + d + "日</span></div>" +
        "<p id=\"office-pickup-date\" class=\"pickup-date\" style=\"margin:0;font-size:clamp(32px,8vw,64px);font-weight:900;line-height:1.2;\">" + m + "月" + d + "日（" + OFFICE_WEEK[now.getDay()] + "）</p>" +
        (ok
          ? "<p class=\"pickup-no\" style=\"margin:0;font-size:clamp(64px,22vw,168px);font-weight:900;line-height:1;\">" + no + "</p>" +
            "<p class=\"pickup-items\" style=\"margin:4px 0 0;font-size:clamp(20px,5vw,34px);font-weight:bold;\">" + o.items.map((l) => officePickupEsc(l.name) + (l.size && OrderData.SIZE_NAMES && OrderData.SIZE_NAMES[l.size] ? " " + OrderData.SIZE_NAMES[l.size] : "") + " ×" + l.qty).join("・") + "</p>" +
            "<p class=\"pickup-pay\" style=\"margin:8px 0 0;font-size:clamp(26px,7vw,46px);font-weight:900;\">" + pay + "</p>" +
            // カード360：注文した 時刻も（生徒の 画面の 引換券と 同じ）
            "<p class=\"pickup-who\" style=\"margin:0;font-size:18px;\">" + officePickupEsc(person) + (o.orderedAt && !isNaN(new Date(o.orderedAt)) ? "・注文 " + new Date(o.orderedAt).getHours() + ":" + String(new Date(o.orderedAt).getMinutes()).padStart(2, "0") : "") + "（事務室の 画面）</p>"
          : "<p class=\"pickup-ng\" style=\"margin:0;font-size:clamp(28px,7vw,48px);font-weight:900;\">この控えは 使えません</p><p style=\"margin:0;font-size:18px;\">今日 受け取る 注文では ありません（受け取り済・取り消し・ほかの日）</p>") +
        "<p id=\"office-pickup-clock\" class=\"pickup-clock\" aria-live=\"off\" style=\"margin:8px 0 0;font-size:clamp(28px,7vw,52px);font-weight:900;font-variant-numeric:tabular-nums;color:hsl(" + hue + ",70%,35%);\"></p>" +
        "<style>@keyframes pickup-flow{from{background-position:0 0}to{background-position:96px 0}}@media (prefers-reduced-motion: reduce){.pickup-stripe{animation-duration:4s !important}}</style></div>";
      dlg.querySelector("#office-pickup-close").addEventListener("click", () => dlg.close());
    }
    const clock = dlg.querySelector("#office-pickup-clock");
    if (clock) clock.textContent = now.getHours() + ":" + pad(now.getMinutes()) + ":" + pad(now.getSeconds());
  };
  render(true);
  if (!dlg.open) { try { dlg.showModal(); } catch (e) { dlg.setAttribute("open", ""); } }
  clearInterval(officePickupTimer);
  officePickupTimer = setInterval(() => render(false), 1000);
}

// ---- 📠 今日の FAX（カード348・11/25 16時40分 放課後の話し合い・先生の決定「FAX の 紙は いつも 最新・事務室は ボタン 1つで 印刷」）----
// ① 事務室の 画面の いちばん上に「📠 今日の FAX（注文表＋食札）」の 見本と 大きな「🖨 FAX を 印刷」ボタン 1つ（日付は いつも 今日・だれの分は ぜんぶ）
// ② 生徒の 注文・取り消しが 来たら（読みなおし〔30秒ごと〕・ほかの 画面の 知らせ）見本を 自動で 最新に。「11:02 の 注文まで 入っています」
// ③ 印刷した 時刻と その時の 注文を この 端末に おぼえて（設定 fax-printed:日付）、そのあと 変わった 注文が あれば「前の FAX のあと 〇件 変わりました」
//    （306 の 2回目の FAX が 決まるまで、中身は いつも ぜんぶ）
// ④ PDF を 自動で 保存するのは Power Automate が 要るので 今は しない
// 中身は「📄 印刷する表」の「注文表＋食札」と 同じ（printOrderSheet・printPage・食札FAX.js）
const FAX_KEY = (date) => "fax-printed:" + date;
function faxToday() { return officeKey(new Date()); }
// 今日の 注文の ようす（id → 取り消しか）。パンは 入れない（FAX は お弁当屋さんへ）
function faxSnapshot(date) {
  const snap = {};
  for (const o of OrderData.getOrdersByDate(date)) {
    if (o.shop && o.shop !== "bento") continue;
    snap[o.id] = o.status === OrderData.STATUS.canceled ? "x" : "o";
  }
  return snap;
}
function faxPrinted(date) {
  try { return JSON.parse((OrderData.getSetting && OrderData.getSetting(FAX_KEY(date))) || "null"); } catch (e) { return null; }
}
// 前の FAX の あと 変わった 件数（新しい 注文＋取り消しに なった 注文＋もどった 注文）
function faxChanges(date) {
  const p = faxPrinted(date);
  if (!p || !p.snap) return null;
  const now = faxSnapshot(date);
  let n = 0;
  for (const id of Object.keys(now)) {
    const before = p.snap[id];
    if (!before) { if (now[id] === "o") n++; } else if (before !== now[id]) n++;
  }
  return n;
}
(() => {
  const main = document.querySelector(".office-main");
  if (!main || typeof printOrderSheet === "undefined") return;
  const sec = document.createElement("section");
  sec.className = "office-section fax-today";
  sec.id = "fax-today";
  sec.setAttribute("aria-labelledby", "fax-today-title");
  sec.style.cssText = "margin:0 0 16px;padding:16px;border:3px solid #1b5e20;border-radius:16px;background:#fff;";
  sec.innerHTML =
    "<h2 id=\"fax-today-title\" style=\"margin:0 0 8px;\">📠 FAX と 印刷する表</h2>" +
    "<p style=\"display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin:0 0 8px;\">" +
    "<button type=\"button\" id=\"fax-print\" class=\"fax-print\" style=\"min-height:48px;padding:0 20px;font:inherit;font-size:18px;font-weight:900;color:#fff;background:#1b5e20;border:none;border-radius:16px;cursor:pointer;\">🖨 FAX を 印刷（注文表＋食札・今日）</button>" +
    "<span id=\"fax-upto\" class=\"fax-upto\" role=\"status\" style=\"font-weight:bold;\"></span></p>" +
    // カード356：注文表 → 食札 → 注文表（控え）の 順で 出る。両面だと 食札の 裏に 注文表が 来て 切れないので 片面で
    "<p id=\"fax-oneside\" class=\"fax-oneside\" style=\"margin:0 0 8px;font-size:14px;color:#333;\">🖨 <b>片面で 印刷してね</b>（注文表 → 食札 → 注文表の 控え の 順に 出ます。FAX で 送るのは 控え より 前だけ）</p>" +
    "<p id=\"fax-changed\" class=\"fax-changed\" role=\"status\" hidden style=\"margin:0 0 8px;padding:8px 12px;border-radius:10px;background:#fde8e6;color:#8a1c12;font-weight:bold;\"></p>" +
    "<p id=\"fax-last\" class=\"fax-last\" style=\"margin:0 0 8px;font-size:14px;color:#555;\"></p>" +
    "<iframe id=\"fax-frame\" class=\"fax-frame\" title=\"今日の FAX の 見本\" style=\"display:block;box-sizing:border-box;width:100%;max-width:820px;height:480px;border:1px solid #ccc;background:#fff;\"></iframe>";
  main.insertBefore(sec, main.firstChild);
  const frame = sec.querySelector("#fax-frame");
  const pad = (n) => String(n).padStart(2, "0");
  const hhmm = (d) => d.getHours() + ":" + pad(d.getMinutes());
  let lastHtml = "";
  const render = () => {
    if (!frame.isConnected) return;
    const date = faxToday();
    const sheet = LabelFax.faxDocument(date); // カード399：食札の画面の FAX と 同じ 紙
    const html = sheet.html;
    // いつまでの 注文が 入っているか（今日の 注文の いちばん あとの 時刻）
    const live = OrderData.getOrdersByDate(date).filter((o) => (!o.shop || o.shop === "bento") && o.status !== OrderData.STATUS.canceled);
    const latest = live.map((o) => o.orderedAt || "").filter(Boolean).sort().pop();
    sec.querySelector("#fax-upto").textContent = live.length
      ? (latest ? hhmm(new Date(latest)) + " の 注文まで 入っています" : "今の 注文が ぜんぶ 入っています") + "（" + sheet.total + "個・" + hhmm(new Date()) + " に 見なおし）"
      : "今日の 注文は まだ ありません（" + hhmm(new Date()) + " に 見なおし）";
    const p = faxPrinted(date);
    const n = faxChanges(date);
    const ch = sec.querySelector("#fax-changed");
    ch.hidden = !(n > 0);
    ch.textContent = n > 0 ? "⚠ 前の FAX（" + hhmm(new Date(p.at)) + "）の あと " + n + "件 変わりました。もう一度 印刷して 送ってください" : "";
    sec.querySelector("#fax-last").textContent = p ? "前に 印刷した 時刻：" + hhmm(new Date(p.at)) + "（この 端末）" : "今日は まだ 印刷して いません";
    if (html === lastHtml) return; // 中身が 同じなら 見本は 書きなおさない（ちらつかない）
    lastHtml = html;
    frame.printHtml = html; // 試験で 読む（jsdom は 部品の中の iframe に ページを 作らない）
    const doc = frame.contentDocument;
    if (doc) {
      doc.open(); doc.write(html); doc.close();
      // 画面の はばが せまい（iPhone・iPad たて）ときは 見本を はばに 合わせて 小さく 見せる（画面だけ・印刷は そのまま A4）
      const k = Math.min(1, (frame.clientWidth || 820) / 820);
      if (k < 1 && doc.head) { const st = doc.createElement("style"); st.textContent = "@media screen{html{zoom:" + k.toFixed(3) + ";}}"; doc.head.appendChild(st); }
    }
  };
  sec.querySelector("#fax-print").addEventListener("click", () => {
    lastHtml = "";
    render(); // 押した 時の 最新で（送った 時刻も この 時）
    const date = faxToday();
    try { OrderData.setSetting && OrderData.setSetting(FAX_KEY(date), JSON.stringify({ at: new Date().toISOString(), snap: faxSnapshot(date) })); } catch (e) { /* おぼえられない */ }
    setTimeout(() => window.dispatchEvent(new Event("bento-refresh")), 0); // カード350：上の 確定の 帯の「今日の FAX」も すぐ かえる
    try { frame.contentWindow.focus(); frame.contentWindow.print(); } catch (e) { window.print(); }
    render();
  });
  window.addEventListener("storage", render);
  window.addEventListener("bento-refresh", render);
  setInterval(render, 30000);
  setTimeout(render, 0);
})();

// ---- 🏷 食札に 名前（カード360・11/26 生徒「番号の 下に 名前を 書けば 照らし合わせられる」）----
// 食札は FAX で 弁当屋さん（学校の 外）に 送るので、名前は 先生の OK が 出るまで オフ（はじめは オフ）。事務室だけが 切りかえる
// オンに すると 食札の クラス・番号の となりに 名前（印刷する 見本も すぐ かわる）。見た目は 🎨デザイン
(() => {
  const box = document.getElementById("fax-today");
  if (!box || !OrderData.setLabelNames) return;
  const p = document.createElement("p");
  p.className = "label-names-switch";
  p.style.cssText = "margin:0 0 8px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:14px;";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.id = "office-label-names";
  btn.style.cssText = "min-height:44px;padding:0 14px;font:inherit;font-size:15px;font-weight:bold;border:2px solid #555;border-radius:22px;background:#fff;color:#333;cursor:pointer;";
  const note = document.createElement("span");
  note.id = "office-label-names-note";
  p.append(btn, note);
  box.after(p); // FAX の 箱の すぐ下（箱の 中の ボタンは「🖨 FAX を 印刷」1つだけに しておく・カード348）
  const show = () => {
    const on = OrderData.getLabelNames();
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.textContent = on ? "🏷 食札に 名前：オン（押すと オフ）" : "🏷 食札に 名前：オフ（押すと オン）";
    note.textContent = on ? "⚠ 名前が FAX で 弁当屋さんに 送られます" : "先生の OK が 出るまで オフ（名前は FAX で 学校の 外に 出るため）";
  };
  btn.addEventListener("click", () => {
    if (OrderData.setLabelNames(!OrderData.getLabelNames(), "事務室")) { show(); window.dispatchEvent(new Event("bento-refresh")); }
  });
  window.addEventListener("storage", show);
  show();
})();

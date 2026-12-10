// 弁当屋さんの画面の動き（カード60）
// 注文は data.js（OrderData）から読む。数えるだけで、注文は書きかえない。
// ・選んだ日の注文（取り消しをのぞく）を、品ごと・量（小盛り／普通／大盛り）ごとに数えて、表（案A）と大きな札（案B）の両方に出す
// ・「売り切れにする」で data.js に「止める」の行を足す（足すだけ）。「再開する」も1行足す
//   止めた品は、注文画面で is-soldout・「注文できません」になる
// ・上のタブ（表／大きな札／受け取り）で、見せる中身を切りかえる
// 前提：「選んだ日」は、今日から先で注文が入っている いちばん近い日（無ければ今日）。日付を押すと次の日、長く押すと前の日
// 前提：量を選べない品（からあげだけ・おにぎり）や、量の書いていない前の注文は「普通」に数え、小盛り・大盛りは「—」
// ・「受け取り」のタブ：選んだ日の注文を番号の順に出し、「受け取り済にする」で状態の行を足す（カード82・下の方）
// ・のこり（売れる）弁当：その日の 10:45 より後に事務室が取り消した分を、品の名前の後ろに「のこり〇個」と出す（カード92）
// ・「今日の注文を止める」（shop-stop）：選んだ日の受け付けを止める／再開する（カード63・下の方）
// ※ 項目の名前は仮。生徒の話し合いで決まったら直す

const SHOP_SIZES = ["small", "normal", "large"];
const SHOP_WEEK = ["日", "月", "火", "水", "木", "金", "土"];

// 日付を "2026-11-24" の形にする
function shopKey(d) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

// はじめの日：今日から先で注文が入っている いちばん近い日（無ければ今日）
function firstShopDate() {
  const todayKey = shopKey(new Date());
  const dates = OrderData.getOrders().map((o) => o.date).filter((d) => d >= todayKey).sort();
  return dates[0] || todayKey;
}

let shopDate = firstShopDate();

// 量を選べる品か（メニュー表の なかま が サイド・パン のものは選べない）
const shopMenu = {};
for (const m of OrderData.getMenu()) shopMenu[m.id] = m;

// ---- 表（案A）の行・大きな札（案B）を メニュー表から作る（カード121）----
// HTML に書いた見本の行・札を消して、メニュー表のお弁当の品から 作りなおす（形は 前の HTML と同じ）
// 品の名前の前に 記号（A など）を付ける（作る人は 記号で分かるため）
(() => {
  const menu = OrderData.getMenu().filter((m) => m.shop === "bento");
  if (menu.length === 0) return;
  const label = (m) => (m.code ? m.code + " " : "") + m.name;
  const body = document.getElementById("shop-table-body");
  if (body) {
    body.innerHTML = "";
    for (const m of menu) {
      const tr = document.createElement("tr");
      tr.id = "shop-row-" + m.id;
      tr.dataset.item = m.id;
      tr.innerHTML =
        '<th scope="row" class="col-name"><span class="soldout-tag">売り切れ</span></th>' +
        '<td class="col-num">0</td><td class="col-num">0</td><td class="col-num">0</td><td class="col-num col-total">0</td>' +
        '<td class="col-btn"><button class="shop-soldout" type="button">売り切れにする</button></td>';
      tr.querySelector(".col-name").prepend(label(m));
      const b = tr.querySelector(".shop-soldout");
      b.id = "soldout-" + m.id;
      b.dataset.soldout = m.id;
      body.appendChild(tr);
    }
  }
  const cards = document.getElementById("shop-cards");
  if (cards) {
    cards.innerHTML = "";
    for (const m of menu) {
      const li = document.createElement("li");
      li.className = "shop-card";
      li.id = "shop-card-" + m.id;
      li.dataset.item = m.id;
      li.innerHTML =
        '<h2 class="shop-card-name"><span class="soldout-tag">売り切れ</span></h2>' +
        '<p class="shop-card-total"><strong>0</strong> 個</p>' +
        '<dl class="shop-card-sizes"><div><dt>小盛り</dt><dd>0</dd></div><div><dt>普通</dt><dd>0</dd></div><div><dt>大盛り</dt><dd>0</dd></div></dl>' +
        '<button class="shop-soldout" type="button">売り切れにする</button>';
      li.querySelector(".shop-card-name").prepend(label(m));
      const b = li.querySelector(".shop-soldout");
      b.id = "soldout-card-" + m.id;
      b.dataset.soldout = m.id;
      cards.appendChild(li);
    }
  }
})();
function hasSizes(id) {
  const m = shopMenu[id];
  return !m || (m.category !== "side" && m.shop !== "pan");
}

// 選んだ日の 品ごと・量ごとの数（例：{ karaage: { small: 0, normal: 1, large: 1 } }）
function countByItem(date) {
  const counts = {};
  // その日の分だけを頼む（カード108）
  for (const o of OrderData.getOrdersByDate(date)) {
    if (o.status === OrderData.STATUS.canceled) continue;
    for (const line of o.items) {
      const c = counts[line.id] || (counts[line.id] = { small: 0, normal: 0, large: 0 });
      const size = SHOP_SIZES.includes(line.size) ? line.size : "normal";
      c[size] += line.qty;
    }
  }
  return counts;
}

// 数を書く（0 のときは is-zero。量を選べない品の 小盛り・大盛りは「—」）
function writeNum(el, n, dash) {
  if (!el) return;
  el.textContent = dash ? "—" : n;
  el.classList.toggle("is-zero", dash || n === 0);
}

// カード298：今 見ている日を 部品に 教える（30秒ごと・「🔄 いま 読みなおす」で 今日と この日を 読みなおす）。日を かえたら すぐ 1回 読みなおす
function watchViewDate(date) {
  if (typeof OrderData.setViewDate !== "function" || OrderData.viewDate === date) return;
  const before = OrderData.viewDate;
  OrderData.setViewDate(date);
  if (before && typeof OrderData.refreshToday === "function") OrderData.refreshToday().catch(() => undefined);
}

// 画面ぜんぶを出しなおす
// 📦 作れる数（カード237）：表と 保存は 作れる数.js（事務室と 同じ）。上で選んだ日（shopDate）の分
let shopLimits = null;
function showShopLimits() {
  if (!shopLimits && typeof MakeLimits !== "undefined") {
    shopLimits = MakeLimits.mount(document.getElementById("make-limits"), { getDate: () => shopDate, withStop: false, onChange: () => showShop() });
  }
  if (shopLimits) shopLimits.refresh();
}
// 部品の中で 画面を かえる（カード253：〇〇.html へ 行くと 真っ白になるので、リンクは 使わない）。BentoScreen が 無い所では 何もしない
function shopGo(el, go) {
  if (!el) return;
  el.style.cursor = "pointer";
  el.addEventListener("click", (e) => { e.preventDefault(); if (typeof BentoScreen !== "undefined") go(); });
  el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (typeof BentoScreen !== "undefined") go(); } });
}
// 🏷 食札（shop-labels）：選んでいる日（shopDate）の 食札の画面に かえる（カード124・253）
shopGo(document.getElementById("shop-labels"), () => BentoScreen.go("label", { date: shopDate }));

function showShop() {
  setTimeout(() => window.dispatchEvent(new Event("bento-refresh")), 0); // カード321：上の 確定の 帯（確定.js）も すぐ 出しなおす
  const [y, m, d] = shopDate.split("-").map(Number);
  watchViewDate(shopDate); // カード298
  showShopLimits(); // カード237
  // カード349（11/25 16時50分 先生「ポイントカードの 承認ボタンを 弁当屋から 事務室側に」）：弁当屋さんの 画面には 承認待ちの 一覧を 出さない（承認は 事務室だけ）
  const dateEl = document.getElementById("shop-date");
  if (dateEl) dateEl.textContent = m + "月" + d + "日（" + SHOP_WEEK[new Date(y, m - 1, d).getDay()] + "）";

  const counts = countByItem(shopDate);
  const stops = OrderData.getStops(shopDate);
  // カード326：まとめの上限（3種で6食）・🐔 とり天なし で 売り切れの 品も 表に「売り切れ（3種で6食）」「🐔 とり天なし」
  const sold = typeof MakeLimits !== "undefined" && MakeLimits.soldWhy ? MakeLimits.soldWhy(shopDate) : {};
  // のこり（売れる）弁当：その日の 10:45 より後に事務室が取り消した分（カード92）
  const leftovers = OrderData.getLeftovers ? OrderData.getLeftovers(shopDate) : {};
  const total = { small: 0, normal: 0, large: 0 };

  // 表（案A）の行と、大きな札（案B）の札は、data-item で品が分かる
  const ids = new Set([...document.querySelectorAll("[data-item]")].map((el) => el.dataset.item));
  for (const id of ids) {
    const c = counts[id] || { small: 0, normal: 0, large: 0 };
    const dash = !hasSizes(id);
    const sum = c.small + c.normal + c.large;
    for (const s of SHOP_SIZES) total[s] += c[s];

    // 表（案A）：小盛り・普通・大盛り・合計 の順のます
    const row = document.getElementById("shop-row-" + id);
    if (row) {
      const cells = row.querySelectorAll("td.col-num");
      writeNum(cells[0], c.small, dash);
      writeNum(cells[1], c.normal, false);
      writeNum(cells[2], c.large, dash);
      writeNum(cells[3], sum, false);
      row.classList.toggle("is-soldout", !!stops[id] || !!sold[id]);
      const tag = row.querySelector(".soldout-tag");
      if (tag) tag.textContent = sold[id] || "売り切れ";
    }
    // 大きな札（案B）
    const card = document.getElementById("shop-card-" + id);
    if (card) {
      const big = card.querySelector(".shop-card-total strong");
      if (big) big.textContent = sum;
      const parts = card.querySelectorAll(".shop-card-sizes > div");
      SHOP_SIZES.forEach((s, i) => {
        if (!parts[i]) return;
        const isDash = dash && s !== "normal";
        parts[i].querySelector("dd").textContent = isDash ? "—" : c[s];
        parts[i].classList.toggle("is-zero", isDash || c[s] === 0);
      });
      card.classList.toggle("is-soldout", !!stops[id] || !!sold[id]);
      const ctag = card.querySelector(".soldout-tag");
      if (ctag) ctag.textContent = sold[id] || "売り切れ";
    }
    // 「のこり〇個」の札（品の名前の後ろ。leftover-tag。0 のときは かくす。見た目は 🎨デザイン にお願いしたい）
    for (const nameEl of [row && row.querySelector(".col-name"), card && card.querySelector(".shop-card-name")]) {
      if (!nameEl) continue;
      let tag = nameEl.querySelector(".leftover-tag");
      if (!tag && leftovers[id]) {
        tag = document.createElement("span");
        tag.className = "leftover-tag";
        nameEl.appendChild(tag);
      }
      if (tag) {
        tag.hidden = !leftovers[id];
        tag.textContent = "のこり" + (leftovers[id] || 0) + "個";
      }
    }
  }

  // 合計（data-total）。表にも札にもあるので、印で全部に入れる
  const all = total.small + total.normal + total.large;
  for (const el of document.querySelectorAll("[data-total]")) {
    el.textContent = el.dataset.total === "all" ? all : total[el.dataset.total] || 0;
  }

  // 「売り切れにする」／「再開する」のボタン（表と札の両方）
  for (const btn of document.querySelectorAll(".shop-soldout[data-soldout]")) {
    const stopped = !!stops[btn.dataset.soldout];
    btn.textContent = stopped ? "再開する" : "売り切れにする";
    btn.setAttribute("aria-pressed", stopped ? "true" : "false");
  }

  // 🧾 受け取り（カード82）も、同じ日で出しなおす
  showPickup();
  // 📅 カレンダーも、選んだ日に合わせる（カード90）
  if (typeof OrderCalendar !== "undefined") OrderCalendar.refresh();
  // 💴 売り上げ（カード84）
  showSales();
  // ⏸ 今日の注文を止める（カード63）
  showShopStop();
}

// ---- ⏸ 今日の注文を止める／再開する（カード63）----
// 選んだ日の受け付けを止める（data.js の setClosed に1行足す・足すだけ）。事務室で止めた日も ここで分かる
// 止めているあいだは shop-stop に is-stopped・文字は「▶ 注文を再開する」、下の帯 shop-stopped を出す（見た目は 59・71番）
function showShopStop() {
  const btn = document.getElementById("shop-stop");
  if (!btn) return;
  const closed = OrderData.getClosed(shopDate);
  const [, m, d] = shopDate.split("-").map(Number);
  const dayName = shopDate === shopKey(new Date()) ? "今日" : m + "月" + d + "日";
  btn.classList.toggle("is-stopped", !!closed);
  btn.setAttribute("aria-pressed", closed ? "true" : "false");
  btn.textContent = closed ? "▶ 注文を再開する" : "⏸ " + dayName + "の注文を止める";
  const band = document.getElementById("shop-stopped");
  if (band) {
    band.hidden = !closed;
    if (closed) band.textContent = "⏸ いま、" + dayName + "の注文を止めています" + (closed.by ? "（" + closed.by + "が止めました）" : "") + "。注文画面では「注文できません」と出ます";
  }
}

const shopStopBtn = document.getElementById("shop-stop");
if (shopStopBtn) {
  shopStopBtn.addEventListener("click", () => {
    if (OrderData.setClosed(shopDate, !OrderData.getClosed(shopDate), "弁当屋さん")) showShop();
  });
}

// 「売り切れにする」／「再開する」：止める・再開する の行を1行足す
for (const btn of document.querySelectorAll(".shop-soldout[data-soldout]")) {
  btn.addEventListener("click", () => {
    const id = btn.dataset.soldout;
    const stopped = !!OrderData.getStops(shopDate)[id];
    if (OrderData.setStop(shopDate, id, !stopped)) showShop();
  });
}

// 日付の左右に「◀ 前の日」「次の日 ▶」（カード196・11/19 夜「押すと進むだけ・長押しで戻るのは 隠し機能すぎる」）
// ・日付を押す・長押しで 日が変わる動きは やめた（日付は 見るだけ）
// ・前提：ボタンは ここで作り、見た目は 今の 日付の札（.shop-date[role="button"]）を そのまま使う（🎨デザイン に「次に話し合うこと」でお願い）
// ・前提：カードの「日付を押すとカレンダーで選ぶ」は「あってよい」なので 作らない（選ぶものを減らす）
const shopDateEl = document.getElementById("shop-date");
if (shopDateEl) {
  const step = (days) => {
    const [y, m, d] = shopDate.split("-").map(Number);
    shopDate = shopKey(new Date(y, m - 1, d + days));
    showShop();
  };
  const makeStep = (id, text, label, days) => {
    const b = document.createElement("button");
    b.type = "button";
    b.id = id;
    b.className = "shop-date shop-date-step";
    b.setAttribute("role", "button"); // 日付の札と同じ見た目（.shop-date[role="button"]）にするため
    b.setAttribute("aria-label", label);
    b.textContent = text;
    b.style.padding = "0 10px"; // スマホ（390px）でも 3つが 1行に入るように 少し細く
    b.addEventListener("click", () => step(days));
    return b;
  };
  const nav = document.createElement("div");
  nav.className = "shop-date-nav";
  nav.id = "shop-date-nav";
  nav.style.cssText = "display:inline-flex;align-items:center;gap:4px;max-width:100%;";
  shopDateEl.before(nav);
  nav.append(makeStep("shop-date-prev", "◀ 前の日", "前の日にする", -1), shopDateEl, makeStep("shop-date-next", "次の日 ▶", "次の日にする", +1));
  shopDateEl.setAttribute("aria-live", "polite"); // 日が変わったことを 読み上げでも 分かるように
}

// ---- 見方のタブ（📋 表／🔢 大きな札／🧾 受け取り）----
// タブ（role="tab"）を押すと、その中身（aria-controls の panel-〇〇）だけを出す
const shopTabs = [...document.querySelectorAll('.shop-tabs [role="tab"]')];
function selectShopTab(tab) {
  for (const t of shopTabs) {
    const on = t === tab;
    t.setAttribute("aria-selected", on ? "true" : "false");
    t.tabIndex = on ? 0 : -1;
    const panel = document.getElementById(t.getAttribute("aria-controls"));
    if (panel) panel.hidden = !on;
  }
}
shopTabs.forEach((tab, i) => {
  tab.addEventListener("click", () => selectShopTab(tab));
  tab.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const next = shopTabs[(i + (e.key === "ArrowRight" ? 1 : -1) + shopTabs.length) % shopTabs.length];
    selectShopTab(next);
    next.focus();
  });
});
// カード311（11/25 事務室の先生「『表』の画面だけは必要」）：開いたら いつも「📋 表」から（前は 大きな札〔案B〕から）
const firstShopTab = document.getElementById("view-table") || shopTabs.find((t) => t.getAttribute("aria-selected") === "true") || shopTabs[0];
if (firstShopTab) selectShopTab(firstShopTab);

// ---- 🧾 受け取り（カード82）----
// 選んだ日の注文（取り消しをのぞく）を、控えの番号の順に並べる。「受け取り済にする」で状態の行を1行足す（28番と同じ・足すだけ）
// 生徒の「注文したもの」にも「受け取り済」と出る。番号で探す欄（pickup-search）に番号を入れると、その番号の行だけを出す
// （カード119から：受け取り済は タイルを1回押す。まちがえたときは 5秒だけ「元にもどす」。下の「受け取りを速く」）
// 前提：パン売り場で受け取るので、お弁当とパンの両方の注文を出す
// 前提：「クラス＋出席番号」は、ログイン（見本）の名前を出す（無いときは「（名前なし）」。本物の名前は使わない）
function pickupName(size) {
  return size && size !== "normal" && OrderData.SIZE_NAMES ? OrderData.SIZE_NAMES[size] || "" : "";
}

// ---- 受け取りを速く・電波が弱くても（カード119）----
// ・まだ受け取っていない注文を 番号のタイル（pickup-row）で番号順に並べる。タイルを1回押すと受け取り済
//   （押した瞬間に灰色になって 下へ。5秒だけ「元にもどす」pickup-undo）。受け取り済のタイルは 下に灰色で並ぶ
// ・テンキー（pickup-pad）：番号を押すと、そのタイルに すぐ飛んで光る（is-found）。QR（106番）でも同じ
// ・電波が切れていても押せる：押したら すぐ この画面に書き、送る分は data.js にためて「📶 送る待ち 〇件」（pickup-outbox）。
//   つながったら 自動で送る（online のとき・10秒ごと）
// ・番号・品・量・金額を大きく。クラス・名前は SHOP_SHOW_NAME で 小さく出す（"small"）／出さない（"none"）
// 前提：まちがえて押して 5秒をすぎたときは、事務室の画面で直す（受け取り済のタイルは押しても何もしない）
// 前提：テンキー・送る待ち・元にもどす の場所が無いときは ここで最小限に作る（見た目は 🎨デザイン・120番）
const SHOP_SHOW_NAME = "small";
// 【カード201・11/19 夜 決定⑥】渡すときの 本人確認：タイルに 小さく「クラス 名前」（例「1年1組 架空 太郎」）
// ・事務室が 代わりに入れた注文（enteredBy）は 名前が無いので「1年1組 3番（代理）」
// ・前提：クラス・名前が 分けて無い 前の注文は、今までどおり person（「1年1組 3番 名前」）をそのまま
function pickupWho(o) {
  const cls = o.personClass || "";
  if (o.enteredBy) return (o.person || [cls, o.personNumber ? o.personNumber + "番" : ""].filter(Boolean).join(" ") || "（名前なし）") + "（代理）";
  if (cls && o.personName) return cls + " " + o.personName;
  return o.person || "（名前なし）";
}
// 【カード201・決定⑩】QR で読むボタン（106番）を 出すか。はじめは "off"（本物の部品で「QR を読む部品が読みこめませんでした」が出ないように）
// アドレスの ?qrscan=on や スイッチ.js（QR_SCAN）で 出せる。作ったものは 消さない
const QR_SCAN = "off";
const qrScanOn = typeof Switches === "undefined" ? QR_SCAN === "on" : Switches.on("QR_SCAN", QR_SCAN);
const UNDO_MS = 5000;
let undoTimer = 0;
let foundTimer = 0;

// ---- 🏫 職員室へ届ける（カード140・11/18 夜 先生「先生の弁当は職員室まで運ぶ」）----
// 先生の分を 番号のタイルとは別にまとめる（staff-delivery ＞ staff-list）。1人分：No.・先生の名前・品・「届けた」（staff-done-〇）
// 「届けた」を1回押すと 受け取り済（元にもどす は 生徒と同じ）。先生の分は「来なかった」にしない（data.js）
// 場所が無ければ 受け取りのタイル（pickup-list）の上に いちばん少しの形で作る（見た目は 🎨デザイン にお願い）
function showStaffDelivery(staff, pickupList) {
  let box = document.getElementById("staff-delivery");
  if (!box) {
    if (staff.length === 0) return;
    box = document.createElement("section");
    box.className = "staff-delivery";
    box.id = "staff-delivery";
    box.setAttribute("aria-labelledby", "staff-delivery-title");
    box.innerHTML = '<h3 id="staff-delivery-title">🏫 職員室へ届ける</h3><ul class="staff-list" id="staff-list"></ul>';
    pickupList.before(box);
  }
  box.hidden = staff.length === 0;
  const ul = document.getElementById("staff-list");
  ul.innerHTML = "";
  for (const o of staff) {
    const done = o.status === OrderData.STATUS.received;
    const li = document.createElement("li");
    li.className = "staff-row" + (done ? " is-done" : "");
    li.id = "staff-row-" + o.no;
    const items = o.items.map((l) => l.name + (pickupName(l.size) ? "（" + pickupName(l.size) + "）" : "") + " ×" + l.qty).join("、");
    li.textContent = "No." + o.no + "　" + (o.personName || o.person || "先生") + "　" + items + "　";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "staff-done";
    btn.id = "staff-done-" + o.no;
    btn.textContent = done ? "✓ 届けた" : "届けた";
    btn.disabled = done;
    btn.addEventListener("click", () => { if (!done) receiveOrder(o); });
    li.appendChild(btn);
    ul.appendChild(li);
  }
}

function showPickup() {
  const list = document.getElementById("pickup-list");
  if (!list) return; // 受け取りの場所が無いページ
  const all = OrderData.getOrdersByDate(shopDate) // その日の分だけを頼む（カード108）
    .filter((o) => o.status !== OrderData.STATUS.canceled)
    // まだの注文を先に（番号順）、受け取り済は あとに（カード119）
    .sort((a, b) => (a.status === OrderData.STATUS.received) - (b.status === OrderData.STATUS.received) || a.no - b.no);
  // みんなの ポイントを 1回だけ 数える（カード211・前は タイル1枚ごとに getPoints で ぜんぶの注文を 見なおしていた）
  const pointsMap = OrderData.getPointsMap ? OrderData.getPointsMap() : null;
  // カード396（役の通し 5回目 A2）：承認された 200円引きは 引いたあとの 金額（注文・事務室・受付表と 同じ）
  const discounts396 = OrderData.getPointDiscounts ? OrderData.getPointDiscounts() : {};
  const pointsOf = (person) => (pointsMap && OrderData.personKey ? pointsMap[OrderData.personKey(person)] || 0 : OrderData.getPoints(person));
  // 先生の分（buyer: "staff"）は 番号のタイルに入れず、「🏫 職員室へ届ける」に分ける（カード140）
  const orders = all.filter((o) => o.buyer !== "staff");
  showStaffDelivery(all.filter((o) => o.buyer === "staff"), list);
  list.innerHTML = "";
  let done = 0;
  // カード343：品の 前に 食札と 同じ 記号（「CC かつカレー」）。食札と 照らし合わせやすく
  const pickupCode = {};
  for (const m of OrderData.getMenu()) if (m.code) pickupCode[m.id] = m.code;
  // カード397（役の通し 5回目 B1）：同じ No（同じ人の 同じ日の 注文・カード377）は 1行に まとめる。人数は No の 数（388 の 今日の控え・受付表と 同じ）
  // まとめた 行は：品は ぜんぶ・金額は 足した 数（200円引きは 引いたあと）・押すと まだの 注文を ぜんぶ 受け取り済に
  const groups397 = [];
  const byNo397 = {};
  for (const x of orders) {
    const key = x.no != null && x.no !== "" ? "no:" + x.no : "id:" + x.id;
    if (!byNo397[key]) { byNo397[key] = []; groups397.push(byNo397[key]); }
    byNo397[key].push(x);
  }
  const isRecv397 = (x) => x.status === OrderData.STATUS.received;
  groups397.sort((a, b) => (a.every(isRecv397) - b.every(isRecv397)) || (Number(a[0].no) || 0) - (Number(b[0].no) || 0));
  for (const g of groups397) {
    const pending397 = g.filter((x) => !isRecv397(x));
    const o = Object.assign({}, g[0], {
      items: [].concat(...g.map((x) => x.items || [])),
      // 金額は まだ 払っていない 分（1つ目だけ 先に 受け取り済の 日に 2回 もらわない）。ぜんぶ 済なら ぜんぶの 合計
      totalPrice: (pending397.length ? pending397 : g).reduce((s, x) => s + (Number(x.totalPrice) || 0), 0),
      status: pending397.length ? (pending397.find((x) => x.status === OrderData.STATUS.noshow) || pending397[0]).status : OrderData.STATUS.received,
    });
    const disc397 = (pending397.length ? pending397 : g).reduce((s, x) => s + Number(discounts396[x.id] || 0), 0);
    const isDone = o.status === OrderData.STATUS.received;
    if (isDone) done += 1;
    const li = document.createElement("li");
    li.className = "pickup-row pickup-tile" + (isDone ? " is-done" : "");
    if (!document.getElementById("pickup-row-" + o.no)) li.id = "pickup-row-" + o.no;
    li.dataset.no = o.no;
    const span = (cls, text) => {
      const s = document.createElement("span");
      s.className = cls;
      if (text !== undefined) s.textContent = text;
      return s;
    };
    const itemsEl = span("pickup-items");
    o.items.forEach((l, i) => {
      if (i > 0) itemsEl.append("、");
      const one = span("pickup-item"); // 1品ずつ（途中で 折りかえさない・カード343）
      if (pickupCode[l.id]) one.append(span("pickup-code", pickupCode[l.id]));
      one.append(l.name);
      if (pickupName(l.size)) {
        const label = span("size-label", pickupName(l.size));
        label.dataset.size = l.size;
        one.append(label);
      }
      one.append(" ×" + l.qty);
      itemsEl.append(one);
    });
    // タイルぜんたいが ボタン（1回押すと受け取り済）
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "pickup-done";
    if (li.id) btn.id = "pickup-done-" + o.no;
    btn.dataset.no = o.no;
    btn.setAttribute("aria-pressed", isDone ? "true" : "false");
    // 「来なかった」（13:00 を過ぎた・カード97）の注文は、まちがいなら「受け取り済」に直せる（「直した」記録が残る）
    const noshow = o.status === OrderData.STATUS.noshow;
    if (noshow) li.classList.add("is-noshow");
    btn.textContent = isDone ? "✓ 受け取り・支払い済" : noshow ? "来なかった → 受け取り・支払い済に直す" : "受け取り・支払い済にする";
    if (isDone) btn.disabled = true;
    const receive = () => { if (!isDone) receiveOrders(pending397, (x) => (x.status === OrderData.STATUS.noshow ? { fix: true, by: "弁当屋さん" } : undefined)); };
    btn.addEventListener("click", (e) => { e.stopPropagation(); receive(); });
    if (!isDone) {
      li.tabIndex = 0;
      li.setAttribute("role", "button");
      li.setAttribute("aria-label", "No." + o.no + " を受け取り・支払い済にする");
      li.addEventListener("click", receive);
      li.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); receive(); } });
    }
    const parts = [span("pickup-no", "No." + o.no)];
    if (SHOP_SHOW_NAME !== "none") parts.push(span("pickup-who", pickupWho(o)));
    // 先生の注文（buyer: "staff"）は その場では払わないので、値段のかわりに「月末に請求」（カード138）
    // カード396：200円引きの 注文は、もらう 金額（引いたあと）を 大きく、その下に 小さく「ポイント −200円」
    const yen396 = (n) => Number(n || 0).toLocaleString("ja-JP") + "円";
    const disc396 = o.buyer === "staff" ? 0 : disc397;
    const priceEl = span("pickup-price", o.buyer === "staff" ? "月末に請求" : yen396(Math.max(0, o.totalPrice - disc396)));
    if (disc396) {
      priceEl.classList.add("has-discount");
      priceEl.append(span("pickup-discount", "ポイント −" + yen396(disc396)));
    }
    parts.push(itemsEl, priceEl, btn);
    li.append(...parts);
    // 🎉 特典を使った（カード111・123）：その人のポイントが 20（POINT_USE）以上なら出す。押すと「20ポイント使った」の行を足す（足すだけ）
    // 前提：名前の無い注文には出さない（だれのポイントか分からないため）
    const need = typeof POINT_USE === "undefined" ? 20 : POINT_USE;
    const points = o.person && OrderData.getPoints ? pointsOf(o.person) : 0;
    if (points >= need) {
      const use = document.createElement("button");
      use.type = "button";
      use.className = "point-use";
      use.id = "point-use-" + o.no;
      use.textContent = "🎉 特典を使った（" + points + "ポイント）";
      use.addEventListener("click", (e) => {
        e.stopPropagation();
        if (!OrderData.usePoints(o.person, "弁当屋さん")) return;
        const msg = document.getElementById("pickup-scan-result");
        if (msg) msg.textContent = "🎉 " + o.person + " が特典を使いました（" + need + "ポイント へらしました・のこり " + OrderData.getPoints(o.person) + "）";
        showShop();
      });
      li.appendChild(use);
    }
    list.appendChild(li);
  }
  if (orders.length === 0) {
    const li = document.createElement("li");
    li.className = "pickup-empty";
    li.textContent = "この日の注文は、まだありません";
    list.appendChild(li);
  }
  const count = document.getElementById("pickup-count");
  if (count) {
    count.innerHTML = "受け取り済 <strong></strong> ／ " + groups397.length + "人"; // カード397：人数は No の 数
    count.querySelector("strong").textContent = done;
  }
  filterPickup();
  showOutbox();
}

// 受け取り済にする（すぐ この画面に書いて、送る分は ためる）。5秒だけ「元にもどす」
// ---- 🔈 受け取り済の音（カード103・138）----
// 注文画面と同じ「ピロン」。鳴らすかは 注文画面と同じ設定（スイッチの SOUND ＞ 🔈／🔇 でおぼえた値 ＞ 鳴らさない）
// 前提：弁当屋さんの画面は app.js を読まないので、ここに小さく書いた
let shopAudio = null;
function shopSoundOn() {
  try {
    if (typeof Switches !== "undefined") return Switches.get("SOUND", "off") === "on";
    const sw = JSON.parse(localStorage.getItem("bento-switches") || "{}");
    if (sw.SOUND) return sw.SOUND === "on";
  } catch (e) { /* そのまま */ }
  return (OrderData.getSetting ? OrderData.getSetting("sound") : "") === "on";
}
function playDoneSound() {
  if (!shopSoundOn()) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!shopAudio) shopAudio = new AC();
    if (shopAudio.state === "suspended") shopAudio.resume();
    const t = shopAudio.currentTime;
    const note = (hz, start, len) => {
      const osc = shopAudio.createOscillator();
      const gain = shopAudio.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(hz, t + start);
      gain.gain.setValueAtTime(0.0001, t + start);
      gain.gain.exponentialRampToValueAtTime(0.16, t + start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + start + len);
      osc.connect(gain).connect(shopAudio.destination);
      osc.start(t + start);
      osc.stop(t + start + len + 0.02);
    };
    note(880, 0, 0.12);
    note(1320, 0.11, 0.18); // ピロン
    return true;
  } catch (e) {
    return false; // 音が出せないブラウザでも、受け取りは止めない
  }
}

function receiveOrder(o, extra) {
  receiveOrders([o], () => extra);
}
// カード397：同じ No の 注文を まとめて 受け取り済に（音・元にもどす は 1回）
function receiveOrders(list, extraOf) {
  const changed = [];
  for (const o of list) {
    const before = o.status;
    if (!OrderData.addStatus(o.id, OrderData.STATUS.received, extraOf ? extraOf(o) : undefined)) continue;
    OrderData.queueSend({ orderId: o.id, status: OrderData.STATUS.received, at: new Date().toISOString() });
    changed.push({ o: o, before: before });
  }
  if (!changed.length) return;
  playDoneSound();
  showShop();
  showUndo(changed);
  sendNow();
}

function pickupBox(id, cls, tag) {
  let el = document.getElementById(id);
  if (el) return el;
  const bar = document.querySelector(".pickup-bar");
  if (!bar) return null;
  el = document.createElement(tag || "p");
  el.className = cls;
  el.id = id;
  bar.after(el);
  return el;
}

function showUndo(changed) {
  const o = changed[0].o;
  const box = pickupBox("pickup-undo", "pickup-undo", "div");
  if (!box) return;
  box.innerHTML = "";
  box.hidden = false;
  box.setAttribute("role", "status");
  const text = document.createElement("span");
  text.textContent = "No." + o.no + " を受け取り・支払い済にしました ";
  const undo = document.createElement("button");
  undo.type = "button";
  undo.className = "pickup-undo-btn";
  undo.textContent = "元にもどす";
  undo.addEventListener("click", () => {
    clearTimeout(undoTimer);
    box.hidden = true;
    let undone = 0;
    for (const c of changed) {
      if (!OrderData.addStatus(c.o.id, c.before)) continue;
      OrderData.queueSend({ orderId: c.o.id, status: c.before, at: new Date().toISOString(), undo: true });
      undone += 1;
    }
    if (undone) {
      showShop();
      sendNow();
    }
  });
  box.append(text, undo);
  clearTimeout(undoTimer);
  undoTimer = setTimeout(() => { box.hidden = true; }, UNDO_MS);
}

// その番号のタイルに飛んで 光らせる（テンキー・QR）。見つかったら true
function highlightTile(no) {
  const row = document.getElementById("pickup-row-" + no);
  for (const r of document.querySelectorAll("#pickup-list .is-found")) r.classList.remove("is-found");
  if (!row) return false;
  row.hidden = false;
  row.classList.add("is-found");
  // 「動きを減らす」設定のときは、すっと動かさずに すぐ移る（カード139）
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  row.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
  clearTimeout(foundTimer);
  foundTimer = setTimeout(() => row.classList.remove("is-found"), 4000);
  return true;
}

// 📶 送る待ち
function showOutbox() {
  const n = OrderData.getOutbox ? OrderData.getOutbox().length : 0;
  const badge = pickupBox("pickup-outbox", "pickup-outbox");
  if (!badge) return;
  badge.hidden = n === 0;
  badge.textContent = "📶 送る待ち " + n + "件" + (navigator.onLine === false ? "（電波がつながったら 自動で送ります）" : "");
}

function sendNow() {
  if (!OrderData.flushOutbox) return;
  OrderData.flushOutbox().then(showOutbox);
}
window.addEventListener("online", sendNow);
window.addEventListener("offline", showOutbox);
setInterval(sendNow, 10000);

// テンキー（pickup-pad）。無ければ 受け取りのタイルの上に作る
// カード195（11/19 夜・スマホで テンキーが 番号のタイルを かくして「受け取り済にする」が押せなかった）：
// ・テンキーの いちばん上に「⌨ しまう／⌨ 出す」（pickup-pad-toggle）。しまうと キーと表示を かくし、このボタンだけ のこる
// ・番号を入れて そのタイルに飛んだら、テンキーは 自動で しまう（しまってから飛ぶので、光ったタイルが テンキーに かぶらない）
// ・前提：「1」を押したとき 12番・13番… もあるなら、まだ しまわない（2けためを 待つ）。ほかに続く番号が無くなったら しまう
// ・前提：「出す」を押したら、前に入れた番号は 消して はじめから入れられるようにする
// ・前提：見た目は 今のクラス（pad-key）を使い、ボタンの はば・高さだけ ここで決めた（🎨デザイン に「次に話し合うこと」でお願い）
(() => {
  const list = document.getElementById("pickup-list");
  if (!list) return;
  let pad = document.getElementById("pickup-pad");
  if (!pad) {
    pad = document.createElement("div");
    pad.className = "pickup-pad";
    pad.id = "pickup-pad";
    pad.setAttribute("role", "group");
    pad.setAttribute("aria-label", "番号を押して探す");
    list.before(pad);
  }
  let typed = "";
  let padWait = 0; // 2けためを 待つ タイマー（カード225）
  const PAD_WAIT_MS = 1500;
  let display = null; // 入れている番号を出す所
  let showTyped = () => {};
  let keyArea = []; // しまうときに かくす所（表示とキー）

  // 「⌨ しまう／出す」
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "pad-key pickup-pad-toggle";
  toggle.id = "pickup-pad-toggle";
  toggle.style.cssText = "display:block;width:100%;min-height:48px;margin:0 0 var(--sp-2, 8px);font-size:var(--fs-m, 16px);";
  function setPadOpen(open) {
    for (const el of keyArea) el.style.display = open ? "" : "none";
    pad.classList.toggle("is-collapsed", !open);
    toggle.textContent = open ? "⌨ テンキーを しまう" : "⌨ テンキーを 出す";
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
  }
  toggle.addEventListener("click", () => {
    const open = pad.classList.contains("is-collapsed");
    if (open) { typed = ""; showTyped(); }
    setPadOpen(open);
  });
  pad.prepend(toggle);

  // カード318：スマホで テンキーが 画面の下に 固定の とき
  // ・テンキーの 高さ ぶん 下に 余白（いちばん下の 注文と「受け取り・支払い済にする」が テンキーの 上まで スクロールできる）
  // ・📣 は テンキーの「⌨ しまう／出す」の 右に ならべる（テンキーの キーに かさならない）
  const padSpace = () => {
    const fixed = getComputedStyle(pad).position === "fixed" && pad.getClientRects().length > 0;
    const h = fixed ? Math.ceil(pad.getBoundingClientRect().height) : 0;
    if (h) document.body.style.setProperty("padding-bottom", h + 16 + "px", "important");
    else document.body.style.removeProperty("padding-bottom");
    const r = document.getElementById("report-open");
    const side = r && r.style.position === "fixed";
    toggle.style.width = h && side ? "calc(100% - " + (r.offsetWidth + 8) + "px)" : "100%";
    if (side) r.style.bottom = h ? h - toggle.offsetTop - (toggle.offsetHeight + r.offsetHeight) / 2 + "px" : "16px";
  };
  if (typeof ResizeObserver === "function") new ResizeObserver(padSpace).observe(pad);
  window.addEventListener("resize", padSpace);
  setTimeout(padSpace, 0); // 📣（報告.js）が できたあと

  // 入れた番号の タイルが あるか・まだ 続く番号（12番・13番 など）が あるか
  function pressed(k) {
    if (k === "clear") typed = "";
    else if (k === "back") typed = typed.slice(0, -1);
    else if (typed.length < 3) typed += k;
    showTyped();
    if (!typed) return;
    const no = String(Number(typed));
    const found = !!document.getElementById("pickup-row-" + no);
    const longer = [...list.querySelectorAll(".pickup-row[data-no]")].some((r) => r.dataset.no !== no && r.dataset.no.startsWith(no));
    clearTimeout(padWait);
    if (found && !longer && /^[0-9]$/.test(k)) setPadOpen(false); // しまってから飛ぶ（タイルが テンキーに かくれない）
    else if (found && longer && /^[0-9]$/.test(k)) {
      // 「1」のとき 10〜13番も あると 2けためを 待つ。少し（PAD_WAIT_MS）待っても 次が来なければ しまって 1番へ（カード225 ⑰）
      const want = typed;
      padWait = setTimeout(() => { if (typed === want) { setPadOpen(false); highlightTile(Number(want)); } }, PAD_WAIT_MS);
    }
    highlightTile(Number(typed));
  }

  // 🎨デザイン のテンキー（.pad-key・data-key="0"〜"9"／"clear"／"back"・表示 pickup-pad-display）が HTML にあれば、それを使う
  // （カード137：前は その中に もう1つ作っていて、テンキーが2つ出ていた）
  const designKeys = [...pad.querySelectorAll(".pad-key[data-key]")];
  if (designKeys.length > 0) {
    display = document.getElementById("pickup-pad-display");
    if (display) display.textContent = "";
    showTyped = () => { if (display) display.textContent = typed; };
    keyArea = [display, pad.querySelector(".pickup-pad-keys")].filter(Boolean);
    for (const b of designKeys) b.addEventListener("click", () => pressed(b.dataset.key));
    setPadOpen(true);
    return;
  }
  const show = document.createElement("output");
  show.className = "pickup-pad-no";
  show.id = "pickup-pad-no";
  show.textContent = "No.";
  showTyped = () => { show.textContent = "No." + typed; };
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "クリア", "0", "←"];
  const grid = document.createElement("div");
  grid.className = "pickup-pad-keys";
  for (const k of keys) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "pickup-pad-key";
    b.textContent = k;
    b.dataset.key = k;
    b.addEventListener("click", () => pressed(k === "クリア" ? "clear" : k === "←" ? "back" : k));
    grid.appendChild(b);
  }
  pad.append(show, grid);
  keyArea = [show, grid];
  setPadOpen(true);
})();
// ---- 💴 売り上げ（カード84）----
// 受け取り済の注文の金額の合計。選んだ日（sales-day）と、その日の月（sales-month）
// 前提：売り上げは「受け取り済」になった注文だけ（お金は受け取るときに払うため）。日・月は 受け取る日（注文の date）で数える
function showSales() {
  const dayEl = document.getElementById("sales-day");
  const monthEl = document.getElementById("sales-month");
  if (!dayEl && !monthEl) return; // 売り上げの場所が無いページ
  const month = shopDate.slice(0, 7); // "2026-11"
  let day = 0;
  let mon = 0;
  // 【案】先生の分（buyer: "staff"・月末に請求）を 売り上げに入れるか（カード151・スイッチの STAFF_IN_SALES）
  // 入れないときは、売り上げから除いて「先生の分（月末に請求）〇円」を 下に別に出す（sales-staff）
  // 11/19 夜の決定⑦（カード200）：はじめは 入れない（スイッチ.js が無い画面・本物の部品でも 入れない）
  const staffIn = typeof Switches !== "undefined" && Switches.on("STAFF_IN_SALES", false);
  let staffDay = 0;
  let staffMon = 0;
  // 先生の分（月末に請求）は、事務室の 月末の請求と 同じ数え方（取り消し以外 ぜんぶ）にそろえる（カード225・Mac 添削 ②）。売り上げは 受け取り済だけ
  for (const o of OrderData.getOrders()) {
    if (o.status === OrderData.STATUS.canceled) continue;
    const isStaff = !staffIn && o.buyer === "staff";
    if (isStaff) {
      if (o.date === shopDate) staffDay += o.totalPrice;
      if (String(o.date).slice(0, 7) === month) staffMon += o.totalPrice;
      continue;
    }
    if (o.status !== OrderData.STATUS.received) continue;
    if (o.date === shopDate) day += o.totalPrice;
    if (String(o.date).slice(0, 7) === month) mon += o.totalPrice;
  }
  if (dayEl) dayEl.textContent = day.toLocaleString("ja-JP");
  if (monthEl) monthEl.textContent = mon.toLocaleString("ja-JP");
  // 見出し（「今日」「今月（11月）」）も、選んだ日に合わせる
  const labels = document.querySelectorAll("#sales .sales-label");
  const [, m, d] = shopDate.split("-").map(Number);
  const isToday = shopDate === shopKey(new Date());
  if (labels[0]) labels[0].textContent = isToday ? "今日" : m + "月" + d + "日";
  if (labels[1]) labels[1].textContent = month === shopKey(new Date()).slice(0, 7) ? "今月（" + m + "月）" : m + "月";
  showStaffSales(!staffIn, staffDay, staffMon, labels);
}

// 先生の分（月末に請求）を 売り上げの下に別に出す（カード151）。場所が無ければ 売り上げの箱の下に いちばん少しの形で作る（見た目は 🎨デザイン にお願い）
function showStaffSales(show, staffDay, staffMon, labels) {
  let el = document.getElementById("sales-staff");
  if (!el) {
    if (!show) return;
    const boxes = document.querySelector("#sales .sales-boxes");
    if (!boxes) return;
    el = document.createElement("p");
    el.className = "sales-staff";
    el.id = "sales-staff";
    boxes.after(el);
  }
  el.hidden = !show;
  if (!show) return;
  const dayName = labels[0] ? labels[0].textContent : "この日";
  const monName = labels[1] ? labels[1].textContent : "この月";
  el.textContent = "🏫 先生の分（月末に請求）　" + dayName + " " + staffDay.toLocaleString("ja-JP") + "円・" + monName + " " + staffMon.toLocaleString("ja-JP") + "円";
}

// 番号で探す（数字だけを見る。空なら全部）
const pickupSearch = document.getElementById("pickup-search");
function filterPickup() {
  if (!pickupSearch) return;
  const no = pickupSearch.value.replace(/[^0-9０-９]/g, "").replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  for (const li of document.querySelectorAll("#pickup-list .pickup-row")) {
    li.hidden = no !== "" && li.dataset.no !== String(Number(no));
  }
}
if (pickupSearch) pickupSearch.addEventListener("input", filterPickup);

// ---- 📷 QR を読む（カード106）----
// 「受け取り」の「📷 QR を読む」（pickup-scan）を押すと、スマホ・iPad のカメラで 生徒の控えの QR を読む。
// 読めたら、その注文の日にして「受け取り」に その番号の行だけを出す（そのまま「受け取り済にする」を押せる）
// QR を読む部品（lib/jsQR.js）は、このボタンを押したときに はじめて読む（ほかの画面では読まない）
// 前提：ボタン・カメラの窓が無いときは ここで最小限に作る（見た目は 🎨デザイン にお願い）
// 前提：カメラが使えないとき（ことわった・カメラが無い・https でない）は、わけを出して「番号で探す」を使ってもらう（今のまま）
const SCAN_CHECK_MS = 150; // 何ミリ秒ごとに カメラの絵を読むか（小さいほど早いが 電池を使う）
let scanStream = null;
let scanTimer = 0;

function loadShopScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector('script[data-src="' + src + '"]')) return resolve();
    const s = document.createElement("script");
    s.src = src;
    s.dataset.src = src;
    s.onload = resolve;
    s.onerror = () => {
      s.remove();
      reject(new Error("読めませんでした"));
    };
    document.head.appendChild(s);
  });
}

// カメラの窓（無ければ作る）
function scanDialog() {
  let dlg = document.getElementById("pickup-scan-dialog");
  if (dlg) return dlg;
  dlg = document.createElement("dialog");
  dlg.className = "pickup-scan-dialog";
  dlg.id = "pickup-scan-dialog";
  dlg.innerHTML =
    '<p class="pickup-scan-title">📷 控えの QR をカメラに見せてね</p>' +
    '<video id="pickup-scan-video" playsinline muted style="width:100%;max-height:60vh;background:#000;border-radius:12px"></video>' +
    '<p class="pickup-scan-message" id="pickup-scan-message" role="status"></p>' +
    '<button class="pickup-scan-close" id="pickup-scan-close" type="button">とじる</button>';
  document.body.appendChild(dlg);
  dlg.querySelector("#pickup-scan-close").addEventListener("click", () => dlg.close());
  dlg.addEventListener("close", stopScan);
  return dlg;
}

function stopScan() {
  clearInterval(scanTimer);
  scanTimer = 0;
  if (scanStream) {
    for (const track of scanStream.getTracks()) track.stop();
    scanStream = null;
  }
}

// 読めた QR の中身（注文の番号 id）から、その注文を「受け取り」に出す。見つかったら true
function showScannedOrder(text) {
  const o = OrderData.getOrders().find((x) => x.id === String(text).trim());
  if (!o) return false;
  shopDate = o.date;
  showShop();
  const tab = document.getElementById("view-pickup");
  if (tab) tab.click();
  // そのタイルに飛んで 光らせる（カード119：テンキーと同じ）
  if (pickupSearch) {
    pickupSearch.value = "";
    filterPickup();
  }
  highlightTile(o.no);
  const [, m, d] = o.date.split("-").map(Number);
  const msg = document.getElementById("pickup-scan-result");
  const text2 = "QR を読みました：" + m + "月" + d + "日 No." + o.no + "（" + (o.person || "名前なし") + "）・" + o.status;
  if (msg) msg.textContent = text2;
  return true;
}

// カメラの絵から QR を読む（jsQR）。読めたら その中身、読めなければ ""
function readQrFrom(video, canvas) {
  if (!video.videoWidth) return "";
  const w = Math.min(640, video.videoWidth);
  const h = Math.round((video.videoHeight * w) / video.videoWidth);
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(video, 0, 0, w, h);
  const code = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "dontInvert" });
  return code && code.data ? code.data : "";
}

async function startScan() {
  const dlg = scanDialog();
  const msg = document.getElementById("pickup-scan-message");
  msg.textContent = "カメラを用意しています…";
  dlg.showModal();
  try {
    await loadShopScript("lib/jsQR.js");
  } catch (e) {
    msg.textContent = "QR を読む部品が読みこめませんでした。番号で探してね";
    return;
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    msg.textContent = "このブラウザではカメラが使えません。番号で探してね";
    return;
  }
  try {
    scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
  } catch (e) {
    msg.textContent = "カメラが使えませんでした（" + (e && e.name === "NotAllowedError" ? "カメラを使うのを ことわった" : "カメラが見つからない") + "）。番号で探してね";
    return;
  }
  if (!dlg.open) return stopScan(); // 用意しているあいだに とじた
  const video = document.getElementById("pickup-scan-video");
  video.srcObject = scanStream;
  await video.play().catch(() => {});
  msg.textContent = "QR を 四角の中に入れてね";
  const canvas = document.createElement("canvas");
  scanTimer = setInterval(() => {
    const text = readQrFrom(video, canvas);
    if (!text) return;
    if (showScannedOrder(text)) {
      dlg.close();
    } else {
      msg.textContent = "この QR の注文は見つかりませんでした（ほかの QR かも）";
    }
  }, SCAN_CHECK_MS);
}

// 「📷 QR を読む」ボタン（無ければ 番号で探す欄の横に作る）と、読めた結果を出す所
(() => {
  const bar = document.querySelector(".pickup-bar");
  let btn = document.getElementById("pickup-scan");
  if (!qrScanOn) {
    // QR を使わないとき（カード201）：HTML にある ボタンも 外す（押して カメラ・部品を 読みに行かないように）
    if (btn) btn.remove();
    btn = null;
  } else if (!btn && bar) {
    btn = document.createElement("button");
    btn.type = "button";
    btn.className = "pickup-scan";
    btn.id = "pickup-scan";
    btn.textContent = "📷 QR を読む";
    (pickupSearch && pickupSearch.nextSibling ? bar.insertBefore(btn, pickupSearch.nextSibling) : bar.appendChild(btn));
  }
  if (btn) btn.addEventListener("click", startScan);
  if (bar && !document.getElementById("pickup-scan-result")) {
    const p = document.createElement("p");
    p.className = "pickup-scan-result";
    p.id = "pickup-scan-result";
    p.setAttribute("role", "status");
    bar.after(p);
  }
})();

// 開いたときに、受け取りの時刻（data.js の PICKUP_DEADLINE）を過ぎた注文を「来なかった」と数える（カード97）
if (OrderData.markNoShows) OrderData.markNoShows();
showShop();
// ほかのタブ（注文の画面）で注文が増えたら、出しなおす
window.addEventListener("storage", showShop);

// ---- 📅 カレンダーと折れ線グラフ（カード90・カレンダー.js）----
// カレンダーで日を押すと、その日を選んだ日にして、作る数・受け取り・売り上げを出しなおす
if (typeof OrderCalendar !== "undefined") {
  OrderCalendar.init({
    getDate: () => shopDate,
    setDate: (date) => {
      shopDate = date;
      showShop();
    },
  });
}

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
    box.innerHTML = '<h3 id="' + prefix + 'swaps-title">🎁 ポイントの使用（20ポイントで 200円引き）</h3><ul class="swap-list" id="' + prefix + 'swap-list"></ul>';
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
    text.append(code, "　" + x.person + "（" + points + "ポイント）" + (at ? "　" + at.getHours() + ":" + String(at.getMinutes()).padStart(2, "0") : ""));
    const ok = document.createElement("button");
    ok.type = "button";
    ok.className = "swap-approve";
    ok.id = prefix + "swap-approve-" + x.code;
    ok.textContent = "✅ 承認する（" + need + "ポイント へらす・200円引き）";
    ok.disabled = points < need;
    ok.addEventListener("click", (e) => {
      e.stopPropagation();
      if (OrderData.approveSwap(x.id, by)) swapNotice(prefix, "🎁 " + x.code + "（" + x.person + "）を 承認しました（200円引き・" + need + "ポイント へらしました・のこり " + OrderData.getPoints(x.person) + "）");
      else swapNotice(prefix, "⚠ 承認できませんでした（もう 決まっている・ポイントが 足りない・承認できる人で ない など）");
    });
    const no = document.createElement("button");
    no.type = "button";
    no.className = "swap-cancel";
    no.id = prefix + "swap-cancel-" + x.code;
    no.textContent = "取り消す";
    no.addEventListener("click", (e) => {
      e.stopPropagation();
      if (OrderData.cancelSwap(x.id, by)) swapNotice(prefix, "🎁 " + x.code + "（" + x.person + "）の 使用を 取り消しました（ポイントは そのまま）");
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

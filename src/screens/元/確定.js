// ---- その日の注文の「確定」と 見落とし防止（カード275・11/23 18:4x 先生「何度も開き直しが必要？ 見落としが怖い。確定したら どこかに出る？ 自動で確定でもいい」）----
// 事務室・弁当屋さんの 画面の いちばん上に 大きな帯を出す（今日の分）
// ① 自動で 確定：しめ切り（OrderData.getDeadline・今は 10:45）までは「⏳ 受付中：あと 〇分・今 〇個（まだ ふえます）」、
//    すぎたら「✅ 11/24 確定（10:45）合計 〇個：小 〇・普 〇・大 〇」と 品ごとの 数
// ② 確定の あとの 変更（代わりの注文・取り消し）を 赤で「⚠ 確定のあと 〇件 変わりました（10:52 No.12 取り消し）」。
//    「見ました」を 押すまで 消えない（押した 画面〔事務室・弁当屋さん〕と 時刻を 記録＝OrderData.addDayMark）
// ③ 弁当屋さんの「確認しました」→ 事務室の 帯に「✓ 弁当屋さん 確認済み（10:48）」。確定のあと 押されていないと「⚠ 弁当屋さんが まだ 確認していません」
// ④ 新しく 入った注文を「🆕 新しい注文 〇件（No.〇）」で 数秒 光らせる・「最終更新 10:46:12（自動・30秒ごと）」と 🔄（すぐ 読みなおす）
// 記録は 状態の記録に 足すだけ（orderId が "day:日付"・spData.addDayMark）。見た目は 最小限（🎨デザイン へ）
(() => {
  if (typeof OrderData === "undefined" || typeof OrderData.getDayLog !== "function") return;
  const isOffice = !!document.getElementById("office-date");
  const side = isOffice ? "事務室" : "弁当屋さん";
  const MARK_SEEN = "見ました";
  const MARK_SHOP = "弁当屋さん確認";
  const WEEK_K = ["日", "月", "火", "水", "木", "金", "土"];
  const pad = (n) => String(n).padStart(2, "0");
  const dayKey = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const hhmm = (iso) => { const d = new Date(iso); return isNaN(d) ? "" : d.getHours() + ":" + pad(d.getMinutes()); };
  const deadline = () => (typeof OrderData.getDeadline === "function" ? OrderData.getDeadline() : "10:45");
  const deadlineAt = (date) => { const [h, m] = deadline().split(":").map(Number); const [y, mo, d] = date.split("-").map(Number); return new Date(y, mo - 1, d, h, m); };
  const sizeName = (s) => (OrderData.SIZE_NAMES && OrderData.SIZE_NAMES[s]) || "";
  const noOf = (o) => (o && o.no && o.no < 9000 ? "No." + o.no : "");
  // カード329（11/25 役の通し「弁当屋さんへの 取り消しの 知らせに 品が 書いていない」）：品・量・数「かつカレー 大盛り×1」（量の無い品・普通も 量の 名前を 出す）
  const whatOf = (o) => (o && o.items ? o.items.map((l) => l.name + (sizeName(l.size) ? " " + sizeName(l.size) : "") + "×" + (Number(l.qty) || 0)).join("・") : "");

  // 帯（いちばん上）
  const band = document.createElement("section");
  band.id = "kakutei-band";
  band.className = "kakutei-band";
  band.setAttribute("aria-label", "今日の 注文の 確定");
  band.style.cssText = "margin:0;padding:12px 16px;border-bottom:2px solid #ddd;background:#fff8e6;font-size:16px;line-height:1.5;";
  const line = (id, css) => { const p = document.createElement("p"); p.id = id; p.style.cssText = "margin:0;" + (css || ""); band.appendChild(p); return p; };
  const main = line("kakutei-main", "font-size:20px;font-weight:900;");
  const itemsP = line("kakutei-items", "font-size:15px;color:#444;");
  const change = line("kakutei-change", "margin-top:6px;padding:6px 10px;border-radius:8px;background:#fde8e6;color:#8a1c12;font-weight:bold;");
  const shopP = line("kakutei-shop", "margin-top:6px;font-weight:bold;");
  const newP = line("kakutei-new", "margin-top:6px;padding:4px 10px;border-radius:8px;background:#e6f4ea;color:#1e6b34;font-weight:bold;");
  const upd = line("kakutei-updated", "margin-top:6px;font-size:13px;color:#666;");
  const btn = (id, text) => { const b = document.createElement("button"); b.type = "button"; b.id = id; b.textContent = text; b.style.cssText = "min-height:44px;margin-left:8px;padding:0 14px;font:inherit;font-weight:bold;border-radius:22px;border:2px solid currentColor;background:#fff;color:inherit;cursor:pointer;"; return b; };
  document.body.insertBefore(band, document.body.firstChild);

  let known = null; // 前に 見た 今日の 注文（新しい注文を 見つける）
  let newUntil = 0;
  let newText = "";
  let renderedAt = new Date().toISOString();

  function render() {
    const now = new Date();
    const today = dayKey(now);
    const closeAt = deadlineAt(today);
    const fixed = now >= closeAt;
    const all = OrderData.getOrdersByDate(today);
    const live = all.filter((o) => o.status !== OrderData.STATUS.canceled);
    // 数える：合計・量ごと（小・普・大）・品ごと
    let total = 0;
    const bySize = { small: 0, normal: 0, large: 0 };
    const byItem = {};
    for (const o of live) for (const l of o.items || []) {
      const q = Number(l.qty) || 0;
      total += q;
      // カード321：量の無い品（焼おにぎり・パック など）・量の書いていない 前の注文は「普通」に 数える（表と 同じ。前は 数えず 小＋普＋大 が 合計に ならなかった）
      bySize[l.size && l.size in bySize ? l.size : "normal"] += q;
      const k = l.name + (l.size && l.size !== "normal" ? sizeName(l.size) : "");
      byItem[k] = (byItem[k] || 0) + q;
    }
    const md = Number(today.slice(5, 7)) + "/" + Number(today.slice(8)) + "（" + WEEK_K[now.getDay()] + "）";
    const sizes = "小 " + bySize.small + "・普 " + bySize.normal + "・大 " + bySize.large;
    if (fixed) {
      main.textContent = "✅ " + md + " 確定（" + deadline() + "）合計 " + total + "個：" + sizes;
      band.style.background = "#e9f6ec";
    } else {
      const left = Math.max(0, Math.ceil((closeAt - now) / 60000));
      main.textContent = "⏳ " + md + " 受付中：あと " + (left >= 60 ? Math.floor(left / 60) + "時間" + (left % 60) + "分" : left + "分") + "・今 " + total + "個（まだ ふえます）";
      band.style.background = "#fff8e6";
    }
    itemsP.textContent = Object.keys(byItem).length ? Object.keys(byItem).map((k) => k + " ×" + byItem[k]).join("　") : "今日の 注文は まだ ありません";

    // ② 確定の あとの 変更（代わりの注文・取り消し）
    const log = OrderData.getDayLog(today);
    const closeIso = closeAt.toISOString();
    const byId = {};
    for (const o of all) byId[o.id] = o;
    const changes = [];
    if (fixed) {
      for (const o of all) if (o.enteredBy && o.orderedAt && o.orderedAt >= closeIso) changes.push({ at: o.orderedAt, text: hhmm(o.orderedAt) + " " + (noOf(o) || "") + " " + whatOf(o) + " 代わりの注文" });
      // カード370：練習中の 注文の 取り消し（ぜんぶ消す）は 本当の 変更では ないので 数えない
      for (const r of log) if (r.orderId.indexOf("day:") !== 0 && r.status === OrderData.STATUS.canceled && r.at >= closeIso && !(OrderData.isPracticeOrder && OrderData.isPracticeOrder(byId[r.orderId]))) changes.push({ at: r.at, text: hhmm(r.at) + " " + noOf(byId[r.orderId]) + " " + whatOf(byId[r.orderId]) + " 取り消し" });
    }
    changes.sort((a, b) => a.at.localeCompare(b.at));
    const marks = log.filter((r) => r.orderId === "day:" + today);
    const seen = marks.filter((r) => r.status === MARK_SEEN && r.by === side).map((r) => r.at).sort().pop() || "";
    const unseen = changes.filter((c) => c.at > seen);
    change.textContent = "";
    change.hidden = unseen.length === 0;
    if (unseen.length) {
      change.append("⚠ 確定のあと " + unseen.length + "件 変わりました（" + unseen.map((c) => c.text.replace(/\s+/g, " ").trim()).join("・") + "）");
      const b = btn("kakutei-seen", "見ました");
      b.addEventListener("click", () => { OrderData.addDayMark(today, MARK_SEEN, side); render(); });
      change.appendChild(b);
    }
    // ③ 弁当屋さんの 確認
    const shopOk = marks.filter((r) => r.status === MARK_SHOP).map((r) => r.at).sort().pop() || "";
    shopP.textContent = "";
    shopP.hidden = !fixed;
    // カード350（11/25 19:2x 本物の 通し 1.22）：弁当屋さんは アプリを 使わず FAX で 受け取るので、事務室の 帯には「弁当屋さんが まだ 確認していません」を 出さず、
    // 今日の FAX の ようす（事務室.js の「📠 今日の FAX」と 同じ：まだ 印刷していません／9:46 に 印刷・そのあと 2件 変わりました）を 短く 出す（確定の 前も）
    if (isOffice && typeof faxPrinted === "function" && typeof faxChanges === "function") {
      const p = faxPrinted(today);
      const n = faxChanges(today);
      shopP.hidden = false;
      if (!p) {
        shopP.textContent = "📠 今日の FAX：まだ 印刷していません";
        shopP.style.color = "#8a1c12";
      } else {
        shopP.textContent = "📠 今日の FAX：" + hhmm(p.at) + " に 印刷" + (n > 0 ? "・そのあと " + n + "件 変わりました（もう一度 印刷）" : "・そのあと 変わっていません");
        shopP.style.color = n > 0 ? "#8a1c12" : "#1e6b34";
      }
    } else if (fixed) {
      if (shopOk) {
        shopP.textContent = "✓ 弁当屋さん 確認済み（" + hhmm(shopOk) + "）";
        shopP.style.color = "#1e6b34";
      } else if (isOffice) {
        shopP.textContent = "⚠ 弁当屋さんが まだ 確認していません";
        shopP.style.color = "#8a1c12";
      } else {
        shopP.style.color = "#8a1c12";
        shopP.append("確定した 数を 見たら →");
        const b = btn("kakutei-shop-ok", "確認しました");
        b.addEventListener("click", () => { OrderData.addDayMark(today, MARK_SHOP, side); render(); });
        shopP.appendChild(b);
      }
    }
    // ④ 新しい注文
    const ids = all.map((o) => o.id);
    if (known) {
      const fresh = all.filter((o) => !known[o.id] && o.status !== OrderData.STATUS.canceled);
      if (fresh.length) { newText = "🆕 新しい注文 " + fresh.length + "件（" + fresh.map((o) => noOf(o) || o.person || "").filter(Boolean).join("・") + "）"; newUntil = Date.now() + 8000; }
    }
    known = {};
    for (const id of ids) known[id] = true;
    newP.hidden = Date.now() > newUntil;
    newP.textContent = newText;
    const last = (typeof OrderData.getLastRead === "function" && OrderData.getLastRead()) || renderedAt;
    const t = new Date(last);
    // カード298：間かくは 30秒／1分 から 選ぶ（設定 reread-sec。30秒より 短くは しない・学校の ネットワークに 負荷を かけない）
    const sec = (typeof OrderData.getSetting === "function" && OrderData.getSetting("reread-sec")) === "60" ? "60" : "30";
    const miss = Number(OrderData.lastReadFailed) > 0 ? "・⚠ 一部 読めませんでした" : "";
    upd.textContent = "最終更新 " + t.getHours() + ":" + pad(t.getMinutes()) + ":" + pad(t.getSeconds()) + "（自動・" + (sec === "60" ? "1分" : "30秒") + "ごと" + miss + "）";
    if (typeof OrderData.setSetting === "function") {
      const sel = document.createElement("select");
      sel.id = "kakutei-every";
      sel.setAttribute("aria-label", "自動で 読みなおす 間かく");
      for (const [v, label] of [["30", "30秒ごと"], ["60", "1分ごと"]]) {
        const o = document.createElement("option");
        o.value = v;
        o.textContent = label;
        if (v === sec) o.selected = true;
        sel.appendChild(o);
      }
      sel.addEventListener("change", () => { OrderData.setSetting("reread-sec", sel.value); render(); });
      upd.append(" ", sel, " ");
    }
    const r = btn("kakutei-reload", "🔄 いま 読みなおす");
    r.addEventListener("click", () => {
      r.disabled = true;
      const p = typeof OrderData.refreshToday === "function" ? OrderData.refreshToday() : Promise.resolve();
      Promise.resolve(p).catch(() => undefined).then(() => { renderedAt = new Date().toISOString(); render(); });
    });
    upd.appendChild(r);
  }
  render();
  window.addEventListener("storage", () => { renderedAt = new Date().toISOString(); render(); }); // 読みなおした・ほかの画面が 変えた
  // カード321：同じ画面で 取り消し・代わりに注文 など を したとき（事務室の showAll・弁当屋さんの showShop が 知らせる）も すぐ 出しなおす
  window.addEventListener("bento-refresh", () => render());
  setInterval(render, 15000); // のこりの 分・確定の 切りかわり・NEW を 消す
})();

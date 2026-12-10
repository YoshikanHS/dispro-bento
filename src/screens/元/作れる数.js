// 📦 作れる数（カード237・11/23 先生「注文数の上限などは 弁当屋さんに必要な機能。まちがえないように」）
// 弁当屋さんの画面（「📦 作れる数」のタブ）と 事務室の画面（🍱 品ごと）の 両方で 同じ表を出す（このファイルを 両方の画面で読む）
// ・いつもの数（usual-〇〇）：品ごとの 毎日の数（例 とり天 20）。空なら 上限なし。「いつもの数を保存」（usual-save）
// ・この日だけ（limit-〇〇）：上で選んだ日だけ いつもの数を 変える。空なら いつもの数。「この日だけを保存」（limit-save）
// ・その数で 売り切れになる（今までの 上限と同じ動き：注文の画面・代わりに注文・弁当屋さんの 表）
// ・事務室では「売り切れ」の列（243番）も出す（withStop）
// 前提：「この日だけ 上限なし」にしたいときは 大きい数を入れる（空は いつもの数）
// 見た目は いちばん少しだけ（style.css の「作れる数」・事務室は 前の 上限の表と同じ class）→ 🎨デザイン
const MakeLimits = (() => {
  function yenless(n) { return n === null || n === undefined || n === "" ? "" : String(n); }
  function mount(box, opts) {
    const menu = OrderData.getMenu().filter((m) => m.shop === "bento");
    if (!box || menu.length === 0) return { refresh() {} };
    box.innerHTML =
      // 🐔 とり天なし（カード308）：ボタン1つで 決めた品（はじめは 8品）を その日 まとめて 売り切れ。押す前に 確かめる。もどすも 1つ
      '<div class="set-stop" id="set-stop">' +
      '<button class="set-stop-btn" id="toriten-stop" type="button">🐔 とり天なし（<span id="toriten-count">8</span>品を売り切れ）</button>' +
      '<button class="set-stop-btn is-back" id="toriten-back" type="button" hidden>🐔 とり天なしを もどす</button>' +
      '<div class="set-stop-confirm" id="toriten-confirm" role="alertdialog" aria-labelledby="toriten-ask" hidden><p id="toriten-ask"></p>' +
      '<button class="set-stop-yes" id="toriten-yes" type="button">売り切れにする</button><button class="set-stop-no" id="toriten-no" type="button">やめる</button></div>' +
      '<p class="set-stop-status" id="toriten-status" role="status"></p>' +
      '<details class="set-stop-edit"><summary>🐔 に入る品を変える</summary>' +
      '<select class="group-new-items" id="toriten-items" multiple size="6" aria-label="とり天なし で 売り切れにする品"></select>' +
      '<button class="limit-save" id="toriten-items-save" type="button">入る品を保存</button></details>' +
      // 🍚 大盛・小盛なし（カード309）：「普通」だけの品を えらぶ
      '<details class="set-stop-edit" id="nosize-edit"><summary id="nosize-summary">🍚 大盛・小盛なし の品</summary>' +
      '<select class="group-new-items" id="nosize-items" multiple size="6" aria-label="大盛・小盛なし（普通だけ）の品"></select>' +
      '<button class="limit-save" id="nosize-save" type="button">普通だけの品を保存</button></details></div>' +
      '<table class="limit-table make-limits-table" id="limit-table"><thead><tr>' +
      '<th scope="col">品</th><th scope="col">この日の注文</th><th scope="col">いつもの数</th><th scope="col">この日だけ</th>' +
      (opts.withStop ? '<th scope="col">売り切れ</th>' : "") +
      '</tr></thead><tbody id="limit-body"></tbody><tbody id="group-body" class="group-body"></tbody></table>' +
      // まとめの上限を 作る（カード307）：品を 2つ以上 えらんで、合わせて 何食まで
      '<div class="group-new" id="group-new"><span class="group-new-title">🍛 まとめて上限を作る</span>' +
      '<select class="group-new-items" id="group-new-items" multiple size="4" aria-label="まとめる品（2つ以上）"></select>' +
      '<label>合わせて <input class="limit-input" id="group-new-limit" type="number" inputmode="numeric" min="0" step="1" aria-label="合わせて 何食まで"> 食</label>' +
      '<button class="limit-save" id="group-new-add" type="button">まとめを作る</button></div>' +
      '<div class="limit-actions">' +
      '<button class="limit-save" id="usual-save" type="button">いつもの数を保存</button>' +
      '<button class="limit-save" id="limit-save" type="button">この日だけを保存</button>' +
      '<p class="limit-message" id="limit-message" role="status"></p></div>';
    const body = box.querySelector("#limit-body");
    for (const m of menu) {
      const tr = document.createElement("tr");
      tr.id = "limit-row-" + m.id;
      tr.innerHTML =
        '<th scope="row"></th><td class="num">0</td>' +
        '<td><input class="limit-input usual-input" type="number" inputmode="numeric" min="0" step="1" placeholder="なし"> 個</td>' +
        '<td><input class="limit-input day-input" type="number" inputmode="numeric" min="0" step="1"> 個</td>' +
        (opts.withStop ? '<td><button class="office-stop" type="button" aria-pressed="false">売り切れにする</button></td>' : "");
      tr.querySelector("th").textContent = (m.code ? m.code + " " : "") + m.name;
      const usual = tr.querySelector(".usual-input");
      usual.id = "usual-" + m.id;
      usual.setAttribute("aria-label", m.name + "の いつもの数");
      const day = tr.querySelector(".day-input");
      day.id = "limit-" + m.id;
      day.setAttribute("aria-label", m.name + "の この日だけの数");
      const stop = tr.querySelector(".office-stop");
      if (stop) {
        stop.id = "office-stop-" + m.id;
        stop.addEventListener("click", () => {
          const date = opts.getDate();
          if (OrderData.setStop(date, m.id, !OrderData.getStops(date)[m.id])) opts.onChange();
        });
      }
      body.appendChild(tr);
    }
    const say = (text) => { box.querySelector("#limit-message").textContent = text; };
    // ---- まとめの上限（カード307・11/25 事務室の先生「カレー3種を まとめて6食で 自動で SOLD OUT」）----
    // 行の キーは "g:品,品,品"。いつもの数（usual-g:…）と この日だけ（limit-g:…）は 品の行と 同じ 保存ボタンで いっしょに 保存する
    const nameOf = (id) => { const m = menu.find((x) => x.id === id); return m ? (m.code ? m.code + " " : "") + m.name : id; };
    const groupSel = box.querySelector("#group-new-items");
    for (const m of menu) { const op = document.createElement("option"); op.value = m.id; op.textContent = nameOf(m.id); groupSel.appendChild(op); }
    const groupBody = box.querySelector("#group-body");
    let groupKeys = "";
    const shownGroups = (date) => (OrderData.getGroupLimits ? OrderData.getGroupLimits(date) : []).filter((g) => g.usual !== null || g.limit !== null);
    function buildGroups(date) {
      const groups = shownGroups(date);
      const keys = groups.map((g) => g.key).join("|");
      if (keys === groupKeys) return;
      groupKeys = keys;
      groupBody.innerHTML = "";
      for (const g of groups) {
        const tr = document.createElement("tr");
        tr.className = "group-row";
        tr.dataset.key = g.key;
        tr.innerHTML =
          '<th scope="row"><span class="group-label">🍛 まとめて</span> <span class="group-names"></span> <button class="group-remove" type="button">まとめをやめる</button></th><td class="num">0</td>' +
          '<td><input class="limit-input usual-input" type="number" inputmode="numeric" min="0" step="1" placeholder="なし"> 食</td>' +
          '<td><input class="limit-input day-input" type="number" inputmode="numeric" min="0" step="1"> 食</td>' +
          (opts.withStop ? "<td></td>" : "");
        tr.querySelector(".group-names").textContent = g.ids.map(nameOf).join("・") + "（合わせて）";
        const u = tr.querySelector(".usual-input");
        u.id = "usual-" + g.key;
        u.setAttribute("aria-label", "まとめ（" + g.ids.map(nameOf).join("・") + "）の いつもの数");
        const d = tr.querySelector(".day-input");
        d.id = "limit-" + g.key;
        d.setAttribute("aria-label", "まとめ（" + g.ids.map(nameOf).join("・") + "）の この日だけの数");
        for (const input of [u, d]) wireInput(input);
        tr.querySelector(".group-remove").addEventListener("click", () => {
          const all = OrderData.getUsualLimits ? OrderData.getUsualLimits() : {};
          all[g.key] = null; // null ＝ 上限なし（はじめの カレー3種も 消える）
          if (!OrderData.setUsualLimits(all)) { say("⚠ 保存できませんでした"); return; }
          opts.onChange();
          say("✓ まとめを やめました（" + g.ids.map(nameOf).join("・") + "）");
        });
        groupBody.appendChild(tr);
      }
    }
    box.querySelector("#group-new-add").addEventListener("click", () => {
      const ids = [...groupSel.selectedOptions].map((o) => o.value);
      const text = box.querySelector("#group-new-limit").value.trim();
      const n = Number(text);
      if (ids.length < 2) { say("まとめる品を 2つ以上 えらんでね（Ctrl や ⌘ を おしながら）"); return; }
      if (text === "" || !Number.isInteger(n) || n < 0) { say("合わせて 何食までか（0 以上の数）を入れてね"); return; }
      const key = "g:" + menu.filter((m) => ids.includes(m.id)).map((m) => m.id).join(",");
      const all = OrderData.getUsualLimits ? OrderData.getUsualLimits() : {};
      all[key] = n;
      if (!OrderData.setUsualLimits(all)) { say("⚠ 保存できませんでした"); return; }
      groupSel.selectedIndex = -1;
      box.querySelector("#group-new-limit").value = "";
      opts.onChange();
      say("✓ まとめを 作りました（" + ids.map(nameOf).join("・") + " を 合わせて " + n + "食）");
    });
    // カード296（11/24 16:57 先生「とり天南蛮に 10 と入れて、次に とり天に 入れようとすると 10 が消える」）：
    //   わけ：次の マスを 押すと（指を 置くと）部品が 読みなおし → refresh() が 保存していない マスを 前の数（空）で 上書きしていた。
    //   部品の中（shadow）では document.activeElement が マスに ならないので、入力中の マスも 上書きされた。
    //   → 数を かえた マスは「まだ保存していない」（is-dirty・data-dirty）として、保存するまで refresh() で 上書きしない
    const dirtyHint = () => {
      const n = box.querySelectorAll(".limit-input[data-dirty]").length;
      if (n) say("✏️ まだ 保存していない 数が " + n + "こ あります（下の「保存」を 押してね）");
    };
    function wireInput(input) {
      input.addEventListener("input", () => {
        input.dataset.dirty = "1";
        input.classList.add("is-dirty");
        dirtyHint();
      });
      // Enter で 保存（11/24 先生「Enter も押せない」）：いつもの数 → いつもの数を保存、この日だけ → この日だけを保存
      input.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" || e.isComposing) return;
        e.preventDefault();
        box.querySelector(input.classList.contains("usual-input") ? "#usual-save" : "#limit-save").click();
      });
      // カード324（11/25 役の通し「Enter を押さないと 保存されない・タブを 切りかえると 消える」）：
      //   マスから はなれたら（change：Tab・ほかのマス・タブ・日の切りかえ を 押したとき）すぐ 保存。Enter は 今までどおり
      input.addEventListener("change", () => {
        if (input.dataset.dirty !== "1") return; // Enter で もう 保存した
        box.querySelector(input.classList.contains("usual-input") ? "#usual-save" : "#limit-save").click();
      });
    }
    // ページを はなれる・アプリを 切りかえる ときも、まだの 数を 保存する（カード324 ②）
    const saveDirty = () => {
      if (!box.isConnected) return;
      if (box.querySelector(".usual-input[data-dirty]")) box.querySelector("#usual-save").click();
      if (box.querySelector(".day-input[data-dirty]")) box.querySelector("#limit-save").click();
    };
    window.addEventListener("pagehide", saveDirty);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") saveDirty(); });
    // 保存できた マスの 横に「✓」（カード324 ③）。また 数を かえたら 消す
    const markSaved = (cls) => {
      for (const input of box.querySelectorAll("." + cls + "[data-dirty]")) {
        let mark = input.parentNode.querySelector(".saved-mark");
        if (!mark) {
          mark = document.createElement("span");
          mark.className = "saved-mark";
          mark.setAttribute("aria-label", "保存しました");
          mark.style.cssText = "margin-left:4px;color:var(--success, #2e7d4f);font-weight:bold;";
          input.parentNode.appendChild(mark);
          input.addEventListener("input", () => { mark.hidden = true; });
        }
        mark.textContent = "✓";
        mark.hidden = false;
      }
    };
    for (const input of box.querySelectorAll("#limit-body .limit-input")) wireInput(input);
    const clean = (cls) => {
      for (const input of box.querySelectorAll("." + cls)) {
        delete input.dataset.dirty;
        input.classList.remove("is-dirty");
      }
    };
    const editing = (input) => input.dataset.dirty === "1" || (input.getRootNode && input.getRootNode().activeElement === input) || document.activeElement === input;
    // 入れた数を読む（空は null）。まちがった数なら undefined
    const read = (cls) => {
      const out = {};
      for (const input of box.querySelectorAll("." + cls)) {
        const id = input.id.replace(/^(usual|limit)-/, "");
        const text = input.value.trim();
        if (text === "") { out[id] = null; continue; }
        const n = Number(text);
        if (!Number.isInteger(n) || n < 0) { say("0 以上の数（または空）を入れてね"); input.focus(); return undefined; }
        out[id] = n;
      }
      return out;
    };
    box.querySelector("#usual-save").addEventListener("click", () => {
      const v0 = read("usual-input");
      if (!v0) return;
      // 画面に 出ていない まとめ（やめた まとめ＝null）も のこす（カード307）
      const keep = {};
      const before = OrderData.getUsualLimits ? OrderData.getUsualLimits() : {};
      for (const k of Object.keys(before)) if (k.indexOf(":") >= 0) keep[k] = before[k]; // g:（まとめ・307）と set:（🐔 とり天なし・308）
      const v = { ...keep, ...v0 };
      if (!OrderData.setUsualLimits || !OrderData.setUsualLimits(v)) { say("⚠ 保存できませんでした（入れた 数は のこしています）"); return; }
      markSaved("usual-input");
      clean("usual-input");
      opts.onChange();
      say("✓ いつもの数を保存しました");
      dirtyHint();
    });
    box.querySelector("#limit-save").addEventListener("click", () => {
      const v = read("day-input");
      if (!v) return;
      const limits = {};
      for (const id of Object.keys(v)) if (v[id] !== null) limits[id] = v[id]; // 空は いつもの数（入れない）
      const date = opts.getDate();
      if (!OrderData.addLimits(date, limits)) { say("⚠ 保存できませんでした（入れた 数は のこしています）"); return; }
      markSaved("day-input");
      clean("day-input");
      opts.onChange();
      const [, mm, dd] = date.split("-").map(Number);
      say("✓ " + mm + "月" + dd + "日だけの数を保存しました");
      dirtyHint();
    });
    let lastDate = "";
    // ---- 🐔 とり天なし（カード308・11/25 事務室の先生「弁当屋さんから『鳥無くなりました』と連絡が来たときだけ。ボタン1つで全部売り切れに」）----
    // ・入る品は いつもの数（LimitsJson）の "set:toriten:品,品,…" ＝ 1 の キーで おぼえる（リストは ふやさない）。無ければ はじめの 8品（記号で さがす）
    // ・売り切れは 今の「売り切れ」（setStop）を 品ごとに 入れるだけ。押す前に 入った 注文は そのまま（押したあとの 注文は 本物では 取り消し・カード187）
    const TORITEN_CODES = ["B", "C", "G", "V", "N", "K", "OT", "OP"];
    const SET_PREFIX = "set:toriten:";
    function toritenIds() {
      const all = OrderData.getUsualLimits ? OrderData.getUsualLimits() : {};
      let ids = null;
      for (const k of Object.keys(all)) if (k.indexOf(SET_PREFIX) === 0 && all[k]) ids = k.slice(SET_PREFIX.length).split(",").filter(Boolean);
      if (!ids) ids = OrderData.getMenu().filter((m) => TORITEN_CODES.includes(m.code)).map((m) => m.id);
      const known = OrderData.getMenu().map((m) => m.id);
      return ids.filter((id) => known.includes(id));
    }
    const tSel = box.querySelector("#toriten-items");
    for (const m of OrderData.getMenu().filter((x) => x.shop === "bento")) { const op = document.createElement("option"); op.value = m.id; op.textContent = nameOf(m.id); tSel.appendChild(op); }
    const tSay = (text) => { box.querySelector("#toriten-status").textContent = text; };
    const tConfirm = box.querySelector("#toriten-confirm");
    box.querySelector("#toriten-stop").addEventListener("click", () => {
      const ids = toritenIds();
      if (ids.length === 0) { tSay("🐔 に入る品が ありません（下の「🐔 に入る品を変える」で えらんでね）"); return; }
      const [, mm, dd] = opts.getDate().split("-").map(Number);
      box.querySelector("#toriten-ask").textContent = mm + "月" + dd + "日の " + ids.length + "品（" + ids.map(nameOf).join("・") + "）を 売り切れにします。もう入っている 注文は そのままです。いいですか？";
      tConfirm.hidden = false;
      box.querySelector("#toriten-yes").focus();
    });
    box.querySelector("#toriten-no").addEventListener("click", () => { tConfirm.hidden = true; tSay("やめました（売り切れには していません）"); });
    const setAll = (on) => {
      const date = opts.getDate();
      const ids = toritenIds();
      const stops = OrderData.getStops(date);
      let okAll = true;
      for (const id of ids) if (!!stops[id] !== on && !OrderData.setStop(date, id, on)) okAll = false;
      opts.onChange();
      return { okAll, ids };
    };
    box.querySelector("#toriten-yes").addEventListener("click", () => {
      tConfirm.hidden = true;
      const r = setAll(true);
      tSay(r.okAll ? "🐔 " + r.ids.length + "品を 売り切れにしました（もどすときは「とり天なしを もどす」）" : "⚠ 売り切れに できなかった品が あります（もう一度 押してね）");
    });
    box.querySelector("#toriten-back").addEventListener("click", () => {
      const r = setAll(false);
      tSay(r.okAll ? "🐔 " + r.ids.length + "品を もどしました（また 頼めます）" : "⚠ もどせなかった品が あります（もう一度 押してね）");
    });
    box.querySelector("#toriten-items-save").addEventListener("click", () => {
      const ids = [...tSel.selectedOptions].map((o) => o.value);
      if (ids.length === 0) { tSay("品を 1つ以上 えらんでね"); return; }
      const all = OrderData.getUsualLimits ? OrderData.getUsualLimits() : {};
      for (const k of Object.keys(all)) if (k.indexOf(SET_PREFIX) === 0) all[k] = null; // 前の 組は 使わない
      all[SET_PREFIX + ids.join(",")] = 1;
      if (!OrderData.setUsualLimits(all)) { tSay("⚠ 保存できませんでした"); return; }
      opts.onChange();
      tSay("✓ 🐔 に入る品を 保存しました（" + ids.length + "品）");
    });
    // ---- 🍚 大盛・小盛なし（カード309・11/25 事務室の先生「BB 焼うどん・O チャーハン・EP エビピラフ は 大盛・小盛なし」）----
    // いつもの数の LimitsJson に "set:nosize:品,…" ＝ 1 で おぼえる。無ければ 記号 BB・O・EP（注文の画面 app.js と 同じ）
    const NOSIZE_PREFIX = "set:nosize:";
    function nosizeIds() {
      const all = OrderData.getUsualLimits ? OrderData.getUsualLimits() : {};
      let ids = null;
      for (const k of Object.keys(all)) if (k.indexOf(NOSIZE_PREFIX) === 0 && all[k]) ids = k.slice(NOSIZE_PREFIX.length).split(",").filter(Boolean);
      return ids || OrderData.getMenu().filter((m) => ["BB", "O", "EP"].includes(m.code)).map((m) => m.id);
    }
    const nSel = box.querySelector("#nosize-items");
    for (const m of OrderData.getMenu().filter((x) => x.shop === "bento")) { const op = document.createElement("option"); op.value = m.id; op.textContent = nameOf(m.id); nSel.appendChild(op); }
    box.querySelector("#nosize-save").addEventListener("click", () => {
      const ids = [...nSel.selectedOptions].map((o) => o.value);
      const all = OrderData.getUsualLimits ? OrderData.getUsualLimits() : {};
      for (const k of Object.keys(all)) if (k.indexOf(NOSIZE_PREFIX) === 0) all[k] = null;
      all[NOSIZE_PREFIX + (ids.length ? ids.join(",") : "-")] = 1; // 0品のときは "-"（はじめの 3品に もどらないように）
      if (!OrderData.setUsualLimits(all)) { tSay("⚠ 保存できませんでした"); return; }
      opts.onChange();
      tSay("✓ 大盛・小盛なし の品を 保存しました（" + ids.length + "品。注文の画面は 開きなおすと かわります）");
    });
    function refreshNosize() {
      const ids = nosizeIds().filter((id) => OrderData.getMenu().some((m) => m.id === id));
      box.querySelector("#nosize-summary").textContent = "🍚 大盛・小盛なし（" + ids.length + "品" + (ids.length ? "：" + ids.map(nameOf).join("・") : "") + "）";
      if (!box.querySelector("#nosize-edit").open) for (const op of nSel.options) op.selected = ids.includes(op.value);
    }
    function refreshToriten(date) {
      refreshNosize();
      const ids = toritenIds();
      const stops = OrderData.getStops(date);
      const allOn = ids.length > 0 && ids.every((id) => stops[id]);
      box.querySelector("#toriten-count").textContent = ids.length;
      box.querySelector("#toriten-stop").hidden = allOn;
      box.querySelector("#toriten-back").hidden = !allOn;
      if (allOn) tConfirm.hidden = true;
      if (!box.querySelector(".set-stop-edit").open) for (const op of tSel.options) op.selected = ids.includes(op.value);
    }
    function refresh() {
      refreshToriten(opts.getDate());
      const date = opts.getDate();
      // 日を かえたら、保存していない「この日だけ」は その日の数では ないので 消す（ちがう日に 保存しない・カード296）
      const newDay = !!lastDate && lastDate !== date; // 日を かえた：「この日だけ」は その日の数に 入れかえる（入力中でも）
      if (newDay && box.querySelector(".day-input[data-dirty]")) {
        clean("day-input");
        say("日を かえたので、保存していない「この日だけ」の数は 消しました");
      }
      lastDate = date;
      const dayLimits = OrderData.getDayLimits ? OrderData.getDayLimits(date) : OrderData.getLimits(date);
      const usual = {};
      for (const m of OrderData.getMenu()) usual[m.id] = m.dailyLimit === undefined || m.dailyLimit === null || m.dailyLimit === "" ? null : Number(m.dailyLimit);
      const counts = {};
      for (const o of OrderData.getOrdersByDate(date)) {
        if (o.status === OrderData.STATUS.canceled) continue;
        for (const l of o.items) counts[l.id] = (counts[l.id] || 0) + l.qty;
      }
      const stops = OrderData.getStops(date);
      const sold = soldWhy(date); // カード326
      // まとめの行（カード307）：この日の注文は まとめの品の 合計
      buildGroups(date);
      for (const g of shownGroups(date)) {
        const row = [...groupBody.children].find((r) => r.dataset.key === g.key);
        if (!row) continue;
        row.querySelector("td.num").textContent = g.ids.reduce((s, id) => s + (counts[id] || 0), 0);
        const u = row.querySelector(".usual-input");
        if (!editing(u)) u.value = yenless(g.usual);
        const d = row.querySelector(".day-input");
        d.placeholder = g.usual === null ? "なし" : "いつも " + g.usual;
        if (newDay || !editing(d)) d.value = g.key in dayLimits && dayLimits[g.key] !== null ? String(dayLimits[g.key]) : "";
      }
      for (const m of menu) {
        const row = box.querySelector("#limit-row-" + m.id);
        if (!row) continue;
        row.querySelector("td.num").textContent = counts[m.id] || 0;
        const u = row.querySelector(".usual-input");
        if (!editing(u)) u.value = yenless(usual[m.id]);
        const d = row.querySelector(".day-input");
        d.placeholder = usual[m.id] === null ? "なし" : "いつも " + usual[m.id];
        if (newDay || !editing(d)) d.value = m.id in dayLimits && dayLimits[m.id] !== null ? String(dayLimits[m.id]) : "";
        const stop = row.querySelector(".office-stop");
        if (stop) {
          const on = !!stops[m.id];
          stop.setAttribute("aria-pressed", on ? "true" : "false");
          stop.textContent = on ? "売り切れ中（もどす）" : "売り切れにする";
        }
        // カード326：まとめの上限（307）・🐔 とり天なし（308）で 売り切れの 品は、名前の 後ろに 札
        const th = row.querySelector("th");
        let tag = th.querySelector(".sold-why");
        const why = sold[m.id] || "";
        if (!tag && why) {
          tag = document.createElement("span");
          tag.className = "sold-why";
          tag.style.cssText = "margin-left:8px;padding:2px 8px;border-radius:10px;background:#fde8e6;color:#8a1c12;font-size:13px;font-weight:bold;white-space:nowrap;";
          th.appendChild(tag);
        }
        if (tag) { tag.hidden = !why; tag.textContent = why; }
      }
    }
    refresh();
    return { refresh };
  }
  // ---- 売り切れの わけ（カード326・11/25 役の通し「カレー3種が 6食で 売り切れに なっても 弁当屋さん・事務室の 表に 出ない」）----
  // その日、まとめの上限（307）で いっぱいの 品 →「売り切れ（3種で6食）」、🐔 とり天なし（308）で 止めた 品 →「🐔 とり天なし」
  // { 品: わけ }（どちらでも ない 品は 入れない）。弁当屋さんの 表（弁当屋さん.js）と 作れる数の 表 で 使う
  function soldWhy(date) {
    const out = {};
    if (OrderData.getGroupLimits) {
      for (const g of OrderData.getGroupLimits(date)) {
        if (g.limit === null || g.limit === undefined) continue;
        let used = 0;
        for (const o of OrderData.getOrdersByDate(date)) {
          if (o.status === OrderData.STATUS.canceled) continue;
          for (const l of o.items) if (g.ids.includes(l.id)) used += Number(l.qty) || 0;
        }
        if (used >= g.limit) for (const id of g.ids) out[id] = "売り切れ（" + g.ids.length + "種で" + g.limit + "食）";
      }
    }
    // 🐔 に入る品（作れる数の「🐔 に入る品を変える」と 同じ 決まり）で、止めている 品
    const all = OrderData.getUsualLimits ? OrderData.getUsualLimits() : {};
    let ids = null;
    for (const k of Object.keys(all || {})) if (k.indexOf("set:toriten:") === 0 && all[k]) ids = k.slice("set:toriten:".length).split(",").filter(Boolean);
    if (!ids) ids = OrderData.getMenu().filter((m) => ["B", "C", "G", "V", "N", "K", "OT", "OP"].includes(m.code)).map((m) => m.id);
    const stops = OrderData.getStops(date);
    if (ids.length && ids.every((id) => stops[id])) for (const id of ids) out[id] = "🐔 とり天なし";
    return out;
  }
  return { mount, soldWhy };
})();

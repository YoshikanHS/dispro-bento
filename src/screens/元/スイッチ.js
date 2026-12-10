// 比べるスイッチ（カード117・11/18 夜 先生「比べる機能・UI がいくつもあるので、どこかにオンオフのスイッチがあると比べやすい」）
// 比べる切りかえを ここ1か所に集める。どの画面も <head> で いちばん先に読む（data.js より前・小さいファイル）。
// 読む順番：アドレスの ?〇〇= ＞ スイッチ.html で保存した値 ＞ はじめの値
//   ・はじめの値は、今までどおり app.js などの上の数（SIZE_PICK など）。ここの def は スイッチ.html で「はじめ」を見せるための写し
//   ・保存は このブラウザだけ（"bento-switches"・注文表とは別）。色（data-theme）・入口の見せ方（bento-layout）は、
//     前から使っている保存の名前（"bento-theme"・"bento-layout"）に そのまま書く（色.js・入口.js が読むため）
// 前提：1.0 で本物にするときは、スイッチ.html とトップのリンクを出さない（ここは「はじめの値」をそのまま返すだけになる）

const Switches = (() => {
  // 保存の名前（カード225 ⑧）：11/19 夜の決定より前に スイッチ.html で保存した値（1回ごと・スワイプあり など）が、決まった はじめの値より 先に効かないよう v2 にした
  const KEY = "bento-switches-v2";
  // key（スイッチ.html の data-key）→ { param: アドレスの名前, values: 選べる値, def: はじめの値, storage: 別の保存の名前 }
  const LIST = {
    SIZE_PICK: { param: "size", values: ["cart", "dialog"], def: "cart" },              // 112番
    PHOTO_SWIPE: { param: "photoswipe", values: ["on", "off"], def: "off" },             // 116番 → 199番で「使わない」に
    HOLD_LOOK: { param: "look", values: ["ring", "fill"], def: "ring" },                  // 48・49番
    ADD_MODE: { param: "add", values: ["tap", "hold"], def: "tap" },                      // 49・77番（スイッチ.html には出していない）
    CART_SIZE_UI: { param: "cartsize", values: ["text", "swipe", "buttons"], def: "buttons" }, // 114番 → 232番で スワイプを やめた（text＝量を文字で）
    SIZE_BUTTONS: { param: "sizebtn", values: ["3", "2", "off"], def: "off" },          // 232番（品のカードの 量のボタン：3つ／小・大の2つ／前の長押し）
    CONFIRM_MODE: { param: "confirm", values: ["hold", "slide", "dialog"], def: "hold" }, // 102・113番
    SOUND: { param: "sound", values: ["on", "off"], def: "off" },                         // 103番
    LIMIT_PER: { param: "limitper", values: ["order", "day"], def: "day" },              // 150番（3個まで を 1回ごと／1日ごと）→ 198番で「1日ごと」に決まった
    DAY_LEFT_LOOK: { param: "dayleft", values: ["tag", "band"], def: "tag" },            // 157・159番（「きょう あと〇個」を 札／帯）
    MENU_LOOK: { param: "menu", values: ["normal", "easy"], def: "normal" },            // 241・242番（メニュー33品を さがしやすく）
    POINT_LOOK: { param: "pointlook", alias: "point", values: ["grid", "bar", "seal", "puzzle"], def: "puzzle" }, // 279番で 季節の絵の パズル（ふつう） // 153・154番（ポイントカードを マス／バー）・235番で シール（?point=seal でも）
    MENU_LOOK: { param: "menu", values: ["normal", "easy"], def: "normal" },               // 241番（メニュー33品を さがしやすく：見出しを上に残す・記号の札・なかまの数）
    ORDER_HOURS: { param: "orderhours", values: ["today", "all"], def: "today" },         // 156番（8:00〜10:45 を 今日の分だけ／どの日の分も）
    PICKUP_MARK: { param: "pickupmark", values: ["clock", "stripe", "both"], def: "both" },  // 335番（受け取りの画面の 動く しるし：時計／色の 帯／両方）
    QR_SCAN: { param: "qrscan", values: ["on", "off"], def: "off" },                     // 201番（弁当屋さんの「📷 QR を読む」を 出す／出さない・スイッチ.html には まだ出していない）
    REVIEWS: { param: "reviews", values: ["on", "off"], def: "off" },                    // 202番（感想を 出す／出さない・スイッチ.html には まだ出していない）
    STAFF_IN_SALES: { param: "staffsales", values: ["on", "off"], def: "off" },         // 151番（先生の分を売り上げに入れる／入れない）→ 200番で「入れない」に
    "data-theme": { storage: "bento-theme", values: ["orange", "green", "red", "blue", "contrast"], def: "orange" }, // 85・86番・248番で 緑・赤系
    "bento-layout": { storage: "bento-layout", values: ["split", "together"], def: "split" },       // 42・43番
  };

  const params = new URLSearchParams(location.search);

  function readSaved() {
    try {
      return JSON.parse(localStorage.getItem(KEY)) || {};
    } catch (e) {
      return {};
    }
  }

  // 保存した値（無ければ ""）
  function saved(key) {
    const s = LIST[key];
    if (!s) return "";
    try {
      if (s.storage) return localStorage.getItem(s.storage) || "";
    } catch (e) {
      return "";
    }
    return readSaved()[key] || "";
  }

  // その切りかえの値。fallback は「はじめの値」（app.js などの上の数。無ければ ここの def）
  function get(key, fallback) {
    const s = LIST[key];
    if (!s) return fallback;
    let p = s.param ? params.get(s.param) : null;
    if (p === null && s.alias) p = params.get(s.alias); // 短い名前（235番：?point=seal）
    if (p !== null && s.values.includes(p)) return p;
    const v = saved(key);
    if (v && s.values.includes(v)) return v;
    return fallback !== undefined ? fallback : s.def;
  }

  // オン／オフの切りかえ（PHOTO_SWIPE・SOUND）を true／false で
  function on(key, fallback) {
    const def = fallback === undefined ? undefined : fallback === true || fallback === "on" ? "on" : "off";
    return get(key, def) === "on";
  }

  // 保存する（このブラウザだけ）。できたら true
  function set(key, value) {
    const s = LIST[key];
    if (!s || !s.values.includes(value)) return false;
    try {
      if (s.storage) {
        localStorage.setItem(s.storage, value);
      } else {
        const all = readSaved();
        all[key] = value;
        localStorage.setItem(KEY, JSON.stringify(all));
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  // ぜんぶ はじめの値にもどす（保存を消す）
  function reset() {
    try {
      localStorage.removeItem(KEY);
      for (const s of Object.values(LIST)) if (s.storage) localStorage.removeItem(s.storage);
      return true;
    } catch (e) {
      return false;
    }
  }

  return { LIST, get, on, set, reset, saved };
})();

// ---- スイッチ.html の動き（そのページだけで動く）----
// ・オン／オフ（sw-toggle・role="switch"）：押すと aria-checked を切りかえて すぐ保存
// ・2〜3択（sw-seg の sw-seg-btn・role="radio"）：押した方に aria-checked="true" で すぐ保存
// ・「はじめにもどす」（sw-reset）：保存を消して、はじめの値にもどす
// ・保存したら sw-message に「〇〇を△△にしました」。アドレスの ?〇〇= があるときは「アドレスの方が先です」と出す
(() => {
  const wire = () => {
    if (!document.body || !document.body.classList.contains("switches")) return;
    const msg = document.getElementById("sw-message");
    const say = (text) => { if (msg) msg.textContent = text; };
    const label = (el) => {
      const id = el.getAttribute("aria-labelledby");
      const l = id && document.getElementById(id);
      return l ? l.textContent : el.dataset.key;
    };
    const show = () => {
      for (const t of document.querySelectorAll(".sw-toggle[data-key]")) {
        t.setAttribute("aria-checked", Switches.get(t.dataset.key) === "on" ? "true" : "false");
      }
      for (const seg of document.querySelectorAll(".sw-seg[data-key]")) {
        const v = Switches.get(seg.dataset.key);
        for (const b of seg.querySelectorAll(".sw-seg-btn")) b.setAttribute("aria-checked", b.dataset.value === v ? "true" : "false");
      }
    };
    const urlWins = (key) => {
      const s = Switches.LIST[key];
      return s && s.param && new URLSearchParams(location.search).has(s.param);
    };
    for (const t of document.querySelectorAll(".sw-toggle[data-key]")) {
      t.addEventListener("click", () => {
        const next = t.getAttribute("aria-checked") === "true" ? "off" : "on";
        if (!Switches.set(t.dataset.key, next)) return say("このブラウザでは保存できませんでした");
        show();
        say(label(t) + " を " + (next === "on" ? "オン" : "オフ") + " にしました" + (urlWins(t.dataset.key) ? "（アドレスの ?〜 の方が先です）" : ""));
      });
    }
    for (const seg of document.querySelectorAll(".sw-seg[data-key]")) {
      for (const b of seg.querySelectorAll(".sw-seg-btn")) {
        b.addEventListener("click", () => {
          if (!Switches.set(seg.dataset.key, b.dataset.value)) return say("このブラウザでは保存できませんでした");
          show();
          // 色は この画面にも すぐ反映
          if (seg.dataset.key === "data-theme") document.documentElement.setAttribute("data-theme", b.dataset.value);
          say(label(seg) + " を「" + b.textContent.trim() + "」にしました" + (urlWins(seg.dataset.key) ? "（アドレスの ?〜 の方が先です）" : ""));
        });
      }
    }
    const reset = document.getElementById("sw-reset");
    if (reset) {
      reset.addEventListener("click", () => {
        Switches.reset();
        document.documentElement.setAttribute("data-theme", Switches.get("data-theme"));
        show();
        say("はじめの値に もどしました");
      });
    }
    show();
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire);
  else wire();
})();

// 感想を出さないとき（REVIEWS が "off"・カード202）：入口（トップの「⭐ メニューのアンケート・感想」other-survey・入口の案の gate-survey・比べる.html の cmp-survey-b）を かくす
// 前提：作ったもの（アンケート.html など）は 消さない。アドレスに ?reviews=on を付ければ 今までどおり
(() => {
  if (typeof document === "undefined" || Switches.on("REVIEWS", "off")) return;
  const hide = () => {
    for (const id of ["other-survey", "gate-survey", "cmp-survey-b"]) { // トップ・入口の案・比べる.html
      const a = document.getElementById(id);
      if (!a) continue;
      const li = a.closest("li") || a;
      li.style.display = "none";
    }
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", hide);
  else hide();
})();

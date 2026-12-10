// 📣 報告（カード291・11/24 10:4x 先生「生徒や利用者が バグなどを報告できる仕組みを 必ずどこかに。ボタンを押すと 画面写真が撮られて、ひとこと書いて共有できる」）
// 4つの画面（注文・事務室・弁当屋さん・食札）で 読む。
// ① 右下に 小さい 📣（report-open）② 押すと その時の 画面を 画面写真に（報告の窓は 写さない）→ 窓に 小さく 見せる。「撮りなおす」「写真をつけない」
// ③ しゅるい（こわれている／使いにくい／アイデア）・ひとこと（200字まで）。「名前や番号など、ほかの人の情報は書かないでね」
// ④「送る」→ data の addReport（本物は「報告」の リストに 足すだけ）。版・画面・端末・時刻は 自動。送れたら「受け取りました」
// ⑤ 事務室の画面には 届いた報告の 一覧（report-list・写真を押すと 大きく）。生徒は 自分が 送った分だけ（リストの 権限）
// 画面写真：新しい 道具は 入れない（0KB・速さ 251 を くずさない）。ブラウザの SVG（foreignObject）で 今の 画面を 絵に して 小さい JPEG に する。
//   写真（img）は 写らない ことが ある。撮れない 端末（古い Safari など）では「写真なしで 送る」に なる（止まらない）
// 見た目は いちばん少し（🎨デザイン へ）
const Report = (() => {
  const KINDS = ["こわれている", "使いにくい", "アイデア"];
  const MAX_TEXT = 200;
  const MAX_PHOTO = 60000; // リストの 1つの 列に 入る 字の数より 少なく
  let photo = ""; // 撮った 写真（data URL）
  let draft = ""; // 書きかけの ひとこと（カード359：窓の 外を 押して 閉じても、次に 開くと のこっている。送れたら 空に）

  function screenName() {
    const mode = typeof BentoScreen !== "undefined" && BentoScreen ? BentoScreen.mode : "";
    return { order: "注文", office: "事務室", shop: "弁当屋さん", label: "食札", bill: "請求" }[mode] || mode || document.title || "";
  }
  function version() { return typeof APP_VERSION !== "undefined" ? APP_VERSION : ""; }
  function device() {
    const n = typeof navigator !== "undefined" ? navigator : {};
    return (n.userAgent || "").slice(0, 160) + "｜" + (typeof window !== "undefined" ? window.innerWidth + "×" + window.innerHeight : "");
  }

  // 今の 画面を 絵に する（見えている ところ だけ）。できなければ ""
  function capture() {
    return new Promise((resolve) => {
      try {
        const body = document.body;
        const root = body.getRootNode ? body.getRootNode() : document;
        const css = [...(root.querySelectorAll ? root.querySelectorAll("style") : [])].map((s) => s.textContent).join("\n");
        const r = body.getBoundingClientRect();
        const w = Math.max(320, Math.min(window.innerWidth, 1400));
        const h = Math.max(320, Math.min(window.innerHeight, 1400));
        const clone = body.cloneNode(true);
        for (const el of clone.querySelectorAll("#report-open, #report-dialog, dialog, script, img, video, canvas, iframe")) el.remove();
        const wrap = document.createElement("div");
        wrap.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
        wrap.style.cssText = "position:relative;width:" + w + "px;height:" + h + "px;overflow:hidden;background:#fff;";
        clone.style.position = "absolute";
        clone.style.left = Math.round(r.left) + "px";
        clone.style.top = Math.round(r.top) + "px";
        clone.style.width = Math.round(r.width) + "px";
        const style = document.createElement("style");
        style.textContent = css.replace(/:host/g, ".bento-host");
        wrap.append(style, clone);
        const xml = new XMLSerializer().serializeToString(wrap);
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '"><foreignObject width="100%" height="100%">' + xml + "</foreignObject></svg>";
        const img = new Image();
        const done = (v) => { clearTimeout(timer); resolve(v); };
        const timer = setTimeout(() => done(""), 4000);
        img.onload = () => {
          try {
            let scale = Math.min(1, 640 / w);
            for (let i = 0; i < 4; i++) {
              const c = document.createElement("canvas");
              c.width = Math.round(w * scale);
              c.height = Math.round(h * scale);
              const g = c.getContext("2d");
              g.fillStyle = "#fff";
              g.fillRect(0, 0, c.width, c.height);
              g.drawImage(img, 0, 0, c.width, c.height);
              const url = c.toDataURL("image/jpeg", 0.5);
              if (url.length <= MAX_PHOTO) { done(url); return; }
              scale *= 0.7;
            }
            done("");
          } catch (e) { done(""); } // 絵に できない 端末（canvas が よごれる など）
        };
        img.onerror = () => done("");
        img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
      } catch (e) { resolve(""); }
    });
  }

  function el(tag, props, text) {
    const e = document.createElement(tag);
    Object.assign(e, props || {});
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function openDialog() {
    let dlg = document.getElementById("report-dialog");
    if (!dlg) {
      dlg = el("dialog", { id: "report-dialog", className: "report-dialog" });
      dlg.setAttribute("aria-labelledby", "report-title");
      dlg.style.cssText = "max-width:480px;width:calc(100% - 32px);padding:20px;border:none;border-radius:16px;";
      document.body.appendChild(dlg);
    }
    dlg.innerHTML = "";
    const title = el("h2", { id: "report-title" }, "📣 報告する");
    title.style.cssText = "margin:0 0 8px;font-size:20px;";
    const shot = el("div", { id: "report-shot", className: "report-shot" });
    shot.style.cssText = "margin:8px 0;padding:8px;border:1px dashed #999;border-radius:8px;text-align:center;font-size:14px;";
    const shotImg = el("img", { id: "report-shot-img", alt: "いまの 画面の 写真" });
    shotImg.style.cssText = "max-width:100%;max-height:160px;display:block;margin:0 auto 6px;";
    const shotMsg = el("p", { id: "report-shot-msg" }, "");
    shotMsg.style.margin = "4px 0";
    // カード317：窓の ボタンと しゅるいは 押しやすい 44px に
    const BTN = "min-height:44px;padding:0 16px;font:inherit;font-size:15px;cursor:pointer;";
    const retake = el("button", { type: "button", id: "report-retake" }, "撮りなおす");
    const noPhoto = el("button", { type: "button", id: "report-nophoto" }, "写真をつけない");
    retake.style.cssText = BTN;
    noPhoto.style.cssText = BTN;
    shot.append(shotImg, shotMsg, retake, " ", noPhoto);
    const kinds = el("fieldset", { className: "report-kinds" });
    kinds.style.cssText = "border:none;margin:8px 0;padding:0;display:flex;gap:12px;flex-wrap:wrap;";
    kinds.appendChild(el("legend", {}, "しゅるい"));
    KINDS.forEach((k, i) => {
      const lab = el("label");
      lab.style.cssText = "display:inline-flex;align-items:center;gap:4px;min-height:44px;padding-right:4px;cursor:pointer;";
      const r = el("input", { type: "radio", name: "report-kind", value: k, id: "report-kind-" + i });
      if (i === 0) r.checked = true;
      lab.append(r, " " + k);
      kinds.appendChild(lab);
    });
    const text = el("textarea", { id: "report-text", maxLength: MAX_TEXT, rows: 3, placeholder: "どこで 何が おきた？（" + MAX_TEXT + "字まで）" });
    text.style.cssText = "width:100%;box-sizing:border-box;font-size:16px;";
    text.value = draft;
    text.addEventListener("input", () => { draft = text.value; });
    const note = el("p", { className: "report-note" }, "名前や番号など、ほかの人の情報は書かないでね");
    note.style.cssText = "margin:4px 0 12px;font-size:13px;color:#666;";
    const msg = el("p", { id: "report-message", role: "status" }, "");
    msg.style.cssText = "margin:0 0 8px;font-weight:bold;";
    const back = el("button", { type: "button", id: "report-back" }, "やめる");
    const send = el("button", { type: "button", id: "report-send" }, "送る");
    const actions = el("div");
    actions.style.cssText = "display:flex;gap:12px;justify-content:flex-end;";
    back.style.cssText = BTN;
    send.style.cssText = BTN + "font-weight:bold;";
    actions.append(back, send);
    dlg.append(title, shot, kinds, text, note, msg, actions);

    const showShot = () => {
      shotImg.hidden = !photo;
      if (photo) shotImg.src = photo;
      shotMsg.textContent = photo ? "この 写真を つけて 送ります" : "写真なしで 送ります（この 端末では 撮れない ことが あります）";
    };
    const take = async () => {
      // 窓を いったん とじて（窓は 写さない）撮る
      const was = dlg.open;
      if (was) dlg.close();
      photo = await capture();
      if (was && !dlg.open) { try { dlg.showModal(); } catch (e) { dlg.setAttribute("open", ""); } }
      showShot();
    };
    retake.addEventListener("click", take);
    noPhoto.addEventListener("click", () => { photo = ""; showShot(); });
    back.addEventListener("click", () => dlg.close());
    send.addEventListener("click", () => {
      const kind = (dlg.querySelector('input[name="report-kind"]:checked') || {}).value || KINDS[0];
      const body = text.value.trim().slice(0, MAX_TEXT);
      if (!body && !photo) { msg.textContent = "ひとことを 書いてね"; text.focus(); return; }
      if (typeof OrderData === "undefined" || typeof OrderData.addReport !== "function") { msg.textContent = "⚠ この 画面からは 送れません"; return; }
      const ok = OrderData.addReport({ kind, text: body, photo, version: version(), screen: screenName(), device: device() });
      if (!ok) { msg.textContent = "⚠ 送れませんでした。もう一度 押してね"; return; }
      draft = ""; // 送れたので 書きかけは 空に
      dlg.innerHTML = "";
      const thanks = el("p", { id: "report-thanks" }, "✅ 受け取りました。ありがとう！");
      thanks.style.cssText = "font-size:20px;font-weight:bold;text-align:center;margin:16px 0;";
      const close = el("button", { type: "button", id: "report-close" }, "とじる");
      close.addEventListener("click", () => dlg.close());
      dlg.append(thanks, close);
    });
    return { dlg, take, showShot };
  }

  async function start() {
    photo = await capture(); // 窓を 出す 前に 撮る（窓は 写らない）
    const { dlg, showShot } = openDialog();
    showShot();
    try { dlg.showModal(); } catch (e) { dlg.setAttribute("open", ""); }
  }

  function mountButton() {
    if (document.getElementById("report-open")) return;
    const b = el("button", { type: "button", id: "report-open", className: "report-open", title: "📣 報告（こわれている・使いにくい・アイデア）" }, "📣");
    b.setAttribute("aria-label", "報告する（画面写真と ひとこと）");
    b.addEventListener("click", start);
    // 注文の 画面は、上の 帯（📅 🔍 ⚙️ の 並び・スクロールしても 上に残る）の ⚙️ の 前に 置く（カード315）
    //   右下に 固定すると、カートの「あと〇個」や 合計の「円」に かさなるため（iPhone・iPad・PC どれも）
    const actions = document.querySelector(".tabbar-actions");
    if (actions) {
      b.className = "icon-btn report-open";
      const dev = document.getElementById("dev-toggle");
      if (dev && dev.parentNode === actions) actions.insertBefore(b, dev); else actions.appendChild(b);
      return;
    }
    const order = typeof BentoScreen !== "undefined" && BentoScreen && BentoScreen.mode === "order";
    b.style.cssText = "position:fixed;right:12px;bottom:" + (order ? 96 : 16) + "px;z-index:50;width:44px;height:44px;border-radius:50%;border:1px solid #ccc;background:#fff;font-size:20px;line-height:1;box-shadow:0 2px 6px rgba(0,0,0,.2);opacity:.85;";
    document.body.appendChild(b);
  }

  // ⑤ 届いた報告の 一覧（事務室の 画面・押すと 読みこむ）
  function mountList(anchor) {
    if (!anchor || document.getElementById("report-list-box")) return;
    const box = el("section", { id: "report-list-box", className: "report-list-box" });
    box.setAttribute("aria-labelledby", "report-list-title");
    const h = el("h2", { id: "report-list-title" }, "📣 届いた報告");
    const load = el("button", { type: "button", id: "report-load" }, "読みこむ");
    load.style.cssText = "min-height:44px;padding:0 16px;font:inherit;cursor:pointer;"; // カード317
    const ul = el("ul", { id: "report-list", className: "report-list" });
    ul.style.cssText = "list-style:none;padding:0;";
    load.addEventListener("click", async () => {
      load.disabled = true;
      ul.innerHTML = "";
      let rows = [];
      try { rows = typeof OrderData.readReports === "function" ? await OrderData.readReports() : []; } catch (e) { ul.appendChild(el("li", {}, "⚠ 読めませんでした（リスト「報告」が まだ 無い など）")); }
      if (!rows.length && !ul.childElementCount) ul.appendChild(el("li", {}, "まだ ありません"));
      for (const r of rows) {
        const li = el("li", { className: "report-row" });
        li.style.cssText = "border-top:1px solid #ddd;padding:8px 0;";
        const t = r.at ? new Date(r.at) : null;
        const head = el("p", {}, (t ? (t.getMonth() + 1) + "/" + t.getDate() + " " + t.getHours() + ":" + String(t.getMinutes()).padStart(2, "0") + "　" : "") + "【" + (r.kind || "報告") + "】" + (r.screen || "") + "の 画面・v" + (r.version || "?"));
        head.style.cssText = "margin:0;font-weight:bold;";
        const body = el("p", {}, r.text || "（ひとこと なし）");
        body.style.margin = "4px 0";
        li.append(head, body);
        if (r.photo) {
          const img = el("img", { src: r.photo, alt: "報告の 画面写真", className: "report-thumb" });
          img.style.cssText = "max-width:160px;max-height:120px;cursor:zoom-in;border:1px solid #ccc;";
          img.addEventListener("click", () => { img.style.maxWidth = img.style.maxWidth === "100%" ? "160px" : "100%"; img.style.maxHeight = img.style.maxHeight === "none" ? "120px" : "none"; });
          li.appendChild(img);
        }
        const dev = el("p", {}, r.device || "");
        dev.style.cssText = "margin:4px 0 0;font-size:11px;color:#888;word-break:break-all;";
        li.appendChild(dev);
        ul.appendChild(li);
      }
      load.disabled = false;
      load.textContent = "読みなおす";
    });
    box.append(h, load, ul);
    anchor.appendChild(box);
  }

  // ---- 窓（ダイアログ）の 外を 押したら 閉じる（カード359・11/26 生徒「枠の 外を クリックしたら 閉じてほしい」）----
  // 報告.js は どの 画面にも 入っているので、ここで ぜんぶの 窓に きくように する（窓ごとに 書かない）
  // ・まわりの 暗い所（::backdrop）を 押すと、押した 物は 窓そのもの で、位置は 窓の 四角の 外 → 閉じる
  // ・押しはじめ（pointerdown）も 窓の 外の ときだけ（窓の 中で 文字を えらんで 外で はなしたときは 閉じない）
  // ・Esc と 同じく まず cancel を 送り、窓の 側で 止めて いれば（preventDefault）閉じない
  // ・📣 報告の 書きかけは 上の draft に のこる（次に 開くと 出る）
  const outside = (dlg, e) => {
    const r = dlg.getBoundingClientRect();
    return r.width > 0 && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom);
  };
  // 部品の中（Shadow DOM）では document で 聞くと 押した物が 部品の 箱に 見えるので、composedPath の 1つめ（本当に 押した物）を 見る
  const hit = (e) => (e.composedPath && e.composedPath()[0]) || e.target;
  let downOutside; // 押しはじめに 外を 押した 窓（押しはじめが 無い とき＝undefined）
  document.addEventListener("pointerdown", (e) => {
    const t = hit(e);
    downOutside = t && t.tagName === "DIALOG" && t.open && outside(t, e) ? t : null;
  }, true);
  document.addEventListener("click", (e) => {
    const t = hit(e);
    const was = downOutside;
    downOutside = undefined;
    if (!t || t.tagName !== "DIALOG" || !t.open || !outside(t, e)) return;
    if (was !== undefined && was !== t) return; // 押しはじめが 窓の 中だった（文字を えらんで 外で はなした など）
    const ev = new Event("cancel", { cancelable: true });
    if (!t.dispatchEvent(ev)) return;
    t.close();
  });

  mountButton();
  if (typeof BentoScreen !== "undefined" && BentoScreen && BentoScreen.mode === "office") mountList(document.querySelector(".bento-main") || document.querySelector("main") || document.body);
  return { capture, start, mountList };
})();

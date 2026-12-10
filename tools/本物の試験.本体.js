// 本物の SharePoint の上で「同時に注文・売り切れ・受け取り済・取り消し」を くり返す試験（カード185・165）
// 使い方：試しのサイトの ページ（お弁当_注文 など）を Chrome（DX ラボ）で開く → F12 → Console に このファイルを ぜんぶ はりつけて Enter
//   ・人数などを変えるときは、はりつける前に 下の CONFIG を書きかえる（または 先に window.本物の試験CONFIG = { people: 50 } と入れておく）
// ・部品の本物の読み書き（spData）を そのまま 何人ぶんも 動かす（1人ぶんごとに 別の「保存の箱」を持つ ＝ 別のブラウザと同じ）
// ・使うのは 試験の日（CONFIG.date）だけ。行は 消さない（足すだけ）
// ・回ごとに 印（クラス「試験HHMMSS」）を付けるので、2回目に動かしても 前の回と まざらずに 数えられる
// ・注文は 事務室の「代わりに注文」と同じ形（だれの分かは クラス＋番号）。名前は 入れない
// ・おわったら 表（○×）を Console に出し、window.本物の試験の結果 にも のこす
(async () => {
  const CONFIG = Object.assign({
    date: "2026-12-01",        // 試験の日（本物の注文が入らない日）
    people: 30,                // 同時に注文する 架空の人数（20〜50）
    item: "chickennanban",     // 取り合う品（メニューの ItemId）
    limitAdd: 5,               // その日の上限を「いまの数 ＋ これ」にして 取り合う
    receive: 3,                // 弁当屋さんで 受け取り済にする数
    selfCancel: 2,             // 自分で 取り消す数
    spreadMs: 1500,            // 押す時刻の ばらつき（0〜この ミリ秒）
  }, (typeof window !== "undefined" && window.本物の試験CONFIG) || {});
  // 部品から動かすとき、前の回の「この回の結果」は 部品が 受けとる（window.本物の試験の結果 にも のこす）
  const LIST_SCHEMA = "__LIST_SCHEMA__";
  const SP_DATA = "__SP_DATA__";

  const t0 = Date.now();
  const stamp = new Date();
  const RUN = "試験" + String(stamp.getHours()).padStart(2, "0") + String(stamp.getMinutes()).padStart(2, "0") + String(stamp.getSeconds()).padStart(2, "0");
  const month = CONFIG.date.slice(0, 7);
  // 部品の「試験」画面（カード191）から動かすときは、部品が 本物の spHttpClient・サイトのアドレス・書き出し先を わたす
  const W = typeof window !== "undefined" ? window : {};
  const injected = W.本物の試験HTTP; // 部品の this.context.spHttpClient
  const SP_HTTP = W.本物の試験SPHTTP || { SPHttpClient: { configurations: { v1: {} } } }; // 部品の @microsoft/sp-http
  const CFG = SP_HTTP.SPHttpClient.configurations.v1;
  const web = W.本物の試験WEB || (typeof _spPageContextInfo !== "undefined" && _spPageContextInfo.webAbsoluteUrl) || location.href.split("/SitePages/")[0];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const log = (...a) => { console.log("【本物の試験 " + RUN + "】", ...a); if (typeof W.本物の試験LOG === "function") W.本物の試験LOG(a.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join(" ")); };

  // ---- SharePoint とのやりとり（fetch）。429（混んでいる）は 記録する（spData に そのまま返す）----
  const net = { requests: 0, e429: 0, retryAfter: [], e5xx: 0, other: 0 };
  let digest = "";
  async function getDigest() {
    const r = await fetch(web + "/_api/contextinfo", { method: "POST", headers: { Accept: "application/json;odata=nometadata" }, credentials: "same-origin" });
    digest = (await r.json()).FormDigestValue;
  }
  async function call(url, init) {
    net.requests += 1;
    const res = await fetch(url, Object.assign({ credentials: "same-origin" }, init));
    if (res.status === 429) { net.e429 += 1; net.retryAfter.push(res.headers.get("Retry-After") || "?"); }
    else if (res.status >= 500) net.e5xx += 1;
    else if (!res.ok && res.status !== 404) net.other += 1;
    return res;
  }
  async function count(p) {
    net.requests += 1;
    const res = await p;
    if (res.status === 429) { net.e429 += 1; net.retryAfter.push((res.headers && res.headers.get && res.headers.get("Retry-After")) || "?"); }
    else if (res.status >= 500) net.e5xx += 1;
    else if (!res.ok && res.status !== 404) net.other += 1;
    return res;
  }
  const http = injected
    ? { get: (url, c, o) => count(injected.get(url, CFG, o)), post: (url, c, o) => count(injected.post(url, CFG, o)) } // 部品の spHttpClient（digest も まかせる）
    : {
      get: (url, _c, o) => call(url, { headers: (o && o.headers) || {} }),
      post: (url, _c, o) => call(url, { method: "POST", headers: Object.assign({}, (o && o.headers) || {}, { "X-RequestDigest": digest }), body: o && o.body }),
    };

  // ---- spData を 1人ぶんずつ 作る（それぞれ 自分の「保存の箱」）----
  function load(code, deps, storage) {
    const module = { exports: {} };
    // localStorage を 引数で わたして、その人だけの箱にする
    // navigator も わたさない（1人ずつ 別のブラウザ：送る係の鍵 navigator.locks を 取り合わないように・カード188）
    new Function("exports", "require", "module", "localStorage", "navigator", code)(module.exports, (n) => deps[n], module, storage, undefined);
    return module.exports;
  }
  function person(name, info) {
    const box = new Map();
    const storage = { getItem: (k) => (box.has(k) ? box.get(k) : null), setItem: (k, v) => box.set(k, String(v)), removeItem: (k) => box.delete(k) };
    const schema = load(LIST_SCHEMA, {}, storage);
    const sp = load(SP_DATA, { "@microsoft/sp-http": SP_HTTP, "./listSchema": schema }, storage);
    const d = new sp.SpData(http, web, { displayName: name, loginName: name });
    if (info) d.login(info);
    d.notices = [];
    d.onNotice = (text, result) => d.notices.push({ text, result });
    return d;
  }
  // 送る（429 などで 残ったら、少し待って 送りなおす。画面の「送りなおし」の かわり）
  async function send(d) {
    for (let k = 0; k < 8; k++) {
      try { await d.flushOutbox(); } catch (e) { /* 通信の失敗 → 待って もう一度 */ }
      if (d.getOutbox().length === 0) return 0;
      await sleep(1000 * (k + 1));
    }
    return d.getOutbox().length;
  }
  // 開く（読みこみ）。混んでいて 失敗したら 待って やりなおす（本物の画面なら 開きなおす）
  async function open(d) {
    for (let k = 0; k < 6; k++) {
      try { await d.init([month]); return true; } catch (e) { console.warn("開けない：", e && e.message); await sleep(1500 * (k + 1)); }
    }
    return false;
  }
  const liveCount = (d) => d.getOrdersByDate(CONFIG.date).filter((o) => o.status !== "取り消し").reduce((a, o) => a + o.items.filter((x) => x.id === CONFIG.item).reduce((q, x) => q + x.qty, 0), 0);

  if (!injected) await getDigest();
  log("はじめます", CONFIG);

  // ① 事務室：いまの数を見て、上限を「いま＋limitAdd」にする
  const office = person("事務室（試験）", null);
  office.by = "事務室";
  if (!(await open(office))) { console.error("事務室が 開けませんでした"); return; }
  const menu = office.getMenu().find((m) => m.id === CONFIG.item);
  if (!menu) { console.error("メニューに " + CONFIG.item + " がありません（tools にある メニューを入れる.js を先に）"); return; }
  const before = liveCount(office);
  const limit = before + CONFIG.limitAdd;
  office.addLimits(CONFIG.date, Object.assign({}, office.getLimits(CONFIG.date), { [CONFIG.item]: limit }));
  await send(office);
  log("上限：" + CONFIG.date + " の " + menu.name + " を " + limit + "個に（いま " + before + "個）");

  // ② 架空の人が それぞれ開いて、ばらばらに 押す（事務室の「代わりに注文」と同じ形・クラス＝この回の印）
  const tOrder = Date.now();
  const people = await Promise.all(Array.from({ length: CONFIG.people }, async (_, i) => {
    const d = person("DX ラボ", null);
    if (!(await open(d))) return { d, i, noOpen: true };
    await sleep(Math.random() * CONFIG.spreadMs);
    if (typeof d.refreshTickets === "function") await d.refreshTickets().catch(() => undefined); // 押す直前に 読みなおす（181番と同じ）
    const left = (d.getLimits(CONFIG.date)[CONFIG.item] ?? Infinity) - liveCount(d);
    if (left < 1) return { d, i, stopped: true };
    d.addOrders({ shop: "bento", date: CONFIG.date, items: [{ id: menu.id, name: menu.name, size: "normal", price: menu.price, qty: 1 }], totalCount: 1, totalPrice: menu.price,
      person: RUN + " " + (i + 1) + "番", personClass: RUN, personNumber: String(i + 1), personName: "", enteredBy: "事務室", buyer: "" });
    const mine = d.getOrders().filter((o) => o.personClass === RUN && o.personNumber === String(i + 1))[0];
    const left2 = await send(d);
    return { d, i, id: mine && mine.id, left: left2 };
  }));
  const orderMs = Date.now() - tOrder;
  const placed = people.filter((p) => p.id);

  // ③ 弁当屋さんで 受け取り済・自分で 取り消す
  const shop = person("弁当屋さん（試験）", null);
  shop.by = "弁当屋さん";
  if (!(await open(shop))) { console.error("弁当屋さんが 開けませんでした"); return; }
  const mineRun = () => shop.getOrdersByDate(CONFIG.date).filter((o) => o.personClass === RUN);
  const okOnes = mineRun().filter((o) => o.status !== "取り消し");
  const toReceive = okOnes.slice(0, CONFIG.receive);
  for (const o of toReceive) shop.addStatus(o.id, "受け取り済");
  await send(shop);
  const toCancel = placed.filter((p) => !toReceive.some((o) => o.id === p.id)).filter((p) => p.d.getOrders().some((o) => o.id === p.id && o.status !== "取り消し")).slice(0, CONFIG.selfCancel);
  for (const p of toCancel) p.d.addStatus(p.id, "取り消し", { by: "自分" });
  await Promise.all(toCancel.map((p) => send(p.d)));

  // ④ 開きなおして（リストから 読みなおして）数える
  const check = person("たしかめ（試験）", null);
  if (!(await open(check))) { console.error("たしかめが 開けませんでした"); return; }
  const day = check.getOrdersByDate(CONFIG.date);
  const run = day.filter((o) => o.personClass === RUN);
  const nos = day.map((o) => o.no).filter((n) => typeof n === "number");
  const dupNo = nos.length - new Set(nos).size;
  const pending = day.filter((o) => typeof o.no !== "number").length;
  const live = liveCount(check);
  const soldCanceled = run.filter((o) => o.status === "取り消し").length - toCancel.length;
  const soldNotice = people.filter((p) => p.d.notices.some((n) => n.result === "failed")).length;
  const received = run.filter((o) => o.status === "受け取り済").length;
  const unsent = people.reduce((a, p) => a + (p.d ? p.d.getOutbox().length : 0), 0) + office.getOutbox().length + shop.getOutbox().length;
  // 同じ注文が2回 入っていないか（受付の行を じかに読む）
  const raw = await (await http.get(web + "/_api/web/lists/getbytitle('受付_" + month + "')/items?$top=5000&$select=OrderId&$filter=" + encodeURIComponent("OrderDate eq '" + CONFIG.date + "'"), CFG, { headers: { Accept: "application/json;odata=nometadata" } })).json();
  const ids = (raw.value || []).map((r) => r.OrderId);
  const twice = ids.length - new Set(ids).size;
  const shownDiff = placed.filter((p) => { const a = p.d.getOrders().find((o) => o.id === p.id); const b = day.find((o) => o.id === p.id); return a && b && a.no !== b.no; }).length;

  const rows = [
    { たしかめ: "この回の注文（" + RUN + "）", 答え: placed.length + "件 送った", 本物: run.length + "件", 結果: run.length === placed.length ? "○" : "×" },
    { たしかめ: "番号の重なり（その日 ぜんぶ）", 答え: "0件", 本物: dupNo + "件", 結果: dupNo === 0 ? "○" : "×" },
    { たしかめ: "番号が まだ決まっていない", 答え: "0件", 本物: pending + "件", 結果: pending === 0 ? "○" : "×" },
    { たしかめ: "上限こえ（" + menu.name + "）", 答え: "≦ " + limit + "個", 本物: live + "個", 結果: live <= limit ? "○" : "×" },
    { たしかめ: "売り切れの人が出たら 上限まで 入っている（自分の取り消しの前）", 答え: soldNotice > 0 ? limit + "個" : "（売り切れ なし）", 本物: (live + toCancel.length) + "個", 結果: soldNotice === 0 || live + toCancel.length === limit ? "○" : "×" },
    { たしかめ: "「売り切れでした」＝売り切れの取り消し", 答え: soldCanceled + "人", 本物: soldNotice + "人", 結果: soldCanceled === soldNotice ? "○" : "×" },
    { たしかめ: "受け取り済が のこる", 答え: toReceive.length + "件", 本物: received + "件", 結果: received === toReceive.length ? "○" : "×" },
    { たしかめ: "送る待ち（送りなおしのあと）", 答え: "0件", 本物: unsent + "件", 結果: unsent === 0 ? "○" : "×" },
    { たしかめ: "同じ注文が2回（受付）", 答え: "0行", 本物: twice + "行", 結果: twice === 0 ? "○" : "×" },
    { たしかめ: "画面の番号と 読みなおした番号", 答え: "同じ", 本物: shownDiff + "件ちがう", 結果: shownDiff === 0 ? "○" : "×" },
  ];
  const result = {
    run: RUN, date: CONFIG.date, people: CONFIG.people, stoppedOnScreen: people.filter((p) => p.stopped).length, couldNotOpen: people.filter((p) => p.noOpen).length, limit,
    orderSeconds: Math.round(orderMs / 100) / 10, totalSeconds: Math.round((Date.now() - t0) / 100) / 10,
    network: net, ok: rows.every((r) => r.結果 === "○"), rows,
  };
  console.table(rows);
  log((result.ok ? "ぜんぶ ○" : "× があります") + "：注文 " + result.orderSeconds + "秒・ぜんぶで " + result.totalSeconds + "秒・通信 " + net.requests + "回・429（混んでいる）" + net.e429 + "回（Retry-After：" + (Object.entries(net.retryAfter.reduce((m, v) => ((m[v] = (m[v] || 0) + 1), m), {})).map(([v, n]) => v + "秒×" + n + "回").join("・") || "なし") + "）・500台 " + net.e5xx + "回・画面で止まった " + result.stoppedOnScreen + "人");
  if (typeof window !== "undefined") window.本物の試験の結果 = (window.本物の試験の結果 || []).concat([result]);
  return result;
})();

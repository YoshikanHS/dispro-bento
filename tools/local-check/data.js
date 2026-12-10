// 注文データの読み書き（ここ1か所にまとめる）
// 画面の動き（app.js）は、ここに「注文をちょうだい」「注文を足して」と頼むだけ。
// 今は、ブラウザの保存（localStorage）に入れている（架空のデータ）。
// あとで学校のリスト（表）につなぎかえるときは、このファイルだけを直せばよい。
// ※ 項目の名前（shop・date・items など）と状態の名前は仮。生徒の話し合いで決まったら直す
//
// 注文表は「足すだけ」：一度書いた行は消さない・書きかえない。
//   ・注文の行   { kind: "order",  id, shop, date, items, totalCount, totalPrice, orderedAt }
//               items の1行 { id, name, size?, price, qty }（size は量を選べる品だけ。同じ品でも量がちがえば別の行）
//   ・状態の行   { kind: "status", orderId, status, at }   … 取り消し・支払い などを1行足して残す
// 注文の「今の状態」は、その注文についていちばん新しい状態の行（無ければ「未払い」）
//
// ---- 読み方は「必要な分だけ」「同じものは2回取らない」（カード108・すぐ開くため）----
// ・同じ中身を何回も読みなおさない：保存してある文字が前と同じなら、前に読んだ結果（注文の一覧）をそのまま使う
//   （ほかのタブで書きかわると文字が変わるので、そのときだけ読みなおす）
// ・画面は、ぜんぶの注文ではなく 要る分だけを頼む：getOrdersByDate（その日の分）・getOrdersByPerson（その人の分）
// 前提：あとで学校の SharePoint リストにつなぐときは、この形のまま 中身だけを入れかえる
//   ・必要な列だけ取る（$select=Title,date,items,status など）
//   ・必要な行だけ取る（その日の分：$filter=date eq '2026-11-24'／その人の分：$filter=person eq '…'）
//   ・いちどに取る数を決める（$top=200。足りなければ次の分を取る）
//   ・取ったものは おぼえておき、同じものは2回取らない（書いたときと、時間がたったときだけ取りなおす）

// ---- アンケートの「伏せ字にする言葉」（ここを書きかえると変わる）----
// 「みんなの声」に出すとき、この一覧の言葉は ＊＊ にして見せる（悪口が書かれそう、という心配への案）。
// ※ 今は、たしかめるための架空のやさしい例の言葉だけ。どんな言葉を入れるかは、生徒の話し合いで決める
const MASK_WORDS = ["まずい", "きらい", "いまいちすぎ"];

// ---- 来なかった回数と注文の停止（カード97・11/18 夜 先生）----
// 前提：カードには「app.js の上」とあるが、app.js を読まない事務室・弁当屋さんの画面でも使うので、ここ（data.js の上）に置いた
const PICKUP_DEADLINE = "13:00"; // その日のこの時刻を過ぎて「受け取り済」でない注文は「来なかった」と数える
const NOSHOW_DAYS = 30;          // この日数の中で
const NOSHOW_LIMIT = 3;          // この回数「来なかった」になったら、その人の注文を止める
// ポイントの特典（カード111）：何ポイントで 特典を1回使えるか（使うと そのポイントが へる）
// 11/18 夜 先生「今の紙のルールに合わせる」→ 20ポイントで とり天パック（4個入）（カード123）
const POINT_USE = 20;
// ポイントがつく 1回の注文の合計（カード123・紙のルール「400円以上の購入で 1ポイント」）
// 前提：カードには「app.js の上」とあるが、弁当屋さんの画面でも数えるので ここに置いた
const POINT_MIN_YEN = 500; // 11/24 放課後 先生「500円以上 お買い物した人が 1ポイント」（前は 400・spData と 同じ）
// --------------------------------------------------------------

const OrderData = (() => {
  // ブラウザに保存するときの名前
  const STORAGE_KEY = "bento-orders";

  // 状態の名前（仮）
  const STATUS = {
    unpaid: "未払い",
    paid: "支払済",
    received: "受け取り済",
    canceled: "取り消し",
    noshow: "来なかった", // 受け取りの時刻を過ぎても取りに来なかった（カード97）
  };

  // 量の名前（仮）。注文の品の行に size（small／normal／large）として残る。量を選べない品には size が無い
  const SIZE_NAMES = {
    small: "小盛り",
    normal: "普通",
    large: "大盛り",
  };

  // 前に読んだもの（同じものは2回取らない・カード108）
  let cacheRaw = null;    // 前に読んだときの 保存してある文字
  let cacheRows = [];     // そのとき読んだ行
  let cacheOrders = null; // そのとき作った注文の一覧（作っていなければ null）
  let cacheByDate = null; // 日ごとの注文（作っていなければ null）
  let cacheNoShowOn = null; // 作ったときの「来なかった の 数え」（カード368・かわったら 作りなおす）
  // カード386：生徒の 画面（注文する）か。mountScreen が 画面を 出す ときに setStudentView で 知らせる（事務室・弁当屋さんは false）
  let studentView = false;
  let cacheStudentView = null;
  function setStudentView(on) { studentView = !!on; }

  // 保存してある行を全部読む（読めないときは、からの一覧）
  // 保存してある文字が前と同じなら、読みなおさない
  function readRows() {
    let raw = "";
    try {
      raw = localStorage.getItem(STORAGE_KEY) || "";
    } catch (e) {
      raw = ""; // 保存できないブラウザでも、画面は動くようにする
    }
    if (raw !== cacheRaw) {
      cacheRaw = raw;
      try {
        cacheRows = JSON.parse(raw || "[]") || [];
      } catch (e) {
        cacheRows = [];
      }
      cacheOrders = null;
      cacheByDate = null;
    }
    return cacheRows.slice(); // 使う側が足しても、前に読んだものが変わらないように
  }

  // 行を後ろに足す（前の行はさわらない）。できたら true
  function appendRows(newRows) {
    try {
      const rows = readRows();
      rows.push(...newRows);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(rows));
      return true;
    } catch (e) {
      return false;
    }
  }

  // 注文の番号を作る（例：o-1763350000000-1）
  let serial = 0;
  function newId() {
    serial += 1;
    return "o-" + Date.now() + "-" + serial;
  }

  // 注文を全部、今の状態つきで返す（古い順）
  // 前と同じ中身なら、前に作った一覧を使う（1つ1つの注文は写しを返すので、使う側が書きかえても大丈夫）
  function getOrders() {
    return buildOrders().map((o) => ({ ...o }));
  }

  // その日の注文だけ（取り消しもふくむ・古い順）。何回呼んでも、日ごとに分けるのは1回だけ
  function getOrdersByDate(date) {
    buildOrders();
    if (!cacheByDate) {
      cacheByDate = {};
      for (const o of cacheOrders) (cacheByDate[o.date] || (cacheByDate[o.date] = [])).push(o);
    }
    return (cacheByDate[date] || []).map((o) => ({ ...o }));
  }

  // ---- 人の見分け方（カード138）----
  // 「クラス＋番号」（例「1年1組 3番」）で見分ける。ログインした人の「1年1組 3番 生徒A」も、
  // 事務室が代わりに入れた「1年1組 3番」も 同じ人にする（履歴・ポイント・来なかった・止まっている人）
  // 番号の無い人（先生「職員室 先生A」など）は、書いてあるまま
  function personKey(person) {
    const parts = String(person || "").trim().split(/\s+/);
    return parts.length >= 2 && /^\d+番$/.test(parts[1]) ? parts[0] + " " + parts[1] : parts.join(" ");
  }

  // その人の注文だけ（取り消しもふくむ・古い順）
  function getOrdersByPerson(person) {
    if (!person) return [];
    const key = personKey(person);
    return buildOrders().filter((o) => personKey(o.person) === key).map((o) => ({ ...o }));
  }

  // 注文の一覧を作る（中身が前と同じなら、前に作ったものをそのまま返す）
  function buildOrders() {
    const rows = readRows();
    const noshowOn = getNoShowOn();
    if (cacheOrders && cacheNoShowOn === noshowOn && cacheStudentView === studentView) return cacheOrders;
    cacheStudentView = studentView;
    cacheByDate = null;
    const orders = [];
    const byId = {};
    const countByDate = {}; // その日の通し番号を数える
    rows.forEach((row, i) => {
      // 注文の行だけ（状態の行・解除の行〔カード97〕などは とばす）
      if (row.kind && row.kind !== "order") return;
      if (isPracticeId(row.id)) return; // 🧪 練習の注文は 入れない（カード351・事務室の一覧は getPracticeOrders）
      // 前に保存した注文（kind・id が無い）も、注文として読む
      const order = { ...row, id: row.id || "old-" + i, status: STATUS.unpaid };
      // その日の通し番号（No.1, No.2 …）。注文表は足すだけなので、一度付いた番号は変わらない
      // （取り消した注文も番号は使ったまま）
      // 注文したときに番号を保存してあれば それを使う（カード138：あとで数え直さないので、卒業した人を消しても 番号が変わらない）
      // 保存していない前の注文だけ、今までどおり 並び順から数える
      const saved = Number(row.no) || 0;
      countByDate[order.date] = saved ? Math.max(countByDate[order.date] || 0, saved) : (countByDate[order.date] || 0) + 1;
      order.no = saved || countByDate[order.date];
      orders.push(order);
      byId[order.id] = order;
    });
    // 状態の行を古い順にあてはめる（いちばん新しいものが残る）
    // 🚫 来なかった の 数えが オフの あいだ（カード368・はじめは オフ）：自動で つけた「来なかった」の 行は とばす（行は 消さない → オンで もどる）
    for (const row of rows) {
      if (row.kind !== "status" || !byId[row.orderId]) continue;
      if (!noshowOn && row.status === STATUS.noshow && row.auto) continue;
      // カード386：数えが オフの 間は、事務室が 手で 入れた「来なかった」も 生徒の 画面（注文する）には 出さない（本物の spData の studentView と 同じ）
      if (!noshowOn && row.status === STATUS.noshow && studentView) continue;
      byId[row.orderId].status = row.status;
    }
    cacheNoShowOn = noshowOn;
    cacheOrders = orders; // おぼえておく（中身が変わるまで 作りなおさない）
    return orders;
  }

  // 注文を足す（1件でも、何件かまとめてでもよい）。できたら true
  function addOrders(newOrders) {
    const list = Array.isArray(newOrders) ? newOrders : [newOrders];
    // ログイン中（見本）なら、「注文した人」を入れる（項目の名前は仮・カード93）
    //   person … 見せるための ひとまとめ（例「1年1組 3番 生徒A」）
    //   personClass … クラス／personNumber … 出席番号／personName … 名前（分けて残す）
    const info = getUserInfo();
    const who = info
      ? { person: getUser(), personClass: info.class || "", personNumber: info.number || "", personName: info.name || "" }
      : {};
    // 先生の注文（カード126）：その場では払わず、月末に まとめて請求する（buyer: "staff"・仮）
    if (info && info.role === "staff") who.buyer = "staff";
    // カード332：事務室の 人（本物では「お弁当_事務室」グループ・ここでは 架空の 見本で ログインの role が "office"）の 注文は 事務室の分（現金）
    if (info && info.role === "office") who.buyer = "office";
    // 控えの番号を 注文したときに決めて 保存する（カード138）：その日の いちばん大きい番号＋1
    // カード377（11/27 先生の 決定）：同じ日・同じ人の 2回目からの 注文は 1回目と 同じ 番号（取り消した あとに また 頼んでも 同じ）
    const top = {};
    const mine = {}; // "日付|人" → 番号
    // カード389：🧪 練習中の 注文は 本当の 注文と 同じ 番号に まとめない（練習 どうし・本当 どうし）
    const keyOf = (date, person, practice) => (person ? date + "|" + personKey(person) + (practice ? "|p" : "") : "");
    for (const ord of buildOrders()) {
      top[ord.date] = Math.max(top[ord.date] || 0, Number(ord.no) || 0);
      const k = keyOf(ord.date, ord.person, isPracticeOrder(ord));
      if (k && !mine[k]) mine[k] = Number(ord.no) || 0;
    }
    // カード363：練習モードでも ふつうの 注文と 同じ（前の p- の 別の 道は やめた）
    const rows = list.map((o) => {
      const { practice: _p, ...rest } = o;
      o = rest;
      const k = keyOf(o.date, o.person || who.person, practiceAt(o.orderedAt || new Date().toISOString()));
      let no = k && mine[k];
      if (!no) { top[o.date] = (top[o.date] || 0) + 1; no = top[o.date]; if (k) mine[k] = no; }
      return { kind: "order", id: newId(), ...who, ...o, no: no };
    });
    return appendRows(rows);
  }

  // ---- ログイン（見本）----
  // 今は、架空のアカウントをブラウザにおぼえるだけ（本物のログインはしない）。
  // 本物の学校のアカウントでログインするときは、ここ（getUserInfo・getUser・login・logout）をつなぎかえる
  // おぼえる形（仮・カード93）：{ account: "1年1組 生徒A"（ボタンの見分け）, class: "1年1組", number: "3", name: "生徒A" }
  // ※ 前に名前だけ（文字）でおぼえていたときは、name だけの形として読む
  const USER_KEY = "bento-user";

  // ログイン中の人（していなければ null）
  function getUserInfo() {
    let raw = "";
    try {
      raw = localStorage.getItem(USER_KEY) || "";
    } catch (e) {
      return null;
    }
    if (!raw) return null;
    try {
      const info = JSON.parse(raw);
      if (info && typeof info === "object") return info;
    } catch (e) {
      // 前の形（名前だけ）
    }
    return { account: raw, class: "", number: "", name: raw };
  }

  // ログイン中の人を、見せるための ひとまとめの文字にする（例「1年1組 3番 生徒A」。していなければ ""）
  function getUser() {
    const info = getUserInfo();
    if (!info) return "";
    return [info.class, info.number ? info.number + "番" : "", info.name].filter(Boolean).join(" ");
  }

  // info は { account, class, number, name }（名前だけの文字でもよい）
  function login(info) {
    try {
      const value = typeof info === "string" ? { account: info, class: "", number: "", name: info } : info;
      localStorage.setItem(USER_KEY, JSON.stringify(value));
      return true;
    } catch (e) {
      return false;
    }
  }

  function logout() {
    try {
      localStorage.removeItem(USER_KEY);
    } catch (e) {
      // 保存できないブラウザでは、もともとログインしていない
    }
  }

  // 注文の状態を変える（＝状態の行を1行足す）。できたら true
  // extra を入れると、その行に足して残す（例：{ by: "事務室" } ＝ 事務室が変えた・カード92／{ fix: true, by } ＝「来なかった」を直した・カード97）
  function addStatus(orderId, status, extra) {
    return appendRows([{ kind: "status", orderId: orderId, status: status, ...(extra || {}), at: new Date().toISOString() }]);
  }

  // ---- その日の 確定の記録（カード275）----
  // getDayLog(date)：その日の注文の 状態の行と、その日の 印（「見ました」「弁当屋さん確認」）を 古い順に。印は orderId が "day:" ＋ 日付 の 状態の行
  // addDayMark(date, kind, by)：その日の 印を 足す（足すだけ）
  function getDayLog(date) {
    const ids = {};
    for (const o of getOrdersByDate(date)) ids[o.id] = true;
    return readRows()
      .filter((r) => r.kind === "status" && (ids[r.orderId] || r.orderId === "day:" + date))
      .map((r) => ({ orderId: r.orderId, status: r.status, by: r.by || "", at: r.at || "" }));
  }
  function addDayMark(date, kind, by) {
    return appendRows([{ kind: "status", orderId: "day:" + date, status: kind, by: by || "", at: new Date().toISOString() }]);
  }
  function getDeadline() { return "10:45"; } // しめ切り（app.js の ORDER_DEADLINE・spData と同じ）

  // メニュー表を返す（データ/メニュー.js の MENU_DATA。読みこめていないときは、からの一覧）
  function getMenu() {
    if (typeof MENU_DATA === "undefined") return [];
    const usual = getUsualLimits(); // いつもの数（カード237）を メニュー表の dailyLimit に 重ねる
    return MENU_DATA.map((m) => {
      if (!(m.id in usual)) return { ...m };
      const out = { ...m };
      if (usual[m.id] === null) delete out.dailyLimit;
      else out.dailyLimit = usual[m.id];
      return out;
    });
  }

  // ---- いつもの数（カード237）----
  // 品ごとの 毎日の 作れる数（{ 品: 数 か null〔上限なし〕}）。足すだけ・いちばん新しい行。書いていない品は メニュー表の dailyLimit
  const USUAL_KEY = "bento-usual-limits";
  function getUsualLimits() {
    try {
      const rows = JSON.parse(localStorage.getItem(USUAL_KEY)) || [];
      return rows.length ? { ...rows[rows.length - 1].limits } : {};
    } catch (e) {
      return {};
    }
  }
  function setUsualLimits(limits) {
    try {
      const rows = JSON.parse(localStorage.getItem(USUAL_KEY)) || [];
      rows.push({ limits: limits, at: new Date().toISOString() });
      localStorage.setItem(USUAL_KEY, JSON.stringify(rows));
      return true;
    } catch (e) {
      return false;
    }
  }

  // ---- アンケート（みんなの声）----
  // 注文表とは別の表に、足すだけで入れる。だれが書いたかは残さない
  // 1行の形（仮）：{ kind: "want"（食べてみたい）／"review"（感想）, text, at }
  // ---- おいしそう ♡（カード233）----
  // 1行＝だれか（getUser）が 品に ♡ を 押した／もどした（足すだけ）。人ごと・品ごとに いちばん新しい行が 今の ♡
  // 画面には 品ごとの 数と 自分が押したか だけ（だれが押したかは 出さない）
  const LIKE_KEY = "bento-likes";
  function readLikes() {
    try { return JSON.parse(localStorage.getItem(LIKE_KEY)) || []; } catch (e) { return []; }
  }
  function likeState() {
    const st = {};
    for (const r of readLikes()) { if (r.item && r.who) (st[r.item] = st[r.item] || {})[r.who] = !!r.on; }
    return st;
  }
  function getLikes() {
    const st = likeState();
    const out = {};
    for (const item of Object.keys(st)) out[item] = Object.values(st[item]).filter(Boolean).length;
    return out;
  }
  function isLiked(item) {
    const me = getUser();
    const st = likeState();
    return !!me && !!(st[item] && st[item][me]);
  }
  function toggleLike(item) {
    const me = getUser();
    if (!me || !item) return null;
    const on = !isLiked(item);
    try {
      const rows = readLikes();
      rows.push({ item, on, who: me, at: new Date().toISOString() });
      localStorage.setItem(LIKE_KEY, JSON.stringify(rows));
    } catch (e) {
      return null;
    }
    return on;
  }

  const VOICE_KEY = "bento-voices";

  // 声を全部、新しい順で返す
  function getVoices() {
    try {
      const rows = JSON.parse(localStorage.getItem(VOICE_KEY)) || [];
      return rows.slice().reverse();
    } catch (e) {
      return [];
    }
  }

  // 声を足す（1つでも、何こかまとめてでもよい）。できたら true
  function addVoices(newVoices) {
    const list = Array.isArray(newVoices) ? newVoices : [newVoices];
    try {
      const rows = JSON.parse(localStorage.getItem(VOICE_KEY)) || [];
      for (const v of list) rows.push({ ...v, at: new Date().toISOString() });
      localStorage.setItem(VOICE_KEY, JSON.stringify(rows));
      return true;
    } catch (e) {
      return false;
    }
  }

  // 伏せ字にする言葉（MASK_WORDS）を ＊＊ にした文を返す（保存した文はそのまま）
  function maskText(text) {
    let out = String(text);
    for (const w of typeof MASK_WORDS === "undefined" ? [] : MASK_WORDS) {
      if (w) out = out.split(w).join("＊＊");
    }
    return out;
  }

  // ---- 感想（星とハッシュタグ）----
  // 声とは別の表に、足すだけで入れる。だれが書いたかは残さない
  // 1行の形（仮）：{ item: "karaage", itemName: "からあげ弁当", orderId?, stars: 1〜5, tags: ["おすすめ", …], text?, at }
  // 感想は「1つの注文の品に1回」（カード87）：同じ注文（orderId）の同じ品の感想を また送ったときは「直す」で、
  // 前の行は消さずに新しい行を足し、読むときは新しい行が勝つ（平均や件数は1件のまま）
  // ※ orderId の無い行（前に送った感想）は、1つずつ数える
  const REVIEW_KEY = "bento-reviews";

  // 保存してある感想の行を全部（直す前の行もふくめて）
  function readReviewRows() {
    try {
      return JSON.parse(localStorage.getItem(REVIEW_KEY)) || [];
    } catch (e) {
      return [];
    }
  }

  // ---- 感想の行に だれ・どの注文 を残さない（カード136・仕様「だれが書いたかは残さない」）----
  // 感想の行（bento-reviews）：{ rid（感想の番号・でたらめ）, item, itemName, date（食べた日）, stars, tags, text?, replaces?（直した前の rid）, at }
  //   orderId・人の名前は 入れない
  // 「もう送ったか」「直す」は、このブラウザだけに おぼえる（bento-my-reviews：{ "日付|品": rid }）。感想の表には入らない
  // 前に orderId 付きで保存した行（136番より前）は、前と同じく「注文|品」で1つにまとめる
  const MY_REVIEWS_KEY = "bento-my-reviews";
  function readMyReviews() {
    try {
      return JSON.parse(localStorage.getItem(MY_REVIEWS_KEY)) || {};
    } catch (e) {
      return {};
    }
  }
  function reviewKey(r) {
    return r.orderId ? r.orderId + "|" + r.item : null;
  }

  // 感想を返す（直したものは 新しい方だけ。古い順）
  function getReviews() {
    const rows = readReviewRows();
    const replaced = new Set(rows.map((r) => r.replaces).filter(Boolean));
    const last = {};
    rows.forEach((r, i) => { if (reviewKey(r)) last[reviewKey(r)] = i; });
    return rows.filter((r, i) => !(r.rid && replaced.has(r.rid)) && (!reviewKey(r) || last[reviewKey(r)] === i));
  }

  // このブラウザで、その日のその品に もう送った感想（無ければ null）
  function getReviewOf(date, item) {
    const rid = readMyReviews()[date + "|" + item];
    if (!rid) return null;
    return getReviews().find((r) => r.rid === rid) || null;
  }

  // 感想を1つ足す（直すときも足す）。review：{ item, itemName, date, stars, tags, text? }
  // 自由に書く文（text）があれば、伏せ字にしてから入れる。できたら true
  function addReview(review) {
    try {
      const rows = readReviewRows();
      const row = { ...review, rid: "r-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8), at: new Date().toISOString() };
      delete row.orderId; // どの注文か（＝だれか）は残さない
      delete row.person;
      if (row.text) row.text = maskText(row.text);
      const mine = readMyReviews();
      const key = row.date + "|" + row.item;
      if (mine[key]) row.replaces = mine[key]; // 前に送った感想を 直す
      rows.push(row);
      localStorage.setItem(REVIEW_KEY, JSON.stringify(rows));
      mine[key] = row.rid;
      localStorage.setItem(MY_REVIEWS_KEY, JSON.stringify(mine));
      return true;
    } catch (e) {
      return false;
    }
  }

  // ---- その日の品ごとの上限（事務室で入れる・カード69）----
  // 注文表とは別の表に、足すだけで入れる。1行の形（仮）：{ date: "2026-11-24", limits: { katsucurry: 6, mix: null, … }, at }
  //   数 … その日はその数まで／null … その日は上限なし（事務室で空にして保存した）
  // 同じ日・同じ品で何回か保存したときは、新しい行が勝つ
  const LIMIT_KEY = "bento-limits";

  function readLimitRows() {
    try {
      return JSON.parse(localStorage.getItem(LIMIT_KEY)) || [];
    } catch (e) {
      return [];
    }
  }

  // その日に事務室が入れた上限を返す（例：{ katsucurry: 6, mix: null }）。
  // 入っていない品は、ここに出てこない（そのときはメニュー表の dailyLimit を使う）
  // カード237：その日の いちばん新しい行だけ（本物の spData と同じ。行に 無い品は いつもの数）
  function getLimits(date) {
    const out = {};
    let last = null;
    for (const row of readLimitRows()) if (row.date === date && row.limits) last = row;
    if (last) for (const [id, n] of Object.entries(last.limits)) out[id] = n === null || n === "" ? null : Number(n);
    return out;
  }
  function getDayLimits(date) { return getLimits(date); }
  // まとめの上限（カード307・本物の spData の getGroupLimits と同じ）。"g:品,品,品" の キーで いつもの数・この日だけ に 入れる。はじめは カレー3種で 6食
  const DEFAULT_GROUP_LIMITS = { "g:curryrice,katsucurry,toritencurry": 6 };
  function getGroupLimits(date) {
    const pickG = (o) => { const r = {}; for (const k of Object.keys(o || {})) if (k.indexOf("g:") === 0) r[k] = o[k]; return r; };
    const usual = { ...DEFAULT_GROUP_LIMITS, ...pickG(getUsualLimits()) };
    const day = pickG(getLimits(date));
    const val = (v) => (v === null || v === undefined || v === "" ? null : Number(v));
    return Object.keys({ ...usual, ...day }).map((key) => ({ key, ids: key.slice(2).split(",").filter(Boolean), limit: key in day ? val(day[key]) : val(usual[key]), usual: val(usual[key]) }));
  }

  // その日の上限を足す（limits の形は上と同じ）。できたら true
  function addLimits(date, limits) {
    try {
      const rows = readLimitRows();
      rows.push({ date: date, limits: limits, at: new Date().toISOString() });
      localStorage.setItem(LIMIT_KEY, JSON.stringify(rows));
      return true;
    } catch (e) {
      return false;
    }
  }

  // ---- 弁当屋さんが止めた品（売り切れにする・カード60）----
  // 注文表とは別の表に、足すだけで入れる。1行の形（仮）：{ date: "2026-11-24", item: "karaage", stopped: true（止める）／false（再開する）, at }
  // 同じ日・同じ品は、新しい行が勝つ
  const STOP_KEY = "bento-stops";

  // その日に止めている品（例：{ karaage: true }）
  function getStops(date) {
    let rows = [];
    try {
      rows = JSON.parse(localStorage.getItem(STOP_KEY)) || [];
    } catch (e) {
      rows = [];
    }
    const out = {};
    for (const row of rows) {
      if (row.date !== date) continue;
      if (row.stopped) out[row.item] = true;
      else delete out[row.item];
    }
    return out;
  }

  // その日のその品を止める（stopped: true）／再開する（false）。できたら true
  function setStop(date, item, stopped) {
    try {
      const rows = JSON.parse(localStorage.getItem(STOP_KEY)) || [];
      rows.push({ date: date, item: item, stopped: !!stopped, at: new Date().toISOString() });
      localStorage.setItem(STOP_KEY, JSON.stringify(rows));
      return true;
    } catch (e) {
      return false;
    }
  }

  // ---- 行事の日（事務室で入れる・カード80）----
  // 注文表とは別の表に、足すだけで入れる。1行の形（仮）：{ date: "2026-11-26", name: "体育大会", on: true（行事の日にする）／false（もどす）, at }
  // 同じ日で何回か入れたときは、新しい行が勝つ
  const EVENT_KEY = "bento-events";

  // 行事の日を返す（例：{ "2026-11-26": "体育大会" }。もどした日は入らない）
  function getEvents() {
    let rows = [];
    try {
      rows = JSON.parse(localStorage.getItem(EVENT_KEY)) || [];
    } catch (e) {
      rows = [];
    }
    const out = {};
    for (const row of rows) {
      if (row.on) out[row.date] = row.name || "行事";
      else delete out[row.date];
    }
    return out;
  }

  // 行事の日にする（on: true）／もどす（on: false）。できたら true
  function setEvent(date, name, on) {
    try {
      const rows = JSON.parse(localStorage.getItem(EVENT_KEY)) || [];
      rows.push({ date: date, name: name || "", on: !!on, at: new Date().toISOString() });
      localStorage.setItem(EVENT_KEY, JSON.stringify(rows));
      return true;
    } catch (e) {
      return false;
    }
  }

  // ---- まだ注文していないカート（カード91）----
  // 注文表とは別に、ブラウザにおぼえる（開き直しても残す・注文したら空になる）。これは足すだけではなく、毎回 上書きする
  // 形：{ "karaage|large": 1, "melon|none": 2 }（品の記号|量 → 個数）
  const CART_KEY = "bento-cart";

  function getCart() {
    try {
      const cart = JSON.parse(localStorage.getItem(CART_KEY));
      return cart && typeof cart === "object" ? cart : {};
    } catch (e) {
      return {};
    }
  }

  // カートをおぼえる。ids を入れると、その品の行だけを入れかえる（ほかの画面の品の行は残す）。できたら true
  function saveCart(cart, ids) {
    try {
      const all = ids ? getCart() : {};
      if (ids) for (const key of Object.keys(all)) if (ids.includes(key.split("|")[0])) delete all[key];
      for (const [key, qty] of Object.entries(cart)) if (qty > 0) all[key] = qty;
      localStorage.setItem(CART_KEY, JSON.stringify(all));
      return true;
    } catch (e) {
      return false;
    }
  }

  // ---- のこり（売れる）弁当（カード92）----
  // その日の注文のうち、その日の LEFTOVER_AFTER（10:45）より後に 事務室が取り消した分を、品ごとに数える（例：{ karaage: 1 }）
  // 前提：もとにもどした（取り消しのあとに ほかの状態の行がある）注文は数えない
  function getLeftovers(date) {
    const rows = readRows();
    const [h, m] = (typeof LEFTOVER_AFTER === "undefined" ? "10:45" : LEFTOVER_AFTER).split(":").map(Number);
    const late = {}; // 注文の番号 → 遅い時刻に事務室が取り消したか
    for (const row of rows) {
      if (row.kind !== "status") continue;
      if (row.status !== STATUS.canceled) {
        delete late[row.orderId];
        continue;
      }
      const at = new Date(row.at);
      const day = at.getFullYear() + "-" + String(at.getMonth() + 1).padStart(2, "0") + "-" + String(at.getDate()).padStart(2, "0");
      late[row.orderId] = row.by === "事務室" && day === date && at.getHours() * 60 + at.getMinutes() >= h * 60 + m;
    }
    const out = {};
    for (const o of getOrders()) {
      if (o.date !== date || !late[o.id]) continue;
      for (const line of o.items) out[line.id] = (out[line.id] || 0) + line.qty;
    }
    return out;
  }

  // ---- その日の受け付けを止める（カード63）----
  // 事務室・弁当屋さんが「今日の注文を止める」を押すと、その日の注文を全部止める（品ごとの「売り切れにする」とは別）
  // 注文表とは別の表に、足すだけで入れる。1行の形（仮）：{ date: "2026-11-24", closed: true（止める）／false（再開する）, by: "事務室"／"弁当屋さん", at }
  // 同じ日は、新しい行が勝つ
  const CLOSED_KEY = "bento-closed";

  // その日の受け付けを止めているか（止めていれば その行 { closed, by, at }、止めていなければ null）
  function getClosed(date) {
    let rows = [];
    try {
      rows = JSON.parse(localStorage.getItem(CLOSED_KEY)) || [];
    } catch (e) {
      rows = [];
    }
    let last = null;
    for (const row of rows) if (row.date === date) last = row;
    return last && last.closed ? last : null;
  }

  // その日の受け付けを止める（closed: true）／再開する（false）。by は だれが（"事務室" など）。できたら true
  function setClosed(date, closed, by) {
    try {
      const rows = JSON.parse(localStorage.getItem(CLOSED_KEY)) || [];
      rows.push({ date: date, closed: !!closed, by: by || "", at: new Date().toISOString() });
      localStorage.setItem(CLOSED_KEY, JSON.stringify(rows));
      return true;
    } catch (e) {
      return false;
    }
  }

  // ---- 🧪 練習モード（カード351・363）----
  // オン／オフは 止めた日 と同じ表に "practice" の日として（足すだけ）。
  // カード363：練習中の 注文も ふつうの 注文（番号・残り・控え・数 ぜんぶ 同じ）。ちがうのは 注文の 画面が 時刻で 止めない ことだけ。
  // 「ぜんぶ消す」＝ その日の 練習中に 入った 注文を 取り消しに する（状態の行を 足す）
  function isPracticeId(id) { return /^p-/.test(String(id || "")); } // 前の 形（p-）の 注文は 出さない
  // カード370：日付が かわったら 自動で オフ（オンに した 日の うちだけ）
  function getPractice() { return practiceAt(new Date().toISOString()); }
  function setPractice(on, by) { return setClosed("practice", on, by); }
  // その時刻（ISO）に 練習中だったか（オンに した 日と 同じ日の うちだけ・カード370）
  function practiceAt(iso) {
    if (!iso) return false;
    let on = false;
    let onAt = "";
    try {
      for (const r of JSON.parse(localStorage.getItem(CLOSED_KEY)) || []) if (r.date === "practice" && r.at && r.at <= iso) { on = !!r.closed; onAt = r.at; }
    } catch (e) { on = false; }
    return on && toDayKey(new Date(onAt)) === toDayKey(new Date(iso));
  }
  function isPracticeOrder(o) { return !!o && practiceAt(o.orderedAt); }
  function getPracticeOrders(date) {
    return getOrdersByDate(date).filter((o) => practiceAt(o.orderedAt)).map((o) => ({ ...o, practice: true }));
  }
  // カード370：取り消しの「だれが」は「🧪 練習を消す」（生徒への 取り消しの 知らせ・キャンセル表・確定の 帯に 本当の 取り消しとして 出さない）
  function clearPractice(by, date) {
    let ok = true;
    for (const o of getPracticeOrders(date || toDayKey(new Date()))) if (o.status !== STATUS.canceled) ok = addStatus(o.id, STATUS.canceled, { by: "🧪 練習を消す" }) && ok;
    return ok;
  }

  // ---- 来なかった回数と注文の停止（カード97）----
  // ・markNoShows()：受け取る日の PICKUP_DEADLINE（13:00）を過ぎて、まだ「受け取り済」でない注文（取り消しはのぞく）に
  //   「来なかった」の状態の行を足す（足すだけ。どの画面でも開いたときに呼ぶ。もう「来なかった」の注文には足さない）
  // ・直す：まちがいなら「受け取り済」の状態の行に { fix: true, by } を付けて足す（＝「直した」記録が残る）
  // ・getNoShowPeople()：NOSHOW_DAYS（30日）の中で NOSHOW_LIMIT（3回）以上「来なかった」人（解除したあとの分だけ数える）
  // ・releasePerson()：止まっている人を「解除」する行を足す（{ kind: "release", person, by, at }）
  // 前提：人は 注文の「注文した人」（person・例「1年1組 3番 生徒A」）で見分ける。名前の無い注文は数えない
  const toDayKey = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");

  // 🚫 来なかった の 数え（カード368・11/27 先生 OK）：受け取り済を 押す人が 決まるまでの 安全策。止めた日 と同じ表に "noshow-on"（closed＝数える・はじめは オフ）
  // オフの あいだは 来なかった に しない・止めない（今までの 行は 消さない → オンで 今まで どおり）
  function getNoShowOn() { return !!getClosed("noshow-on"); }
  function setNoShowOn(on, by) { return setClosed("noshow-on", on, by); }

  function markNoShows() {
    if (!getNoShowOn()) return 0;
    const now = new Date();
    const today = toDayKey(now);
    const [h, m] = (typeof PICKUP_DEADLINE === "undefined" ? "13:00" : PICKUP_DEADLINE).split(":").map(Number);
    const pastToday = now.getHours() * 60 + now.getMinutes() >= h * 60 + m;
    const rows = [];
    for (const o of getOrders()) {
      if (o.status !== STATUS.unpaid && o.status !== STATUS.paid) continue; // 受け取り済・取り消し・もう来なかった は とばす
      if (o.buyer === "staff") continue; // 先生の分は 職員室へ届けるので「来なかった」にしない（カード140）
      if (o.date < today || (o.date === today && pastToday)) {
        rows.push({ kind: "status", orderId: o.id, status: STATUS.noshow, auto: true, at: now.toISOString() });
      }
    }
    if (rows.length > 0) appendRows(rows);
    return rows.length;
  }

  // 止まっている人の一覧（例：[{ person: "1年1組 3番 生徒A", dates: ["2026-11-10", …], count: 3 }]）
  function getNoShowPeople() {
    if (!getNoShowOn()) return [];
    const now = new Date();
    const from = toDayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((typeof NOSHOW_DAYS === "undefined" ? 30 : NOSHOW_DAYS) - 1)));
    const limit = typeof NOSHOW_LIMIT === "undefined" ? 3 : NOSHOW_LIMIT;
    // 人ごとの いちばん新しい解除の時刻
    const released = {};
    for (const row of readRows()) if (row.kind === "release" && row.person) released[personKey(row.person)] = row.at;
    const by = {};
    const shown = {}; // 見せる名前（名前がある方・カード138）
    for (const o of getOrders()) {
      if (o.status !== STATUS.noshow || !o.person || o.date < from) continue;
      if (o.buyer === "staff") continue; // 先生の分は数えない・止めない（カード140）
      // 人は「クラス＋番号」で見分ける（カード138：事務室が代わりに入れた分も 本人に入る）
      const key = personKey(o.person);
      // 解除したより前の日の「来なかった」は数えない
      if (released[key] && o.date <= toDayKey(new Date(released[key]))) continue;
      if (!(by[key] || []).includes(o.date)) (by[key] || (by[key] = [])).push(o.date); // カード387：回数は「日」で 数える（同じ日の 2つの 注文は 1回）
      if (!shown[key] || o.person.length > shown[key].length) shown[key] = o.person;
    }
    return Object.entries(by)
      .filter(([, dates]) => dates.length >= limit)
      .map(([key, dates]) => ({ person: shown[key], dates: dates.sort(), count: dates.length }));
  }

  // その人の注文が止まっているか
  function isPersonStopped(person) {
    return !!person && getNoShowPeople().some((p) => personKey(p.person) === personKey(person));
  }

  function releasePerson(person, by) {
    return appendRows([{ kind: "release", person: person, by: by || "", at: new Date().toISOString() }]);
  }

  // 「直した」「解除した」の記録（新しい順。例：{ at, by, what: "直した", person, date }）
  function getNoShowLog() {
    const rows = readRows();
    const orders = {};
    for (const o of getOrders()) orders[o.id] = o;
    const log = [];
    for (const row of rows) {
      if (row.kind === "status" && row.fix && orders[row.orderId]) {
        const o = orders[row.orderId];
        log.push({ at: row.at, by: row.by || "", what: "「来なかった」を直した", person: o.person || "（名前なし）", date: o.date });
      }
      if (row.kind === "release") log.push({ at: row.at, by: row.by || "", what: "注文の停止を解除した", person: row.person, date: "" });
    }
    return log.reverse();
  }

  // ---- ポイントカード（カード99・11/18 夜 先生）----
  // 「受け取り済」になった注文1回で、合計が POINT_MIN_YEN（500円）以上なら 1ポイント（カード123・紙のルール。品の個数ではない）
  // （卒業まで。足すだけの記録から、そのつど数える）
  // 取り消し・受け取り済をもどした・「来なかった」に直した ときは、今の状態が受け取り済でなくなるので、自動でもどる
  // 前提：人は「注文した人」（person・例「1年1組 3番 生徒A」）で見分ける
  function getPoints(person) {
    if (!person) return 0;
    return getPointsMap()[personKey(person)] || 0;
  }

  // みんなの ポイントを 1回で 数える（カード211・弁当屋さんの 受け取りのタイルが 1枚ごとに getPoints を呼ぶと 重かった）
  // 形：{ "1年1組 3番": 4, … }（人は personKey でまとめる・0 の人は 入れないことがある）。数え方は getPoints と同じ（getPoints も これを使う）
  // 🎟 ポイントの オン／オフ（カード357）：止めた日 と同じ表に "points-off" の日として（closed＝オフ・足すだけ）
  function getPointsOn() { return !getClosed("points-off"); }
  function setPointsOn(on, by) { return setClosed("points-off", !on, by); }
  // 🏷 食札に 名前（カード360）：止めた日 と同じ表に "label-names"（closed＝出す・はじめは 出さない）
  function getLabelNames() { return !!getClosed("label-names"); }
  function setLabelNames(on, by) { return setClosed("label-names", on, by); }
  // その日（お弁当の日）に オフだったか（その日までに 足した いちばん新しい行）
  function pointsOffOn(date) {
    let off = false;
    try {
      for (const r of JSON.parse(localStorage.getItem(CLOSED_KEY)) || []) {
        const d = r.at ? new Date(r.at) : null;
        if (r.date === "points-off" && d && toDayKey(d) <= date) off = !!r.closed;
      }
    } catch (e) { off = false; }
    return off;
  }
  function getPointsMap() {
    if (!getPointsOn()) return {}; // オフの あいだは だれも 0（行は 消さない）
    const map = {};
    for (const o of getOrders()) {
      if (!o.person || o.status !== STATUS.received) continue;
      if (pointsOffOn(o.date)) continue; // オフだった 日の 注文では たまらない
      const yen = o.totalPrice != null ? Number(o.totalPrice) : o.items.reduce((sum, l) => sum + (Number(l.price) || 0) * l.qty, 0);
      if (yen >= POINT_MIN_YEN) { const k = personKey(o.person); map[k] = (map[k] || 0) + 1; }
    }
    // 特典を使った分を ひく（カード111）
    for (const u of getPointUses()) { const k = personKey(u.person); map[k] = (map[k] || 0) - (Number(u.points) || 0); }
    for (const k of Object.keys(map)) map[k] = Math.max(0, map[k]);
    return map;
  }

  // ---- 特典を使った記録（カード111）----
  // 注文表とは別の表に、足すだけで入れる（bento-points）。1行の形（仮）：{ person, points: 10, by: "弁当屋さん", at }
  function getPointUses() {
    try {
      return JSON.parse(localStorage.getItem("bento-points")) || [];
    } catch (e) {
      return [];
    }
  }

  // 特典を1回使う（POINT_USE ポイントへらす）。ポイントが足りないときは false
  function usePoints(person, by) {
    const need = typeof POINT_USE === "undefined" ? 20 : POINT_USE;
    if (!person || getPoints(person) < need) return false;
    try {
      const rows = getPointUses();
      rows.push({ person: person, points: need, by: by || "", at: new Date().toISOString() });
      localStorage.setItem("bento-points", JSON.stringify(rows));
      return true;
    } catch (e) {
      return false;
    }
  }

  // ---- 🎁 ポイントの交換（カード293・spData と 同じ名前）----
  // 生徒：requestSwap() で 頼みを 足す（"bento-swaps"・足すだけ）。弁当屋さん・事務室：approveSwap(id)／cancelSwap(id) で
  // ポイント使用（"bento-points"）に requestId つきの 行を 足す（承認＝20 へる・取り消し＝0）
  // 前提：このブラウザだけの 試しでは だれが 足したかを 見分けられないので、承認できるのは 弁当屋さん・事務室の画面から 呼んだときだけ（by が 入る）
  const SWAP_STATE = { waiting: "承認待ち", approved: "承認済み", canceled: "取り消し" };
  function readSwapRows() {
    try { return JSON.parse(localStorage.getItem("bento-swaps")) || []; } catch (e) { return []; }
  }
  function getSwapRequests(person) {
    const key = person ? personKey(person) : "";
    const uses = getPointUses();
    return readSwapRows()
      .filter((x) => !key || personKey(x.person) === key)
      .map((x) => {
        const done = uses.filter((u) => u.requestId === x.id).sort((a, b) => String(a.at).localeCompare(String(b.at)))[0];
        const state = !done ? SWAP_STATE.waiting : done.kind === SWAP_STATE.canceled ? SWAP_STATE.canceled : SWAP_STATE.approved;
        return Object.assign({}, x, { state: state, by: done ? done.by || "" : "", doneAt: done ? done.at || "" : "" });
      })
      .sort((a, b) => String(a.at).localeCompare(String(b.at)));
  }
  function requestSwap() {
    const need = typeof POINT_USE === "undefined" ? 20 : POINT_USE;
    const person = getUser();
    if (!person || getPoints(person) < need) return null;
    if (getSwapRequests(person).some((x) => x.state === SWAP_STATE.waiting)) return null;
    const c = "ACDEFGHJKLMNPQRTUVWXY34679";
    let code = "";
    for (let i = 0; i < 3; i++) code += c[Math.floor(Math.random() * c.length)];
    const row = { id: "s-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 9), person: person, code: code, at: new Date().toISOString() };
    try {
      const rows = readSwapRows();
      rows.push(row);
      localStorage.setItem("bento-swaps", JSON.stringify(rows));
    } catch (e) { return null; }
    return Object.assign({}, row, { state: SWAP_STATE.waiting, by: "", doneAt: "" });
  }
  function decideSwap(id, approve, by) {
    if (!by) return false; // 生徒の画面（by なし）からは 承認・取り消し できない
    const need = typeof POINT_USE === "undefined" ? 20 : POINT_USE;
    const req = getSwapRequests().find((x) => x.id === id);
    if (!req || req.state !== SWAP_STATE.waiting) return false;
    if (approve && getPoints(req.person) < need) return false;
    try {
      const rows = getPointUses();
      rows.push({ person: req.person, points: approve ? need : 0, by: by, at: new Date().toISOString(), requestId: id, kind: approve ? SWAP_STATE.approved : SWAP_STATE.canceled });
      localStorage.setItem("bento-points", JSON.stringify(rows));
      return true;
    } catch (e) { return false; }
  }
  // ---- 📣 報告（カード291・spData と 同じ名前）：このブラウザだけの 試しでは "bento-reports" に 足すだけ ----
  function addReport(r) {
    try {
      const rows = JSON.parse(localStorage.getItem("bento-reports") || "[]");
      rows.push(Object.assign({}, r, { text: String(r.text || "").slice(0, 200), at: new Date().toISOString(), author: getUser() || "" }));
      localStorage.setItem("bento-reports", JSON.stringify(rows));
      return true;
    } catch (e) { return false; }
  }
  function readReports() {
    try { return Promise.resolve(JSON.parse(localStorage.getItem("bento-reports") || "[]").slice().reverse()); } catch (e) { return Promise.resolve([]); }
  }
  // ---- 🎁 200円引きを どの 注文に 引くか（カード314・本物の spData と 同じ）----
  // 承認された 1回 ＝ 200円引き 1回。承認した 日から あとの その人の 注文（取り消し・先生の分 を のぞく）の いちばん はやい 1つに 引く。{ 注文の id: 円 }
  // 前提：引く 金額は 注文の 金額まで（200円より 安い 注文なら その 金額）
  const POINT_DISCOUNT_YEN = 200;
  function getPointDiscounts() {
    const out = {};
    const approved = getSwapRequests().filter((x) => x.state === SWAP_STATE.approved && x.doneAt).sort((a, b) => String(a.doneAt).localeCompare(String(b.doneAt)));
    for (const s of approved) {
      const day = toDayKey(new Date(s.doneAt));
      const cand = getOrdersByPerson(s.person).filter((o) => o.status !== STATUS.canceled && o.buyer !== "staff" && o.date >= day && !(o.id in out))
        .sort((a, b) => a.date.localeCompare(b.date) || (Number(a.no) || 0) - (Number(b.no) || 0));
      if (cand[0]) out[cand[0].id] = Math.min(POINT_DISCOUNT_YEN, Number(cand[0].totalPrice) || 0);
    }
    return out;
  }
  function approveSwap(id, by) { return decideSwap(id, true, by); }
  function cancelSwap(id, by) { return decideSwap(id, false, by); }

  // ---- このブラウザだけの設定（カード103：音あり／なし など）----
  // 注文表とは別に、ブラウザにおぼえる（"bento-settings"・上書き）。例：{ sound: "on" }
  const SETTINGS_KEY = "bento-settings";
  function getSetting(name) {
    try {
      const all = JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {};
      return all[name] || "";
    } catch (e) {
      return "";
    }
  }
  function setSetting(name, value) {
    try {
      const all = JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {};
      all[name] = value;
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(all));
      return true;
    } catch (e) {
      return false;
    }
  }

  // ---- 電波が弱くても押せる（送る待ち・カード119）----
  // 弁当屋さんの「受け取り済」などは、押したらすぐ この画面（ブラウザ）に書いて、
  // 学校のリストへ「送る」分は いったん ためておく（bento-outbox）。つながっているときに まとめて送る
  // 前提：今の試作は ブラウザに保存しているだけなので、送る先が まだ無い。sendRows が「送る」の入口で、
  //       今は つながっていれば すぐ「送れた」ことにする。SharePoint につなぐときは、sendRows の中だけを書きかえる
  const OUTBOX_KEY = "bento-outbox";

  function getOutbox() {
    try {
      return JSON.parse(localStorage.getItem(OUTBOX_KEY)) || [];
    } catch (e) {
      return [];
    }
  }

  // 送る分を1つ ためる（例：{ orderId, status, at }）
  function queueSend(row) {
    try {
      const rows = getOutbox();
      rows.push({ ...row, queuedAt: new Date().toISOString() });
      localStorage.setItem(OUTBOX_KEY, JSON.stringify(rows));
      return true;
    } catch (e) {
      return false;
    }
  }

  // 「送る」の入口（今は 送る先が無いので、つながっていれば 送れたことにする）。送れたら true
  function sendRows(rows) {
    return Promise.resolve(rows.length >= 0 && navigator.onLine !== false);
  }

  // ためた分を まとめて送る。のこった数を返す（つながっていないときは 送らない）
  let sending = null;
  function flushOutbox() {
    if (sending) return sending;
    const rows = getOutbox();
    if (rows.length === 0 || navigator.onLine === false) return Promise.resolve(rows.length);
    sending = sendRows(rows)
      .then((ok) => {
        if (ok) {
          // 送っているあいだに ふえた分は のこす
          const now = getOutbox();
          localStorage.setItem(OUTBOX_KEY, JSON.stringify(now.slice(rows.length)));
        }
        return getOutbox().length;
      })
      .catch(() => getOutbox().length)
      .finally(() => { sending = null; });
    return sending;
  }

  // ---- 💴 月末の請求（カード126）----
  // 「請求した」の記録を、注文表とは別の表に 足すだけで入れる（bento-bills）。1行の形（仮）：{ person, month: "2026-11", count, total, at }
  const BILLS_KEY = "bento-bills";
  function getBills() {
    try {
      return JSON.parse(localStorage.getItem(BILLS_KEY)) || [];
    } catch (e) {
      return [];
    }
  }
  function addBill(bill) {
    try {
      const rows = getBills();
      rows.push({ ...bill, at: new Date().toISOString() });
      localStorage.setItem(BILLS_KEY, JSON.stringify(rows));
      return true;
    } catch (e) {
      return false;
    }
  }

  // ---- 🗂 卒業した人の記録を消す（カード129）----
  // grade は「3年」など。クラス（personClass。無ければ person の頭）が その学年で始まる 生徒の分（先生の分はのぞく）
  const PURGE_KEY = "bento-purges";
  function isOfGrade(row, grade) {
    if (!grade || row.buyer === "staff") return false;
    return String(row.personClass || row.person || "").startsWith(grade);
  }
  // 消す前に数える：{ people: 人数, orders: 注文の数, rows: 消す行の数（状態・ポイント・感想もふくむ） }
  function countGraduates(grade) {
    const plan = purgePlan(grade);
    return { people: plan.people.size, orders: plan.orderIds.size, rows: plan.total };
  }
  function purgePlan(grade) {
    const rows = readRows();
    const orderIds = new Set();
    const people = new Set();
    for (const row of rows) {
      if ((!row.kind || row.kind === "order") && isOfGrade(row, grade)) {
        orderIds.add(row.id);
        if (row.person) people.add(row.person);
      }
    }
    const keepOrder = (row) =>
      !(((!row.kind || row.kind === "order") && orderIds.has(row.id)) ||
        (row.kind === "status" && orderIds.has(row.orderId)) ||
        (row.kind === "release" && people.has(row.person)));
    const points = getPointUses();
    const keepPoint = (row) => !people.has(row.person);
    const reviews = readReviewRows();
    const keepReview = (row) => !orderIds.has(row.orderId);
    const total =
      rows.filter((r) => !keepOrder(r)).length + points.filter((r) => !keepPoint(r)).length + reviews.filter((r) => !keepReview(r)).length;
    return { rows, orderIds, people, keepOrder, points, keepPoint, reviews, keepReview, total };
  }
  // 消す（できたら 消した行の数。できなければ -1）。消したことは bento-purges に足す
  function deleteGraduates(grade, by) {
    const plan = purgePlan(grade);
    // 残る注文に 今の控えの番号を書いておく（カード138：番号を保存していない前の注文も、消したあとで番号が変わらないように）
    const noOf = {};
    for (const ord of buildOrders()) noOf[ord.id] = ord.no;
    const kept = plan.rows.filter(plan.keepOrder).map((row) =>
      (!row.kind || row.kind === "order") && row.id && !row.no && noOf[row.id] ? { ...row, no: noOf[row.id] } : row);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(kept));
      localStorage.setItem("bento-points", JSON.stringify(plan.points.filter(plan.keepPoint)));
      localStorage.setItem(REVIEW_KEY, JSON.stringify(plan.reviews.filter(plan.keepReview)));
      const log = getPurges();
      log.push({ grade: grade, people: plan.people.size, orders: plan.orderIds.size, rows: plan.total, by: by || "", at: new Date().toISOString() });
      localStorage.setItem(PURGE_KEY, JSON.stringify(log));
      return plan.total;
    } catch (e) {
      return -1;
    }
  }
  // ---- 🗂 書き出す（カード135・129番の「消す前に必ず書き出す」「期間を選んで いつでも書き出す」）----
  // opts：{ from: "2026-11-01", to: "2026-11-30"（無ければ 全部）, kinds: ["order","status","noshow","point","review"], grade: "3年"（無ければ 全員）,
  //         who: "student"／"staff"／"office"（だれの分・カード355。無ければ 全員）}
  // 行の who：注文の buyer（staff＝先生・office＝事務室・ほか＝生徒）。ポイント・解除は その人の 注文から（無ければ 生徒）、感想は その注文から
  // 返すもの：1行1つの { kind 種類の名前, date 日付, no 控えの番号, person 人, item 品, size 量, qty 個数, yen 金額, status 状態, by だれが, at いつ }
  //   注文 … 品ごとに1行（日付は お弁当の日）／状態 … 状態の行（取り消し・支払済・受け取り済。日付は その注文の お弁当の日）
  //   来なかった … 「来なかった」の状態の行と 解除の行／ポイント … 特典を使った記録（日付は 使った日）／感想 … 感想の行（日付は 書いた日）
  const EXPORT_KINDS = { order: "注文", status: "状態", noshow: "来なかった", point: "ポイント", review: "感想" };
  function exportRows(opts) {
    const o = opts || {};
    const kinds = o.kinds && o.kinds.length ? o.kinds : Object.keys(EXPORT_KINDS);
    const inRange = (d) => !!d && (!o.from || d >= o.from) && (!o.to || d <= o.to);
    const day = (iso) => (iso ? String(iso).slice(0, 10) : "");
    const orders = {};
    for (const ord of getOrders()) orders[ord.id] = ord;
    const ofGrade = (ord) => !o.grade || (!!ord && isOfGrade(ord, o.grade));
    const whoOf = (ord) => (ord && ord.buyer === "staff" ? "staff" : ord && ord.buyer === "office" ? "office" : "student");
    const whoOfPerson = {};
    for (const ord of Object.values(orders)) if (ord.person) whoOfPerson[personKey(ord.person)] = whoOf(ord);
    const personWho = (person) => whoOfPerson[personKey(person)] || "student";
    const out = [];
    if (kinds.includes("order")) {
      for (const ord of Object.values(orders)) {
        if (!inRange(ord.date) || !ofGrade(ord)) continue;
        // カード371（A5）：承認された 200円引きは その 注文の 1行めで 引く（「ポイント引き」の 列に −200）
        const disc = Math.max(0, Number(getPointDiscounts()[ord.id] || 0));
        (ord.items || []).forEach((l, i) => {
          out.push({ kind: EXPORT_KINDS.order, date: ord.date, no: ord.no, person: ord.person || "", item: l.name, size: SIZE_NAMES[l.size] || "", qty: l.qty, yen: (Number(l.price) || 0) * l.qty - (i === 0 ? disc : 0), point: i === 0 && disc ? -disc : "", status: ord.status, by: ord.by || "", at: ord.orderedAt || "", who: whoOf(ord) });
        });
      }
    }
    for (const row of readRows()) {
      if (row.kind === "status") {
        const ord = orders[row.orderId];
        if (!ord || !inRange(ord.date) || !ofGrade(ord)) continue;
        const isNoShow = row.status === STATUS.noshow || !!row.fix;
        const k = isNoShow ? "noshow" : "status";
        if (!kinds.includes(k)) continue;
        out.push({ kind: EXPORT_KINDS[k], date: ord.date, no: ord.no, person: ord.person || "", item: "", size: "", qty: "", yen: "", status: row.status, by: row.by || "", at: row.at || "", who: whoOf(ord) });
      } else if (row.kind === "release" && kinds.includes("noshow")) {
        if (!inRange(day(row.at))) continue;
        if (o.grade && !String(row.person || "").startsWith(o.grade)) continue;
        out.push({ kind: EXPORT_KINDS.noshow, date: day(row.at), no: "", person: row.person || "", item: "", size: "", qty: "", yen: "", status: "解除", by: row.by || "", at: row.at || "", who: personWho(row.person) });
      }
    }
    if (kinds.includes("point")) {
      for (const u of getPointUses()) {
        if (!inRange(day(u.at))) continue;
        if (o.grade && !String(u.person || "").startsWith(o.grade)) continue;
        out.push({ kind: EXPORT_KINDS.point, date: day(u.at), no: "", person: u.person || "", item: "", size: "", qty: "", yen: "", status: "特典を使った（" + (u.points || 0) + "ポイント）", by: u.by || "", at: u.at || "", who: personWho(u.person) });
      }
    }
    if (kinds.includes("review")) {
      const nameOf = {};
      for (const m of getMenu()) nameOf[m.id] = m.name;
      for (const r of readReviewRows()) {
        const ord = orders[r.orderId];
        if (!inRange(day(r.at)) || (o.grade && !ofGrade(ord))) continue;
        // 感想は だれが書いたかを残さない（56・57番）ので、人は入れない
        out.push({ kind: EXPORT_KINDS.review, date: day(r.at), no: ord ? ord.no : "", person: "", item: nameOf[r.item] || r.item || "", size: "", qty: "", yen: "", status: (r.stars ? "★" + r.stars : "") + (r.text ? " " + r.text : ""), by: "", at: r.at || "", who: whoOf(ord) });
      }
    }
    return out.filter((r) => !o.who || r.who === o.who).sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.at).localeCompare(String(b.at)));
  }

  function getPurges() {
    try {
      return JSON.parse(localStorage.getItem(PURGE_KEY)) || [];
    } catch (e) {
      return [];
    }
  }

  return { setStudentView, getNoShowOn, setNoShowOn, isPracticeOrder, getLabelNames, setLabelNames, getPointsOn, setPointsOn, getPractice, setPractice, clearPractice, getPracticeOrders, STATUS, SIZE_NAMES, getPointsMap, personKey, exportRows, EXPORT_KINDS, getBills, addBill, getPointUses, usePoints, SWAP_STATE, getSwapRequests, getPointDiscounts, requestSwap, approveSwap, cancelSwap, addReport, readReports, getClosed, setClosed, getCart, saveCart, getStops, setStop, getLeftovers, getLimits, getDayLimits, getGroupLimits, getUsualLimits, setUsualLimits, addLimits, getEvents, setEvent, getMenu, getOrders, addOrders, addStatus, getVoices, addVoices, getLikes, isLiked, toggleLike, maskText, getUser, getUserInfo, login, logout, getReviews, getReviewOf, addReview, markNoShows, getNoShowPeople, isPersonStopped, releasePerson, getNoShowLog, getPoints, getSetting, setSetting, getOrdersByDate, getOrdersByPerson, getDayLog, addDayMark, getDeadline, getOutbox, queueSend, flushOutbox, countGraduates, deleteGraduates, getPurges };
})();

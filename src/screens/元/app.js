// 弁当注文：写真を押すと1つ増える／「−」で1つ減る／合計を出す
// 品の名前・値段は、カード（item-〇〇）の data-name・data-price を使う
// お弁当（index.html）とパン（パン.html）の両方で使う。
// そのページに無い部品（日付・見出し・注文ボタンなど）の動きは、とばす

// ---- ここの数字や日付を変えると、きまりが変わる ----
// 当日分を注文できる時間（11/18 放課後に決定：8:00〜10:45）。しめ切りまでなら、同じ日に何回でも注文できる（追加注文）
// カード305（11/25）：注文は「今日の分だけ」（明日から先の分は どこからも 頼めない）。
//   時刻（8:00〜10:45）は 今のまま（11/25 10時 先生「短縮校時や 急な時間の変更が あるので、時刻で止めるのは 支障がありそう」→ 止め方は 生徒が決める）
const ORDER_OPEN = "08:00";     // この時刻から、今日の分を注文できる
const ORDER_DEADLINE = "10:45"; // この時刻で、今日の分をしめ切る（前は 10:30）
// 注文の画面の 注意書き（カード305 ④・止めはしない）
const ORDER_NOTE = "📵 授業中は 注文しないでね";
// 【案】8:00〜10:45 を どの分に当てるか（カード156・11/24 に生徒が決める）
//   "today" … 今日の分だけ（明日から先の分は 夜でも頼める・今まで）　"all" … どの日の分も 8:00〜10:45 だけ
// アドレスの ?orderhours=all（?orderhours=today）や スイッチ.html でも切りかえられる
// ※ カード305 で 今日の分だけ に なったので、今は どちらでも 同じ動き（片づけは しない・11/25 10時 先生）
const ORDER_HOURS = "today";
// 当日分を取り消せるのは この時刻まで（11/18 昼の聞き取り「3時間目の前 10:45 ごろまで」。仮に 10:45）
// ※ 事務室の画面からは、この時刻を過ぎても取り消せる
const CANCEL_DEADLINE = "10:45";
// 取り消しの 確かめ（カード322）：確かめている 注文の id・5秒 待っている 注文（id → タイマー）。5秒の 間は「もとにもどす」
let cancelAsk = null;
const cancelPending = {};
const CANCEL_UNDO_MS = 5000;
// 行事の日（予約できない日。架空）
// （カード138：前の見本の 11/19・11/20 を消した。行事の日は 事務室で入れた分だけ）
const EVENT_DAYS = [];
// 休みの日（祝日・学校が休みの日。予約できない）
// ※ ほかの休みの日は、先生に確かめてから足す
const HOLIDAYS = ["2026-11-23"]; // 勤労感謝の日
// 何日先まで予約できるか（カード305：今日だけ ＝ 1。前は 7日 = 1週間）
const RESERVE_DAYS = 1;
// 確認の窓で「注文する」が押せるようになるまでの秒数（生徒の案「3秒見てから押せるように」。
// まだ決まっていないので今は 0 ＝ すぐ押せる。3 にすると3秒たつまで押せない）
const CONFIRM_WAIT_SEC = 0;
// 写真カードの「入れ方」
//   "tap"  … 11/18 放課後に決まったやり方（カード77）：
//            タップ → 量の窓（小盛り・普通・大盛り）→ 選んだ量で1つ入る
//            長押し → 個数の窓（1〜）→ そのあと量の窓 → 選んだ量で その個数 入る
//            ※ 11/19 夜の決定⑧（カード199）で：タップ＝普通が1つ（SIZE_PICK "cart"）／長押し＝量の窓 → 選んだ量で1つ（個数の窓は出さない）
//            量を選べない品（パン・サイド）は、タップで すぐ1つ・長押しで 個数だけ
//   "hold" … 【前の案・カード49】タップでは入らず、HOLD_MS だけ長押しすると1つ入る
//            前提：上の決まったやり方では "hold" は使わない（長押しが「個数」になったため）。比べるときだけ ?add=hold で開ける
const ADD_MODE = "tap";
// "hold" のときの見た目（"ring" ＝ 案A 輪がまわる／"fill" ＝ 案B 下から色がたまる）。?look=fill でも切りかえられる
const HOLD_LOOK = "ring";
// 長押しで1つ入るまでの時間（ミリ秒。600 = 0.6秒）
const HOLD_MS = 600;
// 量（小盛り・普通・大盛り）ごとの値段の差（円）。仮に 小盛り −0円・大盛り +0円。決まったら直す
// 例：大盛りを 50円 高くするなら large: 50、小盛りを 30円 安くするなら small: -30
const SIZE_PRICE = { small: 0, normal: 0, large: 0 };
// ポイントカード（カード99・123）：何ポイントで「特典」か と、特典の中身（11/18 夜 先生：今の紙のルール）
// 1回 500円以上で1ポイント（POINT_MIN_YEN）と、特典に使う数（POINT_USE）は data.js の上（弁当屋さんの画面でも使うため）
const POINT_GOAL = typeof POINT_USE !== "undefined" ? POINT_USE : 20;
// 20ポイントで 何に使えるか（11/24 放課後 先生「交換じゃなくて 20ポイント貯まったら 200円割引」。かえるときは ここ 1か所）
const POINT_REWARD = "200円引き";
const POINT_REWARD_NOTE = "20ポイントで " + POINT_REWARD + "（ためておけて、使いたい時に 使える。使う時は 弁当屋さんか事務室の OK が いります）";
// 【案】ポイントカードの見せ方（カード153・154・11/24 に生徒が比べる）
//   "grid" … 20マス（今まで）　"bar" … 1本のバーと「あと〇回で とり天パック」　"seal" … 台紙にシールが貼られる（カード235）
//   "puzzle" … 季節の絵の パズル（カード279・11/23 先生の決定・ふつうは これ）。絵が 読めないときは マスの形
// アドレスの ?pointlook=bar（?pointlook=grid・?point=seal）や スイッチ.html でも切りかえられる
// カード383（11/27 16:3x 決定）："mosaic" … 案A「実績画面」（マスを 自分で 開けて 最後に 1枚の 絵・ふつうは これ）
const POINT_LOOK = "mosaic";
// 同じ品を1回の注文で入れられる数（11/18 放課後「3個まで」。量がちがっても あわせて数える）
// 長押しの個数の窓も 1〜この数 になる
const MAX_PER_ITEM = 3;
// 🏪 売り場の札・品ごとの「きょうは3個 注文ずみ」を また 出すときは true（カード303：今は 出さない）
const SHOW_LEFTOVER_LABEL = false;
const SHOW_DAY_LEFT = false;
// 【案】「3個まで」を どこで数えるか（カード150・11/24 に生徒が比べて決める）
//   "order" … 1回の注文ごとに3個まで（今まで）　"day" … その日の自分の注文と あわせて3個まで
// アドレスの ?limitper=day（?limitper=order）や スイッチ.html でも切りかえられる
// 11/19 夜の会議で「1日の合計で3個まで」に決まった（決定①・カード198）
const LIMIT_PER = "day";
// 【案】「1日ごと」のときの「きょう あと〇個」の見せ方（カード157・159）："tag" … 写真の左下に札　"band" … 写真の下はしに帯
// アドレスの ?dayleft=band（?dayleft=tag）や スイッチ.html でも切りかえられる
const DAY_LEFT_LOOK = "tag";
// 【案】カートの中で量を変えるやり方（カード114・11/24 に生徒と比べる）
//   "swipe" … 量の札を上下にスワイプ（案A）　"buttons" … 行の中の「小・普・大」のボタン（案B）
// アドレスに ?cartsize=buttons（?cartsize=swipe）を付けると、ここを書きかえずに切りかえられる
// 11/22 会議の決定（カード232）：カートの量の札の 上下スワイプは やめる → "text"（量を 文字で出すだけ。量は 品のカードの ボタンで選ぶ）
// 11/23 18:3x 先生の決定（カード273）："buttons"（カートの 各行に いつも [小][普][大]・今の量に ●・押すと その量に）
const CART_SIZE_UI = "buttons";
// 量のボタン（カード232・11/22 会議で決まった）：品のカードの 写真の下に「小盛り・普通・大盛り」。押すと その量で1つ入る（写真を押すと 普通が1つ）
//   "3" … 小盛り・普通・大盛り の3つ（はじめ）　"2" … 小盛り・大盛り の2つ（何もしなければ 普通＝写真を押す）　"off" … 前の形（写真の長押しで 量の窓）
// ボタンの数は まだ決まっていない（11/22）ので 比べられるように。アドレスの ?sizebtn=2（?sizebtn=off）や スイッチ.js でも切りかえられる
// 量を選べない品（おにぎり・パック・パン）には 出さない。ボタンが あるときは 長押しの量の窓（199番）は 使わない
// 11/23 15:2x 先生（カード254）：小盛り・大盛りの 2つだけ（写真を押すと 普通が1つ）
// 11/27 放課後の 決定（カード379）：品の カードの ボタンは 出さない（「2種類しか ない」と 思わせる・小盛りが ほしい人が 迷う）。
//   写真を 押すと 普通で カートへ → カートの 行の [小][普][大]（CART_SIZE_UI "buttons"）で 量を 選ぶ。長押し・スワイプ（199・362）は のこす
const SIZE_BUTTONS = "off";
// 量の決め方（カード112・11/18 夜 先生「できるだけ少ないタップで」）
//   "cart"   … 写真をタップすると「普通」がすぐ1つ入る（量の窓は出さない。量はカートで変える＝114番）
//   "dialog" … 前の形（77番・生徒が放課後に決めた形）。タップすると量の窓（小盛り・普通・大盛り）
// 11/24 に生徒と比べるため、アドレスに ?size=dialog（?size=cart）を付けると、ここを書きかえずに切りかえられる
const SIZE_PICK = "cart";
// 【案】写真を左右にスワイプして 大盛り・小盛り（カード116）。true＝使う／false＝使わない。?photoswipe=off（?photoswipe=on）でも切りかえ
// 11/19 夜の決定⑧「写真のスワイプは裏技すぎる」→ 使わない（カード199）。量は 長押しの窓で選ぶ
// 11/23 17時 先生（カード261）：使う。写真を 右へ＝大盛りが1つ・左へ＝小盛りが1つ（タップは 普通・おにぎり・パックは スワイプしない・横に 70px 以上 動いたときだけ）
const PHOTO_SWIPE = true;
// 【案】音（カード103・先生「やみつきになる音」／生徒「音はいらない」→ 両方つくって 11/24 に生徒が比べる）
//   "on" … カートに入れる「ポン」・注文できた「ピロン」・消す「スッ」　"off" … 鳴らさない（はじめ）
//   画面の 🔈／🔇 で切りかえると、ブラウザにおぼえる。アドレスに ?sound=on（?sound=off）を付けても比べられる
const SOUND = "off";
// 感想（星・コメント・カード67 など）を 出すか（カード202・11/19 夜 決定⑨）："off" … はじめは 出さない（星のボタンを かくす。作ったものは 消さない）
// アドレスの ?reviews=on や スイッチ.js（REVIEWS）で 今までどおり 出せる
const REVIEWS = "off";
// 「注文する」の確かめ方（カード102・11/18 夜 先生「長押しでぐるっと回って注文」）
//   "hold"   … 長押しで輪が ぐるっと回りきったら注文（確認の窓は出さない）。タップだけでは注文しない
//   "slide"  … カートのバーの みぞの つまみを 右へ すべらせきったら注文（カード113・105番の見た目）
//   "dialog" … 前の形。押すと「この注文でよろしいですか？」の窓（39番）
// 11/24 に生徒と比べるため、アドレスに ?confirm=dialog（?confirm=hold・?confirm=slide）を付けると、ここを書きかえずに切りかえられる
const CONFIRM_MODE = "hold";
// 長押しで注文するまでの時間（ミリ秒。800 = 0.8秒）
const ORDER_HOLD_MS = 800;
// ------------------------------------------------------

// アドレスの ?add=… ?look=… で、入れ方・見た目を切りかえる（比べるため）
const pageParams = new URLSearchParams(location.search);
// 比べる切りかえは スイッチ.js から読む（カード117：?〇〇= ＞ スイッチで保存した値 ＞ ここの上の はじめの値）
// スイッチ.js が無い画面では、前と同じ（?〇〇= ＞ はじめの値）
const hasSwitches = typeof Switches !== "undefined";
const pick = (key, param, values, def) => {
  if (hasSwitches) return Switches.get(key, def);
  const p = pageParams.get(param);
  return values.includes(p) ? p : def;
};
const addMode = pick("ADD_MODE", "add", ["tap", "hold"], ADD_MODE);
const holdLook = pick("HOLD_LOOK", "look", ["ring", "fill"], HOLD_LOOK);
const limitPer = pick("LIMIT_PER", "limitper", ["order", "day"], LIMIT_PER);
const reviewsOn = pick("REVIEWS", "reviews", ["on", "off"], REVIEWS) === "on"; // カード202
const dayLeftLook = pick("DAY_LEFT_LOOK", "dayleft", ["tag", "band"], DAY_LEFT_LOOK);
const pointLook = pick("POINT_LOOK", "pointlook", ["grid", "bar", "seal", "puzzle", "mosaic"], POINT_LOOK);
const orderHours = pick("ORDER_HOURS", "orderhours", ["today", "all"], ORDER_HOURS); // eslint-disable-line no-unused-vars
const sizePick = pick("SIZE_PICK", "size", ["cart", "dialog"], SIZE_PICK);
const confirmMode = pick("CONFIRM_MODE", "confirm", ["hold", "slide", "dialog"], CONFIRM_MODE);

// お知らせを出しておく時間（ミリ秒。2000 = 2秒）
const TOAST_MS = 2000;

// カートの中身。1行 ＝ 1品×1つの量。キーは「品の記号|量」（量を選べない品は「品の記号|none」）
// 例：{ "karaage|large": 1, "karaage|normal": 2, "melon|none": 1 }
// 同じ品でも量がちがえば、別の行になる。0 になった行は消す（入れた順がのこる）
const cart = {};
// 量の並び順（カートや確認の窓で、この順に並べる）
const SIZE_ORDER = ["small", "normal", "large", "none"];

// どのお店の品か（お弁当 = bento／パン = pan）
// カードに data-shop があればそれを使う。無ければ、なかま（data-category）が pan ならパン、ほかはお弁当
function shopOf(card) {
  if (card.dataset.shop) return card.dataset.shop;
  return card.dataset.category === "pan" ? "pan" : "bento";
}

// メニュー表（data.js に「メニューをちょうだい」と頼む）を、品の記号で引けるようにする
const menuById = {};
for (const m of OrderData.getMenu()) menuById[m.id] = m;

// ---- 品のカードを メニュー表から作る（カード121）----
// 注文の画面（menu-list）・2分割のお弁当（menu-bento）は、HTML に書いた見本のカードを消して、
// メニュー表（データ/メニュー.js）のお弁当の品から カードを作りなおす（形は 前の HTML と同じ）
// カードには 記号（A など・item-code）を小さく出す（今の紙の注文と 言い方をそろえる）
// 写真（photo）が無い品は なかまの絵（emoji）。パンの画面・2分割のパンは HTML のまま
const CATEGORY_EMOJI = { bento: "🍱", don: "🍚", curry: "🍛", men: "🍜", side: "🍙", pan: "🥐" };
function buildMenuCards() {
  const lists = [
    [document.getElementById("menu-list"), false],  // 注文の画面
    [document.getElementById("menu-bento"), true],  // 2分割のお弁当（data-shop を付ける）
  ];
  for (const [list, withShop] of lists) {
    if (!list || !OrderData.getMenu().length) continue;
    // パンの画面（パン.html）も menu-list なので、パンのカードが入っている一覧は さわらない
    if (list.querySelector('.item[data-category="pan"], .item[data-shop="pan"]')) continue;
    list.innerHTML = "";
    for (const m of OrderData.getMenu()) {
      if (m.shop !== "bento") continue;
      const card = document.createElement("article");
      card.className = "item";
      card.id = "item-" + m.id;
      card.dataset.category = m.category;
      if (withShop) card.dataset.shop = m.shop;
      card.dataset.name = m.name;
      card.dataset.price = m.price;
      if (m.code) card.dataset.code = m.code;
      if (m.pick) card.dataset.pick = "true";
      const photo = m.photo
        ? '<img src="img/' + m.photo + '" alt="" width="600" height="450" loading="lazy" decoding="async">'
        : m.emoji || CATEGORY_EMOJI[m.category] || "🍱";
      card.innerHTML =
        '<button class="item-add" type="button"><span class="photo" aria-hidden="true"></span>' +
        '<span class="info"><span class="item-code"></span><span class="name"></span><span class="price"></span></span></button>' +
        '<span class="qty">0</span>' +
        '<button class="minus" type="button">−</button>' +
        '<button class="stars is-empty" type="button"><span class="stars-avg">★ー</span></button>';
      const add = card.querySelector(".item-add");
      add.id = "add-" + m.id;
      add.setAttribute("aria-label", m.name + "を1つ増やす");
      const ph = card.querySelector(".photo");
      ph.classList.add("p-" + m.id);
      if (m.photo) ph.innerHTML = photo;
      else ph.textContent = photo;
      const code = card.querySelector(".item-code");
      if (m.code) code.textContent = m.code;
      else code.remove();
      card.querySelector(".name").textContent = m.name;
      card.querySelector(".price").textContent = m.price.toLocaleString("ja-JP") + "円";
      const qty = card.querySelector(".qty");
      qty.id = "qty-" + m.id;
      qty.setAttribute("aria-label", m.name + "の個数");
      const minus = card.querySelector(".minus");
      minus.id = "minus-" + m.id;
      minus.setAttribute("aria-label", m.name + "を1つ減らす");
      const stars = card.querySelector(".stars");
      stars.id = "stars-" + m.id;
      stars.setAttribute("aria-label", m.name + "のみんなの感想を見る");
      list.appendChild(card);
    }
  }
}
buildMenuCards();

// ---- おいしそう ♡（カード233・11/22 会議 決まったこと2）----
// 品のカードの 写真の 左上に ♡ と 数（button.like・id like-〇〇・aria-pressed）。押すと ♥ と 数+1、もう一度で もどる（1人1品1回）
// だれが押したかは 出さない（数だけ）。文章の 口コミは 出さない（202番の「感想は はじめは出さない」は そのまま）
// ログインしていない（だれか 分からない）ときは 押せない。見た目は いちばん少しだけ（style.css の「おいしそう」）→ 🎨デザイン
function showLike(btn, id) {
  const n = (OrderData.getLikes()[id] || 0);
  const on = OrderData.isLiked(id);
  btn.setAttribute("aria-pressed", on ? "true" : "false");
  // カード262（11/23 先生「ハートだけだと意味が分かりにくい」）：「♡ おいしそう 12」の形。0 のときは「♡ おいしそう」だけ
  btn.innerHTML = "";
  const heart = document.createElement("span");
  heart.className = "like-heart";
  heart.textContent = on ? "♥" : "♡";
  const label = document.createElement("span");
  label.className = "like-label";
  label.textContent = "おいしそう";
  btn.append(heart, label);
  if (n > 0) {
    const count = document.createElement("span");
    count.className = "like-count";
    count.textContent = n;
    btn.appendChild(count);
  }
  btn.setAttribute("aria-label", "おいしそう（" + n + "人）" + (on ? "・押した" : ""));
}
// カード358（11/26 先生・生徒「おいしそうの 動きが 途中で 止まって 気持ち悪い」）：
// 前は 専用の 動きが 無く、どのボタンにも ある「押すと へこむ」（transition なしで すぐ もどる）と、カードの「さわると 2px 浮く」
// （タッチでは 指を はなしても 浮いたまま 残る）が まざって、動きが とちゅうで 止まって 見えた。
// → ♥ を 押したら ハートだけが ぽんと ふくらんで もどる 動きを 最後まで（Web Animations・中身を 作りなおした あとの 新しい ハートに かける）。
//   連打しても 毎回 新しい ハートなので 前の 動きに じゃまされない。動きを へらす 設定の 人には 動かさない
function popLike(btn, on) {
  const heart = btn.querySelector(".like-heart");
  if (!heart || typeof heart.animate !== "function") return;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  try {
    heart.animate(on
      ? [{ transform: "scale(1)" }, { transform: "scale(1.45)", offset: 0.35 }, { transform: "scale(.92)", offset: 0.7 }, { transform: "scale(1)" }]
      : [{ transform: "scale(1)" }, { transform: "scale(.8)", offset: 0.4 }, { transform: "scale(1)" }],
    { duration: on ? 420 : 240, easing: "ease-out" });
    // カード376：押した しゅんかんだけ 赤い 輪が ♥ の ボタンの ふちから ふわっと 広がって 消える（0.4秒・最後は 何も のこらない）
    // 輪は outline で かく（透明な ふち〔--hb〕の 内がわ＝見えている ボタンの ふちから 始める）
    if (on) {
      const hb = parseFloat(getComputedStyle(btn).borderTopWidth) || 0;
      btn.animate([
        { outline: "3px solid rgba(210, 58, 90, .7)", outlineOffset: -hb + "px" },
        { outline: "3px solid rgba(210, 58, 90, 0)", outlineOffset: (10 - hb) + "px" }
      ], { duration: 400, easing: "ease-out" });
    }
  } catch (e) { /* 動かせない ブラウザでは 動かさない */ }
}
function addLikeButtons() {
  if (typeof OrderData.getLikes !== "function") return;
  for (const card of document.querySelectorAll(".item[id^='item-']")) {
    if (card.querySelector(".like") || card.dataset.category === "pan" || card.dataset.shop === "pan") continue;
    const id = card.id.slice(5);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "like";
    btn.id = "like-" + id;
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const on = OrderData.toggleLike(id);
      if (on === null) { showToast("ログインすると「おいしそう」を 押せます"); return; }
      if (on) playSound("like"); // カード282：ポッ
      showLike(btn, id);
      popLike(btn, on);
    });
    showLike(btn, id);
    card.appendChild(btn);
  }
}
addLikeButtons();

// ---- おいしそうの 品を 上に（カード252・11/23 先生「おいしそうにチェックしたものは上の方に」）----
// 並び：① 自分が ♥ した品（その中は ♥ の多い順）② みんなの ♥ が多い順 ③ 今までの並び（記号の順）。♥ が 0 の品ばかりなら 今と同じ
// 並べなおすのは 開いたとき・見出しを 切りかえたとき だけ（♥ を 押した しゅんかんには 動かさない＝指の下で カードが 動かない）
function sortByLikes() {
  if (typeof OrderData.getLikes !== "function") return;
  const likes = OrderData.getLikes();
  for (const list of [document.getElementById("menu-list"), document.getElementById("menu-bento")]) {
    if (!list) continue;
    const cards = [...list.children].filter((c) => c.classList.contains("item") && /^item-/.test(c.id));
    if (cards.length < 2) continue;
    cards.forEach((c, i) => { if (c.dataset.order === undefined) c.dataset.order = String(i); }); // 今までの並び（はじめの1回だけ おぼえる）
    const mine = (c) => (OrderData.isLiked(c.id.slice(5)) ? 1 : 0);
    const n = (c) => likes[c.id.slice(5)] || 0;
    const sorted = cards.slice().sort((a, b) => mine(b) - mine(a) || n(b) - n(a) || Number(a.dataset.order) - Number(b.dataset.order));
    if (sorted.every((c, i) => c === cards[i])) continue;
    for (const c of sorted) list.appendChild(c);
  }
}
sortByLikes();

// 【案】メニュー33品を さがしやすく（カード241・11/23 先生「メニューが多いので使う人目線で」）
// ?menu=easy（スイッチ.html でも）のとき body に menu-easy を付け、見出しの横に その なかまの数（tab-count）を出す
// 見た目（上に残る見出しの帯・記号の札・数）は style.css の body.menu-easy だけ
const menuLook = pick("MENU_LOOK", "menu", ["normal", "easy"], "normal");
function showMenuEasy() {
  const easy = menuLook === "easy";
  document.body.classList.toggle("menu-easy", easy);
  if (!easy) return;
  const list = document.getElementById("menu-list");
  if (!list) return;
  for (const tab of document.querySelectorAll("#category-tabs .tab")) {
    let c = tab.querySelector(".tab-count");
    if (!c) {
      c = document.createElement("span");
      c.className = "tab-count";
      tab.appendChild(c);
    }
    const cat = tab.dataset.category;
    const n = list.querySelectorAll(cat === "all" ? ".item" : '.item[data-category="' + cat + '"]').length;
    c.textContent = n;
    c.setAttribute("aria-label", n + "品");
  }
}
showMenuEasy();

// メニュー表の名前・値段を、カードの文字と data-〇〇 に入れる（見た目の形は変えない）
// メニュー表に無い品は、カードに書いてあるまま使う
function applyMenu(card, m) {
  const oldName = card.dataset.name;
  card.dataset.name = m.name;
  card.dataset.price = m.price;
  if (card.dataset.category && m.category) card.dataset.category = m.category;
  const nameEl = card.querySelector(".name");
  const priceEl = card.querySelector(".price");
  if (nameEl) nameEl.textContent = m.name;
  if (priceEl) priceEl.textContent = m.price.toLocaleString("ja-JP") + "円";
  // 読み上げ用の説明（「〇〇を1つ増やす」など）の名前も合わせる
  for (const el of card.querySelectorAll("[aria-label]")) {
    el.setAttribute("aria-label", el.getAttribute("aria-label").replace(oldName, m.name));
  }
}

// 大盛・小盛なし（「普通」だけ）の品（カード309・11/25 事務室の先生「BB 焼うどん・O チャーハン・EP エビピラフ は 大盛・小盛なし」）
// 事務室・弁当屋さんの「📦 作れる数」で 変えられる（いつもの数の LimitsJson に "set:nosize:品,…" ＝ 1）。無ければ 記号 BB・O・EP
// 前提：画面を 開いたときに 読む（変えたら 開きなおすと かわる）
const NORMAL_ONLY_CODES = ["BB", "O", "EP"];
const normalOnlyIds = (() => {
  const all = OrderData.getUsualLimits ? OrderData.getUsualLimits() : {};
  let ids = null;
  for (const k of Object.keys(all || {})) if (k.indexOf("set:nosize:") === 0 && all[k]) ids = k.slice("set:nosize:".length).split(",").filter(Boolean);
  return ids || OrderData.getMenu().filter((m) => NORMAL_ONLY_CODES.includes(m.code)).map((m) => m.id);
})();
// 量（小盛り・大盛り）を 選べるか（量を持つ品で、「普通」だけ でない）
function canPickSize(item) {
  return item.sized && !item.normalOnly;
}

// 画面にあるカードを全部あつめる（id は item-〇〇 の 〇〇）
const items = [...document.querySelectorAll(".item")].map((card) => {
  const id = card.id.replace("item-", "");
  if (menuById[id]) applyMenu(card, menuById[id]);
  const shop = menuById[id] ? menuById[id].shop : shopOf(card);
  const category = menuById[id] ? menuById[id].category : card.dataset.category;
  // 量（小盛り・普通・大盛り）を選べる品か
  // 前提：パンとサイド（からあげだけ・おにぎり）は量を選べない。カードに data-size="none" があっても選べない
  //       （選べない品のカードには、ここで data-size="none" を付ける）
  const sized = card.dataset.size !== "none" && shop !== "pan" && category !== "side";
  if (!sized) card.dataset.size = "none";
  return {
    id: id,
    name: card.dataset.name,
    price: Number(card.dataset.price),
    shop: shop,
    sized: sized,
    normalOnly: sized && normalOnlyIds.includes(id), // カード309：量は「普通」だけ（小・大の ボタン・窓を 出さない）
    // 1日に作れる数（メニュー表の dailyLimit。無い品は null ＝ 上限なし）
    limit: menuById[id] && menuById[id].dailyLimit ? Number(menuById[id].dailyLimit) : null,
    card: card,
  };
});

// ---- まだ注文していないカートを、開き直しても残す（カード91）----
// カートが変わるたびに data.js（OrderData.saveCart）でおぼえ、開いたときに この画面の品の分だけ もどす
// （パン.html と index.html のように画面がちがっても、ほかの画面の品の分は消さない）
const pageItemIds = items.map((item) => item.id);
for (const [key, qty] of Object.entries(OrderData.getCart())) {
  const [id, size] = key.split("|");
  const item = items.find((it) => it.id === id);
  if (!item || !(qty > 0)) continue;
  // 量を選べる品・選べない品が変わっていたら、今のきまりのキーにそろえる
  const fixed = id + "|" + (item.sized ? (size && size !== "none" && !item.normalOnly ? size : "normal") : "none"); // カード309：「普通」だけの品は 普通に
  cart[fixed] = (cart[fixed] || 0) + Math.floor(qty);
}
function rememberCart() {
  OrderData.saveCart(cart, pageItemIds);
}

// ---- カートの行（品×量）----
// その品・その量の行のキー（量を選べない品は いつも "|none"。量が無いときは「普通」）
function lineKey(item, size) {
  return item.id + "|" + (item.sized ? (item.normalOnly ? "normal" : size || "normal") : "none");
}

// その品のカートの行のキー（入れた順）
function keysOf(item) {
  return Object.keys(cart).filter((key) => key.startsWith(item.id + "|"));
}

// その品が、量をあわせて全部でいくつカートにあるか
function qtyOf(item) {
  return keysOf(item).reduce((sum, key) => sum + cart[key], 0);
}

// 行の個数を入れる（0 なら行を消す）
function setLine(key, qty) {
  if (qty > 0) cart[key] = qty;
  else delete cart[key];
}

// 行のキーだけを かえる（並びの 場所は そのまま・カード292）。カートは 入れた順（キーの順）で 出すので、作りなおして 順を のこす
function renameLine(fromKey, toKey) {
  const entries = Object.keys(cart).map((k) => [k === fromKey ? toKey : k, cart[k]]);
  for (const k of Object.keys(cart)) delete cart[k];
  for (const [k, q] of entries) cart[k] = q;
}

// 1つあたりの値段（量の差 SIZE_PRICE をたす）
function linePrice(item, size) {
  return item.price + (item.sized ? SIZE_PRICE[size] || 0 : 0);
}

// カートの行を、入れた順で返す（カード254：品を押すたびに カートの下に 1行ずつ 足されていく。前は 画面の品の順・量の順）
// （shop を入れると、そのお店の品だけ）1行の形：{ key, item, size（量を選べない品は null）, qty }
function cartLines(shop) {
  const lines = [];
  const byId = {};
  for (const item of items) byId[item.id] = item;
  for (const key of Object.keys(cart)) {
    if (!(cart[key] > 0)) continue;
    const [id, size] = key.split("|");
    const item = byId[id];
    if (!item || (shop && item.shop !== shop)) continue;
    lines.push({ key, item, size: size === "none" ? null : size, qty: cart[key] });
  }
  return lines;
}

// 量の名前（小盛り・大盛り）。普通・量なしのときは ""（札を付けない）
function sizeName(size) {
  return size && size !== "normal" ? OrderData.SIZE_NAMES[size] || "" : "";
}

// 品の名前の後ろに「大盛り」などの小さな札（size-label）を付けて、el に入れる
function appendName(el, name, size) {
  el.append(name);
  if (sizeName(size)) {
    const label = document.createElement("span");
    label.className = "size-label";
    label.dataset.size = size;
    label.textContent = sizeName(size);
    el.append(label);
  }
}

// お知らせ用の名前（例：「からあげ弁当（大盛り）」）
function nameWithSize(item, size) {
  return item.name + (sizeName(size) ? "（" + sizeName(size) + "）" : "");
}

// ---- 1日に作れる数（上限）と売り切れ ----
// その日にもう注文されている数（取り消しはのぞく）
function orderedCount(itemId, date) {
  let count = 0;
  // その日の分だけを頼む（カード108）
  for (const o of OrderData.getOrdersByDate(date)) {
    if (o.status === OrderData.STATUS.canceled) continue;
    for (const line of o.items) if (line.id === itemId) count += line.qty;
  }
  return count;
}

// いま注文しようとしている日（日付ボタンがあれば選んだ日、無ければいちばん近い日）
function targetDate() {
  return document.getElementById("date-list") ? selectedDate : firstOpenDate();
}

// その日の上限（null ＝ 上限なし）
// 事務室がその日の上限を入れていれば それを使う（空で保存した品は、その日は上限なし）。
// 入れていなければ、メニュー表の dailyLimit（item.limit）を使う（カード69）
function limitOf(item, date) {
  const day = OrderData.getLimits(date);
  return item.id in day ? day[item.id] : item.limit;
}

// ---- 「3個まで」（カード150）----
// 11/20 9:45 先生の決定（カード219）：「1日3個まで」は **全部の品の合計**（からあげ2＋とり天2 も 4個で こえる）
// ・"day" のときは、その日に もう注文した数（全部の品）＋ カートの数（全部の品）で 3個まで
// ・"order"（前の案）のときは 今までどおり 1回の注文で 品ごとに 3個まで
// その日に 自分がもう注文した数（取り消しはのぞく）。"day" のときは 全部の品の合計（item は見ない）
// ログインしていないときは 名前の無い注文
function myOrderedCount(item, date) {
  if (!date) return 0;
  const user = OrderData.getUser();
  const mine = user && OrderData.getOrdersByPerson
    ? OrderData.getOrdersByPerson(user).filter((o) => o.date === date)
    : OrderData.getOrdersByDate(date).filter((o) => !o.person);
  let count = 0;
  for (const o of mine) {
    if (o.status === OrderData.STATUS.canceled) continue;
    for (const line of o.items) if (limitPer === "day" || line.id === item.id) count += line.qty;
  }
  return count;
}

// カートに入っている数（全部の品・全部の量）
function cartTotal() {
  return Object.values(cart).reduce((sum, n) => sum + n, 0);
}

// この品を カートに あと何個まで入れられるか の いちばん上（"order" は いつも 3、"day" は 3 − その日に もう注文した数）
function capOf(item) {
  if (limitPer !== "day") return MAX_PER_ITEM;
  // 全部の品の合計で 3個（カード219）：この品に 入れてよい数 ＝ 3 − 注文ずみ − カートの ほかの品
  return Math.max(0, MAX_PER_ITEM - myOrderedCount(item, targetDate()) - (cartTotal() - qtyOf(item)));
}

// 3個まで に当たったときの わけ
function capMessage(item) {
  if (limitPer !== "day") return item.name + "は1回に" + MAX_PER_ITEM + "個までです";
  return "1日に ぜんぶの品で " + MAX_PER_ITEM + "個までです（あと" + Math.max(0, capOf(item) - qtyOf(item)) + "個）";
}

// あと何個注文できるか（上限なしの品は Infinity）
// 弁当屋さんが、その日のその品を止めているか（「売り切れにする」・カード60）
function isStopped(item) {
  const date = targetDate();
  return !!date && !!OrderData.getStops(date)[item.id];
}

// withCart（カード307）：まとめの上限（例 カレー3種で 合わせて6食）で、カートに入れた ほかの品の数も 引く
//   ・カードの「残り〇個」「売り切れ」（refreshStock）は 引かない（自分の カートのせいで 売り切れに 見えないように）
//   ・カートに 入れる・注文する ときは 引く（M を 入れたら CC が 入らない、が 分かる）
function leftOf(item, withCart) {
  const date = targetDate();
  if (!date) return Infinity;
  if (isStopped(item)) return 0; // 弁当屋さんが止めた品は、0個（売り切れと同じ見た目）
  const limit = limitOf(item, date);
  const own = limit === null || limit === undefined ? Infinity : Math.max(0, limit - orderedCount(item.id, date));
  return Math.min(own, groupLeftOf(item, date, withCart).left);
}

// ---- まとめの上限（カード307・11/25 事務室の先生「カレー3種を まとめて6食で 自動で SOLD OUT」）----
// 事務室・弁当屋さんの「📦 作れる数」で 決める（OrderData.getGroupLimits：{ key, ids, limit }）。はじめは カレー3種で 6食
// その品が 入っている まとめの のこり（いちばん少ないもの）。{ left, group }（まとめが 無い・上限なし なら left は Infinity）
function groupLeftOf(item, date, withCart) {
  let best = { left: Infinity, group: null };
  if (!OrderData.getGroupLimits || !date) return best;
  for (const g of OrderData.getGroupLimits(date)) {
    if (g.limit === null || g.limit === undefined || !g.ids.includes(item.id)) continue;
    let used = 0;
    for (const id of g.ids) {
      used += orderedCount(id, date);
      if (withCart && id !== item.id) {
        const other = items.find((x) => x.id === id);
        if (other) used += qtyOf(other);
      }
    }
    const left = Math.max(0, g.limit - used);
    if (left < best.left) best = { left, group: g };
  }
  return best;
}
// まとめの 名前（例「カレーライス・かつカレー・とり天カレー」）
function groupName(g) {
  return g.ids.map((id) => (items.find((x) => x.id === id) || { name: id }).name).join("・");
}
// 入らない わけ（「〇〇は あと 2個までです」／まとめで 止まるときは「〇〇・〇〇 は 合わせて あと 2食までです」）
function leftText(item, date) {
  const left = leftOf(item, true);
  const g = groupLeftOf(item, date || targetDate(), true);
  if (g.group && g.left === left && !isStopped(item)) return groupName(g.group) + " は 合わせて " + (left === 0 ? "売り切れです" : "あと " + left + "食までです");
  return item.name + "は " + (isStopped(item) ? "止まっています" : left === 0 ? "売り切れです" : "あと " + left + "個までです");
}

// ほかのタブ（事務室の画面）で上限が変わったり注文が増えたりしたら、あと何個・売り切れ を出しなおす
window.addEventListener("storage", () => refreshStock());

// ---- のこり（売れる）弁当（カード92）----
// 今日、10:45 より後に事務室が取り消した弁当は 別に置いて売るので、その品のカードに「売り場にのこり〇個」と出す
// （カードの中の leftover-label・data-leftover に数。0 のときは かくす。見た目は 🎨デザイン にお願いしたい）
// 前提：のこりは「今日」の分だけ出す（選んでいる予約の日に かかわらず）。アプリから注文はできず、売り場で買う
function showLeftovers() {
  // カード303（11/24 17:31 先生「のこり2個 と 売り場にのこり2個 の 2つは 何が ちがう？ 1つに」）：
  //   わけ：「🏪 売り場に のこり」（spData の getLeftovers）は いつも「今日」の 上限 − 注文 を 数え、赤い「残り〇個」（leftOf）は「選んでいる日」を 数えていた。
  //   カートを 止めるのは 赤い方だけ。→ 出すのは 値段の となりの 赤い「残り〇個」1つだけに して、売り場の札は 出さない
  for (const el of document.querySelectorAll(".leftover-label")) el.remove();
  for (const item of items) delete item.card.dataset.leftover;
  if (SHOW_LEFTOVER_LABEL !== true) return;
  const now = new Date();
  const today = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
  const left = OrderData.getLeftovers ? OrderData.getLeftovers(today) : {};
  for (const item of items) {
    const n = left[item.id] || 0;
    let label = item.card.querySelector(".leftover-label");
    if (n > 0 && !label) {
      label = document.createElement("span");
      label.className = "leftover-label";
      item.card.appendChild(label);
    }
    if (n > 0) item.card.dataset.leftover = n;
    else delete item.card.dataset.leftover;
    if (label) {
      label.hidden = n === 0;
      label.textContent = "売り場にのこり" + n + "個";
    }
  }
}

// 「残り〇個」を 値段の となりに 小さく（カード299・11/24 先生と生徒「右上の 注文した数の丸と かさなって 見えない」）
// 前は 写真の左上の札（.item[data-left]::after・CSS だけ）。CSS では 数を 値段の となりに 出せないので、
// 値段（.price）の すぐ後ろに span.left-tag（left-〇〇）を置いて 字を入れるだけ（数の決まりは 今までの leftOf のまま）
// ・上限のある品（left が 1 以上）だけ出す。0（売り切れ）と 上限なしは かくす。3個以下は is-few（赤で目立たせる）
// まとめの 短い 名前（カード364）：① 品の 名前に みんな 入っている いちばん長い 字（2字 以上。例 カレーライス・かつカレー・とり天カレー →「カレー」）
// ② なければ、みんな 同じ なかまなら その 見出しの 名前（例「丼」）③ それも なければ「はじめの 品の 名前など」
function groupShortName(g) {
  const names = g.ids.map((id) => (items.find((x) => x.id === id) || { name: id }).name);
  const first = names[0] || "";
  let best = "";
  for (let i = 0; i < first.length; i++) {
    for (let j = first.length; j - i > best.length; j--) {
      const s = first.slice(i, j);
      if (s.length >= 2 && names.every((n) => n.includes(s))) { best = s; break; }
    }
  }
  if (best) return best;
  const cats = g.ids.map((id) => { const it = items.find((x) => x.id === id); return it && it.card ? it.card.dataset.category : ""; });
  const tab = cats[0] && cats.every((c) => c === cats[0]) ? document.getElementById("tab-" + cats[0]) : null;
  if (tab && tab.textContent.trim()) return tab.textContent.trim();
  return first + "など";
}

function showLeftTag(item, left) {
  const price = item.card.querySelector(".price");
  if (!price) return;
  let tag = document.getElementById("left-" + item.id);
  const show = left !== Infinity && left > 0;
  if (!show) {
    if (tag) tag.hidden = true;
    return;
  }
  if (!tag) {
    tag = document.createElement("span");
    tag.className = "left-tag";
    tag.id = "left-" + item.id;
  }
  if (tag.previousElementSibling !== price) price.after(tag);
  tag.hidden = false;
  // カード307 → 364（11/26 先生と Cさん「3種で 残り6食 だと 分かりにくい」）：まとめの上限で 決まるときは「🔗 カレー 残り6食」。
  // 同じ まとめの 品は どれも 同じ 文・同じ 色（data-group＝まとめの 何番め。色は style.css の .left-tag.is-group）
  const grp = groupLeftOf(item, targetDate(), false);
  const inGroup = !!(grp.group && grp.left === left);
  tag.textContent = inGroup ? "🔗 " + groupShortName(grp.group) + " 残り" + left + "食" : "残り" + left + "個";
  tag.classList.toggle("is-group", inGroup);
  if (inGroup) {
    const all = OrderData.getGroupLimits ? OrderData.getGroupLimits(targetDate()) : [];
    tag.dataset.group = String(Math.max(0, all.findIndex((g) => g.key === grp.group.key)) % 4);
    tag.title = groupName(grp.group) + " は 合わせて 数えます";
  } else {
    delete tag.dataset.group;
    tag.removeAttribute("title");
  }
  tag.classList.toggle("is-few", left <= 3);
}

// 全部のカードに、あと何個（data-left）と売り切れ（is-soldout）を付けなおす
// カートの数が「あと何個」より多くなっていたら、そこまで減らす
function refreshStock() {
  const cutNotes = []; // カード290：カートから へらした わけ
  const soldNames = []; // カード301：かくした 売り切れの 品
  showLeftovers(); // のこり（売れる）弁当も いっしょに出しなおす（カード92）
  updateClosed();  // 「ただいま注文できません」も（日を選んだとき・ほかのタブで止められたとき・カード63）
  for (const item of items) {
    const left = leftOf(item);
    const soldout = left === 0;
    if (left === Infinity) delete item.card.dataset.left;
    else item.card.dataset.left = left;
    showLeftTag(item, left);
    item.card.classList.toggle("is-soldout", soldout);
    // カード301（11/24 18:0x 先生「売り切れた メニューは カードを 消していく。頼めないなら 見える 必要も ない」）：
    //   選んでいる日に 売り切れ・止めた 品は 一覧から かくす（日を かえたら また 出る）。見出しの しぼりこみ（hidden）とは 別に style で かくす
    item.card.style.display = soldout ? "none" : "";
    if (soldout) soldNames.push(item.name);
    const add = document.getElementById("add-" + item.id);
    if (add) add.disabled = soldout;
    // 「売り切れ」の札（無ければ作る）
    let label = item.card.querySelector(".soldout-label");
    if (soldout && !label) {
      label = document.createElement("span");
      label.className = "soldout-label";
      item.card.appendChild(label);
    }
    if (label) {
      label.hidden = !soldout;
      // 弁当屋さんが止めた品は「注文できません」、数が上限になった品は「売り切れ」
      label.textContent = "売り切れ"; // カード308：止めた品（🐔 とり天なし・事務室の「売り切れにする」）も「売り切れ」
    }
    // カートの数が あと何個 より多いときは、新しく入れた行から減らす
    let over = qtyOf(item) - left;
    if (over > 0) {
      // カード290：だまって へらさない（わけを ✕ まで のこす）
      const day = targetDate();
      const md = day ? Number(day.slice(5, 7)) + "/" + Number(day.slice(8, 10)) + " は " : "";
      cutNotes.push("⛔ " + item.name + "は " + md + (isStopped(item) ? "止まっているので" : left === 0 ? "売り切れなので" : "あと " + left + "個までなので") + "、カートから " + over + "個 へらしました");
      for (const key of keysOf(item).reverse()) {
        const cut = Math.min(over, cart[key]);
        setLine(key, cart[key] - cut);
        over -= cut;
        if (over <= 0) break;
      }
      showItem(item);
    }
  }
  showDayLeft(); // 「きょう あと〇個」も（カード159）
  showTotal();
  showSoldSummary(soldNames);
  for (const t of cutNotes) showStickyAlert(t);
  // カード369（11/27 役の通し A2）：へらした ことを おぼえる → 次に「注文する」を 押した とき 画面いっぱいの 赤い 窓で 知らせる（だまって 空に しない）
  if (cutNotes.length) lastCut = { at: Date.now(), notes: cutNotes.slice(), shown: false };
}
let lastCut = null;


// かくした 売り切れの 品を メニューの いちばん下に 1行（soldout-summary・カード301）「売り切れ 2品（コロッケ弁当 ほか）」
function showSoldSummary(names) {
  const menu = document.getElementById("menu-list");
  if (!menu) return;
  let p = document.getElementById("soldout-summary");
  if (!p) {
    if (names.length === 0) return;
    p = document.createElement("p");
    p.id = "soldout-summary";
    p.className = "soldout-summary";
    p.setAttribute("role", "status");
    menu.after(p);
  }
  p.hidden = names.length === 0;
  p.textContent = names.length ? "売り切れ " + names.length + "品（" + names[0] + (names.length > 1 ? " ほか" : "") + "）" : "";
}

// カートに 入れようとして 入らなかった わけを その品の カードに 小さく 出す（2.5秒・カード301「だまって 止めない」）
function noteCap(item) {
  const left = leftOf(item, true); // カード307：まとめの上限は カートの ほかの品も 数える
  const cap = capOf(item);
  const grp = groupLeftOf(item, targetDate(), true);
  const text = left <= qtyOf(item) ? (grp.group && grp.left === left ? "合わせて " + (left === 0 ? "売り切れです" : "あと" + left + "食までです") : left === 0 ? "売り切れです" : "残り" + left + "個までです") : cap <= qtyOf(item) ? "1日に ぜんぶで " + MAX_PER_ITEM + "個までです" : "";
  if (!text) return;
  let tag = item.card.querySelector(".cap-note");
  if (!tag) {
    tag = document.createElement("span");
    tag.className = "cap-note";
    tag.setAttribute("role", "status");
    tag.style.cssText = "display:block;margin-top:4px;color:#b3261e;font-weight:bold;font-size:13px;";
    (item.card.querySelector(".price") || item.card).after(tag);
  }
  tag.textContent = "⛔ " + text;
  tag.hidden = false;
  clearTimeout(tag.hideTimer);
  tag.hideTimer = setTimeout(() => { tag.hidden = true; }, 2500);
}

// ---- 【案】「きょう あと〇個」（カード159・🎨デザイン 157番の形）----
// LIMIT_PER が "day" のとき、その日に もう注文した品の写真（.photo）の さいごに span.day-left（day-left-〇〇）を入れる
// ・まだ注文していない品（あと3個）には出さない
// ・あと0個の品は .item に is-day-full、字は「きょうは3個 注文ずみ」
// ・.photo は aria-hidden なので、写真ボタン（add-〇〇）の aria-label にも 同じことを足す
// ・案B「帯」（DAY_LEFT_LOOK = "band"）は メニューの箱（#menu-list）に is-day-band を付けるだけ
// 前提：字は 見本どおり「きょう」（明日の分を選んでいるときも 選んだ日の分を数える）
function showDayLeft() {
  // カード303：品ごとの「きょうは3個 注文ずみ」は 出さない（先生「各メニューに 出す 必要は ない。1日3個は 暗黙の了解」）。
  //   3個を こえて 入れようと したときは その品の カードに わけを 出す（noteCap・カード301）
  for (const el of document.querySelectorAll(".day-left")) el.remove();
  for (const item of items) item.card.classList.remove("is-day-full");
  if (SHOW_DAY_LEFT !== true) return;
  const menu = document.getElementById("menu-list");
  if (menu) menu.classList.toggle("is-day-band", dayLeftLook === "band");
  for (const item of items) {
    const add = document.getElementById("add-" + item.id);
    const photo = item.card.querySelector(".photo");
    let tag = document.getElementById("day-left-" + item.id);
    const ordered = limitPer === "day" ? myOrderedCount(item, targetDate()) : 0; // 全部の品の合計（カード219）
    const left = Math.max(0, MAX_PER_ITEM - ordered);
    const show = ordered > 0;
    item.card.classList.toggle("is-day-full", show && left === 0);
    if (add) {
      if (!add.dataset.baseLabel) add.dataset.baseLabel = add.getAttribute("aria-label") || item.name;
      add.setAttribute("aria-label", !show ? add.dataset.baseLabel
        : left === 0 ? item.name + "（きょうは" + MAX_PER_ITEM + "個 注文ずみ）"
        : add.dataset.baseLabel + "（きょう あと" + left + "個）");
    }
    if (!show) {
      if (tag) tag.remove();
      continue;
    }
    if (!tag && photo) {
      tag = document.createElement("span");
      tag.className = "day-left";
      tag.id = "day-left-" + item.id;
    }
    if (!tag) continue;
    if (photo && tag.parentNode !== photo) photo.appendChild(tag);
    if (left === 0) {
      tag.textContent = "きょうは" + MAX_PER_ITEM + "個 注文ずみ";
    } else {
      tag.textContent = "きょう あと";
      const num = document.createElement("strong");
      num.textContent = left;
      tag.append(num, "個");
    }
  }
}

// 1つの行（品×量）の個数を変える（0より下にはしない・量をあわせて あと何個 より上にもしない）。変わったら true
// size を入れないときは、その品のいちばん新しく入れた行（カードの「−」のとき）
function changeQty(item, diff, size) {
  // カード327：しめ切りの あと などは ふやせない（へらすのは できる）。いつもの・量の ボタン・スワイプ も ここを 通る
  if (diff > 0 && cartClosedWhy()) { closedSay("⛔ " + cartClosedWhy()); return false; }
  const keys = keysOf(item);
  const key = size === undefined && keys.length > 0 ? keys[keys.length - 1] : lineKey(item, size);
  const now = cart[key] || 0;
  const others = qtyOf(item) - now; // 同じ品の、ほかの量の行の数
  // あと何個（1日に作れる数）と、1回の注文で入れられる数（MAX_PER_ITEM）の 小さい方まで
  // "day" のときは その日に もう注文した数も 引く（capOf・カード150）
  const next = Math.max(0, Math.min(leftOf(item, true) - others, capOf(item) - others, now + diff));
  if (next === now) {
    if (diff > 0) noteCap(item); // カード301：入らなかった わけ
    return false;
  }
  if (diff > 0 && next < now + diff) noteCap(item); // 一部だけ 入った
  setLine(key, next);
  showItem(item);
  showTotal();
  // 音（カード282）：ふえたら「ポンッ」（カートの 数で 高さが 上がる）、へったら「カチッ」、その行が 0 になって消えたら 下がる 2音
  if (next > now) { if (skipAddSound) skipAddSound = false; else playSound("add", { n: countCart().count }); }
  else if (next === 0) playSound("remove");
  else playSound("tick");
  return true;
}

// ---- 【案】音（カード103）----
// 音のファイルは使わず、Web Audio で短い音をその場で作る（軽い）。
// 鳴らすか：?sound=on/off ＞ 画面の 🔈／🔇 でおぼえた方（data.js の getSetting）＞ SOUND
// 🔈／🔇 の切りかえ（sound-toggle）が無い画面では、色の切りかえ（theme-switch）の横、無ければ タイトルの上に 最小限で作る（見た目は 🎨デザイン にお願い）
// 前提：iPad は、ボタンを押したときでないと音を出せないので、はじめて押したときに音の準備をする
const soundParam = pageParams.get("sound");
function soundOn() {
  // ?sound= ＞ スイッチ（スイッチ.html と 🔈／🔇 で保存した値・カード117）＞ 前に 🔈／🔇 でおぼえた値 ＞ SOUND
  const old = OrderData.getSetting ? OrderData.getSetting("sound") : "";
  if (hasSwitches) return Switches.get("SOUND", old || SOUND) === "on";
  if (soundParam === "on" || soundParam === "off") return soundParam === "on";
  return (old || SOUND) === "on";
}

// ---- 音（カード282・11/23 21時 先生「やみつきに なりそうな、くせになる音を ちゃんと作り込んで」）----
// 音の ファイルは 使わず Web Audio で その場で 作る（読みこみが ふえない）。どの音も 短く（0.03〜0.6秒）・小さめ・高すぎない
// 音の 組（⚙️ で 選ぶ・その人の ブラウザに おぼえる "sound-set"）：A ぽこぽこ木琴／B ガラスのベル／C ゲームの 8ビット
// 場面：add カートに入れる（入れるたびに 音の高さが 少しずつ 上がる）／tick 量を変える・−／remove 行が 0 に／
//       hold 長押しの 間（輪に 合わせて 上がる・止めると 消える）→ holdDone 決まった しゅんかん／done 注文完了（ド・ミ・ソ）／
//       piece パズルの ピース（パチッ＋キラッ）／complete カードが 完成（ファンファーレ）／like おいしそう（ポッ）／swipe スワイプ（シュッ）
// iOS：さいしょの タッチで 音の 準備（unlock）。Teams の 中でも 押したあとなら 鳴る
const SOUND_SETS = {
  A: { name: "ぽこぽこ木琴" },
  B: { name: "ガラスのベル" },
  C: { name: "8ビット" },
};
function soundSet() {
  const v = OrderData.getSetting ? OrderData.getSetting("sound-set") : "";
  return SOUND_SETS[v] ? v : "A";
}
let audioCtx = null;
let audioOut = null; // ぜんぶの 音の 大きさ（ここで まとめて 小さめに）
function audio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  // カード284（iPhone で 音が 出ない）：iPhone の 横の スイッチが 消音だと Web Audio は 鳴らない（iOS の きまり）。
  // iOS 16.4〜 は audioSession を "playback" に すると 消音スイッチでも 鳴る（音量は 小さめの まま）
  try { if (navigator.audioSession && navigator.audioSession.type !== "playback") navigator.audioSession.type = "playback"; } catch (e) { /* 使えない 端末 */ }
  if (!audioCtx) {
    audioCtx = new AC();
    audioOut = audioCtx.createGain();
    audioOut.gain.value = 0.55;
    audioOut.connect(audioCtx.destination);
  }
  if (audioCtx.state === "suspended" && audioCtx.resume) audioCtx.resume();
  return audioCtx;
}
// iOS・Teams：さいしょに 指・マウスで 押した ときに 音の 準備（1回 鳴らない 音を 出す）
// カード284：① Web Audio の 無音 ② audioSession が 使えない iOS では 小さい 無音の <audio> も 鳴らす（消音スイッチの ときも 音の 出口を 「再生」に する）
// ③ iOS は touchstart だけでは 「押した」と みなさない ことが あるので touchend・click でも ④ 鳴らせないと 分かったら ⚙️ に わけ（showSoundNote）
let silentAudio = null;
function silentWavUrl() {
  // 0.05秒の 無音の WAV（ファイルは 使わず その場で 作る）
  const rate = 8000;
  const n = 400;
  const buf = new ArrayBuffer(44 + n);
  const v = new DataView(buf);
  const w = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + n, true); w(8, "WAVE"); w(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  w(36, "data"); v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}
let soundBlocked = ""; // 鳴らせない わけ（"" なら 鳴らせる・まだ 分からない）
function unlockAudio() {
  if (!soundOn()) return;
  const c = audio();
  if (!c) { soundBlocked = "この端末（ブラウザ）は 音を 作れません"; showSoundNote(); return; }
  if (!c.bentoUnlocked) {
    try {
      const b = c.createBuffer(1, 1, 22050);
      const src = c.createBufferSource();
      src.buffer = b;
      src.connect(c.destination);
      src.start(0);
      c.bentoUnlocked = true;
    } catch (e) { /* そのまま */ }
    // audioSession が 無い iOS（16.3 まで）・Teams の 中：無音の <audio> を 1回 鳴らす
    if (!navigator.audioSession && typeof Audio !== "undefined") {
      try {
        if (!silentAudio) { silentAudio = new Audio(silentWavUrl()); silentAudio.setAttribute("playsinline", ""); silentAudio.volume = 0.01; }
        const p = silentAudio.play();
        if (p && p.catch) p.catch(() => undefined);
      } catch (e) { /* そのまま */ }
    }
  }
  // 少し あとに 音の 出口が 開いたか 見る（開かなければ ⚙️ に わけ）
  setTimeout(() => {
    const ok = c.state === "running";
    soundBlocked = ok ? "" : "この端末では 今 音が 出ません（iPhone の 消音スイッチ・Teams の 設定・画面を 一度 押してから もう一度）";
    showSoundNote();
  }, 400);
}
document.addEventListener("touchstart", unlockAudio, { capture: true, passive: true });
document.addEventListener("touchend", unlockAudio, { capture: true, passive: true });
document.addEventListener("pointerdown", unlockAudio, true);
document.addEventListener("click", unlockAudio, true);
// ⚙️ の 音の組の 下に 鳴らせない わけ（カード284）
function showSoundNote() {
  const sets = document.getElementById("sound-sets");
  if (!sets) return;
  let note = document.getElementById("sound-note");
  if (!note) {
    note = document.createElement("p");
    note.id = "sound-note";
    note.className = "sound-note";
    note.setAttribute("role", "status");
    note.style.cssText = "margin:4px 0;font-size:13px;color:#8a1c12;";
    sets.parentNode.insertBefore(note, sets.nextSibling);
  }
  note.textContent = soundOn() && soundBlocked ? "🔇 " + soundBlocked : "";
  note.hidden = !note.textContent;
}

// 1つの 音（組ごとの 音色）：freq Hz を at 秒後から len 秒。glide は はじめの 高さの 倍（1 なら 動かない）
function voice(c, set, freq, at, len, vol, glide) {
  const t = c.currentTime + at;
  const g = c.createGain();
  g.connect(audioOut);
  const osc = (type, f, v, l) => {
    const o = c.createOscillator();
    const og = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f * (glide || 1), t);
    if (glide && glide !== 1) o.frequency.exponentialRampToValueAtTime(f, t + Math.min(0.05, l / 2));
    og.gain.setValueAtTime(0.0001, t);
    og.gain.exponentialRampToValueAtTime(v, t + 0.006);
    og.gain.exponentialRampToValueAtTime(0.0001, t + l);
    o.connect(og).connect(g);
    o.start(t);
    o.stop(t + l + 0.03);
  };
  if (set === "A") { // 木琴：まるい 音＋すぐ 消える 高い 音（たたいた 感じ）
    osc("sine", freq, vol, len);
    osc("sine", freq * 4, vol * 0.18, Math.min(len, 0.06));
  } else if (set === "B") { // ガラス：ベルの 倍音（きれいに のびる）
    osc("sine", freq, vol * 0.8, len * 1.6);
    osc("sine", freq * 2.76, vol * 0.25, len * 1.1);
    osc("sine", freq * 5.4, vol * 0.1, len * 0.6);
  } else { // 8ビット：四角い 波（小さめ）
    osc("square", freq, vol * 0.35, len);
  }
}
// ザッ・シュッ（ノイズ）：from〜to Hz を 通す
function noise(c, at, len, vol, from, to) {
  const t = c.currentTime + at;
  const n = Math.max(1, Math.floor(c.sampleRate * len));
  const buf = c.createBuffer(1, n, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = c.createBufferSource();
  src.buffer = buf;
  const bp = c.createBiquadFilter();
  bp.type = "bandpass";
  bp.Q.value = 1.2;
  bp.frequency.setValueAtTime(from, t);
  bp.frequency.exponentialRampToValueAtTime(to, t + len);
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  src.connect(bp).connect(g).connect(audioOut);
  src.start(t);
  src.stop(t + len + 0.02);
}
const NOTE = (semi) => 523.25 * Math.pow(2, semi / 12); // ド（C5）から 半音いくつ
const STEPS = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]; // 入れるたびに 上がる（ド・レ・ミ・ソ・ラ…）
// kind：場面。opt：{ n: カートの 数（add）, ms: 長さ（hold）, dir: "large"/"small"（swipe）}。hold は 止める 関数を 返す
function playSound(kind, opt) {
  if (!soundOn()) return () => {};
  try {
    const c = audio();
    if (!c) return () => {};
    const set = soundSet();
    const o = opt || {};
    if (kind === "add") {
      const n = Math.max(1, Number(o.n) || 1);
      const f = NOTE(STEPS[Math.min(n - 1, STEPS.length - 1)]);
      if (set === "C") { voice(c, set, f, 0, 0.06, 0.2); voice(c, set, f * 2, 0.05, 0.06, 0.12); }
      else voice(c, set, f, 0, set === "A" ? 0.16 : 0.22, 0.32, 0.72); // ポンッ（下から すっと 上がる 泡の 音）
    } else if (kind === "tick") {
      if (set === "C") voice(c, set, 1568, 0, 0.03, 0.12);
      else { noise(c, 0, 0.025, 0.12, 3000, 5000); voice(c, set, set === "A" ? 1760 : 2093, 0, 0.04, 0.08); }
    } else if (kind === "remove") {
      voice(c, set, NOTE(7), 0, 0.08, 0.18);
      voice(c, set, NOTE(0), 0.07, 0.12, 0.16);
    } else if (kind === "hold") {
      // 長押しの 間：輪に 合わせて 少しずつ 上がる（止めると すぐ 消える）
      const ms = (Number(o.ms) || 800) / 1000;
      const t = c.currentTime;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = set === "C" ? "square" : set === "B" ? "triangle" : "sine";
      osc.frequency.setValueAtTime(NOTE(-5), t);
      osc.frequency.exponentialRampToValueAtTime(NOTE(12), t + ms);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(set === "C" ? 0.04 : 0.09, t + 0.08);
      osc.connect(g).connect(audioOut);
      osc.start(t);
      osc.stop(t + ms + 0.05);
      let stopped = false;
      return () => {
        if (stopped) return;
        stopped = true;
        try { const n = c.currentTime; g.gain.cancelScheduledValues(n); g.gain.setValueAtTime(Math.max(0.0001, g.gain.value || 0.0001), n); g.gain.exponentialRampToValueAtTime(0.0001, n + 0.05); osc.stop(n + 0.06); } catch (e) { /* そのまま */ }
      };
    } else if (kind === "holdDone") {
      voice(c, set, NOTE(19), 0, 0.12, 0.28, 0.8);
    } else if (kind === "done") {
      // 注文完了：ド・ミ・ソ（上がる）＋ 高い ドで キラッ
      [0, 4, 7].forEach((semi, i) => voice(c, set, NOTE(semi), i * 0.085, 0.22, 0.26));
      voice(c, set, NOTE(12), 0.26, 0.4, 0.2);
    } else if (kind === "piece") {
      noise(c, 0, 0.03, 0.22, 1800, 3500); // パチッ
      voice(c, set, NOTE(24), 0.04, 0.18, 0.14); // キラッ
      voice(c, set, NOTE(28), 0.1, 0.2, 0.1);
    } else if (kind === "complete") {
      // ファンファーレ：ソ・ド・ミ・ソ → ド（のばす）
      [-5, 0, 4, 7].forEach((semi, i) => voice(c, set, NOTE(semi), i * 0.11, 0.16, 0.24));
      voice(c, set, NOTE(12), 0.46, 0.6, 0.28);
      voice(c, set, NOTE(16), 0.46, 0.6, 0.14);
    } else if (kind === "like") {
      voice(c, set, NOTE(9), 0, 0.12, 0.26, 0.6); // ポッ
      voice(c, set, NOTE(16), 0.06, 0.12, 0.14);
    } else if (kind === "swipe") {
      const up = o.dir !== "small";
      noise(c, 0, 0.16, 0.18, up ? 900 : 3200, up ? 3200 : 900); // シュッ
      voice(c, set, NOTE(up ? 12 : 0), 0.1, 0.14, 0.22, up ? 0.7 : 1.4);
    }
  } catch (e) {
    // 音が出せないブラウザでも、ほかの動きは止めない
  }
  return () => {};
}
let skipAddSound = false; // スワイプで 入れた ときは「シュッ」だけ（add の 音は 出さない）

function showSoundToggle() {
  let btn = document.getElementById("sound-toggle");
  if (!btn) {
    if (!document.getElementById("menu-list") && !document.querySelector(".item")) return; // 品のある画面だけ
    btn = document.createElement("button");
    btn.type = "button";
    btn.className = "sound-toggle";
    btn.id = "sound-toggle";
    const themes = document.getElementById("theme-switch");
    const header = document.querySelector(".site-header");
    if (themes) themes.appendChild(btn);
    else if (header) header.parentNode.insertBefore(btn, header);
    else document.body.prepend(btn);
  }
  const on = soundOn();
  btn.textContent = on ? "🔈 音あり" : "🔇 音なし";
  btn.setAttribute("aria-pressed", on ? "true" : "false");
  btn.setAttribute("aria-label", on ? "音が鳴ります（押すと音なし）" : "音は鳴りません（押すと音あり）");
  if (!btn.dataset.wired) {
    btn.dataset.wired = "1";
    btn.addEventListener("click", () => {
      const next = soundOn() ? "off" : "on";
      if (OrderData.setSetting) OrderData.setSetting("sound", next);
      if (hasSwitches) Switches.set("SOUND", next); // スイッチ.html と同じ所にも おぼえる（カード117）
      // ?sound= で開いているときも、押したら そちらにする
      if (soundParam) {
        const url = new URL(location.href);
        url.searchParams.delete("sound");
        history.replaceState(null, "", url);
        location.reload();
        return;
      }
      showSoundToggle();
      unlockAudio();
      playSound("done"); // 「音あり」にしたら、ためしに1回鳴らす（今の 組の 注文完了の 音）
      showSoundNote(); // 音なしに したら わけは 消す（カード284）
    });
  }
}
showSoundToggle();

// ⚙️ の 中に 音の 組（A・B・C）を 選ぶ ボタン（カード282・11/24 に 生徒が 選ぶ）。押すと その 組で ためしに 鳴らす
function showSoundSets() {
  const toggle = document.getElementById("sound-toggle");
  if (!toggle || document.getElementById("sound-sets")) return;
  const box = document.createElement("div");
  box.className = "sound-sets";
  box.id = "sound-sets";
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", "音の 組");
  box.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:6px 0;";
  const label = document.createElement("span");
  label.textContent = "🎵 音の組";
  label.style.cssText = "font-weight:bold;margin-right:4px;";
  box.appendChild(label);
  const paint = () => box.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.set === soundSet() ? "true" : "false"));
  Object.keys(SOUND_SETS).forEach((k) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "sound-set";
    b.id = "sound-set-" + k;
    b.dataset.set = k;
    b.textContent = k + " " + SOUND_SETS[k].name;
    b.style.cssText = "min-height:40px;padding:0 12px;font:inherit;border-radius:20px;border:2px solid #ccc;background:#fff;cursor:pointer;";
    b.addEventListener("click", () => {
      if (OrderData.setSetting) OrderData.setSetting("sound-set", k);
      paint();
      unlockAudio();
      playSound("add", { n: 1 });
      setTimeout(() => playSound("done"), 260);
    });
    box.appendChild(b);
  });
  paint();
  toggle.parentNode.insertBefore(box, toggle.nextSibling);
}
showSoundSets();

// 1品の個数（量をあわせた数）をカードに出す
function showItem(item) {
  const qty = qtyOf(item);
  const qtyEl = document.getElementById("qty-" + item.id);
  if (qtyEl) qtyEl.textContent = qty;
  // 1つ以上なら、カードを「選んだ」色にする
  item.card.classList.toggle("is-picked", qty > 0);
}

// 個数と金額を数える（shop を入れると、そのお店の品だけ数える）
function countCart(shop) {
  let count = 0;
  let price = 0;
  for (const line of cartLines(shop)) {
    count += line.qty;
    price += linePrice(line.item, line.size) * line.qty;
  }
  return { count, price };
}

// 数と金額を、その id の場所に書く（場所が無いページでは何もしない）
function writeSum(countId, priceId, sum) {
  const countEl = document.getElementById(countId);
  const priceEl = document.getElementById(priceId);
  if (countEl) countEl.textContent = sum.count;
  if (priceEl) priceEl.textContent = sum.price.toLocaleString("ja-JP");
}

// 合計の個数と金額を出す
// ・ぜんぶの合計 → total-count・total-price
// ・お店ごとの合計 → cart-bento-count・cart-bento-price／cart-pan-count・cart-pan-price
function showTotal() {
  writeSum("total-count", "total-price", countCart());
  for (const shop of ["bento", "pan"]) {
    writeSum("cart-" + shop + "-count", "cart-" + shop + "-price", countCart(shop));
  }
  showCartList();
  rememberCart(); // カートが変わったら、ブラウザにおぼえる（カード91）
  updateCartConfirm(); // カートのバーの確定（カード113）：からなら かくす
}

// カート欄の一覧に、入れた品を1行ずつ並べる
// ・cart-list       … 全部の品（お弁当の画面）
// ・cart-list-bento … お弁当の品だけ（2分割）／cart-list-pan … パンの品だけ（パンの画面・2分割）
// 1行 ＝ 1品×1つの量（同じ品でも、量がちがえば別の行）
// 形：<li data-item="karaage" data-size="large"><span>からあげ弁当<span class="size-label" data-size="large">大盛り</span> ×2</span><span>900円</span>
//       <button class="cart-minus">−</button></li>
// （普通のときは札を付けない。量を選べない品は data-size を付けない）
// 「×」：1回で その行を消す（カード267・11/23 先生「スワイプしなくても 全部の操作ができるように」）。指では 行を 左右にスワイプしても消える（カード65）
// からのときは何も入れない（すると、説明 cart-empty が出る）
// 一覧を全部作りなおさない（カード134・ちらつかないように）：
// 前からある行（同じ品×同じ量）は「×数」と金額の文字だけ書きかえ、新しい行だけ作り、無くなった行だけ消す
function showCartList() {
  for (const [listId, shop] of [["cart-list", null], ["cart-list-bento", "bento"], ["cart-list-pan", "pan"]]) {
    const list = document.getElementById(listId);
    if (!list) continue; // その一覧が無いページ
    const old = {};
    for (const li of list.querySelectorAll(":scope > li[data-item]")) old[li.dataset.item + "|" + (li.dataset.size || "")] = li;
    let prev = null; // 1つ前に置いた行（並びの順を カートの 入れた順に そろえる）
    let added = null; // 光らせた行（カード254）
    for (const { item, size, qty } of cartLines(shop)) {
      const key = item.id + "|" + (size || "");
      let li = old[key];
      if (li) {
        delete old[key];
      } else {
        li = makeCartLine(item, size);
        li.dataset.qty = "0";
      }
      // 足した行（新しい行・数が ふえた行）は 一瞬 光らせる（カード254）
      if (!old[key] && (Number(li.dataset.qty) || 0) < qty) { li.classList.remove("is-added"); void li.offsetWidth; li.classList.add("is-added"); added = li; }
      li.dataset.qty = String(qty);
      const qtyEl = li.querySelector(".cart-qty");
      const text = " ×" + qty;
      if (qtyEl && qtyEl.textContent !== text) qtyEl.textContent = text;
      const priceEl = li.querySelector(".cart-price");
      const yen = (linePrice(item, size) * qty).toLocaleString("ja-JP") + "円";
      if (priceEl && priceEl.textContent !== yen) priceEl.textContent = yen;
      // 置く場所がちがうときだけ動かす
      const want = prev ? prev.nextElementSibling : list.firstElementChild;
      if (want !== li) list.insertBefore(li, want);
      prev = li;
    }
    for (const li of Object.values(old)) li.remove(); // カートから無くなった行
    if (added && list.scrollHeight > list.clientHeight) added.scrollIntoView({ block: "nearest" }); // 足した行が 見えるように（カートの中だけ スクロール）
  }
}

// カートの1行を作る（中の「×数」は cart-qty、金額は cart-price。数が変わったら そこだけ書きかえる）
function makeCartLine(item, size) {
  const li = document.createElement("li");
  li.dataset.item = item.id;
  if (size) li.dataset.size = size;
  // 量を変える所（カード114・量を選べる品だけ）。あるときは、名前の後ろの「大盛り」の札は出さない（2つ出ないように）
  const sizeUi = canPickSize(item) ? makeCartSizeUi(item, size || "normal") : null; // カード309：「普通」だけの品は 量を かえない
  const name = document.createElement("span");
  appendName(name, item.name, sizeUi ? null : size);
  const qty = document.createElement("span");
  qty.className = "cart-qty";
  name.append(qty);
  const price = document.createElement("span");
  price.className = "cart-price";
  // −：その行を1つへらす（写真カードの数・合計もいっしょに変わる）。0 になって消えたら「元にもどす」を出す
  const label = nameWithSize(item, size);
  const minus = cartButton("cart-minus", "−", label + "を1つへらす", () => {
    const before = cart[lineKey(item, size)] || 0;
    if (changeQty(item, -1, size) && before === 1) showUndo(label + "をカートから消しました", item, size, 1);
  });
  // ×：その行を ぜんぶ消す（カード267・スワイプの かわり。マウスでは スワイプしないので）
  const remove = cartButton("cart-minus cart-remove", "×", label + "をカートから消す", () => {
    const qty = cart[lineKey(item, size)] || 0;
    if (qty > 0 && changeQty(item, -qty, size)) showUndo(label + "をカートから消しました", item, size, qty);
  });
  if (sizeUi) li.append(name, sizeUi, price, minus, remove);
  else li.append(name, price, minus, remove);
  return li;
}

// ---- 【案】カートの中で量を変える（カード114）----
// 左右スワイプで消すのは今のまま（65番）。量は2つの案を比べる（app.js の上の CART_SIZE_UI・?cartsize=）
//   案A "swipe"   … 量の札（cart-size-chip・「普通 ▲▼」）を 上にスワイプ＝1つ大きく（小盛り→普通→大盛り）、下＝1つ小さく
//                   札の上だけで動くので、一覧のスクロールや 行のスワイプ（消す）とは ぶつからない。キーボードの ↑↓ でも変わる
//   案B "buttons" … 行の中の「小・普・大」の3つのボタン（cart-size-btn・選んでいる量に aria-pressed="true"）。1タップで変わる
// 量を選べない品（パン・サイド）には出さない。量を変えても 個数・合計の個数は同じ（量の差 SIZE_PRICE があれば金額が変わる）
// 見た目は 🎨デザイン（115番）にお願い（今は最小限）
const SIZE_STEPS = ["small", "normal", "large"];
const SIZE_SHORT = { small: "小", normal: "普", large: "大" };
const cartSizeUi = pick("CART_SIZE_UI", "cartsize", ["text", "swipe", "buttons"], CART_SIZE_UI); // スイッチ（カード117）・"text" はカード232
const sizeButtons = pick("SIZE_BUTTONS", "sizebtn", ["3", "2", "off"], SIZE_BUTTONS); // カード232

// その行（品×量）を、ぜんぶ ほかの量の行に うつす（同じ量の行があれば あわせる）
function moveLineSize(item, from, to) {
  if (from === to || !SIZE_STEPS.includes(to)) return false;
  const fromKey = lineKey(item, from);
  const qty = cart[fromKey] || 0;
  if (qty === 0) return false;
  const toKey = lineKey(item, to);
  // カード292（11/24 生徒「大盛りにすると 下に行く。気持ち悪い」）：前は 行を消して 足しなおしたので、カートの いちばん下に 動いていた。
  // 今は 行の場所は そのままで、キー（量）だけを かえる。同じ量の行が もうあれば、先に入れた方の行に あわせる（その場所のまま）
  if (cart[toKey] > 0) {
    setLine(fromKey, 0);
    setLine(toKey, cart[toKey] + qty);
  } else renameLine(fromKey, toKey);
  playSound("tick"); // カード282：カチッ
  showItem(item);
  showTotal();
  showToast(nameWithSize(item, to) + (to === "normal" ? "（普通）" : "") + "にしました");
  return true;
}

function makeCartSizeUi(item, size) {
  // 量を 文字で出すだけ（カード232：スワイプは やめた。量を変えたいときは −で減らして カードの量のボタンで入れなおす）
  if (cartSizeUi === "text") {
    const t = document.createElement("span");
    t.className = "cart-size-text";
    t.dataset.size = size;
    t.textContent = OrderData.SIZE_NAMES[size];
    return t;
  }
  if (cartSizeUi === "buttons") {
    const box = document.createElement("span");
    box.className = "cart-size-buttons";
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", item.name + "の量");
    for (const s of SIZE_STEPS) {
      // 今の量に ●（カード273）。同じ量の行が あれば 1行に まとまる（moveLineSize）
      const b = cartButton("cart-size-btn", (s === size ? "●" : "") + SIZE_SHORT[s], item.name + "を" + OrderData.SIZE_NAMES[s] + "にする", () => moveLineSize(item, size, s));
      b.dataset.size = s;
      b.setAttribute("aria-pressed", s === size ? "true" : "false");
      box.appendChild(b);
    }
    return box;
  }
  // 案A：上下にスワイプする札
  const chip = cartButton("cart-size-chip", OrderData.SIZE_NAMES[size] + " ▲▼", item.name + "の量（" + OrderData.SIZE_NAMES[size] + "）。上にスワイプで大きく、下で小さく", () => {});
  chip.dataset.size = size;
  chip.style.touchAction = "none"; // 札の上では、ブラウザのスクロールにしない（上下の動きを受け取る）
  const step = (dir) => moveLineSize(item, size, SIZE_STEPS[SIZE_STEPS.indexOf(size) + dir]);
  let startY = null;
  let moved = false;
  chip.addEventListener("pointerdown", (e) => {
    if (!isFinger(e)) return; // マウスでは スワイプしない（カード267・キーボードの ↑↓ と「−」「×」で できる）
    startY = e.clientY;
    moved = false;
    try { chip.setPointerCapture(e.pointerId); } catch (err) { /* そのまま */ }
  });
  chip.addEventListener("pointermove", (e) => {
    if (startY === null || moved) return;
    const dy = e.clientY - startY;
    if (Math.abs(dy) >= 20) {
      moved = true;
      startY = null;
      if (!step(dy < 0 ? +1 : -1)) showToast(dy < 0 ? "いちばん大きい量です" : "いちばん小さい量です");
    }
  });
  for (const type of ["pointerup", "pointercancel"]) chip.addEventListener(type, () => { startY = null; });
  chip.addEventListener("click", (e) => {
    if (e.detail !== 0 && !moved) showToast(fingerNow() ? "量の札を 上下にスワイプすると、大盛り・小盛りにできます" : "量は ↑↓ キー か、カードの 小盛り・大盛りの ボタンで かえられます");
  });
  chip.addEventListener("keydown", (e) => {
    if (e.key === "ArrowUp") { e.preventDefault(); step(+1); }
    if (e.key === "ArrowDown") { e.preventDefault(); step(-1); }
  });
  return chip;
}

// ---- スワイプは 指・ペンだけ（カード267・11/23 18時 先生「パソコンでは スワイプできないように」）----
// pointerType が touch・pen のときだけ スワイプ（左右・上下に ずらす）を 動かす。mouse（マウス・トラックパッド）は 動かさない
// （ドラッグしても 何も起きない）。端末の名前では 見分けない（iPad は パソコンの ふりをするため）。
// lastPointer：さいごに 押した ものの 種類。「スワイプで〜」の 説明は 指・ペンのときだけ 出す
const isFinger = (e) => e.pointerType === "touch" || e.pointerType === "pen";
let lastPointer = "";
document.addEventListener("pointerdown", (e) => { lastPointer = e.pointerType || ""; }, true);
const fingerNow = () => lastPointer === "touch" || lastPointer === "pen";

// ---- カートの行をスワイプで消す（カード65）----
// 行を左に、行のはばの 1/3 以上ずらして はなすと、その品を0にする（写真カードの数・合計も変わる）
// とちゅうで もどして はなすと消えない。たてに動かしたら（スクロール）、スワイプにしない
// 指・ペンだけ（カード267：マウスでは 動かさない・かわりに 行の「×」）。見た目（is-swiping・--swipe-x）は style.css
const SWIPE_RATE = 1 / 3; // これだけずらしたら消す（行のはばに対して）

// 一覧（ul）ごとに見張る。行は数が変わるたびに作りなおすので、一覧の方で受け取る
function watchSwipe(list) {
  let row = null;      // ずらしている行
  let startX = 0;
  let startY = 0;
  let pointerId = null;
  let swiping = false; // 横にずらしているとき true（たてならスクロールにまかせる）

  // 行をもとの位置にもどす
  const reset = () => {
    if (row) {
      row.classList.remove("is-swiping");
      row.style.removeProperty("--swipe-x");
    }
    row = null;
    swiping = false;
    pointerId = null;
  };

  list.addEventListener("pointerdown", (e) => {
    const li = e.target.closest("li[data-item]");
    // 「−」ボタンを押したときは、スワイプにしない
    if (!li || e.target.closest("button")) return;
    if (!isFinger(e)) return; // マウスでは スワイプしない（カード267）
    row = li;
    startX = e.clientX;
    startY = e.clientY;
    pointerId = e.pointerId;
    swiping = false;
  });

  list.addEventListener("pointermove", (e) => {
    if (!row || e.pointerId !== pointerId) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (!swiping) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) return reset(); // たて ＝ スクロール
      if (Math.abs(dx) <= 10) return;
      swiping = true;
      // 行の外に出ても、指についていく（できないブラウザでは、そのまま）
      try { list.setPointerCapture(pointerId); } catch (err) { /* そのまま */ }
    }
    // 左右 どちらにも ずらせる（カード261・11/23 先生。前は 左だけ）
    row.classList.add("is-swiping");
    row.style.setProperty("--swipe-x", dx + "px");
  });

  list.addEventListener("pointerup", (e) => {
    if (!row || e.pointerId !== pointerId) return;
    const dx = e.clientX - startX;
    const li = row;
    const gone = swiping && Math.abs(dx) >= li.offsetWidth * SWIPE_RATE; // 左右 どちらでも（カード261）
    reset();
    if (!gone) return; // もどしたとき・少しだけのときは消さない
    const item = items.find((it) => it.id === li.dataset.item);
    if (!item) return;
    const size = li.dataset.size; // 量の行（カード62）。量を選べない品は無し
    const qty = cart[lineKey(item, size)] || 0;
    if (changeQty(item, -qty, size)) showUndo(nameWithSize(item, size) + "をカートから消しました", item, size, qty);
  });

  list.addEventListener("pointercancel", reset);
}

for (const id of ["cart-list", "cart-list-bento", "cart-list-pan"]) {
  const list = document.getElementById(id);
  if (list) watchSwipe(list);
}

// カートの行の小さなボタンを作る
function cartButton(className, text, label, onClick) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = className;
  btn.textContent = text;
  btn.setAttribute("aria-label", label);
  btn.addEventListener("click", onClick);
  return btn;
}

// iPad 縦のバーの「🛒 カート」（cart-toggle）を押すと、入れた品の一覧を開け閉めする
// カード254（11/23 先生）：カートは 開いた状態で 始まる。▼ で 閉じると その人の ブラウザに おぼえて 次も 閉じたまま（閉じても 下の帯に「〇個 〇円」）
const cartToggle = document.getElementById("cart-toggle");
if (cartToggle) {
  const box = document.getElementById("order-total");
  const startOpen = !(OrderData.getSetting && OrderData.getSetting("cart-closed") === "1");
  if (box) box.classList.toggle("is-open", startOpen);
  cartToggle.setAttribute("aria-expanded", startOpen ? "true" : "false");
  cartToggle.addEventListener("click", () => {
    const open = !box.classList.contains("is-open");
    box.classList.toggle("is-open", open);
    cartToggle.setAttribute("aria-expanded", open ? "true" : "false");
    if (OrderData.setSetting) OrderData.setSetting("cart-closed", open ? "" : "1");
    fitCartList();
  });
}

// カード372 やり直し（11/27 🎤進行の 見た目の点検 0342）：帯の 形の カート（1024px より せまい）で 開いた 一覧（cart-list・帯の 上に 出る）が
// 上の 帯（いつもの・📅・🔍・📣）に かからない よう、一覧の 高さを「帯の 上はし − 上の 帯の 下はし」までに する（中は スクロール）。
// 帯は ⛔ の お知らせ・注意で 高く なるので、CSS の 決まった 高さでは 足りない → 帯の 高さが かわる たび・スクロール・画面の 大きさで 計りなおす
// カード405（案A・小さい iPhone 375×667 の いちばん上）：すきまが 1行（88px）より せまく、一覧が 上の 帯に かかる ときは、
// かかる 分だけ 画面を 下へ スクロールして 上の 帯を 上に くっつける（はじめに 開く〔254〕は そのまま）。
// 上へ スクロールして かかる 所まで 来た ときも、かからない いちばん 上の 所で 止める（1回で ぴったり その 位置に するので 行ったり来たり しない）。
// いちばん上の 少しの 所（かかる 分・88px まで）は、カートを ▼ で 閉じると 見える
function scrollParentOf(el) {
  let n = el;
  while (n) {
    n = n.parentNode || n.host; // 部品（shadow）の 外へも 出る
    if (!n || n.nodeType !== 1) break;
    const oy = getComputedStyle(n).overflowY;
    if ((oy === "auto" || oy === "scroll") && n.scrollHeight > n.clientHeight) return n;
  }
  return document.scrollingElement || document.documentElement;
}
function fitCartList(reason) {
  const box = document.getElementById("order-total");
  const list = document.getElementById("cart-list");
  if (!box || !list) return;
  const narrow = window.innerWidth < 1024;
  if (!narrow || !box.classList.contains("is-open")) {
    list.style.removeProperty("max-height");
    if (document.body) document.body.style.removeProperty("padding-bottom");
    return;
  }
  const top = document.getElementById("tabbar");
  const topBottom = top ? Math.max(0, top.getBoundingClientRect().bottom) : 0;
  const room = Math.floor(box.getBoundingClientRect().top - topBottom - 8);
  // important を 付ける（付けないと 部品の 中では CSS の 高さの 決まりの ほうが 勝って きかなかった・11/27 見た目の点検で 確かめた）
  // CSS の 上限（iPhone：画面の 3割・260px まで／iPad 縦：半分・420px まで）より 大きく しない
  const cap = window.innerWidth < 600 ? Math.min(window.innerHeight * 0.3, 260) : Math.min(window.innerHeight * 0.5, 420);
  list.style.setProperty("max-height", Math.max(88, Math.min(room, cap)) + "px", "important"); // 少なくとも 1行（88px）は 見える
  // カード405：一覧が 本当に 上の 帯に かかる（中身の 高さ ＞ すきま）ときだけ、その 分 下へ（1回で・アニメなし）
  if (reason !== "fixed" && top && room < 88) {
    const over = Math.ceil(list.getBoundingClientRect().height - room);
    if (over > 0) {
      const sc = scrollParentOf(top);
      const before = sc.scrollTop;
      sc.scrollTop = before + over;
      if (sc.scrollTop !== before) return fitCartList("fixed"); // 動いた あとの すきまで もう一度 はかる（ここでは もう 動かさない）
    }
  }
  // ページの いちばん下（版の 番号 など）が 開いた 一覧の 下に かくれない よう、下の 空きを 帯＋一覧の 高さに する
  const need = Math.ceil(box.getBoundingClientRect().height + list.getBoundingClientRect().height + 16);
  if (document.body && document.body.style.paddingBottom !== need + "px") document.body.style.setProperty("padding-bottom", need + "px", "important");
}
(() => {
  const box = document.getElementById("order-total");
  if (!box) return;
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => fitCartList()).observe(box);
  window.addEventListener("resize", fitCartList);
  window.addEventListener("scroll", () => fitCartList(), { passive: true });
  setTimeout(fitCartList, 0);
})();

// 「〇〇をカートに入れました」を出して、2秒で消す
let toastTimer = null;
function showToast(text) {
  const toast = document.getElementById("toast");
  if (!toast) return; // お知らせの場所が無いページ
  toast.textContent = text;
  toast.hidden = false;
  clearTimeout(toastTimer); // 続けて押したら、2秒を数えなおす
  toastTimer = setTimeout(() => { toast.hidden = true; }, TOAST_MS);
}

// カートから消したときのお知らせに「元にもどす」（toast-undo）を付けて、5秒（UNDO_MS）出す（カード134）
// 押すと、消した数を その量の行に もどす
const UNDO_MS = 5000;
function showUndo(text, item, size, qty) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  showToast(text);
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "toast-undo";
  btn.id = "toast-undo";
  btn.textContent = "元にもどす";
  btn.addEventListener("click", () => {
    clearTimeout(toastTimer);
    toast.hidden = true;
    if (changeQty(item, qty, size)) showToast(nameWithSize(item, size) + "を もどしました");
  });
  toast.append(" ", btn);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, UNDO_MS);
}

// ---- 長押しで量を選ぶ（カード199・11/19 夜 決定⑧）----
// 写真を タップ＝普通が1つ（112番）。長く押す（LONG_PRESS_MS）と「小盛り・普通・大盛り」の窓（112番の量の窓）が出て、選んだ量で1つ入る
// 量の無い品（パン・サイド）は 長押しでも 普通に1つ
// 前は 長押しで 個数の窓（18番）を出していた → やめた。使わなくなった 個数の窓（openQtyDialog・index.html の qty-dialog）は カード227 で 消した
const LONG_PRESS_MS = 500; // これだけ押し続けたら「長押し」（ミリ秒）

// 長押しを見張る（指を動かしたら＝スクロールしたら、長押しにしない）
function watchLongPress(button, item) {
  let timer = null;
  let startX = 0;
  let startY = 0;
  button.longPressed = false;

  button.addEventListener("pointerdown", (e) => {
    button.longPressed = false;
    startX = e.clientX;
    startY = e.clientY;
    timer = setTimeout(() => {
      button.longPressed = true;
      addOne(item, undefined, true); // 量の窓（量の無い品は すぐ1つ）
    }, LONG_PRESS_MS);
  });
  button.addEventListener("pointermove", (e) => {
    if (Math.abs(e.clientX - startX) > 10 || Math.abs(e.clientY - startY) > 10) clearTimeout(timer);
  });
  for (const type of ["pointerup", "pointerleave", "pointercancel"]) {
    button.addEventListener(type, () => clearTimeout(timer));
  }
  // iPad で長押ししたときの「コピー」などのメニューを出さない
  button.addEventListener("contextmenu", (e) => e.preventDefault());
}

// ---- 量を選ぶ窓（size-dialog）----
// 量を選べる品は、窓で「小盛り・普通・大盛り」を選んでから done(量) をする
// 量を選べない品（パン・サイド）は、窓を出さずにすぐ done(null)
// 窓が無いページで量を選べる品のときは、「普通」にする
// SIZE_PICK（?size=）が "cart" のときは、窓を出さずに「普通」にする（量はカートで変える・カード112）
//   前提：長押しの個数の窓（18番）のあとも、量の窓は出さずに「普通」でその個数を入れる
const sizeDialog = document.getElementById("size-dialog");
let sizeDone = null; // 量を選んだときにすること

// always：SIZE_PICK が "cart" でも 窓を出す（写真の長押し・カード199）
function askSize(item, done, always) {
  if (!item.sized) return done(null);
  if (item.normalOnly) return done("normal"); // カード309：長押しでも 窓を出さず「普通」
  if (!sizeDialog || (sizePick === "cart" && !always)) return done("normal");
  document.getElementById("size-dialog-name").textContent = item.name;
  sizeDone = done;
  sizeDialog.showModal();
  // はじめに選ばれている（Enter で決まる）のは「普通」にする
  const normal = document.getElementById("size-normal");
  if (normal) normal.focus();
}

if (sizeDialog) {
  for (const btn of sizeDialog.querySelectorAll(".size-choice[data-size]")) {
    btn.addEventListener("click", () => {
      const done = sizeDone;
      sizeDone = null;
      sizeDialog.close();
      if (done) done(btn.dataset.size);
    });
  }
  // 「やめる」：何も入れずに閉じる
  document.getElementById("size-cancel").addEventListener("click", () => {
    sizeDone = null;
    sizeDialog.close();
  });
  // Esc キーなどで閉じたときも、何も入れない
  sizeDialog.addEventListener("cancel", () => { sizeDone = null; });
}

// 1つカートに入れて、お知らせを出す（写真を押したとき・「先週の人気」を押したとき）
// 量を選べる品は、量の窓で選んでから入れる（forcedSize を入れると、窓を出さずに その量で入れる・写真スワイプ カード116）
// askAlways：量の窓を かならず出す（写真の長押し・カード199）
function addOne(item, forcedSize, askAlways) {
  // カード327：しめ切りの あと などは 量の 窓も 出さずに わけ
  if (cartClosedWhy()) { closedSay("⛔ " + cartClosedWhy()); return; }
  // もう入らないときは、窓を出さずに わけを出す
  if (qtyOf(item) >= capOf(item)) {
    showToast(capMessage(item));
    noteCap(item); // カード301：その品の カードにも
    return;
  }
  if (qtyOf(item) >= leftOf(item, true)) {
    noteCap(item); // カード301
    if (isStopped(item)) showToast(item.name + "は、この日は注文できません");
    else showToast(leftText(item)); // カード307：まとめの上限なら「〇〇・〇〇 は 合わせて あと 2食までです」
    return;
  }
  const put = (size) => {
    if (changeQty(item, +1, size)) showToast(nameWithSize(item, size) + "をカートに入れました");
    else showToast(leftText(item));
  };
  if (forcedSize !== undefined) return put(item.sized ? (item.normalOnly ? "normal" : forcedSize) : null);
  askSize(item, put, askAlways);
}

// ---- 【案】写真をスワイプして大盛り・小盛り（カード116）----
// メニューは上下にスクロールするので、左右にする：写真を 右へスワイプ＝大盛りで1つ、左へ＝小盛りで1つ（タップ＝普通・112番）
// 少しずらすと 写真の上に「大盛り →」「← 小盛り」が うすく出て（ずらすほど こく）、PHOTO_SWIPE_PX より ずらして はなすと入る。
// とちゅうで もどして はなすと入らない。たてに動かしたら スクロールにまかせる（65番のスワイプと同じ考え）。量を選べない品は動かない
// はじめて使う人のために、最初の1回だけ「→ 右にスワイプで大盛り」の小さなヒント（ブラウザにおぼえる）
// 前提：ヒントは、量を選べる品をタップで入れた はじめの1回に出す
// 前提：写真の上の文字（photo-swipe-hint）は 最小限の見た目で作る（きちんとした見た目は 🎨デザイン にお願い）
const PHOTO_SWIPE_PX = 70; // これより ずらしたら入る（px）
const photoSwipeOn = pick("PHOTO_SWIPE", "photoswipe", ["on", "off"], PHOTO_SWIPE ? "on" : "off") === "on"; // スイッチ（カード117）

// 写真だけの スワイプ（watchPhotoSwipe）は カード269 で カード全体（watchCardSwipe・下）に かえた

// ---- カード全体で スワイプ（カード269・11/23 18時 先生「写真だけでなく、カード全体〔この枠全体〕が 左右に スワイプされる UI に」）----
// 品のカード（.item）の どこでも 指・ペンで 左右に ずらすと：右へ＝大盛り 1つ・左へ＝小盛り 1つ（PHOTO_SWIPE_PX より ずらして はなす）
// ・ずらしている間 カード全体が 指について 横に動き、うしろに「大盛り」「小盛り」の 札が 見える。はなすと もどる・決まったら 一瞬 光る
// ・ボタン（小盛り・大盛り・−・おいしそう）の上から 始めたときは スワイプにしない（写真〔＝普通〕の ボタンからは できる）
// ・たてに 動かしたら スクロール（横に 12px より 先に たてに 10px）。マウス・トラックパッドでは 動かない（267番）。量を選べない品は 動かない
// ・うしろの 札は カードの 外（並べている 箱〔grid〕の 中に position:absolute で 置く）。カードは overflow:hidden で 中に 置けないため
// カード362：スワイプの 色（大盛り＝暖色・小盛り＝寒色）。Soft は しきいの 手前（うすい）
const SWIPE_COLORS = { large: "#d9480f", largeSoft: "rgba(247, 140, 60, .75)", small: "#1c6fb8", smallSoft: "rgba(90, 170, 230, .75)" };
// カード362：縦か 横かを 決める（11/26 先生「上下に スクロール しながら 左右に 動かすと 変な ときが ある」）
// ・はじめに SWIPE_DECIDE_PX（12px）動いた ときの 向きで 1回だけ 決めて、とちゅうで かえない
// ・横に するのは 横の 動きが 縦の 2倍より 大きい とき（ななめ 約27度 より 横）。それ以外は 縦（スクロール）で、その 指の あいだは もう 横に しない
// ・決まる 前に 画面が スクロールしたら 縦（ブラウザが スクロールを 始めた）
// 前提：2倍・12px は ふつうの スクロールの 横ぶれ（数 px）より 大きく、横スワイプの ななめ（10〜20度）より 小さい 所で 決めた
const SWIPE_DECIDE_PX = 12;
const SWIPE_RATIO = 2;
function watchCardSwipe(button, item) {
  if (!photoSwipeOn || !canPickSize(item)) return;
  // カード289（11/24 0:2x 先生「今は 水平にしか 動かない。もっと 指に 吸いつくように 自然な 感じに」）：
  // ① 指に そのまま ついてくる（横は 1:1・縦にも 少しだけ・横 100px で 2.5度 かたむく）
  // ② しきい（PHOTO_SWIPE_PX）の 手前から ゴムのように 重くなり、こえたら「カチッ」（282 の tick）と 札が 光る
  // ③ はなした ときは 指の 速さでも 決める（ゆっくり 遠くまで・さっと 短く どちらでも 入る。逆に はらったら やめる）
  // ④ もどる ときは バネ（少し 行きすぎて もどる・0.32秒）⑤ 動かすのは transform だけ・requestAnimationFrame で 1コマに 1回・will-change
  // ⑥ はじめの 12px で 横か 縦（スクロール）か 1回だけ 決める（カード362：横は 縦の 2倍より 大きい とき だけ）。マウスでは 動かない（267）
  const card = button.closest(".item") || button;
  card.style.touchAction = "pan-y"; // 左右の動きを カードで 受け取る（たては スクロール）
  const T = PHOTO_SWIPE_PX;
  const FLICK = 0.45; // さっと はらった（px／ミリ秒）
  let startX = 0;
  let startY = 0;
  let dx = 0;
  let dy = 0;
  let tracking = false;
  let swiping = false;
  let passed = false; // しきいを こえている
  let raf = 0;
  let samples = []; // さいごの 動き（速さを はかる）
  let back = null; // うしろの 札
  const now = () => (window.performance && performance.now ? performance.now() : Date.now());
  const showBack = () => {
    const box = card.parentNode;
    if (!box) return;
    if (!back) {
      back = document.createElement("div");
      back.className = "card-swipe-back";
      back.setAttribute("aria-hidden", "true");
      back.style.cssText = "position:absolute;z-index:0;display:flex;align-items:center;padding:0 16px;box-sizing:border-box;pointer-events:none;" +
        "border-radius:16px;font-size:18px;font-weight:900;color:#fff;transition:background-color .12s;";
    }
    if (getComputedStyle(box).position === "static") box.style.position = "relative";
    back.style.left = card.offsetLeft + "px";
    back.style.top = card.offsetTop + "px";
    back.style.width = card.offsetWidth + "px";
    back.style.height = card.offsetHeight + "px";
    if (back.parentNode !== box) box.appendChild(back);
  };
  // ゴム：しきいの 7割までは 1:1、そこから 重く（0.55）、カードの はばの 6割で 止まる
  const rubber = (x) => {
    const a = Math.abs(x);
    const soft = T * 0.7;
    const shown = a <= soft ? a : soft + (a - soft) * 0.55;
    return Math.sign(x) * Math.min(shown, card.offsetWidth * 0.6 || shown);
  };
  const pose = () => {
    const x = rubber(dx);
    const y = Math.max(-12, Math.min(12, dy * 0.12));
    const r = Math.max(-6, Math.min(6, (x / 100) * 2.5));
    return { x, y, r, css: "translate3d(" + x.toFixed(1) + "px," + y.toFixed(1) + "px,0) rotate(" + r.toFixed(2) + "deg)" };
  };
  const paint = () => {
    raf = 0;
    if (!swiping) return;
    card.style.transform = pose().css;
    if (!back) return;
    const big = dx > 0;
    back.textContent = big ? "大盛り ＋1" : "小盛り ＋1";
    back.style.justifyContent = big ? "flex-start" : "flex-end";
    // カード362（11/26 先生）：大盛りへは 暖色（だいだい→こえたら 赤だいだい）、小盛りへは 寒色（水色→こえたら 青）。色だけで なく 札の 字でも 分かる
    back.style.background = big ? (passed ? SWIPE_COLORS.large : SWIPE_COLORS.largeSoft) : (passed ? SWIPE_COLORS.small : SWIPE_COLORS.smallSoft);
    back.dataset.dir = big ? "large" : "small";
    back.classList.toggle("is-passed", passed);
  };
  const schedule = () => { if (!raf) raf = (window.requestAnimationFrame || ((fn) => setTimeout(fn, 16)))(paint); };
  // バネで もどす（行きすぎて 少し もどる）。終わったら 形を もとに
  const springBack = () => {
    const p = pose();
    const done = () => {
      card.style.transform = "";
      card.style.willChange = "";
      card.style.zIndex = "";
      card.classList.remove("is-card-swiping");
    };
    card.style.transition = "";
    try {
      const anim = card.animate([
        { transform: p.css },
        { transform: "translate3d(" + (-p.x * 0.08).toFixed(1) + "px,0,0) rotate(" + (-p.r * 0.3).toFixed(2) + "deg)", offset: 0.72 },
        { transform: "translate3d(0,0,0) rotate(0deg)" },
      ], { duration: 320, easing: "cubic-bezier(.2,.8,.2,1)" });
      card.style.transform = "";
      if (anim && "onfinish" in anim) anim.onfinish = done;
      else setTimeout(done, 340);
    } catch (err) { done(); }
    setTimeout(done, 360); // 動きが 使えない ブラウザでも もどす
  };
  const stopTracking = () => {
    tracking = false;
    swiping = false;
    passed = false;
    samples = [];
    if (back && back.parentNode) back.remove();
  };
  card.addEventListener("pointerdown", (e) => {
    button.photoSwiped = false; // 前のスワイプの印は ここで消す（次のタップを とりこぼさない）
    if (!isFinger(e)) return; // マウスでは スワイプしない（カード267）
    const b = e.target.closest && e.target.closest("button");
    if (b && b !== button) return; // 小盛り・大盛り・−・おいしそう などの ボタンは そのまま 押せる
    tracking = true;
    swiping = false;
    passed = false;
    startX = e.clientX;
    startY = e.clientY;
    dx = 0;
    dy = 0;
    samples = [{ t: now(), x: 0 }];
  });
  card.addEventListener("pointermove", (e) => {
    if (!tracking) return;
    dx = e.clientX - startX;
    dy = e.clientY - startY;
    const t = now();
    samples.push({ t, x: dx });
    while (samples.length > 2 && t - samples[0].t > 100) samples.shift(); // さいごの 0.1秒
    if (!swiping) {
      // カード362：はじめの 12px で 1回だけ 決める（横は 縦の 2倍より 大きい とき だけ。決まったら かえない）
      if (Math.hypot(dx, dy) < SWIPE_DECIDE_PX) return;
      if (Math.abs(dx) <= Math.abs(dy) * SWIPE_RATIO) { stopTracking(); return; } // たて・ななめ ＝ スクロール
      swiping = true;
      button.photoSwiped = true; // このあとの click で「普通」を入れない
      card.classList.add("is-card-swiping");
      card.style.transition = "none"; // 指に ついてくる
      card.style.willChange = "transform";
      card.style.zIndex = "1";
      showBack();
      try { card.setPointerCapture(e.pointerId); } catch (err) { /* そのまま */ }
    }
    const nowPassed = Math.abs(dx) >= T;
    if (nowPassed && !passed) playSound("tick"); // しきいを こえた しゅんかん：カチッ
    passed = nowPassed;
    schedule();
  });
  card.addEventListener("pointerup", () => {
    if (!tracking) return;
    // 指の 速さ（さいごの 0.1秒）
    const first = samples[0];
    const last = samples[samples.length - 1];
    const v = first && last && last.t > first.t ? (last.x - first.x) / (last.t - first.t) : 0;
    const dir = Math.sign(dx);
    let go = "";
    if (swiping) {
      const flick = Math.abs(v) >= FLICK && Math.sign(v) === dir && Math.abs(dx) >= 20; // さっと はらった
      const back2 = Math.abs(v) >= FLICK && Math.sign(v) === -dir; // 逆に はらって もどした ＝ やめる
      if ((Math.abs(dx) >= T && !back2) || flick) go = dir > 0 ? "large" : "small";
    }
    const was = swiping;
    stopTracking();
    if (raf && window.cancelAnimationFrame) window.cancelAnimationFrame(raf);
    raf = 0;
    if (was) springBack();
    if (!go) return;
    playSound("swipe", { dir: go }); // カード282：シュッ
    skipAddSound = true;
    addOne(item, go);
    skipAddSound = false;
    try { card.animate([{ boxShadow: "0 0 0 4px " + (go === "large" ? SWIPE_COLORS.large : SWIPE_COLORS.small) }, { boxShadow: "0 0 0 0 transparent" }], { duration: 600 }); } catch (err) { /* 光らせない（カード362：大盛り＝暖色・小盛り＝寒色で 光る） */ }
  });
  card.addEventListener("pointercancel", () => { const was = swiping; stopTracking(); if (was) springBack(); });
  // カード362：決まる 前に 画面が スクロールしたら 縦（この 指の あいだは 横に しない）
  window.addEventListener("scroll", () => { if (tracking && !swiping) stopTracking(); }, { capture: true, passive: true });
}

// はじめの1回だけのヒント
function photoSwipeHintOnce(item) {
  if (!canPickSize(item) || !OrderData.getSetting) return;
  if (sizeButtons !== "off") return; // 量のボタンが 見えているので 知らせない（カード232）
  if (!photoSwipeOn) {
    // スワイプを使わないとき（カード199）：長押しで 量を選べることを 1回だけ 知らせる
    if (OrderData.getSetting("longpress-hint") === "done") return;
    OrderData.setSetting("longpress-hint", "done");
    setTimeout(() => showToast("💡 写真を 長押しすると 大盛り・小盛りを 選べます"), TOAST_MS + 200);
    return;
  }
  if (!fingerNow()) return; // スワイプの 説明は 指・ペンのときだけ（カード267）
  if (OrderData.getSetting("photoswipe-hint") === "done") return;
  OrderData.setSetting("photoswipe-hint", "done");
  setTimeout(() => showToast("💡 カードを → 右にスワイプで大盛り、← 左で小盛り"), TOAST_MS + 200);
}

// ---- 【案】長押しで1つ入る（addMode が "hold" のとき）----
// 前提：このときは、長押しで個数を選ぶ窓（18番）は出さない（長押しが「1つ入れる」になるため）。
//       数をへらすのは、今までどおり「−」とカートの「−」「×」
if (addMode === "hold") document.documentElement.style.setProperty("--hold-ms", HOLD_MS / 1000 + "s");

function watchHoldToAdd(button, item) {
  const card = item.card;
  // 輪（案A）か、下からたまる色（案B）を、カードに1つ入れる（見た目は style.css）
  const mark = document.createElement("span");
  mark.className = holdLook === "fill" ? "hold-fill" : "hold-ring";
  mark.setAttribute("aria-hidden", "true");
  card.appendChild(mark);

  let timer = null;
  let heldTimer = null;
  let startX = 0;
  let startY = 0;
  const stop = () => {
    clearTimeout(timer);
    card.classList.remove("is-holding");
  };
  button.addEventListener("pointerdown", (e) => {
    if (button.disabled) return;
    startX = e.clientX;
    startY = e.clientY;
    card.classList.remove("is-held");
    card.classList.add("is-holding"); // 輪（色）が HOLD_MS かけていっぱいになる
    timer = setTimeout(() => {
      stop();
      addOne(item);
      // 「+1」を少しだけ出す
      card.classList.add("is-held");
      clearTimeout(heldTimer);
      heldTimer = setTimeout(() => card.classList.remove("is-held"), 700);
    }, HOLD_MS);
  });
  // 指を動かしたら（スクロール）・はなしたら・外に出たら、やめる
  button.addEventListener("pointermove", (e) => {
    if (Math.abs(e.clientX - startX) > 10 || Math.abs(e.clientY - startY) > 10) stop();
  });
  for (const type of ["pointerup", "pointerleave", "pointercancel"]) button.addEventListener(type, stop);
  // iPad で長押ししたときの「コピー」などのメニューを出さない
  button.addEventListener("contextmenu", (e) => e.preventDefault());
  // タップでは入らない。キーボード（Enter・スペース）で押したときだけは1つ入れる（長押しできないため）
  button.addEventListener("click", (e) => {
    if (e.detail === 0) addOne(item);
    else if (!card.classList.contains("is-held")) showToast("長押しすると " + item.name + " が入ります");
  });
}

// ---- 量のボタン（カード232・11/22 会議で決まった）----
// 写真ボタン（item-add）の すぐ下に div.size-buttons を入れ、量ごとの button.size-btn（id は size-〇〇-small など・data-size）
// 押すと その量で1つ入る（3個まで・売り切れの確かめは 写真を押したときと同じ addOne）
// 見た目は いちばん少しだけ（style.css の「量のボタン」）。きちんとした見た目は 🎨デザイン にお願い
const SIZE_BUTTON_STEPS = { "3": ["small", "normal", "large"], "2": ["small", "large"] };
function addSizeButtons(add, item) {
  const card = add.closest(".item");
  if (!card || card.querySelector(".size-buttons")) return;
  const box = document.createElement("div");
  box.className = "size-buttons";
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", item.name + "の量");
  for (const s of SIZE_BUTTON_STEPS[sizeButtons] || []) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "size-btn";
    b.id = "size-" + item.id + "-" + s;
    b.dataset.size = s;
    b.textContent = OrderData.SIZE_NAMES[s];
    b.setAttribute("aria-label", item.name + "を" + OrderData.SIZE_NAMES[s] + "で1つ入れる");
    b.addEventListener("click", () => addOne(item, s));
    box.appendChild(b);
  }
  add.after(box);
  card.classList.add("has-size-buttons");
}

// ボタンに動きを付ける
for (const item of items) {
  const add = document.getElementById("add-" + item.id);
  const minus = document.getElementById("minus-" + item.id);
  if (add && addMode === "hold") {
    watchHoldToAdd(add, item);
  } else if (add) {
    if (sizeButtons === "off" || !canPickSize(item)) watchLongPress(add, item); // 長押し＝量の窓（カード199）。量のボタンが あるときは 使わない（カード232）
    else addSizeButtons(add, item); // 品のカードに 量のボタン（カード232）
    watchCardSwipe(add, item); // 左右スワイプで 大盛り・小盛り（カード116 → 269：カード全体で）
    add.addEventListener("click", () => {
      // 長押しのあとに続けて来る「押した」は、1つ増やさない
      if (add.longPressed) {
        add.longPressed = false;
        return;
      }
      // スワイプのあとに続けて来る「押した」も、1つ増やさない（カード116）
      if (add.photoSwiped) {
        add.photoSwiped = false;
        return;
      }
      addOne(item);
      photoSwipeHintOnce(item);
    });
  }
  if (minus) {
    minus.addEventListener("click", () => {
      changeQty(item, -1);
    });
  }
}

// ---- 「先週の人気」を本当の注文から出す（カード79）----
// 先週（月〜金）の注文（取り消しをのぞく）を品ごとに数え、多い順の上位3つを popular-1〜3 に出す
// （名前・data-item・小さな写真は、その品のカードから写す）。開いた日から先週を決めるので、週が変わると自動で入れかわる
// 前提：「先週の注文」は、受け取る日（注文の date）が先週の月〜金のもの
// 前提：先週の注文が無いときは、HTML の見本のまま。3品に足りないときは、足りない分の順位を出さない
function lastWeekRange() {
  const now = new Date();
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7) - 7);
  const friday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 4);
  return [toKey(monday), toKey(friday)];
}

function showPopular() {
  const slots = [1, 2, 3].map((n) => document.getElementById("popular-" + n)).filter(Boolean);
  if (slots.length === 0) return; // 「先週の人気」が無いページ
  const [from, to] = lastWeekRange();
  const counts = {};
  for (const o of OrderData.getOrders()) {
    if (o.status === OrderData.STATUS.canceled || o.date < from || o.date > to) continue;
    for (const line of o.items) counts[line.id] = (counts[line.id] || 0) + line.qty;
  }
  // この画面にある品だけを、多い順に（同じ数なら メニューの順）
  let ranked = items
    .filter((item) => counts[item.id] > 0)
    .sort((a, b) => counts[b.id] - counts[a.id] || items.indexOf(a) - items.indexOf(b));
  // 先週の注文が無いときは、紙のメニューの人気 No.1〜3（メニュー表の popular・カード121）
  let fromPaper = false;
  if (ranked.length === 0) {
    ranked = items
      .filter((item) => menuById[item.id] && menuById[item.id].popular)
      .sort((a, b) => menuById[a.id].popular - menuById[b.id].popular);
    fromPaper = true;
    if (ranked.length === 0) return; // 人気の書いていない表 → 見本のまま
  }
  const title = document.getElementById("popular-title");
  if (title) title.textContent = fromPaper ? "人気（紙のメニュー）" : "先週の人気";
  slots.forEach((btn, i) => {
    const item = ranked[i];
    const li = btn.closest("li") || btn;
    li.hidden = !item;
    if (!item) return;
    btn.dataset.item = item.id;
    btn.dataset.count = counts[item.id] || 0; // 先週の数（見た目で使うとき用。紙の人気のときは 0）
    const name = btn.querySelector(".popular-name");
    if (name) name.textContent = item.name;
    const thumb = btn.querySelector(".popular-thumb");
    const photo = item.card.querySelector(".photo");
    if (thumb && photo) {
      thumb.className = "popular-thumb p-" + item.id;
      thumb.innerHTML = photo.innerHTML;
    }
    btn.setAttribute("aria-label", (fromPaper ? "人気 " : "先週の人気 ") + (i + 1) + "位 " + item.name + (fromPaper ? "" : "（" + counts[item.id] + "個）") + "を1つ入れる");
  });
}
showPopular();

// ---- 【案】⭐ 前回と同じ（カード242・?menu=easy のときだけ）----
// その人が いちばん最後に頼んだ注文（取り消しは のぞく）の 品を、「先週の人気」の すぐ上に ボタンで出す（品ごとに1つ・3つまで）
// 押すと その品が その量で 1つ入る（3個まで・売り切れの確かめは 写真を押したときと同じ）。ログインしていない・前の注文が無い人には 出さない
// 見た目は いちばん少しだけ（style.css の「前回と同じ」）→ 🎨デザイン にお願い
function showLastOrder() {
  if (menuLook !== "easy") return;
  const popular = document.getElementById("popular");
  const user = OrderData.getUser();
  if (!popular || !user || !OrderData.getOrdersByPerson) return;
  const mine = OrderData.getOrdersByPerson(user)
    .filter((o) => o.status !== OrderData.STATUS.canceled && o.items && o.items.length)
    .sort((a, b) => String(b.orderedAt || b.date).localeCompare(String(a.orderedAt || a.date)));
  if (mine.length === 0) return;
  const lines = [];
  for (const l of mine[0].items) {
    const item = items.find((it) => it.id === l.id);
    if (item && !lines.some((x) => x.item === item)) lines.push({ item, size: item.sized ? (item.normalOnly ? "normal" : l.size || "normal") : null });
  }
  if (lines.length === 0) return;
  const box = document.createElement("section");
  box.className = "last-order";
  box.id = "last-order";
  box.setAttribute("aria-labelledby", "last-order-title");
  const h = document.createElement("h2");
  h.className = "last-order-title";
  h.id = "last-order-title";
  h.textContent = "⭐ 前回と同じ";
  box.appendChild(h);
  lines.slice(0, 3).forEach(({ item, size }, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "last-order-item";
    b.id = "last-order-" + (i + 1);
    b.dataset.item = item.id;
    b.textContent = nameWithSize(item, size);
    b.setAttribute("aria-label", "前回と同じ " + nameWithSize(item, size) + " を1つ入れる");
    b.addEventListener("click", () => addOne(item, size));
    box.appendChild(b);
  });
  popular.before(box);
}
showLastOrder();

// 「先週の人気」（popular-1〜3）を押すと、その品（data-item）が1つカートに入る
for (const btn of document.querySelectorAll(".popular-item[data-item]")) {
  btn.addEventListener("click", () => {
    const item = items.find((it) => it.id === btn.dataset.item);
    if (item) addOne(item);
  });
}

// ---- 見出しでしぼりこむ・名前でさがす ----
// 見出し（tab-〇〇）を押すと、data-category が同じカードだけを出す
// 「すべて」（data-category="all"）は、この画面のお弁当のなかまを全部出す
// 検索欄に文字を入れると、名前にその文字が入っているものだけを出す（見出しと両方で しぼる）
const tabs = [...document.querySelectorAll("#category-tabs .tab")];
const searchInput = document.getElementById("search-input");
let currentCategory = "all";

// カタカナをひらがなにそろえる（「かれー」でも「カレー」が見つかるように）
function toHiragana(text) {
  return text.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

// 見出しと検索欄の両方に合うカードだけを出す
// 【案】?menu=easy のとき（カード242）：記号（A・AA など）でも さがせる。記号は ぴったり同じときだけ（「A」で AA は出さない）・全角や小文字でもよい
function codeWord(text) {
  return text.trim().replace(/[Ａ-Ｚａ-ｚ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).toUpperCase();
}
function applyFilter() {
  const word = searchInput ? toHiragana(searchInput.value.trim()) : "";
  const code = menuLook === "easy" && searchInput ? codeWord(searchInput.value) : "";
  for (const item of items) {
    const okCategory = currentCategory === "all" || item.card.dataset.category === currentCategory;
    const okWord = word === "" || toHiragana(item.name).includes(word) || (code !== "" && (item.card.dataset.code || "").toUpperCase() === code);
    item.card.hidden = !(okCategory && okWord);
  }
}

if (searchInput) searchInput.addEventListener("input", applyFilter);

function filterBy(category) {
  currentCategory = category;
  applyFilter();
  sortByLikes(); // 見出しを 切りかえたとき ♥ の 並びに（カード252）
  // 押した見出しだけを「選ばれた」色にする
  for (const tab of tabs) {
    const active = tab.dataset.category === category;
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-pressed", active ? "true" : "false");
    // パンくずの最後を、押した見出しの名前にする
    const crumb = document.getElementById("crumb-current");
    if (active && crumb) crumb.textContent = tab.firstChild ? tab.firstChild.textContent : tab.textContent; // なかまの数（tab-count・241番）は入れない
  }
}

// なかまを切りかえたら、品の一覧の いちばん上へ（カード204・11/19 夜「下までスクロールしてから 丼を押すと 途中が出る」）
// ・一覧の上が もう見えているときは 動かさない
// ・上に くっついている見出し（sticky のなかま・日付など）に かくれないよう、その高さだけ あけて止める（scroll-margin-top）
// ・前提：本物（SharePoint）では 画面ぜんたいでなく 中の箱が スクロールするので、window ではなく scrollIntoView を使う
function scrollToMenuTop() {
  const menu = document.getElementById("menu-list");
  if (!menu) return;
  let cover = 0; // 上に くっついている物の 下のはし
  const tabsBox = document.getElementById("category-tabs");
  for (const el of [tabsBox, tabsBox && tabsBox.parentElement]) {
    if (!el) continue;
    const pos = getComputedStyle(el).position;
    if (pos === "sticky" || pos === "fixed") cover = Math.max(cover, el.getBoundingClientRect().bottom);
  }
  const top = menu.getBoundingClientRect().top;
  if (top >= cover && top < window.innerHeight) return; // もう見えている
  menu.style.scrollMarginTop = Math.round(cover) + 8 + "px";
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  menu.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
}

for (const tab of tabs) {
  tab.addEventListener("click", () => {
    filterBy(tab.dataset.category);
    scrollToMenuTop();
  });
}

if (tabs.length > 0) filterBy("all"); // 見出しが無いページでは、何もしない
// ---- 予約する日を選ぶ ----
const WEEK = ["日", "月", "火", "水", "木", "金", "土"];
let selectedDate = null; // 選んでいる日（"2026-11-17" の形）

// 日付を "2026-11-17" の形にする
function toKey(d) {
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return d.getFullYear() + "-" + mm + "-" + dd;
}

// "2026-11-17" を "11月17日" にする
function toJapanese(key) {
  const [, m, d] = key.split("-").map(Number);
  return m + "月" + d + "日";
}

// 今が、その時刻（"10:30" の形）を過ぎているか
function isPastTime(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes() >= h * 60 + m;
}

// 🧪 練習モード（カード351）：事務室が オンに している あいだは、しめ切り・受付の 時刻で 止めない（いつでも 今日の分を 練習の注文に できる）
function isPracticeMode() {
  return !!(OrderData.getPractice && OrderData.getPractice());
}

// 今が、当日分のしめ切りを過ぎているか（練習モードの あいだは 過ぎていない）
function isPastDeadline() {
  return !isPracticeMode() && isPastTime(ORDER_DEADLINE);
}

// 今が、当日分の受け付けの前（8:00 より前）か（練習モードの あいだは 前でない）
function isBeforeOpen() {
  return !isPracticeMode() && !isPastTime(ORDER_OPEN);
}

// その注文を、注文した人が取り消せるか（カード70）
// ・明日から先の分 … 取り消せる
// ・今日の分 … 取り消しのしめ切り（CANCEL_DEADLINE）まで
// ・前提：きのうまでの分 … 取り消せない（もう過ぎた日のため）
// カード382（11/27 16:3x 先生と 生徒の 決定）：🧪 練習中に 入った 注文（isPracticeOrder）は、今日の 分なら 時刻に 関係なく 取り消せる
function canCancel(order) {
  const todayKey = toKey(new Date());
  if (order.date > todayKey) return true;
  if (order.date < todayKey) return false;
  if (OrderData.isPracticeOrder && OrderData.isPracticeOrder(order)) return true;
  return !isPastTime(CANCEL_DEADLINE);
}

// その日に予約できないわけ（できるときは ""）
function whyClosed(key, dayOfWeek, isToday) {
  // 行事の日：ここの EVENT_DAYS と、事務室の画面で入れた行事の日（data.js・カード80）
  if (EVENT_DAYS.includes(key) || key in OrderData.getEvents()) return "行事";
  if (HOLIDAYS.includes(key)) return "休み";
  if (dayOfWeek === 0 || dayOfWeek === 6) return WEEK[dayOfWeek]; // 土日
  if (isToday && isPastDeadline()) return "しめ切り";
  if (isToday && isBeforeOpen()) return ORDER_OPEN.replace(/^0/, "") + "から"; // 例「8:00から」
  return "";
}

// 選べない日を押したときのお知らせ（例：「11/19 は行事のため注文できません」）
function closedMessage(d, why) {
  const md = d.getMonth() + 1 + "/" + d.getDate();
  if (why === "行事") return md + " は行事のため注文できません";
  if (why === "休み") return md + " は休みの日のため注文できません";
  if (why === "しめ切り") return "今日の分は " + ORDER_DEADLINE + " でしめ切りました";
  if (why.endsWith("から")) return "今日の分は " + ORDER_OPEN.replace(/^0/, "") + " から注文できます";
  return md + " は" + why + "曜日なので注文できません"; // 土・日
}

// 今日から RESERVE_DAYS 日分（1週間）の日付ボタンを作る
function makeDates() {
  const list = document.getElementById("date-list");
  list.innerHTML = "";
  const today = new Date();
  for (let i = 0; i < RESERVE_DAYS; i++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
    const key = toKey(d);
    const dow = d.getDay();
    const closed = whyClosed(key, dow, i === 0);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "date-" + i;
    btn.className = "date";
    btn.dataset.date = key;
    btn.setAttribute("aria-pressed", "false");
    if (dow === 6) btn.classList.add("is-sat");
    if (dow === 0) btn.classList.add("is-sun");
    if (closed) {
      // 灰色で選べない日。押したときに「なぜ選べないか」を出したいので disabled にはせず、
      // aria-disabled（読み上げで「使用不可」）と is-event（灰色）にする
      btn.setAttribute("aria-disabled", "true");
      btn.classList.add("is-event");
    }
    btn.innerHTML =
      '<span class="date-md">' + (d.getMonth() + 1) + "/" + d.getDate() + "</span>" +
      '<span class="date-sub">' + (closed || WEEK[dow]) + "</span>";
    btn.addEventListener("click", () => {
      if (closed) showToast(closedMessage(d, closed));
      else {
        selectDate(key);
        closeTopPanels(); // 日付を選んだら 窓を閉じる（カード250）
      }
    });
    list.appendChild(btn);
  }
  // はじめは、予約できるいちばん近い日を選んでおく（作りなおすときは、選んでいた日がまだ選べるなら そのまま）
  const keep = selectedDate && list.querySelector('.date[data-date="' + selectedDate + '"]:not([aria-disabled="true"])');
  const first = keep || list.querySelector('.date:not([aria-disabled="true"])');
  selectDate(first ? first.dataset.date : toKey(new Date())); // カード305：今日が 注文できなくても 今日のまま（わけは closedWhy）
}

// 画面を開いたまま 8:00 や しめ切りの時刻・日づけを またいだら、出しなおす（30秒ごとに見る）
// カード305：日付ボタンの 無い画面も（「ただいま注文できません」の帯・注文ボタンを かえる）
{
  let todayState = null;
  setInterval(() => {
    const now = new Date();
    const state = toKey(now) + whyClosed(toKey(now), now.getDay(), true);
    if (todayState !== null && state !== todayState) {
      if (document.getElementById("date-list")) makeDates();
      else refreshStock();
    }
    todayState = state;
  }, 30000);
}

// 日を選ぶ
function selectDate(key) {
  selectedDate = key;
  for (const btn of document.querySelectorAll("#date-list .date")) {
    const on = btn.dataset.date === key;
    btn.classList.toggle("is-selected", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
  }
  showDateChip(key);
  refreshStock(); // 日によって、あと何個・売り切れ が変わる
}

// いちばん上の帯の「📅 11/24（火）の分」（カード250）。選んだ日を 小さく出す
function showDateChip(key) {
  const label = document.getElementById("date-chip-label");
  if (!label) return;
  if (!key) {
    label.textContent = "注文できる日がありません";
    return;
  }
  const [y, m, d] = key.split("-").map(Number);
  const dow = WEEK[new Date(y, m - 1, d).getDay()];
  label.textContent = (key === toKey(new Date()) ? "今日 " : "") + m + "/" + d + "（" + dow + "）の分";
}

// いちばん上の帯の 📅・🔍・⚙️（カード250）：押すと その窓が開き、ほかは閉じる。もう一度押す・Esc・帯の外を押すと閉じる
// ・さがす欄は、文字が入っている間は 開いたまま（しぼりこみが見えなくならないように）
// カード305：注文は 今日の分だけ なので、📅 は 日付を選ぶ窓を 開かない（押すと「今日の分だけ」と出す）
const TOP_PANELS = [["search-toggle", "search-box"], ["dev-toggle", "dev-panel"]];
(() => {
  const chip = document.getElementById("date-chip");
  if (!chip) return;
  chip.removeAttribute("aria-expanded");
  chip.removeAttribute("aria-controls");
  chip.addEventListener("click", () => {
    closeTopPanels();
    showToast("注文は 今日の分だけです（" + ORDER_OPEN.replace(/^0/, "") + "〜" + ORDER_DEADLINE + "）");
  });
})();
function closeTopPanels(except) {
  for (const [b, p] of TOP_PANELS) {
    if (p === except) continue;
    const btn = document.getElementById(b);
    const panel = document.getElementById(p);
    if (!btn || !panel) continue;
    const input = document.getElementById("search-input");
    if (p === "search-box" && input && input.value) continue;
    panel.hidden = true;
    btn.setAttribute("aria-expanded", "false");
  }
}
(() => {
  const bar = document.getElementById("tabbar");
  if (!bar || !document.getElementById("date-chip")) return; // 上の帯の無い画面（2分割など）
  for (const [b, p] of TOP_PANELS) {
    const btn = document.getElementById(b);
    const panel = document.getElementById(p);
    if (!btn || !panel) continue;
    btn.addEventListener("click", () => {
      const open = panel.hidden;
      closeTopPanels(p);
      panel.hidden = !open;
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      if (open && p === "search-box") {
        const input = document.getElementById("search-input");
        if (input) input.focus();
      }
    });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeTopPanels();
  });
  document.addEventListener("click", (e) => {
    const path = e.composedPath ? e.composedPath() : [];
    if (!path.includes(bar)) closeTopPanels();
  });
})();

// ---- 注文する ----
// 注文の読み書きは data.js（OrderData）にまとめてある。ここでは頼むだけ

// お知らせの場所（order-message）があればそこに、無ければ toast に出す
// ※ order-message が画面に見えていないとき（カートの「注文へ」から注文したときなど）は、toast にも出す
// カード283（11/23 21:5x 先生「長押ししても カートに入るだけ」）：order-message は ページの いちばん下（部品の中では 3000px 下）で、
// toast も 部品の中では 長い ページの 下に 出るので、注文が 止まった わけが 見えなかった → カートの いちばん上の 帯（cart-alert）にも 出す
// （カートは いつも 見える所：iPad 縦・iPhone は 下の帯、iPad 横・PC は 右の欄）。止まった わけは Console にも
let lastMessage = "";
function showMessage(text) {
  lastMessage = text;
  const box = document.getElementById("order-message");
  if (box) {
    box.textContent = text;
    delete box.dataset.result; // 「注文済み」「まだ注文できていません」の印は、そのときだけ付ける
  }
  if (!box || !isOnScreen(box.closest("section") || box)) showToast(text);
  showCartAlert(text);
  if (!/^✅/.test(text)) { try { console.info("【お弁当】注文の お知らせ：" + text); } catch (e) { /* そのまま */ } }
}
// カートの いちばん上の 帯（カード283）：✅ は 6秒・ほかは 12秒 出す（次の お知らせで 入れかわる）
let cartAlertTimer = 0;
function showCartAlert(text) {
  const cart = document.getElementById("order-total");
  if (!cart) return;
  let bar = document.getElementById("cart-alert");
  if (!bar) {
    bar = document.createElement("p");
    bar.id = "cart-alert";
    bar.className = "cart-alert";
    bar.setAttribute("role", "alert");
    cart.insertBefore(bar, cart.firstChild);
  }
  bar.textContent = text;
  bar.dataset.result = /^✅/.test(text) ? "done" : "failed";
  bar.hidden = false;
  clearTimeout(cartAlertTimer);
  cartAlertTimer = setTimeout(() => { bar.hidden = true; }, /^✅/.test(text) ? 6000 : 12000);
}

// ---- 注文できなかった わけを かならず見せる（カード290・11/24 10:4x 先生「時間外の発注は 注文が入らなかったのに 知らされていない。不誠実。なぜ注文できなかったかが 必ず出ないといけない」）----
// ② 送ったあとに 取り消された・入らなかった お知らせ（本物の部品：spData の onNotice → BentoScreen.onNotice）は 自動で 消さない。
//    カートの いちばん上（いつも 見える所・カードを 閉じても のこる）に ✕ つきの 帯（cart-sticky）を 足し、✕ を 押すまで のこす
function showStickyAlert(text) {
  const cart = document.getElementById("order-total");
  if (!cart) { showToast(text); return; }
  let box = document.getElementById("cart-sticky");
  if (!box) {
    box = document.createElement("div");
    box.id = "cart-sticky";
    box.className = "cart-sticky";
    box.setAttribute("role", "alert");
    cart.insertBefore(box, cart.firstChild);
  }
  // 同じ 文が もう 出ていれば 足さない（読みなおしで 何回も 来る）
  if ([...box.querySelectorAll(".cart-sticky-text")].some((el) => el.textContent === text)) return;
  const row = document.createElement("p");
  row.className = "cart-alert cart-sticky-row";
  row.dataset.result = "failed";
  const t = document.createElement("span");
  t.className = "cart-sticky-text";
  t.textContent = text;
  const close = document.createElement("button");
  close.type = "button";
  close.className = "cart-sticky-close";
  close.setAttribute("aria-label", "この お知らせを 消す");
  close.textContent = "✕";
  close.addEventListener("click", (e) => {
    e.stopPropagation();
    row.remove();
    box.hidden = box.childElementCount === 0;
  });
  row.append(t, " ", close);
  box.appendChild(row);
  box.hidden = false;
  try { console.info("【お弁当】注文の お知らせ（✕ まで のこす）：" + text); } catch (e) { /* そのまま */ }
}
if (typeof BentoScreen !== "undefined" && BentoScreen) {
  BentoScreen.onNotice = (text, result) => {
    if (result === "failed") showStickyAlert(text);
    else showCartAlert(text);
    // カード363：あとから 取り消された（売り切れ・同時で 負けた など）→ 引換券を 閉じ、カートを もどし、下の showHistory で 画面いっぱいの 赤い 窓（cancel-dialog）
    //            送れなかった（注文が できていない）→ 画面いっぱいの 赤い 窓（order-fail-dialog）
    if (result === "failed" && /この注文は 取り消しました/.test(String(text || ""))) {
      const pk = document.getElementById("pickup-dialog");
      if (pk && pk.open) pk.close();
      restoreLastCart();
    } else if (result === "failed" && isOrderFailNotice(text)) openFailWindow(text);
    if (typeof showHistory === "function") showHistory(); // 「注文したもの」の その行にも わけを 出しなおす
  };
}

// ① 注文する前に、今 カートの中身が 注文できない わけ を「長押しで注文」の 上（cart-why）に 出す
//    カートが からのとき・注文できるときは かくす。日付を かえたとき・カートが かわったとき・30秒ごと（時刻が 締め切りを すぎる）に 出しなおす
// カード305：注文は 今日の分だけ なので「あしたなら」は 出さない（わけ だけ）
function orderWhyNow() {
  const date = targetDate();
  const md = Number(date.slice(5, 7)) + "/" + Number(date.slice(8, 10));
  if (closedWhy(date)) return "⛔ " + closedWhy(date);
  const picked = items.filter((item) => qtyOf(item) > 0);
  const overCap = picked.find((item) => qtyOf(item) > capOf(item));
  if (overCap) return "⛔ 1日に ぜんぶの品で " + MAX_PER_ITEM + "個までです（" + md + " は あと" + Math.max(0, MAX_PER_ITEM - myOrderedCount(overCap, date)) + "個）";
  const over = picked.find((item) => qtyOf(item) > leftOf(item, true));
  if (over) return "⛔ " + md + " は " + leftText(over, date); // カード307：まとめの上限も
  return "";
}
function updateCartWhy() {
  const cart = document.getElementById("order-total");
  const confirmBox = document.getElementById("cart-confirm");
  if (!cart) return;
  let text = "";
  let hasItems = false;
  try { hasItems = countCart().count > 0; text = hasItems ? orderWhyNow() : ""; } catch (e) { text = ""; } // まだ 用意が できていない（はじめに 1回）
  // カード305 ④：「授業中は 注文しないでね」（止めはしない）。カートに 入れたら「長押しで注文」の すぐ上に 出す
  let note = document.getElementById("cart-note");
  if (!note && hasItems) {
    note = document.createElement("p");
    note.id = "cart-note";
    note.className = "cart-note";
    note.textContent = ORDER_NOTE;
    if (confirmBox && confirmBox.parentNode === cart) cart.insertBefore(note, confirmBox);
    else cart.appendChild(note);
  }
  if (note) note.hidden = !hasItems;
  let p = document.getElementById("cart-why");
  if (!p) {
    if (!text) return;
    p = document.createElement("p");
    p.id = "cart-why";
    p.className = "cart-alert cart-why";
    p.setAttribute("role", "status");
    if (confirmBox && confirmBox.parentNode === cart) cart.insertBefore(p, confirmBox);
    else cart.appendChild(p);
  }
  p.textContent = text;
  p.dataset.result = /^⛔/.test(text) ? "failed" : "done";
  p.hidden = !text;
}
setInterval(updateCartWhy, 30000);

// その部品が、いま画面の中に見えているか
function isOnScreen(el) {
  const r = el.getBoundingClientRect();
  return r.bottom > 0 && r.top < window.innerHeight;
}

// カートの「注文へ」（cart-go）：下の注文の場所へ飛ばずに、すぐ確認の窓を出す（カード76）
// 確認の窓が無いページでは、今までどおり下の注文の場所へ飛ぶ
// （カード102：CONFIRM_MODE が "hold" のときは、長押しで注文する。下の attachOrderButton）
const cartGo = document.getElementById("cart-go");
// カード113：カートのバーで確定する所（cart-confirm）がある画面で、"hold"・"slide" のときは「注文へ」をなくす
const cartConfirm = document.getElementById("cart-confirm");
const useCartConfirm = !!cartConfirm && confirmMode !== "dialog";
if (cartGo && useCartConfirm) cartGo.hidden = true;
else if (cartGo) attachOrderButton(cartGo, undefined, true);

// ---- カートのバーで確定（カード113）----
// 「注文へ」をなくし、カートのバー（縦）・カートの欄（横）の中で そのまま注文する。確かめるのは バーの上の一覧（cart-list）
//   "hold"  … cart-hold を ORDER_HOLD_MS（0.8秒）押し続けて 輪が回りきったら注文（押している間 is-holding・できたら is-done）
//   "slide" … cart-slide の つまみを 右のはしまで すべらせて はなすと注文（--slide-x・とちゅうで はなすと すっと もどる is-returning）
// カートが からのときは 確定の所を かくす。注文できない日（止めている日など・63番）は「注文できません」のお知らせ
// 前提：タップだけ（hold）・少しだけ（slide）のときは 注文しない／キーボードでは Enter で前の確認の窓
function updateCartConfirm() {
  const box = document.getElementById("cart-confirm");
  if (!box || confirmMode === "dialog") return;
  const has = countCart().count > 0;
  box.hidden = !has;
  updateCartWhy(); // カード290
  const hold = document.getElementById("cart-hold");
  const slide = document.getElementById("cart-slide");
  if (hold) hold.hidden = confirmMode !== "hold";
  if (slide) slide.hidden = confirmMode !== "slide";
}

// 確かめて すぐ注文する（確認の窓は出さない）。できたら true
function orderNow() {
  const check = checkOrder();
  if (!check) return false;
  const before = OrderData.getOrders().length;
  saveOrder();
  return OrderData.getOrders().length > before;
}

if (useCartConfirm) {
  const hold = document.getElementById("cart-hold");
  if (hold) {
    hold.style.setProperty("--confirm-hold-ms", ORDER_HOLD_MS / 1000 + "s");
    // カード281：長押しは watchHoldPress（指は touch の できごとで はかる・iOS の pointercancel で 止まらない）
    watchHoldPress(hold, ORDER_HOLD_MS, () => {
      if (orderNow()) {
        hold.classList.add("is-done");
        setTimeout(() => hold.classList.remove("is-done"), 900);
      }
    }, (e) => {
      if (e && e.detail === 0) { placeOrder(); return; } // キーボード：前の確認の窓
      showToast("長押しで注文します（輪が まわりきるまで 押してね）");
    });
  }

  const slide = document.getElementById("cart-slide");
  if (slide) {
    const knob = slide.querySelector(".confirm-slide-knob");
    let startX = null;
    let x = 0;
    const max = () => Math.max(0, slide.clientWidth - (knob ? knob.offsetWidth : 56) - 8);
    const setX = (v) => {
      x = Math.max(0, Math.min(max(), v));
      slide.style.setProperty("--slide-x", x + "px");
      slide.setAttribute("aria-valuenow", String(Math.round((x / (max() || 1)) * 100)));
    };
    const back = () => {
      slide.classList.remove("is-sliding");
      slide.classList.add("is-returning");
      setX(0);
      setTimeout(() => slide.classList.remove("is-returning"), 300);
    };
    slide.style.touchAction = "none"; // みぞの上では、ブラウザのスクロールにしない
    slide.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      startX = e.clientX - x;
      slide.classList.remove("is-returning");
      slide.classList.add("is-sliding");
      try { slide.setPointerCapture(e.pointerId); } catch (err) { /* そのまま */ }
    });
    slide.addEventListener("pointermove", (e) => {
      if (startX === null) return;
      setX(e.clientX - startX);
    });
    const end = () => {
      if (startX === null) return;
      startX = null;
      // 右のはし（90% より先）まで すべらせたら 注文
      if (x >= max() * 0.9) {
        slide.classList.remove("is-sliding");
        orderNow();
        setTimeout(back, 250);
      } else {
        back();
      }
    };
    slide.addEventListener("pointerup", end);
    slide.addEventListener("pointercancel", () => { startX = null; back(); });
    slide.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); placeOrder(); } // キーボード：前の確認の窓
    });
  }
}

// ---- 「注文する」は長押しで確定（カード102）----
// CONFIRM_MODE（?confirm=）が "hold" のとき：ボタンを ORDER_HOLD_MS（0.8秒）押し続けて、輪が回りきったら すぐ注文（確認の窓は出さない）
//   とちゅうで はなす・指を動かす と注文しない。タップだけなら「長押しで注文します」とお知らせ
//   前提：キーボード（Enter・スペース）では長押しできないので、そのときだけ 前の確認の窓を出す
//   前提：2分割の「お弁当を注文へ」「パンを注文へ」も 同じ長押しにする（確認の窓を使わないため）
//   輪は ボタンの中の order-hold-ring（48番の hold-ring と同じ考え。今は JavaScript で最小限の見た目。きちんとした見た目は 🎨デザイン にお願い）
// "dialog" のとき：前と同じ（押すと確認の窓）
function attachOrderButton(btn, shop, isLink) {
  if (confirmMode !== "hold") {
    btn.addEventListener("click", (e) => {
      if (isLink && !document.getElementById("confirm-dialog")) return; // 窓が無いページは、下の注文の場所へ飛ぶ
      e.preventDefault();
      placeOrder(shop);
    });
    return;
  }
  btn.setAttribute("title", "長押しで注文します");
  btn.dataset.hold = "order";
  if (getComputedStyle(btn).position === "static") btn.style.position = "relative";
  btn.style.webkitUserSelect = "none";
  btn.style.userSelect = "none";
  btn.style.webkitTouchCallout = "none";
  // 回る輪（はじめは見えない）
  const ring = document.createElement("span");
  ring.className = "order-hold-ring";
  ring.setAttribute("aria-hidden", "true");
  ring.style.cssText =
    "position:absolute;right:10px;top:50%;width:30px;height:30px;margin-top:-15px;border-radius:50%;pointer-events:none;opacity:0;" +
    "-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 6px),#000 calc(100% - 5px));" +
    "mask:radial-gradient(farthest-side,transparent calc(100% - 6px),#000 calc(100% - 5px));";
  btn.appendChild(ring);

  let start = 0;
  let frame = 0;   // 輪を描くための（見た目だけ）
  let timer = 0;   // 回りきった時（ORDER_HOLD_MS）に注文するための
  let holding = false;
  let startX = 0;
  let startY = 0;
  let done = false; // 長押しで注文したあとの click を、お知らせにしないため
  const draw = (p) => {
    ring.style.opacity = p > 0 ? "1" : "0";
    ring.style.background = "conic-gradient(currentColor " + p * 100 + "%, rgba(255,255,255,.45) 0)";
  };
  const stop = () => {
    holding = false;
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    btn.classList.remove("is-holding");
    draw(0);
  };
  const tick = (now) => {
    if (!holding) return;
    draw(Math.min(1, (now - start) / ORDER_HOLD_MS));
    frame = requestAnimationFrame(tick);
  };
  // 回りきった → 注文する（時間は setTimeout で決める。輪の絵が止まっていても 時間どおりに動く）
  const complete = () => {
    stop();
    done = true;
    btn.classList.add("is-held");
    setTimeout(() => btn.classList.remove("is-held"), 700);
    const check = checkOrder(shop);
    if (check) saveOrder(shop);
  };
  btn.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (btn.disabled || btn.getAttribute("aria-disabled") === "true") return;
    done = false;
    holding = true;
    startX = e.clientX;
    startY = e.clientY;
    start = performance.now();
    btn.classList.add("is-holding");
    frame = requestAnimationFrame(tick);
    timer = setTimeout(complete, ORDER_HOLD_MS);
  });
  btn.addEventListener("pointermove", (e) => {
    if (holding && (Math.abs(e.clientX - startX) > 12 || Math.abs(e.clientY - startY) > 12)) stop();
  });
  for (const type of ["pointerup", "pointerleave", "pointercancel"]) btn.addEventListener(type, () => { if (holding) stop(); });
  btn.addEventListener("contextmenu", (e) => e.preventDefault());
  btn.addEventListener("click", (e) => {
    e.preventDefault(); // 「注文へ」のリンクで 下へ飛ばない
    if (done) {
      done = false;
      return;
    }
    if (e.detail === 0) {
      // キーボードで押したとき：前の確認の窓
      placeOrder(shop);
      return;
    }
    showToast("長押しで注文します（輪が まわりきるまで 押してね）");
  });
}

// ---- 「ただいま注文できません」（カード63）----
// 事務室・弁当屋さんが その日の受け付けを止めている日（data.js の getClosed）と、今日の分のしめ切りのあとは、
// 上の帯（order-closed）を出して、わけ（order-closed-why）を書き、「注文する」（order-submit・2分割の「〇〇を注文へ」）を押せなくする。
// 「注文へ」（cart-go）には aria-disabled="true"（押すと わけを出す）。見た目は 71番
// カード327（11/25 役の通し「しめ切りの あとも カートに 入れられ、長押しで やっと 止まる」）：
// カートに 入れられない わけ（入れられるときは ""）。しめ切りの あと・行事・休み・止めた日 は 入れない。受付の 前（8:00 より前）は 入れておける
function cartClosedWhy() {
  const date = targetDate();
  const why = closedWhy(date);
  if (!why || (isBeforeOpen() && !isPastDeadline() && /から 注文できます$/.test(why))) return "";
  return why;
}

// その日（いま注文しようとしている日）が注文できないわけ（できるときは ""）
// カード305：注文は 今日の分だけ。行事・休みの日・受付の時間（8:00〜10:45・時刻は 今のまま）の外 も ここで わけを出す
function closedWhy(date) {
  if (!date) return "";
  const closed = OrderData.getClosed ? OrderData.getClosed(date) : null;
  const now = new Date();
  const today = toKey(now);
  if (date !== today) return "注文は 今日の分だけです";
  if (isPracticeMode()) return ""; // 🧪 練習モード（カード351）：土日・行事・止めた日 でも 今日の分を 練習できる
  const day = whyClosed(today, now.getDay(), false); // 行事・休み・土日（時刻は 下で見る）
  if (day) return "今日は 注文できません（" + (day === "行事" ? "行事の日" : day === "休み" ? "休みの日" : day + "曜日") + "）";
  if (closed) return "今日の注文は止まっています";
  if (isPastDeadline()) return "今日の分は " + ORDER_DEADLINE + " で 締め切りました";
  if (isBeforeOpen()) return "今日の分は " + ORDER_OPEN.replace(/^0/, "") + " から 注文できます";
  return "";
}

// 🧪 練習中の 帯（カード351）：いちばん上に「🧪 練習中（本物の注文ではありません）」（practice-band）。オフのときは かくす
function showPracticeBand() {
  const on = isPracticeMode();
  let band = document.getElementById("practice-band");
  if (!band && !on) return;
  if (!band) {
    band = document.createElement("p");
    band.id = "practice-band";
    band.className = "practice-band";
    band.setAttribute("role", "status");
    band.textContent = "🧪 練習中（時間の 制限なし・注文は ほんとうに 入ります。あとで 事務室が 取り消します）"; // カード363
    const anchor = document.getElementById("order-closed");
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(band, anchor);
  }
  band.hidden = !on;
}

function updateClosed() {
  showPracticeBand();
  const why = closedWhy(targetDate());
  const band = document.getElementById("order-closed");
  if (band) {
    band.hidden = !why;
    const whyEl = document.getElementById("order-closed-why");
    if (whyEl && why) whyEl.textContent = why;
  }
  for (const id of ["order-submit", "cart-bento-go", "cart-pan-go"]) {
    const btn = document.getElementById(id);
    if (btn) btn.disabled = !!why;
  }
  if (cartGo) {
    if (why) cartGo.setAttribute("aria-disabled", "true");
    else cartGo.removeAttribute("aria-disabled");
  }
  updateCartWhy(); // カード290：日を かえたとき・止められたとき も
}

// 「注文へ」が押せないときに押したら、わけを出す（aria-disabled のリンクは押せてしまうため）
if (cartGo) {
  cartGo.addEventListener("click", (e) => {
    if (cartGo.getAttribute("aria-disabled") !== "true") return;
    e.preventDefault();
    e.stopImmediatePropagation();
    closedSay("⛔ ただいま注文できません（" + closedWhy(targetDate()) + "）");
  }, true);
}

// お店の名前（注文は、届け先のお店ごとに別々に保存する）
const SHOP_NAMES = { bento: "お弁当", pan: "パン" };

// 日付ボタンが無いページでは、予約できるいちばん近い日にする
// カード305：注文は 今日の分だけ なので、いつも 今日（注文できないときは closedWhy が わけを出す）
function firstOpenDate() {
  return toKey(new Date());
}

// 「注文する」を押したとき。すぐ保存せず、確認の窓（confirm-dialog）に中身を出す
// 窓が無いページでは、そのまま保存する
// shop を入れると、そのお店の品だけ（2分割の「お弁当を注文へ」など）
function placeOrder(shop) {
  const check = checkOrder(shop);
  if (!check) return;
  if (confirmDialog) openConfirm(shop, check.picked, check.date);
  else saveOrder(shop);
}

// 注文できるかを確かめる。できるときは { picked, date }、できないときはわけを出して null

function checkOrder(shop) {
  // カード369（11/27 役の通し A2）：押す すこし前（20秒の うち）に 売り切れで カートが へらされていたら、注文しないで 画面いっぱいの 赤い 窓
  // （同時に だれかが 先に 頼んだ など。カートが 押す前と ちがうので、そのまま 注文しない。もう一度 押せば のこりを 注文できる）
  if (lastCut && !lastCut.shown && Date.now() - lastCut.at < 20000) {
    lastCut.shown = true;
    openFailWindow(lastCut.notes.map((t) => t.replace(/^⛔\s*/, "")).join("／"), "カートから へらしました。中を たしかめて、もう一度 注文してね");
    return null;
  }
  // 何も選んでいないとき
  const picked = items.filter((item) => qtyOf(item) > 0 && (!shop || item.shop === shop));
  if (picked.length === 0) {
    showMessage("写真を押して、食べたいものを選んでね");
    return null;
  }
  // ログインしていないとき（カード202・11/19 夜 決定⑤）：注文しないで ログインの画面へ（カートは のこる）
  // 前提：本物（Teams・SharePoint）では いつもログインしているので、ここには来ない（部品の getUser は いつも名前を返す）
  if (!OrderData.getUser()) {
    showMessage("🔑 ログインしてね");
    // ログインのあと この画面へ もどる（カード225 ⑲）
    // カード253：ログインの画面（別のページ）へは 行かない（本物の部品では いつも ログインしている）
    return null;
  }
  // 来なかった回数が多くて、この人の注文が止まっているとき（カード97）
  if (OrderData.isPersonStopped && OrderData.isPersonStopped(OrderData.getUser())) {
    showMessage(STOPPED_MESSAGE);
    showStopped();
    return null;
  }
  // カード305：注文は いつも 今日の分（夜中に 開いたままでも、押した日の 今日）
  const hasDatePicker = !!document.getElementById("date-list");
  const date = toKey(new Date());
  if (hasDatePicker && selectedDate !== date) makeDates();
  // 今日は 注文できないとき：行事・休みの日・止めた日・受付の時間（8:00〜10:45）の外（カード63・80・305）
  if (closedWhy(date)) {
    showMessage("⛔ ただいま注文できません（" + closedWhy(date) + "）");
    updateClosed();
    return null;
  }

  // 「1日3個まで」をこえていないか（カード150：日付を変えたときや、ほかの画面で先に注文したとき）
  const overCap = picked.find((item) => qtyOf(item) > capOf(item));
  if (overCap) {
    showMessage("1日に ぜんぶの品で " + MAX_PER_ITEM + "個までです（" + toJapanese(date) + "は あと" + Math.max(0, MAX_PER_ITEM - myOrderedCount(overCap, date)) + "個）");
    return null;
  }
  // 1日に作れる数をこえていないか（ほかの画面で先に注文されたときなど）
  const over = picked.find((item) => qtyOf(item) > leftOf(item, true));
  if (over) {
    const msg = toJapanese(date) + "は " + leftText(over, date);
    showMessage(msg); // カード307：まとめの上限も
    refreshStock(); // カートを のこりに 合わせて へらす（lastCut）
    // カード369：注文しようと した とき 足りなかった → 画面いっぱいの 赤い 窓（だまって へらさない）
    if (lastCut) lastCut.shown = true;
    openFailWindow(msg + (lastCut && Date.now() - lastCut.at < 2000 ? "（" + lastCut.notes.map((t) => t.replace(/^⛔\s*/, "")).join("／") + "）" : ""), "カートを のこりに 合わせて へらしました。中を たしかめて、もう一度 注文してね");
    return null;
  }
  return { picked, date };
}

// ---- 確認の窓 ----
const confirmDialog = document.getElementById("confirm-dialog");
let confirmShop = null;   // 窓で確かめているお店（null ならカートの全部）
let confirmTimer = null;  // 「〇秒見てから」の数えるタイマー

// 窓に中身を入れて開く
function openConfirm(shop, picked, date) {
  confirmShop = shop;
  const [y, m, d] = date.split("-").map(Number);
  document.getElementById("confirm-date").textContent =
    toJapanese(date) + "（" + WEEK[new Date(y, m - 1, d).getDay()] + "）の分";
  // お店ごとに 見出し・品と個数と金額・小計
  const box = document.getElementById("confirm-list");
  box.innerHTML = "";
  let total = 0;
  for (const s of ["bento", "pan"]) {
    if (shop && shop !== s) continue;
    const lines = cartLines(s); // 品×量の行（量がちがえば別の行）
    if (lines.length === 0) continue;
    const section = document.createElement("section");
    section.className = "confirm-shop";
    section.dataset.shop = s;
    const h3 = document.createElement("h3");
    h3.textContent = (s === "pan" ? "🥐 " : "🍱 ") + SHOP_NAMES[s];
    const ul = document.createElement("ul");
    let sub = 0;
    for (const { item, size, qty } of lines) {
      const li = document.createElement("li");
      const name = document.createElement("span");
      appendName(name, item.name, size);
      name.append(" ×" + qty);
      const price = document.createElement("span");
      price.textContent = (linePrice(item, size) * qty).toLocaleString("ja-JP") + "円";
      li.append(name, price);
      ul.appendChild(li);
      sub += linePrice(item, size) * qty;
    }
    const p = document.createElement("p");
    p.className = "confirm-subtotal";
    p.innerHTML = "<span>小計</span><span></span>";
    p.lastChild.textContent = sub.toLocaleString("ja-JP") + "円";
    section.append(h3, ul, p);
    box.appendChild(section);
    total += sub;
  }
  document.getElementById("confirm-total").textContent = total.toLocaleString("ja-JP") + "円";

  // 「〇秒見てから押せる」の案（CONFIRM_WAIT_SEC が 0 なら、すぐ押せる）
  const ok = document.getElementById("confirm-ok");
  clearInterval(confirmTimer);
  let wait = CONFIRM_WAIT_SEC;
  const tick = () => {
    ok.disabled = wait > 0;
    ok.textContent = wait > 0 ? "注文する（" + wait + "）" : "注文する";
  };
  tick();
  if (wait > 0) {
    confirmTimer = setInterval(() => {
      wait -= 1;
      tick();
      if (wait <= 0) clearInterval(confirmTimer);
    }, 1000);
  }
  confirmDialog.showModal();
}

function closeConfirm() {
  clearInterval(confirmTimer);
  if (confirmDialog.open) confirmDialog.close();
}

if (confirmDialog) {
  // 「もどる」：窓を閉じるだけ（カートはそのまま）
  document.getElementById("confirm-back").addEventListener("click", closeConfirm);
  // 「注文する」：もう一度確かめてから保存
  document.getElementById("confirm-ok").addEventListener("click", () => {
    closeConfirm();
    saveOrder(confirmShop);
  });
  // Esc キーなどで閉じたときも、タイマーを止める
  confirmDialog.addEventListener("close", () => clearInterval(confirmTimer));
}

// ---- 注文の前の 注意事項（カード247・11/23 先生の決定。11/22 の Aさんの試作より）----
// 注文を 確定する前に「はじめに（必ずお読みください）」の窓（notice-dialog）を出す。☐「確認しました」に チェックするまで「注文を確定する」は押せない
// 出すとき（カード280・11/23 20時：247 の 決まりどおり）：① はじめての注文（その人の 注文が まだ 1つも無い）
//   ② その人に「来なかった」が 新しく ついたあと（1回だけ）。それ以外は 出さない（前は「ふだんは 毎回」で 本物では 毎回 出て、長押しの 注文が 止まった）
// おぼえる所：その人の 設定（OrderData.setSetting・名前に 人を 入れる）。本物では その人の ブラウザ（アカウントごと）
// 事務室の「代わりに注文」は ここを通らないので 出ない。窓の見た目は いちばん少しだけ（style.css の「注意事項」）→ 🎨デザイン
function noticeKey(name) { return "notice-" + name + ":" + (OrderData.getUser() || ""); }
function myNoShowCount() {
  const user = OrderData.getUser();
  if (!user || !OrderData.getOrdersByPerson) return 0;
  return OrderData.getOrdersByPerson(user).filter((o) => o.status === OrderData.STATUS.noshow).length;
}
// 窓を出す わけ（出さないなら ""）："first" はじめて／"noshow" 来なかったが ついた／"again" しばらく 注文が 無かった／"always" ふだん
// カード297（11/24 17:1x 先生「はじめての注文で ポップアップ。『もう表示しない』を押すと しばらく出ない。しばらく注文が無かったら また出す」）：
//   ふだんも 出す（注文の時の 窓で 読む）→ ☐「もう表示しない」で 出さない（その人の 設定 notice-hide に 日付）。
//   ただし はじめて・来なかったが ついた・最後の 注文から NOTICE_AGAIN_DAYS 日 あいた ときは「もう表示しない」でも 出す
const NOTICE_AGAIN_DAYS = 30; // 「しばらく」の 日数（先生が 決めたら かえる）
function lastOrderDays(mine) {
  let last = 0;
  for (const o of mine) {
    const t = Date.parse(o.orderedAt || "") || Date.parse((o.date || "") + "T00:00:00") || 0;
    if (t > last) last = t;
  }
  return last ? (Date.now() - last) / 86400000 : Infinity;
}
function noticeReason() {
  const user = OrderData.getUser();
  if (!user || !OrderData.getSetting) return "";
  if (OrderData.laterDone === false) return ""; // 自分の注文を まだ 読んでいない（265 の あとで 読む分）：「はじめて」と まちがえない（注文は spData が 読み終わるまで 入れない）
  const mine = OrderData.getOrdersByPerson ? OrderData.getOrdersByPerson(user) : [];
  if (mine.length === 0) return "first";
  if (myNoShowCount() > (Number(OrderData.getSetting(noticeKey("noshow-seen"))) || 0)) return "noshow";
  if (lastOrderDays(mine) >= NOTICE_AGAIN_DAYS) return "again";
  if (!OrderData.getSetting(noticeKey("hide"))) return "always";
  return ""; // 「もう表示しない」を 押した
}
let noticePassed = false; // 窓で「確定する」を押した すぐあと（もう一度 saveOrder を 通すとき）
function openNotice(reason, onOk) {
  let dlg = document.getElementById("notice-dialog");
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.className = "notice-dialog";
    dlg.id = "notice-dialog";
    dlg.setAttribute("aria-labelledby", "notice-title");
    document.body.appendChild(dlg);
  }
  const days = typeof NOSHOW_DAYS !== "undefined" ? NOSHOW_DAYS : 30;
  const times = typeof NOSHOW_LIMIT !== "undefined" ? NOSHOW_LIMIT : 3;
  dlg.innerHTML =
    '<h2 class="notice-title" id="notice-title">はじめに（必ずお読みください）</h2>' +
    '<p class="notice-why" id="notice-why"></p>' +
    '<ul class="notice-list">' +
    // カード331：先生には 先生向け（お金は 月末に まとめて 請求・来なかった 回数は 数えない）
    (isStaffUser()
      ? "<li>お金は その場で 払わず、<strong>月末に まとめて 請求</strong>します（掛け）</li><li>先生の 分は 受け取りに 来なかった 回数を 数えません（注文は 止まりません）。来られない ときは 取り消してください</li>"
      : noshowCounted()
        ? "<li>注文したら、かならず 受け取りに 来てください。受け取りに 来なかった日が <strong>" + days + "日で " + times + "回</strong> になると、注文が 止まります（事務室で 話を聞いてから 解除）</li>"
        : "<li>注文したら、かならず 受け取りに 来てください</li>") + // カード375：「🚫 来なかった の 数え」が オフの 間は「3回で 止まる」を 出さない（止まらないので）
    "<li>取り消しは その日の <strong>" + CANCEL_DEADLINE + " まで</strong>（「📋 注文したもの」の「取り消す」）。それより あとは 取り消せません</li>" +
    "</ul>" +
    '<label class="notice-check"><input type="checkbox" id="notice-check"> 確認しました</label>' +
    '<label class="notice-hide"><input type="checkbox" id="notice-hide"> もう表示しない（' + NOTICE_AGAIN_DAYS + '日 注文が 無かったら また 出ます）</label>' +
    '<div class="notice-actions"><button type="button" class="notice-back" id="notice-back">もどる</button>' +
    '<button type="button" class="notice-ok" id="notice-ok" disabled>注文を確定する</button></div>';
  const why = dlg.querySelector("#notice-why");
  why.textContent = reason === "first" ? "はじめての 注文です。読んでから チェックしてね"
    : reason === "noshow" ? "⚠ 受け取りに 来なかった日が ありました。もう一度 読んでから チェックしてね"
    : reason === "again" ? "しばらく 注文が ありませんでした。もう一度 読んでから チェックしてね"
    : "";
  why.hidden = !why.textContent;
  const check = dlg.querySelector("#notice-check");
  const ok = dlg.querySelector("#notice-ok");
  check.addEventListener("change", () => { ok.disabled = !check.checked; });
  // もどる・Esc で とじたとき：だまって 止めない（カード297・290）→ カートの そばに わけを 出す
  let done = false;
  const stopped = () => {
    if (done) return;
    done = true;
    showMessage("⚠ 注意書きを 確認してから 注文してね（もう一度 長押しすると 窓が 出ます）");
  };
  dlg.querySelector("#notice-back").addEventListener("click", () => { stopped(); dlg.close(); });
  dlg.addEventListener("close", stopped, { once: true }); // Esc で とじた とき
  ok.addEventListener("click", () => {
    if (!check.checked) return;
    done = true;
    OrderData.setSetting(noticeKey("noshow-seen"), String(myNoShowCount())); // ② は 1回だけ
    const hide = dlg.querySelector("#notice-hide");
    if (hide) OrderData.setSetting(noticeKey("hide"), hide.checked ? toKey(new Date()) : ""); // カード297：もう表示しない
    dlg.close();
    onOk();
  });
  // 窓が 手前に 出せない 画面（古い ブラウザ など）でも だまって 止めない：その場で 開いて、カートの そばにも わけを 出す
  try { dlg.showModal(); } catch (e) {
    dlg.setAttribute("open", "");
    showMessage("⚠ 注意書きを 確認してね（下に 出ています）");
  }
  check.focus();
}

// 注文を保存する（お弁当とパンが両方あるときは、お店ごとに別々の注文として保存する）
function saveOrder(shop) {
  const check = checkOrder(shop);
  if (!check) return;
  // 注文の前の 注意事項（カード247）：出すときは 窓で「確定する」を 押してから もう一度 ここへ
  if (!noticePassed) {
    const reason = noticeReason();
    if (reason) {
      openNotice(reason, () => {
        noticePassed = true;
        try { saveOrder(shop); } finally { noticePassed = false; }
      });
      return;
    }
  }
  const { picked, date } = check;

  // お店ごとに分けて、1つずつ注文を作る
  const newOrders = [];
  const madeShops = [];
  for (const s of ["bento", "pan"]) {
    if (shop && shop !== s) continue;
    // 1行 ＝ 品×量。量（size・仮：small／normal／large）は、量を選べる品だけに付ける
    // 値段は、量の差（SIZE_PRICE）をたした 注文した時の1つの値段
    const lines = cartLines(s).map(({ item, size, qty }) => ({
      id: item.id,
      name: item.name,
      ...(size ? { size: size } : {}),
      price: linePrice(item, size),
      qty: qty,
    }));
    if (lines.length === 0) continue;
    // 注文の中身：届け先のお店・日・品（名前・量・値段・個数）と、合計
    newOrders.push({
      shop: s,
      date: date,
      items: lines,
      totalCount: lines.reduce((sum, l) => sum + l.qty, 0),
      totalPrice: lines.reduce((sum, l) => sum + l.price * l.qty, 0),
      orderedAt: new Date().toISOString(),
    });
    madeShops.push(SHOP_NAMES[s]);
  }
  // data.js に「注文を足して」と頼む
  // 保存できなかったときは、カートはそのまま残して、もう一度押してもらう（カード91）
  const box = document.getElementById("order-message");
  // カード363：練習モードでも ふつうの 注文と 同じ（控えの番号・引換券・残り）。前の 練習だけの 早い おわりは やめた
  if (!OrderData.addOrders(newOrders)) {
    showMessage("⚠ まだ注文できていません。もう一度「注文する」を押してね");
    if (box) box.dataset.result = "failed";
    // カード363：入らなかったら 画面いっぱいの 赤い 窓（本物は onNotice でも 出る・同じ 窓を 使う）
    const fail = document.getElementById("order-fail-dialog");
    if (!fail || !fail.open) openFailWindow("注文は 入っていません。カートは そのままです。もう一度「注文する」を 押してね");
    return;
  }

  // 控えの番号（足した注文の、その日の通し番号）
  const added = OrderData.getOrders().slice(-newOrders.length);
  const nos = added.map((o) => "No." + o.no).join("・");
  // できたことを はっきり出す（order-message の data-result="done"。見た目は 🎨デザイン にお願いしたい）
  showMessage("✅ 注文済み：" + toJapanese(date) + "の" + madeShops.join("と") + "（控えの番号 " + nos + "）");
  playSound("done"); // 音（カード103）：注文できた「ピロン」
  if (box) box.dataset.result = "done";
  // カード363：あとから 取り消されたとき（売り切れ・同時で 負けた・締め切り）カートを もどせるように、消す前の 行を おぼえる
  const keep = {};
  for (const item of picked) for (const key of keysOf(item)) keep[key] = cart[key];
  lastSubmitted = { ids: added.map((o) => o.id), cart: keep, restored: false };
  // 注文した品の行を、カートから消す（2分割で もう一方のお店の分は残る）
  for (const item of picked) {
    for (const key of keysOf(item)) setLine(key, 0);
    showItem(item);
  }
  refreshStock(); // 注文した分、あと何個 が減る（合計もここで出しなおす）
  doneIds = added.map((o) => o.id); // カード300：大きな窓で 控えの番号
  showHistory();
  // カード363：注文できたら すぐ 画面いっぱいの 引換券（🎫 受け取りの画面と 同じ 形・番号は 決まると 出る）
  pickupJustOrdered = true;
  openPickup();
}

// ---- ❌ 注文できませんでした（カード363・11/26 先生「入らなかったとき 何も 出ないのが いちばん こまる」）----
// 送ったあとに 取り消された（売り切れ・同時で 負けた・締め切り・止めた・1日3個）・送れなかった とき、画面いっぱいの 赤い 窓で わけを 出す。
// いま 送った 注文が 取り消された ときは カートを もどす（もう一度 えらびなおせる）
let lastSubmitted = null;
let pickupJustOrdered = false;
function isOrderFailNotice(text) {
  return /この注文は 取り消しました|注文は 入っていません|注文を 送れませんでした|送れなかった注文/.test(String(text || ""));
}
function restoreLastCart() {
  if (!lastSubmitted || lastSubmitted.restored) return false;
  const all = OrderData.getOrders ? OrderData.getOrders() : [];
  const gone = lastSubmitted.ids.some((id) => {
    const o = all.find((x) => x.id === id);
    return !o || o.status === OrderData.STATUS.canceled;
  });
  if (!gone) return false;
  lastSubmitted.restored = true;
  for (const [key, qty] of Object.entries(lastSubmitted.cart)) if (!(cart[key] > 0)) setLine(key, qty);
  rememberCart();
  for (const item of items) if (lastSubmitted.cart && Object.keys(lastSubmitted.cart).some((k) => k.startsWith(item.id + "|"))) showItem(item);
  refreshStock();
  return true;
}
function openFailWindow(text, cartNote) { // cartNote：カートの ことを 書く 文（カード369）
  let dlg = document.getElementById("order-fail-dialog");
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.id = "order-fail-dialog";
    dlg.className = "order-fail-dialog";
    dlg.setAttribute("role", "alertdialog");
    dlg.setAttribute("aria-labelledby", "order-fail-title");
    // 画面いっぱい・赤（引換券の 上に 重なって 出る）。きれいに するのは 🎨デザイン
    dlg.style.cssText = "width:100%;max-width:100%;height:100%;max-height:100%;margin:0;padding:0;border:none;background:#c62828;color:#fff;box-sizing:border-box;";
    document.body.appendChild(dlg);
  }
  const restored = restoreLastCart();
  const pk = document.getElementById("pickup-dialog");
  if (pk && pk.open) pk.close(); // 引換券は 閉じる（使えない 控えを 見せない）
  dlg.innerHTML =
    '<div style="min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px 16px;box-sizing:border-box;text-align:center;">' +
    '<p id="order-fail-title" class="order-fail-title" style="margin:0;font-size:clamp(28px,8vw,56px);font-weight:900;line-height:1.25;">❌ 注文できませんでした<br>（キャンセルされました）</p>' +
    '<p id="order-fail-why" class="order-fail-why" style="margin:0;max-width:720px;font-size:clamp(18px,4.5vw,28px);font-weight:bold;"></p>' +
    '<p class="order-fail-cart" style="margin:0;font-size:18px;">' + (cartNote || (restored ? "カートは もとに もどしました。えらびなおして もう一度 注文してね" : "カートは そのまま のこっています")) + "</p>" +
    '<button type="button" id="order-fail-close" class="order-fail-close" style="min-width:200px;min-height:56px;padding:0 24px;font:inherit;font-size:22px;font-weight:900;border:none;border-radius:28px;background:#fff;color:#c62828;cursor:pointer;">わかった</button>' +
    "</div>";
  dlg.querySelector("#order-fail-why").textContent = String(text || "").replace(/^[⛔⚠]\s*/, "");
  dlg.querySelector("#order-fail-close").addEventListener("click", () => dlg.close());
  if (!dlg.open) { try { dlg.showModal(); } catch (e) { dlg.setAttribute("open", ""); } }
  try { playSound("remove"); } catch (e) { /* 音が 出ない 端末 */ }
}

// ---- 🧾 今月の注文（カード84）----
// ログイン中の人の 今月の注文（取り消しをのぞく）を、レシートのように並べ（receipt-month-list）、合計の回数と金額（receipt-month）を出す
// 前提：「今月」は 受け取る日（注文の date）で数える。1回 ＝ 1つの注文（お弁当とパンを いっしょに頼むと2回）
// 前提：ログインしていないときは、このブラウザで ログインせずに注文した分を出す
// カード268（11/23 18時 先生「受け取らなかった・お金を払わなかったものは 注文してないので 入れる必要はない」）：
// 来なかった分は 一覧・合計の回数・金額に 入れない（受け取った分と これから受け取る分だけ＝事務室の 売り上げと 同じ 数え方）。
// その下に「⚠ 来なかった 〇回（11/20 チキン南蛮弁当）」を 別に出す（金額は 出さない・30日で3回で 止まるのが 分かるように）。
// 先生の分（月末の請求）は 来なかったに しないので そのまま 入る
function showMonthReceipt() {
  const list = document.getElementById("receipt-month-list");
  const sum = document.getElementById("receipt-month");
  if (!list && !sum) return; // 今月の注文の場所が無いページ
  const now = new Date();
  const month = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0");
  const user = OrderData.getUser();
  // ログイン中の人の分だけを頼む（カード108。ログインしていないときは 名前の無い注文）
  const all = (user ? OrderData.getOrdersByPerson(user) : OrderData.getOrders().filter((o) => !o.person))
    .filter((o) => o.status !== OrderData.STATUS.canceled && String(o.date).slice(0, 7) === month)
    .filter((o) => !(OrderData.isPracticeOrder && OrderData.isPracticeOrder(o))) // カード398：🧪 練習の 注文は 今月の 一覧・回数・金額に 入れない
    .sort((a, b) => String(a.date).localeCompare(String(b.date)) || a.no - b.no);
  const mine = all.filter((o) => o.status !== OrderData.STATUS.noshow);
  const noshow = all.filter((o) => o.status === OrderData.STATUS.noshow);
  const head = document.querySelector("#month-receipt .month-head");
  if (head) head.textContent = now.getMonth() + 1 + "月の分" + (user ? "（" + user + "）" : "");
  let total = 0;
  if (list) {
    list.innerHTML = "";
    for (const o of mine) {
      const [y, m, d] = o.date.split("-").map(Number);
      const li = document.createElement("li");
      const date = document.createElement("span");
      date.className = "rm-date";
      date.textContent = m + "/" + d + "（" + WEEK[new Date(y, m - 1, d).getDay()] + "）";
      const itemsEl = document.createElement("span");
      itemsEl.className = "rm-items";
      o.items.forEach((l, i) => {
        if (i > 0) itemsEl.append("、");
        appendName(itemsEl, l.name, l.size);
        itemsEl.append(" ×" + l.qty);
      });
      const price = document.createElement("span");
      price.className = "rm-price";
      price.textContent = o.totalPrice.toLocaleString("ja-JP") + "円";
      li.append(date, itemsEl, price);
      list.appendChild(li);
    }
    if (mine.length === 0) {
      const li = document.createElement("li");
      li.textContent = "今月の注文は、まだありません";
      list.appendChild(li);
    }
  }
  for (const o of mine) total += o.totalPrice;
  if (sum) {
    sum.innerHTML = "<span></span><strong></strong>";
    sum.firstChild.textContent = "合計（" + mine.length + "回）";
    sum.lastChild.textContent = total.toLocaleString("ja-JP") + "円";
  }
  // 来なかった分（カード268）：合計の下に 別に出す。0回なら 出さない
  const anchor = sum || list;
  let note = document.getElementById("receipt-noshow");
  if (!note && anchor && noshow.length > 0) {
    note = document.createElement("p");
    note.className = "month-noshow";
    note.id = "receipt-noshow";
    anchor.parentNode.insertBefore(note, anchor.nextSibling);
  }
  if (note) {
    note.hidden = noshow.length === 0;
    note.textContent = noshow.length === 0 ? "" : "⚠ 来なかった " + noshow.length + "回（" + noshow.map((o) => {
      const [, m, d] = o.date.split("-").map(Number);
      return m + "/" + d + " " + o.items.map((l) => l.name + (l.size && l.size !== "normal" ? OrderData.SIZE_NAMES[l.size] : "")).join("、");
    }).join("・") + "）";
  }
}

// ---- ⭐ ポイントカード（カード99）----
// ログイン中の人のポイント（受け取り済の個数・data.js の getPoints）を、注文画面の上の point-card に出す
// ・point-count：たまった数　・point-stamps の中の .point-stamp に is-on（10マスのうち、今のカードの分）
// ・10ポイント（POINT_GOAL）ごとに「🎉 特典」（point-reward）
// point-card が無い画面（🎨デザイン 100番の前）では、注文画面の いちばん上に 最小限で作る。ログインしていないときは かくす
function showPoints() {
  const user = OrderData.getUser();
  let card = document.getElementById("point-card");
  if (!card) {
    if (!document.getElementById("history-list")) return; // 注文画面だけ
    card = document.createElement("p");
    card.className = "point-card";
    card.id = "point-card";
    card.setAttribute("role", "status");
    // タイトル（site-header）のすぐ下に置く（無ければ メニューの前）
    const header = document.querySelector(".site-header");
    const anchor = header ? header.nextSibling : document.querySelector("main") || document.body.firstChild;
    anchor.parentNode.insertBefore(card, anchor);
  }
  // 🎟 ポイントが オフ（カード357・事務室が 切りかえる）の あいだは、ポイントカード・使用済みの束・交換ボタンを ぜんぶ 出さない
  const pointsOn = !OrderData.getPointsOn || OrderData.getPointsOn();
  const wallet = document.getElementById("point-wallet");
  if (wallet) wallet.hidden = !pointsOn;
  card.hidden = !user || !pointsOn;
  if (card.hidden) return;
  const points = OrderData.getPoints ? OrderData.getPoints(user) : 0;
  const rewards = Math.floor(points / POINT_GOAL); // もらえる特典の数
  const onCard = points % POINT_GOAL;               // 今のカードに たまっている数
  card.dataset.points = points;
  const countEl = document.getElementById("point-count");
  const stamps = card.querySelectorAll(".point-stamp");
  const rewardEl = document.getElementById("point-reward");
  if (countEl || stamps.length > 0) {
    // 🎨デザイン の形（100番）があるとき
    if (countEl) {
      countEl.textContent = points;
      // 「/ 10」の文字を POINT_GOAL に（カード123）
      const after = countEl.nextSibling;
      if (after && after.nodeType === 3) after.textContent = " / " + POINT_GOAL;
    }
    // マスの数を POINT_GOAL にそろえる（カード123：10 → 20。形は 1つ目のマスをまねる）
    let all = [...stamps];
    if (all.length > 0 && all.length !== POINT_GOAL) {
      const box = all[0].parentNode;
      while (all.length < POINT_GOAL) { const c = all[0].cloneNode(true); box.appendChild(c); all.push(c); }
      while (all.length > POINT_GOAL) all.pop().remove();
    }
    const sub = card.querySelector(".point-sub");
    if (sub) sub.textContent = "1回 " + (typeof POINT_MIN_YEN !== "undefined" ? POINT_MIN_YEN : 400) + "円以上の受け取りで1ポイント";
    // どのマスも同じ書き方にそろえる（カード144：まねて作ったマスに 🍱 と 見本の「8・9・10」がまざっていた）
    // 🎨デザイン の見本（100番）の形：たまったマスは 🍱、まだのマスは そのマスの番号
    all.forEach((s, i) => {
      s.classList.toggle("is-on", i < onCard);
      s.textContent = i < onCard ? "🍱" : String(i + 1);
    });
    showPointBar(card, onCard);
    showPointSeason(card, rewards, onCard);
    if (rewardEl) {
      rewardEl.hidden = rewards === 0;
      rewardEl.textContent = "🎉 " + POINT_REWARD + (rewards > 1 ? " ×" + rewards : "");
    }
    showSwap(card, points);
  } else {
    // 最小限の形
    card.textContent = "⭐ ポイント " + points + "（" + "●".repeat(onCard) + "○".repeat(POINT_GOAL - onCard) + "）" +
      (rewards > 0 ? "　🎉 " + POINT_REWARD + (rewards > 1 ? " ×" + rewards : "") : "　あと " + (POINT_GOAL - onCard) + " で特典");
  }
}

// ---- 🎁 ポイントを使う（カード293・11/24 15:5x 先生「生徒の画面で押せるのは 1つだけ。押すと 承認待ち。弁当屋さんか事務室が 承認したら 使える」）----
// 11/24 放課後 先生：「交換する」ではなく「使用する」。20ポイントで 200円引き（POINT_REWARD）
// ・20ポイント（POINT_GOAL）以上で、承認待ちが 無いとき：「🎁 使用する」（point-swap-go）だけを出す。押すと 頼みを 足す（data の requestSwap）
// ・承認待ち：「⏳ 承認待ち」と、お店で 見せる 3文字（point-swap-code）だけ。生徒の画面には 承認・取り消し・数を変える ボタンを 出さない
// ・承認されたら ポイントが 20 へる（新しいカード）。今日 承認・取り消し されたときは 1行で 知らせる
// 前提：「注文といっしょに使う」の印（カード293 ②a）は、先生の 15:5x の決まり（押せるのは 交換する だけ）に合わせて 作っていない。お店で 3文字を見せる形 1つ
// 見た目は 最小限（🎨デザイン 294番）
// 11/24 放課後 先生「200円は ためておけて、使いたい時に 使える。ただし 使う時は お弁当屋さんの 承認が いる。今は それが 分からない」
//   → カードの上の1行に「ためておける」「使う時は OK が いる」を 書き、たまっている 枚数（×N）も 出す
// 🎨デザイン 294番の 形（point-exchange・point-used）が あるときは それに 入れる。無いときは 下の いちばん少しの形（point-swap）
function startSwap() {
  const r = OrderData.requestSwap();
  if (r) showMessage("🎁 事務室で「" + r.code + "」を 見せてね（⏳ 承認待ち）"); // カード340：弁当屋さんは アプリを 使わない → 事務室が OK // 短く（長いと お知らせが 画面から はみ出す）。OK が いることは カードの 帯に 書いてある
  else showMessage("⚠ ポイントを 使えませんでした");
  showPoints();
}
function showSwapDesigned(card, points, exchange) {
  const mine = OrderData.getSwapRequests(OrderData.getUser());
  const waiting = mine.find((x) => x.state === "承認待ち");
  const tickets = Math.floor(points / POINT_GOAL); // ためている 200円引きの 枚数
  // いちばん上の1行（point-exchange-note）
  const goal = document.getElementById("point-exchange-goal");
  if (goal) goal.textContent = POINT_GOAL;
  const reward = document.getElementById("point-exchange-reward");
  if (reward) reward.textContent = POINT_REWARD;
  const tail = document.getElementById("point-exchange-tail");
  if (tail) {
    tail.textContent = "に なるよ（ためておけて、使いたい時に「使用する」→ 事務室が OK したら 使えます）";
    tail.hidden = false;
  }
  // ボタンと 承認待ち（point-exchange）
  const btn = document.getElementById("point-exchange-btn");
  const status = document.getElementById("point-exchange-status");
  card.classList.toggle("is-ready", tickets > 0 && !waiting);
  card.classList.toggle("is-pending", !!waiting);
  exchange.hidden = !(tickets > 0 || waiting);
  if (btn) {
    btn.textContent = "🎁 使用する（" + POINT_REWARD + "）"; // ためている 枚数は カードの「200円引き ×N」に 出ている（ボタンを 2行に しない）
    btn.hidden = !!waiting || tickets === 0;
    if (!btn.dataset.wired) {
      btn.dataset.wired = "1";
      btn.addEventListener("click", startSwap);
    }
  }
  if (status) {
    status.hidden = !waiting;
    if (waiting) {
      status.innerHTML = "";
      const icon = document.createElement("span");
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = "⏳";
      const no = document.createElement("strong");
      no.className = "point-exchange-no";
      no.id = "point-exchange-no";
      no.textContent = waiting.code;
      const hint = document.createElement("span");
      hint.className = "point-exchange-hint";
      hint.textContent = "事務室で この 3文字を 見せてね。事務室が OK したら " + POINT_REWARD + "に なります"; // カード340
      status.append(icon, " " + POINT_REWARD + "の 使用を 頼みました（まだ）　番号 ", no, hint);
    }
  }
  // 今日 OK・取り消し された ときの 1行（帯の 下）
  let done = document.getElementById("point-exchange-done");
  const last = mine[mine.length - 1];
  const showDone = !waiting && last && last.doneAt && toKey(new Date(last.doneAt)) === toKey(new Date());
  if (showDone && !done) {
    done = document.createElement("p");
    done.className = "point-swap-done";
    done.id = "point-exchange-done";
    done.setAttribute("role", "status");
    exchange.after(done);
  }
  if (done) {
    done.hidden = !showDone;
    if (showDone) {
      done.dataset.state = last.state;
      done.textContent = last.state === "承認済み" ? "✅ " + POINT_REWARD + "が 承認されました（" + (last.by || "お店") + "）" : "↩ ポイントの使用は 取り消されました（ポイントは そのまま）";
    }
  }
  // 使用済みの束（point-used）：OK された 回数（古い順に 季節の絵）
  const used = document.getElementById("point-used");
  const list = document.getElementById("point-used-list");
  if (used && list) {
    const uses = myPointUses();
    list.innerHTML = "";
    uses.forEach((u) => {
      const s = seasonOf(u.at ? new Date(u.at) : new Date()); // 使った日の 季節（カード295）
      const li = document.createElement("li");
      li.className = "point-used-card";
      li.dataset.season = s.key;
      const art = document.createElement("span");
      art.setAttribute("aria-hidden", "true");
      art.textContent = s.art;
      li.appendChild(art);
      list.appendChild(li);
    });
    const count = document.getElementById("point-used-count");
    if (count) count.textContent = uses.length;
    used.hidden = uses.length === 0;
  }
}
function showSwap(card, points) {
  if (!OrderData.requestSwap || !OrderData.getSwapRequests) return;
  const exchange = document.getElementById("point-exchange");
  if (exchange) { showSwapDesigned(card, points, exchange); return; }
  let box = document.getElementById("point-swap");
  if (!box) {
    box = document.createElement("div");
    box.className = "point-swap";
    box.id = "point-swap";
    box.setAttribute("role", "status");
    card.appendChild(box);
  }
  box.innerHTML = "";
  const mine = OrderData.getSwapRequests(OrderData.getUser());
  const waiting = mine.find((x) => x.state === "承認待ち");
  const last = mine[mine.length - 1];
  const todayKey = toKey(new Date());
  if (waiting) {
    const p = document.createElement("p");
    p.className = "point-swap-wait";
    p.append("⏳ 承認待ち（" + POINT_REWARD + "）　事務室で "); // カード340
    const code = document.createElement("strong");
    code.className = "point-swap-code";
    code.id = "point-swap-code";
    code.textContent = "🎁 " + waiting.code;
    p.append(code, " を 見せてね");
    box.appendChild(p);
  } else {
    if (last && last.doneAt && toKey(new Date(last.doneAt)) === todayKey) {
      const p = document.createElement("p");
      p.className = "point-swap-done";
      p.dataset.state = last.state;
      p.textContent = last.state === "承認済み" ? "✅ " + POINT_REWARD + "が 承認されました（" + (last.by || "お店") + "）" : "↩ ポイントの使用は 取り消されました（ポイントは そのまま）";
      box.appendChild(p);
    }
    if (points >= POINT_GOAL) {
      const go = document.createElement("button");
      go.type = "button";
      go.className = "point-swap-go";
      go.id = "point-swap-go";
      go.textContent = "🎁 使用する";
      go.addEventListener("click", () => {
        const r = OrderData.requestSwap();
        if (r) showMessage("🎁 " + POINT_REWARD + "を 使います（⏳ 承認待ち）。事務室で「" + r.code + "」を 見せてね");
        else showMessage("⚠ ポイントを 使えませんでした（ポイントが 足りない・もう 使おうとしている など）");
        showPoints();
      });
      const what = document.createElement("span");
      what.className = "point-swap-what";
      what.textContent = POINT_REWARD_NOTE;
      box.append(go, " ", what);
    } else {
      // 使い道を いつも 書いておく（11/24 放課後「たまったら 何に使うか 書かれていない」）
      const what = document.createElement("p");
      what.className = "point-swap-what";
      what.textContent = POINT_REWARD_NOTE;
      box.append(what);
    }
  }
  box.hidden = box.childNodes.length === 0;
}

// 季節の絵（カード295・11/24 放課後 生徒「春のカードの途中で夏になったら、背景だけ変わって引きつがれるように」→ 先生 OK）：
// ・絵（背景）の季節は 今日の日付で決める（POINT_SEASON_MONTHS）。季節が かわっても ためた スタンプの数は そのまま（絵だけ かわる）
// ・前（カード249）の「20個ごとに 春→夏→秋→冬」は やめた（20個たまったときは 293番の「使用する」の流れ）
// ・集めたカード（point-album）：使った（OK された）カードの 季節を のこす。使った日の 季節に is-got、今の季節に is-now。数は 集めた季節の数（0〜4）
// ・point-season（data-season・絵・名前）／point-album-count／point-album-〇〇
const POINT_SEASONS = [
  { key: "spring", name: "春", art: "🌸" },
  { key: "summer", name: "夏", art: "🌻" },
  { key: "autumn", name: "秋", art: "🍁" },
  { key: "winter", name: "冬", art: "⛄" },
];
// 季節の 区切り（月）。かえるときは ここ 1か所（カード295）
const POINT_SEASON_MONTHS = { spring: [3, 4, 5], summer: [6, 7, 8], autumn: [9, 10, 11], winter: [12, 1, 2] };
function seasonOf(date) {
  const m = date.getMonth() + 1;
  return POINT_SEASONS.find((s) => POINT_SEASON_MONTHS[s.key].includes(m)) || POINT_SEASONS[0];
}
// その人が 使った（OK された）ポイントの 行（古い順）
function myPointUses() {
  const user = OrderData.getUser();
  if (!user || !OrderData.getPointUses) return [];
  const key = OrderData.personKey ? OrderData.personKey(user) : user;
  return OrderData.getPointUses()
    .filter((u) => Number(u.points) > 0 && (OrderData.personKey ? OrderData.personKey(u.person) : u.person) === key)
    .sort((a, b) => String(a.at || "").localeCompare(String(b.at || "")));
}
function showPointSeason(card, rewards, onCard) {
  const box = document.getElementById("point-season");
  if (!box) return;
  // 集めた季節（使った カードの 季節・カード295）
  const got = {};
  for (const u of myPointUses()) got[seasonOf(u.at ? new Date(u.at) : new Date()).key] = true;
  const done = POINT_SEASONS.filter((s) => got[s.key]).length;
  // カード279：ちょうど 20 たまった（今のカードが 0）ときは「完成！」で 見せる（使用するまで 次の 1ポイントは 新しいカードに たまる）
  const justDone = onCard === 0 && rewards > 0;
  const now = seasonOf(new Date()); // 絵は 今日の 季節（カード295）
  if (justDone && card.dataset.completeShown === "0") playSound("complete"); // カード282：完成の ファンファーレ（開いた ときは 鳴らさない）
  card.dataset.completeShown = justDone ? "1" : "0";
  card.classList.toggle("is-complete", justDone);
  box.dataset.season = now.key;
  card.dataset.season = now.key;
  const art = document.getElementById("point-season-art");
  if (art && !art.querySelector("img")) art.textContent = now.art; // 絵（img）が入ったら そのまま
  // 季節の絵の台紙（カード266・仮の絵 4枚 img/point/spring〜winter.webp）。台紙の data-img-base ＋ 季節.webp を 敷く
  // 本物（部品）では img/ で始まる絵は 出さない（mountScreen の fixPhoto）ので、絵なしの形のまま。
  // 前提：本物で出すには 絵を サイトの ライブラリに置き、data-img-base を その アドレスに する（⚙️プログラム）
  // カード278：本物（部品）では OrderData.getPointImgBase（「お弁当の写真」ライブラリの アドレス）を 先に 使う。無ければ data-img-base（試作の img/point/）
  const board = document.getElementById("point-board");
  // カード383：案A は 季節の 絵・パズルの かわりに モザイク（絵は この ファイルの 中の SVG）
  if (board && pointLook === "mosaic") showMosaic(board, justDone ? POINT_GOAL : onCard);
  else if (board) {
    const base = (typeof OrderData.getPointImgBase === "function" && OrderData.getPointImgBase()) || board.dataset.imgBase || "img/point/";
    const want = base + now.key + ".webp";
    let img = board.querySelector("img.point-board-img");
    if (!img) {
      img = document.createElement("img");
      img.className = "point-board-img";
      img.alt = "";
      img.decoding = "async";
      board.insertBefore(img, board.firstChild);
    }
    if (img.getAttribute("src") !== want) img.setAttribute("src", want);
    showPuzzle(board, justDone ? POINT_GOAL : onCard, now.key);
  }
  const name = document.getElementById("point-season-name");
  if (name) name.textContent = justDone ? "🎉 " + now.name + "のカード 完成！" : now.name + "のカード";
  const count = document.getElementById("point-album-count");
  if (count) count.textContent = done;
  POINT_SEASONS.forEach((s, i) => {
    const item = document.getElementById("point-album-" + s.key);
    if (!item) return;
    item.classList.toggle("is-got", !!got[s.key]);
    item.classList.toggle("is-now", s.key === now.key);
  });
}

// 季節の絵の パズル（カード279）：台紙（point-board）の 絵の上に POINT_GOAL（20）この ピース（point-piece）を 重ね、
// たまった数だけ is-on（ピースが はまって 絵が 見える）。まだの ピースは うすい灰色の パズルの形（見た目は style.css）。
// 同じ季節で ふえた ピースには is-new（一瞬 光る・1.5 秒で 外す）
function showPuzzle(board, pieces, seasonKey) {
  let pz = board.querySelector(".point-puzzle");
  if (!pz) {
    pz = document.createElement("div");
    pz.className = "point-puzzle";
    pz.setAttribute("aria-hidden", "true");
    for (let i = 0; i < POINT_GOAL; i++) {
      const p = document.createElement("span");
      p.className = "point-piece";
      pz.appendChild(p);
    }
    board.appendChild(pz);
  }
  const prev = Number(board.dataset.pieces);
  const sameSeason = board.dataset.pieceSeason === seasonKey;
  if (sameSeason && !Number.isNaN(prev) && pieces > prev) playSound("piece"); // カード282：パチッ＋キラッ
  [...pz.children].forEach((p, i) => {
    const on = i < pieces;
    p.classList.toggle("is-on", on);
    if (on && sameSeason && !Number.isNaN(prev) && i >= prev) {
      p.classList.remove("is-new");
      void p.offsetWidth; // もう一度 光らせるため
      p.classList.add("is-new");
      setTimeout(() => p.classList.remove("is-new"), 1500);
    }
  });
  board.dataset.pieces = String(pieces);
  board.dataset.pieceSeason = seasonKey;
  board.setAttribute("aria-label", "季節の絵の パズル：" + POINT_GOAL + "ピースのうち " + pieces + "ピース");
}

// ---- 🎟 ポイントカード 案A「実績画面」（カード383・11/27 16:3x 先生と 生徒の 決定・見本は ディスプロ進行\レビュー\案\ポイントカード）----
// 11/26 先生「パズルの 形は 気持ち悪い・ゲームの 実績画面の ように」。大きさの ちがう 20この マスが モザイクに ならび、
// 1回 受け取ると 🔑 が 1つ（今の カードの ポイント）。開ける マスは 自分で 選ぶ。20まい そろうと 1枚の 絵（秋の お弁当 ピクニック・オリジナル）。
// ポイントの 数・交換・200円引きの しくみは かえない（🔑 ＝ 今の カードの ポイント − 開けた マス）。開けた マスは この 端末に その人ごとに おぼえる
// （ほかの 端末では はじめの 数だけ 前から 順に 開いて 見える・前提）。交換して カードが 0 に なると 開けた マスも 0 に もどる
const MOSAIC_PIC = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 800">
<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd59a"/><stop offset="1" stop-color="#fff1dc"/></linearGradient></defs>
<rect width="600" height="800" fill="url(#s)"/>
<circle cx="470" cy="140" r="70" fill="#ffb347"/><circle cx="470" cy="140" r="50" fill="#ffc96b"/>
<ellipse cx="120" cy="430" rx="260" ry="140" fill="#e9a25c"/><ellipse cx="500" cy="450" rx="260" ry="130" fill="#d9823f"/>
<rect y="440" width="600" height="360" fill="#c9733a"/>
<circle cx="90" cy="250" r="55" fill="#e2622f"/><rect x="84" y="290" width="12" height="160" fill="#7a4a2a"/>
<circle cx="190" cy="300" r="40" fill="#f08c2e"/><rect x="185" y="330" width="10" height="120" fill="#7a4a2a"/>
<rect x="90" y="500" width="420" height="230" rx="26" fill="#3b2a20"/>
<rect x="110" y="520" width="380" height="190" rx="16" fill="#fff6e8"/>
<rect x="296" y="520" width="8" height="190" fill="#3b2a20"/>
<path d="M150 650 L195 560 L240 650 Z" fill="#ffffff" stroke="#e6ddd0" stroke-width="3"/><rect x="172" y="615" width="46" height="35" fill="#2f3b2a"/>
<path d="M200 690 L235 625 L270 690 Z" fill="#ffffff" stroke="#e6ddd0" stroke-width="3"/><rect x="218" y="663" width="34" height="27" fill="#2f3b2a"/>
<rect x="320" y="545" width="150" height="40" rx="10" fill="#ffd34d"/><rect x="320" y="545" width="150" height="40" rx="10" fill="none" stroke="#e0a800" stroke-width="3"/>
<circle cx="350" cy="635" r="22" fill="#d94a2b"/><circle cx="395" cy="640" r="22" fill="#e85d3a"/><circle cx="440" cy="635" r="22" fill="#d94a2b"/>
<rect x="330" y="668" width="130" height="26" rx="13" fill="#7cb342"/>
<circle cx="540" cy="760" r="18" fill="#e2622f"/><circle cx="60" cy="770" r="14" fill="#f08c2e"/><circle cx="560" cy="560" r="10" fill="#ffb347"/>
</svg>`;
const MOSAIC_PIC_URL = "url('data:image/svg+xml;charset=utf-8," + encodeURIComponent(MOSAIC_PIC) + "')";
// 20この マス（6×8 の 目に ぴったり しきつめる：列・行・はば・高さ）
const MOSAIC_TILES = [
  [1,1,2,2],[3,1,1,1],[4,1,1,1],[5,1,2,1],[3,2,2,1],[5,2,1,1],[6,2,1,1],
  [1,3,1,1],[2,3,3,2],[5,3,2,3],[1,4,1,2],[2,5,1,1],[3,5,2,1],
  [1,6,2,1],[3,6,1,2],[4,6,3,1],[1,7,2,2],[4,7,2,1],[6,7,1,2],[3,8,3,1],
];
const MOSAIC_KEY = "point-open";
function mosaicOpened(n) {
  const user = OrderData.getUser() || "";
  const who = OrderData.personKey ? OrderData.personKey(user) : user;
  let saved = [];
  try { const s = JSON.parse((OrderData.getSetting && OrderData.getSetting(MOSAIC_KEY)) || "{}"); if (s && s.who === who && Array.isArray(s.list)) saved = s.list.filter((i) => Number.isInteger(i) && i >= 0 && i < MOSAIC_TILES.length); } catch (e) { saved = []; }
  saved = [...new Set(saved)];
  if (saved.length > n) saved = saved.slice(0, n); // 交換して へった（新しい カード）
  return { who, list: saved };
}
function mosaicSave(who, list) {
  try { OrderData.setSetting && OrderData.setSetting(MOSAIC_KEY, JSON.stringify({ who, list })); } catch (e) { /* おぼえられない */ }
}
function showMosaic(board, n) {
  let box = board.querySelector(".point-mosaic");
  if (!box) {
    box = document.createElement("div");
    box.className = "point-mosaic";
    // カード393（役の通し 4回目 B7）：大きい 数字は ポイント（前は 開けた マスの 数で、7ポイント あっても「0」に 見えた）。開けた 数は その となりに 小さく
    box.innerHTML = "<div class=\"mosaic-status\"><span class=\"mosaic-big\" id=\"mosaic-count\">0</span><small class=\"mosaic-of\">ポイント</small><span class=\"mosaic-opened\" id=\"mosaic-opened\">開けた 0／" + MOSAIC_TILES.length + "まい</span><span class=\"mosaic-chip\" id=\"mosaic-keys\">🔑 のこり 0</span></div>" +
      "<div class=\"mosaic-grid\" id=\"mosaic-grid\" role=\"group\" aria-label=\"ポイントの 絵（" + MOSAIC_TILES.length + "まい）\"></div>" +
      "<div class=\"mosaic-pick\" id=\"mosaic-pick\" role=\"status\"></div>" +
      "<button type=\"button\" class=\"mosaic-open\" id=\"point-open\">🔑 この マスを 開ける</button>";
    const grid = box.querySelector(".mosaic-grid");
    MOSAIC_TILES.forEach(([c, r, w, h], i) => {
      const t = document.createElement("button");
      t.type = "button";
      t.className = "mosaic-tile";
      t.id = "point-tile-" + (i + 1);
      t.dataset.i = String(i);
      t.style.gridArea = r + " / " + c + " / span " + h + " / span " + w;
      t.innerHTML = "<span class=\"mosaic-no\">" + (i + 1) + "</span><span class=\"mosaic-q\" aria-hidden=\"true\">？</span>";
      t.addEventListener("click", () => {
        box.dataset.sel = String(i);
        showMosaic(board, Number(box.dataset.n) || 0);
        // カード393：選んだら「🔑 この マスを 開ける」が カートの 帯に かくれないよう 画面の まん中へ
        const b = box.querySelector("#point-open");
        if (b && !b.hidden && b.scrollIntoView) b.scrollIntoView({ block: "center", behavior: "smooth" });
      });
      grid.appendChild(t);
    });
    box.querySelector(".mosaic-open").addEventListener("click", () => {
      const nn = Number(box.dataset.n) || 0;
      const sel = Number(box.dataset.sel);
      const st = mosaicOpened(nn);
      if (!(sel >= 0) || st.list.includes(sel) || nn - st.list.length <= 0) return;
      st.list.push(sel);
      mosaicSave(st.who, st.list);
      const t = grid.children[sel];
      if (t) { t.classList.remove("is-new"); void t.offsetWidth; t.classList.add("is-new"); setTimeout(() => t.classList.remove("is-new"), 1500); }
      // カード393：開けた マスが 見えるように（画面の 外だった）
      if (t && t.scrollIntoView) t.scrollIntoView({ block: "center", behavior: "smooth" });
      try { playSound("piece"); } catch (e) { /* 音が 出ない 端末 */ }
      showMosaic(board, nn);
    });
    board.appendChild(box);
    window.addEventListener("resize", () => placeMosaicPic(box));
  }
  // 🔑 が ふえた（お弁当を 受け取った）ときも パチッ（前の パズルの ピースと 同じ・カード282）。開いた ときは 鳴らさない
  const prevN = box.dataset.n === undefined ? NaN : Number(box.dataset.n);
  if (!Number.isNaN(prevN) && n > prevN) { try { playSound("piece"); } catch (e) { /* 音が 出ない 端末 */ } }
  box.dataset.n = String(n);
  const st = mosaicOpened(n);
  // 20 たまった（完成）ときは ぜんぶ 開いて 見せる
  const open = n >= MOSAIC_TILES.length ? MOSAIC_TILES.map((_, i) => i) : st.list;
  const keys = Math.max(0, n - open.length);
  const sel = box.dataset.sel === undefined ? -1 : Number(box.dataset.sel);
  box.querySelector("#mosaic-count").textContent = String(n); // カード393：ポイント（今の カード）
  box.querySelector("#mosaic-opened").textContent = "開けた " + open.length + "／" + MOSAIC_TILES.length + "まい";
  box.querySelector("#mosaic-keys").textContent = "🔑 のこり " + keys;
  [...box.querySelectorAll(".mosaic-tile")].forEach((t, i) => {
    const on = open.includes(i);
    t.classList.toggle("is-open", on);
    t.setAttribute("aria-pressed", i === sel ? "true" : "false");
    t.setAttribute("aria-label", (i + 1) + "ばんの マス" + (on ? "（開けた）" : "（まだ）"));
  });
  const pick = box.querySelector("#mosaic-pick");
  const line = (cls, text) => "<p" + (cls ? " class=\"" + cls + "\"" : "") + ">" + escapeHtml(text) + "</p>";
  if (open.length >= MOSAIC_TILES.length) pick.innerHTML = line("", "🎉 絵が そろいました！");
  else if (sel < 0) pick.innerHTML = line("", keys > 0 ? "開けたい マスを 押してね（🔑 が " + keys + "こ あります）" : "開けたい マスを 押してね") + line("mosaic-cond", "開ける 条件：🔑 1つ（お弁当を 1回 受け取ると 1つ ふえる）");
  else if (open.includes(sel)) pick.innerHTML = line("", (sel + 1) + "ばんの マス：開けました");
  else pick.innerHTML = line("", (sel + 1) + "ばんの マス：まだ") + line("mosaic-cond", keys > 0 ? "開ける 条件：🔑 1つ（いま " + keys + "こ あります）" : "開ける 条件：🔑 1つ → お弁当を 受け取ると もらえます");
  const btn = box.querySelector("#point-open");
  btn.disabled = !(sel >= 0 && keys > 0 && !open.includes(sel));
  btn.hidden = open.length >= MOSAIC_TILES.length;
  board.setAttribute("aria-label", "ポイントの 絵：" + MOSAIC_TILES.length + "まいのうち " + open.length + "まい 開けた・🔑 のこり " + keys);
  placeMosaicPic(box);
}
// 1枚の 絵を マスごとに ずらして 敷く（マスの 位置で 絵の その 部分が 見える）
function placeMosaicPic(box) {
  const grid = box.querySelector(".mosaic-grid");
  if (!grid) return;
  const W = grid.clientWidth, H = grid.clientHeight;
  for (const t of grid.children) {
    t.style.backgroundImage = t.classList.contains("is-open") ? MOSAIC_PIC_URL : "";
    if (W && H) { t.style.backgroundSize = W + "px " + H + "px"; t.style.backgroundPosition = -t.offsetLeft + "px " + -t.offsetTop + "px"; }
  }
}

// 【案】バー（カード154・🎨デザイン 153番の部品）：POINT_LOOK が "bar" のとき #point-card に is-bar（マスがかくれて バーが出る）
// ・point-bar：--point-ratio（今のカードに たまった数 ÷ POINT_GOAL）と aria-label
// ・point-left-num：あと何回／point-left-reward：特典の名前（POINT_REWARD の「と交換」の前まで）
function showPointBar(card, onCard) {
  card.classList.toggle("is-bar", pointLook === "bar");
  card.classList.toggle("is-seal", pointLook === "seal");
  card.classList.toggle("is-puzzle", pointLook === "puzzle");
  card.classList.toggle("is-mosaic", pointLook === "mosaic"); // カード383 案A // カード279 季節の絵の パズル // カード235【案】シール（見た目は style.css だけ）
  const bar = document.getElementById("point-bar");
  if (bar) {
    bar.style.setProperty("--point-ratio", String(onCard / POINT_GOAL));
    bar.setAttribute("aria-label", POINT_GOAL + "ポイントのうち " + onCard + "ポイント");
  }
  const leftNum = document.getElementById("point-left-num");
  if (leftNum) leftNum.textContent = POINT_GOAL - onCard;
  const leftReward = document.getElementById("point-left-reward");
  if (leftReward) leftReward.textContent = POINT_REWARD.split("と交換")[0];
}

// ---- 🧾 控えと QR（カード106・53番の見た目）----
// 「注文したもの」の No.〇 を押すと、控えの窓（receipt-dialog）に いつ・どのお店・控えの番号・品と金額、QR（receipt-qr）を出す
// QR の中身は 注文の番号（id）だけ（名前・金額は入れない）。弁当屋さんの「受け取り」で読むと、その注文が出る
// QR を作る部品（lib/qrcode.js・qrcode-generator）は、控えを開いたときに はじめて読む（すぐ開くため・108番）
// 前提：部品が読めないとき（電波が無いなど）は、QR の所に「番号を見せてね」と出す（番号で探せる）
const receiptDialog = document.getElementById("receipt-dialog");
const loadedScripts = {};
// あとから <script> を足して読む（同じものは2回読まない）
function loadScript(src) {
  if (!loadedScripts[src]) {
    loadedScripts[src] = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = resolve;
      s.onerror = () => {
        delete loadedScripts[src];
        reject(new Error("読めませんでした：" + src));
      };
      document.head.appendChild(s);
    });
  }
  return loadedScripts[src];
}

function openReceipt(o) {
  const $r = (id) => document.getElementById(id);
  const [y, m, d] = String(o.date).split("-").map(Number);
  if ($r("receipt-info")) $r("receipt-info").textContent = m + "月" + d + "日（" + WEEK[new Date(y, m - 1, d).getDay()] + "）・" + (SHOP_NAMES[o.shop] || "お弁当");
  if ($r("receipt-no")) $r("receipt-no").textContent = "No." + o.no;
  const itemsEl = $r("receipt-items");
  if (itemsEl) {
    itemsEl.textContent = "";
    o.items.forEach((l, i) => {
      if (i > 0) itemsEl.append("、");
      appendName(itemsEl, l.name, l.size);
      itemsEl.append("×" + l.qty);
    });
    itemsEl.append("（" + priceText(o) + "）"); // カード314：200円引きは 引いたあと
  }
  const qrBox = $r("receipt-qr");
  // QR を使わないとき（QR_SCAN が off・カード201 の続き・カード225 ⑦）：控えにも QR を出さず、番号を 大きく
  const qrOn = typeof Switches !== "undefined" ? Switches.on("QR_SCAN", "off") : false;
  if (qrBox && !qrOn) {
    qrBox.hidden = true;
    qrBox.style.display = "none";
    if ($r("receipt-no")) { $r("receipt-no").style.fontSize = "64px"; $r("receipt-no").style.lineHeight = "1.2"; }
  }
  if (qrBox && qrOn) {
    qrBox.textContent = "QR を作っています…";
    loadScript("lib/qrcode.js")
      .then(() => {
        const qr = qrcode(0, "M"); // 大きさは自動・こわれに強さ M
        qr.addData(o.id);
        qr.make();
        qrBox.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
        qrBox.dataset.qr = o.id;
        qrBox.setAttribute("aria-label", "No." + o.no + " の QR コード（弁当屋さんに見せてね）");
      })
      .catch(() => {
        qrBox.textContent = "QR が出せませんでした。番号（No." + o.no + "）を見せてね";
      });
  }
  receiptDialog.showModal();
}

if (receiptDialog) {
  const close = document.getElementById("receipt-close");
  if (close) close.addEventListener("click", () => receiptDialog.close());
}

// ---- ⚡ いつもの（カード113）----
// ログイン中の人の 前回の注文（取り消しをのぞく・いちばん新しい1つ）と 同じ品・量・個数を、1回でカートに入れる（order-usual）
// 売り切れ・1日に作れる数・1回3個まで は、ふつうに入れるときと同じように確かめる（入らない品は お知らせで出す）
// 注文したことが無い人・ログインしていない人には 出さない
// 前提：「前回」は 注文した時刻（orderedAt）が いちばん新しい注文。お弁当とパンを いっしょに頼んだときは、そのうち 新しい方の1つ
function lastOrderOf(user) {
  if (!user || !OrderData.getOrdersByPerson) return null;
  const mine = OrderData.getOrdersByPerson(user).filter((o) => o.status !== OrderData.STATUS.canceled && !(OrderData.isPracticeOrder && OrderData.isPracticeOrder(o)));
  if (mine.length === 0) return null;
  // カード392（役の通し 4回目 B6）：同じ日に 2回目で 小さな 品（焼おにぎり など）を 足すと「いつもの」が それに なっていた。
  // → いちばん 新しい 日の「さいしょの 注文」を いつもの に する（2回目からの 追加では かえない）。練習の 注文は 入れない
  const lastDay = mine.map((o) => o.date).sort().pop();
  const day = mine.filter((o) => o.date === lastDay).sort((a, b) => String(a.orderedAt).localeCompare(String(b.orderedAt)));
  return day[0] || null;
}

function showUsual() {
  const btn = document.getElementById("order-usual");
  if (!btn) return;
  const last = lastOrderOf(OrderData.getUser());
  // この画面に無い品（パンの画面のお弁当など）しか無いときも 出さない
  const lines = last ? last.items.filter((l) => items.some((it) => it.id === l.id)) : [];
  btn.hidden = lines.length === 0;
  if (btn.hidden) return;
  const itemsEl = document.getElementById("order-usual-items");
  if (itemsEl) {
    itemsEl.textContent = "";
    lines.forEach((l, i) => {
      if (i > 0) itemsEl.append("、");
      appendName(itemsEl, l.name, l.size);
      itemsEl.append(" ×" + l.qty);
    });
  }
  const priceEl = document.getElementById("order-usual-price");
  if (priceEl) priceEl.textContent = lines.reduce((s, l) => s + l.price * l.qty, 0).toLocaleString("ja-JP") + "円";
}

// quiet：長押しで そのまま 注文するとき（カード280）。「カートに入れました」は 出さない（注文の お知らせだけ）
// usualMissed（カード285）：さいごの addUsual で 入りきらなかった 数と わけ（長押しで 注文した あとの 帯に 足す）
// カード345（11/25 役の通し 2回目「いつもの が 入らない お知らせが 画面の外」）：いつもの の お知らせは、カートの 帯（showMessage）に 加えて
// いつもの の すぐ下（usual-note）にも 出す（iPhone で カートの 帯が 画面の 外でも 見える）。8秒で 消える
// カード406（役の通し 6回目 B1）：同じ 字が 2か所（上の usual-note と カートの 帯）に 出て、小さい iPhone では 上の 方が
// カートの 一覧に かくれて 切れていた → 同じ 字は 1か所だけ。カートの 帯が 画面に 見えている（iPhone・iPad 縦の 下の帯／iPad 横・PC の 右の欄）ときは
// カートの 帯（cart-alert）だけ に 出す（toast・上の usual-note は 出さない）。カートが 見えない ときだけ、今までどおり 上の usual-note（カード345）
// カード412（役の通し 7回目 B3「しめ切りの あと 写真を 押しても 何も 出ない」）：部品の中では toast が ページの いちばん下（画面の外）に 出るので、
// しめ切り・止めた日 などで カートに 入れられない わけは、usualSay と 同じく いつも 見える カートの 帯（cart-alert）に 出す。
// カートが 見えない ときは 上の 帯（tabbar）の いちばん下に 出す
function closedSay(text) { usualSay(text); }
function usualSay(text) {
  const cartBox = document.getElementById("order-total");
  if (cartBox && !cartBox.hidden && cartBox.getClientRects().length && isOnScreen(cartBox)) {
    lastMessage = text;
    const box = document.getElementById("order-message");
    if (box) { box.textContent = text; delete box.dataset.result; }
    showCartAlert(text);
    const old = document.getElementById("usual-note");
    if (old) old.hidden = true;
    const toast = document.getElementById("toast");
    if (toast && toast.textContent === text) toast.hidden = true;
    return;
  }
  showMessage(text);
  const btn = document.getElementById("order-usual");
  if (!btn) return;
  let note = document.getElementById("usual-note");
  if (!note) {
    note = document.createElement("p");
    note.id = "usual-note";
    note.className = "usual-note";
    note.setAttribute("role", "status");
    note.style.cssText = "flex:1 1 100%;margin:4px 0 0;padding:8px 12px;border-radius:10px;font-size:14px;font-weight:bold;line-height:1.4;background:#fde8e6;color:#8a1c12;";
    // 上の 帯（tabbar・スクロールしても 上に のこる）の いちばん下に 1行で 出す（いつもの の ボタンの 列は せまいので 入れない）
    const bar = document.getElementById("tabbar");
    if (bar) { note.style.flexBasis = "100%"; note.style.width = "100%"; note.style.boxSizing = "border-box"; bar.appendChild(note); } else btn.after(note);
  }
  note.textContent = text;
  note.style.background = /^[⛔⚠]/.test(text) ? "#fde8e6" : "#e6f4ea";
  note.style.color = /^[⛔⚠]/.test(text) ? "#8a1c12" : "#1e6b34";
  note.hidden = false;
  clearTimeout(usualSay.timer);
  usualSay.timer = setTimeout(() => { note.hidden = true; }, 8000);
}
let usualMissed = null;
let usualAgainUntil = 0; // カード320：同じ注文を もう一度 長押しで 頼める 時刻まで
function addUsual(quiet) {
  usualMissed = null;
  // カード327：しめ切りの あと・止めた日 などは カートにも 入れない（わけを 帯に）
  const shut = cartClosedWhy();
  if (shut) {
    usualMissed = { qty: 0, why: shut };
    usualSay("⛔ " + shut + "（いつもの は 入れていません）");
    return 0;
  }
  const last = lastOrderOf(OrderData.getUser());
  if (!last) return;
  const missed = [];
  let missedQty = 0;
  let added = 0;
  let why = ""; // 入らなかった わけ（カード283）
  for (const l of last.items) {
    const item = items.find((it) => it.id === l.id);
    if (!item) continue;
    const size = item.sized ? (item.normalOnly ? "normal" : l.size || "normal") : null;
    // 1つずつ入れる（売り切れ・上限・3個まで は changeQty が止める）
    let n = 0;
    for (let k = 0; k < l.qty; k++) if (changeQty(item, +1, size)) n += 1;
    added += n;
    if (n < l.qty) {
      missed.push(nameWithSize(item, size));
      missedQty += l.qty - n;
      if (!why) why = leftOf(item, true) <= qtyOf(item) ? (isStopped(item) ? item.name + "は 注文できません" : item.name + "は 売り切れです") : capOf(item) <= qtyOf(item) ? capMessage(item) : "";
    }
  }
  // カード283：わけは カートの 上の 帯にも（toast は 部品の中では 見えない ことが ある）
  if (added === 0) { usualMissed = { qty: missedQty, why: why.replace(/（あと\d+個）$/, "") }; usualSay("⚠ いつものは " + (targetDate() ? toJapanese(targetDate()) + "は " : "") + "入れられませんでした" + (why ? "：" + why : "（売り切れ など）")); return 0; }
  else if (missed.length) {
    usualMissed = { qty: missedQty, why: why.replace(/（あと\d+個）$/, "") };
    if (!quiet) usualSay("⚠ いつものを入れました（" + missed.join("・") + " は 入りきりませんでした" + (usualMissed.why ? "：" + usualMissed.why : "") + "）");
  }
  else if (!quiet) showToast("いつものをカートに入れました");
  return added;
}

const usualBtn = document.getElementById("order-usual");
// ⚡ いつもの：タップ＝カートに入れる・長押し（ORDER_HOLD_MS）＝ そのまま 注文（カード261・280）
// （247番の 注意事項の窓は 要るときだけ・量と個数は 前回のまま）。指を 動かしたら（スクロール）長押しに しない
// カード369（11/27 役の通し B7）：長押しで 注文するのは いつもの だけ。カートに 前から 入っていた品は いったん よけて、
//   注文の あと（入っても 入らなくても）カートに もどす（前は カートの 中身も いっしょに 注文していた）
// カード281：iPad・iPhone の Teams で 輪は 回るのに カートに 入るだけ → watchHoldPress（下）に まとめた
if (usualBtn) {
  watchHoldPress(usualBtn, ORDER_HOLD_MS, () => {
    // 長押しが 決まった：カートに入れた お知らせは 出さず 注文まで
    // カード320（11/25 役の通し「いつもの を 2回 長押しすると 半分だけ 注文され、気づけない」）：
    //   ① いつもの は 全部 入るときだけ 注文する（一部しか 入らないなら カートを もとに もどし、何も 注文せず わけを 出す）
    //   ② 今日 もう 同じ注文（いつもの）が あれば、すぐ 注文せず 知らせる（10秒の うちに もう一度 長押しで 注文）
    const last = lastOrderOf(OrderData.getUser());
    if (!last) return;
    const kinds = new Set(last.items.map((l) => l.id)).size;
    const snap = { ...cart };
    const restore = () => {
      for (const k of Object.keys(cart)) delete cart[k];
      Object.assign(cart, snap);
      rememberCart();
      for (const it of items) showItem(it);
      showTotal();
    };
    // 注文の あと：カートに 前から あった 品を もどす（いつもの は 注文した ので カートには のこらない）
    const putBack = () => {
      for (const k of Object.keys(snap)) cart[k] = (cart[k] || 0) + snap[k];
      rememberCart();
      for (const it of items) showItem(it);
      showTotal();
    };
    for (const k of Object.keys(cart)) delete cart[k]; // カード369：いつもの だけを 注文する（前から あった 品は よける）
    const added = addUsual(true);
    if (!(added > 0) || usualMissed) {
      const missedWhy = usualMissed ? usualMissed.why : "";
      restore();
      const why = missedWhy || "売り切れ など";
      const head = /個まで/.test(why) ? "1日" + MAX_PER_ITEM + "個までなので" : /売り切れ/.test(why) ? why.replace(/は 売り切れです.*$/, "が 売り切れなので") : "";
      // カード369：長押しは いつもの だけ 注文する ので、カートの 中身は 数えない（前の「カートに 入っている 〇個も 数えます」は 出さない）
      // カード406：締め切り・止めた日 などは「⛔ ただいま注文できません」を 頭に（ページの 赤い 帯が カートに かくれても わけが 分かる）
      const shut406 = cartClosedWhy();
      usualSay(shut406
        ? "⛔ ただいま注文できません（" + shut406 + "）。いつもの（" + kinds + "品）は 入りません。何も 注文していません（カートは 前の まま）"
        : "⛔ " + (head ? head + " " : "") + "いつもの（" + kinds + "品）は 入りません。何も 注文していません" + (head ? "" : "（" + why + "）") + "（カートは 前の まま）");
      return;
    }
    const today = toKey(new Date());
    const sig = (o) => o.items.map((l) => l.id + "|" + (l.size || "") + "|" + l.qty).sort().join(",");
    const same = OrderData.getOrdersByPerson(OrderData.getUser()).find((o) => o.date === today && o.status !== OrderData.STATUS.canceled && sig(o) === sig(last));
    if (same && Date.now() > usualAgainUntil) {
      restore();
      usualAgainUntil = Date.now() + 10000;
      usualSay("⚠ 今日 もう 同じ注文が あります" + (typeof same.no === "number" ? "（No." + same.no + "）" : "") + "。もう一度 頼むときは 10秒の うちに もう一度 長押し");
      return;
    }
    usualAgainUntil = 0;
    if (!(countCart().count > 0)) { restore(); return; }
    lastMessage = "";
    if (orderNow()) {
      putBack(); // カード369：前から あった 品を カートに もどす
      // カード285：一部だけ 入って 注文した ときは「注文済み」と「入りきらなかった わけ」を 1つの 帯に
      if (usualMissed) showCartAlert(lastMessage + "。⚠ " + usualMissed.qty + "つは 入りきりませんでした" + (usualMissed.why ? "：" + usualMissed.why : ""));
      return;
    }
    // 注文が 止まった（カード283）：注意事項の 窓を 出した ときは その 窓の あと。ほかは わけを はっきり
    const dlg = document.getElementById("notice-dialog");
    // 注意事項の 窓の あとで 注文する：窓の 間は カートに いつもの だけ（確定で いつもの だけ 注文）。窓が 閉じたら 前から あった 品を もどす
    if (dlg && dlg.open) { dlg.addEventListener("close", putBack, { once: true }); return; }
    restore(); // カード369：入らなかったら カートは 長押しの 前の まま
    const why = lastMessage.replace(/^[⚠⛔]\uFE0F?\s*/, "");
    usualSay("⚠ 注文できませんでした：" + (why || "わけが 分かりません") + "（カートは 前の まま）");
  }, () => addUsual());
  usualBtn.setAttribute("aria-description", "長押しで そのまま注文");
  usualBtn.style.setProperty("--usual-hold-ms", ORDER_HOLD_MS / 1000 + "s");
}

// ---- 長押しの しくみ（カード281・11/23 21時 iPad・iPhone の Teams で 長押しが カートに入るだけ）----
// iOS（WebKit）は 指の 長押しの とちゅう（0.5秒くらい）で pointercancel を 出すことが あり、pointer の できごとで はかると タイマーが 止まって、
// はなした ときの click で「タップ」に なっていた（輪の CSS の 動きは 続いて 見えた）。
// → 指は touchstart〜touchend で 時間を はかる（touchstart で preventDefault：字の えらび・長押しの メニュー・あとの click を 出さない）。
//   マウス・ペンは pointer の できごと。長押しが 決まった あとの click・指の あとの click は 使わない。キーボード（click の detail 0）は タップ
// onHold：長押しが 決まった（ms）／onTap(e)：タップ（e は click の できごと。指の タップでは 無し）
function watchHoldPress(el, ms, onHold, onTap) {
  let timer = 0;
  let sx = 0;
  let sy = 0;
  let fired = false;
  let touching = false;
  let lastTouchEnd = 0;
  el.style.setProperty("-webkit-user-select", "none");
  el.style.setProperty("user-select", "none");
  el.style.setProperty("-webkit-touch-callout", "none");
  el.style.touchAction = "none";
  let holdTone = () => {}; // 長押しの 間の 音を 止める（カード282）
  const stop = () => {
    if (timer) clearTimeout(timer);
    timer = 0;
    el.classList.remove("is-holding");
    holdTone();
    holdTone = () => {};
  };
  const begin = (x, y) => {
    fired = false;
    sx = x;
    sy = y;
    el.classList.remove("is-holding"); // 輪を はじめから 回す
    void el.offsetWidth;
    el.classList.add("is-holding");
    if (timer) clearTimeout(timer);
    holdTone();
    holdTone = playSound("hold", { ms }) || (() => {});
    timer = setTimeout(() => {
      timer = 0;
      el.classList.remove("is-holding");
      holdTone();
      holdTone = () => {};
      playSound("holdDone");
      fired = true;
      onHold();
    }, ms);
  };
  const moved = (x, y) => Math.abs(x - sx) > 12 || Math.abs(y - sy) > 12;
  // 指
  el.addEventListener("touchstart", (e) => {
    if (e.touches && e.touches.length > 1) return;
    e.preventDefault();
    touching = true;
    const t = (e.touches && e.touches[0]) || e;
    begin(t.clientX || 0, t.clientY || 0);
  }, { passive: false });
  el.addEventListener("touchmove", (e) => {
    const t = e.touches && e.touches[0];
    if (touching && timer && t && moved(t.clientX, t.clientY)) stop(); // 動かした ＝ 長押しに しない
  }, { passive: true });
  el.addEventListener("touchend", (e) => {
    if (!touching) return;
    e.preventDefault();
    touching = false;
    lastTouchEnd = Date.now();
    const tap = !!timer && !fired; // 決まる前に はなした ＝ タップ
    stop();
    if (tap) onTap();
  }, { passive: false });
  el.addEventListener("touchcancel", () => { touching = false; stop(); });
  // マウス・ペン（指の pointer の できごとは 見ない・iOS の pointercancel で 止めない）
  el.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch" || touching) return;
    if (e.button !== 0) return;
    begin(e.clientX, e.clientY);
  });
  el.addEventListener("pointermove", (e) => { if (e.pointerType !== "touch" && timer && moved(e.clientX, e.clientY)) stop(); });
  for (const type of ["pointerup", "pointerleave", "pointercancel"]) el.addEventListener(type, (e) => { if (e.pointerType !== "touch" && !touching) stop(); });
  el.addEventListener("contextmenu", (e) => e.preventDefault());
  el.addEventListener("click", (e) => {
    if (Date.now() - lastTouchEnd < 1000) return; // 指で 押した あとの click（touchend で もう 決めた）
    if (fired) { fired = false; return; } // 長押しが 決まった あと
    onTap(e);
  });
}

// ---- 下へ スクロールしたら「いつもの」を かくす・上へ もどしたら 出す（カード276・11/23 19時 先生）----
// iPhone では 上の帯が 3行（見出し／いつもの／日付・🔍・⚙️）に なるので。見出しは いつも のこす。iPad・PC も 同じ
// SharePoint・Teams の 中では ページの スクロールが ほかの 箱なので、どの 箱の スクロールでも 受け取る（capture）
if (usualBtn) {
  const lastTop = new WeakMap();
  // かくす・出すと 帯の 高さが かわり、ブラウザが スクロールの 位置を ずらす（scroll anchoring）。それを 上・下の スクロールと
  // まちがえて 出す・かくすを くり返さないように、かえた あと 0.4秒は 見ない（そのあとの 位置を 新しい はじめに する）
  let quietUntil = 0;
  let lastBox = null;
  const topOf = (box) => (box === window ? window.scrollY : box.scrollTop || 0);
  const flip = (hide) => {
    if (usualBtn.classList.contains("is-scroll-hidden") === hide) return;
    usualBtn.classList.toggle("is-scroll-hidden", hide);
    quietUntil = Date.now() + 400;
    // 見ない 間に いちばん上まで もどして 止まったときも 出す（0.4秒の あとに もう一度 見る）
    setTimeout(() => {
      if (lastBox && topOf(lastBox) < 40) usualBtn.classList.remove("is-scroll-hidden");
      if (lastBox) lastTop.set(lastBox, topOf(lastBox));
    }, 420);
  };
  const onScroll = (e) => {
    const box = e.target && e.target.nodeType === 1 ? e.target : document.scrollingElement || document.documentElement;
    if (box && box.closest && box.closest("#order-total")) return; // カートの 中の スクロールは 見ない
    const top = topOf(box);
    lastBox = box;
    const before = lastTop.has(box) ? lastTop.get(box) : top;
    lastTop.set(box, top);
    if (Date.now() < quietUntil) return;
    if (usualBtn.classList.contains("is-holding")) return; // 長押しの とちゅうは そのまま
    if (top > before + 8 && top > 120) flip(true);
    else if (top < before - 8 || top < 40) flip(false);
  };
  document.addEventListener("scroll", onScroll, true);
}

// 保存した注文を並べる
function showHistory() {
  showReceiptBand(); // カード300：いちばん上の 控えの帯
  updateDoneWindow(); // カード300：番号が 決まったら 窓も 出しなおす
  showUsual(); // いつもの も いっしょに出しなおす（カード113）
  showMonthReceipt(); // 今月の注文も いっしょに出しなおす（カード84）
  showPoints(); // ポイントも いっしょに出しなおす（カード99）
  const list = document.getElementById("history-list");
  if (!list) return; // 「注文したもの」の場所が無いページ
  list.innerHTML = "";
  // data.js に「この人の注文をちょうだい」と頼む（カード108：ぜんぶではなく 要る分だけ）
  // 前提：ログイン中なら その人の注文、ログインしていないときは 名前の無い注文（このブラウザで ログインせずに頼んだ分）
  const user = OrderData.getUser();
  const orders = user ? OrderData.getOrdersByPerson(user) : OrderData.getOrders().filter((o) => !o.person);
  if (orders.length === 0) {
    const li = document.createElement("li");
    li.textContent = "まだありません";
    list.appendChild(li);
    return;
  }
  const logs = {}; // 日ごとの 状態の記録（取り消しの わけ・カード290）
  for (const o of orders) {
    const li = document.createElement("li");
    const shopName = SHOP_NAMES[o.shop] || "お弁当"; // 前に保存した注文（お店が書いていない）はお弁当
    li.dataset.status = o.status;
    // 控えの番号（その日の通し番号。受け取りのときに見せる）
    // 控えの窓（receipt-dialog）がある画面では、押すと 控えと QR を大きく出す（カード106）
    const no = document.createElement(receiptDialog ? "button" : "span");
    no.className = "history-no";
    no.textContent = "No." + o.no;
    if (receiptDialog) {
      no.type = "button";
      no.setAttribute("aria-label", "No." + o.no + " の控えと QR を見る");
      no.addEventListener("click", () => openReceipt(o));
    }
    li.append(no, " ");
    const text = document.createElement("span");
    text.className = "history-text";
    // 品の名前の後ろに「大盛り」などの札（普通・量なしは付けない）
    text.append(toJapanese(o.date) + "【" + shopName + "】：");
    o.items.forEach((l, i) => {
      if (i > 0) text.append("、");
      appendName(text, l.name, l.size);
      text.append("×" + l.qty);
    });
    text.append("（" + priceText(o) + "）"); // カード314：200円引きは 引いたあと
    // 今の状態（未払い・支払済・受け取り済・取り消し ※名前は仮）
    const status = document.createElement("span");
    status.className = "history-status";
    status.textContent = o.status;
    li.append(text, " ", status);
    // カード398：🧪 練習の 注文には しるし（本当の 注文と まちがえない）
    if (isPractice398(o)) {
      li.dataset.practice = "1";
      const pr = document.createElement("span");
      pr.className = "history-practice";
      pr.textContent = "🧪 練習";
      pr.style.cssText = "display:inline-block;margin-left:6px;padding:0 8px;border-radius:999px;background:#efe6f7;color:#5b2a86;font-weight:bold;white-space:nowrap;";
      li.append(" ", pr);
    }
    // 取り消しの わけ（カード290 ②：締め切りの あと・止まっていた・売り切れ・1日3個・事務室 など。自分で 取り消した ときは 出さない）
    if (o.status === OrderData.STATUS.canceled) {
      const why = cancelWhy(o, logs);
      if (why) {
        const w = document.createElement("span");
        w.className = "history-why";
        w.textContent = "（" + why + "）";
        li.append(" ", w);
      }
    }
    // まだ払っていない注文だけ、取り消せる（元の注文は消さず、「取り消し」の行を足す）
    // 今日の分は、取り消しのしめ切り（CANCEL_DEADLINE）を過ぎたら「取り消す」を出さない
    // カード322（11/25 役の通し「取り消しが 1回 押すだけで 決まる。取り消しますか？ も もどす も 無い」）：
    //   ① 押すと その行に 確かめ（品・量・番号）［取り消す］［やめる］② 決めたら 5秒「⏳ 取り消します［もとにもどす］」→ 5秒 たったら 本当に 取り消す
    if (o.status === OrderData.STATUS.unpaid && cancelPending[o.id]) {
      const wait = document.createElement("span");
      wait.className = "history-cancel-wait";
      wait.textContent = "⏳ 5秒で 取り消します ";
      const undo = document.createElement("button");
      undo.type = "button";
      undo.className = "history-cancel-undo";
      undo.textContent = "もとにもどす";
      undo.addEventListener("click", () => {
        clearTimeout(cancelPending[o.id]);
        delete cancelPending[o.id];
        showToast("取り消しを やめました");
        showHistory();
      });
      wait.appendChild(undo);
      li.append(" ", wait);
    } else if (o.status === OrderData.STATUS.unpaid && canCancel(o) && cancelAsk === o.id) {
      const ask = document.createElement("span");
      ask.className = "history-cancel-ask";
      ask.setAttribute("role", "alertdialog");
      ask.textContent = (typeof o.no === "number" ? "No." + o.no + " " : "") + o.items.map((l) => l.name + (OrderData.SIZE_NAMES && OrderData.SIZE_NAMES[l.size] ? "（" + OrderData.SIZE_NAMES[l.size] + "）" : "") + " ×" + l.qty).join("・") + " を 取り消しますか？ ";
      const yes = document.createElement("button");
      yes.type = "button";
      yes.className = "history-cancel history-cancel-yes";
      yes.textContent = "取り消す";
      yes.addEventListener("click", () => {
        cancelAsk = null;
        if (!canCancel(o)) { cancelOrder(o); return; } // しめ切りを すぎた（わけを 出す）
        cancelPending[o.id] = setTimeout(() => { delete cancelPending[o.id]; cancelOrder(o, true); }, CANCEL_UNDO_MS);
        showHistory();
      });
      const no = document.createElement("button");
      no.type = "button";
      no.className = "history-cancel-no";
      no.textContent = "やめる";
      no.addEventListener("click", () => { cancelAsk = null; showHistory(); });
      ask.append(yes, " ", no);
      li.append(" ", ask);
    } else if (o.status === OrderData.STATUS.unpaid && canCancel(o)) {
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.className = "history-cancel";
      cancel.textContent = "取り消す";
      cancel.addEventListener("click", () => { cancelAsk = o.id; showHistory(); });
      li.append(" ", cancel);
    }
    list.appendChild(li);
  }
  showCancelWindow(orders, logs); // カード290：まだ 見ていない 取り消しは 赤い 窓で
}

// ---- ⛔ 取り消しの 赤い 窓（カード290・11/24 17:5x ロールプレイ「売り切れで 取り消しに なったのに 小さくて 気づかない」
//      先生「お昼に 弁当が 無いのが いちばん 困る。僕の 弁当は どこですか、に なる」）----
// 自分が 取り消したのでは ない 取り消し（売り切れ・締め切り・止めた・1日3個・事務室・弁当屋さん）が あって、まだ 見ていなければ
// 画面の いちばん手前に 大きな 赤い 窓（cancel-dialog・全画面）を 出す。「ほかの品を えらぶ」「とじる」で とじるまで 消えない。
// 見たら その人の 設定（cancel-seen）に おぼえる → 開きなおしても 見ていない 取り消しが あれば もう一度 出る
// ほかの 窓（注意書き・確認・量）が 開いている間は 出さない（次に 出しなおす ときに 出す）。見た目は いちばん少し（🎨デザイン へ）
const CANCEL_SEEN_MAX = 200; // おぼえる 数（古い 分から わすれる）
function cancelSeen() {
  try { return JSON.parse(OrderData.getSetting(noticeKey("cancel-seen")) || "[]"); } catch (e) { return []; }
}
function cancelLine(o, logs) {
  const why = cancelReasonKey(o, logs);
  if (!why) return "";
  const [y, m, d] = o.date.split("-").map(Number);
  const day = m + "/" + d + "（" + WEEK[new Date(y, m - 1, d).getDay()] + "）";
  // カード327：どの 注文か 分かるように「No.5 かつカレー 大盛り ×2」（普通は 量を 書かない・1つなら 数を 書かない）
  const names = (receiptNo(o) ? receiptNo(o) + " " : "") + (o.items.map((l) => l.name ? l.name + (l.size && l.size !== "normal" && OrderData.SIZE_NAMES && OrderData.SIZE_NAMES[l.size] ? " " + OrderData.SIZE_NAMES[l.size] : "") + (Number(l.qty) > 1 ? " ×" + l.qty : "") : "").filter(Boolean).join("・") || "お弁当");
  const tail = why === "売り切れ" ? "は 売り切れで 取り消しに なりました"
    : why === "締め切り" ? "は 受付の 時間（" + ORDER_OPEN.replace(/^0/, "") + "〜" + ORDER_DEADLINE + "）の 外に 届いたので 入りませんでした"
    : why === "止めた" ? "は その日の 注文が 止まっていたので 入りませんでした"
    : why === "1日3個" ? "は 1日 " + MAX_PER_ITEM + "個を こえたので 入りませんでした"
    : "は " + why + "が 取り消しました";
  return "⛔ " + day + " " + names + tail;
}
function showCancelWindow(orders, logs) {
  if (!OrderData.getSetting || !OrderData.setSetting || !OrderData.getUser()) return;
  // ほかの 窓が 開いている（カード363：引換券〔pickup-dialog〕は 別。取り消しが あれば 引換券を 閉じて 赤い 窓を 出す）
  if ([...document.querySelectorAll("dialog[open]")].some((d) => d.id !== "pickup-dialog")) return;
  const seen = cancelSeen();
  const todayKey = toKey(new Date());
  const fresh = orders.filter((o) => o.status === OrderData.STATUS.canceled && o.date >= todayKey && seen.indexOf(o.id) < 0)
    .map((o) => ({ o, text: cancelLine(o, logs) })).filter((x) => x.text);
  if (fresh.length === 0) return;
  // カード367（11/26 本物の通し 1.25：開いた だけで 前に 事務室が 取り消した 4件が 画面いっぱいの「できませんでした」に 出た）：
  // ・いま この 画面で 押した 注文（lastSubmitted）が 取り消された → 画面いっぱいの 赤い 窓「❌ 注文できませんでした」（Esc では 閉じない）
  // ・それ以外（前に 事務室・弁当屋さん・売り切れ などで 取り消された 分）→ 小さめの 窓「🔔 事務室が 取り消しました」。出した ときに 見たことに する（1回だけ）
  const now = !!lastSubmitted && fresh.some((x) => lastSubmitted.ids.indexOf(x.o.id) >= 0);
  const pk = document.getElementById("pickup-dialog");
  if (now && pk && pk.open) pk.close();
  if (!now && pk && pk.open) return; // 引換券を 見せている 間は 前の 知らせで じゃましない（次の 出しなおしで 出す）
  let dlg = document.getElementById("cancel-dialog");
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.id = "cancel-dialog";
    dlg.className = "cancel-dialog";
    dlg.setAttribute("aria-labelledby", "cancel-title");
    // Esc で 閉じないのは 画面いっぱいの とき だけ（data-block）
    dlg.addEventListener("cancel", (e) => { if (dlg.dataset.block === "1") e.preventDefault(); });
    document.body.appendChild(dlg);
  }
  dlg.dataset.block = now ? "1" : "";
  dlg.dataset.kind = now ? "now" : "before";
  // いちばん少しの 見た目。きれいにするのは 🎨デザイン。display は 書かない（書くと とじていても 見えてしまう）。ならべ方は 中の 箱（cancel-box）
  dlg.style.cssText = now
    ? "width:100%;max-width:100%;height:100%;max-height:100%;margin:0;padding:24px 20px;border:none;background:#b3261e;color:#fff;box-sizing:border-box;text-align:center;"
    : "width:calc(100% - 32px);max-width:520px;margin:auto;padding:20px;border:3px solid #b3261e;border-radius:16px;background:#fff;color:#7a1712;box-sizing:border-box;text-align:center;";
  dlg.innerHTML = "";
  const title = document.createElement("h2");
  title.id = "cancel-title";
  title.className = "cancel-title";
  title.style.cssText = now ? "margin:0;font-size:28px;line-height:1.3;" : "margin:0;font-size:22px;line-height:1.3;";
  const byOffice = fresh.every((x) => cancelReasonKey(x.o, logs) === "事務室");
  title.textContent = now ? "❌ 注文できませんでした（キャンセルされました）" // カード363：先生の ことば
    : byOffice ? "🔔 事務室が 取り消しました" : "🔔 取り消しに なった 注文が あります";
  let cartBack = null; // カード363：いま 送った 注文が 取り消されて カートを もどした とき
  if (lastSubmitted && lastSubmitted.restored) {
    cartBack = document.createElement("p");
    cartBack.className = "cancel-cart-back";
    cartBack.style.cssText = "margin:0;font-size:18px;";
    cartBack.textContent = "カートは もとに もどしました。えらびなおして もう一度 注文してね";
  }
  const ul = document.createElement("ul");
  ul.className = "cancel-list";
  ul.style.cssText = "list-style:none;margin:0;padding:0;font-size:20px;line-height:1.5;font-weight:bold;";
  for (const x of fresh) {
    const li = document.createElement("li");
    li.textContent = x.text;
    ul.appendChild(li);
  }
  const btns = document.createElement("div");
  btns.className = "cancel-actions";
  btns.style.cssText = "display:flex;gap:12px;justify-content:center;flex-wrap:wrap;";
  const pick = document.createElement("button");
  pick.type = "button";
  pick.id = "cancel-pick";
  pick.textContent = "ほかの品を えらぶ";
  pick.style.cssText = "font-size:20px;padding:12px 20px;border-radius:12px;border:none;background:#fff;color:#b3261e;font-weight:bold;";
  const close = document.createElement("button");
  close.type = "button";
  close.id = "cancel-close";
  close.textContent = "とじる";
  close.style.cssText = now
    ? "font-size:20px;padding:12px 20px;border-radius:12px;border:2px solid #fff;background:transparent;color:#fff;font-weight:bold;"
    : "font-size:18px;min-height:44px;padding:8px 20px;border-radius:12px;border:2px solid #b3261e;background:#fff;color:#b3261e;font-weight:bold;";
  if (!now) pick.style.cssText = "font-size:18px;min-height:44px;padding:8px 20px;border-radius:12px;border:none;background:#b3261e;color:#fff;font-weight:bold;";
  // カード327：しめ切りの あと（今日は もう 頼めない）は「ほかの品を えらぶ」を 出さず、わけを 出す
  const shut = cartClosedWhy();
  let shutNote = null;
  if (shut) {
    shutNote = document.createElement("p");
    shutNote.id = "cancel-shut";
    shutNote.style.cssText = "margin:0;font-size:18px;font-weight:bold;";
    shutNote.textContent = shut + "（ほかの品も 今日は 頼めません）";
    btns.append(close);
  } else btns.append(pick, close);
  const box = document.createElement("div");
  box.className = "cancel-box";
  box.style.cssText = (now ? "min-height:100%;" : "") + "display:flex;flex-direction:column;justify-content:center;gap:16px;";
  if (!now) ul.style.fontSize = "17px";
  box.append(title, ul);
  if (cartBack) box.append(cartBack);
  if (shutNote) box.append(shutNote);
  box.append(btns);
  dlg.appendChild(box);
  const remember = () => {
    const ids = cancelSeen().concat(fresh.map((x) => x.o.id)).slice(-CANCEL_SEEN_MAX);
    OrderData.setSetting(noticeKey("cancel-seen"), JSON.stringify(ids));
  };
  close.addEventListener("click", () => { remember(); dlg.close(); });
  pick.addEventListener("click", () => {
    remember();
    dlg.close();
    // その日を えらべるなら その日に して、メニューの いちばん上へ
    const day = fresh[0].o.date;
    const btn = document.querySelector('#date-list .date[data-date="' + day + '"]');
    if (btn && btn.getAttribute("aria-disabled") !== "true") selectDate(day);
    const top = document.getElementById("menu") || document.querySelector("main");
    if (top && top.scrollIntoView) top.scrollIntoView({ block: "start" });
  });
  // 画面いっぱい（いま 押した 注文）は Esc で とじない（上の data-block）。前の 取り消しの 知らせは 出した ときに 見たことに する（1回だけ・カード367）
  if (!now) remember();
  try { dlg.showModal(); } catch (e) { dlg.setAttribute("open", ""); }
  try { playSound("remove"); } catch (e) { /* 音が 出ない 端末 */ }
}

// ---- 🎫 控えの番号を いちばん目立つ所に（カード300・11/24 17:3x 先生「控えの番号が 下の方で パッと分からない。受け取りの時に『13番』と言って お金を払う」）----
// ① 注文できたら 大きな窓（done-dialog）「✅ 注文できました　13番　11/25（水）チキン南蛮弁当 ほか」→「とじる」。
//    本物では 番号は 送り終わってから 決まる（NO_PENDING）→ 決まるまで「番号を 受け取り中…」、決まったら 窓を 出しなおす
// ② いちばん上に 次に 受け取る日の 控えの帯（receipt-band）「🎫 今日の控え 13番（〇〇弁当 ほか）」／「🎫 あした 11/25 の控え 13番」。
//    押すと「注文したもの」へ。受け取り済・取り消し・来なかった の 注文は 出さない（ぜんぶ 受け取ったら 帯は 消える）
// 事務室の「代わりに注文」の分も 本人の 注文として 出る（getOrdersByPerson・246）。見た目は いちばん少し（🎨デザイン へ）
var doneIds = []; // var：はじめの showHistory（この行より 先に 動く）でも こわれないように
// カード328：控えの番号は どこでも「No.5」の形（窓・帯・注文したもの・控えの窓 で そろえる）
// カード314：承認された 200円引き（OrderData.getPointDiscounts）が ある 注文は「600円 → ポイント −200円で 400円」
function priceText(o) {
  const d = OrderData.getPointDiscounts ? OrderData.getPointDiscounts()[o.id] || 0 : 0;
  const yenOf = (n) => Number(n || 0).toLocaleString("ja-JP") + "円";
  return d ? yenOf(o.totalPrice) + " → ポイント −" + yenOf(d) + "で " + yenOf(Math.max(0, o.totalPrice - d)) : yenOf(o.totalPrice);
}
function receiptNo(o) {
  const n = Number(o.no);
  return Number.isFinite(n) && n > 0 ? "No." + n : "";
}
// カード398（役の通し 5回目 B3）：🧪 練習の 注文（isPracticeOrder）
const isPractice398 = (o) => !!(OrderData.isPracticeOrder && OrderData.isPracticeOrder(o));
// 控え（帯・窓・受け取りの画面）は、本当の 注文が あれば 本当の 分だけ。練習の 分だけの ときは 練習の 控えを 出す（カード363：練習でも 控えの 番号・受け取りの画面を ためせる）
function realFirst398(list) {
  return list.some((o) => !isPractice398(o)) ? list.filter((o) => !isPractice398(o)) : list;
}
// その日に まだ 受け取っていない 自分の注文（帯と 窓で 同じ 数え方）
function liveOrdersOn(date) {
  const user = OrderData.getUser();
  const mine = user && OrderData.getOrdersByPerson ? OrderData.getOrdersByPerson(user) : [];
  const S = OrderData.STATUS;
  return realFirst398(mine.filter((o) => o.date === date && o.status !== S.received && o.status !== S.canceled && o.status !== S.noshow));
}
function dayLabel(date) {
  const [y, m, d] = date.split("-").map(Number);
  const today = toKey(new Date());
  const t = new Date();
  const tomorrow = toKey(new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1));
  const md = m + "/" + d;
  return date === today ? "今日" : date === tomorrow ? "あした " + md : md + "（" + WEEK[new Date(y, m - 1, d).getDay()] + "）";
}
function itemsText(list) {
  const names = [];
  for (const o of list) for (const l of o.items) if (l.name && names.indexOf(l.name) < 0) names.push(l.name);
  return names.length ? names[0] + (names.length > 1 ? " ほか" : "") : "";
}
function bigNo(nos) {
  const s = document.createElement("strong");
  s.className = "receipt-no";
  s.style.cssText = "font-size:2em;line-height:1.1;";
  s.textContent = nos.length ? nos.join("・") : "番号を 受け取り中…";
  if (!nos.length) s.style.fontSize = "1.2em";
  return s;
}
// カード343：受け取りの画面の 品は「［CC］かつカレー 普通 ×2」（食札と 同じ 記号を わくつきで 太く・1品ずつ 折りかえさない）
function pickupItemHtml(l) {
  const m = OrderData.getMenu().find((x) => x.id === l.id);
  const code = m && m.code ? '<span class="pickup-code" style="display:inline-block;margin-right:.3em;padding:0 .3em;font-size:1.15em;font-weight:900;line-height:1.2;border:3px solid currentColor;border-radius:6px;">' + escapeHtml(m.code) + "</span>" : "";
  const size = l.size && l.size !== "none" && OrderData.SIZE_NAMES && OrderData.SIZE_NAMES[l.size] ? " " + OrderData.SIZE_NAMES[l.size] : "";
  return '<span class="pickup-item" style="display:inline-block;white-space:nowrap;">' + code + escapeHtml(l.name) + size + " ×" + l.qty + "</span>";
}
// ---- 🎫 受け取りの画面（カード335・11/25 13時 弁当屋さんの 責任者の方・生徒・先生の 立ち話「口で 番号は NG・画面を 見せる 形なら いけるかも」）----
// 13:1x 先生「画面の いちばん手前に ポップアップ。大きく 見やすく、画面全面に」
// ・控えの帯（receipt-band）の となりの「🎫 受け取りの画面」→ いちばん手前に 画面いっぱいの 窓（pickup-dialog）。とじるボタンは 小さく 右上の 角
// ・弁当屋さんが 見るのは ①今日の 日付と 曜日 ②控えの番号 ③品と量 の 3つ（大きい 順に）
// ・写真（スクリーンショット）で ない ことが 分かる 動く しるし：【案】PICKUP_MARK
//     "clock"  … 今の 時刻が 秒まで 動く
//     "stripe" … その日の 色の 帯が 横に 流れる（色は 日ごとに かわる）
//     "both"   … 両方（はじめ）。?pickupmark=clock・stripe・both や スイッチ.html で 切りかえ（生徒が 選ぶ）
// ・今日の 分で ない／受け取り済・取り消し の あとは 灰色で「この控えは 使えません」（開いた まま 日が かわっても 1秒ごとに 見なおす）
const PICKUP_MARK = "both";
const pickupMark = pick("PICKUP_MARK", "pickupmark", ["clock", "stripe", "both"], PICKUP_MARK);
// その日の 色（日ごとに かわる。同じ日は どの 端末でも 同じ 色）
// カード338（11/25 役の通し 2回目「となりの日と ほとんど 同じ 色」）：1日ごとに 色相を 137.5度（黄金角）ずつ まわす
// → となりの日とは いつも 大きく ちがう 色（2日・3日 はなれても 重なりにくい）。同じ日は どの 端末でも 同じ
function pickupHue(date) {
  const [y, m, d] = date.split("-").map(Number);
  const n = Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  return Math.round((n * 137.508) % 360);
}
// 今日の 受け取れる 控え（まだ 受け取って いない・取り消して いない 今日の 注文）
function pickupOrders() {
  const user = OrderData.getUser();
  const S = OrderData.STATUS;
  const today = toKey(new Date());
  const mine = user && OrderData.getOrdersByPerson ? OrderData.getOrdersByPerson(user) : [];
  return realFirst398(mine.filter((o) => o.date === today && o.status !== S.received && o.status !== S.canceled && o.status !== S.noshow));
}
let pickupTimer = 0;
function openPickup() {
  let dlg = document.getElementById("pickup-dialog");
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.id = "pickup-dialog";
    dlg.className = "pickup-dialog";
    dlg.setAttribute("aria-labelledby", "pickup-date");
    // 画面いっぱい（まわりは 見えない）。きれいに するのは 🎨デザイン
    dlg.style.cssText = "width:100%;max-width:100%;height:100%;max-height:100%;margin:0;padding:0;border:none;background:#fff;color:#111;box-sizing:border-box;";
    dlg.addEventListener("close", () => { clearInterval(pickupTimer); pickupTimer = 0; pickupJustOrdered = false; });
    document.body.appendChild(dlg);
  }
  renderPickup(dlg, true);
  if (!dlg.open) { try { dlg.showModal(); } catch (e) { dlg.setAttribute("open", ""); } }
  clearInterval(pickupTimer);
  pickupTimer = setInterval(() => renderPickup(dlg, false), 1000);
}
function renderPickup(dlg, full) {
  const now = new Date();
  const today = toKey(now);
  const list = pickupOrders();
  const ok = list.length > 0;
  const hue = pickupHue(today);
  const pad = (n) => String(n).padStart(2, "0");
  if (full || dlg.dataset.day !== today || dlg.dataset.ok !== String(ok) || dlg.dataset.ids !== list.map((o) => o.id + o.no).join()) {
    dlg.dataset.day = today;
    dlg.dataset.ok = String(ok);
    dlg.dataset.ids = list.map((o) => o.id + o.no).join();
    const [, m, d] = today.split("-").map(Number);
    const showStripe = pickupMark !== "clock";
    const showClock = pickupMark !== "stripe";
    dlg.innerHTML =
      '<div class="pickup-box" style="min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:24px 16px 32px;box-sizing:border-box;text-align:center;' + (ok ? "" : "filter:grayscale(1);opacity:.55;") + '">' +
      '<button type="button" id="pickup-close" class="pickup-close" aria-label="とじる" style="position:absolute;top:8px;right:8px;min-width:44px;min-height:44px;padding:0 10px;font:inherit;font-size:14px;border:1px solid #bbb;border-radius:22px;background:#fff;color:#333;cursor:pointer;">✕ とじる</button>' +
      // カード338：帯の 中に 日付の 数字（25日）も
      (showStripe ? '<div class="pickup-stripe" aria-hidden="true" style="width:100%;height:44px;display:flex;align-items:center;justify-content:center;border-radius:22px;background:repeating-linear-gradient(90deg,hsl(' + hue + ',75%,50%) 0 24px,hsl(' + hue + ',75%,82%) 24px 48px);background-size:96px 44px;animation:pickup-flow 1.2s linear infinite;"><span class="pickup-stripe-day" style="padding:0 14px;border:2px solid #111;border-radius:14px;background:#fff;color:#111;font-size:24px;font-weight:900;line-height:32px;">' + d + "日</span></div>" : "") +
      '<p id="pickup-date" class="pickup-date" style="margin:0;font-size:clamp(28px,min(8vw,6vh),64px);font-weight:900;line-height:1.2;">' + m + "月" + d + "日（" + WEEK[now.getDay()] + "）</p>" +
      // カード363：注文した すぐ あとは いちばん上に「✅ 注文できました」
      (ok && pickupJustOrdered ? '<p id="pickup-done" class="pickup-done" style="margin:0;font-size:clamp(22px,5.5vw,36px);font-weight:900;color:#1b5e20;">✅ 注文できました（お昼に この 画面を 見せてね）</p>' : "") +
      // カード378（11/27 先生「3つまでは スクロール しなくても 必ず 1画面に」）：同じ No の 注文（377）は 1つに まとめる
      // （番号 1つ・品は ぜんぶ・払う金額は 合わせて）。字の 大きさは 画面の 高さ（vh）でも おさえる（iPad 横で はみ出さない）
      (ok
        ? pickupGroups(list).map((g) => '<div class="pickup-order"><p class="pickup-no" style="margin:0;font-size:clamp(56px,min(22vw,16vh),168px);font-weight:900;line-height:1;">' + (receiptNo(g[0]) || "番号を 受け取り中") + "</p>" +
          pickupWhoHtml(g) + // カード360：番号の 下に 注文した人と 注文した 時刻（スクショ・ほかの日の 同じ番号を 見分ける）
          '<p class="pickup-items" style="margin:4px 0 0;font-size:clamp(18px,min(5vw,4vh),34px);font-weight:bold;">' + g.flatMap((o) => o.items).map((l) => pickupItemHtml(l)).join("・") + "</p>" + pickupPayHtml(g) + "</div>").join("")
        : '<p class="pickup-ng" style="margin:0;font-size:clamp(28px,7vw,48px);font-weight:900;">この控えは 使えません</p><p style="margin:0;font-size:18px;">今日 受け取る 注文が ありません（受け取り済・取り消し・ほかの日 の 控えは 使えません）</p>') +
      (showClock ? '<p id="pickup-clock" class="pickup-clock" aria-live="off" style="margin:8px 0 0;font-size:clamp(26px,min(7vw,5.5vh),52px);font-weight:900;font-variant-numeric:tabular-nums;color:hsl(' + hue + ',70%,35%);"></p>' : "") +
      "<style>@keyframes pickup-flow{from{background-position:0 0}to{background-position:96px 0}}@media (prefers-reduced-motion: reduce){.pickup-stripe{animation-duration:4s !important}}</style>" +
      "</div>";
    dlg.querySelector("#pickup-close").addEventListener("click", () => dlg.close());
  }
  const clock = dlg.querySelector("#pickup-clock");
  if (clock) clock.textContent = now.getHours() + ":" + pad(now.getMinutes()) + ":" + pad(now.getSeconds());
}
// カード336（11/25 🎤進行「受け取りの画面に 払う金額も」）：番号の 下に「お支払い 1,200円」（字は 品と量より 大きく）
// ・200円引き（314）が ある 注文は「1,200円 − 200円 ＝ 1,000円」・先生（掛け）は「月末に まとめて請求」で 金額は 出さない
// カード360（11/26 生徒「番号の 下に 注文した人の 名前を 書けば 照らし合わせられる」）：「1年1組 3番 生徒A・注文 7:42」
// 名前は 注文に 入っている クラス・番号・名前（無ければ person）。時刻は 注文した 時刻（orderedAt）
// カード378：同じ No の 注文を 1つの かたまりに（番号の まだ 決まらない 注文は 1つずつ）。並びは 前と 同じ（はじめの 注文の 順）
function pickupGroups(list) {
  const groups = [];
  const at = {};
  for (const o of list) {
    const k = receiptNo(o);
    if (k && at[k] !== undefined) groups[at[k]].push(o);
    else { if (k) at[k] = groups.length; groups.push([o]); }
  }
  return groups;
}
function pickupWhoHtml(g) {
  // カード378：かたまり（同じ No の 注文 いくつか）でも よい。名前は はじめの 注文・時刻は 注文した 時刻を ぜんぶ（「注文 7:42・8:05」）
  const group = Array.isArray(g) ? g : [g];
  const o = group[0];
  // カード370：練習中の 注文は「🧪 練習の 注文」と 出す（あとで 事務室が 取り消す）
  const practice = group.some((x) => OrderData.isPracticeOrder && OrderData.isPracticeOrder(x)) ? '<p class="pickup-practice" style="margin:4px 0 0;font-size:clamp(18px,4.5vw,28px);font-weight:900;color:#5b2a86;">🧪 練習の 注文（あとで 事務室が 取り消します）</p>' : "";
  const cls = String(o.personClass || "").trim();
  const num = String(o.personNumber || "").trim();
  const name = String(o.personName || "").trim();
  const who = cls || num || name ? [cls, num ? num + "番" : "", name].filter(Boolean).join(" ") : String(o.person || "").trim();
  const times = group.map((x) => (x.orderedAt ? new Date(x.orderedAt) : null)).filter((t) => t && !isNaN(t)).map((t) => t.getHours() + ":" + String(t.getMinutes()).padStart(2, "0"));
  const at = times.length ? "注文 " + times.join("・") : "";
  const text = [who, at].filter(Boolean).join("・");
  return (text ? '<p class="pickup-who" style="margin:6px 0 0;font-size:clamp(20px,5vw,32px);font-weight:bold;">' + escapeHtml(text) + "</p>" : "") + practice;
}
function pickupPayHtml(g) {
  // カード378：かたまり（同じ No の 注文 いくつか）は 合わせた 金額
  const group = Array.isArray(g) ? g : [g];
  const style = "margin:8px 0 0;font-size:clamp(24px,min(7vw,5vh),46px);font-weight:900;";
  if (group.every((o) => o.buyer === "staff")) return '<p class="pickup-pay" style="' + style + '">月末に まとめて請求</p>';
  const yenOf = (n) => Number(n || 0).toLocaleString("ja-JP") + "円";
  const pays = group.filter((o) => o.buyer !== "staff");
  const total = pays.reduce((s, o) => s + (Number(o.totalPrice) || 0), 0);
  const disc = OrderData.getPointDiscounts ? OrderData.getPointDiscounts() : {};
  const d = pays.reduce((s, o) => s + (disc[o.id] || 0), 0);
  const pay = d ? yenOf(total) + " − " + yenOf(d) + " ＝ " + yenOf(Math.max(0, total - d)) : yenOf(total);
  return '<p class="pickup-pay" style="' + style + '">お支払い ' + pay + "</p>";
}
function escapeHtml(s) {
  const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" };
  return String(s === undefined || s === null ? "" : s).replace(/[&<>"]/g, (c) => map[c]);
}
// 控えの帯の となりに「🎫 受け取りの画面」（今日の 控えが あるときだけ）
function showPickupButton(band, day) {
  let b = document.getElementById("pickup-open");
  const show = !!band && !band.hidden && day === toKey(new Date());
  if (!b && show) {
    b = document.createElement("button");
    b.type = "button";
    b.id = "pickup-open";
    b.className = "pickup-open";
    b.textContent = "🎫 受け取りの画面";
    b.style.cssText = "display:block;width:100%;min-height:48px;margin:0 0 8px;padding:8px 16px;font:inherit;font-size:18px;font-weight:900;border:none;border-radius:12px;background:#1b5e20;color:#fff;cursor:pointer;";
    b.addEventListener("click", openPickup);
    band.after(b);
  }
  if (b) b.hidden = !show;
}
function showReceiptBand() {
  const user = OrderData.getUser();
  const mine = user && OrderData.getOrdersByPerson ? OrderData.getOrdersByPerson(user) : [];
  const today = toKey(new Date());
  const S = OrderData.STATUS;
  const live = realFirst398(mine.filter((o) => o.date >= today && o.status !== S.received && o.status !== S.canceled && o.status !== S.noshow)); // カード398
  let band = document.getElementById("receipt-band");
  if (live.length === 0) { if (band) band.hidden = true; showPickupButton(band, ""); return; }
  const day = live.map((o) => o.date).sort()[0];
  const list = live.filter((o) => o.date === day);
  if (!band) {
    band = document.createElement("button");
    band.type = "button";
    band.id = "receipt-band";
    band.className = "receipt-band";
    band.style.cssText = "display:flex;align-items:center;gap:12px;flex-wrap:wrap;width:100%;margin:0 0 8px;padding:10px 16px;border:2px solid #2e7d32;border-radius:12px;background:#e8f5e9;color:#1b5e20;font-weight:bold;text-align:left;cursor:pointer;";
    band.addEventListener("click", () => {
      const h = document.getElementById("history-list");
      if (h && h.scrollIntoView) h.scrollIntoView({ block: "center" });
    });
    const top = document.querySelector(".bento-main") || document.querySelector("main") || document.body;
    top.insertBefore(band, top.firstChild);
  }
  band.hidden = false;
  band.innerHTML = "";
  const label = document.createElement("span");
  label.textContent = "🎫 " + dayLabel(day) + "の控え";
  const what = document.createElement("span");
  what.className = "receipt-band-what";
  // カード388：同じ No（377）は 1つに 数える。品の 数も 出す（「No.6（チキン南蛮弁当 ほか・品 3つ）」）
  // カード408（役の通し 6回目 B3）：前は 個数を「品 〇つ」と 出していた（かつカレー ×2 が「品 2つ」）→ 品の 数（しゅるい）と 個数を 分ける
  //   2品 以上：「品 3つ」（個数の 方が 多い ときは「品 2つ・3個」）／1品で 2個 以上：「2個」／1品 1個：何も 足さない
  //   前提：品は メニューの 品ごと（同じ 品の 大盛りと 普通は 1品）
  const itemCount = list.reduce((s, o) => s + o.items.reduce((a, l) => a + (Number(l.qty) || 0), 0), 0);
  const kindCount = new Set(list.flatMap((o) => o.items.map((l) => l.id || l.name))).size;
  const countText = kindCount > 1 ? "・品 " + kindCount + "つ" + (itemCount > kindCount ? "・" + itemCount + "個" : "") : itemCount > 1 ? "・" + itemCount + "個" : "";
  what.textContent = itemsText(list) ? "（" + itemsText(list) + countText + "）" : "";
  const nos = [...new Set(list.map(receiptNo).filter(Boolean))];
  band.append(label, bigNo(nos), what);
  if (nos.length > 1) { // カード328：2つ 以上なら「ぜんぶで 2つ」
    const cnt = document.createElement("span");
    cnt.className = "receipt-band-count";
    cnt.textContent = "ぜんぶで " + nos.length + "つ";
    band.insertBefore(cnt, what);
  }
  band.setAttribute("aria-label", label.textContent + " " + (nos.join("・") || "番号を 受け取り中") + " 注文したものを 見る");
  showPickupButton(band, day); // カード335
}
function openDoneWindow() {
  if (!doneIds || !doneIds.length) return;
  let dlg = document.getElementById("done-dialog");
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.id = "done-dialog";
    dlg.className = "done-dialog";
    dlg.setAttribute("aria-labelledby", "done-title");
    dlg.style.cssText = "max-width:520px;width:calc(100% - 32px);padding:24px;border:none;border-radius:16px;text-align:center;";
    dlg.addEventListener("close", () => { doneIds = []; });
    document.body.appendChild(dlg);
  }
  updateDoneWindow(true);
  if (!dlg.open) { try { dlg.showModal(); } catch (e) { dlg.setAttribute("open", ""); } }
}
function updateDoneWindow(force) {
  const dlg = document.getElementById("done-dialog");
  if (!dlg || !doneIds || !doneIds.length || (!dlg.open && !force)) return;
  const all = OrderData.getOrders ? OrderData.getOrders() : [];
  const list = doneIds.map((id) => all.find((o) => o.id === id)).filter(Boolean);
  if (!list.length) return;
  dlg.innerHTML = "";
  const title = document.createElement("h2");
  title.id = "done-title";
  title.style.cssText = "margin:0 0 8px;font-size:22px;color:#1b5e20;";
  title.textContent = "✅ 注文できました";
  // カード328：その日の 控えを ぜんぶ 出す（2回目の 注文でも「No.5・No.6」）。いまの 注文の 番号は 下に 書く
  const newNos = list.map(receiptNo).filter(Boolean);
  const dayNos = liveOrdersOn(list[0].date).map(receiptNo).filter(Boolean);
  for (const n of newNos) if (dayNos.indexOf(n) < 0) dayNos.push(n);
  const no = document.createElement("p");
  no.style.cssText = "margin:8px 0;font-size:24px;";
  no.append(dayLabel(list[0].date) + "の控え ", bigNo(dayNos.length ? dayNos : newNos));
  const now = document.createElement("p");
  now.className = "done-now";
  now.style.cssText = "margin:0 0 8px;font-size:16px;font-weight:bold;";
  now.textContent = dayNos.length > 1 && newNos.length ? "いまの 注文は " + newNos.join("・") + "（ぜんぶで " + dayNos.length + "つ）" : "";
  const what = document.createElement("p");
  what.className = "done-what";
  what.style.cssText = "margin:8px 0 16px;";
  what.textContent = dayLabel(list[0].date) + "の分　" + itemsText(list);
  const hint = document.createElement("p");
  hint.style.cssText = "margin:0 0 16px;font-size:14px;";
  // カード340：13時の 決まり（口で 番号は NG・画面を 見せる）
  hint.textContent = "お昼に いちばん上の「🎫 受け取りの画面」を 見せてね";
  const close = document.createElement("button");
  close.type = "button";
  close.id = "done-close";
  close.textContent = "とじる";
  close.style.cssText = "font-size:18px;padding:10px 28px;border-radius:12px;";
  close.addEventListener("click", () => dlg.close());
  dlg.append(title, no, now, what, hint, close);
  if (!now.textContent) now.remove();
}

// 取り消しの わけの しゅるい（"売り切れ"・"締め切り"・"止めた"・"1日3個"・"事務室"・"弁当屋さん"）。自分で 取り消した ときは ""
function cancelReasonKey(o, logs) {
  if (!OrderData.getDayLog) return "";
  if (!logs[o.date]) logs[o.date] = OrderData.getDayLog(o.date);
  const row = logs[o.date].filter((r) => r.orderId === o.id && r.status === OrderData.STATUS.canceled).sort((a, b) => String(a.at).localeCompare(String(b.at)))[0];
  const by = row ? row.by : "";
  if (by === "締め切り" || by === "止めた" || by === "売り切れ" || by === "事務室" || by === "弁当屋さん") return by;
  if (/個まで$/.test(by)) return "1日3個";
  return "";
}

// その注文の 取り消しの わけ（いちばん はじめの 取り消しの行の「だれが」から・カード290）。自分で 取り消した ときは ""
function cancelWhy(o, logs) {
  if (!OrderData.getDayLog) return "";
  if (!logs[o.date]) logs[o.date] = OrderData.getDayLog(o.date);
  const row = logs[o.date].filter((r) => r.orderId === o.id && r.status === OrderData.STATUS.canceled).sort((a, b) => String(a.at).localeCompare(String(b.at)))[0];
  const by = row ? row.by : "";
  if (by === "締め切り") return "⛔ 受付の 時間（" + ORDER_OPEN.replace(/^0/, "") + "〜" + ORDER_DEADLINE + "）の 外に 届いたので 入りませんでした";
  if (by === "止めた") return "⛔ その日の 注文が 止まっていたので 入りませんでした";
  if (by === "売り切れ") return "⛔ 売り切れで 入りませんでした";
  if (/個まで$/.test(by)) return "⛔ 1日に " + MAX_PER_ITEM + "個を こえたので 入りませんでした";
  if (by === "事務室" || by === "弁当屋さん") return by + "が 取り消しました";
  return "";
}


// 注文を取り消す（data.js に「取り消し」の行を足してもらう）
// confirmed（カード322）：しめ切りの 前に 確かめて 5秒 待った 分は、その間に しめ切りを すぎても 取り消す
function cancelOrder(order, confirmed) {
  // 画面を開いたまま しめ切りを過ぎてから押したとき
  if (!confirmed && !canCancel(order)) {
    showToast(CANCEL_DEADLINE + " を過ぎたので取り消せません。事務室に連絡してね");
    showHistory(); // 「取り消す」を消す
    return;
  }
  if (!OrderData.addStatus(order.id, OrderData.STATUS.canceled)) {
    showMessage("このブラウザでは保存できませんでした");
    return;
  }
  showMessage(toJapanese(order.date) + "の" + (SHOP_NAMES[order.shop] || "お弁当") + "の注文を取り消しました");
  showHistory();
  refreshStock(); // 取り消した分、また注文できるようになる
}

// ---- 来なかった回数と注文の停止（カード97）----
// 開いたときに、受け取りの時刻（data.js の PICKUP_DEADLINE）を過ぎた注文を「来なかった」と数える（data.js が状態の行を足す）
// ログイン中の人が 30日で3回 来なかったときは、上に「お弁当の注文が止まっています…」を出し、注文できないようにする
// （帯 order-stopped が無い画面では、ここで作る。見た目は 🎨デザイン・カード98）
const STOPPED_MESSAGE = "お弁当の注文が止まっています。担任の先生か事務室に話してね";
if (OrderData.markNoShows) OrderData.markNoShows();

function showStopped() {
  const stopped = !!(OrderData.isPersonStopped && OrderData.isPersonStopped(OrderData.getUser()));
  let band = document.getElementById("order-stopped");
  if (!band && stopped) {
    band = document.createElement("p");
    band.className = "order-stopped";
    band.id = "order-stopped";
    band.setAttribute("role", "status");
    band.textContent = STOPPED_MESSAGE;
    const anchor = document.getElementById("order-closed") || document.querySelector("main") || document.body.firstChild;
    anchor.parentNode.insertBefore(band, anchor);
  }
  if (band) band.hidden = !stopped;
}
showStopped();
window.addEventListener("storage", showStopped); // 事務室で解除されたら、すぐ消す

// 日付・注文ボタン・注文したもの は、そのページにあるときだけ動かす
const orderButton = document.getElementById("order-submit");
if (orderButton) attachOrderButton(orderButton); // 長押しで注文（カード102）・?confirm=dialog なら前の確認の窓
// 2分割の画面：お店ごとの「〇〇を注文へ」ボタン
for (const s of ["bento", "pan"]) {
  const go = document.getElementById("cart-" + s + "-go");
  if (go) attachOrderButton(go, s); // 長押しで注文（カード102）
}
if (document.getElementById("date-list")) makeDates(); // 日を選ぶと refreshStock も動く
else refreshStock();         // 日付ボタンが無いページは、いちばん近い日の売り切れを出す
if (document.getElementById("history-list")) showHistory();
// 弁当屋さん・事務室が 状態を変えたら（ほかのタブ・画面）、「注文したもの」（いつもの・今月・ポイントも）を すぐ出しなおす（カード138）
window.addEventListener("storage", (e) => {
  if (e.key && e.key !== "bento-orders" && e.key !== "bento-points") return;
  if (document.getElementById("history-list")) showHistory();
  else showPoints();
});
for (const item of items) showItem(item); // おぼえていたカートの数を、写真カードにも出す（カード91）
showTotal();

// ---- 星の平均と、みんなの感想の窓（カード67）----
// 感想は data.js（OrderData.getReviews）から。1行の形（仮）：{ item, itemName, stars: 1〜5, tags: [...], text?, at }
// ・各カードの「★4.5（2件）」（stars-〇〇）に、その品の星の平均と件数を出す（感想が無い品は「★ー」・is-empty）
// ・押すと review-dialog に、平均・ハッシュタグの数（多い順）・感想の一覧（新しい順・伏せ字を通す）を出す
// ・押しても カートには入らない（写真のボタンとは別のボタン）
// その画面に stars-〇〇 や窓が無いときは、とばす

// 品ごとの感想を集める（例：{ karaage: [感想, 感想…] }。古い順）
function reviewsByItem() {
  const by = {};
  for (const r of OrderData.getReviews()) (by[r.item] || (by[r.item] = [])).push(r);
  return by;
}

// 星の平均（小数1けた。例："4.5"）
function averageOf(list) {
  const sum = list.reduce((s, r) => s + (Number(r.stars) || 0), 0);
  return (sum / list.length).toFixed(1);
}

// 各カードの「★平均（件数）」を出しなおす
function showStars() {
  // 感想を出さないとき（カード202）：星のボタンを かくす（押しても 窓が出ない）
  if (!reviewsOn) {
    for (const item of items) { const b = document.getElementById("stars-" + item.id); if (b) b.style.display = "none"; }
    return;
  }
  const by = reviewsByItem();
  for (const item of items) {
    const btn = document.getElementById("stars-" + item.id);
    if (!btn) continue;
    const list = by[item.id] || [];
    btn.innerHTML = "";
    const avg = document.createElement("span");
    avg.className = "stars-avg";
    btn.appendChild(avg);
    if (list.length === 0) {
      avg.textContent = "★ー";
      btn.classList.add("is-empty");
      btn.setAttribute("aria-label", item.name + "のみんなの感想を見る");
      continue;
    }
    avg.textContent = "★" + averageOf(list);
    const count = document.createElement("span");
    count.className = "stars-count";
    count.textContent = "（" + list.length + "件）";
    btn.appendChild(count);
    btn.classList.remove("is-empty");
    btn.setAttribute("aria-label", item.name + "のみんなの感想（星 " + averageOf(list) + "・" + list.length + "件）を見る");
  }
}

const reviewDialog = document.getElementById("review-dialog");

// その品の感想を、窓に入れて開く
function openReviews(item) {
  const list = (reviewsByItem()[item.id] || []).slice().reverse(); // 新しい順
  const $r = (id) => document.getElementById(id);
  $r("review-dialog-name").textContent = item.name;
  const empty = list.length === 0;
  // 感想が無い品は「まだ感想がありません」だけを出す
  for (const id of ["review-dialog-score", "review-dialog-tags", "review-dialog-list"]) {
    if ($r(id)) $r(id).hidden = empty;
  }
  if ($r("review-dialog-empty")) $r("review-dialog-empty").hidden = !empty;
  if (!empty) {
    const avg = averageOf(list);
    $r("review-dialog-bar").style.setProperty("--avg", avg);
    $r("review-dialog-avg").textContent = "★" + avg;
    $r("review-dialog-count").textContent = "（" + list.length + "件）";
    // ハッシュタグの数（多い順。同じ数なら先に出てきた順）
    const tagCount = {};
    for (const r of list) for (const t of r.tags || []) tagCount[t] = (tagCount[t] || 0) + 1;
    const tags = $r("review-dialog-tags");
    tags.innerHTML = "";
    for (const [t, n] of Object.entries(tagCount).sort((a, b) => b[1] - a[1])) {
      const s = document.createElement("span");
      s.textContent = "#" + t + " " + n;
      tags.appendChild(s);
    }
    tags.hidden = Object.keys(tagCount).length === 0;
    // 感想の一覧（星と文。文は伏せ字を通す。文が無いときは「（文はなし）」）
    const ul = $r("review-dialog-list");
    ul.innerHTML = "";
    for (const r of list) {
      const stars = Math.max(0, Math.min(5, Math.round(Number(r.stars) || 0)));
      const li = document.createElement("li");
      const st = document.createElement("span");
      st.className = "review-item-stars";
      st.textContent = "★".repeat(stars) + "☆".repeat(5 - stars);
      st.setAttribute("aria-label", "星 " + stars);
      const tx = document.createElement("span");
      tx.className = "review-item-text";
      tx.textContent = r.text ? OrderData.maskText(r.text) : "（文はなし）";
      li.append(st, tx);
      ul.appendChild(li);
    }
  }
  reviewDialog.showModal();
}

if (reviewDialog) {
  for (const item of items) {
    const btn = document.getElementById("stars-" + item.id);
    if (btn) btn.addEventListener("click", () => openReviews(item));
  }
  const close = document.getElementById("review-dialog-close");
  if (close) close.addEventListener("click", () => reviewDialog.close());
}
showStars();
// ほかのタブ（アンケートの画面）で感想が増えたら、出しなおす
window.addEventListener("storage", showStars);

// ---- ⚠「来なかった」のルールの注意書き（カード128）----
// 数は 設定（data.js の NOSHOW_DAYS・NOSHOW_LIMIT、上の CANCEL_DEADLINE）から出す
// ・「注文する」の近く（noshow-note）にいつも出す
// ・はじめて開いたときに1回だけ、画面の上にも出す（noshow-first・「わかった」で消える。このブラウザにおぼえる）
// カード331：いま ログインしている 人が 先生（月末に まとめて 請求・来なかった 回数は 数えない）か
function isStaffUser() {
  const info = OrderData.getUserInfo ? OrderData.getUserInfo() : null;
  return !!info && info.role === "staff";
}
// 🚫 来なかった の 数え（カード368・375）：オフの 間は 来なかった に ならず 止まらないので、「3回で 止まる」の 文を 出さない
function noshowCounted() { return !OrderData.getNoShowOn || OrderData.getNoShowOn(); }
function noshowText() {
  if (isStaffUser()) return "先生の 分は 月末に まとめて 請求します（来なかった 回数は 数えません）。来られない ときは " + CANCEL_DEADLINE + " までに 取り消してね";
  const days = typeof NOSHOW_DAYS !== "undefined" ? NOSHOW_DAYS : 30;
  const limit = typeof NOSHOW_LIMIT !== "undefined" ? NOSHOW_LIMIT : 3;
  if (!noshowCounted()) return "注文したら かならず 受け取りに 来てね。欠席・早退・公欠の日は " + CANCEL_DEADLINE + " までに取り消してね";
  return "注文したのに取りに来ないことが " + days + "日で" + limit + "回あると、お弁当の注文が止まります。" +
    "欠席・早退・公欠の日は " + CANCEL_DEADLINE + " までに取り消してね";
}
(() => {
  const note = document.getElementById("noshow-note");
  if (!note) return; // 注意書きの無い画面
  note.textContent = "⚠ " + noshowText();
  // カード250：上の「はじめに」の帯は出さない（開いてすぐ注文できるように）。かわりに 注文の確認の窓に1行（confirm-noshow）
  const inConfirm = document.getElementById("confirm-noshow");
  if (inConfirm) {
    inConfirm.textContent = "⚠ " + noshowText();
    return;
  }
  const seen = OrderData.getSetting ? OrderData.getSetting("noshowNoteSeen") : "1";
  if (seen) return;
  const first = document.createElement("div");
  first.className = "noshow-first";
  first.id = "noshow-first";
  first.setAttribute("role", "note");
  const p = document.createElement("p");
  p.textContent = "⚠ はじめに：" + noshowText();
  const ok = document.createElement("button");
  ok.type = "button";
  ok.id = "noshow-first-ok";
  ok.textContent = "わかった";
  ok.addEventListener("click", () => {
    if (OrderData.setSetting) OrderData.setSetting("noshowNoteSeen", "1");
    first.remove();
  });
  first.append(p, ok);
  const header = document.querySelector(".site-header");
  if (header && header.parentNode) header.parentNode.insertBefore(first, header.nextSibling);
  else document.body.prepend(first);
})();

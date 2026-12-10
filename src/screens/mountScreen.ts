// 試作の画面を 部品の中に出す（カード132）
// ・画面（HTML・CSS・JS）は src/screens/元/ のもの（tools/copy-screens.js が generated/〇〇.ts に けずって うつしたもの・カード251）
// ・SharePoint のページの見た目と まざらないように、Shadow DOM の中に出す
//   試作の CSS の :root・html・body は、Shadow DOM の中の .bento-root・.bento-body に 読みかえる
// ・試作の JS は、ふつうのページのつもりで document.getElementById などを使うので、
//   「document」だけ Shadow DOM を見る形（docProxy）にして わたす。データ（OrderData）は spData を わたす
// ・JS は 1つの関数の中で つづけて動かす（ファイルの間で const を見せあうため。ページの <script> と同じ）
// ※ 試作の中の ほかのページへのリンク（例 事務室.html）は、今は SharePoint の中では開けない（docs/画面の移し方.md）
// ※ 写真は「お弁当の写真」ライブラリから（カード231・下の watchPhotos）

import type { IScreenModule } from './screenTypes';

// bill：先生の請求（封筒用・請求.html）。部品の設定では えらばない（事務室の「✉ 封筒用の明細」から 開く・カード253）
export type ScreenMode = 'order' | 'office' | 'shop' | 'label' | 'bill';

// 開く画面の分だけ 読む（カード251：注文する人に 事務室・弁当屋さん・食札の分を わたさない。部品の JS を 画面ごとに 分ける）
// 同じ画面は 1回だけ 読む（データの読みこみと 同時に はじめる・BentoOrderWebPart）
const loading: Partial<Record<ScreenMode, Promise<IScreenModule>>> = {};
export function loadScreen(mode: ScreenMode): Promise<IScreenModule> {
  if (!loading[mode]) {
    loading[mode] = mode === 'office' ? import(/* webpackChunkName: 'bento-office' */ './generated/office')
      : mode === 'shop' ? import(/* webpackChunkName: 'bento-shop' */ './generated/shop')
      : mode === 'label' ? import(/* webpackChunkName: 'bento-label' */ './generated/label')
      : mode === 'bill' ? import(/* webpackChunkName: 'bento-bill' */ './generated/bill')
      : import(/* webpackChunkName: 'bento-order' */ './generated/order');
  }
  return loading[mode] as Promise<IScreenModule>;
}

// 試作の data.js の上にある 数のきまり（ほかの JS が typeof で見ている）
export interface IScreenConstants {
  NOSHOW_DAYS: number;
  NOSHOW_LIMIT: number;
  PICKUP_DEADLINE: string;
  POINT_USE: number;
  POINT_MIN_YEN: number;
  IN_PART?: boolean; // 本物の部品の中なら true（tools/local-check では 付けない）。body に is-part を付ける（カード250）
}

// CSS の :root・html・body を Shadow DOM の中のものに 読みかえる（{ } の外＝セレクタの所だけ）
export function scopeCss(css: string): string {
  let out = '';
  let sel = '';
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === '{') {
      // @media などの中の セレクタも 読みかえる（@ で始まる行は そのまま）
      const s = sel.trim().charAt(0) === '@' ? sel : sel
        .replace(/:root/g, '.bento-root')
        .replace(/(^|[\s,>+~(])html(?=[\s,.:[#>+~)]|$)/g, '$1.bento-root')
        .replace(/(^|[\s,>+~(])body(?=[\s,.:[#>+~)]|$)/g, '$1.bento-body');
      out += s + c;
      sel = '';
    } else if (c === '}') {
      out += sel + c;
      sel = '';
    } else if (c === ';' ) {
      out += sel + c;
      sel = '';
    } else {
      sel += c;
    }
  }
  return out + sel;
}

export interface IMounted { root: ShadowRoot; body: HTMLElement; }

// 部品の中だけで 足す見た目（カード183）：試作は 画面いっぱいに出す作りなので、カート欄が 画面に固定（fixed）され、
// SharePoint の画面（右上の「ページを公開する」・編集の欄）に かぶさっていた。部品の中では 固定をやめて、
// いつも 下のバーの形で、部品の中の いちばん下に くっつける（sticky）。iPad 横の 右の列（1024px 以上）も バーにする
// （部品の はばは 画面の はばと ちがうので、画面の はばで 形を変えない）
const PART_CSS = [
  '.bento-root{display:block;position:relative;}',
  '.bento-body{display:block;margin:0;padding-right:0 !important;padding-bottom:0 !important;}',
  '.bento-main{display:block;min-width:0;}',
  // ===== iPad 縦（1023px まで）：カートは 下の帯（258番） =====
  // 品の少ない見出しで 中身が 画面より短いときも カートが 画面の下に来るように、[ bento-main ／ カート ] を 画面の高さに のばす（カード260）
  '@media (max-width:1023px){',
  '.bento-body:has(> .bento-main){display:flex !important;flex-direction:column;min-height:100vh;}', // カートの ある画面（注文）だけ（事務室・弁当屋さんは ふつうの 並び・カード271）
  '.bento-main{flex:1 0 auto;}',
  '.bento-body .cart{position:sticky !important;left:auto;right:auto;top:auto !important;bottom:0;width:auto !important;',
  'flex-direction:row !important;align-items:center !important;border-left:none !important;border-top:3px solid var(--accent) !important;}',
  // カートの中身（カード194・11/19 夜「何を入れたか・量・数が見えない」）：183番で 一覧を いつも かくしていた。
  // 部品では 画面の はばに関係なく「🛒 カート ▲」を出し、押すと バーの すぐ上に 一覧（名前・量・×数・金額・−）が開く。
  // 開いた一覧も 部品の中（バーの上）に出るので SharePoint の画面には かぶさらない
  '.bento-body #order-total.cart > .cart-title{display:none !important;}',
  '.bento-body .cart .cart-toggle{display:inline-flex !important;}',
  '.bento-body .cart .cart-list,.bento-body .cart .cart-empty{display:none !important;}',
  '.bento-body #order-total.cart.is-open .cart-list:not(:empty),.bento-body #order-total.cart.is-open .cart-list:empty + .cart-empty{',
  'display:block !important;position:absolute !important;left:0 !important;right:0 !important;bottom:100% !important;top:auto !important;',
  'max-height:max(120px,calc(33vh - 110px)) !important;overflow-y:auto !important;margin:0 !important;padding:8px 20px 12px !important;list-style:none;',
  'background:var(--card) !important;border-top:3px solid var(--accent) !important;border-radius:var(--radius) 20px 0 0 !important;box-shadow:var(--shadow-2-up) !important;}',
  '.bento-body #order-total.cart.is-open .cart-list:empty + .cart-empty{padding:20px !important;color:var(--sub);}',
  '.bento-body .cart .cart-go{width:auto !important;}',
  '@media (max-width:599px){.bento-body #order-total.cart.is-open .cart-list:not(:empty){padding:6px 10px 8px !important;}}', // iPhone：一覧の 左右の 余白を つめる（カード277）
  // カード302：開いた一覧は 帯の上に 重なって出る（absolute）ので、ページの いちばん下（いちばん下の品・版の字）が 一覧に かくれていた。
  // 一覧が 開いている間は、中身（bento-main）の下に 一覧の高さ（いちばん高いとき）ぶんの すきまを足して、いちばん下まで 見えて 押せるようにする
  '.bento-body:has(#order-total.cart.is-open .cart-list:not(:empty)) > .bento-main{padding-bottom:calc(max(120px,calc(33vh - 110px)) + 24px);}',
  '.bento-body:has(#order-total.cart.is-open .cart-list:empty) > .bento-main{padding-bottom:80px;}',
  '}',
  // カード380（11/27 放課後「スマホだと 何も 見えない」）：iPhone 横（たかさ 500px まで）は カートの 帯を 1行に（カート▼・個数と 金額・長押しで注文）。
  // 「授業中は 注文しないでね」は かくす（帯が 高く なり、品が 見えなく なっていた）。開いた 一覧も 低く
  '@media (max-width:1023px) and (max-height:500px){',
  '.bento-body .menu{grid-template-columns:repeat(2,minmax(0,1fr)) !important;}', // 写真は 2列（たて と 同じ）
  '.bento-body .tabbar{position:static !important;}', // 上の帯は いっしょに スクロール（たかさ 390px で 品が 見える 所を ふやす・上へ もどれば 使える）
  '.bento-body #order-total.cart{flex-wrap:nowrap !important;gap:8px !important;padding:6px 12px !important;min-height:0 !important;}',
  '.bento-body #order-total .cart-note{display:none !important;}',
  '.bento-body #order-total .cart-sum{flex:0 0 auto !important;}',
  '.bento-body #order-total .cart-confirm{flex:1 1 auto !important;margin:0 !important;}',
  '.bento-body #order-total .cart-confirm .cart-hold{min-height:48px !important;margin:0 !important;}',
  '.bento-body #order-total.cart.is-open .cart-list:not(:empty),.bento-body #order-total.cart.is-open .cart-list:empty + .cart-empty{max-height:max(64px,calc(40vh - 70px)) !important;}',
  '.bento-body:has(#order-total.cart.is-open .cart-list:not(:empty)) > .bento-main{padding-bottom:calc(max(64px,calc(40vh - 70px)) + 24px);}',
  '}',
  // ===== iPad 横・PC（1024px 以上）：メニュー3列の 右に カートの 縦に長い欄（カード260・案A） =====
  // 欄は 上から下まで（sticky で スクロールしても 右に ずっと）。中身の一覧だけ スクロール。合計と 長押しの注文ボタンは 欄の下
  '@media (min-width:1024px){',
  '.bento-body:has(> .bento-main){display:flex !important;align-items:flex-start;}',
  '.bento-main{flex:1 1 auto;}',
  '.bento-body .menu{grid-template-columns:repeat(3,minmax(0,1fr)) !important;}',
  '.bento-body #order-total.cart{position:sticky !important;top:0 !important;bottom:auto !important;left:auto !important;right:auto !important;',
  // カード374：高さは「見えている 高さ」（--bento-view-h・下の fitCartHeight が はかる）。SharePoint は 上の帯（153px など）の 下の 箱で スクロールするので、
  // 100vh だと 下が その分 画面の外に 出て「長押しで注文」が 見えなかった。中身が 多いときは 一覧だけ スクロール（ボタンは いつも 見える）
  'flex:0 0 320px;width:320px !important;height:var(--bento-view-h,100vh) !important;max-height:var(--bento-view-h,100vh);display:flex !important;flex-direction:column !important;align-items:stretch !important;',
  'gap:8px;margin:0 !important;padding:16px !important;border:0 !important;border-left:1px solid var(--line) !important;border-radius:0 !important;',
  'background:var(--card) !important;box-shadow:-4px 0 16px rgba(0,0,0,.06) !important;}',
  '.bento-body #order-total.cart > .cart-title{display:block !important;margin:0;}',
  '.bento-body #order-total .cart-toggle{display:none !important;}',
  '.bento-body #order-total .cart-list{display:block !important;position:static !important;flex:1 1 auto;min-height:0;overflow-y:auto !important;',
  'max-height:none !important;margin:0 !important;padding:0 !important;list-style:none;background:none !important;border:0 !important;box-shadow:none !important;}',
  '.bento-body #order-total .cart-list:empty{display:none !important;}',
  // 欄の中の 1品の行：1行目に 名前と ×数、2行目に 量・金額・−（せまい欄で 名前が 何行にも 折れないように）
  // カード273：1行目＝名前・数・金額、2行目＝[小][普][大]・−・×（右の欄は よこが 広いので 押しやすい 大きさ）
  '.bento-body #order-total .cart-list li{display:grid !important;grid-template-columns:1fr auto auto;grid-template-areas:"name price price" "size minus remove";align-items:center;gap:4px 8px;}',
  '.bento-body #order-total .cart-list li > .cart-size-buttons{grid-area:size;justify-self:start;}',
  '.bento-body #order-total .cart-list li > span:first-child{grid-area:name;}',
  '.bento-body #order-total .cart-list li > .cart-size-text{grid-area:size;}',
  '.bento-body #order-total .cart-list li > .cart-price{grid-area:price;justify-self:end;font-size:var(--fs-l) !important;}',
  '.bento-body #order-total .cart-list li > .cart-minus{grid-area:minus;}',
  '.bento-body #order-total .cart-list li > .cart-remove{grid-area:remove;}', // ×（カード267）
  '.bento-body #order-total .cart-empty{display:none !important;}',
  '.bento-body #order-total .cart-list:empty + .cart-empty{display:block !important;position:static !important;flex:1 1 auto;margin:0 !important;padding:8px 0 !important;color:var(--sub);',
  'background:none !important;border:0 !important;box-shadow:none !important;}',
  '.bento-body #order-total .cart-sum{flex:0 0 auto;margin:0;}',
  '.bento-body #order-total .cart-confirm{flex:0 0 auto;}',
  '}',
  '.bento-body .toast{position:absolute !important;bottom:96px !important;left:50% !important;}',
  '.bento-body .popular[hidden],.bento-body .office-note[hidden],.bento-body .chart-note[hidden]{display:none !important;}',
  // 見本のログインの帯は 本物では 出さない（本物は 学校のアカウント・カード250）
  '.bento-body.is-part .login-bar{display:none !important;}',
  // 試作だけの「手順」の帯と 0件の案内は 本物では 出さない（style.css の --trial-steps・カード271）
  '.bento-body.is-part{--trial-steps:none;}',
].join('\n');

// 読めなかった表・作れなかったリストが あれば、いちばん上に 小さく出す（カード192 ③⑥）。画面は そのまま使える
function showReadIssues(body: HTMLElement, data: unknown): void {
  const d = data as { readIssues?: string[]; permissionIssues?: string[]; storageWorks?: () => boolean; groupWarning?: string } | undefined;
  if (d && d.groupWarning) {
    // グループが まだ無い（カード207・持ち主の画面だけ）
    // カード257：上に大きく出すと 品が下がるので（250番「開いてすぐ注文」）、小さくする
    // ・⚙️ のある画面（注文）：⚙️ の中（dev-panel）の いちばん上に入れ、⚙️ に 小さな「!」（has-note）を付ける
    // ・⚙️ の無い画面（事務室・弁当屋さん など）：1行の 小さい札。押すと くわしく（details）
    const g = document.createElement('details');
    g.className = 'bento-read-issues bento-group-note';
    g.setAttribute('role', 'status');
    g.style.cssText = 'margin:0;padding:2px 16px;font-size:13px;line-height:1.5;color:#8a4b00;background:#fff4e5;';
    const sum = document.createElement('summary');
    sum.style.cssText = 'cursor:pointer;padding:4px 0;';
    sum.textContent = '⚠ 持ち主の方へ：グループの設定が まだです（押すと くわしく）';
    const more = document.createElement('p');
    more.style.cssText = 'margin:2px 0 6px;';
    more.textContent = d.groupWarning;
    g.append(sum, more);
    const panel = body.querySelector('#dev-panel');
    const toggle = body.querySelector('#dev-toggle');
    if (panel && toggle) {
      g.open = true; // ⚙️ を開いたときは はじめから くわしく
      g.style.borderRadius = '8px';
      panel.insertBefore(g, panel.firstChild);
      toggle.classList.add('has-note');
      toggle.setAttribute('aria-label', (toggle.getAttribute('aria-label') || '') + '（持ち主へのお知らせ あり）');
    } else {
      body.insertBefore(g, body.firstChild);
    }
  }
  const list = ((d && d.readIssues) || []).concat((d && d.permissionIssues) || []);
  if (d && typeof d.storageWorks === 'function' && !d.storageWorks()) {
    // 保存できない 画面（カード193）：送れていない注文は 画面を 閉じると 消える
    const warn = document.createElement('p');
    warn.className = 'bento-read-issues';
    warn.setAttribute('role', 'status');
    // カード222 ④：大きく（送り終わるまで 閉じないで）
    warn.style.cssText = 'margin:0;padding:12px 16px;font-size:18px;font-weight:700;line-height:1.5;background:#fff4e5;color:#8a4b00;border-bottom:3px solid #f0a040;';
    warn.textContent = '⚠ この画面では 保存が できません。注文を 押したら、「控えの番号」が 出るまで（送り終わるまで）画面を 閉じないでね。電波が 無いときは 注文できません（ブラウザの SharePoint からも 使えます）。';
    body.insertBefore(warn, body.firstChild);
  }
  if (list.length === 0) return;
  const bar = document.createElement('p');
  bar.className = 'bento-read-issues';
  bar.setAttribute('role', 'status');
  bar.style.cssText = 'margin:0;padding:8px 16px;font-size:14px;background:#fff4e5;color:#8a4b00;border-bottom:1px solid #f0c48a;';
  bar.textContent = '⚠ 一部が 読めませんでした（' + list.slice(0, 3).join('・') + (list.length > 3 ? ' ほか' + (list.length - 3) + 'つ' : '') + '）。';
  const again = document.createElement('button');
  again.type = 'button';
  again.textContent = 'もう一度 読む';
  again.style.cssText = 'margin-left:8px;min-height:32px;padding:0 12px;font-size:14px;cursor:pointer;';
  again.addEventListener('click', () => window.location.reload());
  bar.appendChild(again);
  body.insertBefore(bar, body.firstChild);
}

// 部品では出さないもの（カード183）：
// ・事務室などの「※ 数と金額は架空の見本です」のような 試作の見本の ことわり
// ・「先週の人気」が 今のメニューに無い 昔の見本（からあげ弁当 など）のままなら、その欄ごと
function hidePrototypeOnly(shadow: ShadowRoot): void {
  shadow.querySelectorAll('.office-note, .chart-note, .shop-note, .label-note').forEach((el) => {
    if ((el.textContent || '').indexOf('架空の見本') >= 0) (el as HTMLElement).hidden = true;
  });
  // 画面（試作の showPopular）が 先週の注文 か 紙のメニューの人気 で 入れた品には data-count が付く。
  // 1つも付いていなければ HTML の見本のまま（からあげ弁当・カツカレー・親子丼）なので 欄ごと かくす
  const popular = shadow.getElementById('popular');
  if (popular) {
    const filled = Array.from(popular.querySelectorAll('.popular-item')).some((b) => (b as HTMLElement).dataset.count !== undefined);
    if (!filled) popular.hidden = true;
  }
}

// 写真（カード231）：試作の 写真は「img/〇〇」（試作の フォルダの中）なので、部品の中では 開けない（リンク切れ）。
// ・試作の HTML に 書いてある 見本の写真（img/nori.jpg など）は 入れない（見本の カードは 画面が メニューから 作りなおす）
// ・画面が メニューから 作る 写真は、試作の app.js が「img/」＋ photo にする。spData の photo は もう 写真の アドレス
//   （お弁当の写真 ライブラリ）なので、前の「img/」を 取る。アドレスで ない（img/ の 中の ファイル）・読めない 写真は、なかまの絵にする
// 前提：試作の 写真は loading="lazy" なので、カードが 部品に 入った すぐあと（MutationObserver）に 直せば、まちがった アドレスは 読みに行かない
const CATEGORY_EMOJI: Record<string, string> = { bento: '🍱', don: '🍚', curry: '🍛', men: '🍜', side: '🍙', pan: '🥐' };
export function stripPrototypeImages(html: string): string {
  return html.replace(/<img\b[^>]*\bsrc="img\/[^"]*"[^>]*>/g, '');
}
function photoFallback(img: HTMLImageElement): void {
  const holder = img.parentElement;
  const card = img.closest('[data-category]') as HTMLElement | null;
  const emoji = CATEGORY_EMOJI[(card && card.dataset.category) || ''] || '🍱';
  img.remove();
  if (holder && !holder.querySelector('img') && !(holder.textContent || '').trim()) holder.insertBefore(document.createTextNode(emoji), holder.firstChild);
}
export function fixPhoto(img: HTMLImageElement): void {
  const fixed = (img as HTMLImageElement & { bentoPhoto?: boolean });
  if (fixed.bentoPhoto) return;
  fixed.bentoPhoto = true;
  const src = img.getAttribute('src') || '';
  if (/^img\//.test(src)) {
    const rest = src.slice(4);
    if (!/^https?:\/\//.test(rest)) { photoFallback(img); return; }
    img.setAttribute('src', rest);
  }
  img.addEventListener('error', () => photoFallback(img), { once: true });
}
function watchPhotos(root: ParentNode): void {
  const scan = (n: Node): void => {
    if (n instanceof HTMLImageElement) fixPhoto(n);
    else if (n instanceof Element) n.querySelectorAll('img').forEach((i) => fixPhoto(i as HTMLImageElement));
  };
  scan(root as unknown as Node);
  try {
    new MutationObserver((list) => { for (const r of list) r.addedNodes.forEach(scan); }).observe(root as unknown as Node, { childList: true, subtree: true });
  } catch { /* 古い 画面：はじめの 分だけ */ }
}

// ---- 部品の中で 画面を かえる（カード253：〇〇.html へ 行くと 真っ白に なるので、リンクで ほかの ページへ 行かない）----
// 画面の JS には BentoScreen（go）と、にせの location（search は 画面に わたす 値・href に 〇〇.html を 入れても 部品の中で 画面を かえる）を わたす
// 前の画面（back）が あるときは、いちばん上に「← もどる」を出す
const PAGE_MODE: Record<string, ScreenMode> = { 'index.html': 'order', '事務室.html': 'office', '弁当屋さん.html': 'shop', '食札.html': 'label', '請求.html': 'bill' };
const MODE_LABEL: Record<ScreenMode, string> = { order: '注文する', office: '事務室', shop: '弁当屋さん', label: '食札', bill: '封筒用の明細' };
// switchModes：切りかえに 出す画面（カード245・その役の人だけ）。onSwitch：切りかえで えらんだ画面を おぼえる
// beforeOpen：その画面を 出す前に すること（カード263：事務室・弁当屋さんの前に ぜんぶの注文を 読む）
export interface IMountOptions { params?: Record<string, string>; back?: ScreenMode; switchModes?: ScreenMode[]; onSwitch?: (mode: ScreenMode) => void; beforeOpen?: (mode: ScreenMode) => Promise<void>; }
const SWITCH_ICON: Record<ScreenMode, string> = { order: '🍱', office: '🏢', shop: '🧑‍🍳', label: '🏷', bill: '✉' };
// その人の 役で 切りかえに 出す画面（カード245）：持ち主・事務室の グループ → 全部、弁当屋さんの グループ → 注文・弁当屋さん・食札、ほかの人 → なし
export function switchModesFor(owner: boolean, office: boolean | undefined, shop: boolean | undefined): ScreenMode[] {
  if (owner || office === true) return ['order', 'office', 'shop', 'label'];
  if (shop === true) return ['order', 'shop', 'label'];
  return [];
}
function fakeLocation(params: Record<string, string> | undefined, go: (mode: ScreenMode, p: Record<string, string>) => void): Record<string, unknown> {
  const q = new URLSearchParams();
  for (const k of Object.keys(params || {})) if (params && params[k]) q.set(k, params[k]);
  const search = q.toString() ? '?' + q.toString() : '';
  const nav = (url: unknown): void => {
    const m = String(url || '').match(/^([^/?#]+\.html)(\?[^#]*)?/);
    const mode = m ? PAGE_MODE[decodeURIComponent(m[1])] : undefined;
    if (!mode) { try { console.warn('【お弁当】部品の中では ほかの ページへ 行きません：' + String(url)); } catch { /* そのまま */ } return; }
    const p: Record<string, string> = {};
    new URLSearchParams(m && m[2] ? m[2] : '').forEach((v, k) => { p[k] = v; });
    go(mode, p);
  };
  return {
    get href(): string { return window.location.href; },
    set href(v: string) { nav(v); },
    search,
    hash: '',
    get pathname(): string { return window.location.pathname; },
    get origin(): string { return window.location.origin; },
    assign: nav,
    replace: nav,
    reload: (): void => window.location.reload(),
    toString: (): string => window.location.href,
  };
}

// screen：loadScreen(mode) で 読んだ その画面の 元（カード251）
// opts：画面に わたす 値（params・例 食札の date）と 前の画面（back・カード253）
export function mountScreen(host: HTMLElement, mode: ScreenMode, data: unknown, consts: IScreenConstants, screen: IScreenModule, opts?: IMountOptions): IMounted {
  const src = screen && screen.SCREEN;
  const FILES = (screen && screen.FILES) || {};
  if (!src) throw new Error('画面がありません：' + mode);
  // ---- 前の画面を しまう（カード264・11/23 Teams の中だけ 📅・🔍・⚙️ が 開かない）----
  // 同じ 部品に 画面を 出しなおす（256番の おぼえた答えで 出したあと・切りかえ・食札 など）とき、前の画面の JS が
  // ほんとうの document・window に 付けた できごと（click・keydown・storage など）と くり返し（setInterval）が のこり、
  // 同じ Shadow DOM の 新しい ボタンを さわっていた（例：📅 を押すと 新しい画面が 開き、前の画面の「外を押したら閉じる」が すぐ 閉じる）。
  // → 前の画面の できごと・くり返しを ぜんぶ 外し、前の画面の document（docProxy）は 何も 見つけない ようにする
  const holder = host as HTMLElement & { bentoTeardown?: () => void };
  if (holder.bentoTeardown) { try { holder.bentoTeardown(); } catch { /* そのまま */ } }
  let alive = true;
  const cleanups: (() => void)[] = [];
  const tracked = (target: EventTarget) => (type: string, fn: EventListenerOrEventListenerObject, o?: boolean | AddEventListenerOptions): void => {
    if (!alive) return;
    target.addEventListener(type, fn, o);
    cleanups.push(() => target.removeEventListener(type, fn, o));
  };
  holder.bentoTeardown = (): void => {
    alive = false;
    for (const c of cleanups.splice(0)) { try { c(); } catch { /* そのまま */ } }
  };
  const emptyList = (): NodeListOf<Element> => document.createDocumentFragment().querySelectorAll('*');
  // Shadow DOM が 使えない 画面（古い Teams アプリの中 など）では、部品の 中に そのまま 出す（見た目は ページの CSS と まざることがある・カード193）
  let shadow: ShadowRoot;
  try {
    shadow = host.shadowRoot || host.attachShadow({ mode: 'open' });
  } catch {
    const box = document.createElement('div');
    host.innerHTML = '';
    host.appendChild(box);
    shadow = Object.assign(box, { getElementById: (id: string) => box.querySelector('#' + (window.CSS && CSS.escape ? CSS.escape(id) : id)) }) as unknown as ShadowRoot;
  }
  shadow.innerHTML = '';
  const style = document.createElement('style');
  style.textContent = scopeCss(src.css.map((f) => FILES[f] || '').join('\n')) + '\n' + PART_CSS;
  const root = document.createElement('div');
  root.className = 'bento-root';
  const body = document.createElement('div');
  body.className = 'bento-body' + (src.bodyClass ? ' ' + src.bodyClass : '') + (consts.IN_PART ? ' is-part' : '');
  body.innerHTML = stripPrototypeImages(src.html); // 試作の 見本の写真（img/…）は 入れない（カード231）
  // カート（#order-total）を 画面の いちばん最後に うつす（カード258・11/23 先生「カートは画面の下部に固定」）。
  // メニューの すぐ下に あると、品の少ない見出し（カレー 3品 など）で カートの いる場所が 画面の真ん中になり、
  // sticky（bottom:0）でも 真ん中に出てしまう。いちばん最後なら いつも 画面の下のはしに くっつき、
  // スクロールすると メニューが カートの上を 流れていく。カートの分の すきまも 最後に できるので いちばん下の品も かくれない
  const cartBar = body.querySelector('#order-total');
  if (cartBar) {
    // カード260（11/23 17時 先生・案A）：カート以外を 1つの箱（bento-main）に まとめ、[ bento-main | カート ] の形にする。
    // ・iPad 縦（1023px まで）：カートは 今までどおり 下の帯（bento-main の あとに sticky で くっつく・258番）
    // ・iPad 横・PC（1024px 以上）：bento-main（メニュー3列）の 右に カートの 縦に長い欄（PART_CSS）
    const main = document.createElement('div');
    main.className = 'bento-main';
    while (body.firstChild && body.firstChild !== cartBar) main.appendChild(body.firstChild);
    while (cartBar.nextSibling) main.appendChild(cartBar.nextSibling);
    body.append(main, cartBar);
    // あとから 画面の JS が body に足すもの（版の「v1.7」の行・ログインの帯 など）は bento-main の中へ うつす
    // （前に足したもの → bento-main の はじめ／うしろに足したもの → bento-main の 終わり）。カートは いつも 最後
    new MutationObserver((records) => {
      for (const rec of records) {
        rec.addedNodes.forEach((node) => {
          if (node === main || node === cartBar || node.parentNode !== body) return;
          // カード297（11/24 先生「注意書きが ポップアップでなく 画面の いちばん下に ある」）：窓（dialog）は うつさない。
          // showModal の すぐあとに うつすと、手前（top layer）から 外れて 開いたまま いちばん下に 出ていた
          if (node.nodeName === 'DIALOG') return;
          if (node.nextSibling === main) main.insertBefore(node, main.firstChild);
          else main.appendChild(node);
        });
      }
      if (cartBar.parentNode === body && body.lastElementChild !== cartBar) body.appendChild(cartBar);
    }).observe(body, { childList: true });
  }
  // カード374：カートの 欄（PC・iPad 横）の 高さ＝ スクロールする 箱の 見えている 高さ（SharePoint は 上の帯の 下の 箱・ふつうの ページは 画面）
  if (cartBar) {
    const fitCartHeight = (): void => {
      if (!alive) return;
      let box: HTMLElement | null = host.parentElement;
      while (box && box !== document.body && box !== document.documentElement) {
        const oy = getComputedStyle(box).overflowY;
        if ((oy === 'auto' || oy === 'scroll' || oy === 'overlay') && box.scrollHeight > box.clientHeight) break;
        box = box.parentElement;
      }
      const winH = window.innerHeight || document.documentElement.clientHeight || 0;
      let h = winH;
      if (box && box !== document.body && box !== document.documentElement) {
        const top = Math.max(0, box.getBoundingClientRect().top);
        h = Math.min(box.clientHeight, winH - top);
      }
      if (h > 200) body.style.setProperty('--bento-view-h', Math.floor(h) + 'px');
      else body.style.removeProperty('--bento-view-h');
    };
    tracked(window)('resize', fitCartHeight);
    setTimeout(fitCartHeight, 0);
    setTimeout(fitCartHeight, 1500); // SharePoint の ページが あとから 組み上がる 分
  }
  root.appendChild(body);
  shadow.append(style, root);
  watchPhotos(body); // 画面が 作る 写真を ライブラリの アドレスに（カード231）

  // document のかわり：さがす・body・html だけ Shadow DOM の中を見る。ほかは ほんとうの document
  const docProxy = new Proxy(document, {
    get(target: Document, prop: string | symbol): unknown {
      switch (prop) {
        // しまった画面（alive が false）は 何も 見つけない（カード264）
        case 'getElementById': return (id: string) => (alive ? shadow.getElementById(id) : null);
        case 'querySelector': return (s: string) => (alive ? shadow.querySelector(s) : null);
        case 'querySelectorAll': return (s: string) => (alive ? shadow.querySelectorAll(s) : emptyList());
        case 'getElementsByClassName': return (s: string) => (alive ? body.getElementsByClassName(s) : body.getElementsByClassName('bento-none'));
        case 'addEventListener': return tracked(target); // しまうときに 外す（カード264）
        case 'body': return body;
        case 'documentElement': return root;
        case 'title': return target.title;
        default: {
          const v = (target as unknown as Record<string | symbol, unknown>)[prop];
          return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(target) : v;
        }
      }
    },
    set(target: Document, prop: string | symbol, value: unknown): boolean {
      if (prop === 'title') return true; // 部品の中では ページの題名を変えない
      (target as unknown as Record<string | symbol, unknown>)[prop] = value;
      return true;
    },
  });

  // 画面を かえる（カード253）：同じ 部品の中に ほかの画面を 出す。前の画面に もどれるように back を わたす
  const open = (next: ScreenMode, params: Record<string, string>, back: ScreenMode | undefined): void => {
    // 切りかえ（245番）は 次の画面にも 引きつぐ
    const before = opts && opts.beforeOpen ? opts.beforeOpen(next) : Promise.resolve();
    Promise.all([loadScreen(next), before]).then(([s]) => mountScreen(host, next, data, consts, s, { params, back, switchModes: opts && opts.switchModes, onSwitch: opts && opts.onSwitch, beforeOpen: opts && opts.beforeOpen }), (e: unknown) => {
      try { console.warn('【お弁当】画面を 読めませんでした', e); } catch { /* そのまま */ }
    });
  };
  // ほかの画面へ（もどる先は 今の画面。今の画面にも もどる先が あれば それを 引きつぐ）
  const go = (next: ScreenMode, params: Record<string, string>): void => open(next, params, next === mode ? opts && opts.back : mode);
  if (opts && opts.back) {
    const backTo = opts.back;
    const bar = document.createElement('div');
    bar.className = 'bento-back-bar';
    bar.style.cssText = 'margin:0;padding:8px 16px;background:#f3f1ee;border-bottom:1px solid #ddd;';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bento-back';
    btn.textContent = '← ' + MODE_LABEL[backTo] + 'に もどる';
    btn.style.cssText = 'min-height:44px;padding:0 16px;font:inherit;font-weight:bold;cursor:pointer;border:2px solid #ccc;border-radius:22px;background:#fff;';
    btn.addEventListener('click', () => open(backTo, {}, undefined)); // もどった画面には「もどる」を 出さない
    bar.appendChild(btn);
    body.insertBefore(bar, body.firstChild);
  }
  // 画面の 切りかえ（カード245・11/23 先生 OK）：その役の人だけ（switchModes を わたされたとき）、いちばん上に 🍱 注文する／🏢 事務室／🧑‍🍳 弁当屋さん／🏷 食札
  // 押すと 同じ部品の中で その画面に かえ、その人の ブラウザに おぼえる（onSwitch）。役の無い 生徒には わたさない（今と同じ 見た目）
  const modes = (opts && opts.switchModes) || [];
  if (modes.length > 1) {
    const bar = document.createElement('div');
    bar.className = 'bento-switch';
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', '画面の 切りかえ');
    // カード288：1行の 小さい 札に（2段で 大きかった）。入らなければ 横に 流れる
    bar.style.cssText = 'display:flex;flex-wrap:nowrap;overflow-x:auto;gap:6px;margin:0;padding:6px 12px;background:#2b2b2b;';
    for (const m of modes) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'bento-switch-btn';
      b.id = 'bento-switch-' + m;
      b.textContent = SWITCH_ICON[m] + ' ' + MODE_LABEL[m];
      const on = m === mode || (mode === 'bill' && m === 'office');
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      // カード317：見た目は 32px のまま、まわりの 透明な ふち（6px）で 押せる所を 44px に（帯の 上下の すきま 6px の 中）
      b.style.cssText = 'flex:0 0 auto;min-height:44px;margin:-6px 0;padding:0 12px;font:inherit;font-size:13px;font-weight:bold;white-space:nowrap;cursor:pointer;border-radius:22px;border:6px solid transparent;background-clip:padding-box;box-shadow:inset 0 0 0 1px #fff;'
        + (on ? 'background:#fff;color:#2b2b2b;' : 'background:transparent;color:#fff;');
      b.addEventListener('click', () => {
        if (m === mode) return;
        if (opts && opts.onSwitch) opts.onSwitch(m);
        open(m, {}, undefined);
      });
      bar.appendChild(b);
    }
    body.insertBefore(bar, body.firstChild);
  }
  const screenApi = { mode, params: (opts && opts.params) || {}, go: (next: string, params?: Record<string, string>): void => { if (MODE_LABEL[next as ScreenMode]) go(next as ScreenMode, params || {}); } };

  // window の かわり（カード264）：できごとは しまうときに 外す。ほかは ほんとうの window
  const winProxy = new Proxy(window, {
    get(target: Window, prop: string | symbol): unknown {
      if (prop === 'addEventListener') return tracked(target);
      const v = (target as unknown as Record<string | symbol, unknown>)[prop];
      return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(target) : v;
    },
    set(target: Window, prop: string | symbol, value: unknown): boolean {
      (target as unknown as Record<string | symbol, unknown>)[prop] = value;
      return true;
    },
  });
  // くり返し・あとで することも、しまった画面では 動かさない（カード264）
  const setIntervalT = (fn: (...a: unknown[]) => void, ms?: number, ...a: unknown[]): number => {
    const id = window.setInterval(() => { if (alive) fn(...a); }, ms);
    cleanups.push(() => window.clearInterval(id));
    return id;
  };
  const setTimeoutT = (fn: (...a: unknown[]) => void, ms?: number, ...a: unknown[]): number => window.setTimeout(() => { if (alive) fn(...a); }, ms);

  const code = src.js.map((f) => '// ---- ' + f + ' ----\n' + (FILES[f] || '')).join('\n;\n');
  // eslint-disable-next-line no-new-func
  const run = new Function('document', 'OrderData', 'NOSHOW_DAYS', 'NOSHOW_LIMIT', 'PICKUP_DEADLINE', 'POINT_USE', 'POINT_MIN_YEN', 'location', 'BentoScreen', 'window', 'setInterval', 'setTimeout', code);
  // 状態の記録の「だれが」（By）を 画面で決める（弁当屋さんの「受け取り済」など・カード182）
  const withBy = data as { by?: string } | undefined;
  if (withBy && typeof withBy === 'object') withBy.by = mode === 'shop' ? '弁当屋さん' : mode === 'office' ? '事務室' : '';
  // カード386：ローカルの data.js に「生徒の 画面か」を 知らせる（本物の spData は init で 決めるので この 関数は 無い）
  const dataView = data as { setStudentView?: (on: boolean) => void };
  if (typeof dataView.setStudentView === 'function') dataView.setStudentView(mode === 'order');
  run(docProxy, data, consts.NOSHOW_DAYS, consts.NOSHOW_LIMIT, consts.PICKUP_DEADLINE, consts.POINT_USE, consts.POINT_MIN_YEN, fakeLocation(opts && opts.params, go), screenApi, winProxy, setIntervalT, setTimeoutT);
  hidePrototypeOnly(shadow);
  showReadIssues(body, data);
  // 送り終わったあとの お知らせ（控えの番号が決まった／売り切れでした・カード178）を、注文画面の order-message に出す
  const withNotice = data as { onNotice?: (text: string, result: string) => void } | undefined;
  if (withNotice && typeof withNotice === 'object') {
    withNotice.onNotice = (text: string, result: string): void => {
      if (!alive) return;
      const box = shadow.getElementById('order-message');
      if (box) {
        box.textContent = text;
        box.dataset.result = result;
        // カード290：order-message は ページの いちばん下（見えない）。画面（app.js）に わたして、カートの 帯に ✕ まで のこす
        const api = screenApi as { onNotice?: (t: string, r: string) => void };
        if (typeof api.onNotice === 'function') { try { api.onNotice(text, result); } catch { /* 画面の 出しなおしが 失敗しても 下の文は のこる */ } }
        return;
      }
      // 注文の画面で ないとき（事務室・弁当屋さん）：送れなかった・書きこめなかった ことを いちばん上に 出す（カード264：前は 何も 出なかった）
      if (result !== 'failed') return;
      let bar = shadow.getElementById('bento-notice');
      if (!bar) {
        bar = document.createElement('p');
        bar.id = 'bento-notice';
        bar.className = 'bento-notice';
        bar.setAttribute('role', 'alert');
        bar.style.cssText = 'margin:0;padding:10px 16px;font-size:16px;font-weight:bold;background:#fde8e6;color:#8a1c12;border-bottom:2px solid #e0897d;';
        body.insertBefore(bar, body.firstChild);
      }
      bar.textContent = text;
    };
  }
  watchLeft(host, mode, body, data);
  return { root: shadow, body };
}

// 注文画面の「のこり〇個」「売り切れ」を 新しくする（カード181）：
// ・画面に 指を置いたとき（「注文する」の長押し・スライドの始まり など）に 受付を読みなおす（3秒に1回まで）
//   → 長押しが終わるまでに 新しい数になり、足りなければ 画面の確かめ（試作の checkOrder）が「あと〇個まで」「売り切れです」で 止める
// ・画面が見えている間は 30秒ごとに 読みなおす
const REFRESH_EVERY_MS = 30000;
const REFRESH_GAP_MS = 3000;
function watchLeft(host: HTMLElement, mode: ScreenMode, body: HTMLElement, data: unknown): void {
  const holder = host as HTMLElement & { bentoLeftTimer?: number };
  if (holder.bentoLeftTimer) window.clearInterval(holder.bentoLeftTimer);
  holder.bentoLeftTimer = undefined;
  const d = data as { refreshTickets?: (force?: boolean) => Promise<void>; refreshToday?: () => Promise<void>; flushOutbox?: () => Promise<number> } | undefined;
  // 注文画面は「のこり」（受付）を、弁当屋さん・事務室は 今日の 注文・受付・状態・売り切れ・止めた日 を 読みなおす（カード217）
  const reread = mode === 'order' ? d && d.refreshTickets : mode === 'shop' || mode === 'office' ? d && d.refreshToday : undefined;
  if (!d || typeof reread !== 'function') return;
  // 送れなかった分を 自分で送りなおす（30秒ごと・電波が もどったとき・カード186 の D。弁当屋さんは 10秒ごとに 送っている）
  const resend = (): void => { if (typeof d.flushOutbox === 'function') d.flushOutbox().catch(() => undefined); };
  window.addEventListener('online', resend);
  let last = 0;
  // force：押す直前（指を置いたとき）は 売り切れ・止めた日も 読む（30秒ごとは 2回に1回・カード223 ④）
  const refresh = (force: boolean): void => {
    const now = Date.now();
    if (now - last < REFRESH_GAP_MS) return;
    last = now;
    reread.call(d, force).catch(() => undefined); // 読めなくても 画面は そのまま（送るときに 178番の しくみで 決まる）
  };
  body.addEventListener('pointerdown', () => refresh(true), true);
  // カード298：弁当屋さん・事務室は 読みなおす 間かくを 30秒／1分 から 選べる（設定 reread-sec・確定.js の 帯で 選ぶ）。
  // 学校の ネットワークに 負荷を かけないよう 30秒より 短くは しない（30秒ごとに 見て、1分のときは 1回 とばす）
  let tick = 0;
  const every = (): number => {
    if (mode === 'order') return 1;
    const g = (d as { getSetting?: (n: string) => string }).getSetting;
    return typeof g === 'function' && g.call(d, 'reread-sec') === '60' ? 2 : 1;
  };
  holder.bentoLeftTimer = window.setInterval(() => {
    resend();
    tick += 1;
    if (tick % every() !== 0) return;
    if (document.visibilityState !== 'hidden') refresh(false); // Teams の 中で visibilityState が 'visible' 以外（prerender など）でも 読む
  }, REFRESH_EVERY_MS);
}

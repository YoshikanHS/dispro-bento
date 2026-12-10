// メニュー表
// 1行が1品。ここの名前・値段を変えると、注文の画面（注文/）の名前・値段・合計が変わる。
// 前に注文した分は、注文した時の名前・値段のまま残る（注文表に書いてあるため）。
// 注文の画面・2分割・弁当屋さん・事務室の上限の表の 品のカードや行は、この表から作る（カード121）
//
// お弁当の33品は 本物のメニュー（カード121・11/18 夜 先生 OK。紙のメニュー表の書き起こし・記号と値段は先生に確かめ済み）
// パンの4品は まだ架空の見本
//
// ※ 前提：本当は JSON ファイル（メニュー.json）にしたいが、ファイルを直接開いたとき
//   （file://）にブラウザが JSON を読みこめないので、JavaScript のファイルにしている。
// ※ 列の名前は仮。生徒の話し合いで決まったら直す
//   id       … 品の見分け（画面のカード item-〇〇 の 〇〇。英数字）
//   code     … 記号（紙のメニュー・今の紙の注文と同じ。A・AA など）
//   name     … 品の名前
//   price    … 値段（円）
//   shop     … お店（bento = お弁当／pan = パン）
//   category … なかま（bento 弁当・don 丼・curry カレー・men 麺とご飯・side おにぎりとパック・pan パン）
//              ※ 量（大盛り・小盛り）を選べないのは side（おにぎり・パック）と pan
//   popular  … 紙のメニューの人気の順位（1〜3）。「先週の人気」に注文が無いときに使う
//   pick     … 担当イチオシ（true）
//   dailyLimit … 1日に作れる数（その日の注文がこの数になったら「売り切れ」。書いていない品は上限なし。今はどの品も無し）
//   emoji    … 写真が無いときに出す絵（無ければ なかまの絵）
//   photo    … 写真のファイル（img/ の中。無ければ emoji）

const MENU_DATA = [
  // ---- 弁当 ----
  { id: "chickennanban",   code: "A",  name: "チキン南蛮弁当", price: 500, shop: "bento", category: "bento", popular: 1 },
  { id: "toritennanban",   code: "B",  name: "とり天南蛮弁当", price: 500, shop: "bento", category: "bento" },
  { id: "toriten",         code: "C",  name: "とり天弁当", price: 500, shop: "bento", category: "bento" },
  { id: "shogayaki",       code: "D",  name: "生姜焼き弁当", price: 500, shop: "bento", category: "bento" },
  { id: "yasaiitame",      code: "E",  name: "野菜炒め弁当", price: 500, shop: "bento", category: "bento" },
  { id: "shiromifry",      code: "F",  name: "白身フライ弁当", price: 500, shop: "bento", category: "bento", popular: 2 },
  { id: "tonkatsu",        code: "U",  name: "とんかつ弁当", price: 600, shop: "bento", category: "bento" },
  { id: "mix1",            code: "G",  name: "ミックス①弁当（チキン南蛮×とり天南蛮）", price: 500, shop: "bento", category: "bento" },
  { id: "mix2",            code: "Z",  name: "ミックス②弁当（コロッケ×白身フライ）", price: 500, shop: "bento", category: "bento" },
  { id: "mix3",            code: "DD", name: "ミックス③弁当（とんかつ×生姜焼き）", price: 500, shop: "bento", category: "bento" },
  { id: "hamkatsu",        code: "V",  name: "ハムカツ弁当", price: 500, shop: "bento", category: "bento" },
  { id: "chickenkatsu",    code: "W",  name: "チキンカツ弁当", price: 500, shop: "bento", category: "bento" },
  { id: "croquette",       code: "SP", name: "コロッケ弁当", price: 500, shop: "bento", category: "bento" },
  // ---- 丼 ----
  { id: "yakinikudon",     code: "AA", name: "焼肉丼", price: 500, shop: "bento", category: "don", popular: 3 },
  { id: "saucekatsudon",   code: "R",  name: "ソースかつ丼", price: 500, shop: "bento", category: "don", pick: true },
  { id: "katsudon",        code: "H",  name: "かつ丼", price: 550, shop: "bento", category: "don" },
  { id: "oyakodon",        code: "I",  name: "親子丼", price: 500, shop: "bento", category: "don" },
  { id: "butadon",         code: "J",  name: "豚丼", price: 500, shop: "bento", category: "don" },
  { id: "chikichikidon",   code: "K",  name: "チキチキ丼", price: 500, shop: "bento", category: "don" },
  { id: "chukadon",        code: "L",  name: "中華丼", price: 500, shop: "bento", category: "don" },
  { id: "ebifurydon",      code: "Y",  name: "エビフライ丼", price: 500, shop: "bento", category: "don" },
  // ---- カレー ----
  { id: "toritencurry",    code: "N",  name: "とり天カレー", price: 550, shop: "bento", category: "curry" },
  { id: "curryrice",       code: "M",  name: "カレーライス", price: 500, shop: "bento", category: "curry" },
  { id: "katsucurry",      code: "CC", name: "かつカレー", price: 600, shop: "bento", category: "curry" },
  // ---- 麺とご飯 ----
  { id: "yakiudon",        code: "BB", name: "焼うどん", price: 400, shop: "bento", category: "men", emoji: "🍜" },
  { id: "ankakeyakisoba",  code: "P",  name: "あんかけ焼きそば", price: 500, shop: "bento", category: "men", emoji: "🍜" },
  { id: "chahan",          code: "O",  name: "チャーハン", price: 450, shop: "bento", category: "men", emoji: "🍳" },
  { id: "ebipilaf",        code: "EP", name: "エビピラフ", price: 450, shop: "bento", category: "men", emoji: "🍤" },
  // ---- おにぎりとパック（量は選べない）----
  { id: "yakionigiri",     code: "SO", name: "焼おにぎり", price: 100, shop: "bento", category: "side", emoji: "🍙" },
  { id: "wakameonigiri",   code: "SW", name: "わかめおにぎり", price: 100, shop: "bento", category: "side", emoji: "🍙" },
  { id: "onitoripack",     code: "OT", name: "おにとりパック（おにぎり＋とり天）", price: 250, shop: "bento", category: "side", emoji: "🍙" },
  { id: "oninanpack",      code: "ON", name: "おになんパック（おにぎり＋チキン南蛮）", price: 250, shop: "bento", category: "side", emoji: "🍙" },
  { id: "onitorinanpack",  code: "OP", name: "おにとりなんパック（おにぎり＋とり天南蛮）", price: 250, shop: "bento", category: "side", emoji: "🍙" },
  // ---- パン（架空の見本）----
  { id: "melon",    name: "メロンパン",   price: 150, shop: "pan", category: "pan" },
  { id: "curry",    name: "カレーパン",   price: 180, shop: "pan", category: "pan" },
  { id: "cream",    name: "クリームパン", price: 150, shop: "pan", category: "pan" },
  { id: "yakisoba", name: "やきそばパン", price: 200, shop: "pan", category: "pan" },
];

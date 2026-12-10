// SharePoint のリストの形（カード131）。docs/リストの形.md と同じ中身を、ensureLists() が使える形にしたもの
// ※ 列の名前（内部名）は英数字にする（日本語の内部名は %xx の形になって読みにくいため）。表示名は日本語
// ※ 項目の名前は仮。生徒の話し合いで決まったら直す

export type FieldType = 'Text' | 'Note' | 'Number' | 'Boolean' | 'DateTime';

export interface IFieldDef {
  name: string;       // 内部名（REST で使う名前）
  title: string;      // 表示名
  type: FieldType;
  indexed?: boolean;  // インデックスを付ける（日付・注文の番号など、しぼりこむ列）
}

export interface IListDef {
  key: string;            // spData の中の呼び名
  title: string;          // リストの名前（月ごとのリストは「注文_」＋年月）
  monthly?: boolean;      // 月ごとに分けるか
  studentAdds?: boolean;  // 生徒が足すリストか（自分のアイテムだけ読める・編集はできない）
  allRead?: boolean;      // 生徒が足すが、みんなが読めるリスト（名前を入れない・カード178 の「受付」）
  fields: IFieldDef[];
}

// 写真の ライブラリ（カード231）：メニューの 写真（例 chickennanban.webp）を 置く。リスト（LISTS）ではなく ドキュメントの ライブラリ。
// 列は 足さない。メニューの リストの Photo 列（ファイル名）で 品と つなぐ。読むのは サイトの みんな（権限は サイトのまま）
export const PHOTO_LIBRARY = 'お弁当の写真';

// 注文の月ごとのリストの名前（例「注文_2026-11」）
export function monthlyTitle(base: string, date: string): string {
  return base + '_' + date.slice(0, 7);
}

export const LISTS: IListDef[] = [
  {
    key: 'orders', title: '注文', monthly: true, studentAdds: true,
    fields: [
      { name: 'OrderId', title: '注文の番号（見分け）', type: 'Text', indexed: true },
      { name: 'OrderDate', title: 'お弁当の日', type: 'Text', indexed: true }, // "2026-11-24"（日付の文字で くらべる）
      { name: 'Shop', title: 'お店', type: 'Text' },
      { name: 'ItemsJson', title: '品（JSON）', type: 'Note' },
      { name: 'TotalCount', title: '個数', type: 'Number' },
      { name: 'TotalPrice', title: '金額', type: 'Number' },
      { name: 'OrderNo', title: '控えの番号（178番から 使わない。番号は 受付の順で決める）', type: 'Number' },
      { name: 'PersonClass', title: 'クラス', type: 'Text' },
      { name: 'PersonNumber', title: '出席番号', type: 'Text' },
      { name: 'PersonName', title: '名前（見せるだけ）', type: 'Text' },
      { name: 'Buyer', title: '買う人（student／staff）', type: 'Text' },
      { name: 'EnteredBy', title: 'だれが入れたか（事務室 など）', type: 'Text' },
    ],
  },
  {
    // 受付の順（カード178）：注文1つに1行。名前・クラスは入れない（だれでも読める）。
    // 控えの番号は「その日の 受付の行を ID（SharePoint が付ける通し番号）の小さい順に並べた 何番目か」。上限も この順で数える
    key: 'tickets', title: '受付', monthly: true, studentAdds: true, allRead: true,
    fields: [
      { name: 'OrderId', title: '注文の番号（見分け）', type: 'Text', indexed: true },
      { name: 'OrderDate', title: 'お弁当の日', type: 'Text', indexed: true },
      { name: 'LinesJson', title: '品と個数（JSON：id・qty だけ。代わりの注文は size も）', type: 'Note' },
      // カード246：事務室の「代わりに注文」の 本人（SharePoint の 人の ID・数字だけ）。本人の画面が 自分の分を さがす。名前は 入れない
      { name: 'ForUser', title: '代わりの注文の 本人（人の ID）', type: 'Number', indexed: true },
    ],
  },
  {
    // 生徒も 足す（売り切れの取り消し・自分の取り消し・カード178）。みんな読める（名前なし）・カード184
    key: 'status', title: '状態の記録', monthly: true, studentAdds: true, allRead: true,
    fields: [
      { name: 'OrderId', title: '注文の番号（見分け）', type: 'Text', indexed: true },
      { name: 'OrderDate', title: 'お弁当の日', type: 'Text', indexed: true },
      { name: 'Status', title: '状態', type: 'Text' },
      { name: 'By', title: 'だれが', type: 'Text' },
      { name: 'Fix', title: '直した', type: 'Boolean' },
      { name: 'Auto', title: '自動（来なかった）', type: 'Boolean' },
      { name: 'ClientRowId', title: '行の見分け（2回入らないように・カード222）', type: 'Text', indexed: true },
    ],
  },
  {
    key: 'menu', title: 'メニュー',
    fields: [
      { name: 'ItemId', title: '品の見分け', type: 'Text', indexed: true },
      { name: 'Code', title: '記号', type: 'Text' },
      { name: 'Price', title: '値段', type: 'Number' },
      { name: 'Shop', title: 'お店', type: 'Text' },
      { name: 'Category', title: 'なかま', type: 'Text' },
      { name: 'DailyLimit', title: '1日に作れる数', type: 'Number' },
      { name: 'SortOrder', title: '並び順', type: 'Number' },
      { name: 'Photo', title: '写真（お弁当の写真の ファイル名）', type: 'Text' }, // カード231：例 "chickennanban.webp"。空なら なかまの絵
    ],
  },
  {
    // 値段の履歴（カード224・11/20 先生の決定）：値段を かえるときは「いつから・いくら」の行を 足すだけ（メニューの値段は 書きかえない）。
    // 注文は 注文した日（作った時刻の 日本の日）に 合う いちばん新しい行の 値段。どの行も 合わない日は メニューの値段
    key: 'prices', title: '値段の履歴',
    fields: [
      { name: 'ItemId', title: '品の見分け', type: 'Text', indexed: true },
      { name: 'Price', title: '値段', type: 'Number' },
      { name: 'FromDate', title: 'いつから（この日の注文から）', type: 'Text', indexed: true },
    ],
  },
  {
    // 注文の確かめ（カード224）：先生の分か・代わりの注文か を、注文の日（今日から先の注文）に 事務室・弁当屋さんの画面が 確かめて 足す。
    // 1行に 何件も（JSON：{ 注文の見分け: { b: 'staff'|'student', e: 代わりの注文を 信じるか } }）。同じ注文は いちばん前の行が 決まり
    key: 'checks', title: '注文の確かめ', monthly: true,
    fields: [
      { name: 'ChecksJson', title: '確かめた注文（JSON）', type: 'Note' },
    ],
  },
  {
    // ポイントのまとめ（カード224・Codex 9）：前の月の「受け取り済で たまった ポイント」を 人ごとに 1行（JSON）。足すだけ（同じ月は いちばん新しい行）。
    // 注文は 3か月分しか 読まないので、それより前の ポイントは この行で 数える
    key: 'pointsums', title: 'ポイントのまとめ',
    fields: [
      { name: 'SumMonth', title: '月', type: 'Text', indexed: true },
      { name: 'PointsJson', title: '人ごとの ポイント（JSON）', type: 'Note' },
    ],
  },
  {
    key: 'events', title: '行事の日',
    fields: [
      { name: 'EventDate', title: '日', type: 'Text', indexed: true },
      { name: 'EventName', title: '行事の名前', type: 'Text' },
      { name: 'On', title: '予約できない', type: 'Boolean' },
    ],
  },
  {
    key: 'limits', title: '上限',
    fields: [
      { name: 'LimitDate', title: '日', type: 'Text', indexed: true },
      { name: 'LimitsJson', title: '品ごとの上限（JSON）', type: 'Note' },
    ],
  },
  {
    // いつもの数（カード237）：品ごとの 毎日の 作れる数（JSON：{ 品: 数 か null }）。足すだけ・いちばん新しい行。メニューの DailyLimit より 先
    key: 'usual', title: 'いつもの数',
    fields: [
      { name: 'LimitsJson', title: '品ごとの いつもの数（JSON）', type: 'Note' },
    ],
  },
  {
    key: 'stops', title: '売り切れ',
    fields: [
      { name: 'StopDate', title: '日', type: 'Text', indexed: true },
      { name: 'ItemId', title: '品', type: 'Text' },
      { name: 'Stopped', title: '売り切れ', type: 'Boolean' },
    ],
  },
  {
    key: 'closed', title: '止めた日',
    fields: [
      { name: 'ClosedDate', title: '日', type: 'Text', indexed: true },
      { name: 'Closed', title: '止める', type: 'Boolean' },
      { name: 'By', title: 'だれが', type: 'Text' },
    ],
  },
  {
    key: 'release', title: '来なかったの解除',
    fields: [
      { name: 'Person', title: '人（クラス＋番号）', type: 'Text', indexed: true },
      { name: 'By', title: 'だれが', type: 'Text' },
    ],
  },
  {
    key: 'points', title: 'ポイント使用',
    fields: [
      { name: 'Person', title: '人（クラス＋番号）', type: 'Text', indexed: true },
      { name: 'Points', title: '使ったポイント', type: 'Number' },
      { name: 'By', title: 'だれが', type: 'Text' },
      { name: 'ClientRowId', title: '行の見分け（2回入らないように・カード222）', type: 'Text', indexed: true },
      { name: 'RequestId', title: '交換の頼み（カード293）', type: 'Text', indexed: true },
      { name: 'Kind', title: 'しゅるい（承認済み／取り消し・カード293）', type: 'Text' },
    ],
  },
  {
    // 🎁 ポイントの交換の頼み（カード293）：生徒が「🎁 交換する」を押すと 1行（足すだけ）。生徒は 自分の分だけ 読める。
    // 承認・取り消しは ポイント使用 の行（RequestId）で 決める（生徒が この表に 何を足しても ポイントは へらない／ふえない）
    key: 'swaps', title: 'ポイント交換', studentAdds: true,
    fields: [
      { name: 'ReqId', title: '頼みの番号（見分け）', type: 'Text', indexed: true },
      { name: 'Person', title: '人（クラス＋番号）', type: 'Text', indexed: true },
      { name: 'Code', title: 'お店で見せる 3文字', type: 'Text' },
    ],
  },
  {
    key: 'reviews', title: '感想', studentAdds: true,
    fields: [
      { name: 'Rid', title: '感想の番号', type: 'Text', indexed: true },
      { name: 'ItemId', title: '品', type: 'Text' },
      { name: 'ItemName', title: '品の名前', type: 'Text' },
      { name: 'EatDate', title: '食べた日', type: 'Text', indexed: true },
      { name: 'Stars', title: '星', type: 'Number' },
      { name: 'TagsJson', title: 'ハッシュタグ（JSON）', type: 'Note' },
      { name: 'Body', title: '感想の文（伏せ字のあと）', type: 'Note' },
      { name: 'Replaces', title: '直した前の番号', type: 'Text' },
    ],
  },
  {
    // おいしそう（カード233・11/22 会議 決まったこと2）：品の ♡。1行＝だれかが 押した（On はい）／もどした（いいえ）。足すだけ。
    // 人ごと・品ごとに いちばん新しい行が 今の ♡。数を出すので みんな読める（名前の列は 無い）。画面には 数だけ（だれが押したかは 出さない）
    key: 'likes', title: 'おいしそう', studentAdds: true, allRead: true,
    fields: [
      { name: 'ItemId', title: '品', type: 'Text', indexed: true },
      { name: 'On', title: 'おいしそう（♥）', type: 'Boolean' },
    ],
  },
  {
    // 📣 報告（カード291）：どの画面からも「📣」で 画面写真＋ひとこと。生徒は 自分の分だけ 読める。事務室・持ち主は ぜんぶ
    key: 'reports', title: '報告', studentAdds: true,
    fields: [
      { name: 'Kind', title: 'しゅるい（こわれている／使いにくい／アイデア）', type: 'Text' },
      { name: 'Body', title: 'ひとこと（200字まで）', type: 'Note' },
      { name: 'Photo', title: '画面写真（小さい JPEG・data URL）', type: 'Note' },
      { name: 'Version', title: '版', type: 'Text' },
      { name: 'Screen', title: '画面', type: 'Text' },
      { name: 'Device', title: '端末', type: 'Text' },
    ],
  },
  {
    key: 'voices', title: '声', studentAdds: true,
    fields: [
      { name: 'Body', title: '声（伏せ字のあと）', type: 'Note' },
      { name: 'Kind', title: 'しゅるい', type: 'Text' },
    ],
  },
  {
    key: 'bills', title: '請求済',
    fields: [
      { name: 'Person', title: '先生', type: 'Text', indexed: true },
      { name: 'BillMonth', title: '月', type: 'Text', indexed: true },
      { name: 'BillCount', title: '回数', type: 'Number' },
      { name: 'Total', title: '合計', type: 'Number' },
      { name: 'ClientRowId', title: '行の見分け（2回入らないように・カード222）', type: 'Text', indexed: true },
    ],
  },
  {
    key: 'purges', title: '消した記録',
    fields: [
      { name: 'Grade', title: '学年', type: 'Text' },
      { name: 'People', title: '人数', type: 'Number' },
      { name: 'Orders', title: '注文の数', type: 'Number' },
      { name: 'RowCount', title: '行の数', type: 'Number' },
      { name: 'By', title: 'だれが', type: 'Text' },
    ],
  },
];

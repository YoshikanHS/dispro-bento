// SharePoint 版の data.js（カード131）
// 試作の dispro-studio\注文\data.js と 同じ名前の関数を そろえ、中身を SharePoint REST（this.context.spHttpClient）にした
// ・Graph は使わない。読むのは SharePoint のリストだけ（docs/リストの形.md）
// ・data.js は localStorage を そのつど読む「待たない」形なので、画面（132番）をそのまま使えるように、
//   はじめに init() で 要るリストを読みこんで ここに おぼえ（読むのは待たない）、足すときは ここに足してから SharePoint へ送る
//   送れなかった分は このブラウザの「送る箱」（bento-sp-outbox）に残し、flushOutbox() で送りなおす
// ・だれか（注文した人）は SharePoint の「作成者」で決める（行の中の名前は信じない）。事務室が代わりに入れた分だけ、行の クラス＋番号 を使う
// ・本物のサイトには まだ つながない（先生のログインのあと）。リストを作る ensureLists() は サイトの所有者が開いたときだけ動く
// ※ 項目の名前は仮。生徒の話し合いで決まったら直す

import { SPHttpClient, type SPHttpClientResponse, type ISPHttpClientOptions } from '@microsoft/sp-http';
import { LISTS, PHOTO_LIBRARY, monthlyTitle, type IListDef, type IFieldDef } from './listSchema';

// ---- 行の形（data.js と同じ）----
export interface IOrderLine { id: string; name: string; size?: string; price: number; qty: number; }
export interface IOrder {
  kind?: string; id: string; shop: string; date: string; items: IOrderLine[]; totalCount: number; totalPrice: number;
  orderedAt?: string; no?: number | string; person?: string; personClass?: string; personNumber?: string; personName?: string;
  buyer?: string; enteredBy?: string; status?: string;
  practice?: boolean; // 🧪 練習の注文（カード351）。addOrders に わたすと、練習モードの あいだだけ 練習の注文に なる
  authorId?: number; // 作成者（SharePoint の Author/Id）。自分の注文かは これで見分ける（カード189）
  spId?: number; // SharePoint が付けた 行の ID（重ならない通し番号）。控えの番号は これの順で決める（カード178）
}
export interface IStatusRow { kind: 'status'; orderId: string; status: string; by?: string; fix?: boolean; auto?: boolean; at?: string; authorId?: number; spId?: number; date?: string; } // authorId：その行を足した人（カード208）・spId：SharePoint の 行の ID・date：注文の日（カード218）
export interface IReleaseRow { kind: 'release'; person: string; by?: string; at?: string; }
// photo：写真の アドレス（お弁当の写真 ライブラリ・カード231）。無ければ 画面が なかまの絵を出す。photoFile：メニューの Photo 列の ファイル名
export interface IMenuItem { id: string; code?: string; name: string; price: number; shop: string; category: string; dailyLimit?: number; photo?: string; photoFile?: string; }
export interface IReview { rid: string; item: string; itemName?: string; date: string; stars: number; tags?: string[]; text?: string; replaces?: string; at?: string; }
export interface IPointUse { person: string; points: number; by?: string; at?: string; requestId?: string; kind?: string; authorId?: number; }
// 🎁 ポイントの交換の頼み（カード293）：生徒が「🎁 交換する」を押すと 1行（足すだけ）。承認・取り消しは 弁当屋さん・事務室が ポイント使用 に 行を足す
export interface ISwapRequest { id: string; person: string; code: string; at?: string; authorId?: number; }
export interface ISwapView extends ISwapRequest { state: '承認待ち' | '承認済み' | '取り消し'; by: string; doneAt: string; }
export const SWAP_STATE = { waiting: '承認待ち', approved: '承認済み', canceled: '取り消し' } as const;
// お店で 見せる 3文字（まちがえやすい 0・O・1・I・B・8 などは 使わない）
function swapCode(): string { const c = 'ACDEFGHJKLMNPQRTUVWXY34679'; let out = ''; for (let i = 0; i < 3; i++) out += c[Math.floor(Math.random() * c.length)]; return out; }
export interface IBill { person: string; month: string; count: number; total: number; at?: string; }
export interface IPurge { grade: string; people: number; orders: number; rows: number; by?: string; at?: string; }
type GroupKind = 'staff' | 'office' | 'shop';
export interface IUserInfo { account: string; class: string; number: string; name: string; role?: string; }
interface IOutboxRow { list: string; body: Record<string, unknown>; maybeSent?: boolean; } // maybeSent：送ったが 返事が来なかった（届いているかも・カード186）
// 送る箱の行の形か（list と body がある）
function isOutboxRow(r: unknown): r is IOutboxRow {
  const x = r as IOutboxRow | undefined;
  return !!x && typeof x === 'object' && typeof x.list === 'string' && x.list !== '' && !!x.body && typeof x.body === 'object';
}
// 受付の行（カード178）：注文1つに1行・名前なし。spId は SharePoint が付けた ID（送り終わるまで 無い）
interface ITicket { orderId: string; date: string; spId?: number; created?: string; lines: { id: string; qty: number; size?: string }[]; authorId?: number; author?: string; forUser?: number; } // authorId・author：受付を足した人（SharePoint が付ける・カード210） // created：SharePoint が付けた 作った時刻（止めた時刻と くらべる・カード187）
// 売り切れにした／止めた の記録（いつ：SharePoint の 作った時刻。リストごとに ID の数え方が ちがうので 時刻で くらべる・カード187）
interface IStopRow { date: string; item: string; stopped: boolean; at: string; }
interface IClosedRow { date: string; closed: boolean; at: string; }

export const STATUS = { unpaid: '未払い', paid: '支払済', received: '受け取り済', canceled: '取り消し', noshow: '来なかった' };
export const SIZE_NAMES: Record<string, string> = { small: '小盛り', normal: '普通', large: '大盛り' };
export const EXPORT_KINDS: Record<string, string> = { order: '注文', status: '状態', noshow: '来なかった', point: 'ポイント', review: '感想' };

// 数のきまり（data.js の上と同じ）
export const PICKUP_DEADLINE = '13:00';
// 今日の分を 受け付ける時間（試作の ORDER_OPEN・ORDER_DEADLINE と同じ）。SharePoint の 作った時刻で 見る（カード192 ②）
export const ORDER_OPEN = '08:00';
export const ORDER_DEADLINE = '10:45';
export const NOSHOW_DAYS = 30;
export const NOSHOW_LIMIT = 3;
// 何日先まで 予約できるか（試作 app.js の RESERVE_DAYS と同じ・カード223 の 読みなおしの はんい）
export const RESERVE_DAYS = 7;
// 1人が 1日に 同じ品を 注文できる数（試作 app.js の MAX_PER_ITEM と LIMIT_PER = "day"・11/19 夜の決定①・カード198）
export const PER_PERSON_DAY_MAX = 3;
// まとめの上限（カード307・11/25 事務室の先生「カレー3種を まとめて6食で 自動で SOLD OUT」）。
// 「いつもの数」「上限（この日だけ）」の LimitsJson に、品の記号の かわりに "g:品,品,品" の キーで 入れる（リストは ふやさない）。
// ここは はじめの値（いつもの数に そのキーが 無いとき）。null ＝ 上限なし
export const DEFAULT_GROUP_LIMITS: Record<string, number | null> = { 'g:curryrice,katsucurry,toritencurry': 6 };
export const GROUP_PREFIX = 'g:';
// 3個を こえて 取り消したときの 状態の行の By（事務室の画面で わけが 分かるように）
const BY_DAY_MAX = '1日3個まで';
export const POINT_USE = 20;
export const POINT_DISCOUNT_YEN = 200; // 20ポイントで 200円引き（カード314）
export const POINT_MIN_YEN = 500; // 11/24 放課後 先生「500円以上 お買い物した人が 1ポイント」（前は 400）
// 量ごとの 値段の差（試作 app.js の SIZE_PRICE と同じ・今は ぜんぶ 0円）。値段を 計算しなおすとき（カード209）に使う
export const SIZE_PRICE: Record<string, number> = { small: 0, normal: 0, large: 0 };
const MASK_WORDS: string[] = []; // 伏せ字にすることば（data.js と同じ表を入れる）

// 控えの番号が まだ決まっていない（SharePoint へ 送り終わる前の）注文の 番号のかわり。画面は "No." + no と出す（カード178）
export const NO_PENDING = '…（番号を受け取り中）';
// 生徒の画面で、前の日の 注文の 番号（受付を 今日から先しか 読まないので 分からない・カード223）
export const NO_PAST = '—';
// 同時に 聞く 通信の 数（カード223 ②）
const MAX_PARALLEL = 6;

// 生徒の権限レベル（カード184）：名前と 中身（ViewListItems 1 ＋ AddListItems 2 ＋ Open 65536 ＋ ViewPages 131072）
const ADD_ONLY_ROLE = '追加だけ';
const ADD_ONLY_LOW = 1 + 2 + 65536 + 131072;

const ODATA = { Accept: 'application/json;odata=nometadata', 'Content-Type': 'application/json;odata=nometadata' };

function two(n: number): string { return (n < 10 ? '0' : '') + n; }
function dayKey(d: Date): string {
  return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
}
// SharePoint の 時刻（UTC の文字）→ 日本時間の 日（"2026-11-24"）と 分（9:30 → 570）
function jst(iso: string): { day: string; min: number } {
  const t = new Date(new Date(iso).getTime() + 9 * 3600 * 1000);
  return { day: t.getUTCFullYear() + '-' + two(t.getUTCMonth() + 1) + '-' + two(t.getUTCDate()), min: t.getUTCHours() * 60 + t.getUTCMinutes() };
}
const hm = (s: string): number => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
// $batch の 返事を 読む（カード263）：パートごとに「HTTP/1.1 200 OK」の 数と、空の行の あとの JSON
function parseBatch(text: string): { status: number; body: string }[] {
  const first = text.match(/^--([^\r\n]+)/m);
  if (!first) return [];
  const parts = text.split('--' + first[1]).slice(1).filter((p) => !/^--/.test(p));
  const out: { status: number; body: string }[] = [];
  for (const p of parts) {
    const m = p.match(/HTTP\/1\.1 (\d{3})[^\r\n]*\r?\n((?:[^\r\n]+\r?\n)*)\r?\n([\s\S]*)$/); // 見出しの 行（無くても よい）→ 空の 行 → 中身
    if (!m) continue;
    out.push({ status: Number(m[1]), body: m[3].trim() });
  }
  return out;
}
function batchResponse(status: number, body: string): SPHttpClientResponse {
  return { ok: status >= 200 && status < 300, status, statusText: '', headers: { get: (): null => null },
    json: () => Promise.resolve(body ? JSON.parse(body) : {}), text: () => Promise.resolve(body),
    clone: () => ({ json: () => Promise.resolve(body ? JSON.parse(body) : {}) }) } as unknown as SPHttpClientResponse;
}
// おぼえた答えを 返事の形にする（カード256）
function snapResponse(body: unknown): SPHttpClientResponse {
  const st = body && typeof body === 'object' ? (body as { __status?: number }).__status : undefined;
  if (st) return { ok: false, status: st, statusText: '', headers: { get: (): null => null }, json: () => Promise.resolve({}) } as unknown as SPHttpClientResponse;
  return { ok: true, status: 200, statusText: 'OK', headers: { get: (): null => null }, json: () => Promise.resolve(JSON.parse(JSON.stringify(body))) } as unknown as SPHttpClientResponse;
}
function str(v: unknown): string { return v === undefined || v === null ? '' : String(v); }
// 🧪 練習モード（カード351）：オン／オフは「止めた日」の リストに ClosedDate＝practice の 行（Closed はい＝オン・足すだけ。事務室が 書く）。
// 「練習の注文を ぜんぶ消す」は ClosedDate＝practice-clear の 行（その時刻より 前の 練習の注文を 出さない・足すだけ）。
// 練習の注文は 注文の番号を「p-」で 始める（新しい列は 足さない）。受付（番号・上限）には 書かない
export const PRACTICE_DAY = 'practice';
export const PRACTICE_CLEAR = 'practice-clear';
// カード370：「🧪 練習の注文を ぜんぶ消す」で 取り消した 行の「だれが」
export const PRACTICE_CLEAR_BY = '🧪 練習を消す';
// 🎟 ポイントの オン／オフ（カード357）：「止めた日」の リストに ClosedDate＝points-off（Closed はい＝オフ）
export const POINTS_OFF = 'points-off';
// 🏷 食札に 名前（カード360）：「止めた日」の リストに ClosedDate＝label-names（Closed はい＝名前を 出す・はじめは 出さない）
// 食札は FAX で 学校の 外へ 出るので、先生の OK が 出るまで オフ
export const LABEL_NAMES = 'label-names';
// 🚫 来なかった の 数え（カード368・11/27 先生 OK）：「止めた日」の リストに ClosedDate＝noshow-on（Closed はい＝数える・はじめは オフ）
// 受け取り済を 押す人が 決まるまでの 安全策。オフの あいだは 来なかった に しない・止めない（行は 消さない → オンで 今まで どおり）
export const NOSHOW_ON = 'noshow-on';
export function isPracticeId(id: unknown): boolean { return /^p-/.test(str(id)); }
function num(v: unknown): number { return Number(v) || 0; }
// カード377：本人の ID が まだ 分からない 人の「人」を クラス＋番号から 作る（マイナスの 数・名前は 使わない）。0 は 返さない
function unknownPersonId(cls: string | undefined, no: string | undefined): number {
  const s = str(cls).replace(/s+/g, '') + '|' + str(no).replace(/s+/g, '');
  if (s === '|') return 0;
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) % 1000000007;
  return -(1 + Math.abs(h) % 2000000000);
}
// メニューで 読む列（カード231：Photo は 無いときが あるので 別に足す）
const MENU_SELECT = ['Title', 'ItemId', 'Code', 'Price', 'Shop', 'Category', 'DailyLimit', 'SortOrder'];
// 写真の ファイル名（カード231）：英数字・.・_・- と 画像の 拡張子だけ（画面は 写真の アドレスを HTML の文字に 入れるので、ほかの字は 使わない）
function photoFileName(v: unknown): string | undefined {
  const s = str(v).trim();
  return /^[A-Za-z0-9][A-Za-z0-9._-]{0,80}\.(webp|jpe?g|png)$/i.test(s) ? s : undefined;
}
function decodeURIComponentSafe(s: string): string { try { return decodeURIComponent(s); } catch { return s; } }
function parseJson<T>(v: unknown, fallback: T): T {
  try { return v ? (JSON.parse(String(v)) as T) : fallback; } catch { return fallback; }
}

// 保存（localStorage）が 使えない 画面（Teams アプリの中・プライベート など）では、画面を 開いている 間だけの 入れ物に する（カード193）
// 試すのは 入れ物が かわったとき だけ（試験では 人ごとに 入れ物が ちがう）
interface IStore { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void; }
const MEMORY = new Map<string, string>();
const memoryStore: IStore = { getItem: (k) => (MEMORY.has(k) ? MEMORY.get(k) as string : null), setItem: (k, v) => { MEMORY.set(k, String(v)); }, removeItem: (k) => { MEMORY.delete(k); } };
let checkedStore: unknown;
export function store(): IStore {
  try {
    const s = localStorage;
    if (s !== checkedStore) { s.setItem('bento-store-test', '1'); s.removeItem('bento-store-test'); checkedStore = s; }
    return s;
  } catch {
    return memoryStore;
  }
}
export function storeWorks(): boolean { return store() !== memoryStore; }

export class SpData {
  public readonly STATUS = STATUS;
  public readonly SWAP_STATE = SWAP_STATE; // カード293
  public readonly SIZE_NAMES = SIZE_NAMES;
  public readonly EXPORT_KINDS = EXPORT_KINDS;

  private orders: IOrder[] = [];
  private statusRows: IStatusRow[] = [];
  private tickets: ITicket[] = [];
  private releases: IReleaseRow[] = [];
  private menu: IMenuItem[] = [];
  private events: Record<string, string> = {};
  private limits: Record<string, Record<string, number | null>> = {};
  private stops: Record<string, Record<string, boolean>> = {};
  private closed: Record<string, boolean> = {};
  private stopRows: IStopRow[] = [];
  private closedRows: IClosedRow[] = [];
  private pointUses: IPointUse[] = [];
  private swapRows: ISwapRequest[] = []; // カード293
  private reviews: IReview[] = [];
  private voices: { text: string; kind?: string; at?: string }[] = [];
  private bills: IBill[] = [];
  private purges: IPurge[] = [];
  private sending: Promise<number> | undefined;
  // 状態の記録の「だれが」（By）の はじめの値。mountScreen が 画面ごとに入れる（弁当屋さん・事務室・カード182）
  public by = '';
  // 画面へのお知らせ（mountScreen が 注文画面の order-message に出す）：番号が決まった／売り切れでした（カード178）
  public onNotice: ((text: string, result: 'done' | 'failed') => void) | undefined;

  public constructor(
    private readonly http: SPHttpClient,
    private readonly webUrl: string,
    private readonly me: { displayName: string; loginName: string },
  ) {}

  // ================= 前に読んだ答えで すぐ出す（カード256・11/23 本物の通しで 品が見えるまで 3.3〜4.9秒）=================
  // 生徒の画面：はじめに読んだ 答え（GET の アドレス → 返ってきた JSON）を この ブラウザに おぼえ、次に 開いたときは まず それで init して すぐ 画面を出す。
  // そのあと ふつうに 読みなおして（うら）、ちがえば 画面を 出しなおす（BentoOrderWebPart）。
  // ・アドレスに 今日の日付が 入る 読みかた（受付・状態の記録）は、日が かわれば おぼえた答えが 使われない（読みに行く）
  // ・おぼえた答えで init している間は 送らない（送る・番号を 決めるのは ふつうの 読みなおしの あと）
  // ・事務室・弁当屋さん・持ち主（ほかの人の 注文を 読む画面）は おぼえない（大きい・ほかの人の 名前を ブラウザに のこさない）
  private snapUse: Record<string, unknown> | undefined;
  private snapRec: Record<string, unknown> | undefined;
  private snapWait: Promise<unknown>[] = [];
  private rememberAnswer(url: string, res: SPHttpClientResponse): void {
    const rec = this.snapRec;
    const r = res as unknown as { ok?: boolean; status?: number; clone?: () => { json: () => Promise<unknown> } };
    if (!rec || !r) return;
    // 無い（404）・列が無い（400）も おぼえる（2回目に 聞きに行かない）。ほかの 失敗（429・500台）は おぼえない
    if (r.status === 404 || r.status === 400) { rec[url] = { __status: r.status }; return; }
    if (!r.ok || typeof r.clone !== 'function') return;
    this.snapWait.push(r.clone().json().then((b) => { rec[url] = b; }, () => undefined));
  }
  // おぼえはじめる／やめる
  public recordAnswers(on: boolean): void { this.snapRec = on ? {} : undefined; this.snapWait = []; }
  // おぼえた答え（JSON の文字）。生徒の画面でないとき・大きすぎるとき（maxChars）は undefined
  public async answersJson(maxChars: number): Promise<string | undefined> {
    await Promise.all(this.snapWait);
    if (!this.snapRec || !this.studentView) return undefined;
    const text = JSON.stringify({ v: 1, at: new Date().toISOString(), rows: this.snapRec });
    return text.length <= maxChars ? text : undefined;
  }
  // おぼえた答えを 使う（使えたら true）／やめる
  public useAnswers(text: string | null | undefined): boolean {
    try {
      const o = JSON.parse(text || 'null') as { v?: number; rows?: Record<string, unknown> } | null;
      if (!o || o.v !== 1 || !o.rows) return false;
      this.snapUse = o.rows;
      return true;
    } catch { return false; }
  }
  public stopAnswers(): void { this.snapUse = undefined; }
  public get usingAnswers(): boolean { return !!this.snapUse; }
  // 画面に 出ている 大事な所の「指紋」（読みなおしの 前と あとで くらべて、ちがえば 出しなおす）
  public fingerprint(): string {
    const today = dayKey(new Date());
    const mine = this.getOrdersByPerson(this.getUser()).map((o) => o.id + ':' + o.status + ':' + o.totalCount);
    return JSON.stringify([this.getMenu().map((m) => [m.id, m.name, m.price, m.photo || '', m.dailyLimit === undefined ? '' : m.dailyLimit, m.shop]), mine, this.getStops(today), this.getLimits(today), !!this.getClosed(today), this.getEvents(), this.getPractice(), this.getPointsOn(), this.getNoShowOn()]); // 🧪 練習モード（カード351）・🎟 ポイントの オン／オフ（カード357）が かわっても 出しなおす
  }

  // ================= $batch（カード263：本物の通しで 品が出るまでに 問い合わせ 57回）=================
  // init の間（batchOn）に 同じ時（同じ 動きの中）に 出した GET を、SharePoint の /_api/$batch に 20こずつ まとめて 1回で 聞く。
  // まとめた 返事が 読めない・数が 合わない・$batch が 断られた ときは、1つずつ 聞きなおす（画面は 止めない）。1回 だめなら この画面では もう まとめない
  // ・本物の 部品だけ（BentoOrderWebPart が useBatch を true に する）。にせの試験は 前のまま 1つずつ
  public useBatch = false;
  private batchOn = false;
  private batchQueue: { url: string; resolve: (r: SPHttpClientResponse) => void; reject: (e: unknown) => void }[] = [];
  private batchTimer: ReturnType<typeof setTimeout> | undefined;
  private batchGet(url: string): Promise<SPHttpClientResponse> {
    return new Promise<SPHttpClientResponse>((resolve, reject) => {
      this.batchQueue.push({ url, resolve, reject });
      if (!this.batchTimer) this.batchTimer = setTimeout(() => this.flushBatch(), 0);
    });
  }
  private flushBatch(): void {
    if (this.batchTimer) clearTimeout(this.batchTimer);
    this.batchTimer = undefined;
    const all = this.batchQueue.splice(0);
    for (let i = 0; i < all.length; i += 20) {
      const part = all.slice(i, i + 20);
      if (part.length === 1 || !this.useBatch) {
        for (const q of part) this.slot(() => this.http.get(q.url, SPHttpClient.configurations.v1, { headers: ODATA })).then(q.resolve, q.reject);
        continue;
      }
      this.sendBatch(part).catch(() => {
        // まとめて 聞けなかった → 1つずつ（この画面では もう まとめない）
        this.useBatch = false;
        try { console.warn('【お弁当】$batch が 使えなかったので 1つずつ 読みます'); } catch { /* そのまま */ }
        for (const q of part) this.slot(() => this.http.get(q.url, SPHttpClient.configurations.v1, { headers: ODATA })).then(q.resolve, q.reject);
      });
    }
  }
  private async sendBatch(part: { url: string; resolve: (r: SPHttpClientResponse) => void }[]): Promise<void> {
    const boundary = 'batch_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const body = part.map((q) => [
      '--' + boundary,
      'Content-Type: application/http',
      'Content-Transfer-Encoding: binary',
      '',
      'GET ' + q.url.replace(/ /g, '%20') + ' HTTP/1.1', // 空白は 1行を こわすので %20 に（カード274）
      'Accept: application/json;odata=nometadata',
      '',
      '',
    ].join('\r\n')).join('') + '--' + boundary + '--\r\n';
    const res = await this.slot(() => this.http.post(this.webUrl.replace(/\/$/, '') + '/_api/$batch', SPHttpClient.configurations.v1, {
      headers: { 'Content-Type': 'multipart/mixed; boundary=' + boundary, Accept: 'multipart/mixed' }, body,
    }));
    if (!res.ok) throw new Error('$batch ' + res.status);
    const answers = parseBatch(await res.text());
    if (answers.length !== part.length) throw new Error('$batch の 返事の 数が ちがう');
    part.forEach((q, i) => q.resolve(batchResponse(answers[i].status, answers[i].body)));
  }

  // ================= SharePoint とのやりとり =================

  // ② 同時に 聞く 通信は 6本まで（カード223・Codex 16：持ち主が 開くと 17〜21本 同時で、429 を 自分たちで 起こしやすい）
  private inFlight = 0;
  private waiters: (() => void)[] = [];
  private async slot<T>(fn: () => Promise<T>): Promise<T> {
    while (this.inFlight >= MAX_PARALLEL) await new Promise<void>((resolve) => this.waiters.push(resolve));
    this.inFlight += 1;
    try { return await fn(); } finally {
      this.inFlight -= 1;
      const next = this.waiters.shift();
      if (next) next();
    }
  }
  private readonly net = {
    get: (url: string, c: typeof SPHttpClient.configurations.v1, o?: ISPHttpClientOptions): Promise<SPHttpClientResponse> => {
      // カード256：前に読んだ答え（snapUse）が あれば 通信しないで すぐ返す。読んだ答えは おぼえる（snapRec）
      if (this.snapUse && Object.prototype.hasOwnProperty.call(this.snapUse, url)) return Promise.resolve(snapResponse(this.snapUse[url]));
      // カード263：init の間は 同じ時に 出した 読みこみを $batch に まとめる（useBatch のときだけ・だめなら 1つずつ）
      const p = this.batchOn || this.laterBatch ? this.batchGet(url) : this.slot(() => this.http.get(url, c, o));
      return p.then((res) => { this.rememberAnswer(url, res); return res; });
    },
    post: (url: string, c: typeof SPHttpClient.configurations.v1, o: ISPHttpClientOptions): Promise<SPHttpClientResponse> => this.slot(() => this.http.post(url, c, o)),
  };

  private api(path: string): string { return this.webUrl.replace(/\/$/, '') + '/_api/web/' + path; }
  private listPath(title: string): string { return "lists/getbytitle('" + title.replace(/'/g, "''") + "')"; }

  // 次のページのリンク（odata.nextLink）を たどって 全部読む
  public missingLists: string[] = []; // 読んだときに 無かった（404）リスト（カード221 ③）
  private async getAll(url: string): Promise<Record<string, unknown>[]> {
    const out: Record<string, unknown>[] = [];
    let next: string | undefined = url;
    while (next) {
      let res: SPHttpClientResponse = await this.net.get(next, SPHttpClient.configurations.v1, { headers: ODATA });
      // 429（混んでいる）・500台 は 間をあけて 2回まで やりなおす（カード192 ③）
      for (let k = 0; k < 2 && (res.status === 429 || res.status >= 500); k++) {
        const sec = Number(res.headers && typeof res.headers.get === 'function' ? res.headers.get('Retry-After') : '') || k + 1;
        await new Promise((resolve) => setTimeout(resolve, sec * 1000));
        res = await this.net.get(next, SPHttpClient.configurations.v1, { headers: ODATA });
      }
      if (res.status === 404) { // リストがまだ無い（どのリストか おぼえる・カード221 ③）
        const m = decodeURIComponent(next).match(/getbytitle\('(.+?)'\)/);
        if (m && this.missingLists.indexOf(m[1].replace(/''/g, "'")) < 0) this.missingLists.push(m[1].replace(/''/g, "'"));
        return out;
      }
      if (!res.ok) throw new Error('読めませんでした：' + res.status);
      const json = (await res.json()) as { value: Record<string, unknown>[]; 'odata.nextLink'?: string };
      out.push(...json.value);
      next = json['odata.nextLink'];
    }
    return out;
  }

  private items(title: string, select: string[], filter?: string, expandAuthor?: boolean): Promise<Record<string, unknown>[]> {
    const sel = select.concat(['Created']).concat(expandAuthor ? ['Author/Title', 'Author/Id'] : []).join(',');
    let q = this.api(this.listPath(title) + '/items?$top=5000&$select=' + sel);
    if (expandAuthor) q += '&$expand=Author';
    if (filter) q += '&$filter=' + encodeURIComponent(filter);
    return this.getAll(q);
  }

  // 1行足す（送れなかったら 送る箱へ）。送る箱に 保存できたら true
  // 状態の記録・ポイント使用・請求済 には 行の見分け（ClientRowId）を 付ける：返事が来なかったあと 同じ行を 2回 足さない（カード222 ①）
  private add(list: string, body: Record<string, unknown>): boolean {
    const ok = this.queueRows([{ list, body: this.withRowId(list, body) }]);
    this.flushOutbox().catch(() => undefined);
    return ok;
  }
  private withRowId(list: string, body: Record<string, unknown>): Record<string, unknown> {
    if (!/^(状態の記録_|ポイント使用$|請求済$)/.test(list) || body.ClientRowId) return body;
    return { ...body, ClientRowId: 'r-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9) };
  }

  // ================= はじめに読む =================
  // months：読む月（例 ["2026-11"]）。注文・状態は 月ごとのリストから、その月の分だけ読む
  // 読めなかった表（カード192 ③：1つ読めなくても 画面は止めない。mountScreen が「一部が 読めませんでした」と出す）
  public readIssues: string[] = [];
  public storageWorks(): boolean { return storeWorks(); } // 保存が 使えるか（カード193）
  private optional(title: string, p: Promise<Record<string, unknown>[]>): Promise<Record<string, unknown>[]> {
    return p.catch((e: unknown) => { this.readIssues.push(title + '（' + (e instanceof Error ? e.message.replace(/^読めませんでした：/, '') : String(e)) + '）'); return []; });
  }
  public async init(months: string[]): Promise<void> {
    this.initGen += 1;
    this.laterDone = true;
    this.later = Promise.resolve();
    this.batchOn = this.useBatch && !this.snapUse; // まとめるのは init の間だけ（カード263）
    try {
      if (this.orderView) await this.initOrderView(months);
      else await this.initInner(months);
    } finally { this.batchOn = false; if (this.batchQueue.length) this.flushBatch(); }
  }

  // ================= 注文の画面の 読みこみ（カード265・docs/読みこみの設計.md）=================
  // A すぐ（品が出る前）：自分・メニュー・行事の日・売り切れ・止めた日・値段の履歴
  // B あとで（品が出たあと うしろで）：グループ・自分の注文と状態（30日）・受付（今日から1週間）・代わりの注文・上限・いつもの数・
  //   来なかったの解除・ポイント・おいしそう → 読み終わったら 画面に 知らせる（changed）
  // C 注文のとき：B が 終わるまで 注文しない（addOrders）・送るときに 今までどおり 最新で 確かめる
  // D 読まない：注文の確かめ・感想・声・請求済・消した記録・前の月の 受付・1週間より先の月
  public later: Promise<void> = Promise.resolve(); // B が 読み終わる（失敗しても 解決する）
  public laterDone = true;
  private initGen = 0;
  private laterBatch = false;
  private async initOrderView(months: string[]): Promise<void> {
    this.readIssues = [];
    this.missingLists = [];
    this.studentView = true;
    const gen = this.initGen;
    const myIdP = this.currentUserId();
    const [menu, events, stops, closed, prices] = await Promise.all([
      this.items('メニュー', MENU_SELECT.concat(['Photo'])).catch((e: unknown) => {
        if (e instanceof Error && /：400$/.test(e.message)) return this.items('メニュー', MENU_SELECT);
        throw e;
      }),
      this.items('行事の日', ['EventDate', 'EventName', 'On']),
      this.items('売り切れ', ['StopDate', 'ItemId', 'Stopped']),
      this.items('止めた日', ['ClosedDate', 'Closed']),
      // 値段の履歴は A（D に しない）：メニューに 出す 値段が この表で 決まる（値段を かえた日から あと）
      this.optional('値段の履歴', this.items('値段の履歴', ['ItemId', 'Price', 'FromDate'])),
    ]);
    this.fillPrices(prices);
    this.fillMenu(menu);
    await this.setPhotoUrls();
    this.menuBaseLimit = {};
    for (const m of this.menu) this.menuBaseLimit[m.id] = m.dailyLimit;
    this.usual = {};
    this.limits = {};
    this.events = {};
    for (const r of events) { if (r.On) this.events[str(r.EventDate)] = str(r.EventName); else delete this.events[str(r.EventDate)]; }
    this.stopRows = stops.map((r) => this.stopFromItem(r));
    this.closedRows = closed.map((r) => this.closedFromItem(r));
    this.rebuildStops();
    this.myId = await myIdP;
    if (this.missingLists.indexOf('メニュー') >= 0) this.checkRequiredLists([]);
    if (!this.myId) throw new Error('読めませんでした：自分の ID（currentuser）');
    // D：前の画面の分を のこさない
    this.checks = {};
    this.reviews = [];
    this.voices = [];
    this.bills = [];
    this.purges = [];
    this.orders = [];
    this.statusRows = [];
    this.tickets = [];
    this.releases = [];
    this.pointUses = [];
    this.swapRows = [];
    this.pointSums = {};
    this.likeRows = [];
    // B：おぼえた答えで 開くとき（通信しない）は そのまま 続けて 読む。ふつうは うしろで
    this.laterDone = false;
    const run = this.readLater(months, gen).catch((e: unknown) => {
      try { console.warn('【お弁当】あとで 読む分が 読めませんでした', e); } catch { /* そのまま */ }
    }).then(() => { if (gen === this.initGen) this.laterDone = true; });
    this.later = run;
    if (this.snapUse) await run;
  }
  private async readLater(months: string[], gen: number): Promise<void> {
    const today = dayKey(new Date());
    const since = dayKey(new Date(Date.now() - NOSHOW_DAYS * 24 * 60 * 60 * 1000));
    const weekEnd = dayKey(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));
    const me = this.myId;
    // 読む月：30日前の月 〜 1週間先の月（12月は 1週間先に 入ったときだけ）
    const use = months.filter((m) => m >= since.slice(0, 7) && m <= weekEnd.slice(0, 7));
    this.laterBatch = this.useBatch && !this.snapUse;
    let all: [Record<string, unknown>[][][], Record<string, unknown>[][], Record<string, unknown>[][]];
    try {
      const groupsP = this.readGroups();
      const monthsP = Promise.all(use.map((m) => Promise.all([
        this.items(monthlyTitle('注文', m), ['ID', 'OrderId', 'OrderDate', 'Shop', 'ItemsJson', 'TotalCount', 'TotalPrice', 'OrderNo', 'PersonClass', 'PersonNumber', 'PersonName', 'Buyer', 'EnteredBy'], 'AuthorId eq ' + me + (m < today.slice(0, 7) ? " and OrderDate ge '" + since + "'" : ''), true),
        this.items(monthlyTitle('状態の記録', m), ['ID', 'OrderId', 'OrderDate', 'Status', 'By', 'Fix', 'Auto'], "OrderDate ge '" + since + "'", true),
        m < today.slice(0, 7) ? Promise.resolve([]) : this.ticketItems(monthlyTitle('受付', m), "OrderDate ge '" + today + "' and OrderDate le '" + weekEnd + "'"),
      ])));
      const proxyP = Promise.all(use.map((m) => this.items(monthlyTitle('受付', m), ['ID', 'OrderId', 'OrderDate', 'LinesJson', 'ForUser'], 'ForUser eq ' + me, true).catch(() => [] as Record<string, unknown>[])));
      const o = (t: string, sel: string[]): Promise<Record<string, unknown>[]> => this.optional(t, this.items(t, sel));
      const restP = Promise.all([
        this.items('上限', ['LimitDate', 'LimitsJson']).catch(() => [] as Record<string, unknown>[]),
        o('いつもの数', ['LimitsJson']),
        o('来なかったの解除', ['Person', 'By']),
        this.readPointUseRows(),
        this.optional('ポイント交換', this.items('ポイント交換', ['ReqId', 'Person', 'Code'], undefined, true)), // カード293
        o('ポイントのまとめ', ['SumMonth', 'PointsJson']),
        this.optional('おいしそう', this.items('おいしそう', ['ItemId', 'On'], undefined, true)),
      ]);
      monthsP.catch(() => undefined);
      proxyP.catch(() => undefined);
      await groupsP;
      all = [await monthsP, await proxyP, await restP];
    } finally {
      this.laterBatch = false;
      if (this.batchQueue.length) this.flushBatch();
    }
    if (gen !== this.initGen) return; // そのあと ほかの 読みこみ（事務室に 切りかえ など）が 始まった
    const [perMonth, proxy, [limits, usualRows, rel, pts, swaps, sums, likes]] = all;
    this.loadedMonths = use.slice().sort();
    this.limits = {};
    for (const r of limits.slice().sort((a, b) => str(a.Created).localeCompare(str(b.Created)))) this.limits[str(r.LimitDate)] = parseJson(r.LimitsJson, {});
    const lastUsual = usualRows.slice().sort((a, b) => str(a.Created).localeCompare(str(b.Created))).pop();
    this.usual = lastUsual ? parseJson<Record<string, number | null>>(lastUsual.LimitsJson, {}) : {};
    this.applyUsual();
    this.releases = rel.map((r) => ({ kind: 'release' as const, person: str(r.Person), by: str(r.By), at: str(r.Created) }));
    this.pointUses = pts.map((r) => this.pointUseFromItem(r));
    this.swapRows = this.swapsFromItems(swaps);
    this.pointSums = {};
    for (const r of sums.slice().sort((a, b) => str(a.Created).localeCompare(str(b.Created)))) this.pointSums[str(r.SumMonth)] = parseJson<Record<string, number>>(r.PointsJson, {});
    this.likeRows = likes.map((r) => ({ item: str(r.ItemId), on: !!r.On, author: num(((r.Author as { Id?: unknown } | undefined) || {}).Id), at: str(r.Created) }));
    this.orders = [];
    this.statusRows = [];
    this.tickets = [];
    for (const [ords, sts, tks] of perMonth) {
      for (const r of ords) this.orders.push(this.orderFromItem(r));
      for (const r of tks) this.tickets.push(this.ticketFromItem(r));
      for (const r of sts) this.statusRows.push(this.statusFromItem(r));
    }
    this.addProxyOrders(proxy);
    this.orders.sort((a, b) => str(a.orderedAt).localeCompare(str(b.orderedAt)));
    this.sortStatus();
    this.showOutboxOrders();
    // 今月の リストが 無い：画面は 出したまま わけを 出す（前は 開かなかった。注文は 送れないので 送るときにも 出る）
    const now = today.slice(0, 7);
    const monthly = ['注文', '受付', '状態の記録'].map((t) => monthlyTitle(t, now)).filter((t) => this.missingLists.indexOf(t) >= 0);
    if (monthly.length > 0) this.notice('⚠ ' + Number(now.slice(5)) + '月の リストが ありません（' + monthly.join('・') + '）。持ち主が 一度 開いてください', 'failed');
    await this.ensurePhotoFolder().catch(() => ''); // ポイントカードの 季節の絵（カード278・品の あと）
    this.laterDone = true;
    this.changed();
    if (this.getOutbox().length > 0) this.flushOutbox().catch(() => undefined);
  }
  private async initInner(months: string[]): Promise<void> {
    this.readIssues = [];
    this.missingLists = [];
    // カード204（開くのが おそい）：自分の ID・表・月ごとの 注文／状態／受付 を ぜんぶ 同時に 読む（前は 自分の ID → 表 → 月1 → 月2 → 月3 と 5回 待っていた）
    const myIdP = this.currentUserId();
    const groupsP = this.readGroups(); // カード207（読めなくても 止めない）
    // ① 読みすぎを へらす（カード223・Claude 5）：生徒は 受付を 今日から先だけ、状態の記録を この30日（来なかったの数え方と同じ）だけ 読む。
    //    自分の 注文の行（自分の分しか 読めないので 少ない）は 3か月 ぜんぶ。前の月の 受付は 事務室・弁当屋さん（持ち主・グループの人）だけ
    // カード263：注文の画面（orderView）は 持ち主・事務室・弁当屋さんでも 生徒と同じ 読み方（自分の分と 今日の数だけ・おぼえて すぐ出せる）
    const staffSide = this.orderView ? false : this.readsAllOrders ? true : await groupsP.then(() => !!(this.amIn('office') || this.amIn('shop'))); // 1回だけ 決める（lint の require-atomic-updates・カード228）
    const today = dayKey(new Date());
    const since = dayKey(new Date(Date.now() - NOSHOW_DAYS * 24 * 60 * 60 * 1000));
    this.studentView = !staffSide;
    // カード263：注文の画面（orderView）は 注文の行を 自分の分だけ 頼む（持ち主は ぜんぶ 読めるが、注文の画面では 要らない・おぼえる答えに ほかの人を 入れない）
    const meForOrders = this.orderView ? await myIdP : 0;
    const ordersFilter = meForOrders ? 'AuthorId eq ' + meForOrders : undefined;
    const monthsP = Promise.all(months.map((m) => Promise.all([
      this.items(monthlyTitle('注文', m), ['ID', 'OrderId', 'OrderDate', 'Shop', 'ItemsJson', 'TotalCount', 'TotalPrice', 'OrderNo', 'PersonClass', 'PersonNumber', 'PersonName', 'Buyer', 'EnteredBy'], ordersFilter, true),
      staffSide ? this.items(monthlyTitle('状態の記録', m), ['ID', 'OrderId', 'OrderDate', 'Status', 'By', 'Fix', 'Auto'], undefined, true) // 作成者も（カード208）
        : m < since.slice(0, 7) ? Promise.resolve([]) : this.items(monthlyTitle('状態の記録', m), ['ID', 'OrderId', 'OrderDate', 'Status', 'By', 'Fix', 'Auto'], "OrderDate ge '" + since + "'", true),
      staffSide ? this.ticketItems(monthlyTitle('受付', m)) // 作成者も（カード210）
        : m < today.slice(0, 7) ? Promise.resolve([]) : this.ticketItems(monthlyTitle('受付', m), "OrderDate ge '" + today + "'"),
      // 注文の確かめ（カード224）：先生の分か・代わりの注文か を 注文の日に 決めた 記録（無くても 止めない）
      this.optional(monthlyTitle('注文の確かめ', m), this.items(monthlyTitle('注文の確かめ', m), ['ChecksJson'], undefined, true)),
    ])));
    // カード246：生徒は 事務室が 代わりに入れた 自分の分の 受付（ForUser＝自分の ID）を 3か月 読む。
    // ForUser の列が まだ無い サイト（持ち主が この版を 開く前）では 400 → 無いことにする（画面は 止めない・わけも 出さない）
    const proxyP: Promise<Record<string, unknown>[][]> = staffSide ? Promise.resolve([]) : myIdP.then((id) => (id ? Promise.all(months.map((m) =>
      this.items(monthlyTitle('受付', m), ['ID', 'OrderId', 'OrderDate', 'LinesJson', 'ForUser'], 'ForUser eq ' + id, true).catch(() => [] as Record<string, unknown>[]))) : []), () => []);
    this.loadedMonths = months.slice().sort();
    monthsP.catch(() => undefined); // 下の 表で 先に 失敗したとき「見のがした失敗」に しない（失敗は 下の await で 受け取る）
    const o = (t: string, sel: string[]): Promise<Record<string, unknown>[]> => this.optional(t, this.items(t, sel));
    const [menu, events, limits, stops, closed, rel, pts, swaps, revs, bills, purges, voices, prices, sums, likes, usualRows] = await Promise.all([
      // 注文に 欠かせない表（メニュー・行事・上限・売り切れ・止めた日・注文・受付・状態の記録）は 読めなければ 開けない（やりなおす）。
      // 生徒の画面に 要らない表（来なかったの解除・ポイント使用・感想・請求済・消した記録・声）は 読めなくても 止めない（o・カード192 ③）
      // 写真の列（Photo・カード231）は 持ち主が 新しい版を 一度 開くまで 無い。無い列を 読むと 400 なので、そのときは 写真なしで 読みなおす
      this.items('メニュー', MENU_SELECT.concat(['Photo'])).catch((e: unknown) => {
        if (e instanceof Error && /：400$/.test(e.message)) return this.items('メニュー', MENU_SELECT);
        throw e;
      }),
      this.items('行事の日', ['EventDate', 'EventName', 'On']),
      this.items('上限', ['LimitDate', 'LimitsJson']),
      this.items('売り切れ', ['StopDate', 'ItemId', 'Stopped']),
      this.items('止めた日', ['ClosedDate', 'Closed']),
      o('来なかったの解除', ['Person', 'By']),
      this.readPointUseRows(),
      this.optional('ポイント交換', this.items('ポイント交換', ['ReqId', 'Person', 'Code'], undefined, true)), // カード293
      o('感想', ['Rid', 'ItemId', 'ItemName', 'EatDate', 'Stars', 'TagsJson', 'Body', 'Replaces']),
      o('請求済', ['Person', 'BillMonth', 'BillCount', 'Total']),
      o('消した記録', ['Grade', 'People', 'Orders', 'RowCount', 'By']),
      o('声', ['Body', 'Kind']), // カード192 ⑧（生徒は 自分の分だけ 読める）
      o('値段の履歴', ['ItemId', 'Price', 'FromDate']), // カード224（無ければ 今までどおり メニューの値段）
      o('ポイントのまとめ', ['SumMonth', 'PointsJson']), // カード224
      this.optional('おいしそう', this.items('おいしそう', ['ItemId', 'On'], undefined, true)), // カード233（無ければ ♡ は 0）
      o('いつもの数', ['LimitsJson']), // カード237（無ければ メニューの DailyLimit）
    ]);
    this.likeRows = likes.map((r) => ({ item: str(r.ItemId), on: !!r.On, author: num(((r.Author as { Id?: unknown } | undefined) || {}).Id), at: str(r.Created) }));
    this.fillPrices(prices);
    // ポイントのまとめ（カード224）：同じ月は いちばん新しい行
    this.pointSums = {};
    for (const r of sums.slice().sort((a, b) => str(a.Created).localeCompare(str(b.Created)))) this.pointSums[str(r.SumMonth)] = parseJson<Record<string, number>>(r.PointsJson, {});
    this.voices = voices.map((r) => ({ text: str(r.Body), kind: str(r.Kind) || undefined, at: str(r.Created) }));
    this.fillMenu(menu);
    await this.setPhotoUrls();
    // いつもの数（カード237）：いちばん新しい行を メニューの dailyLimit に 重ねる（メニューの DailyLimit 列は もとの値として のこす）
    this.menuBaseLimit = {};
    for (const m of this.menu) this.menuBaseLimit[m.id] = m.dailyLimit;
    const lastUsual = usualRows.slice().sort((a, b) => str(a.Created).localeCompare(str(b.Created))).pop();
    this.usual = lastUsual ? parseJson<Record<string, number | null>>(lastUsual.LimitsJson, {}) : {};
    this.applyUsual();
    this.events = {};
    for (const r of events) { if (r.On) this.events[str(r.EventDate)] = str(r.EventName); else delete this.events[str(r.EventDate)]; }
    this.limits = {};
    // 上限は 何行も 足されるので、作った時刻の順に 見て いちばん新しい行（カード192 ⑤）
    for (const r of limits.slice().sort((a, b) => str(a.Created).localeCompare(str(b.Created)))) this.limits[str(r.LimitDate)] = parseJson(r.LimitsJson, {});
    this.stopRows = stops.map((r) => this.stopFromItem(r));
    this.closedRows = closed.map((r) => this.closedFromItem(r));
    this.rebuildStops();
    this.releases = rel.map((r) => ({ kind: 'release' as const, person: str(r.Person), by: str(r.By), at: str(r.Created) }));
    this.pointUses = pts.map((r) => this.pointUseFromItem(r));
    this.swapRows = this.swapsFromItems(swaps);
    this.reviews = revs.map((r) => ({ rid: str(r.Rid), item: str(r.ItemId), itemName: str(r.ItemName), date: str(r.EatDate), stars: num(r.Stars), tags: parseJson<string[]>(r.TagsJson, []), text: str(r.Body) || undefined, replaces: str(r.Replaces) || undefined, at: str(r.Created) }));
    this.bills = bills.map((r) => ({ person: str(r.Person), month: str(r.BillMonth), count: num(r.BillCount), total: num(r.Total), at: str(r.Created) }));
    this.purges = purges.map((r) => ({ grade: str(r.Grade), people: num(r.People), orders: num(r.Orders), rows: num(r.RowCount), by: str(r.By), at: str(r.Created) }));
    this.myId = await myIdP; // 注文の行で「自分の注文か」を 見るので、月の分より 先に
    // 注文に 欠かせない リストが 無い（使うサイトの アドレスが ちがう・今月の リストが まだ無い）：空の画面に しないで わけを出す（カード221 ③）
    this.checkRequiredLists(months);
    // カード220：自分の ID が 読めないまま 進むと、だれの注文か（作成者の ID）で 数えられない → 開くのを やめる（画面が やりなおす）
    if (!this.myId) throw new Error('読めませんでした：自分の ID（currentuser）');
    await groupsP; // 注文の行で「先生の分か」を 見るので、月の分より 先に
    const perMonth = await monthsP;
    this.orders = [];
    this.statusRows = [];
    this.tickets = [];
    // 注文の確かめ（カード224）：注文の行より 先に 入れる（orderFromItem が 使う）
    this.checks = {};
    for (const [, , , cks] of perMonth) this.readChecks(cks);
    for (const [ords, sts, tks] of perMonth) { // 月の順（前の月 → 今月 → 来月）に 入れる（前と同じ 並び）
      for (const r of ords) this.orders.push(this.orderFromItem(r));
      for (const r of tks) this.tickets.push(this.ticketFromItem(r));
      for (const r of sts) this.statusRows.push(this.statusFromItem(r));
    }
    this.addProxyOrders(await proxyP); // カード246
    this.orders.sort((a, b) => str(a.orderedAt).localeCompare(str(b.orderedAt)));
    this.sortStatus();
    // カード192 ①：送る箱に のこっている 自分の注文も 見せて（「番号を受け取り中」）、すぐ 送る
    this.showOutboxOrders();
    // カード224：事務室・弁当屋さん・持ち主の画面は 今日から先の注文を 確かめて 記録し、前の月の ポイントを まとめて のこす
    this.recordChecks();
    this.recordPointSums();
    await this.ensurePhotoFolder().catch(() => ''); // ポイントカードの 季節の絵（カード278）
    this.lastRead = new Date().toISOString(); // カード275
    if (this.getOutbox().length > 0) this.flushOutbox().catch(() => undefined);
  }

  // 値段の履歴（カード224）：品ごとに いつからの順（同じ日は 足した順）
  private fillPrices(prices: Record<string, unknown>[]): void {
    this.priceHistory = {};
    for (const r of prices.slice().sort((a, b) => str(a.FromDate).localeCompare(str(b.FromDate)) || str(a.Created).localeCompare(str(b.Created)))) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(str(r.FromDate)) || !(num(r.Price) >= 0)) continue;
      (this.priceHistory[str(r.ItemId)] = this.priceHistory[str(r.ItemId)] || []).push({ from: str(r.FromDate), price: num(r.Price) });
    }
  }
  private fillMenu(menu: Record<string, unknown>[]): void {
    // 値段の もと（カード209）：品ごとに メニューの行を 作った時刻の順に（値段を かえるときに 行を 足した ときは、注文の時刻の 行を 使う）
    this.priceRows = {};
    for (const r of menu.slice().sort((a, b) => str(a.Created).localeCompare(str(b.Created)))) {
      (this.priceRows[str(r.ItemId)] = this.priceRows[str(r.ItemId)] || []).push({ at: str(r.Created), price: num(r.Price), name: str(r.Title) });
    }
    // 同じ品の行が 何行か あるとき（値段を かえた）は、メニューに出すのは いちばん新しい行だけ（カード209）
    const latest: Record<string, Record<string, unknown>> = {};
    for (const r of menu) { const k = str(r.ItemId); if (!latest[k] || str(r.Created) >= str(latest[k].Created)) latest[k] = r; }
    this.menu = menu
      .filter((r) => latest[str(r.ItemId)] === r)
      .sort((a, b) => num(a.SortOrder) - num(b.SortOrder))
      .map((r) => ({ id: str(r.ItemId), code: str(r.Code) || undefined, name: str(r.Title), price: (this.priceOf(str(r.ItemId), '') || { price: num(r.Price) }).price, shop: str(r.Shop), category: str(r.Category), dailyLimit: r.DailyLimit === null || r.DailyLimit === undefined ? undefined : num(r.DailyLimit), photoFile: photoFileName(r.Photo) }));
  }

  // ================= 注文の確かめ（カード224・11/20 先生の決定）=================
  // 先生の分か・代わりの注文か は、グループで 決める（207・208番）。ただ グループは 年度がわりで かわるので、
  // 注文の日（今日から先の注文）に 事務室・弁当屋さん・持ち主の画面が 確かめて「注文の確かめ」に 足す。あとは その記録で 決める
  // ・「注文の確かめ」は 生徒が 足せない リスト（持ち主・事務室だけ）。同じ注文は いちばん前の記録
  // ・記録が 無い注文（この しくみの前・まだ 確かめていない）は 今までどおり いまの グループで 決める
  private checks: Record<string, { b: string; e: boolean }> = {};
  private rawEntered: Record<string, string> = {}; // 注文の行に 書いてあった EnteredBy（信じる前）
  private loadedMonths: string[] = [];
  private readChecks(rows: Record<string, unknown>[]): void {
    for (const r of rows.slice().sort((a, b) => str(a.Created).localeCompare(str(b.Created)))) {
      // 足した人の いまの グループは 見ない（年度がわりで 事務室から 外れても、その日に 確かめた記録は 正しい）。
      // このリストは 生徒が 足せない（メニュー・値段の履歴と 同じ 権限）ので、行が あれば 信じる
      const v = parseJson<Record<string, { b?: unknown; e?: unknown }>>(r.ChecksJson, {});
      for (const id of Object.keys(v || {})) {
        if (this.checks[id] || !v[id]) continue;
        this.checks[id] = { b: str(v[id].b) === 'staff' ? 'staff' : str(v[id].b) === 'office' ? 'office' : 'student', e: v[id].e === true };
      }
    }
  }
  private recordChecks(): void {
    if (this.studentView) return;
    const today = dayKey(new Date());
    const byMonth: Record<string, Record<string, { b: string; e: boolean }>> = {};
    for (const o of this.orders) {
      if (!o.spId || !o.authorId || o.date < today || this.checks[o.id]) continue;
      const t = this.inGroup('staff', o.authorId);
      const e = this.rawEntered[o.id] ? this.enteredOk(o.authorId) : false;
      if (t === undefined || e === undefined) continue; // グループが 分からないときは 記録しない（今までどおり）
      // カード332：事務室の グループ（お弁当_事務室）の 人の 注文は 事務室の分（現金）。先生より 先に 見る
      const off = this.inGroup('office', o.authorId) === true;
      const rec = { b: e ? 'student' : off ? 'office' : t ? 'staff' : 'student', e: e === true };
      this.checks[o.id] = rec;
      const m = o.date.slice(0, 7);
      (byMonth[m] = byMonth[m] || {})[o.id] = rec;
    }
    for (const m of Object.keys(byMonth)) this.add(monthlyTitle('注文の確かめ', m), { Title: '確かめ', ChecksJson: JSON.stringify(byMonth[m]) });
  }

  // 送る箱に のこっている 注文・受付の行を、この画面の 注文・受付 としても 入れる（開きなおしても 自分の注文が 消えない）
  private showOutboxOrders(): void {
    const info = this.getUserInfo();
    for (const r of this.getOutbox()) {
      if (!isOutboxRow(r)) continue;
      const b = r.body;
      const id = str(b.OrderId);
      if (!id) continue;
      if (r.list.indexOf('注文_') === 0 && !this.orders.some((x) => x.id === id)) {
        const entered = str(b.EnteredBy);
        this.orders.push({
          kind: 'order', id, shop: str(b.Shop), date: str(b.OrderDate), items: parseJson<IOrderLine[]>(b.ItemsJson, []), totalCount: num(b.TotalCount), totalPrice: num(b.TotalPrice),
          orderedAt: new Date().toISOString(), person: entered ? str(b.PersonClass) + ' ' + str(b.PersonNumber) + '番' : this.getUser(),
          personClass: str(b.PersonClass), personNumber: str(b.PersonNumber), personName: entered ? '' : (info && info.name) || '',
          buyer: str(b.Buyer) === 'staff' ? 'staff' : str(b.Buyer) === 'office' ? 'office' : undefined, enteredBy: entered || undefined, authorId: entered ? undefined : this.myId || undefined,
        });
      }
      if (r.list.indexOf('受付_') === 0 && !this.tickets.some((t) => t.orderId === id)) {
        this.tickets.push({ orderId: id, date: str(b.OrderDate), lines: parseJson<{ id: string; qty: number }[]>(b.LinesJson, []) });
        this.unsettled[id] = true;
      }
    }
  }

  // 注文に 欠かせない リスト（メニュー と、今月の 注文・受付・状態の記録）が 無いときは 開くのを やめて わけを出す（カード221 ③）
  // 前の月・来月の リストが 無いのは かまわない（来月の分は 持ち主が 開くと 作られる）
  // 写真（カード231）：メニューの Photo（ファイル名）を「お弁当の写真」ライブラリの アドレスにする。
  // ライブラリの 場所（RootFolder）は、写真のある品が あるときだけ 1回 聞いて この ブラウザに おぼえる（次からは 聞かない）。
  // ライブラリが 無い・読めない → 写真なし（画面は なかまの絵）。画面を 止めない
  private photoFolder = '';
  private photoAsked = false; // この 画面で もう 聞いた（無かった ときも 聞きなおさない）
  // ポイントカードの 季節の絵（カード278）：「お弁当の写真」ライブラリの いちばん上の spring・summer・autumn・winter.webp。
  // 画面（app.js の showPointSeason）が この アドレス ＋ 季節.webp を 出す。ライブラリが 分からないときは ''（画面は 絵なしの形）
  public getPointImgBase(): string { return this.photoBase(); }
  private photoBase(): string {
    if (!this.photoFolder) return '';
    const origin = (this.webUrl.match(/^https?:\/\/[^/]+/) || [''])[0];
    return origin + this.photoFolder.replace(/\/+$/, '').split('/').map((p) => encodeURIComponent(decodeURIComponentSafe(p))).join('/') + '/';
  }
  private async setPhotoUrls(): Promise<void> {
    if (!this.menu.some((m) => m.photoFile)) return;
    await this.ensurePhotoFolder();
    const base = this.photoBase();
    if (!base) return;
    for (const m of this.menu) if (m.photoFile) m.photo = base + encodeURIComponent(m.photoFile);
  }
  // ライブラリの 場所を 1回 聞いて おぼえる（カード278：季節の絵にも 使うので、メニューに 写真が 無くても 聞く）
  private async ensurePhotoFolder(): Promise<string> {
    const k = this.key('bento-photo-folder');
    if (!this.photoFolder) { try { this.photoFolder = store().getItem(k) || ''; } catch { /* 聞く */ } }
    if (!this.photoFolder && !this.photoAsked && !this.snapUse) { // おぼえた答えで 開く 間は 聞かない（うらの 読みなおしで 聞く・カード256）
      this.photoAsked = true;
      try {
        const res = await this.net.get(this.api(this.listPath(PHOTO_LIBRARY) + '/RootFolder?$select=ServerRelativeUrl'), SPHttpClient.configurations.v1, { headers: ODATA });
        if (res.ok) this.photoFolder = str(((await res.json()) as { ServerRelativeUrl?: unknown }).ServerRelativeUrl);
      } catch { /* 写真なし */ }
      if (!/^\/\S*$/.test(this.photoFolder)) this.photoFolder = '';
      if (this.photoFolder) { try { store().setItem(k, this.photoFolder); } catch { /* 次も 聞く */ } }
    }
    return this.photoFolder;
  }

  private checkRequiredLists(months: string[]): void {
    const fixed = ['メニュー'].filter((t) => this.missingLists.indexOf(t) >= 0); // メニューが 無い＝サイトが ちがう（行事・上限などは 空でも 注文できる）
    if (fixed.length > 0) throw new Error('読めませんでした：リストが ありません（' + fixed.join('・') + '）。使うサイトの アドレスが 正しいか、持ち主が 一度 開いたかを 確かめてください');
    const now = dayKey(new Date()).slice(0, 7);
    if (months.indexOf(now) < 0) return;
    const monthly = ['注文', '受付', '状態の記録'].map((t) => monthlyTitle(t, now)).filter((t) => this.missingLists.indexOf(t) >= 0);
    if (monthly.length > 0) throw new Error('読めませんでした：' + Number(now.slice(5)) + '月の リストが ありません（' + monthly.join('・') + '）。持ち主が 一度 開いてください（開くと 作られます）');
  }

  // 自分（いま開いている人）の SharePoint の ID（カード189）。読めなければ 0（そのときは 前と同じく 名前で見分ける）
  private myId = 0;

  // ================= だれが 先生・事務室・弁当屋さんか（カード207・11/20 先生の決定）=================
  // SharePoint のグループで決める（ブラウザの記録 role は 生徒が 書きかえられるので 見ない）。名前は 部品の設定（はじめは 下の 仮の名前）
  // ・読みこみのはじめに、自分の入っているグループ（currentuser/groups）と、3つのグループの人の ID を 1回 読む
  // ・グループが 無い（404）ときは「分からない」（null）→ 今までどおり 動く（注文の Buyer・ブラウザの role を そのまま）。持ち主の画面に ⚠（groupWarning）
  // ・人の一覧を 読めない（403・生徒は ほかのグループの人を 見られないことがある）ときも「分からない」。自分が 入っているかは currentuser/groups で 分かる
  public groupNames: Record<GroupKind, string> = { staff: 'お弁当_先生', office: 'お弁当_事務室', shop: 'お弁当_弁当屋さん' };
  private groupIds: Record<GroupKind, number[] | null> = { staff: null, office: null, shop: null };
  private myGroups: string[] | null = null; // 自分の入っているグループの名前（読めなければ null）
  public missingGroups: string[] = [];      // サイトに 無かった グループの名前
  public groupWarning = '';                 // 持ち主の画面に 出す ⚠（部品が 持ち主のときだけ 入れる）
  private ownerIds: number[] | null = null; // サイトの持ち主の ID（読めなければ null・カード208）
  // 事務室・弁当屋さんの グループの人か、サイトの持ち主か（カード208）。どれも 分からないときは undefined（今までどおり 信じる）
  public isStaffSide(userId: number | undefined): boolean | undefined {
    if (!userId) return undefined;
    const a = [this.inGroup('office', userId), this.inGroup('shop', userId), this.ownerIds ? this.ownerIds.indexOf(userId) >= 0 : undefined];
    if (a.some((x) => x === true)) return true;
    if (a.every((x) => x === undefined)) return undefined;
    return false;
  }
  private async readGroups(): Promise<void> {
    const get = async (path: string): Promise<{ status: number; ids: { Id: number; Title: string }[] }> => {
      try {
        const res = await this.net.get(this.api(path), SPHttpClient.configurations.v1, { headers: ODATA });
        if (!res.ok) return { status: res.status, ids: [] };
        const v = ((await res.json()) as { value?: { Id?: unknown; Title?: unknown }[] }).value || [];
        return { status: 200, ids: v.map((x) => ({ Id: num(x.Id), Title: str(x.Title) })) };
      } catch { return { status: 0, ids: [] }; }
    };
    const kinds: GroupKind[] = ['staff', 'office', 'shop'];
    const [mine, owners, admins, ...members] = await Promise.all([get('currentuser/groups?$select=Id,Title'), get('associatedownergroup/users?$select=Id,Title'),
      get('siteusers?$filter=IsSiteAdmin%20eq%20true&$select=Id,Title')].concat(
      kinds.map((k) => get("sitegroups/getbyname('" + this.groupNames[k].replace(/'/g, "''") + "')/users?$select=Id,Title"))));
    // サイトの持ち主（カード208）。カード274：サイトの 管理者（持ち主の グループの 外でも リストを 作れる人）も 同じに 信じる
    this.ownerIds = owners.status === 200 ? owners.ids.map((u) => u.Id).concat(admins.status === 200 ? admins.ids.map((u) => u.Id) : []) : null;
    this.myGroups = mine.status === 200 ? mine.ids.map((g) => g.Title) : null;
    this.missingGroups = [];
    kinds.forEach((k, i) => {
      const r = members[i];
      this.groupIds[k] = r.status === 200 ? r.ids.map((u) => u.Id) : null;
      if (r.status === 404) this.missingGroups.push(this.groupNames[k]);
    });
  }
  // その人（SharePoint の ID）が グループに 入っているか。分からないときは undefined
  public inGroup(kind: GroupKind, userId: number | undefined): boolean | undefined {
    // 自分のことは 入っているグループ（currentuser/groups）で 分かる。ただし そのグループが サイトに 無いときは「分からない」（カード208 で直した）
    if (userId && userId === this.myId && this.myGroups && this.missingGroups.indexOf(this.groupNames[kind]) < 0) return this.myGroups.indexOf(this.groupNames[kind]) >= 0;
    const ids = this.groupIds[kind];
    if (!ids) return undefined;
    return !!userId && ids.indexOf(userId) >= 0;
  }
  // 自分が グループに 入っているか（分からないときは undefined）
  public amIn(kind: GroupKind): boolean | undefined {
    if (this.myGroups) return this.myGroups.indexOf(this.groupNames[kind]) >= 0 ? true : this.missingGroups.indexOf(this.groupNames[kind]) >= 0 ? undefined : false;
    return this.inGroup(kind, this.myId || undefined);
  }
  // カード220：読めなかったら 3回まで 読みなおす（それでも 0 なら init が 開くのを やめて、画面が やりなおす）
  private async currentUserId(): Promise<number> {
    for (let k = 0; k < 3; k++) {
      try {
        const res = await this.net.get(this.api('currentuser?$select=Id'), SPHttpClient.configurations.v1, { headers: ODATA });
        const id = res.ok ? num(((await res.json()) as { Id?: unknown }).Id) : 0;
        if (id) return id;
      } catch { /* もう一度 */ }
    }
    return 0;
  }

  // リストの行 → 注文。だれか は 作成者（事務室が代わりに入れた分だけ 行の クラス＋番号）
  // ・自分が作った注文（作成者の ID が 自分）は、画面の「自分」（getUser）と 同じ名前にする
  //   → ログインして クラス・番号を入れた生徒が 開きなおしても、今月の注文・ポイント・1人の個数・来なかった が 自分の分になる（カード189）
  // ・ほかの人の注文は、クラス・番号が のこっていれば「クラス 番号番 名前」（生徒の getUser と 同じ形・事務室の ポイント使用・解除とも合う）
  private orderFromItem(r: Record<string, unknown>): IOrder {
    const a = (r.Author as { Title?: string; Id?: unknown } | undefined) || {};
    const author = a.Title || '';
    const authorId = num(a.Id);
    // 事務室の「代わりに注文」（EnteredBy＋クラス・番号）を 信じるのは、作成者が 事務室のグループか サイトの持ち主のときだけ（カード208・11/20 先生の決定 1-案A）。
    // ほかの人が 書いたときは 作成者の人の 注文（EnteredBy は 見ない）。分からないとき（グループが無い など）は 今までどおり
    const enteredRaw = str(r.EnteredBy);
    const rec = this.checks[str(r.OrderId)]; // 注文の日に 確かめた記録（カード224）。あれば いまの グループより 先
    this.rawEntered[str(r.OrderId)] = enteredRaw;
    const trustEntered = enteredRaw ? (rec ? rec.e : this.enteredOk(num(a.Id)) !== false) : false;
    const entered = trustEntered ? enteredRaw : '';
    const cls = str(r.PersonClass);
    const no = str(r.PersonNumber);
    const mine = !entered && !!authorId && authorId === this.myId;
    const person = entered && cls ? cls + ' ' + no + '番'
      : mine ? this.getUser() || author
      : cls ? [cls, no ? no + '番' : '', author].filter(Boolean).join(' ')
      : author;
    const priced = this.repriced(parseJson<IOrderLine[]>(r.ItemsJson, []), str(r.Created)); // カード209：値段は メニューから
    return {
      authorId: authorId || undefined,
      kind: 'order', id: str(r.OrderId), shop: str(r.Shop), date: str(r.OrderDate), items: priced.items,
      totalCount: priced.totalCount, totalPrice: priced.totalPrice, orderedAt: str(r.Created), spId: num(r.ID) || undefined,
      person, personClass: cls, personNumber: no, personName: entered ? '' : author,
      buyer: rec ? (rec.b === 'staff' ? 'staff' : rec.b === 'office' ? 'office' : 'student') : this.buyerOf(str(r.Buyer), authorId, !!entered), enteredBy: entered || undefined,
    };
  }

  // 代わりに注文を 入れてよい人か（事務室のグループ・サイトの持ち主）。分からないときは undefined（カード208）
  private enteredOk(authorId: number): boolean | undefined {
    if (!authorId) return undefined;
    const a = [this.inGroup('office', authorId), this.ownerIds ? this.ownerIds.indexOf(authorId) >= 0 : undefined];
    if (a.some((x) => x === true)) return true;
    if (a.every((x) => x === undefined)) return undefined;
    return false;
  }

  // 状態の記録の行 → IStatusRow（作成者つき・カード208）
  private statusFromItem(r: Record<string, unknown>): IStatusRow {
    const a = (r.Author as { Id?: unknown } | undefined) || {};
    return { kind: 'status', orderId: str(r.OrderId), status: str(r.Status), by: str(r.By) || undefined, fix: !!r.Fix, auto: !!r.Auto, at: str(r.Created), authorId: num(a.Id) || undefined, spId: num(r.ID) || undefined, date: str(r.OrderDate) || undefined };
  }

  // ================= 代わりの注文を 本人に 見せる（カード246・11/23 先生 OK）=================
  // 事務室が 入れた注文の行は 本人には 読めない（注文の リストは 作成者だけ）。そこで みんな読める 受付に 本人の ID（ForUser）を 書き、
  // 本人の画面は ForUser＝自分 の 受付から 注文を 作って「📋 注文したもの」「今月の注文」に 出す（ほかの人の画面には 出さない）
  // ・本人の ID：事務室の画面が 読める注文（ぜんぶ）から、同じ クラス＋番号で 本人が 自分で 入れた いちばん新しい注文の 作成者。
  //   まだ 1回も 自分で 注文していない人は 分からない → ForUser なし（本人の画面には 出ない・前提）
  // ・信じるのは 事務室・弁当屋さん・持ち主が 足した 受付だけ（生徒が 自分で ForUser を 書いた 受付は 使わない）
  private forMe: Record<string, boolean> = {};
  private userIdOf(cls: string | undefined, no: string | undefined): number {
    if (!cls || !no) return 0;
    let best: IOrder | undefined;
    for (const o of this.orders) {
      if (o.enteredBy || !o.authorId || o.personClass !== cls || String(o.personNumber) !== String(no)) continue;
      if (!best || str(o.orderedAt) >= str(best.orderedAt)) best = o;
    }
    return best && best.authorId ? best.authorId : 0;
  }
  private proxyOwner(order: IOrder): number {
    if (this.forMe[order.id]) return this.myId;
    return this.userIdOf(order.personClass, order.personNumber);
  }
  private addProxyOrders(perMonth: Record<string, unknown>[][]): void {
    this.forMe = {};
    if (!this.myId) return;
    const info = this.getUserInfo();
    for (const rows of perMonth) {
      for (const r of rows) {
        const t = this.ticketFromItem(r);
        if (t.forUser !== this.myId || !t.orderId || this.isStaffSide(t.authorId) === false) continue;
        if (!this.tickets.some((x) => x.orderId === t.orderId)) this.tickets.push(t);
        if (this.orders.some((x) => x.id === t.orderId)) continue;
        const items: IOrderLine[] = [];
        for (const l of t.lines) {
          const m = this.menu.find((x) => x.id === l.id);
          const q = num(l.qty);
          if (!m || !(q >= 1)) continue;
          const p = this.priceOf(l.id, t.created || '') || { price: m.price, name: m.name };
          items.push({ id: l.id, name: m.name, ...(l.size ? { size: l.size } : {}), price: p.price, qty: q });
        }
        if (items.length === 0) continue;
        this.forMe[t.orderId] = true;
        this.orders.push({
          kind: 'order', id: t.orderId, shop: 'bento', date: t.date, items, totalCount: items.reduce((a, l) => a + l.qty, 0), totalPrice: items.reduce((a, l) => a + l.price * l.qty, 0),
          orderedAt: t.created || '', person: this.getUser(), personClass: info?.class || '', personNumber: info?.number || '', personName: '',
          buyer: 'student', enteredBy: '事務室',
        });
      }
    }
  }

  // 状態の記録の行を 信じるか（カード208・11/20 先生の決定 5-案A）。信じない行は とばす（消さない・足すだけのまま）
  // ・事務室・弁当屋さんの グループの人／サイトの持ち主 が足した行：信じる
  // ・注文した本人が 自分の注文に足した行：取り消し（自分・止めた・締め切り・1日3個）と 来なかった は 信じる。受け取り済・支払済・直し は 信じない（自分で ポイントを ふやせない）
  // ・ほかの人が足した行：「売り切れ」の取り消しで、上限の計算（overOrders）と 合うときだけ 信じる
  // ・作成者が 分からない行（この画面で足した行の前・古い行）や、グループが 分からないときは 今までどおり 信じる
  private statusOk(st: IStatusRow, order: IOrder, overByDate: Record<string, string[]>): boolean {
    if (!st.authorId) return true;
    const staff = this.isStaffSide(st.authorId);
    if (staff === true) return true;
    // カード246：事務室が 代わりに入れた注文は、その本人（本人の画面では 自分・事務室などでは クラス＋番号の 前の注文の 作成者）も 本人
    const self = (!!order.authorId && st.authorId === order.authorId) || (!!order.enteredBy && st.authorId === this.proxyOwner(order));
    if (st.status === STATUS.canceled) {
      if (self) return true;
      if (st.by === '売り切れ') {
        const over = overByDate[order.date] || (overByDate[order.date] = this.overOrders(order.date));
        return over.indexOf(order.id) >= 0;
      }
      return staff === undefined;
    }
    if (st.status === STATUS.noshow && self && !st.fix) return true;
    return staff === undefined; // 受け取り済・支払済・直し：事務室・弁当屋さん・持ち主だけ（分からないときは 今までどおり）
  }

  // 先生の分か（カード207）：先生のグループが 分かるときは、作成者が 先生のグループの人のときだけ 先生の分。
  // 事務室が 代わりに入れた行（entered）は 先生の分に しない（Buyer に staff と書いてあっても）。グループが 分からないときは 今までどおり Buyer
  // カード332：事務室の グループ（お弁当_事務室）の 人が 自分で 入れた 注文は 事務室の分（office・現金）。先生より 先に 見る
  private buyerOf(raw: string, authorId: number, entered: boolean): string | undefined {
    if (!entered && this.inGroup('office', authorId || undefined)) return 'office';
    const t = this.inGroup('staff', authorId || undefined);
    if (t === undefined) return raw || undefined;
    if (t && !entered) return 'staff';
    return raw === 'staff' ? 'student' : raw || undefined;
  }

  // ================= 値段は メニューから 計算しなおす（カード209・11/20 先生の決定 3-案A）=================
  // 注文の行（ItemsJson）は 生徒が 書けるので、品の id・量・個数だけ 信じ、値段・名前・合計（TotalPrice）は 見ない
  // ・値段：メニューの その品の行（同じ品の行が 何行か あれば、注文を 作った時刻より 前で いちばん新しい行）＋ 量の差（SIZE_PRICE）
  // ・メニューに 無い品の行・個数が 1以上の整数で ない行は とばす（数えない）
  // ・前提：メニューの リストは 1品1行で、値段を 書きかえると 前の値段は のこらない（SharePoint の 行の歴史は 読まない）。
  //   前の注文を 前の値段のままに したいときは、値段を かえる日に 同じ品の行を 足す（古い行は のこす）
  // ・カード224：値段の履歴（「いつから・いくら」の 足すだけの行）が あれば、注文した日（at の 日本の日・まだ 送っていない注文は 今日）に
  //   合う いちばん新しい行の 値段にする（名前は メニュー）。合う行が 無い日は 上の メニューの値段
  private priceRows: Record<string, { at: string; price: number; name: string }[]> = {};
  private priceHistory: Record<string, { from: string; price: number }[]> = {};
  private priceOf(id: string, at: string): { price: number; name: string } | undefined {
    const rows = this.priceRows[id];
    if (!rows || rows.length === 0) return undefined;
    let pick = rows[0];
    for (const r of rows) if (!at || r.at <= at) pick = r;
    const day = at ? jst(at).day : dayKey(new Date());
    let fromHistory: number | undefined;
    for (const h of this.priceHistory[id] || []) if (h.from <= day) fromHistory = h.price;
    return fromHistory === undefined ? pick : { price: fromHistory, name: pick.name };
  }
  private repriced(raw: IOrderLine[], at: string): { items: IOrderLine[]; totalCount: number; totalPrice: number } {
    const items: IOrderLine[] = [];
    const seen: Record<string, boolean> = {};
    for (const l of Array.isArray(raw) ? raw : []) {
      const qty = num(l && l.qty);
      const m = l ? this.priceOf(str(l.id), at) : undefined;
      // カード219 ③：個数は 1〜3（1日3個まで）の 整数だけ（マイナス・小数・0・大きい数は とばす）
      if (!m || !(qty >= 1 && qty <= PER_PERSON_DAY_MAX) || Math.floor(qty) !== qty) continue;
      const size = l.size && SIZE_PRICE[str(l.size)] !== undefined ? str(l.size) : undefined;
      const key = str(l.id) + '|' + (size || '');
      if (seen[key]) continue; // 同じ品×同じ量の 重複行は とばす（1行めだけ）
      seen[key] = true;
      items.push({ id: str(l.id), name: m.name, ...(size ? { size } : {}), price: m.price + (size ? SIZE_PRICE[size] : 0), qty });
    }
    return { items, totalCount: items.reduce((a, l) => a + l.qty, 0), totalPrice: items.reduce((a, l) => a + l.price * l.qty, 0) };
  }

  private stopFromItem(r: Record<string, unknown>): IStopRow { return { date: str(r.StopDate), item: str(r.ItemId), stopped: !!r.Stopped, at: str(r.Created) }; }
  private closedFromItem(r: Record<string, unknown>): IClosedRow { return { date: str(r.ClosedDate), closed: !!r.Closed, at: str(r.Created) }; }
  // 売り切れ・止めた日 の 今の状態（その日・その品の いちばん新しい記録）
  private rebuildStops(): void {
    this.stops = {};
    for (const r of this.stopRows.slice().sort((a, b) => a.at.localeCompare(b.at))) (this.stops[r.date] = this.stops[r.date] || {})[r.item] = r.stopped;
    this.closed = {};
    for (const r of this.closedRows.slice().sort((a, b) => a.at.localeCompare(b.at))) this.closed[r.date] = r.closed;
  }
  // その日の 上限を 読みなおす（いちばん新しい行・無ければ メニューの dailyLimit のまま）
  private async readLimits(date: string): Promise<void> {
    const rows = await this.items('上限', ['LimitDate', 'LimitsJson'], "LimitDate eq '" + date + "'");
    const last = rows.slice().sort((a, b) => str(a.Created).localeCompare(str(b.Created))).pop();
    if (last) this.limits[date] = parseJson(last.LimitsJson, {});
  }
  // 売り切れ・止めた日 を 読みなおす（filter：その日・今日から先 など）
  private async readStops(stopFilter: string, closedFilter: string, inScope: (date: string) => boolean): Promise<void> {
    const [st, cl] = await Promise.all([
      this.items('売り切れ', ['StopDate', 'ItemId', 'Stopped'], stopFilter),
      this.items('止めた日', ['ClosedDate', 'Closed'], closedFilter),
    ]);
    this.stopRows = this.stopRows.filter((r) => !inScope(r.date)).concat(st.map((r) => this.stopFromItem(r)));
    this.closedRows = this.closedRows.filter((r) => !inScope(r.date)).concat(cl.map((r) => this.closedFromItem(r)));
    this.rebuildStops();
  }
  // その受付が 入ったとき（作った時刻）に、その日が 止まっていたか・その品が 売り切れにされていたか（カード187）
  private stoppedReason(t: ITicket): '' | '売り切れ' | '止めた' | '締め切り' {
    if (!t.created) return '';
    const at = t.created;
    // その日の分を、その日の 8:00 より前・10:45 より後（または 日が過ぎてから）に 受け付けた（SharePoint の 時刻・カード192 ②）
    const j = jst(at);
    // 🧪 練習モード（カード363）：その 時刻に 練習中なら、受付の 時刻・しめ切り・止めた日 は 見ない（日が 過ぎた 分と 売り切れは 本番と 同じ）
    const practice = this.practiceAt(at);
    if (j.day > t.date || (!practice && j.day === t.date && (j.min < hm(ORDER_OPEN) || j.min >= hm(ORDER_DEADLINE)))) return '締め切り';
    const closed = this.closedRows.filter((r) => r.date === t.date && r.at <= at).sort((a, b) => a.at.localeCompare(b.at));
    if (!practice && closed.length && closed[closed.length - 1].closed) return '止めた';
    for (const l of t.lines) {
      const st = this.stopRows.filter((r) => r.date === t.date && r.item === l.id && r.at <= at).sort((a, b) => a.at.localeCompare(b.at));
      if (st.length && st[st.length - 1].stopped) return '売り切れ';
    }
    return '';
  }

  // 状態の記録を 古い順に（作った時刻・同じ時刻なら SharePoint の 行の ID の順・カード218）
  private sortStatus(): void {
    this.statusRows.sort((a, b) => str(a.at).localeCompare(str(b.at)) || num(a.spId || Infinity) - num(b.spId || Infinity));
  }

  private ticketFromItem(r: Record<string, unknown>): ITicket {
    const a = (r.Author as { Title?: string; Id?: unknown } | undefined) || {};
    return { orderId: str(r.OrderId), date: str(r.OrderDate), spId: num(r.ID) || undefined, created: str(r.Created) || undefined, lines: parseJson<{ id: string; qty: number; size?: string }[]>(r.LinesJson, []),
      authorId: num(a.Id) || undefined, author: a.Title || undefined, forUser: num(r.ForUser) || undefined };
  }

  // ================= にせの受付を 数えない（カード210・11/20 先生の決定 4-案A）=================
  // 受付（名前なし・みんな読める）は 生徒が Console から 好きな個数で 足せる → そのままでは 売り切れに させられる
  // ・注文の行が 見える 受付：同じ OrderId の 注文の行の 作成者と、受付の 作成者が 同じ人のときだけ 数える
  // ・注文の行が 見えない 受付：
  //   ぜんぶの注文を 読める画面（事務室・弁当屋さん＝持ち主、または ほかの人の注文が 見えている画面）では 数えない（注文の無い 受付）
  //   生徒の画面（自分の注文しか 読めない）では、1行の個数が 1〜3（1日3個まで）の 整数で、その人の その日の 合計が 3個までの分だけ 数える
  // ・前提：生徒の画面と 事務室の画面で 答えが ちがうことが ある（生徒は ほかの人の注文を 読めないため）。ふつうの注文では 同じ
  public readsAllOrders = false; // 部品が 持ち主のときに true（BentoOrderWebPart）
  public orderView = false; // 注文の画面で 開いた（カード263：だれでも 生徒の 読み方。事務室・弁当屋さんに 切りかえるときに false にして 読みなおす）
  public studentView = false;   // 生徒の 読み方（受付は 今日から先だけ・カード223）
  private countableTickets(date: string): Record<string, boolean> {
    const orderBy: Record<string, IOrder> = {};
    for (const o of this.orders) if (o.date === date) orderBy[o.id] = o;
    const readsAll = this.readsAllOrders || this.orders.some((o) => !!o.authorId && !!this.myId && o.authorId !== this.myId);
    const ok: Record<string, boolean> = {};
    const used: Record<string, number> = {};
    const canceled: Record<string, boolean> = {}; // 取り消した 受付は 1人の 3個に 入れない（取り消してから もう一度 注文できる）
    for (const st of this.statusRows) if (st.status === STATUS.canceled) canceled[st.orderId] = true;
    const list = this.uniqTickets().filter((t) => t.date === date).sort((a, b) => num(a.spId || Infinity) - num(b.spId || Infinity));
    for (const t of list) {
      const o = orderBy[t.orderId];
      if (o) {
        // 作成者が 分かるときだけ くらべる（分からない 古い行・にせの試験は 今までどおり）
        ok[t.orderId] = !(t.authorId && o.authorId && t.authorId !== o.authorId);
        continue;
      }
      if (readsAll || !t.spId) { ok[t.orderId] = !t.spId; continue; } // まだ 送っていない 自分の受付は 数える
      if (canceled[t.orderId]) { ok[t.orderId] = true; continue; } // 取り消し（どのみち 数に入らない）
      const who = String(t.authorId || t.author || '');
      const lines = Array.isArray(t.lines) ? t.lines : [];
      let add = 0;
      let good = lines.length > 0;
      for (const l of lines) {
        const q = num(l && l.qty);
        if (!(q >= 1 && q <= PER_PERSON_DAY_MAX && Math.floor(q) === q)) good = false;
        add += q;
      }
      // その人の その日の 合計（全部の品）が 3個まで（カード219）
      if (good && (used[who] || 0) + add > PER_PERSON_DAY_MAX) good = false;
      if (good) used[who] = (used[who] || 0) + add;
      ok[t.orderId] = good;
    }
    return ok;
  }

  // ================= リストを作る（サイトの所有者だけ）=================
  // canManage：this.context.pageContext.web.permissions.hasPermission(SPPermission.manageLists)
  // months：作る月ごとのリストの月（例 今の月と次の月）
  // カード204（弁当屋さん・事務室が 開くのが おそい）：前は リストごとに「あるか」「列は そろっているか」を 1つずつ 順に 聞いていた
  // （リスト 18本 × 2回 ＝ 34回 待つ・1回 150ms で 約5秒）。今は ① ぜんぶの「あるか」を 同時に ② あるリストの 列の確かめも 同時に
  // ③ 無いリストだけ 前と同じく 1つずつ 作る（作るときは 権限レベル「追加だけ」を 作ることがあるので、同時に しない）
  public async ensureLists(canManage: boolean, months: string[]): Promise<string[]> {
    if (!canManage) return [];
    // ③ 毎回は しない（カード223）：この ブラウザで 今日 もう 確かめて 問題が 無かったら とばす（月が かわれば 確かめる）
    const mark = dayKey(new Date()) + '|' + months.join(',') + '|' + LISTS.map((d) => d.title + ':' + d.fields.length).join(',') + '|' + PHOTO_LIBRARY; // リストの形が かわった（新しい版）ときも 確かめる（カード224）
    try { if (store().getItem(this.key('bento-lists-checked')) === mark) return []; } catch { /* 確かめる */ }
    const all: { def: IListDef; title: string }[] = [];
    for (const def of LISTS) for (const title of def.monthly ? months.map((m) => monthlyTitle(def.title, m)) : [def.title]) all.push({ def, title });
    // 写真の ライブラリ（カード231）も「あるか」を 同じときに 聞く（無ければ 下で 作る）
    const photoLib = this.net.get(this.api(this.listPath(PHOTO_LIBRARY)) + '?$select=Id', SPHttpClient.configurations.v1, { headers: ODATA }).then((r) => r.ok, () => true); // 分からない → 作らない
    const infos = await Promise.all(all.map(async (x) => {
      try {
        const has = await this.net.get(this.api(this.listPath(x.title)) + '?$select=Id,ReadSecurity,WriteSecurity', SPHttpClient.configurations.v1, { headers: ODATA });
        return has.ok ? ((await has.json()) as { ReadSecurity?: unknown; WriteSecurity?: unknown }) : undefined;
      } catch { return undefined; } // 分からない → 下で 前と同じ やり方で 確かめる
    }));
    await Promise.all(all.map((x, i) => (infos[i] ? this.repairList(x.def, x.title, infos[i] as { ReadSecurity?: unknown; WriteSecurity?: unknown }) : Promise.resolve())));
    const made: string[] = [];
    for (let i = 0; i < all.length; i++) if (!infos[i] && (await this.ensureList(all[i].def, all[i].title))) made.push(all[i].title);
    if (!(await photoLib)) {
      // ドキュメントの ライブラリ（BaseTemplate 101）。権限は サイトのまま（みんな 読める・足すのは 持ち主）
      const res = await this.net.post(this.api('lists'), SPHttpClient.configurations.v1, {
        headers: ODATA, body: JSON.stringify({ Title: PHOTO_LIBRARY, BaseTemplate: 101, Description: 'お弁当の写真（カード231）。ファイル名を メニューの Photo 列に 書く', ContentTypesEnabled: false }),
      });
      if (res.ok) made.push(PHOTO_LIBRARY);
      else this.listIssue(PHOTO_LIBRARY, 'ライブラリを 作れない（' + res.status + '）');
    }
    if (this.permissionIssues.length === 0) { try { store().setItem(this.key('bento-lists-checked'), mark); } catch { /* 次も 確かめる */ } }
    return made;
  }

  // リストが 無ければ 作る。あれば 列・読む権限が そろっているか 確かめて、足りない分を 直す（カード192 ⑥：返事を見る）
  private async ensureList(def: IListDef, title: string): Promise<boolean> {
    const has = await this.net.get(this.api(this.listPath(title)) + '?$select=Id,ReadSecurity,WriteSecurity', SPHttpClient.configurations.v1, { headers: ODATA });
    if (has.ok) {
      await this.repairList(def, title, (await has.json()) as { ReadSecurity?: unknown; WriteSecurity?: unknown });
      return false;
    }
    const res = await this.net.post(this.api('lists'), SPHttpClient.configurations.v1, {
      headers: ODATA, body: JSON.stringify({ Title: title, BaseTemplate: 100, Description: 'お弁当注文（カード131）', ContentTypesEnabled: false }),
    });
    if (!res.ok) {
      // 持ち主が 2人 同時に開いて、先に 作られた（など）：あれば 直すだけ
      const again = await this.net.get(this.api(this.listPath(title)) + '?$select=Id,ReadSecurity,WriteSecurity', SPHttpClient.configurations.v1, { headers: ODATA });
      if (again.ok) { await this.repairList(def, title, (await again.json()) as { ReadSecurity?: unknown; WriteSecurity?: unknown }); return false; }
      this.listIssue(title, 'リストを 作れない（' + res.status + '）');
      return false;
    }
    for (const f of def.fields) if (!(await this.addField(title, f))) this.listIssue(title, '列「' + f.name + '」を 足せない');
    // 生徒が足すリスト：読む＝自分のアイテムだけ（ReadSecurity 2）。編集は 権限のレベル「追加だけ」で しないようにする（docs）
    if (def.studentAdds) {
      if (!(await this.setSecurity(def, title))) this.listIssue(title, '読む権限（ReadSecurity）を 付けられない');
      await this.grantAddOnly(title);
    }
    return true;
  }
  private async setSecurity(def: IListDef, title: string): Promise<boolean> {
    const r = await this.net.post(this.api(this.listPath(title)), SPHttpClient.configurations.v1, {
      headers: { ...ODATA, 'X-HTTP-Method': 'MERGE', 'IF-MATCH': '*' }, body: JSON.stringify({ ReadSecurity: def.allRead ? 1 : 2, WriteSecurity: 2 }), // 受付（allRead）は みんな読める（名前なし・カード178）
    });
    return r.ok;
  }
  // 足りない列・ちがう読む権限を 直す
  private async repairList(def: IListDef, title: string, info: { ReadSecurity?: unknown; WriteSecurity?: unknown }): Promise<void> {
    const res = await this.net.get(this.api(this.listPath(title) + '/fields?$select=InternalName&$top=500'), SPHttpClient.configurations.v1, { headers: ODATA });
    if (!res.ok) { this.listIssue(title, '列を 確かめられない（' + res.status + '）'); return; }
    const have = ((await res.json()) as { value?: { InternalName?: string }[] }).value || [];
    const names = have.map((f) => str(f.InternalName));
    for (const f of def.fields) if (names.indexOf(f.name) < 0 && !(await this.addField(title, f))) this.listIssue(title, '列「' + f.name + '」を 足せない');
    if (def.studentAdds && (num(info.ReadSecurity) !== (def.allRead ? 1 : 2) || num(info.WriteSecurity) !== 2)) {
      if (!(await this.setSecurity(def, title))) this.listIssue(title, '読む権限（ReadSecurity）を 直せない');
    }
  }
  private listIssue(title: string, what: string): void {
    const msg = title + '：' + what;
    this.permissionIssues.push(msg);
    try { console.warn('【お弁当】リストの つくりに 問題 ' + msg); } catch { /* そのまま */ }
  }

  // 新しく作った「生徒が足す」リストに、生徒（サイトの「閲覧者」のグループ）の「追加だけ」を付ける（カード184）
  // ふつうに作ると サイトの権限のまま（閲覧者＝読むだけ）で 生徒が 足せないため。
  // ① リストの 権限の継承を切る（今の割り当ては 写す）② 権限レベル「追加だけ」を さがす（無ければ 作る）③ 閲覧者のグループに 付ける
  // うまくいかなくても 部品は止めない（permissionIssues に のこし、Console に出す）
  public permissionIssues: string[] = [];
  private async grantAddOnly(title: string): Promise<void> {
    const post = (path: string, body?: unknown): Promise<SPHttpClientResponse> =>
      this.net.post(this.api(path), SPHttpClient.configurations.v1, { headers: ODATA, body: body === undefined ? undefined : JSON.stringify(body) });
    try {
      const list = this.listPath(title);
      const br = await post(list + '/breakroleinheritance(copyRoleAssignments=true,clearSubscopes=true)');
      if (!br.ok) throw new Error('継承を切れない（' + br.status + '）');
      const role = await this.addOnlyRoleId();
      const g = await this.net.get(this.api('associatedvisitorgroup?$select=Id'), SPHttpClient.configurations.v1, { headers: ODATA });
      if (!g.ok) throw new Error('閲覧者のグループが 見つからない（' + g.status + '）');
      const group = num(((await g.json()) as { Id?: unknown }).Id);
      const add = await post(list + '/roleassignments/addroleassignment(principalid=' + group + ',roledefid=' + role + ')');
      if (!add.ok) throw new Error('追加だけを 付けられない（' + add.status + '）');
    } catch (e) {
      const msg = title + '：' + (e instanceof Error ? e.message : String(e));
      this.permissionIssues.push(msg);
      try { console.warn('【お弁当】生徒の権限を付けられませんでした ' + msg); } catch { /* そのまま */ }
    }
  }
  // 権限レベル「追加だけ」の ID（アイテムの表示・アイテムの追加・ページの表示・開く だけ）。無ければ 作る
  private addOnlyRoleId(): Promise<number> {
    if (!this.addOnlyRole) this.addOnlyRole = (async (): Promise<number> => {
      const found = await this.net.get(this.api("roledefinitions/getbyname('" + ADD_ONLY_ROLE + "')?$select=Id"), SPHttpClient.configurations.v1, { headers: ODATA });
      if (found.ok) return num(((await found.json()) as { Id?: unknown }).Id);
      const made = await this.net.post(this.api('roledefinitions'), SPHttpClient.configurations.v1, {
        headers: ODATA,
        body: JSON.stringify({ Name: ADD_ONLY_ROLE, Description: '生徒が 注文などを 足すだけ（お弁当・カード184）', Order: 0, BasePermissions: { High: '0', Low: String(ADD_ONLY_LOW) } }),
      });
      if (!made.ok) throw new Error('権限レベル「' + ADD_ONLY_ROLE + '」を 作れない（' + made.status + '）');
      return num(((await made.json()) as { Id?: unknown }).Id);
    })();
    return this.addOnlyRole;
  }
  private addOnlyRole: Promise<number> | undefined;

  // 列を足す。足せたら true（表示名を 日本語にするのは 失敗しても よい）
  private async addField(title: string, f: IFieldDef): Promise<boolean> {
    const extra = f.type === 'Note' ? " NumLines='6' RichText='FALSE'" : '';
    const xml = "<Field Type='" + f.type + "' Name='" + f.name + "' StaticName='" + f.name + "' DisplayName='" + f.name + "'" + extra + (f.indexed ? " Indexed='TRUE'" : '') + ' />';
    const made = await this.net.post(this.api(this.listPath(title) + '/fields/createfieldasxml'), SPHttpClient.configurations.v1, {
      headers: ODATA, body: JSON.stringify({ parameters: { SchemaXml: xml, Options: 8 } }), // 8：内部名を そのまま使う
    });
    if (!made.ok) return false;
    // 表示名を 日本語に
    await this.net.post(this.api(this.listPath(title) + "/fields/getbyinternalnameortitle('" + f.name + "')"), SPHttpClient.configurations.v1, {
      headers: { ...ODATA, 'X-HTTP-Method': 'MERGE', 'IF-MATCH': '*' }, body: JSON.stringify({ Title: f.title }),
    });
    return true;
  }

  // ================= 送る箱 =================
  // 保存の名前に アカウントを入れる（1台を 何人もで使っても、前の人の 送る箱が 次の人の作成者で 送られない・カード192 ⑦）
  // 送る箱などの 名前（カード222 ②：サイトも 入れる。ちがうサイトの 部品が 同じブラウザに あっても まざらない）
  private key(k: string): string { return k + ':' + this.webUrl.replace(/\/+$/, '').toLowerCase() + ':' + (this.me.loginName || ''); }
  // 前の名前（アカウントなし）の 送る箱が のこっていたら、今の人の箱へ うつす（178〜191番の 部品で 入った分。だれの分かは 分からない前提）
  private migrated = false;
  // カード222 ⑤：古い名前の箱（① アカウントなし 'bento-sp-outbox'・② サイトなし 'bento-sp-outbox:アカウント'）から 今の箱へ うつす
  // ・② は 同じアカウントの箱なので ぜんぶ うつす
  // ・① は だれの行か 分からないので、注文の行の 名前（PersonName）が 今の人と 同じ組（同じ OrderId の 受付・状態も）だけ うつし、ほかは のこす
  private migrateOldBox(): void {
    if (this.migrated) return;
    this.migrated = true;
    try {
      const cur = JSON.parse(store().getItem(this.key('bento-sp-outbox')) || '[]') as unknown[];
      let moved: unknown[] = [];
      const noSite = 'bento-sp-outbox:' + (this.me.loginName || '');
      const b = store().getItem(noSite);
      if (b && noSite !== this.key('bento-sp-outbox')) { moved = moved.concat(JSON.parse(b) as unknown[]); store().removeItem(noSite); }
      const a = store().getItem('bento-sp-outbox');
      if (a) {
        const rows = JSON.parse(a) as unknown[];
        const mine: Record<string, boolean> = {};
        for (const r of rows) if (isOutboxRow(r) && r.list.indexOf('注文_') === 0 && str(r.body.PersonName) && str(r.body.PersonName) === this.me.displayName) mine[str(r.body.OrderId)] = true;
        const take = rows.filter((r) => isOutboxRow(r) && !!mine[str(r.body.OrderId)]);
        const leave = rows.filter((r) => take.indexOf(r) < 0);
        moved = moved.concat(take);
        if (leave.length > 0) store().setItem('bento-sp-outbox', JSON.stringify(leave)); else store().removeItem('bento-sp-outbox');
      }
      if (moved.length > 0) store().setItem(this.key('bento-sp-outbox'), JSON.stringify(cur.concat(moved)));
    } catch { /* そのまま */ }
  }
  public getOutbox(): IOutboxRow[] {
    this.migrateOldBox();
    try { return JSON.parse(store().getItem(this.key('bento-sp-outbox')) || '[]') as IOutboxRow[]; } catch { return []; }
  }
  // 送る箱に 1行入れる。試作の弁当屋さん（82・119番）が呼ぶ「送る待ち」の形 { orderId, status, at } は 入れない
  // （同じことを addStatus が もう 送る行として入れているため。まざると 送れずに 箱が止まっていた・カード182）
  public queueSend(row: IOutboxRow): void {
    if (!isOutboxRow(row)) return;
    this.queueRows([row]);
  }
  // 送る箱に 何行か まとめて 入れる。保存（setItem）できなかったら 入れずに false（カード222 ③：いっぱい など）
  private queueRows(rows: IOutboxRow[]): boolean {
    const box = this.getOutbox();
    for (const r of rows) if (isOutboxRow(r)) box.push(r);
    try { store().setItem(this.key('bento-sp-outbox'), JSON.stringify(box)); return true; } catch { return false; }
  }
  private queue(row: IOutboxRow): void { this.queueRows([{ list: row.list, body: this.withRowId(row.list, row.body) }]); }
  // 送る箱を 古い順に送る（送れた行は箱から消す）。のこりの数を返す
  // ・受付の行を送ったら、その日の受付を 読みなおす（settle）→ 控えの番号が決まり、上限をこえた自分の注文は 取り消す（カード178）
  // ・カード188：
  //   ① 箱が空でも「送り中」を のこさない（前は 空のとき すぐ終わったあとに 送り中の印が付き、その画面は ずっと送らなかった）
  //   ② 400・403・404 で 断られた行は 箱から外して 別の箱（bento-sp-failed）へ。ほかの行は 止まらずに 送る
  //   ③ 同じブラウザの 画面2つ（タブ2つ・1ページに部品2つ）が 同じ箱を 二重に送らない：送る係は 1つ（navigator.locks／なければ 保存の印）
  //      自分の受付を ほかの画面が 送ったときも、この画面で 読みなおして 番号を決める（settleOwn）
  public flushOutbox(): Promise<number> {
    if (this.snapUse) return Promise.resolve(this.getOutbox().length); // おぼえた答えで init している間は 送らない（カード256）
    if (this.sending) return this.sending;
    const p: Promise<number> = (async (): Promise<number> => {
      let left = await this.withSendLock(() => this.sendLoop());
      for (let k = 0; k < 3; k++) {
        if (!(await this.settleOwn())) break;
        left = await this.withSendLock(() => this.sendLoop()); // 取り消しの行を 足したことがある → もう一度 送る
      }
      return left;
    })().then((v) => { if (this.sending === p) this.sending = undefined; return v; }, (e: unknown) => { if (this.sending === p) this.sending = undefined; throw e; });
    this.sending = p;
    return p;
  }

  // 箱の行を 1つずつ送る（1行ごとに 箱を読みなおす）。のこりの数を返す
  private async sendLoop(): Promise<number> {
    for (;;) {
      const box = this.getOutbox();
      if (box.length === 0) return 0;
      const r = box[0];
      if (!isOutboxRow(r)) { this.dropRow(r, 0); continue; } // 形のおかしい行（試作の形 など・カード182）
      if (this.retryAt > Date.now()) return box.length; // 429 の Retry-After の間は 送らない（カード186）
      const orderId = str(r.body.OrderId);
      // 日付が 過ぎた 注文・受付は 送らない（何日も あとに 入って、もう食べた注文が 取り消しになったり 番号が くるったり しないように・カード192 ①）
      // ただし 注文の行は もう届いていて 受付だけ のこった組は、受付も 送る（番号の無い 注文を 作らない・カード221 ②）
      if (/^(注文|受付)_/.test(r.list) && str(r.body.OrderDate) !== '' && str(r.body.OrderDate) < dayKey(new Date())) {
        const orderSent = r.list.indexOf('受付_') === 0 && !this.partnerIn(this.getOutbox(), r) && !this.partnerIn(this.getFailed().map((f) => f.row), r);
        if (!orderSent) { this.dropPair(r, -1); continue; }
      }
      const rowId = str(r.body.ClientRowId); // 状態の記録・ポイント使用・請求済（カード222 ①）
      const once = (/^(注文|受付)_/.test(r.list) && orderId !== '') || rowId !== '';
      // 前に 返事が来なかった行は、もう 届いているかも → 同じ OrderId の行が あるか 読んでから（2回 入れない・カード186）
      if (r.maybeSent && once) {
        let found = 0;
        try { found = rowId ? await this.findBy(r.list, 'ClientRowId', rowId) : await this.findBy(r.list, 'OrderId', orderId); } catch { return this.getOutbox().length; } // 読めない → あとで
        if (found) {
          this.removeRow(r);
          if (r.list.indexOf('受付_') === 0) { const t = this.tickets.find((x) => x.orderId === orderId); if (t) t.spId = found; }
          continue;
        }
      }
      let res: SPHttpClientResponse;
      try {
        res = await this.net.post(this.api(this.listPath(r.list) + '/items'), SPHttpClient.configurations.v1, { headers: ODATA, body: JSON.stringify(r.body) });
      } catch {
        // 時間切れ・返事が来ない：届いたか 分からない → 印を付けて あとで（送る前に 確かめる）
        this.markMaybeSent(r);
        return this.getOutbox().length;
      }
      if (!res.ok) {
        if (res.status === 400 || res.status === 403 || res.status === 404) { this.dropPair(r, res.status); continue; } // 注文と受付は 1組で（カード221 ①）
        if (res.status === 429) { // 混んでいる：Retry-After の秒数（無ければ 2秒）待つ
          const sec = Number(res.headers && typeof res.headers.get === 'function' ? res.headers.get('Retry-After') : '') || 2;
          this.retryAt = Date.now() + sec * 1000;
        }
        return this.getOutbox().length; // 429・500 など：あとで 送りなおす
      }
      this.removeRow(r);
      if (r.list.indexOf('状態の記録_') === 0) {
        this.sentAt[orderId + '|' + str(r.body.Status)] = Date.now(); // カード274
        try { console.info('【お弁当】書きこみ：' + r.list + '・' + str(r.body.Status) + '（' + this.webUrl + '）'); } catch { /* そのまま */ }
      }
      if (r.list.indexOf('受付_') === 0) {
        const t = this.tickets.find((x) => x.orderId === orderId);
        try { const id = num(((await res.json()) as { ID?: unknown }).ID); if (t && id) t.spId = id; } catch { /* 返事が読めない → 読みなおしで決める */ }
      }
    }
  }

  private retryAt = 0;
  // そのリストに 同じ OrderId の行が あれば その ID（無ければ 0）
  private async findBy(list: string, field: string, value: string): Promise<number> {
    const rows = await this.items(list, ['ID', field], field + " eq '" + value.replace(/'/g, "''") + "'");
    const ids = rows.filter((x) => str(x[field]) === value).map((x) => num(x.ID)).filter((x) => x > 0).sort((a, b) => a - b);
    return ids[0] || 0;
  }
  // 箱の その行に「届いたかも」の印を付ける
  private markMaybeSent(r: IOutboxRow): void {
    const key = JSON.stringify(r);
    const box = this.getOutbox();
    const i = box.findIndex((x) => JSON.stringify(x) === key);
    if (i < 0) return;
    box[i] = { ...box[i], maybeSent: true };
    try { store().setItem(this.key('bento-sp-outbox'), JSON.stringify(box)); } catch { /* そのまま */ }
  }

  // 箱から その行を 1つ 取り出す（先頭を 消すのではなく 同じ行を さがす：ほかの画面が 先に 消していても まちがえない）
  private removeRow(r: unknown): void {
    const key = JSON.stringify(r);
    const box = this.getOutbox();
    const i = box.findIndex((x) => JSON.stringify(x) === key);
    if (i < 0) return;
    box.splice(i, 1);
    try { store().setItem(this.key('bento-sp-outbox'), JSON.stringify(box)); } catch { /* そのまま */ }
  }
  // 送れない行を 箱から外して 別の箱へ（あとで 事務室が見る）。画面と Console にも 知らせる
  // 注文と受付の 組の もう片方（同じ OrderId・注文 ⇔ 受付）を さがす（カード221）
  private partnerIn(rows: unknown[], r: IOutboxRow): IOutboxRow | undefined {
    const id = str(r.body.OrderId);
    const other = r.list.indexOf('注文_') === 0 ? '受付_' : r.list.indexOf('受付_') === 0 ? '注文_' : '';
    if (!id || !other) return undefined;
    return rows.find((x): x is IOutboxRow => isOutboxRow(x) && x.list.indexOf(other) === 0 && str(x.body.OrderId) === id);
  }
  // 注文と受付は 1組で 外す（片方だけ 送らない・消さずに 送れなかった箱へ・カード221 ①）
  private dropPair(r: IOutboxRow, status: number): void {
    const partner = this.partnerIn(this.getOutbox(), r);
    this.dropRow(r, status, !!partner);
    if (partner) this.dropRow(partner, status, false);
  }
  private dropRow(r: unknown, status: number, quiet = false): void {
    this.removeRow(r);
    if (!isOutboxRow(r)) return; // 試作の形の行は 知らせない（同じことを addStatus が 送っている）
    try {
      const failed = JSON.parse(store().getItem(this.key('bento-sp-failed')) || '[]') as unknown[];
      failed.push({ row: r, status, at: new Date().toISOString() });
      store().setItem(this.key('bento-sp-failed'), JSON.stringify(failed));
    } catch { /* そのまま */ }
    try { console.warn('【お弁当】送れなかった行を 箱から外しました（' + status + '）', r.list); } catch { /* そのまま */ }
    if (status === -1) {
      // 日付が 過ぎた 注文：この画面の 注文・受付からも 外す（1回だけ 知らせる）
      const id = str(r.body.OrderId);
      this.orders = this.orders.filter((x) => x.id !== id);
      this.tickets = this.tickets.filter((t) => t.orderId !== id);
      delete this.unsettled[id];
      if (r.list.indexOf('注文_') === 0) this.notice('⚠ 送れなかった注文が ありました（' + str(r.body.OrderDate).slice(5).replace('-', '/') + ' の分・日が 過ぎたので 送りませんでした）', 'failed');
      return;
    }
    if (/^(注文|受付)_/.test(r.list)) {
      // 注文・受付が 断られた（カード221 ①）：この画面の 注文からも 外し（番号を 待ち続けない）、送れなかった箱に のこす（消さない）
      const id = str(r.body.OrderId);
      this.orders = this.orders.filter((x) => x.id !== id);
      this.tickets = this.tickets.filter((t) => t.orderId !== id);
      delete this.unsettled[id];
      if (!quiet) this.notice('⚠ 注文を 送れませんでした（' + r.list.replace(/_.*/, '') + '・' + status + '）。この注文は 入っていません。事務室に 伝えてください（送れなかった箱に のこしています）', 'failed');
      return;
    }
    if (!quiet) this.notice('⚠ 送れなかったものが あります（' + r.list.replace(/_.*/, '') + '・' + status + '）。事務室に 伝えてください', 'failed');
  }
  // 送れずに 外した行（カード188）
  public getFailed(): { row: IOutboxRow; status: number; at: string }[] {
    try { return JSON.parse(store().getItem(this.key('bento-sp-failed')) || '[]') as { row: IOutboxRow; status: number; at: string }[]; } catch { return []; }
  }

  // 送る係を 1つにする（同じブラウザの ほかの画面が 送っている間は 送らずに 待つ）
  private readonly tabId = 't-' + Math.random().toString(36).slice(2, 10);
  private async withSendLock(fn: () => Promise<number>): Promise<number> {
    const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { locks?: LockManager }) : undefined;
    if (nav && nav.locks && typeof nav.locks.request === 'function') {
      let viaLock: Promise<number> | undefined;
      try { viaLock = nav.locks.request(this.key('bento-sp-outbox'), { ifAvailable: true }, async (lock) => (lock ? fn() : this.getOutbox().length)); } catch { viaLock = undefined; } // 使えない 画面（Teams アプリの中 など）→ 下の 印で
      if (viaLock) return viaLock;
    }
    // navigator.locks が 無いとき：保存の印（30秒で 切れる）
    const read = (): { tab: string; until: number } | undefined => { try { return JSON.parse(store().getItem(this.key('bento-sp-sending')) || 'null') || undefined; } catch { return undefined; } };
    const cur = read();
    if (cur && cur.tab !== this.tabId && cur.until > Date.now()) return this.getOutbox().length; // ほかの画面が 送っている
    try { store().setItem(this.key('bento-sp-sending'), JSON.stringify({ tab: this.tabId, until: Date.now() + 30000 })); } catch { /* そのまま */ }
    try {
      return await fn();
    } finally {
      const c = read();
      if (c && c.tab === this.tabId) { try { store().removeItem(this.key('bento-sp-sending')); } catch { /* そのまま */ } }
    }
  }

  // 自分が足した受付のうち、もう 箱に無い（送れた）のに まだ 読みなおしていない分を 読みなおす。読みなおしたら true
  // （ほかの画面が 送った分・前に 読みなおしが 失敗した分も ここで やりなおす）
  private unsettled: Record<string, boolean> = {};
  private sentAt: Record<string, number> = {}; // 状態の記録を 送り終わった 時刻（"注文ID|状態"・カード274）
  private async settleOwn(): Promise<boolean> {
    const waiting: Record<string, boolean> = {};
    for (const r of this.getOutbox()) if (isOutboxRow(r) && r.list.indexOf('受付_') === 0) waiting[str(r.body.OrderId)] = true;
    const todo = this.tickets.filter((t) => this.unsettled[t.orderId] && !waiting[t.orderId]);
    if (todo.length === 0) return false;
    try { await this.settle(todo); } catch { return false; } // 読めなかった → 次に 送るときに やりなおす
    return true;
  }

  // 受付と状態の記録を 読みなおして 入れかえる（まだ送れていない 自分の受付は のこす）。
  // month：読む月のリストの月（"2026-11"）／filter：その中の しぼりこみ／inScope：入れかえる受付（読みなおした はんい）
  private async readTickets(month: string, filter: string, inScope: (t: ITicket) => boolean): Promise<void> {
    const started = Date.now(); // カード274：この 読みなおしを 始めた 時刻
    const [tks, sts] = await Promise.all([
      this.ticketItems(monthlyTitle('受付', month), filter), // 作成者も（カード210）
      this.items(monthlyTitle('状態の記録', month), ['ID', 'OrderId', 'OrderDate', 'Status', 'By', 'Fix', 'Auto'], filter, true), // 作成者も（カード208）
    ]);
    const fresh = tks.map((r) => this.ticketFromItem(r));
    const freshIds = fresh.map((t) => t.orderId);
    // 読みなおしの 返事より あとに 届いた 自分の受付（返事に まだ 入っていない・ID が 返事の いちばん大きい ID より 大きい）は 消さない（カード223：読みなおしと 送るのが すれちがうと 自分の番号が 消えていた）
    const maxFresh = fresh.reduce((m, t) => Math.max(m, num(t.spId)), 0);
    this.tickets = this.tickets.filter((t) => !inScope(t) || (freshIds.indexOf(t.orderId) < 0 && (!t.spId || num(t.spId) > maxFresh))).concat(fresh);
    // 状態の記録（カード218・Mac 添削）：前は「注文ID＋状態の文字」で 同じ行かを見ていたので、受け取り済 → 元にもどす → 受け取り済 の
    // 3つめが「もうある」と とばされ、開いたままの画面で 最後が 消えていた。今は 受付と同じく、読みなおした はんいの 行は 丸ごと 入れかえる
    // ・SharePoint の 行（spId あり）：読みなおした行に 入れかえる
    // ・この画面で 足して まだ 届いていない行（spId なし）：送る箱に のこっている間だけ のこす（届いたら 読みなおした行の方を使う）
    const freshSt = sts.map((r) => this.statusFromItem(r));
    const waiting: Record<string, boolean> = {};
    for (const b of this.getOutbox()) if (isOutboxRow(b) && b.list.indexOf('状態の記録_') === 0) waiting[str(b.body.OrderId) + '|' + str(b.body.Status)] = true;
    const dateOf = (x: IStatusRow): string => x.date || (this.orders.find((o) => o.id === x.orderId) || { date: '' }).date;
    this.statusRows = this.statusRows.filter((x) => {
      if (!inScope({ orderId: x.orderId, date: dateOf(x), lines: [] })) return true; // 読みなおした はんいの 外
      if (x.spId) return false;
      // カード274（iPad の Teams）：指を置いたときの 読みなおし（書く前に 始まる）が、送り終わった あとに 返ってくると、
      // 返事に まだ 入っていない 行を 消して 画面が もどっていた → この 読みなおしを 始めた あとに 送り終わった 行は のこす（次の 読みなおしで 入れかわる）
      if ((this.sentAt[x.orderId + '|' + x.status] || 0) >= started) return true;
      return !!waiting[x.orderId + '|' + x.status];
    }).concat(freshSt);
    this.sortStatus();
  }

  // 今日から先の 受付と状態の記録を 読みなおし、画面に知らせる（カード181）
  // 注文画面の「のこり〇個」「売り切れ」を 新しくする。押す直前（長押し・スライドの始まり）と、画面が見えている間 30秒ごとに 呼ぶ（mountScreen）
  // 弁当屋さん・事務室の 画面を 開いたままでも 新しくする（カード217・Mac 添削：前は 注文画面しか 読みなおしていなかった）
  // 今日の 注文（OrderDate eq 今日）・受付・状態の記録・売り切れ・止めた日・上限 を 読みなおし、画面に 知らせる（storage の 知らせ → 画面が 出しなおす）
  // mountScreen が 弁当屋さん・事務室の画面で 30秒ごと（見えている間）と 押す直前に 呼ぶ。読めなくても 画面は そのまま
  // カード298（11/24 17:0x ロールプレイ「iPad で 注文したのに PC の 弁当屋さん・事務室に 出てこない」・11/25 の分）：
  //   わけ：前は 今日（11/24）の 分しか 読みなおしていなかった。画面で 11/25 を 見ていても、あとから 入った 11/25 の 注文は
  //   「🔄 いま 読みなおす」でも 30秒ごとでも 読まれず、タブを かえて ぜんぶ 読みなおすまで 出なかった
  //   → 画面が 見ている日（setViewDate）も いっしょに 読みなおす
  public viewDate = '';
  public lastReadFailed = 0; // さいごの 読みなおしで 読めなかった 数（カード298）
  public setViewDate(date: string): void { this.viewDate = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(str(date)) ? date : ''; }
  public async refreshToday(): Promise<void> {
    const today = dayKey(new Date());
    const dates = [today].concat(this.viewDate && this.viewDate !== today ? [this.viewDate] : []);
    const jobs: Promise<void>[] = [];
    for (const d of dates) {
      const filter = "OrderDate eq '" + d + "'";
      jobs.push(
        this.readOrdersOf(d),
        this.readTickets(d.slice(0, 7), filter, (t) => t.date === d),
        this.readStops("StopDate eq '" + d + "'", "ClosedDate eq '" + d + "'", (x) => x === d),
        this.readLimits(d),
      );
    }
    jobs.push(this.readSwaps()); // カード293：交換の頼みも
    // 1つ 読めなくても 読めた分は 画面に 出す（前は 1つ しっぱい すると 画面も「最終更新」も かわらなかった・カード298）
    let failed = 0;
    await Promise.all(jobs.map((p) => p.catch(() => { failed += 1; })));
    this.lastReadFailed = failed;
    if (failed === jobs.length) throw new Error('読みなおせませんでした');
    this.recordChecks(); // 今日 新しく 入った注文も 確かめる（カード224）
    this.lastRead = new Date().toISOString(); // カード275
    this.changed();
  }

  // ④ 読みすぎを へらす（カード223・Codex 15：前は 1回 6本 × 300人 × 30秒ごと）：
  //   受付・状態の記録は 予約できる 1週間先（RESERVE_DAYS）までに かかる 月だけ（ふだんは 今月だけ＝2本）。
  //   売り切れ・止めた日は 2回に1回（60秒ごと）。押す直前（force）は ぜんぶ
  private refreshCount = 0;
  public async refreshTickets(force = false): Promise<void> {
    const today = dayKey(new Date());
    const last = dayKey(new Date(Date.now() + (RESERVE_DAYS - 1) * 24 * 60 * 60 * 1000));
    const months = [today.slice(0, 7)].concat(last.slice(0, 7) !== today.slice(0, 7) ? [last.slice(0, 7)] : []);
    const filter = "OrderDate ge '" + today + "'";
    const withStops = force || this.refreshCount % 2 === 0;
    this.refreshCount += 1;
    await Promise.all(months.map((m) => this.readTickets(m, filter, (t) => t.date >= today && t.date.slice(0, 7) === m))
      // 「売り切れにする」「今日の注文を止める」も 読みなおす（開いている画面に 伝わる・カード187）
      .concat(withStops ? [this.readStops("StopDate ge '" + today + "'", "ClosedDate ge '" + today + "'", (d) => d >= today), this.readSwaps()] : [])); // カード293：承認されたかも 60秒ごと
    this.changed();
  }

  // 送り終わった受付の日を 読みなおし、番号を決め、上限をこえた自分の注文を 取り消す（カード178）
  private async settle(sent: ITicket[]): Promise<void> {
    const dates = sent.map((t) => t.date).filter((d, i, a) => a.indexOf(d) === i);
    for (const date of dates) {
      // その日の受付を 読みなおした分に 入れかえる（まだ送れていない 自分の分は のこす）
      await this.readTickets(date.slice(0, 7), "OrderDate eq '" + date + "'", (t) => t.date === date);
      await this.readStops("StopDate eq '" + date + "'", "ClosedDate eq '" + date + "'", (d) => d === date); // カード187
      await this.readLimits(date); // カード192 ⑤：上限も 読みなおす（事務室が 途中で かえたとき）
      await this.readOrdersOf(date); // カード198：自分の その日の注文も 読みなおす（ほかの台・Console から 足した分も 数える）
      const over = this.overOrders(date);
      const overDay = this.overPerPerson(date, over);
      const no = this.ranks();
      for (const t of sent.filter((x) => x.date === date)) {
        const o = this.orders.find((x) => x.id === t.orderId);
        if (!o) continue;
        // カード327：取り消しの お知らせに「No.〇 かつカレー 大盛り ×2」（どの 注文か 分かるように。普通は 量を 書かない）
        const n = no[t.orderId] || (o.no && num(o.no) < 9000 ? num(o.no) : 0);
        const what = (n ? 'No.' + n + ' ' : '') + o.items.map((l) => l.name + (l.size && l.size !== 'normal' && SIZE_NAMES[l.size] ? ' ' + SIZE_NAMES[l.size] : '') + (num(l.qty) > 1 ? ' ×' + num(l.qty) : '')).join('、');
        if (no[t.orderId]) delete this.unsettled[t.orderId]; // 番号が決まった（読みなおし できた）
        // 読みなおした あとの 受付（SharePoint の 作った時刻つき）で 決める（前は 読みなおす前の 受付で 見ていて、締め切り・止めた を 見のがすことがあった・カード192）
        const reason = this.stoppedReason(this.uniqTickets().find((x) => x.orderId === t.orderId) || t);
        if (reason) {
          // 止めたあと・売り切れにしたあとに 入った注文：取り消しの行を足し（足すだけ）、その人の画面に 知らせる（カード187）
          if (!this.statusRows.some((x) => x.orderId === t.orderId && x.status === STATUS.canceled)) {
            this.statusRows.push({ kind: 'status', orderId: t.orderId, status: STATUS.canceled, by: reason, auto: true, at: new Date().toISOString(), authorId: this.myId || undefined, date });
            this.queue({ list: monthlyTitle('状態の記録', date), body: { Title: STATUS.canceled, OrderId: t.orderId, OrderDate: date, Status: STATUS.canceled, By: reason, Fix: false, Auto: true } });
          }
          this.notice(reason === '止めた' ? '⛔ 今日の注文は 止まっています（' + what + '・この注文は 取り消しました）'
            : reason === '締め切り' ? '⛔ ' + ORDER_DEADLINE + ' の 締め切りの あとでした（' + what + '・この注文は 取り消しました）'
            : '⛔ 売り切れに なりました（' + what + '・この注文は 取り消しました）', 'failed');
        } else if (over.indexOf(t.orderId) >= 0) {
          // 上限をこえた：取り消しの行を足し（足すだけ）、その人の画面に「売り切れでした」
          if (!this.statusRows.some((x) => x.orderId === t.orderId && x.status === STATUS.canceled)) {
            this.statusRows.push({ kind: 'status', orderId: t.orderId, status: STATUS.canceled, by: '売り切れ', auto: true, at: new Date().toISOString(), authorId: this.myId || undefined, date });
            this.queue({ list: monthlyTitle('状態の記録', date), body: { Title: STATUS.canceled, OrderId: t.orderId, OrderDate: date, Status: STATUS.canceled, By: '売り切れ', Fix: false, Auto: true } });
          }
          this.notice('⛔ 売り切れでした（' + what + '・この注文は 取り消しました）', 'failed');
        } else if (overDay[t.orderId]) {
          // 1人 1日 3個を こえた（カード198）：取り消しの行を足し（足すだけ）、その人の画面に 知らせる
          if (!this.statusRows.some((x) => x.orderId === t.orderId && x.status === STATUS.canceled)) {
            this.statusRows.push({ kind: 'status', orderId: t.orderId, status: STATUS.canceled, by: BY_DAY_MAX, auto: true, at: new Date().toISOString(), authorId: this.myId || undefined, date });
            this.queue({ list: monthlyTitle('状態の記録', date), body: { Title: STATUS.canceled, OrderId: t.orderId, OrderDate: date, Status: STATUS.canceled, By: BY_DAY_MAX, Fix: false, Auto: true } });
          }
          this.notice('⛔ 1日に ぜんぶの品で ' + PER_PERSON_DAY_MAX + '個までです（' + what + '・この注文は 取り消しました）', 'failed');
        } else if (no[t.orderId]) {
          this.notice('✅ 控えの番号が 決まりました：No.' + no[t.orderId], 'done');
        }
      }
    }
    this.changed();
  }

  // その日の受付を ID の小さい順に見て、上限をこえる注文（id）を返す（カード178）
  // ・自分で取り消した注文は 数えない。上限で取り消された注文（By＝売り切れ）は「こえた」のまま
  // ・どのブラウザで数えても 同じ答えになる（ID の順・上限は 同じ表）
  private overOrders(date: string): string[] {
    const limits = this.getLimits(date);
    const groups = this.getGroupLimits(date).filter((g) => g.limit !== null); // カード307
    // 取り消した注文は どの理由（自分・売り切れ・止めた・締め切り）でも 枠を使わない（カード192 ④：前は 売り切れの取り消しが 枠を使い直すことがあった）
    const canceled: Record<string, boolean> = {};
    for (const s of this.statusRows) if (s.status === STATUS.canceled) canceled[s.orderId] = true;
    const used: Record<string, number> = {};
    const over: string[] = [];
    const countable = this.countableTickets(date); // カード210：にせの受付は 数えない
    const list = this.uniqTickets().filter((t) => t.date === date && t.spId).sort((a, b) => num(a.spId) - num(b.spId));
    for (const t of list) {
      if (canceled[t.orderId]) continue;
      if (!countable[t.orderId]) continue;
      if (this.stoppedReason(t)) continue; // 止めたあと・売り切れにしたあとの注文は 数に入れない（取り消される・カード187）
      const bad = t.lines.some((l) => {
        const limit = limits[l.id];
        return limit !== null && limit !== undefined && (used[l.id] || 0) + num(l.qty) > limit;
      });
      // まとめの上限（カード307）：まとめの 品を 合わせた数が こえる 注文も「売り切れ」（品ごとと 同じく ID の 小さい順）
      const badGroup = groups.some((g) => {
        const n = t.lines.filter((l) => g.ids.indexOf(l.id) >= 0).reduce((s, l) => s + num(l.qty), 0);
        return n > 0 && (used[g.key] || 0) + n > (g.limit as number);
      });
      if (bad || badGroup) { over.push(t.orderId); continue; }
      for (const l of t.lines) used[l.id] = (used[l.id] || 0) + num(l.qty);
      for (const g of groups) used[g.key] = (used[g.key] || 0) + t.lines.filter((l) => g.ids.indexOf(l.id) >= 0).reduce((s, l) => s + num(l.qty), 0);
    }
    return over;
  }

  // 1人 1日 同じ品は PER_PERSON_DAY_MAX（3）個まで（カード198・11/19 夜 決定①）。こえる注文の id → こえた品の名前
  // ・その人の その日の注文を、受付の ID の小さい順（先に 入った順）に 足していき、どれかの品が 3個を こえる注文は 注文ごと 取り消す
  //   （取り消しは 状態の行を 足すだけなので、1つの注文の 一部だけは 取り消せない。前提：2個＋2個 なら あとの 2個の注文が 取り消し）
  // ・取り消した注文・止めたあと・売り切れで こえた（over）注文は 数えない。量（大盛り など）が ちがっても 同じ品として 数える
  // ・人は personKey（クラス＋番号。無ければ 名前）で まとめる。生徒の画面では 読めるのが 自分の注文だけなので、自分の分だけ 決まる
  private overPerPerson(date: string, over: string[]): Record<string, string[]> {
    const canceled: Record<string, boolean> = {};
    for (const s of this.statusRows) if (s.status === STATUS.canceled) canceled[s.orderId] = true;
    const ticket: Record<string, ITicket> = {};
    for (const t of this.uniqTickets()) if (t.date === date && t.spId) ticket[t.orderId] = t;
    const seen: Record<string, boolean> = {};
    const list = this.orders
      .filter((o) => o.date === date && ticket[o.id] && !canceled[o.id] && over.indexOf(o.id) < 0 && !this.stoppedReason(ticket[o.id]))
      .filter((o) => (seen[o.id] ? false : (seen[o.id] = true)))
      .sort((a, b) => num(ticket[a.id].spId) - num(ticket[b.id].spId));
    // 11/20 9:45 先生の決定（カード219）：品ごとではなく その日の **全部の品の合計** で 3個まで
    const used: Record<string, number> = {};
    const out: Record<string, string[]> = {};
    for (const o of list) {
      // 同じ人か は 作成者の ID で 決める（カード220：クラスの書き方「1年1組」「1-1」で 別人に ならない）。
      // 事務室の 代わりの注文（EnteredBy）は 作成者が 事務室なので、クラス＋番号で 決める
      const who = !o.enteredBy && o.authorId ? 'id:' + o.authorId : this.personKey(o.person);
      if (!who) continue;
      const add = o.items.reduce((a, l) => a + num(l.qty), 0);
      if (add === 0) { out[o.id] = ['（個数が おかしい注文）']; continue; } // 品が 1つも のこらない注文（個数 4・マイナス など）は こえた として 取り消す
      if ((used[who] || 0) + add > PER_PERSON_DAY_MAX) {
        out[o.id] = o.items.map((l) => l.name || l.id);
        continue;
      }
      used[who] = (used[who] || 0) + add;
    }
    return out;
  }

  // その日の 注文の行を 読みなおして 入れかえる（生徒は 自分の行だけ 読める・まだ送れていない 自分の注文は のこす）（カード198）
  private async readOrdersOf(date: string): Promise<void> {
    const rows = await this.items(monthlyTitle('注文', date), ['ID', 'OrderId', 'OrderDate', 'Shop', 'ItemsJson', 'TotalCount', 'TotalPrice', 'OrderNo', 'PersonClass', 'PersonNumber', 'PersonName', 'Buyer', 'EnteredBy'], "OrderDate eq '" + date + "'", true);
    const fresh = rows.map((r) => this.orderFromItem(r));
    const have: Record<string, boolean> = {};
    for (const o of fresh) have[o.id] = true;
    this.orders = this.orders.filter((o) => o.date !== date || !have[o.id]).concat(fresh);
    this.orders.sort((a, b) => str(a.orderedAt).localeCompare(str(b.orderedAt)));
  }

  // 控えの番号：その日の受付を ID の小さい順に並べた 何番目か（取り消しも 数に入れる＝あとの人の番号が ずれない）
  // 受付を OrderId で 1つに（前に 2回 入ってしまった分は ID の小さい方・カード186）
  private uniqTickets(): ITicket[] {
    const best: Record<string, ITicket> = {};
    for (const t of this.tickets) {
      if (isPracticeId(t.orderId)) continue; // 🧪 練習の注文は 番号・上限・のこりに 数えない（カード351・ふつうは 受付を 書かない）
      const b = best[t.orderId];
      if (!b || (t.spId && (!b.spId || t.spId < b.spId))) best[t.orderId] = t;
    }
    return Object.keys(best).map((k) => best[k]);
  }
  // 受付を 読む（カード377：だれの 注文か〔ForUser〕も 読む。列が まだ 無い リストでは 400 → ForUser なしで 読みなおす）
  private ticketItems(title: string, filter?: string): Promise<Record<string, unknown>[]> {
    return this.items(title, ['ID', 'OrderId', 'OrderDate', 'LinesJson', 'ForUser'], filter, true)
      .catch(() => this.items(title, ['ID', 'OrderId', 'OrderDate', 'LinesJson'], filter, true));
  }
  // 受付の「人」（カード377・名前は 使わない）：事務室の 代わりの 注文は ForUser（本人の ID・本人が まだ 分からない ときは
  // クラス＋番号から 作った マイナスの 数）、ほかは 受付を 足した人（作成者）。どれも 無い 受付は その 受付だけで 1人
  private ticketPerson(t: ITicket): string {
    // カード389：🧪 練習中に 入った 注文は 本当の 注文と 同じ No に まとめない（練習 どうし・本当 どうし で まとめる）
    const p = this.ticketPractice(t) ? 'p' : '';
    if (t.forUser) return p + 'u' + t.forUser;
    if (t.authorId) return p + 'u' + t.authorId;
    return 't' + t.orderId;
  }
  // 練習中に 入った 受付か（SharePoint が 付けた 作った 時刻・まだ 送って いない 自分の 受付は 注文した 時刻）
  private ticketPractice(t: ITicket): boolean {
    const o = this.orders.find((x) => x.id === t.orderId);
    const at = (o && o.orderedAt) || t.created || '';
    return !!at && this.practiceAt(at);
  }
  // 控えの番号（カード178・377）：その日の 受付を ID の 小さい順に 見て、その日 はじめて 出てきた 人の 順に 1, 2, 3 …。
  // 同じ日・同じ人の 2回目からの 注文は 1回目と 同じ 番号（取り消した あとに また 頼んでも 同じ・11/27 先生の 決定）。
  // まだ 送り終わっていない 受付（ID なし）も、その人に もう 番号が あれば その 番号
  private ranks(): Record<string, number> {
    const byDate: Record<string, ITicket[]> = {};
    for (const t of this.uniqTickets()) (byDate[t.date] = byDate[t.date] || []).push(t);
    const out: Record<string, number> = {};
    for (const d of Object.keys(byDate)) {
      const groupNo: Record<string, number> = {};
      let n = 0;
      byDate[d].filter((t) => t.spId).sort((a, b) => num(a.spId) - num(b.spId)).forEach((t) => {
        const k = this.ticketPerson(t);
        if (!groupNo[k]) groupNo[k] = ++n;
        out[t.orderId] = groupNo[k];
      });
      for (const t of byDate[d]) if (!t.spId && groupNo[this.ticketPerson(t)]) out[t.orderId] = groupNo[this.ticketPerson(t)];
    }
    return out;
  }

  private notice(text: string, result: 'done' | 'failed'): void {
    if (this.onNotice) this.onNotice(text, result);
  }

  // 画面に「データが変わった」と知らせる（注文画面の「注文したもの」などが 出しなおされる）
  private changed(): void {
    try {
      if (typeof window !== 'undefined' && typeof StorageEvent !== 'undefined') window.dispatchEvent(new StorageEvent('storage', { key: 'bento-orders' }));
    } catch { /* 知らせられない */ }
  }

  // ================= 注文（data.js と同じ名前）=================
  private built(): IOrder[] {
    const byId: Record<string, IOrder> = {};
    // 控えの番号は 受付の ID の順（ranks）。まだ送り終わっていない注文は NO_PENDING（カード178）
    const no = this.ranks();
    const seen: Record<string, boolean> = {};
    // 🧪 練習の注文（カード351）は 入れない → FAX・食数・売り上げ・請求・ポイント・来なかった・履歴に 入らない（事務室の一覧は getPracticeOrders）
    const list = this.orders.filter((o) => !isPracticeId(o.id) && (seen[o.id] ? false : (seen[o.id] = true))).map((o) => { // 同じ注文が2行 あっても 1つ（カード186）
      const x: IOrder = { ...o, no: no[o.id] || (this.studentView && o.date < dayKey(new Date()) ? NO_PAST : NO_PENDING), status: STATUS.unpaid };
      byId[x.id] = x;
      return x;
    });
    const overByDate: Record<string, string[]> = {};
    const noshowOn = this.getNoShowOn();
    for (const s of this.statusRows) {
      const o = byId[s.orderId];
      if (!o) continue;
      if (!noshowOn && s.status === STATUS.noshow && s.auto) continue; // 🚫 数えが オフ（カード368）：自動の「来なかった」は とばす
      // カード384：数えが オフの あいだは、事務室が 手で 入れた「来なかった」も 生徒の 画面には 出さない（把握は 事務室だけ・生徒の 画面は かえない）
      if (!noshowOn && s.status === STATUS.noshow && this.studentView) continue;
      if (!this.statusOk(s, o, overByDate)) continue; // カード208：信じない行は とばす
      o.status = s.status;
    }
    // 1人1日3個（全部の品）を こえた注文は、取り消しの行が まだ届いていなくても「取り消し」として出す（カード219 ②）
    // 事務室・弁当屋さんの画面でも 数える（事務室の 代わりの注文も 同じ人として 数える・生徒が 閉じても 4個のまま 残らない）
    const dates: Record<string, boolean> = {};
    for (const o of list) dates[o.date] = true;
    for (const d of Object.keys(dates)) {
      const overDay = this.overPerPerson(d, overByDate[d] || (overByDate[d] = this.overOrders(d)));
      for (const id of Object.keys(overDay)) if (byId[id] && byId[id].status !== STATUS.canceled) byId[id].status = STATUS.canceled;
    }
    return list;
  }
  public getOrders(): IOrder[] { return this.built(); }
  // その日の注文。生徒のブラウザでは 注文リストの 自分の行しか読めないので、
  // 受付（みんなが読める・名前なし）にあって 注文の行が無い分を「名前なしの注文」（品の id と個数・状態だけ）として足す。
  // → 注文画面の「のこり〇個」「売り切れ」が みんなの注文から数えられる（カード179）。事務室など ぜんぶ読める人には 足す分は出ない
  public getOrdersByDate(date: string): IOrder[] {
    const own = this.built().filter((o) => o.date === date);
    const have: Record<string, boolean> = {};
    for (const o of own) have[o.id] = true;
    const status: Record<string, string> = {};
    for (const s of this.statusRows) status[s.orderId] = s.status;
    const no = this.ranks();
    // 上限をこえた・止めたあと・締め切りのあと の受付は、まだ 取り消しの行が 届いていなくても「取り消し」として 数える
    // （「のこり」と 上限の数え方を 1つに・カード192 ④。前は こえた受付が のこりを マイナスに していた）
    const over: Record<string, boolean> = {};
    for (const id of this.overOrders(date)) over[id] = true;
    const countable = this.countableTickets(date); // カード210：にせの受付は「のこり」にも 数えない
    const others: IOrder[] = this.uniqTickets()
      .filter((t) => t.date === date && !have[t.orderId] && countable[t.orderId])
      .map((t) => ({
        kind: 'order', id: t.orderId, shop: 'bento', date, items: t.lines.map((l) => ({ id: l.id, name: '', price: 0, qty: num(l.qty) })),
        totalCount: t.lines.reduce((s, l) => s + num(l.qty), 0), totalPrice: 0, no: no[t.orderId] || NO_PENDING, person: '', status: over[t.orderId] || this.stoppedReason(t) ? STATUS.canceled : status[t.orderId] || STATUS.unpaid,
      }));
    return own.concat(others);
  }
  public personKey(person: string | undefined): string {
    const parts = str(person).trim().split(/\s+/);
    return parts.length >= 2 && /^\d+番$/.test(parts[1]) ? parts[0] + ' ' + parts[1] : parts.join(' ');
  }
  public getOrdersByPerson(person: string): IOrder[] {
    if (!person) return [];
    const key = this.personKey(person);
    // 自分の注文は 作成者の ID でも さがす（ほかの台で クラスの書き方が ちがっても 自分の注文・カード220）
    const me = this.myId && key === this.personKey(this.getUser()) ? this.myId : 0;
    return this.built().filter((o) => this.personKey(o.person) === key || (!!me && !o.enteredBy && o.authorId === me));
  }
  public addOrders(newOrders: IOrder | IOrder[]): boolean {
    const list = Array.isArray(newOrders) ? newOrders : [newOrders];
    const info = this.getUserInfo();
    // カード222 ④：保存が 使えない画面（Teams の一部）で 電波が無いと、送れるまで 注文が どこにも のこらない → 止める
    if (!storeWorks() && typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.notice('⚠ 電波が つながっていません。この画面では 保存が できないので、つながってから 注文してね', 'failed');
      return false;
    }
    if (!this.laterDone) {
      this.notice('⏳ まだ 読みこみ中です。少し待ってから もう一度 押してね（注文は 入っていません）', 'failed');
      return false;
    }
    for (const o of list) {
      // カード363（11/26 18:0x 先生の 決定）：練習モードでも ふつうの 注文と 同じ 道（o- の 番号・受付・控えの番号・残り）。
      // ちがうのは 受付時刻・しめ切り・止めた日を 見ない ことだけ（stoppedReason）。前の p- の 別の 道は やめた
      const id = 'o-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
      const row: IOrder = { ...o, kind: 'order', id, orderedAt: new Date().toISOString(), authorId: o.enteredBy ? undefined : this.myId || undefined,
        person: o.person || this.getUser(),
        // 事務室の「代わりに注文」は buyer: "" をわたす → ログイン中が先生でも 生徒の分にする（カード143 を移した・カード161）
        // カード332：事務室の グループの 人は 事務室の分（office）
        buyer: o.buyer !== undefined ? o.buyer || undefined : this.amIn('office') ? 'office' : info?.role === 'staff' ? 'staff' : undefined };
      // 受付（名前なし）：控えの番号と 上限は この行の ID の順で決める（カード178）
      // 事務室の「代わりに注文」（カード246）：本人の 画面に 出すため、量（size）と 本人の ID（ForUser）も 書く（名前は 書かない）
      const lines = o.items.map((l) => (o.enteredBy && l.size ? { id: l.id, qty: l.qty, size: l.size } : { id: l.id, qty: l.qty }));
      // カード377：本人が まだ 分からない（1回も 自分で 注文していない）ときは、クラス＋番号から 作った マイナスの 数（名前は 入れない）。
      // 同じ人の 代わりの 注文を 同じ 控えの番号に まとめる ため（本人の 画面には 出ない のは 前と 同じ）
      const forUser = o.enteredBy ? this.userIdOf(o.personClass, o.personNumber) || unknownPersonId(o.personClass, o.personNumber) : 0;
      // 注文と受付は 1組で 送る箱に 入れる。保存できなかったら どちらも 入れずに 注文しない（カード222 ③・221 ①）
      const saved = this.queueRows([
        { list: monthlyTitle('注文', o.date), body: {
          Title: row.items.map((l) => l.name).join('、').slice(0, 250), OrderId: id, OrderDate: o.date, Shop: o.shop, ItemsJson: JSON.stringify(o.items),
          TotalCount: o.totalCount, TotalPrice: o.totalPrice, PersonClass: o.enteredBy ? o.personClass : info?.class || '',
          PersonNumber: o.enteredBy ? o.personNumber : info?.number || '', PersonName: o.enteredBy ? '' : info?.name || '', Buyer: row.buyer || 'student', EnteredBy: o.enteredBy || '',
        } },
        { list: monthlyTitle('受付', o.date), body: { Title: o.date, OrderId: id, OrderDate: o.date, LinesJson: JSON.stringify(lines), ...(forUser ? { ForUser: forUser } : {}) } },
      ]);
      if (!saved) {
        this.notice('⚠ このブラウザに 保存が できませんでした（いっぱい など）。注文は 入っていません。もう一度 押してね', 'failed');
        return false;
      }
      this.orders.push(row);
      this.tickets.push({ orderId: id, date: o.date, lines, forUser: forUser || undefined, authorId: this.myId || undefined }); // 作成者＝自分（カード377：送る前から 同じ人の 番号が 分かる）
      this.unsettled[id] = true; // 送れたら 読みなおして 番号を決める（カード188：ほかの画面が 送っても）
    }
    this.flushOutbox().catch(() => undefined);
    return true;
  }
  // ================= その日の 確定の記録（カード275）=================
  // 印（「見ました」「弁当屋さん確認」）は 状態の記録に orderId "day:" ＋ 日付 で 足す（足すだけ・事務室も 見られる）。
  // 事務室・弁当屋さん・持ち主で ない人の 印は 数えない（208番と 同じ 考え）
  public lastRead = ''; // 最後に 読みなおした 時刻（帯の「最終更新」）
  public getDeadline(): string { return ORDER_DEADLINE; }
  public getLastRead(): string { return this.lastRead; }
  public getDayLog(date: string): { orderId: string; status: string; by: string; at: string }[] {
    const ids: Record<string, boolean> = {};
    for (const o of this.built()) if (o.date === date) ids[o.id] = true;
    return this.statusRows
      .filter((s) => (s.orderId === 'day:' + date ? this.isStaffSide(s.authorId) !== false : !!ids[s.orderId]))
      .map((s) => ({ orderId: s.orderId, status: s.status, by: s.by || '', at: s.at || '' }))
      .sort((a, b) => a.at.localeCompare(b.at));
  }
  public addDayMark(date: string, kind: string, by?: string): boolean {
    const who = by || this.by;
    this.statusRows.push({ kind: 'status', orderId: 'day:' + date, status: kind, by: who || undefined, at: new Date().toISOString(), authorId: this.myId || undefined, date });
    return this.add(monthlyTitle('状態の記録', date), { Title: kind, OrderId: 'day:' + date, OrderDate: date, Status: kind, By: who, Fix: false, Auto: false });
  }

  public addStatus(orderId: string, status: string, extra?: { by?: string; fix?: boolean; auto?: boolean }): boolean {
    const o = this.orders.find((x) => x.id === orderId);
    if (!o) return false;
    const by = extra?.by || this.by;
    const row: IStatusRow = { kind: 'status', orderId, status, ...extra, by: by || undefined, at: new Date().toISOString(), authorId: this.myId || undefined, date: o.date };
    // カード274：受け取り済・支払済・直しは 事務室・弁当屋さん・持ち主（管理者）の グループの人の 行だけ 信じる（208番）。
    // そうでない人が 押すと 書けても 画面が 変わらない → わけを 出す（前は 何も 出なかった）
    if (status !== STATUS.canceled && this.isStaffSide(this.myId || undefined) === false && !(status === STATUS.noshow && o.authorId === this.myId)) {
      this.notice('⚠ 「' + status + '」は 事務室・弁当屋さん・持ち主の グループの人だけが 変えられます（今の人は 入っていません）。持ち主に グループへ 入れてもらってください', 'failed');
      try { console.warn('【お弁当】グループに 入っていないので「' + status + '」は 信じない（カード208）：ID ' + this.myId); } catch { /* そのまま */ }
    }
    this.statusRows.push(row);
    this.add(monthlyTitle('状態の記録', o.date), { Title: status, OrderId: orderId, OrderDate: o.date, Status: status, By: by, Fix: !!extra?.fix, Auto: !!extra?.auto });
    return true;
  }

  // ================= 人（ログイン）=================
  // SharePoint では ログインは 学校のアカウント。クラス・番号は 先生が名簿から入れる形にするまで、このブラウザで おぼえた値（login）を使う（前提）
  public getUserInfo(): IUserInfo | undefined {
    try {
      const saved = JSON.parse(store().getItem('bento-user') || 'null') as (IUserInfo & { spLogin?: string }) | null;
      // ログインの記録は、今の SharePoint の人が 入れたものだけ 使う（前の人の クラス・番号を 使わない・カード192 ⑦）
      if (saved && saved.spLogin === this.me.loginName) return { account: saved.account, class: saved.class, number: saved.number, name: this.me.displayName, role: this.roleOf(saved.role) };
    } catch { /* そのまま */ }
    return { account: this.me.loginName, class: '', number: '', name: this.me.displayName, role: this.roleOf(undefined) };
  }
  // 先生か（カード207）：先生のグループが 分かれば その答え。分からない（グループが無い など）ときだけ 今までどおり ブラウザの記録
  private roleOf(saved: string | undefined): string | undefined {
    const t = this.amIn('staff');
    if (t === undefined) return saved;
    return t ? 'staff' : undefined;
  }
  public getUser(): string {
    const i = this.getUserInfo();
    return i ? [i.class, i.number ? i.number + '番' : '', i.name].filter(Boolean).join(' ') : '';
  }
  public login(info: IUserInfo): boolean {
    try { store().setItem('bento-user', JSON.stringify({ ...info, spLogin: this.me.loginName })); return true; } catch { return false; }
  }
  public logout(): void { try { store().removeItem('bento-user'); } catch { /* そのまま */ } }

  // ================= メニュー・行事・上限・売り切れ・止めた日 =================
  public getMenu(): IMenuItem[] { return this.menu.map((m) => ({ ...m })); }
  public getEvents(): Record<string, string> { return { ...this.events }; }
  public setEvent(date: string, name: string, on: boolean): boolean {
    if (on) this.events[date] = name; else delete this.events[date];
    this.add('行事の日', { Title: name || date, EventDate: date, EventName: name, On: on });
    return true;
  }
  // その日の 作れる数（いつもの数〔メニュー〕の上に、その日だけの数を 重ねる・カード237。前は その日の行が あれば その行だけ）
  public getLimits(date: string): Record<string, number | null> {
    const out: Record<string, number | null> = {};
    for (const m of this.menu) if (m.dailyLimit !== undefined) out[m.id] = m.dailyLimit;
    return this.limits[date] ? { ...out, ...this.limits[date] } : out;
  }
  // その日だけの数（その日の 行に 書いてある 品だけ・カード237）
  public getDayLimits(date: string): Record<string, number | null> { return { ...(this.limits[date] || {}) }; }
  // まとめの上限（カード307）：はじめの値 ＜ いつもの数 ＜ この日だけ の順に 重ねる。{ key, ids, limit（null＝上限なし）, usual（いつもの数）}
  public getGroupLimits(date: string): { key: string; ids: string[]; limit: number | null; usual: number | null }[] {
    const pickG = (o: Record<string, number | null>): Record<string, number | null> => { const r: Record<string, number | null> = {}; for (const k of Object.keys(o || {})) if (k.indexOf(GROUP_PREFIX) === 0) r[k] = o[k]; return r; };
    const usual: Record<string, number | null> = { ...DEFAULT_GROUP_LIMITS, ...pickG(this.usual) };
    const day = pickG(this.limits[date] || {});
    const val = (v: number | null | undefined): number | null => (v === null || v === undefined || (v as unknown) === '' ? null : num(v));
    return Object.keys({ ...usual, ...day }).map((key) => ({ key, ids: key.slice(GROUP_PREFIX.length).split(',').filter(Boolean), limit: key in day ? val(day[key]) : val(usual[key]), usual: val(usual[key]) }));
  }
  // いつもの数（カード237）
  private usual: Record<string, number | null> = {};
  private menuBaseLimit: Record<string, number | undefined> = {};
  private applyUsual(): void {
    for (const m of this.menu) {
      const u = Object.prototype.hasOwnProperty.call(this.usual, m.id) ? this.usual[m.id] : undefined;
      m.dailyLimit = u === undefined ? this.menuBaseLimit[m.id] : u === null ? undefined : num(u);
    }
  }
  public getUsualLimits(): Record<string, number | null> { return { ...this.usual }; }
  public setUsualLimits(limits: Record<string, number | null>): boolean {
    this.usual = { ...limits };
    this.applyUsual();
    this.add('いつもの数', { Title: 'いつもの数', LimitsJson: JSON.stringify(limits) });
    return true;
  }
  public addLimits(date: string, limits: Record<string, number | null>): boolean {
    this.limits[date] = { ...limits };
    this.add('上限', { Title: date, LimitDate: date, LimitsJson: JSON.stringify(limits) });
    return true;
  }
  public getStops(date: string): Record<string, boolean> {
    const s = this.stops[date] || {};
    const out: Record<string, boolean> = {};
    for (const k of Object.keys(s)) if (s[k]) out[k] = true;
    return out;
  }
  public setStop(date: string, item: string, stopped: boolean): boolean {
    (this.stops[date] = this.stops[date] || {})[item] = stopped;
    this.stopRows.push({ date, item, stopped, at: new Date().toISOString() });
    this.add('売り切れ', { Title: item, StopDate: date, ItemId: item, Stopped: stopped });
    return true;
  }
  public getClosed(date: string): boolean { return !!this.closed[date]; }
  public setClosed(date: string, closed: boolean, by?: string): boolean {
    this.closed[date] = closed;
    this.closedRows.push({ date, closed, at: new Date().toISOString() });
    this.add('止めた日', { Title: date, ClosedDate: date, Closed: closed, By: by || '' });
    return true;
  }
  // ================= 🧪 練習モード（カード351）=================
  // オン／オフ・ぜんぶ消す は 事務室の画面だけが 押す（「止めた日」の リストは 生徒が 書けない）
  // カード370：日付が かわったら 自動で オフ（オンに した 日の うちだけ オン・次の日の 本当の 注文が 練習に ならない）
  public getPractice(): boolean { return this.practiceAt(new Date().toISOString()); }
  public setPractice(on: boolean, by?: string): boolean { return this.setClosed(PRACTICE_DAY, on, by); }
  // カード363：「🧪 練習の注文を ぜんぶ消す」＝ その日の 練習中に 入った 注文を 取り消しに する（状態の行を 足すだけ・ふつうの 取り消しと 同じ）
  public clearPractice(_by?: string, date?: string): boolean {
    const d = date || dayKey(new Date());
    let ok = true;
    // カード370：取り消しの「だれが」は「🧪 練習を消す」（生徒への 取り消しの 知らせ・キャンセル表・確定の 帯に 本当の 取り消しとして 出さない）
    for (const o of this.getPracticeOrders(d)) if (o.status !== STATUS.canceled) ok = this.addStatus(o.id, STATUS.canceled, { by: PRACTICE_CLEAR_BY }) && ok;
    return ok;
  }
  // その時刻（ISO）に 練習モードが オンだったか（その時刻までに 足した いちばん新しい 行・カード363）
  public practiceAt(iso: string | undefined): boolean {
    if (!iso) return false;
    let on = false;
    let onAt = '';
    for (const r of this.closedRows.slice().sort((a, b) => a.at.localeCompare(b.at))) if (r.date === PRACTICE_DAY && r.at && r.at <= iso) { on = r.closed; onAt = r.at; }
    return on && jst(onAt).day === jst(iso).day; // カード370：オンに した 日の うちだけ
  }
  // その日の 練習中に 入った 注文（ふつうの 注文と 同じ もの・古い順）。事務室の 練習の箱に 🧪 付きで 出す（本物の 一覧・数にも 入っている）
  // カード370：練習中に 入った 注文か（引換券の 🧪・キャンセル表・確定の 帯で 使う）
  public isPracticeOrder(o: IOrder | undefined): boolean { return !!o && this.practiceAt(o.orderedAt); }
  public getPracticeOrders(date: string): IOrder[] {
    return this.built().filter((o) => o.date === date && this.practiceAt(o.orderedAt)).map((o) => ({ ...o, practice: true }));
  }
  // その日の品ごとの のこり（上限 − 注文。上限の無い品は 入れない）
  public getLeftovers(date: string): Record<string, number> {
    const lim = this.getLimits(date);
    const used: Record<string, number> = {};
    for (const o of this.getOrdersByDate(date)) {
      if (o.status === STATUS.canceled) continue;
      for (const l of o.items) used[l.id] = (used[l.id] || 0) + l.qty;
    }
    const out: Record<string, number> = {};
    for (const k of Object.keys(lim)) { const v = lim[k]; if (v !== null && v !== undefined) out[k] = Math.max(0, v - (used[k] || 0)); }
    return out;
  }

  // ================= このブラウザだけ（カート・設定）=================
  public getCart(): Record<string, number> {
    try { return JSON.parse(store().getItem('bento-cart') || '{}') as Record<string, number>; } catch { return {}; }
  }
  public saveCart(cart: Record<string, number>): boolean {
    try { store().setItem('bento-cart', JSON.stringify(cart)); return true; } catch { return false; }
  }
  public getSetting(name: string): string {
    try { return str((JSON.parse(store().getItem('bento-settings') || '{}') as Record<string, string>)[name]); } catch { return ''; }
  }
  public setSetting(name: string, value: string): boolean {
    try {
      const s = JSON.parse(store().getItem('bento-settings') || '{}') as Record<string, string>;
      s[name] = value;
      store().setItem('bento-settings', JSON.stringify(s));
      return true;
    } catch { return false; }
  }

  // ================= 声・感想 =================
  public maskText(text: string): string {
    let t = str(text);
    for (const w of MASK_WORDS) t = t.split(w).join('〇'.repeat(w.length));
    return t;
  }
  // ================= おいしそう ♡（カード233）=================
  // 1行＝だれか（作成者）が 品に ♡ を 押した／もどした。人ごと・品ごとに いちばん新しい行が 今の ♡（足すだけ・消さない）
  // 画面には 品ごとの 数と 自分が押したか だけを わたす（だれが押したかは わたさない）
  private likeRows: { item: string; on: boolean; author: number; at: string }[] = [];
  private likeState(): Record<string, Record<string, boolean>> {
    const st: Record<string, Record<string, boolean>> = {}; // 品 → 人 → ♥
    for (const r of this.likeRows.slice().sort((a, b) => a.at.localeCompare(b.at))) {
      if (!r.item || !r.author) continue;
      (st[r.item] = st[r.item] || {})[String(r.author)] = r.on;
    }
    return st;
  }
  public getLikes(): Record<string, number> {
    const out: Record<string, number> = {};
    const st = this.likeState();
    for (const item of Object.keys(st)) out[item] = Object.keys(st[item]).filter((k) => st[item][k]).length;
    return out;
  }
  public isLiked(item: string): boolean {
    const st = this.likeState();
    return !!this.myId && !!(st[item] && st[item][String(this.myId)]);
  }
  // 押す（♡ → ♥）／もどす（♥ → ♡）。新しい ♥ の 状態を 返す。自分の ID が 分からないときは 押せない（null）
  public toggleLike(item: string): boolean | null {
    if (!this.myId || !item) return null;
    const on = !this.isLiked(item);
    this.likeRows.push({ item, on, author: this.myId, at: new Date().toISOString() });
    this.add('おいしそう', { Title: item, ItemId: item, On: on });
    return on;
  }

  public getVoices(): { text: string; kind?: string; at?: string }[] { return this.voices.slice(); }
  public addVoices(newVoices: { text: string; kind?: string } | { text: string; kind?: string }[]): boolean {
    for (const v of Array.isArray(newVoices) ? newVoices : [newVoices]) {
      const row = { text: this.maskText(v.text), kind: v.kind, at: new Date().toISOString() };
      this.voices.push(row);
      this.add('声', { Title: row.text.slice(0, 250), Body: row.text, Kind: v.kind || '' });
    }
    return true;
  }
  private myReviews(): Record<string, string> {
    try { return JSON.parse(store().getItem('bento-my-reviews') || '{}') as Record<string, string>; } catch { return {}; }
  }
  public getReviews(): IReview[] {
    const replaced = new Set(this.reviews.map((r) => r.replaces).filter(Boolean));
    return this.reviews.filter((r) => !replaced.has(r.rid));
  }
  public getReviewOf(date: string, item: string): IReview | null {
    const rid = this.myReviews()[date + '|' + item];
    return rid ? this.getReviews().find((r) => r.rid === rid) || null : null;
  }
  public addReview(review: { item: string; itemName?: string; date: string; stars: number; tags?: string[]; text?: string }): boolean {
    const mine = this.myReviews();
    const key = review.date + '|' + review.item;
    const row: IReview = { ...review, rid: 'r-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8), text: review.text ? this.maskText(review.text) : undefined, replaces: mine[key], at: new Date().toISOString() };
    this.reviews.push(row);
    mine[key] = row.rid;
    try { store().setItem('bento-my-reviews', JSON.stringify(mine)); } catch { /* そのまま */ }
    this.add('感想', { Title: row.itemName || row.item, Rid: row.rid, ItemId: row.item, ItemName: row.itemName || '', EatDate: row.date, Stars: row.stars, TagsJson: JSON.stringify(row.tags || []), Body: row.text || '', Replaces: row.replaces || '' });
    return true;
  }

  // ================= 来なかった・止まっている人 =================
  public getNoShowOn(): boolean { return !!this.closed[NOSHOW_ON]; }
  public setNoShowOn(on: boolean, by?: string): boolean { return this.setClosed(NOSHOW_ON, on, by); }
  public markNoShows(): number {
    if (!this.getNoShowOn()) return 0; // 🚫 数えが オフの あいだは つけない（カード368）
    const now = new Date();
    const today = dayKey(now);
    const [h, m] = PICKUP_DEADLINE.split(':').map(Number);
    const past = now.getHours() * 60 + now.getMinutes() >= h * 60 + m;
    let n = 0;
    for (const o of this.built()) {
      if (o.status !== STATUS.unpaid && o.status !== STATUS.paid) continue;
      if (o.buyer === 'staff') continue; // 先生の分は数えない（カード140）
      if (o.date < dayKey(new Date(now.getTime() - NOSHOW_DAYS * 24 * 60 * 60 * 1000))) continue; // この30日の分だけ（カード223：生徒は 30日より前の 状態を 読まない）
      if (o.date < today || (o.date === today && past)) { this.addStatus(o.id, STATUS.noshow, { auto: true }); n += 1; }
    }
    return n;
  }
  public getNoShowPeople(): { person: string; dates: string[]; count: number }[] {
    if (!this.getNoShowOn()) return []; // 🚫 数えが オフの あいだは だれも 止めない（カード368）
    const now = new Date();
    const from = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (NOSHOW_DAYS - 1)));
    const released: Record<string, string> = {};
    for (const r of this.releases) released[this.personKey(r.person)] = str(r.at);
    const by: Record<string, string[]> = {};
    const shown: Record<string, string> = {};
    for (const o of this.built()) {
      if (o.status !== STATUS.noshow || !o.person || o.date < from || o.buyer === 'staff') continue;
      const key = this.personKey(o.person);
      if (released[key] && o.date <= dayKey(new Date(released[key]))) continue;
      if ((by[key] || []).indexOf(o.date) < 0) (by[key] = by[key] || []).push(o.date); // カード387：回数は「日」で 数える（同じ日の 2つの 注文は 1回）
      if (!shown[key] || o.person.length > shown[key].length) shown[key] = o.person;
    }
    return Object.keys(by).filter((k) => by[k].length >= NOSHOW_LIMIT).map((k) => ({ person: shown[k], dates: by[k].sort(), count: by[k].length }));
  }
  public isPersonStopped(person: string): boolean {
    return !!person && this.getNoShowPeople().some((p) => this.personKey(p.person) === this.personKey(person));
  }
  public releasePerson(person: string, by?: string): boolean {
    this.releases.push({ kind: 'release', person, by, at: new Date().toISOString() });
    this.add('来なかったの解除', { Title: person, Person: this.personKey(person), By: by || '' });
    return true;
  }
  public getNoShowLog(): { at: string; by: string; what: string; person: string; date: string }[] {
    const ords: Record<string, IOrder> = {};
    for (const o of this.built()) ords[o.id] = o;
    const log = [];
    for (const s of this.statusRows) if (s.fix && ords[s.orderId]) log.push({ at: str(s.at), by: str(s.by), what: '「来なかった」を直した', person: ords[s.orderId].person || '（名前なし）', date: ords[s.orderId].date });
    for (const r of this.releases) log.push({ at: str(r.at), by: str(r.by), what: '注文の停止を解除した', person: r.person, date: '' });
    return log.sort((a, b) => b.at.localeCompare(a.at));
  }

  // ================= ポイント =================
  public getPoints(person: string): number {
    if (!person) return 0;
    return this.getPointsMap()[this.personKey(person)] || 0;
  }
  // みんなの ポイントを 1回で 数える（カード211・弁当屋さんの 受け取りのタイルが 1枚ごとに getPoints を呼ぶと、
  // そのたびに built()〔注文の一覧と 控えの番号〕を 作りなおして 重かった）。形：{ personKey: ポイント }。数え方は getPoints と同じ
  // カード224：まとめの行が ある月のうち、読んだ月より前の月（生徒の画面では 今月より前の月）は まとめの行で 数える（注文は 3か月分しか 読まない・生徒は 状態を 30日分しか 読まない）
  public getPointsMap(): Record<string, number> {
    if (!this.getPointsOn()) return {}; // 🎟 ポイントが オフの あいだ（カード357）：だれも 0（交換・特典も できない）。行は 消さないので オンで もどる
    const map = this.earnedPoints((m) => !this.sumUsed(m));
    for (const m of Object.keys(this.pointSums)) {
      if (!this.sumUsed(m)) continue;
      const v = this.pointSums[m] || {};
      for (const k of Object.keys(v)) map[k] = (map[k] || 0) + Math.max(0, num(v[k]));
    }
    for (const u of this.trustedUses()) { const k = this.personKey(u.person); map[k] = (map[k] || 0) - num(u.points); } // カード293：生徒が 自分で 足した行は 数えない
    for (const k of Object.keys(map)) map[k] = Math.max(0, map[k]);
    return map;
  }
  // 受け取り済で たまった ポイント（使った分を 引く前）。inMonth：数える月（注文の日の 月）
  private earnedPoints(inMonth: (month: string) => boolean): Record<string, number> {
    const map: Record<string, number> = {};
    for (const o of this.built()) {
      if (!o.person || o.status !== STATUS.received || num(o.totalPrice) < POINT_MIN_YEN || !inMonth(str(o.date).slice(0, 7))) continue;
      if (this.pointsOffOn(o.date)) continue; // カード357：ポイントが オフだった 日の 注文では たまらない
      const k = this.personKey(o.person);
      map[k] = (map[k] || 0) + 1;
    }
    return map;
  }
  // ================= 🎟 ポイントの オン／オフ（カード357）=================
  // 「止めた日」の リストに ClosedDate＝points-off の 行（Closed はい＝オフ・足すだけ。事務室が 書く・はじめは オン）
  public getPointsOn(): boolean { return !this.closed[POINTS_OFF]; }
  public setPointsOn(on: boolean, by?: string): boolean { return this.setClosed(POINTS_OFF, !on, by); }
  // 🏷 食札に 名前を 出すか（カード360・事務室が 切りかえる・はじめは 出さない）
  public getLabelNames(): boolean { return !!this.closed[LABEL_NAMES]; }
  public setLabelNames(on: boolean, by?: string): boolean { return this.setClosed(LABEL_NAMES, on, by); }
  // その日（お弁当の日）に ポイントが オフだったか：その日の 終わりまでに 足した いちばん新しい 行で 決める
  private pointsOffOn(date: string): boolean {
    let off = false;
    for (const r of this.closedRows.slice().sort((a, b) => a.at.localeCompare(b.at))) {
      if (r.date === POINTS_OFF && r.at && jst(r.at).day <= date) off = r.closed;
    }
    return off;
  }
  // ポイントのまとめ（カード224・Codex 9）
  private pointSums: Record<string, Record<string, number>> = {};
  private sumUsed(month: string): boolean {
    if (!this.pointSums[month]) return false;
    if (this.loadedMonths.length > 0 && month < this.loadedMonths[0]) return true;
    return this.studentView && month < dayKey(new Date()).slice(0, 7);
  }
  // 持ち主の画面（ぜんぶの注文を 読む）が、読んだ月のうち 今月より前の月の ポイントを まとめて 足す（前の まとめと 同じなら 足さない）。
  // 来月 その月が 読む はんいから 外れても、この行で 数えられる
  private recordPointSums(): void {
    if (!this.readsAllOrders) return;
    const now = dayKey(new Date()).slice(0, 7);
    const sorted = (v: Record<string, number>): string => JSON.stringify(Object.keys(v).sort().map((k) => [k, v[k]]));
    for (const m of this.loadedMonths) {
      if (m >= now) continue;
      const sum = this.earnedPoints((x) => x === m);
      const before = this.pointSums[m];
      if (before ? sorted(before) === sorted(sum) : Object.keys(sum).length === 0) continue;
      this.pointSums[m] = sum;
      this.add('ポイントのまとめ', { Title: m, SumMonth: m, PointsJson: JSON.stringify(sum) });
    }
  }
  public getPointUses(): IPointUse[] { return this.trustedUses(); }

  // ================= 📣 報告（カード291・11/24 先生「生徒や利用者が バグなどを報告できる仕組みを。画面写真＋ひとこと」）=================
  // 「報告」の リストに 足すだけ（生徒が足す・自分の分だけ 読める）。写真は 小さい JPEG の data URL（60000字まで・Note の列）
  public addReport(r: { kind: string; text: string; photo?: string; version?: string; screen?: string; device?: string }): boolean {
    const photo = str(r.photo).length <= 60000 ? str(r.photo) : '';
    return this.add('報告', { Title: str(r.kind).slice(0, 50) || '報告', Kind: str(r.kind), Body: str(r.text).slice(0, 200), Photo: photo, Version: str(r.version), Screen: str(r.screen), Device: str(r.device).slice(0, 200) });
  }
  public async readReports(): Promise<{ kind: string; text: string; photo: string; version: string; screen: string; device: string; at: string; author: string }[]> {
    const rows = await this.items('報告', ['Kind', 'Body', 'Photo', 'Version', 'Screen', 'Device'], undefined, true);
    return rows.map((r) => ({ kind: str(r.Kind), text: str(r.Body), photo: str(r.Photo), version: str(r.Version), screen: str(r.Screen), device: str(r.Device), at: str(r.Created), author: str(((r.Author as { Title?: unknown } | undefined) || {}).Title) }))
      .sort((a, b) => b.at.localeCompare(a.at));
  }
  public usePoints(person: string, by?: string): boolean {
    if (!person || this.getPoints(person) < POINT_USE) return false;
    if (this.isStaffSide(this.myId || undefined) === false) return false; // 生徒は 自分で ポイントを へらせない（カード293 ⑥）
    this.pointUses.push({ person, points: POINT_USE, by, at: new Date().toISOString() });
    this.add('ポイント使用', { Title: person, Person: this.personKey(person), Points: POINT_USE, By: by || '' });
    return true;
  }

  // ================= 🎁 ポイントの交換（カード293・11/24 先生「生徒が押せるのは 交換する だけ。弁当屋さんか事務室が 承認したら 使える」）=================
  // ・生徒：requestSwap() で「ポイント交換」に 頼みを 1行 足す（足すだけ・20ポイント以上・承認待ちが 無いときだけ）。生徒の画面は「⏳ 承認待ち」
  // ・弁当屋さん・事務室・持ち主：approveSwap(id) で「ポイント使用」に 20 の行（RequestId つき）を足す → その人の ポイントが 20 へる
  //                              cancelSwap(id) で「ポイント使用」に 0 の行（Kind 取り消し）を足す → 頼みは 取り消し（ポイントは そのまま）
  // ・ポイント使用 の行は、事務室・弁当屋さん・持ち主が 足した行だけ 数える（生徒が 自分で 足した行は 効かない・信じない所）
  private trustedUses(): IPointUse[] {
    return this.pointUses.filter((u) => this.isStaffSide(u.authorId) !== false);
  }
  private readPointUseRows(): Promise<Record<string, unknown>[]> {
    // RequestId・Kind の列は 持ち主が この版を 一度 開くまで 無い（無い列を 読むと 400）→ 前の列だけで 読みなおす（使った分を 落とさない）
    return this.optional('ポイント使用', this.items('ポイント使用', ['Person', 'Points', 'By', 'RequestId', 'Kind'], undefined, true).catch((e: unknown) => {
      if (e instanceof Error && /：400$/.test(e.message)) return this.items('ポイント使用', ['Person', 'Points', 'By'], undefined, true);
      throw e;
    }));
  }
  private pointUseFromItem(r: Record<string, unknown>): IPointUse {
    const a = (r.Author as { Id?: unknown } | undefined) || {};
    return { person: str(r.Person), points: num(r.Points), by: str(r.By), at: str(r.Created), requestId: str(r.RequestId) || undefined, kind: str(r.Kind) || undefined, authorId: num(a.Id) || undefined };
  }
  private swapsFromItems(rows: Record<string, unknown>[]): ISwapRequest[] {
    const seen: Record<string, boolean> = {};
    const out: ISwapRequest[] = [];
    for (const r of rows) {
      const id = str(r.ReqId);
      if (!id || seen[id]) continue; // 送りなおしで 2行 入っても 1つ
      seen[id] = true;
      out.push({ id, person: str(r.Person), code: str(r.Code), at: str(r.Created), authorId: num(((r.Author as { Id?: unknown } | undefined) || {}).Id) || undefined });
    }
    return out;
  }
  private async readSwaps(): Promise<void> {
    const [pts, swaps] = await Promise.all([this.readPointUseRows(), this.optional('ポイント交換', this.items('ポイント交換', ['ReqId', 'Person', 'Code'], undefined, true))]);
    // まだ送れていない 自分の行（送る箱）は のこす
    const sentUse = (u: IPointUse): boolean => !!u.at && pts.some((r) => str(r.Person) === this.personKey(u.person) && str(r.RequestId) === str(u.requestId) && num(r.Points) === u.points);
    const keepUses = this.pointUses.filter((u) => !u.authorId && !sentUse(u) && Date.now() - Date.parse(str(u.at)) < 5 * 60 * 1000);
    this.pointUses = pts.map((r) => this.pointUseFromItem(r)).concat(keepUses);
    const read = this.swapsFromItems(swaps);
    const keepSwaps = this.swapRows.filter((x) => !x.authorId && !read.some((y) => y.id === x.id));
    this.swapRows = read.concat(keepSwaps);
  }
  public getSwapRequests(person?: string): ISwapView[] {
    const key = person ? this.personKey(person) : '';
    const uses = this.trustedUses();
    return this.swapRows
      .filter((x) => !key || this.personKey(x.person) === key)
      .map((x) => {
        const done = uses.filter((u) => u.requestId === x.id).sort((a, b) => str(a.at).localeCompare(str(b.at)))[0];
        const state = !done ? SWAP_STATE.waiting : done.kind === SWAP_STATE.canceled ? SWAP_STATE.canceled : SWAP_STATE.approved;
        return { ...x, state, by: done ? str(done.by) : '', doneAt: done ? str(done.at) : '' };
      })
      .sort((a, b) => str(a.at).localeCompare(str(b.at)));
  }
  // 🎁 200円引きを どの 注文に 引くか（カード314・data.js と 同じ）：承認された 1回 ＝ 200円引き 1回。承認した 日から あとの その人の 注文
  //   （取り消し・先生の分 を のぞく）の いちばん はやい 1つに 引く。{ 注文の id: 円 }（注文の 金額まで）
  public getPointDiscounts(): Record<string, number> {
    const out: Record<string, number> = {};
    const approved = this.getSwapRequests().filter((x) => x.state === SWAP_STATE.approved && x.doneAt).sort((a, b) => str(a.doneAt).localeCompare(str(b.doneAt)));
    for (const s of approved) {
      const day = dayKey(new Date(s.doneAt));
      const cand = this.getOrdersByPerson(s.person).filter((o) => o.status !== STATUS.canceled && o.buyer !== 'staff' && o.date >= day && !(o.id in out))
        .sort((a, b) => a.date.localeCompare(b.date) || num(a.no) - num(b.no));
      if (cand[0]) out[cand[0].id] = Math.min(POINT_DISCOUNT_YEN, num(cand[0].totalPrice));
    }
    return out;
  }
  public requestSwap(): ISwapView | null {
    const person = this.getUser();
    if (!person || this.getPoints(person) < POINT_USE) return null;
    if (this.getSwapRequests(person).some((x) => x.state === SWAP_STATE.waiting)) return null; // 承認待ちは 1つまで
    const id = 's-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
    const code = swapCode();
    const row: ISwapRequest = { id, person, code, at: new Date().toISOString() };
    if (!this.add('ポイント交換', { Title: person, ReqId: id, Person: this.personKey(person), Code: code })) return null;
    this.swapRows.push(row);
    this.changed();
    return { ...row, state: SWAP_STATE.waiting, by: '', doneAt: '' };
  }
  private decideSwap(id: string, approve: boolean, by?: string): boolean {
    if (this.isStaffSide(this.myId || undefined) === false) return false; // 生徒は 承認・取り消し できない（カード293 ⑥）
    const req = this.getSwapRequests().find((x) => x.id === id);
    if (!req || req.state !== SWAP_STATE.waiting) return false;
    if (approve && this.getPoints(req.person) < POINT_USE) return false;
    const who = by || this.by;
    const points = approve ? POINT_USE : 0;
    const kind = approve ? SWAP_STATE.approved : SWAP_STATE.canceled;
    this.pointUses.push({ person: req.person, points, by: who, at: new Date().toISOString(), requestId: id, kind });
    this.add('ポイント使用', { Title: req.person, Person: this.personKey(req.person), Points: points, By: who || '', RequestId: id, Kind: kind });
    this.changed();
    return true;
  }
  public approveSwap(id: string, by?: string): boolean { return this.decideSwap(id, true, by); }
  public cancelSwap(id: string, by?: string): boolean { return this.decideSwap(id, false, by); }

  // ================= 請求・卒業・書き出し =================
  public getBills(): IBill[] { return this.bills.slice(); }
  public addBill(bill: IBill): boolean {
    this.bills.push({ ...bill, at: new Date().toISOString() });
    this.add('請求済', { Title: bill.person, Person: bill.person, BillMonth: bill.month, BillCount: bill.count, Total: bill.total });
    return true;
  }
  private isOfGrade(o: IOrder, grade: string): boolean {
    return !!grade && o.buyer !== 'staff' && str(o.personClass || o.person).startsWith(grade);
  }
  public countGraduates(grade: string): { people: number; orders: number; rows: number } {
    const ords = this.built().filter((o) => this.isOfGrade(o, grade));
    const ids = new Set(ords.map((o) => o.id));
    const people = new Set(ords.map((o) => this.personKey(o.person)));
    const rows = ords.length + this.statusRows.filter((s) => ids.has(s.orderId)).length + this.pointUses.filter((u) => people.has(this.personKey(u.person))).length;
    return { people: people.size, orders: ords.length, rows };
  }
  // 卒業した人の記録を消す：SharePoint では アイテムを消すので、事務室の権限（サイトの所有者）が要る。
  // 前提：消す前に 必ず exportRows で書き出す（135番）。ここでは 消す行の一覧を返すだけにし、本当に消すのは 先生と決めてから（docs）
  public deleteGraduates(grade: string, by?: string): number {
    const c = this.countGraduates(grade);
    this.purges.push({ grade, people: c.people, orders: c.orders, rows: c.rows, by, at: new Date().toISOString() });
    this.add('消した記録', { Title: grade, Grade: grade, People: c.people, Orders: c.orders, RowCount: c.rows, By: by || '' });
    return -1; // まだ消さない（前提）
  }
  public getPurges(): IPurge[] { return this.purges.slice(); }
  // who（カード355）："student"／"staff"／"office"＝だれの分だけ（無ければ 全員）。行の who は 注文の buyer（staff＝先生・office＝事務室・ほか＝生徒）。
  // ポイントは その人の 注文から（注文が 無い人は 生徒）。感想は だれが 書いたかを のこさない（56・57番）ので 生徒の分に 入れる（前提）
  public exportRows(opts?: { from?: string; to?: string; kinds?: string[]; grade?: string; who?: string }): Record<string, unknown>[] {
    const o = opts || {};
    const kinds = o.kinds && o.kinds.length ? o.kinds : Object.keys(EXPORT_KINDS);
    const inRange = (d: string): boolean => !!d && (!o.from || d >= o.from) && (!o.to || d <= o.to);
    const ords: Record<string, IOrder> = {};
    for (const x of this.built()) ords[x.id] = x;
    const ok = (x: IOrder | undefined): boolean => !o.grade || (!!x && this.isOfGrade(x, o.grade));
    const whoOf = (x: IOrder | undefined): string => (x && x.buyer === 'staff' ? 'staff' : x && x.buyer === 'office' ? 'office' : 'student');
    const whoOfPerson: Record<string, string> = {};
    for (const k of Object.keys(ords)) if (ords[k].person) whoOfPerson[this.personKey(ords[k].person)] = whoOf(ords[k]);
    const out: Record<string, unknown>[] = [];
    if (kinds.indexOf('order') >= 0) {
      for (const x of Object.keys(ords).map((k) => ords[k])) {
        if (!inRange(x.date) || !ok(x)) continue;
        // カード371（A5）：承認された 200円引きは その 注文の 1行めで 引く（金額は 引いた あと・「ポイント引き」の 列に −200）→ 受付表・食札と 同じ 合計
        const disc = Math.max(0, num(this.getPointDiscounts()[x.id] || 0));
        x.items.forEach((l, i) => out.push({ kind: EXPORT_KINDS.order, date: x.date, no: x.no, person: x.person, item: l.name, size: SIZE_NAMES[str(l.size)] || '', qty: l.qty, yen: l.price * l.qty - (i === 0 ? disc : 0), point: i === 0 && disc ? -disc : '', status: x.status, by: x.enteredBy || '', at: x.orderedAt, who: whoOf(x) }));
      }
    }
    for (const s of this.statusRows) {
      const x = ords[s.orderId];
      const k = s.status === STATUS.noshow || s.fix ? 'noshow' : 'status';
      if (!x || kinds.indexOf(k) < 0 || !inRange(x.date) || !ok(x)) continue;
      out.push({ kind: EXPORT_KINDS[k], date: x.date, no: x.no, person: x.person, status: s.status, by: s.by || '', at: s.at, who: whoOf(x) });
    }
    if (kinds.indexOf('point') >= 0) for (const u of this.pointUses) if (inRange(str(u.at).slice(0, 10))) out.push({ kind: EXPORT_KINDS.point, date: str(u.at).slice(0, 10), person: u.person, status: '特典を使った（' + u.points + 'ポイント）', by: u.by || '', at: u.at, who: whoOfPerson[this.personKey(u.person)] || 'student' });
    if (kinds.indexOf('review') >= 0) for (const r of this.getReviews()) if (inRange(str(r.at).slice(0, 10))) out.push({ kind: EXPORT_KINDS.review, date: str(r.at).slice(0, 10), item: r.itemName || r.item, status: '★' + r.stars + (r.text ? ' ' + r.text : ''), at: r.at, who: 'student' });
    return out.filter((r) => !o.who || r.who === o.who).sort((a, b) => str(a.date).localeCompare(str(b.date)) || str(a.at).localeCompare(str(b.at)));
  }
}

// お弁当注文の部品（カード132）
// 部品の設定「画面」（mode）で、試作の画面を切りかえる：注文する（order）／事務室（office）／弁当屋さん（shop）／食札（label）
// 画面の HTML・CSS・JS は 試作のものを そのまま使い（src/screens）、データの読み書きだけ SharePoint 版（src/data/spData.ts）にする
// サイトの所有者が開いたときは、無いリストを作る（ensureLists）
// 設定「使うサイトのアドレス」（siteUrl）が 入っていれば、そのサイトのリストを使う（Teams の左の列でも 同じリスト・カード193）
import { Version } from '@microsoft/sp-core-library';
import { type IPropertyPaneConfiguration, PropertyPaneDropdown, PropertyPaneTextField } from '@microsoft/sp-property-pane';
import { BaseClientSideWebPart } from '@microsoft/sp-webpart-base';
import { SPPermission } from '@microsoft/sp-page-context';

import { SpData, store, NOSHOW_DAYS, NOSHOW_LIMIT, PICKUP_DEADLINE, POINT_USE, POINT_MIN_YEN } from '../../data/spData';
import { mountScreen, loadScreen, switchModesFor, type ScreenMode } from '../../screens/mountScreen';
import { chooseSite, siteUrlError, sitePermissionLow, hasBit, PERM_MANAGE_LISTS, PERM_MANAGE_WEB } from './site';
import { BUILD_SITE_URL } from './buildSite.generated'; // 作るときに入れた サイト（カード259・この PC だけ・GitHub に 上げない）

// 画面：試作の4つ ＋ 試験（先生用・カード191）
type PartMode = Exclude<ScreenMode, 'bill'> | 'test'; // bill（封筒用の明細）は 設定では えらばない（事務室から 開く・カード253）
export interface IBentoOrderWebPartProps {
  mode: PartMode;
  siteUrl?: string; // 使うサイトのアドレス（空なら 開いたページの サイト）
  // だれが 先生・事務室・弁当屋さんか を決める SharePoint のグループの名前（カード207・空なら 仮の名前）
  groupStaff?: string;
  groupOffice?: string;
  groupShop?: string;
}

const MODE_NAMES: Record<PartMode, string> = { order: '注文する', office: '事務室', shop: '弁当屋さん', label: '食札', test: '試験（先生用）' };

function monthOf(d: Date): string {
  return d.getFullYear() + '-' + (d.getMonth() < 9 ? '0' : '') + (d.getMonth() + 1);
}

export default class BentoOrderWebPart extends BaseClientSideWebPart<IBentoOrderWebPartProps> {
  private data: SpData | undefined;
  private shown = '';
  private site: { url: string; other: boolean; from?: string } = { url: '', other: false };
  private permLow = 0; // 使うサイトでの 権限（ほかのサイトのとき）

  protected async onInit(): Promise<void> {
    // カード251：開く画面の JS を、データの読みこみと 同時に 読みはじめる（待つ時間を 重ねる）
    const mode = this.properties.mode;
    if (mode !== 'test') loadScreen(MODE_NAMES[mode] ? (mode as ScreenMode) : 'order').catch(() => undefined);
    // カード256：前に 読んだ答えが あれば、それで すぐ 画面を出し（onInit を すぐ 終える）、うらで 読みなおす
    if (mode !== 'test' && (await this.quickStart())) {
      this.refreshLater().catch(() => undefined);
      return;
    }
    await this.load();
    this.saveAnswers().catch(() => undefined); // 待たない（B を 待つと 品が出るのが おそくなる・カード265）
  }

  private months(): string[] {
    const now = new Date();
    return [monthOf(new Date(now.getFullYear(), now.getMonth() - 1, 1)), monthOf(now), monthOf(new Date(now.getFullYear(), now.getMonth() + 1, 1))];
  }
  private newData(): SpData {
    const page = this.context.pageContext;
    const d = new SpData(this.context.spHttpClient, this.site.url, { displayName: page.user.displayName, loginName: page.user.loginName });
    // グループの名前（カード207）：設定が 空なら SpData の 仮の名前のまま
    const g = d.groupNames;
    d.groupNames = { staff: (this.properties.groupStaff || '').trim() || g.staff, office: (this.properties.groupOffice || '').trim() || g.office, shop: (this.properties.groupShop || '').trim() || g.shop };
    d.useBatch = true; // はじめの 読みこみを $batch で まとめる（カード263・だめなら 1つずつ）
    return d;
  }

  // ================= 注文の画面は だれでも 生徒の 読み方（カード263）=================
  // 本物の通し（1.7）で 2回目も 品が出るまで 3.2秒・問い合わせ 57回：持ち主（DX ラボ）・事務室・弁当屋さんは ぜんぶの注文を 読むので
  // 「おぼえて すぐ出す」（256番・生徒の画面だけ）が 効いていなかった。注文の画面で 開くときは だれでも 自分の分と 今日の数だけ 読み、
  // 事務室・弁当屋さん・食札・封筒に 切りかえる ときに ぜんぶの注文を 読みなおす（ensureStaffData）
  private memoKey(): string {
    return 'bento-screen:' + (this.site.url || this.context.pageContext.web.absoluteUrl).replace(/\/+$/, '').toLowerCase() + ':' + this.context.pageContext.user.loginName;
  }
  // はじめに 出す（はず）の 画面：切りかえで おぼえた画面、無ければ 部品の設定
  private startGuess(): ScreenMode {
    try {
      const saved = store().getItem(this.memoKey()) as ScreenMode | null;
      if (saved && MODE_NAMES[saved as PartMode]) return saved;
    } catch { /* 設定の画面 */ }
    const m = this.properties.mode;
    return m && m !== 'test' && MODE_NAMES[m] ? (m as ScreenMode) : 'order';
  }
  private setReading(d: SpData): void {
    d.orderView = this.startGuess() === 'order';
    d.readsAllOrders = d.orderView ? false : this.can('lists'); // 持ち主は ぜんぶの注文を 読める（にせの受付を 数えない・カード210）
  }
  // 事務室・弁当屋さんの 画面の前に、ぜんぶの注文を 読む（注文の画面で 開いていたとき だけ）
  private async ensureStaffData(): Promise<void> {
    const d = this.data;
    if (!d || !d.orderView) return;
    d.orderView = false;
    d.readsAllOrders = this.can('lists');
    await d.init(this.months());
  }

  // ================= 前に読んだ答えで すぐ出す（カード256）=================
  // おぼえる所：この ブラウザ・開いた ページの サイト・その人（生徒の画面だけ。spData.answersJson）
  private quickKey(): string {
    const page = this.context.pageContext;
    return 'bento-quick:' + page.web.absoluteUrl.replace(/\/+$/, '').toLowerCase() + ':' + page.user.loginName;
  }
  private async quickStart(): Promise<boolean> {
    let saved: { site?: { url: string; other: boolean; from?: string }; permLow?: number; answers?: string } | null = null;
    try { saved = JSON.parse(store().getItem(this.quickKey()) || 'null'); } catch { return false; }
    if (!saved || !saved.site || !saved.site.url || !saved.answers) return false;
    this.site = saved.site;
    this.permLow = saved.permLow || 0;
    const d = this.newData();
    if (!d.useAnswers(saved.answers)) return false;
    try {
      this.setReading(d); // カード263
      await d.init(this.months()); // おぼえた答えだけで（通信しない）
    } catch {
      return false; // うまく いかなければ ふつうに 読む
    } finally {
      d.stopAnswers();
    }
    if (!d.studentView) return false;
    this.data = d;
    return true;
  }
  // うらで 読みなおす：サイトが かわったら 読みなおして 出しなおす。同じなら 同じ データに 読みなおし、画面の 大事な所が かわったら 出しなおす
  private async refreshLater(): Promise<void> {
    const page = this.context.pageContext;
    const before = this.data ? this.data.fingerprint() : '';
    const site = await chooseSite(this.context.spHttpClient, page.web.absoluteUrl, this.properties.siteUrl, BUILD_SITE_URL);
    const d = this.data;
    if (!d || site.url !== this.site.url) {
      await this.load();
      this.shown = '';
      this.render();
      await this.saveAnswers();
      return;
    }
    try {
      d.recordAnswers(true);
      await d.ensureLists(this.can('lists') && !this.site.other, this.months().slice(1)); // 開いたページと ちがう サイトでは リストを 作らない（カード259）
      await d.init(this.months());
    } catch (e) {
      try { console.warn('【お弁当】読みなおせませんでした（前に 読んだ 画面の まま）', e); } catch { /* そのまま */ }
      return;
    }
    await d.later; // あとで 読む分も（カード265）
    if (d.fingerprint() !== before) {
      this.shown = '';
      this.render();
    }
    await this.saveAnswers();
  }
  private async saveAnswers(): Promise<void> {
    const d = this.data;
    if (!d || this.shown.indexOf('error:') === 0) return;
    await d.later; // あとで 読む分も おぼえる（カード265・次は 通信しないで ぜんぶ出す）
    try {
      const answers = await d.answersJson(1500000); // 1.5MB まで（生徒の 画面だけ）
      if (answers) store().setItem(this.quickKey(), JSON.stringify({ site: this.site, permLow: this.permLow, answers }));
      else store().removeItem(this.quickKey());
    } catch { /* おぼえない（次も ふつうに 読む） */ }
  }

  // 使うサイトを 決めて、リストを 読む
  private async load(): Promise<void> {
    const months = this.months();
    const page = this.context.pageContext;
    // 使うサイト：① 部品の設定 → ② テナントの 保存場所（Teams の左の列など 設定を 開けないとき）→ ③ 開いたページの サイト
    this.site = await chooseSite(this.context.spHttpClient, page.web.absoluteUrl, this.properties.siteUrl, BUILD_SITE_URL);
    this.permLow = this.site.other ? await sitePermissionLow(this.context.spHttpClient, this.site.url) : 0;
    this.data = this.newData();
    try {
      this.setReading(this.data); // 注文の画面は だれでも 生徒の 読み方・ほかは 持ち主なら ぜんぶ（カード210・263）
      this.data.recordAnswers(true); // 読んだ答えを おぼえる（次に すぐ出すため・カード256）
      await this.data.ensureLists(this.can('lists') && !this.site.other, months.slice(1)); // 開いたページと ちがう サイト（ルートで 開いた など）では リストを 作らない（カード259）
      await this.data.init(months);
      // グループが まだ無いとき：持ち主の画面にだけ 知らせる（生徒には 出さない・今までどおり 動く）
      if (this.can('lists') && this.data.missingGroups.length > 0) {
        this.data.groupWarning = '⚠ グループが まだありません（' + this.data.missingGroups.join('・') + '）。先生の分・事務室の代わりの注文は 今までどおりの見分け方です。作り方は docs/グループの作り方.md';
      }
    } catch (e) {
      this.shown = 'error:' + (e instanceof Error ? e.message : String(e)) + (this.site.other ? '・サイト ' + this.site.url : '');
    }
  }

  // 持ち主かどうか：開いたページの サイトなら ページの権限、ほかのサイトなら そのサイトに 聞いた権限
  private can(what: 'lists' | 'web'): boolean {
    if (this.site.other) return hasBit(this.permLow, what === 'lists' ? PERM_MANAGE_LISTS : PERM_MANAGE_WEB);
    const perms = this.context.pageContext.web.permissions;
    return !!perms && perms.hasPermission(what === 'lists' ? SPPermission.manageLists : SPPermission.manageWeb);
  }

  // 設定で サイトを 変えたら 読みなおす（打っている 途中で 何回も 読まないように 少し待つ）
  private reloadTimer: number | undefined;
  protected onPropertyPaneFieldChanged(path: string, oldValue: unknown, newValue: unknown): void {
    if ((path !== 'siteUrl' && path.indexOf('group') !== 0) || oldValue === newValue) return;
    if (this.reloadTimer) window.clearTimeout(this.reloadTimer);
    this.reloadTimer = window.setTimeout(() => {
      this.shown = '';
      this.load().then(() => this.render(), () => this.render());
    }, 800);
  }

  public render(): void {
    const mode: PartMode = MODE_NAMES[this.properties.mode] ? this.properties.mode : 'order';
    if (mode === 'test') {
      // 試験（先生用）：サイトの持ち主だけ 動かせる。部品の spHttpClient を そのまま使う（カード191）
      if (this.shown === mode) return;
      this.shown = mode;
      // 試験の画面（本物の試験の JS が 大きい）は 試験のときだけ 読む（カード251：注文する人の 部品を 小さく）
      import(/* webpackChunkName: 'bento-test' */ '../../test/testScreen').then(
        (t) => t.renderTestScreen(this.domElement.shadowRoot || this.domElement, this.can('web'), this.context.spHttpClient, this.site.url || this.context.pageContext.web.absoluteUrl),
        (e: unknown) => { this.domElement.textContent = '試験の画面を出せませんでした（' + (e instanceof Error ? e.message : String(e)) + '）'; },
      );
      return;
    }
    if (this.shown.indexOf('error:') === 0) {
      this.domElement.textContent = 'データを読めませんでした（' + this.shown.slice(6).replace(/^読めませんでした：/, '') + '）'; // わけ（〇月の リストが ありません など・カード221）
      return;
    }
    if (this.shown === mode || !this.data) return; // 同じ画面を 何回も作りなおさない
    this.shown = mode;
    const data = this.data;
    const fail = (e: unknown): void => { this.domElement.textContent = '画面を出せませんでした（' + (e instanceof Error ? e.message : String(e)) + '）'; };
    // 画面の 切りかえ（カード245）：持ち主・事務室の グループ → 全部、弁当屋さんの グループ → 注文・弁当屋さん・食札。ほかの人には 出さない
    // はじめに 開くのは 部品の設定「画面」。切りかえで えらんだ画面は その人の ブラウザに おぼえて、次から その画面で 開く
    const switchModes = switchModesFor(this.can('lists'), data.amIn('office'), data.amIn('shop'));
    const memoKey = this.memoKey();
    let start: ScreenMode = mode;
    try {
      const saved = store().getItem(memoKey) as ScreenMode | null;
      if (saved && switchModes.indexOf(saved) >= 0) start = saved;
    } catch { /* 設定の画面 */ }
    const onSwitch = (m: ScreenMode): void => { try { store().setItem(memoKey, m); } catch { /* おぼえない */ } };
    // 事務室・弁当屋さんなどに 切りかえる前に ぜんぶの注文を 読む（注文の画面で 開いていたとき・カード263）
    const beforeOpen = (m: ScreenMode): Promise<void> => (m === 'order' ? Promise.resolve() : this.ensureStaffData());
    // 開いた画面の分だけ 読んでから 出す（カード251・ふつうは onInit で もう 読み終わっている）
    Promise.all([loadScreen(start), beforeOpen(start)]).then(([screen]) => {
      if (this.shown !== mode) return; // 待つ間に 設定で 画面を かえた
      try {
        mountScreen(this.domElement, start, data, { NOSHOW_DAYS, NOSHOW_LIMIT, PICKUP_DEADLINE, POINT_USE, POINT_MIN_YEN, IN_PART: true }, screen, { switchModes, onSwitch, beforeOpen }); // IN_PART：本物の部品の中（見本のログインの帯を出さない・カード250）
      } catch (e) {
        fail(e);
      }
      // カード265：グループは 品が出たあとで 読む（B）。読み終わって 切りかえの ボタンが かわったら（事務室・弁当屋さんの人）出しなおす
      if (!data.laterDone) {
        data.later.then(() => {
          if (this.data !== data || this.shown !== mode) return;
          if (switchModesFor(this.can('lists'), data.amIn('office'), data.amIn('shop')).join() === switchModes.join()) return;
          this.shown = '';
          this.render();
        }).catch(() => undefined);
      }
    }, fail);
  }

  protected get dataVersion(): Version {
    return Version.parse('1.0');
  }

  protected getPropertyPaneConfiguration(): IPropertyPaneConfiguration {
    return {
      pages: [
        {
          header: { description: 'お弁当注文（仮）' },
          groups: [
            {
              groupName: '画面',
              groupFields: [
                PropertyPaneDropdown('mode', {
                  label: 'どの画面を出すか',
                  options: (Object.keys(MODE_NAMES) as PartMode[]).map((k) => ({ key: k, text: MODE_NAMES[k] })),
                }),
                PropertyPaneTextField('siteUrl', {
                  label: '使うサイトのアドレス',
                  description: '空なら この ページの サイト。Teams の左の列や ほかのサイトで 使うときは、リストが ある サイトの アドレスを 入れる',
                  placeholder: 'https://〇〇.sharepoint.com/sites/△△',
                  onGetErrorMessage: (v: string) => siteUrlError(v),
                  deferredValidationTime: 500,
                }),
              ],
            },
            {
              groupName: 'だれが 先生・事務室・弁当屋さんか（SharePoint のグループの名前）',
              groupFields: [
                PropertyPaneTextField('groupStaff', { label: '先生のグループ', placeholder: 'お弁当_先生', description: 'このグループの人の注文は 先生の分（月末に請求）' }),
                PropertyPaneTextField('groupOffice', { label: '事務室のグループ', placeholder: 'お弁当_事務室' }),
                PropertyPaneTextField('groupShop', { label: '弁当屋さんのグループ', placeholder: 'お弁当_弁当屋さん' }),
              ],
            },
          ],
        },
      ],
    };
  }
}

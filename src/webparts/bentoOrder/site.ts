// 部品が 読み書きする サイトを 決める（カード193）
// ・部品の設定「使うサイトのアドレス」（siteUrl）が 空なら、今までどおり 開いたページの サイト
// ・入っていれば、そのサイトのリストを使う（Teams の左の列〔個人用アプリ〕・ほかのサイトのページ・チャネルのタブ でも 同じリストを 読む）
// ・持ち主かどうか（リストを作れるか・試験を動かせるか）も、そのサイトで 見る
import { SPHttpClient } from '@microsoft/sp-http';

// 入力を そろえる：前後の空白・最後の「/」・ページのアドレス（/SitePages/… /Lists/… /_layouts/…）・? や # のあと を 取る
export function normalizeSiteUrl(raw: string | undefined): string {
  let s = String(raw || '').trim();
  if (!s) return '';
  s = s.replace(/[?#].*$/, '');
  s = s.replace(/\/(SitePages|Lists|Shared%20Documents|Shared Documents|_layouts|Forms)(\/.*)?$/i, '');
  return s.replace(/\/+$/, '');
}

// 設定の欄の チェック（空は OK。https:// で始まる SharePoint のサイトの形だけ 受けとる）
export function siteUrlError(raw: string | undefined): string {
  const s = normalizeSiteUrl(raw);
  if (!s) return '';
  if (!/^https:\/\/[^/\s]+\.sharepoint\.com(\/(sites|teams)\/[^/\s]+)?$/i.test(s)) {
    return 'https://〇〇.sharepoint.com/sites/△△ の形で 入れてください（空なら この ページの サイト）';
  }
  return '';
}

// 使うサイト：設定が 正しい形なら それ、空・まちがいなら 開いたページの サイト
export function resolveSite(pageWebUrl: string, siteUrl: string | undefined): { url: string; other: boolean } {
  const s = normalizeSiteUrl(siteUrl);
  const page = normalizeSiteUrl(pageWebUrl);
  if (!s || siteUrlError(s)) return { url: page, other: false };
  return { url: s, other: s.toLowerCase() !== page.toLowerCase() };
}

// SharePoint の 権限の 数（High・Low の 2つで 64ビット）。manageLists = Low の 0x800、manageWeb = Low の 0x40000000
export const PERM_MANAGE_LISTS = 0x800;
export const PERM_MANAGE_WEB = 0x40000000;

interface IHttp {
  get(url: string, config: unknown): Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;
}

// そのサイトでの 自分の権限（読めなければ 0 ＝ 持ち主ではない）
export async function sitePermissionLow(http: IHttp, siteUrl: string): Promise<number> {
  try {
    const res = await http.get(siteUrl + '/_api/web/effectiveBasePermissions', SPHttpClient.configurations.v1);
    if (!res.ok) return 0;
    const j = (await res.json()) as { Low?: string | number; value?: { Low?: string | number } };
    const low = j.Low !== undefined ? j.Low : j.value && j.value.Low;
    const n = Number(low);
    return isFinite(n) ? n >>> 0 : 0;
  } catch {
    return 0;
  }
}

// Teams の左の列（個人用アプリ）では 部品の設定を 開けない → テナントの 保存場所（storage entity「BentoOrderSiteUrl」）に
// 先生が 1回 入れておけば、そのアドレスを 使う（コードにも GitHub にも アドレスを 書かないため）
export const SITE_ENTITY = 'BentoOrderSiteUrl';
export async function siteFromTenant(http: IHttp, pageWebUrl: string): Promise<string> {
  try {
    const res = await http.get(normalizeSiteUrl(pageWebUrl) + "/_api/web/GetStorageEntity('" + SITE_ENTITY + "')", SPHttpClient.configurations.v1);
    if (!res.ok) return '';
    const j = (await res.json()) as { Value?: string; value?: string };
    const v = normalizeSiteUrl(j.Value || j.value || '');
    return v && !siteUrlError(v) ? v : '';
  } catch {
    return '';
  }
}

// 使うサイトを 決める：① 部品の設定 → ② テナントの 保存場所（設定が 空のときだけ）→ ③ 作るときに入れた サイト（buildSite・カード259）→ ④ 開いたページの サイト
// カード259（11/23）：テナントの 保存場所に 入れられない（403）ので、Teams の左の列（＝学校の いちばん上の サイト）で 開いても 試しのサイトを 使えるように、
//   作るとき（npm run build）に この PC だけの ファイル（config/site.local.json）から サイトを 部品に 入れる（tools/サイトを入れる.mjs）。ファイルが 無ければ 今までどおり
export async function chooseSite(http: IHttp, pageWebUrl: string, prop: string | undefined, buildSite?: string): Promise<{ url: string; other: boolean; from: '設定' | 'テナント' | '作るとき' | 'ページ' }> {
  const p = resolveSite(pageWebUrl, prop);
  if (p.other || (normalizeSiteUrl(prop) && !siteUrlError(prop))) return { ...p, from: '設定' };
  if (!normalizeSiteUrl(prop)) {
    const t = await siteFromTenant(http, pageWebUrl);
    if (t) return { ...resolveSite(pageWebUrl, t), from: 'テナント' };
    const b = normalizeSiteUrl(buildSite);
    if (b && !siteUrlError(b)) return { ...resolveSite(pageWebUrl, b), from: '作るとき' };
  }
  return { ...p, from: 'ページ' };
}

export function hasBit(low: number, bit: number): boolean {
  return ((low >>> 0) & bit) === bit;
}

// 部品の「試験（先生用）」画面（カード191）：本物の SharePoint の上で 185番の試験を ページを開くだけで 動かす
// ・サイトの持ち主だけ 動かせる（ほかの人には「この画面は先生用です」だけ）
// ・部品の 本物の spHttpClient を そのまま使う（tools/本物の試験.本体.js と同じ中身・src/test/realTest.generated.ts）
// ・使うのは 試験の日だけ。行は 消さない（185番のまま）。前の回の結果は このブラウザに のこして 下に出す
import { SPHttpClient } from '@microsoft/sp-http';
import { REAL_TEST_CODE } from './realTest.generated';

const RESULTS_KEY = 'bento-real-test-results';

interface IRow { たしかめ: string; 答え: string; 本物: string; 結果: string; }
interface IResult {
  run: string; date: string; people: number; ok: boolean; rows: IRow[]; orderSeconds: number; totalSeconds: number; stoppedOnScreen: number;
  network: { requests: number; e429: number; retryAfter: string[]; e5xx: number; other: number };
}

const esc = (s: unknown): string => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));

function savedResults(): IResult[] {
  try { return JSON.parse(localStorage.getItem(RESULTS_KEY) || '[]') as IResult[]; } catch { return []; }
}

function tableHtml(r: IResult): string {
  const net = r.network;
  return '<p style="margin:12px 0 4px;font-weight:bold;">' + (r.ok ? '✅ ぜんぶ ○' : '❌ × があります') + '　' + esc(r.run) + '（' + esc(r.date) + '・' + r.people + '人）</p>' +
    '<p style="margin:0 0 8px;font-size:13px;">注文 ' + r.orderSeconds + '秒・ぜんぶで ' + r.totalSeconds + '秒・通信 ' + net.requests + '回・429（混んでいる）' + net.e429 + '回・500台 ' + net.e5xx + '回・画面で止まった ' + r.stoppedOnScreen + '人</p>' +
    '<table style="border-collapse:collapse;font-size:14px;"><tr>' + ['たしかめ', '答え', '本物', '結果'].map((h) => '<th style="border:1px solid #ccc;padding:4px 8px;background:#f3f3f3;">' + h + '</th>').join('') + '</tr>' +
    r.rows.map((x) => '<tr>' + [x.たしかめ, x.答え, x.本物, x.結果].map((v, i) => '<td style="border:1px solid #ccc;padding:4px 8px;' + (i === 3 ? 'text-align:center;font-weight:bold;color:' + (v === '○' ? '#1a7f37' : '#c62828') + ';' : '') + '">' + esc(v) + '</td>').join('') + '</tr>').join('') +
    '</table>';
}

export function renderTestScreen(host: HTMLElement | ShadowRoot, isOwner: boolean, spHttpClient: SPHttpClient, webUrl: string): void {
  if (!isOwner) {
    host.innerHTML = '<div style="padding:16px;font-size:16px;">🔒 この画面は 先生用です（サイトの持ち主だけが 試験を動かせます）</div>';
    return;
  }
  host.innerHTML =
    '<div style="padding:16px;font-family:sans-serif;max-width:900px;">' +
    '<h2 style="margin:0 0 8px;">🧪 本物の試験（先生用）</h2>' +
    '<p style="margin:0 0 12px;font-size:14px;">試験の日だけに 架空の人の注文を 足して、同時に注文・売り切れ・受け取り済・取り消し を たしかめます。行は 消しません。</p>' +
    '<div style="display:flex;flex-wrap:wrap;gap:12px;align-items:end;margin-bottom:12px;">' +
    field('date', '試験の日', '2026-12-01', 'text') + field('people', '人数', '30', 'number') + field('limitAdd', '上限＝いま＋', '5', 'number') +
    field('receive', '受け取り済', '3', 'number') + field('selfCancel', '自分で取り消す', '2', 'number') +
    '<button id="bento-test-run" type="button" style="min-height:44px;padding:0 20px;font-size:16px;font-weight:bold;color:#fff;background:#0f6cbd;border:none;border-radius:6px;cursor:pointer;">▶ 試験を動かす</button>' +
    '</div>' +
    '<pre id="bento-test-log" style="max-height:160px;overflow:auto;background:#fafafa;border:1px solid #ddd;padding:8px;font-size:12px;white-space:pre-wrap;margin:0;"></pre>' +
    '<div id="bento-test-now"></div>' +
    '<h3 style="margin:20px 0 4px;font-size:15px;">前の回の結果（このブラウザ）</h3><div id="bento-test-past"></div>' +
    '</div>';
  const $ = (id: string): HTMLElement => host.querySelector('#' + id) as HTMLElement;
  const showPast = (): void => {
    const past = savedResults();
    $('bento-test-past').innerHTML = past.length ? past.slice().reverse().map(tableHtml).join('') : '<p style="font-size:14px;color:#666;">まだ ありません</p>';
  };
  showPast();
  const btn = $('bento-test-run') as HTMLButtonElement;
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    btn.textContent = '⏳ 動かしています…';
    const logEl = $('bento-test-log');
    logEl.textContent = '';
    $('bento-test-now').innerHTML = '';
    const val = (k: string): string => ((host.querySelector('#bento-test-' + k) as HTMLInputElement).value || '').trim();
    const w = window as unknown as Record<string, unknown>;
    w.本物の試験CONFIG = { date: val('date'), people: Number(val('people')) || 30, limitAdd: Number(val('limitAdd')) || 5, receive: Number(val('receive')) || 0, selfCancel: Number(val('selfCancel')) || 0 };
    w.本物の試験HTTP = spHttpClient;
    w.本物の試験SPHTTP = { SPHttpClient };
    w.本物の試験WEB = webUrl;
    w.本物の試験LOG = (line: string): void => { logEl.textContent += line + '\n'; logEl.scrollTop = logEl.scrollHeight; };
    try {
      // eslint-disable-next-line no-new-func
      const result = (await new Function('return ' + REAL_TEST_CODE)()) as IResult | undefined;
      if (!result) throw new Error('試験が とちゅうで 止まりました（上の記録を 見てください）');
      $('bento-test-now').innerHTML = tableHtml(result);
      const past = savedResults();
      past.push(result);
      try { localStorage.setItem(RESULTS_KEY, JSON.stringify(past.slice(-20))); } catch { /* のこせない */ }
      showPast();
    } catch (e) {
      $('bento-test-now').innerHTML = '<p style="color:#c62828;font-weight:bold;">⚠ ' + esc(e instanceof Error ? e.message : String(e)) + '</p>';
    } finally {
      btn.disabled = false;
      btn.textContent = '▶ 試験を動かす';
    }
  });
}

function field(key: string, label: string, value: string, type: string): string {
  return '<label style="display:flex;flex-direction:column;font-size:13px;gap:4px;">' + label +
    '<input id="bento-test-' + key + '" type="' + type + '" value="' + value + '" style="min-height:36px;padding:0 8px;font-size:15px;width:' + (type === 'text' ? '130' : '90') + 'px;"></label>';
}

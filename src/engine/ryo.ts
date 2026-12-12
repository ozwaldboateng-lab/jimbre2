// 家の蔵（SPEC_v3 4章・PLAN_v3 第5段）: 金の置き場は一つ。知行・俸禄・商いの儲けはすべて家の蔵（H.gold）へ入れ、払いもすべて家の蔵から。手元と蔵の出し入れはない。
// 大名の画面（領主として治める）の間も、領（Front）の蔵の金は家の蔵そのもの（f.gold を H.gold に結ぶ。bindPurse）。
// 方面軍団長の間だけ、方面の蔵（主家からの預かり金）を別に持つ（PLAN_v3 2-1）。領の窓の費えは方面の蔵から。
import { addIki, hasNa, IKI } from './ikikata';
import { tierOf } from './ladder';
import type { Castle, Front, GameState } from './types';
import { enactRakuichi } from './economy';
import { FORT_NAME, fortBlock, fortCost, fortOf, invest, investBlock, investCost, shindenBlock, shindenCost, startFort, startShinden } from './invest';
import { homenOf } from './career';
import * as RR from './rules';
import { garrisonMax, rand } from './state';
import { opens } from './shikumi';


type KX = { kura?: { gold: number; food: number }; mode?: string; id: string; gold: number; ie?: { kachu: number } };
const X = (s: GameState) => s.hero as unknown as KX;
const manualFront = (s: GameState): Front | undefined => { const H = X(s); return H?.mode === 'ryoshu' ? (s.fronts ?? []).find((f) => f.manual && f.leader === H.id && !f.vacant) : undefined; };
// 方面の預かり金（SPEC_v3 13.3・PLAN_v3 2-1）: 方面軍団長の間、領の窓の費えは方面の蔵（主家からの預かり）。どちらの画面でも同じ蔵を使う。
// 家の蔵とは分け、方面の蔵から家の蔵へは移せない（家の蔵から方面へ足すのはよい）
export const azuFront = (s: GameState): Front | undefined => { const H = X(s) as KX & { career?: { steps: string[] } }; if (!H || !(H.career?.steps ?? []).includes('homen') || tierOf(s) >= 8) return undefined; const f = homenOf(s); return f && !f.vacant ? f : undefined; };
export const ieKura = (s: GameState) => X(s)?.gold ?? 0; // 家の蔵
export const hasKura = (s: GameState) => !!X(s) && opens(s, 'kura') && tierOf(s) >= 4 && tierOf(s) <= 7; // 城主から（知行が家の蔵に多めに入る・兵糧の費えを払う）
// 領の窓の費えの蔵: 方面軍団長なら方面の蔵、ほかは家の蔵
export function kuraGold(s: GameState): number { const f = azuFront(s); return f ? f.gold ?? 0 : X(s)?.gold ?? 0; }
export function addKura(s: GameState, n: number) { const f = azuFront(s); if (f) f.gold = (f.gold ?? 0) + n; else X(s).gold += n; }
// 蔵で払う（足りなければ false）
export function payKura(s: GameState, n: number): boolean { if (kuraGold(s) < n) return false; addKura(s, -n); return true; }
// 領主の画面の領の蔵を、家の蔵に結ぶ（f.gold を読み書きすると H.gold が動く。保存には値が残り、読み込みでまた結ぶ）
export const purseBound = (f: Front) => !!Object.getOwnPropertyDescriptor(f, 'gold')?.get;
export function bindPurse(s: GameState, to?: Front) {
  const H = X(s), f = to ?? (H ? manualFront(s) : undefined);
  if (!f || purseBound(f) || azuFront(s) === f) return;
  delete (f as { gold?: number }).gold; // 保存から読んだ値は家の蔵と同じ（結ぶ前に足すのは kuraToFront だけ）
  Object.defineProperty(f, 'gold', { get: () => X(s)?.gold ?? 0, set: (v: number) => { const H = X(s); if (H) H.gold = v; }, enumerable: true, configurable: true }); // 主人公がいなくなっても（大名になった時など）読めるように
}
// 結んだ領の蔵をすべて解く（方面になって預かり金に替わった・当主になった時。金は家の蔵に残る）
export function unbindAll(s: GameState) { for (const f of s.fronts ?? []) if (purseBound(f)) unbindPurse(f); }
function unbindPurse(f: Front) { if (purseBound(f)) { delete (f as { gold?: number }).gold; f.gold = 0; } }
// 画面を移る時: 武将→領主（領の蔵にあった金を家の蔵に足して結ぶ）・領主→武将（結びを解く）
export function kuraToFront(s: GameState, f: Front) { const H = X(s); if (!H || azuFront(s) === f) return; if (!purseBound(f)) { H.gold += Math.max(0, f.gold ?? 0); f.gold = 0; } (s as GameState & { purseMerged?: boolean }).purseMerged = true; bindPurse(s, f); }
export function kuraFromFront(s: GameState, f: Front) { const H = X(s); if (!H) return; if (azuFront(s) === f) { const C = s.clans[s.generals[H.id].clan ?? '']; if (C) { C.gold += f.gold ?? 0; C.food += f.food ?? 0; } f.gold = 0; f.food = 0; return; } /* 方面の預かり金は主家へ返す */ if (purseBound(f)) unbindPurse(f); else { H.gold += Math.max(0, f.gold ?? 0); f.gold = 0; } }
// 古いセーブ: 領の蔵（H.kura.gold）を家の蔵に足す。兵糧の欄は残す。領主の画面なら領の蔵を結ぶ
export function migrateKura(s: GameState) {
  const H = X(s); if (!H) return;
  if (H.kura?.gold) { H.gold += H.kura.gold; H.kura.gold = 0; }
  const f = manualFront(s);
  if (f && !purseBound(f) && azuFront(s) !== f) { const st = s as GameState & { purseMerged?: boolean }; if (!st.purseMerged) { H.gold += Math.max(0, f.gold ?? 0); f.gold = 0; st.purseMerged = true; } bindPurse(s); }
}

// ───────── 領の窓（DESIGN_direct.md 3.1・3.2）: どこにいても、自分の領の城に内政の指図を出す ─────────
// 指図は旬を使わず、その場で効く（新田・普請は月日がかかる）。城ごとに月の手数: 自分が城主の城3・与力が城主の城2・ほか1、自分の奉行がいれば+1（方面軍団長は縛りなし）

export type Sashi = 'inv-agri' | 'inv-com' | 'shinden' | 'fort' | 'rakuichi' | 'mimawari' | 'shimeru' | 'hidane' | 'chohei' | 'hodokosu' | 'meshi';
export const SASHI_NAME: Record<Sashi, string> = { 'inv-agri': '開発に投じる', 'inv-com': '商業に投じる', shinden: '新田を開く', fort: '普請する', rakuichi: '楽市楽座を布く', hodokosu: '村に施す', meshi: '人を召し抱える', mimawari: '見回り', shimeru: '締める', hidane: '火元を探る', chohei: '兵を集める' };
export const TE = { OWN: 3, YORIKI: 2, NONE: 1, BUGYO: 1, CHOHEI: { cost: 150, add: 300 }, HODOKOSU: 60, MESHI: { cost: 500, shu: 50 } }; // 手数: 自分が城主の城・与力が城主の城・どちらでもない城、奉行がいれば+1
type SX = { ie?: { kura: number; shu: number; kachu: number }; sv?: Record<string, number>; gold: number; sashi?: { turn: number; used: Record<number, number>; once?: Record<number, string[]>; log?: [number, Sashi][] }; town: number; field?: boolean; fuchu?: number; ryo?: number[]; career?: { steps: string[] } };
const SH = (s: GameState) => s.hero as unknown as SX;
// 自分の領の城（城主: 居城・国持ち: 国の城・方面軍団長から: 方面の城も）
export function domainCastles(s: GameState): Castle[] {
  const H = SH(s), me = s.generals[s.hero!.id], ids = new Set<number>([...(H.fuchu !== undefined ? [H.fuchu] : []), ...(H.ryo ?? [])]);
  if (tierOf(s) >= 6) for (const i of homenOf(s)?.castles ?? []) ids.add(i);
  return [...ids].map((i) => s.castles[i]).filter((c) => c && c.owner === me.clan);
}
export const TE_FREE = 99; // 方面軍団長（段6以上で方面を預かる）は手数の縛りがない
const FREE_ONCE: Sashi[] = ['mimawari', 'shimeru', 'hidane'];
export const teFree = (s: GameState) => tierOf(s) >= 6 && tierOf(s) < 8 && (SH(s).career?.steps ?? []).includes('homen');
const govOf = (s: GameState, c: Castle) => (c.governor ? s.generals[c.governor] : undefined);
// 費えの財布: 家の蔵（方面軍団長の間は方面の蔵）
export const purseGold = (s: GameState) => kuraGold(s);
export const purseName = (s: GameState) => (azuFront(s) ? '方面の蔵' : '家の蔵');
export function payPurse(s: GameState, n: number) { addKura(s, -n); }
export const hasBugyo = (s: GameState) => Object.values(s.generals).some((g) => g.bugyo === '@' + s.hero!.id && g.status !== 'dead');
export const teOf = (s: GameState, c: Castle) => { if (teFree(s)) return TE_FREE; const g = govOf(s, c), id = s.hero!.id; return (g?.id === id || c.i === SH(s).fuchu ? TE.OWN : g?.yoriki === id ? TE.YORIKI : TE.NONE) + (hasBugyo(s) ? TE.BUGYO : 0) + (hasNa(s, 'ri') ? IKI.TE : 0); }; // 能吏は城ごとに+1
export const teLeft = (s: GameState, c: Castle) => { const H = SH(s), u = H.sashi?.turn === s.turn ? H.sashi.used[c.i] ?? 0 : 0; return Math.max(0, teOf(s, c) - u); };
// 蔵の金で本体の政を行う（家の金を借りる形。家の金は増えも減りもしない）
export function withKura(s: GameState, cost: number, f: () => boolean): boolean {
  const clan = s.generals[s.hero!.id].clan!, C = s.clans[clan];
  if (purseGold(s) < cost) return false;
  const before = C.gold; C.gold = cost; const ok = f(); C.gold = before;
  if (ok) payPurse(s, cost);
  return ok;
}
export interface SashiView { k: Sashi; label: string; sub: string; block: string | null }
export function sashiView(s: GameState, c: Castle): SashiView[] {
  const clan = s.generals[s.hero!.id].clan!, kura = purseGold(s), pn = purseName(s), te = teLeft(s, c) > 0 ? null : 'この城の今月の手数は尽きた';
  const H0 = SH(s), once = (k: Sashi) => (teFree(s) && FREE_ONCE.includes(k) && H0.sashi?.turn === s.turn && (H0.sashi.once?.[c.i] ?? []).includes(k) ? `この城には今月すでに${SASHI_NAME[k]}を指図した` : null); // 方面軍団長: 手数はないが、費えの要らない指図は城ごとに月一度
  const money = (b: string | null, cost: number) => (b && !b.startsWith('金') ? b : kura < cost ? `${pn}に${cost.toLocaleString('ja-JP')}貫が要る（${pn}${kura}）` : null);
  const top = fortOf(c) >= FORT_NAME.length - 1;
  return [
    { k: 'inv-agri', label: `${SASHI_NAME['inv-agri']}（${investCost(c, 'agri').toLocaleString('ja-JP')}貫）`, sub: `開発+${Math.round(RR.INVEST_STEP * 100)}%（治安で決まる上限まで）`, block: te ?? money(investBlock(s, clan, c, 'agri'), investCost(c, 'agri')) },
    { k: 'inv-com', label: `${SASHI_NAME['inv-com']}（${investCost(c, 'com').toLocaleString('ja-JP')}貫）`, sub: `商業+${Math.round(RR.INVEST_STEP * 100)}%`, block: te ?? money(investBlock(s, clan, c, 'com'), investCost(c, 'com')) },
    { k: 'mimawari', label: SASHI_NAME.mimawari, sub: '治安+3・残り火−2', block: te ?? once('mimawari') },
    { k: 'shimeru', label: SASHI_NAME.shimeru, sub: '治安+8・残り火−5。開発が4%痩せる', block: te ?? once('shimeru') },
    { k: 'hidane', label: SASHI_NAME.hidane, sub: '知略しだいで残り火を減らす', block: te ?? once('hidane') ?? (c.ember && c.ember >= 1 ? null : '残り火はない') },
    { k: 'chohei', label: `${SASHI_NAME.chohei}（${TE.CHOHEI.cost}貫）`, sub: `城兵+${TE.CHOHEI.add}（上限${garrisonMax(c)}）`, block: te ?? (c.garrison >= garrisonMax(c) ? '城兵は満ちている' : kura < TE.CHOHEI.cost ? `${pn}に${TE.CHOHEI.cost}貫が要る` : null) },
    { k: 'shinden', label: `${SASHI_NAME.shinden}（${shindenCost(c).toLocaleString('ja-JP')}貫）`, sub: `${RR.SHINDEN_MONTHS}か月で石高+${(c.baseKoku * RR.SHINDEN_GAIN).toFixed(1)}万石`, block: te ?? money(shindenBlock(s, clan, c), shindenCost(c)) },
    { k: 'fort', label: top ? '普請（天守まで済み）' : `${FORT_NAME[fortOf(c) + 1]}を${SASHI_NAME.fort}（${fortCost(c).toLocaleString('ja-JP')}貫）`, sub: '守りと城兵の上限が上がる', block: top ? 'これ以上は築けない' : te ?? money(fortBlock(s, clan, c), fortCost(c)) },
    { k: 'rakuichi', label: SASHI_NAME.rakuichi, sub: '商業の上限が上がる。座を持つ寺社・商人は反発する', block: c.rakuichi !== undefined ? 'すでに布いている' : tierOf(s) < 5 && !opens(s, 'rakuichiAny') ? '国持ちになってから' : te },
    ...(H0.ie ? [
      { k: 'hodokosu' as Sashi, label: `${SASHI_NAME.hodokosu}（家の蔵${TE.HODOKOSU}石）`, sub: '残り火−4・治安+1・開発を少し戻す', block: te ?? (H0.ie.kura < TE.HODOKOSU ? `家の蔵に${TE.HODOKOSU}石が要る` : null) },
      { k: 'meshi' as Sashi, label: `${SASHI_NAME.meshi}（家の蔵${TE.MESHI.cost}貫）`, sub: `手勢+${TE.MESHI.shu}・家中+1`, block: te ?? (H0.gold < TE.MESHI.cost ? `家の蔵に${TE.MESHI.cost}貫が要る` : null) },
    ] : []),
  ];
}
export function doSashi(s: GameState, ci: number, k: Sashi): { ok: boolean; text: string } {
  const c = s.castles[ci], clan = s.generals[s.hero!.id].clan!;
  if (!domainCastles(s).includes(c)) return { ok: false, text: '自分の領の城ではない' };
  const v = sashiView(s, c).find((x) => x.k === k)!;
  if (v.block) return { ok: false, text: v.block };
  const cl = (n: number) => Math.max(0, Math.min(100, n));
  let ok = true;
  if (k === 'inv-agri' || k === 'inv-com') { const role = k === 'inv-agri' ? 'agri' : 'com'; ok = withKura(s, investCost(c, role), () => invest(s, clan, c, role)); }
  else if (k === 'shinden') ok = withKura(s, shindenCost(c), () => startShinden(s, clan, c));
  else if (k === 'fort') ok = withKura(s, fortCost(c), () => startFort(s, clan, c));
  else if (k === 'rakuichi') { const p = s.player; s.player = clan; ok = enactRakuichi(s, c); s.player = p; }
  else if (k === 'mimawari') { c.chian = cl(c.chian + 3); c.ember = cl((c.ember ?? 0) - 2); }
  else if (k === 'shimeru') { c.chian = cl(c.chian + 8); c.ember = cl((c.ember ?? 0) - 5); c.dev = Math.max(0.2, c.dev * 0.96); const sv = (SH(s).sv ??= {}); sv.road_hard = (sv.road_hard ?? 0) + 0.25; }
  else if (k === 'hodokosu') { const H = SH(s); H.ie!.kura -= TE.HODOKOSU; c.ember = cl((c.ember ?? 0) - 4); c.chian = cl(c.chian + 1); c.dev = Math.min(1, c.dev * 1.03); const sv = (H.sv ??= {}); sv.road_son = (sv.road_son ?? 0) + 0.25; }
  else if (k === 'meshi') { const H = SH(s); H.gold -= TE.MESHI.cost; H.ie!.shu += TE.MESHI.shu; H.ie!.kachu = cl(H.ie!.kachu + 1); }
  else if (k === 'hidane') { const gv = govOf(s, c), g = gv && gv.yoriki === s.hero!.id ? gv : s.generals[s.hero!.id]; c.ember = cl((c.ember ?? 0) - Math.round(3 + g.int / 15 + rand(s) * 3)); }
  else if (k === 'chohei') { payPurse(s, TE.CHOHEI.cost); c.garrison = Math.min(garrisonMax(c), c.garrison + TE.CHOHEI.add); }
  if (!ok) return { ok: false, text: 'できなかった' };
  const H = SH(s); if (H.sashi?.turn !== s.turn) H.sashi = { turn: s.turn, used: {} }; H.sashi.used[c.i] = (H.sashi.used[c.i] ?? 0) + 1; if (FREE_ONCE.includes(k)) ((H.sashi.once ??= {})[c.i] ??= []).push(k); (H.sashi.log ??= []).push([c.i, k]); // その月の指図（役目の一覧に「自ら直に」として出す）
  addIki(s, k === 'hodokosu' || k === 'meshi' ? 'jin' : 'ri'); // 生き方の名の数え（施しは仁者、ほかは能吏）
  return { ok: true, text: `${c.name}に${SASHI_NAME[k]}を指図した（治安${Math.round(c.chian)}・開発${Math.round(c.dev * 100)}%・城兵${c.garrison}・${purseName(s)}${purseGold(s)}貫${teFree(s) ? '' : `。この城の手数あと${teLeft(s, c)}`}）。` };
}
// 手数を一つ使う（大名の画面の内政の表から行った時）
export function useTe(s: GameState, ci: number) { const H = SH(s); if (H.sashi?.turn !== s.turn) H.sashi = { turn: s.turn, used: {} }; H.sashi.used[ci] = (H.sashi.used[ci] ?? 0) + 1; }

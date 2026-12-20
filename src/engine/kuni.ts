// 国持ち（段5）の国衆と国の仕置き（SPEC_v3 13.2・PLAN_v3 2-6）
// 国衆: 自分の国（府中と預かる城）の城主のうち、自分の家臣でない者と、降って本領を安堵された家の者（取次で降った家の `kunishu`）。
// 国衆の心服（0〜100）を持つ。低ければ隣国の調略に乗りやすく（rihan.ts の見込みに足す）、その城に一揆の火種（残り火）が積もる。
// 仕置き（領の窓の「国」の欄。費えは領の蔵、1旬）: 検地・城割り・人質・本領安堵・茶会
import { relUp } from './najimi';
import { teaRestore } from './kachu';
import { castleKoku, addLog } from './state';
import { kuraGold, payKura } from './ryo';
import { tierOf } from './ladder';
import * as R from './rules';
import type { Castle, GameState, General } from './types';

export const KUNI = {
  START: 40, START_REL: 4, // はじめの心服 = 40 ＋ 主人公との親しさ÷4
  DRIFT: 1, DRIFT_TO: 45, // 毎月45へ1ずつ寄る
  LOW: 30, EMBER: 2, // 心服30未満の国衆の城は、毎月残り火+2
  RIHAN: 200, // 調略の見込みに (50−心服)÷200（低いほど乗りやすい）
  KENCHI: { cost: 300, koku: 0.04, shin: -8 }, // 検地: 国の城（本領安堵した城を除く）の石高+4%、国衆みな心服−8。年に一度
  WARI: { cost: 200, chian: 10, ember: -10, shin: -25, garrison: 0.5 }, // 城割り: その城の治安+10・残り火−10・城兵半分（構えを壊す）。その国衆の心服−25。一城に一度
  HITO: { shin: 15, rel: -10 }, // 人質: 心服+15・その者との親しさ−10。一人に一度
  ANDO: { shin: 25 }, // 本領安堵: 心服+25。その城は検地で伸びなくなる。一人に一度
  CHA: { cost: 500, shin: 5, rel: 3 }, // 茶会: 国衆みな心服+5・親しさ+3
};
export type KuniAct = 'kenchi' | 'wari' | 'hito' | 'ando' | 'cha';
export const KUNI_NAME: Record<KuniAct, string> = { kenchi: '検地', wari: '城割り', hito: '人質を取る', ando: '本領安堵', cha: '茶会に招く' };
type KG = General & { kshin?: number; kunishu?: boolean; hitojichi?: boolean; ando?: boolean };
type KC = Castle & { wari?: boolean };
type HX = { id: string; fuchu?: number; ryo?: number[]; rel: Record<string, number>; retainers?: string[]; kenchiAt?: number; kuniActAt?: Record<string, number> };
const X = (s: GameState) => s.hero as unknown as HX;
const clamp = (n: number) => Math.max(0, Math.min(100, n));
export const kuniCastles = (s: GameState): Castle[] => { const H = X(s); if (!H) return []; const me = s.generals[H.id]; return [...(H.fuchu !== undefined ? [H.fuchu] : []), ...(H.ryo ?? [])].map((i) => s.castles[i]).filter((c) => c && c.owner === me.clan); };
export const hasKuni = (s: GameState) => !!X(s) && ((s.hero!.career?.steps ?? []) as string[]).includes('kuni') && tierOf(s) >= 5 && tierOf(s) <= 7;
// 国衆: 国の城の城主（主人公と家臣を除く）と、降った家の与力
export function kunishuOf(s: GameState): KG[] {
  const H = X(s); if (!H || !hasKuni(s)) return [];
  const me = s.generals[H.id], out = new Map<string, KG>();
  for (const c of kuniCastles(s)) { const g = c.governor ? s.generals[c.governor] as KG : null; if (g && g.id !== H.id && !(H.retainers ?? []).includes(g.id) && !g.liege && g.clan === me.clan) out.set(g.id, g); }
  for (const g of Object.values(s.generals) as KG[]) if (g.kunishu && g.yoriki === H.id && g.clan === me.clan && g.status !== 'dead') out.set(g.id, g);
  for (const g of out.values()) if (g.kshin === undefined) g.kshin = clamp(Math.round(KUNI.START + (H.rel[g.id] ?? 0) / KUNI.START_REL));
  return [...out.values()];
}
export const kshinOf = (g: General) => (g as KG).kshin ?? KUNI.START;
export const kshinLabel = (n: number) => (n >= 60 ? '心服' : n >= KUNI.LOW ? '従う' : '不服');
// 調略の見込みへの足し（rihan.ts）: 国衆だけ
export const kshinRihan = (g: General) => { const k = (g as KG).kshin; return k === undefined ? 0 : (50 - k) / KUNI.RIHAN; };
const govCastleOf = (s: GameState, g: General) => kuniCastles(s).find((c) => c.governor === g.id) ?? null;

// 仕置きができるか（できなければ理由）。g は国衆への手の相手
export function kuniBlock(s: GameState, k: KuniAct, g?: General | null): string | null {
  if (!hasKuni(s)) return '国持ちになってから';
  const H = X(s), at = H.kuniActAt?.[k];
  if (at === s.turn) return `${KUNI_NAME[k]}は月に一度`;
  const cost = k === 'kenchi' ? KUNI.KENCHI.cost : k === 'wari' ? KUNI.WARI.cost : k === 'cha' ? KUNI.CHA.cost : 0;
  if (cost && kuraGold(s) < cost) return `蔵に${cost}貫が要る`;
  if (k === 'kenchi') { if (H.kenchiAt !== undefined && s.turn - H.kenchiAt < 12) return `検地は年に一度（あと${12 - (s.turn - H.kenchiAt)}か月）`; return null; }
  if (k === 'cha') return kunishuOf(s).length ? null : '国衆がいない';
  const kg = g as KG | null | undefined;
  if (!kg || !kunishuOf(s).some((x) => x.id === kg.id)) return '国衆を選ぶ';
  if (k === 'wari') { const c = govCastleOf(s, kg) as KC | null; if (!c) return '城を持つ国衆だけ'; if (c.wari) return 'もう城割りをした'; if (c.i === H.fuchu) return '府中は割れない'; }
  if (k === 'hito' && kg.hitojichi) return 'もう人質を取っている';
  if (k === 'ando' && kg.ando) return 'もう本領を安堵した';
  return null;
}
export function doKuni(s: GameState, k: KuniAct, g?: General | null): { ok: boolean; text: string } {
  const why = kuniBlock(s, k, g); if (why) return { ok: false, text: why };
  const H = X(s); (H.kuniActAt ??= {})[k] = s.turn;
  const ks = kunishuOf(s), kg = g as KG;
  const bump = (x: KG, n: number) => { x.kshin = clamp(kshinOf(x) + n); };
  if (k === 'kenchi') {
    payKura(s, KUNI.KENCHI.cost); H.kenchiAt = s.turn;
    const cs = kuniCastles(s).filter((c) => !(c.governor && (s.generals[c.governor] as KG).ando));
    const k0 = cs.reduce((t, c) => t + castleKoku(c), 0); for (const c of cs) c.baseKoku = Math.round(c.baseKoku * (1 + KUNI.KENCHI.koku) * 100) / 100; /* 隠し田を改め、石高そのものを上げる */ const k1 = cs.reduce((t, c) => t + castleKoku(c), 0);
    for (const x of ks) bump(x, KUNI.KENCHI.shin);
    addLog(s, `国に検地を入れた（${cs.map((c) => c.name).join('・')}）。`, 'econ', true);
    return { ok: true, text: `検地を入れた。国の石高 ${k0.toFixed(1)}万 → ${k1.toFixed(1)}万石。国衆は面白くない（心服${KUNI.KENCHI.shin}）。` };
  }
  if (k === 'cha') { payKura(s, KUNI.CHA.cost); for (const x of ks) { bump(x, KUNI.CHA.shin); H.rel[x.id] = Math.min(100, (H.rel[x.id] ?? 0) + relUp(s, x.id, KUNI.CHA.rel)); } const back = teaRestore(s, ks.map((x) => x.id)); return { ok: true, text: `国衆${ks.length}人を茶会に招いた（心服+${KUNI.CHA.shin}・親しさ+${KUNI.CHA.rel}・費え${KUNI.CHA.cost}貫）。${back ? `妬んでいた${back}人のわだかまりも解けた。` : ''}` }; }
  if (k === 'wari') {
    const c = govCastleOf(s, kg) as KC; payKura(s, KUNI.WARI.cost); c.wari = true;
    c.chian = Math.min(100, c.chian + KUNI.WARI.chian); c.ember = Math.max(0, (c.ember ?? 0) + KUNI.WARI.ember); c.garrison = Math.floor(c.garrison * KUNI.WARI.garrison); bump(kg, KUNI.WARI.shin);
    return { ok: true, text: `${c.name}の構えを割った（治安+${KUNI.WARI.chian}・残り火${KUNI.WARI.ember}・城兵は半分に）。${kg.name}は恨んでいる（心服${KUNI.WARI.shin}）。` };
  }
  if (k === 'hito') { kg.hitojichi = true; bump(kg, KUNI.HITO.shin); H.rel[kg.id] = Math.max(-100, (H.rel[kg.id] ?? 0) + relUp(s, kg.id, KUNI.HITO.rel)); return { ok: true, text: `${kg.name}から人質を取った（心服+${KUNI.HITO.shin}・背きにくい。親しさ${KUNI.HITO.rel}）。` }; }
  kg.ando = true; bump(kg, KUNI.ANDO.shin);
  return { ok: true, text: `${kg.name}の本領を安堵した（心服+${KUNI.ANDO.shin}。その城は検地で伸びなくなる）。` };
}
// 毎月: 心服は45へ寄る（人質を取っていれば下がらない）。心服30未満の国衆の城には一揆の火種
export function kuniMonth(s: GameState): void {
  for (const g of kunishuOf(s)) {
    const k = kshinOf(g); if (k < KUNI.DRIFT_TO) g.kshin = k + KUNI.DRIFT; else if (k > KUNI.DRIFT_TO && !g.hitojichi) g.kshin = k - KUNI.DRIFT;
    if (kshinOf(g) < KUNI.LOW) { const c = govCastleOf(s, g); if (c) c.ember = Math.min(R.EMBER_MAX, (c.ember ?? 0) + KUNI.EMBER); }
  }
}

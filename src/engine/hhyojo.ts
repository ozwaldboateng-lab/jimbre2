// 方面の評定（第26段）: 方面軍団長が与力（方面の城主・軍勢の大将）を集めて開く。武将の画面から、旬は使わない。
// 1. 方針（攻略・防衛・軍備増強）と攻略目標を決める
// 2. 与力が方針に見合った役目を一つずつ申し出る（才・居場所・心服で選ぶ）。心服の高い者は難しい役目、不服の者は楽な役目か、黙っている
// 3. 申し出を認める・退ける、または与力を指して役目を命じる（方針の外の役目も命じられる）。不服の者に命じると渋ることがある
// 4. 役目は月の終わりに果たされ（自領の役目と同じ決まり myhyojo.ts doYaku。費えは方面の蔵）、首尾は月の報告に。出陣は決めた時に下知になる
// 評定を開かない月は、前の月の役目をそのまま続ける（与力が替わった・城を失ったものは落とす）
import { relUp } from './najimi';
import { homenOf } from './career';
import { frontArmies } from './fronts';
import { allowedClan } from './homenshin';
import { geko, jinCastles, jinPolicy } from './homenjin';
import { hexDist } from './map';
import { doYaku, YAKU_COST, YAKU_NAME, type Purse, type Yaku } from './myhyojo';
import { payPurse, purseGold, withKura } from './ryo';
import * as R from './rules';
import { SHIN, shinOf } from './shinpuku';
import { chance } from './yakume';
import { clanName, garrisonMax, hostile, rand } from './state';
import type { Army, Castle, FrontPolicy, GameState, General } from './types';

export type HKind = Yaku | 'shutsujin';
export const HKIND_NAME: Record<HKind, string> = { ...YAKU_NAME, shutsujin: '出陣' };
export const HHYO = {
  KINDS: { attack: ['shutsujin', 'choryaku', 'chohei'], defend: ['fushin', 'chohei', 'tanren'], build: ['chohei', 'tanren', 'shogyo'] } as Record<FrontPolicy, HKind[]>,
  HARD: ['shutsujin', 'choryaku'] as HKind[], EASY: ['chohei', 'tanren'] as HKind[],
  HARD_BONUS: 15, // 心服の高い者は難しい役目を選びやすい
  SILENT_P: 0.4, // 不服の者が黙っている見込み
  OK_REL: 2, NO_REL: -3, // 申し出を認めた・退けた時の親しさ
  SHIBU_P: 0.5, SHIBU_REL: -2, // 不服の者に申し出と違う役目を命じると、月の終わりに渋る見込み
  BORDER: R.hx(3), // 敵の城がこの近さなら境目の城（普請を申し出る）
};
export type HProp = { who: string; kind: HKind; castle: number; target?: number; st: 'ask' | 'ok' | 'no' };
export type HOrder = { kind: HKind; castle: number; target?: number; forced?: boolean };
type HX = { id: string; rel: Record<string, number>; mode?: string; hhyo?: { turn: number; policy: FrontPolicy; target: string | null; props: HProp[] }; hOrders?: Record<string, HOrder>; hLast?: Record<string, HOrder>; hHeld?: number };
const X = (s: GameState) => s.hero as unknown as HX;
const meClan = (s: GameState) => s.generals[X(s).id]?.clan ?? null;

// 評定を開けるか
export function hhyoBlock(s: GameState): string | null {
  if (!s.hero) return '武将で遊ぶ時だけ';
  if (!homenOf(s)) return '方面を任されてから';
  if (X(s).mode) return '大名の画面では地図から命じる';
  return null;
}
// 評定に並ぶ与力（方面の城主・方面の軍勢の大将）
export function members(s: GameState): General[] {
  const H = X(s), clan = meClan(s), f = homenOf(s); if (!f || !clan) return [];
  const govs = new Set([...f.castles.map((i) => s.castles[i]).filter((c) => c.owner === clan).map((c) => c.governor), ...frontArmies(s, f).filter((a) => !a.heroLed).map((a) => a.main)].filter(Boolean) as string[]); // 方面の城主と、方面の軍勢の大将
  return Object.values(s.generals).filter((g) => g.id !== H.id && (g.yoriki === H.id || govs.has(g.id)) && g.clan === clan && !['dead', 'captive', 'ronin', 'young'].includes(g.status) && !g.sick);
}
// 与力の居場所の城: 方面で預かる城 → 率いる軍勢の近くの方面の城 → 主人公の城
export function seatOf(s: GameState, g: General): Castle | null {
  const f = homenOf(s), clan = meClan(s); if (!f) return null;
  const mine = f.castles.map((i) => s.castles[i]).filter((c) => c.owner === clan);
  const gov = mine.find((c) => c.governor === g.id); if (gov) return gov;
  const a = armyOf(s, g), hex = a ? a.hex : s.castles[g.loc]?.hex;
  if (hex === undefined || !mine.length) return mine[0] ?? null;
  return [...mine].sort((x, y) => hexDist(x.hex, hex) - hexDist(y.hex, hex))[0];
}
export const armyOf = (s: GameState, g: General): Army | undefined => { const f = homenOf(s); return f ? frontArmies(s, f).find((a) => a.main === g.id && !a.heroLed) : undefined; };
const enemyNear = (s: GameState, c: Castle, r: number) => { const clan = meClan(s); return !!clan && s.castles.some((x) => x.owner && hostile(s, clan, x.owner) && hexDist(x.hex, c.hex) <= r); };
// 出陣の行き先: 攻略目標の城 → 目標の家の、軍勢にいちばん近い城 → 担当の家の届く城
export function shutsuTarget(s: GameState, a: Army): Castle | null {
  const f = homenOf(s); if (!f) return null;
  const cs = jinCastles(s).filter((c) => allowedClan(s, c.owner));
  if (f.target?.startsWith('castle:')) { const c = s.castles[+f.target.slice(7)]; if (c && cs.includes(c)) return c; }
  const tc = f.target?.startsWith('clan:') ? f.target.slice(5) : null;
  const pool = tc && cs.some((c) => c.owner === tc) ? cs.filter((c) => c.owner === tc) : cs;
  return [...pool].sort((x, y) => hexDist(x.hex, a.hex) - hexDist(y.hex, a.hex))[0] ?? null;
}
// この与力がいまできる役目と、できないわけ
export function kindBlock(s: GameState, g: General, k: HKind): string | null {
  const c = seatOf(s, g); if (!c) return '方面に城がない';
  if (k === 'shutsujin') { const a = armyOf(s, g); if (!a) return '軍勢を率いていない（方針を攻略にすると、月の初めに陣触する）'; if (!shutsuTarget(s, a)) return '届く担当の家の城がない'; return null; }
  if (g.status === 'army' && k !== 'choryaku') return '出陣中（出陣か調略だけ）';
  const cost = YAKU_COST[k as Yaku] ?? 0; if (cost && purseGold(s) < cost) return `方面の蔵に${cost}貫ない`;
  if (k === 'choryaku' && !enemyNear(s, c, R.hx(6))) return '近くに敵の城がない';
  if (k === 'chohei' && c.garrison >= garrisonMax(c)) return `${c.name}の城兵は満ちている`;
  return null;
}
// 申し出の重み（才・居場所）
function weight(s: GameState, g: General, k: HKind, c: Castle): number {
  switch (k) {
    case 'shutsujin': return (g.lea + g.bra) / 2 + 10;
    case 'choryaku': return g.int;
    case 'chohei': return g.cha * (0.4 + (1 - c.garrison / Math.max(1, garrisonMax(c))));
    case 'fushin': return enemyNear(s, c, HHYO.BORDER) ? g.lea * (0.6 + Math.max(0, 80 - c.chian) / 80) : g.lea * 0.3;
    case 'tanren': return 40 + (100 - g.bra) / 4;
    case 'shogyo': return g.int * 0.8;
    default: return g.lea;
  }
}
// 与力の申し出を決める（月に一度、方針が替われば決め直す）
function propose(s: GameState, f: { policy: FrontPolicy }): HProp[] {
  const out: HProp[] = [];
  for (const g of members(s)) {
    const c = seatOf(s, g); if (!c) continue;
    const n = shinOf(s, g), low = n < SHIN.LOW, high = n >= SHIN.HIGH;
    if (low && rand(s) < HHYO.SILENT_P) continue; // 不服の者は黙っている
    const ks = HHYO.KINDS[f.policy].filter((k) => !kindBlock(s, g, k) && (!low || HHYO.EASY.includes(k)) && !out.some((p) => p.kind === k && p.castle === c.i && k !== 'shutsujin'));
    if (!ks.length) continue;
    const sc = (k: HKind) => weight(s, g, k, c) + (high && HHYO.HARD.includes(k) ? HHYO.HARD_BONUS : 0) + rand(s) * 10;
    const k = [...ks].sort((a, b) => sc(b) - sc(a))[0];
    const a = armyOf(s, g), t = k === 'shutsujin' && a ? shutsuTarget(s, a) : null;
    out.push({ who: g.id, kind: k, castle: c.i, target: t?.i, st: 'ask' });
  }
  return out;
}
// その月の評定（開けば申し出が並ぶ）
export function hhyoOf(s: GameState) {
  const H = X(s), f = homenOf(s); if (!f) return null;
  const policy = f.policy ?? 'defend', target = f.target ?? null;
  if (!H.hhyo || H.hhyo.turn !== s.turn || H.hhyo.policy !== policy || H.hhyo.target !== target) {
    const keep = H.hhyo?.turn === s.turn ? H.hhyo.props.filter((p) => p.st !== 'ask') : [];
    const fresh = propose(s, { policy }).filter((p) => !keep.some((k) => k.who === p.who) && !H.hOrders?.[p.who]);
    H.hhyo = { turn: s.turn, policy, target, props: [...keep, ...fresh] };
  }
  return H.hhyo;
}
// 評定を開く（開いた月は、前の月の役目を続けない）
export function hhyoOpen(s: GameState) { const hy = hhyoOf(s); if (hy) X(s).hHeld = s.turn; return hy; }
export const heldThisMonth = (s: GameState) => X(s).hHeld === s.turn;
export const lastOrders = (s: GameState) => X(s).hLast ?? {};
export const ordersOf = (s: GameState) => X(s).hOrders ?? {};
// 申し出の一言
export function propLine(s: GameState, p: HProp | HOrder & { who?: string }): string {
  const c = s.castles[p.castle], t = p.target !== undefined ? s.castles[p.target] : null;
  switch (p.kind) {
    case 'shutsujin': return `${t?.name ?? '敵の城'}を攻めとうござる`;
    case 'choryaku': return `${c.name}の近くの敵の城に、内応を仕掛けまする`;
    case 'chohei': return `${c.name}で兵を集めまする`;
    case 'fushin': return `${c.name}の石垣と堀を手直しいたす`;
    case 'tanren': return '兵とともに鍛錬に励みまする';
    case 'shogyo': return `${c.name}の商いを盛り立てまする`;
    case 'kaihatsu': return `${c.name}の田畑を開きまする`;
  }
}
// 見込み（出陣は合戦しだいなので出さない）
export const propChance = (s: GameState, g: General, k: HKind) => (k === 'shutsujin' ? null : chance(s, k, g, X(s).id));

function setOrder(s: GameState, g: General, o: HOrder): string {
  const H = X(s);
  if (o.kind === 'shutsujin') { const a = armyOf(s, g); if (!a || o.target === undefined) return '軍勢がない'; const r = geko(s, a.id, o.target); if (!r.ok) return r.text; }
  (H.hOrders ??= {})[g.id] = o;
  return '';
}
// 申し出を認める
export function approve(s: GameState, gid: string): { ok: boolean; text: string } {
  const hy = hhyoOpen(s), p = hy?.props.find((x) => x.who === gid && x.st === 'ask'); if (!p) return { ok: false, text: '申し出がない' };
  const g = s.generals[gid], why = kindBlock(s, g, p.kind); if (why) return { ok: false, text: why };
  const e = setOrder(s, g, { kind: p.kind, castle: p.castle, target: p.target }); if (e) return { ok: false, text: e };
  p.st = 'ok'; const H = X(s); H.rel[gid] = Math.min(100, (H.rel[gid] ?? 0) + relUp(s, gid, HHYO.OK_REL));
  return { ok: true, text: `${g.name}の申し出（${HKIND_NAME[p.kind]}）を認めた。${p.kind === 'shutsujin' ? '月の初めに動き出す。' : '月の終わりに果たす。'}` };
}
export function reject(s: GameState, gid: string): { ok: boolean; text: string } {
  const hy = hhyoOpen(s), p = hy?.props.find((x) => x.who === gid && x.st === 'ask'); if (!p) return { ok: false, text: '申し出がない' };
  p.st = 'no'; const H = X(s), g = s.generals[gid]; H.rel[gid] = Math.max(-100, (H.rel[gid] ?? 0) + HHYO.NO_REL);
  return { ok: true, text: `${g.name}の申し出を退けた（親しさ${HHYO.NO_REL}）。` };
}
// 与力を指して役目を命じる（方針の外の役目も）。申し出と違う役目を不服の者に命じると、渋ることがある
export function command(s: GameState, gid: string, k: HKind): { ok: boolean; text: string } {
  const g = s.generals[gid]; if (!g || !members(s).includes(g)) return { ok: false, text: '方面の与力だけ' };
  const why = kindBlock(s, g, k); if (why) return { ok: false, text: why };
  const c = seatOf(s, g)!, a = armyOf(s, g), t = k === 'shutsujin' && a ? shutsuTarget(s, a) : null;
  const hy = hhyoOpen(s), p = hy?.props.find((x) => x.who === gid);
  const forced = !(p && p.kind === k);
  const e = setOrder(s, g, { kind: k, castle: c.i, target: t?.i, forced }); if (e) return { ok: false, text: e };
  if (p) p.st = forced ? 'no' : 'ok';
  const n = shinOf(s, g);
  return { ok: true, text: `${g.name}に${HKIND_NAME[k]}を命じた（${k === 'shutsujin' ? `${t?.name}へ` : c.name}）。${forced && n < SHIN.LOW ? `心服${n}。渋るかもしれない。` : ''}` };
}
export function cancel(s: GameState, gid: string): string {
  const H = X(s); delete H.hOrders?.[gid];
  const p = H.hhyo?.turn === s.turn ? H.hhyo.props.find((x) => x.who === gid) : undefined; if (p) p.st = 'ask';
  return `${s.generals[gid]?.name ?? ''}の役目を解いた。`;
}
// 申し出をみな認める
export function approveAll(s: GameState): string {
  const hy = hhyoOpen(s); if (!hy) return '';
  const ok = hy.props.filter((p) => p.st === 'ask').map((p) => approve(s, p.who)).filter((r) => r.ok).length;
  return ok ? `申し出${ok}件をみな認めた。` : '認められる申し出がない。';
}
export function setPolicy(s: GameState, p: FrontPolicy, target: string | null) { return jinPolicy(s, p, target); }
export const policyText = (s: GameState) => { const f = homenOf(s); return f ? `${R.FRONT_POLICY_NAME[f.policy ?? 'defend']}${f.target ? `（${f.target.startsWith('clan:') ? `${clanName(s, f.target.slice(5))}家` : s.castles[+f.target.slice(7)]?.name}）` : ''}` : ''; };

// 月の終わり: 役目を果たす。開かなかった月は前の月の役目を続ける
export function hhyoMonth(s: GameState): string[] {
  const H = X(s); if (!s.hero || !homenOf(s) || H.mode) { if (H) H.hOrders = {}; return []; }
  const clan = meClan(s); if (!clan) return [];
  let os = H.hOrders ?? {};
  const carried = H.hHeld !== s.turn && !Object.keys(os).length && !!H.hLast && Object.keys(H.hLast).length > 0;
  if (carried) os = H.hLast!;
  H.hOrders = {};
  const P: Purse = { gold: () => purseGold(s), pay: (n) => payPurse(s, n), inv: (cost, fn) => withKura(s, cost, fn) };
  const out: string[] = [], done: Record<string, HOrder> = {};
  for (const [gid, o] of Object.entries(os)) {
    const g = s.generals[gid]; if (!g || !members(s).includes(g)) continue;
    const c = s.castles[o.castle]; if (!c || c.owner !== clan) continue;
    if (kindBlock(s, g, o.kind) && o.kind !== 'shutsujin') { out.push(`${g.name}: ${HKIND_NAME[o.kind]}はできなかった（${kindBlock(s, g, o.kind)}）。`); continue; }
    done[gid] = o;
    if (o.kind === 'shutsujin') { if (carried) { const a = armyOf(s, g), t = a ? shutsuTarget(s, a) : null; if (a && t) geko(s, a.id, t.i); } continue; }
    if (o.forced && shinOf(s, g) < SHIN.LOW && rand(s) < HHYO.SHIBU_P) { H.rel[gid] = Math.max(-100, (H.rel[gid] ?? 0) + HHYO.SHIBU_REL); out.push(`${g.name}: ${HKIND_NAME[o.kind]}を渋り、果たさなかった（心服${shinOf(s, g)}）。`); continue; }
    out.push(doYaku(s, g, { role: o.kind as Yaku, castle: o.castle }, H.id, clan, P));
  }
  H.hLast = done;
  return out.length ? [`方面の評定の役目の首尾${carried ? '（評定を開かなかったので、前の月の役目のまま）' : ''}:`, ...out] : [];
}

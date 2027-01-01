// 第17段: 動員の見直し。兵を「勝てる数」まで持っていく手立てを四つ足す
// ・手負い: 合戦で減った兵の一部は手負い。2か月で傷が癒えて隊に戻る（勝てば多く、負ければ少ない。壊乱・四散の分は戻らない）
// ・総動員: 家の動員を6か月だけ動員上限の120%まで上げ、補充も1.5倍。出陣中の農兵が増えるので、治安の減り（動員率）と農繁期の収穫の減りはそのまま重くかかる。終われば12か月は出せない
// ・城兵を割く: 自分の城（か隣）にいる部隊に、城兵の半分を残して残りを加える。城ごとに3か月に一度・その城の治安−2
// ・傭兵: 雑賀衆（鉄砲。雑賀の家が健在で、互いに狙い合っておらず、親しさ25から）・牢人衆を金で雇う。6か月の約束で、動員上限を使わない（足軽と同じく給金で抱える）。約束が切れれば去る
import { favorOf, isHoteki, teraAlive } from './tera';
import { NEIGHBORS, hexDist } from './map';
import { formArmy, removeArmy } from './ops';
import { spotFor } from './jinbure';
import { besieged } from './economy';
import { clanPower } from './diplomacy';
import { SEI, MEI } from './hitode';
import * as R from './rules';
import { addLog, amityOf, castleAt, clanArmies, clanCastles, clanName, garrisonMax, hostile, maxTroops, rand } from './state';
import type { Army, Castle, GameState, General } from './types';

export const DOIN = {
  TEOI_WIN: 0.35, TEOI_DRAW: 0.25, TEOI_LOSE: 0.15, TEOI_MONTHS: 2,
  SOU_MONTHS: 6, SOU_REST: 12, SOU_REFILL: 1.5,
  WARI_KEEP: 0.5, WARI_REST: 3, WARI_CHIAN: 2, WARI_MIN: 200,
  YOHEI_MONTHS: 6, YOHEI_MAX: 2, YOHEI_AI_MAX: 1, YOHEI_AI_GOLD: 20000,
  SAIKA_AMITY: 25, AI_SOU: 0.12, AI_SOU_RATIO: [0.5, 2] as [number, number], /* 第45段: AIの総動員は、狙う家との国力比（自家÷相手）がこの間の大一番だけ */ AI_YOHEI: 0.15, AI_WARI: 1,
};
export type Band = 'saika' | 'ronin' | 'negoro';
export const BAND: Record<Band, { name: string; troops: number; guns: number; hire: number; wage: number; drill: number }> = {
  saika: { name: '雑賀衆', troops: 1500, guns: 900, hire: 6, wage: 1.0, drill: 75 }, // 鉄砲撃ちの傭兵
  ronin: { name: '牢人衆', troops: 2000, guns: 0, hire: 4, wage: 0.8, drill: 60 },
  negoro: { name: '根来衆', troops: 1200, guns: 600, hire: 6, wage: 1.0, drill: 72 }, // 根来寺の僧兵の鉄砲衆（第37段）: 寺が健在で、好み60から
};
type AX = Army & { teoi?: number; teoiAt?: number; yohei?: { band: Band; until: number } };
type CX = { soudoin?: { until: number; rest: number } };
type KX = Castle & { wariAt?: number };
const A = (a: Army) => a as AX;

// ───────── 手負い ─────────
export const teoiRate = (won: boolean | null) => (won === null ? DOIN.TEOI_DRAW : won ? DOIN.TEOI_WIN : DOIN.TEOI_LOSE);
export function wound(s: GameState, a: Army, lost: number, won: boolean | null) {
  if (a.ikki || lost <= 0 || A(a).yohei) return;
  const n = Math.round(lost * teoiRate(won)); if (n <= 0) return;
  A(a).teoi = (A(a).teoi ?? 0) + n; A(a).teoiAt = s.turn + DOIN.TEOI_MONTHS;
}
export const teoiOf = (a: Army) => A(a).teoi ?? 0;
// 毎月: 癒えた手負いが隊に戻る（隊の上限まで。あふれた分は村へ帰る）。壊乱中は待つ
function teoiMonth(s: GameState) {
  const back = new Map<string, number>();
  for (const a of [...Object.values(s.armies), ...Object.values(s.camps ?? {})]) {
    const x = A(a); if (!x.teoi || s.turn < (x.teoiAt ?? 0) || a.routed) continue;
    const n = Math.max(0, Math.min(x.teoi, maxTroops(s, a) - a.troops)); x.teoi = 0; x.teoiAt = undefined;
    if (n <= 0) continue;
    a.troops += n; back.set(a.clan, (back.get(a.clan) ?? 0) + n);
  }
  const n = back.get(s.player); if (n) addLog(s, `手負いの兵${n.toLocaleString()}人が傷を癒やし、隊に戻った。`, 'econ', true);
}

// ───────── 総動員 ─────────
const C = (s: GameState, clan: string) => s.clans[clan] as GameState['clans'][string] & CX;
export const soudoinOn = (s: GameState, clan: string) => { const v = C(s, clan).soudoin; return !!v && s.turn < v.until; };
export function soudoinBlock(s: GameState, clan: string): string | null {
  const v = C(s, clan).soudoin;
  if (v && s.turn < v.until) return `総動員の最中（あと${v.until - s.turn}か月）`;
  if (v && s.turn < v.rest) return `村が疲れている（あと${v.rest - s.turn}か月は出せない）`;
  if (!clanCastles(s, clan).length) return '城がない';
  return null;
}
export function soudoin(s: GameState, clan: string): string | null {
  const why = soudoinBlock(s, clan); if (why) return why;
  C(s, clan).soudoin = { until: s.turn + DOIN.SOU_MONTHS, rest: s.turn + DOIN.SOU_MONTHS + DOIN.SOU_REST };
  addLog(s, `${clanName(s, clan)}家が総動員を触れた。${DOIN.SOU_MONTHS}か月のあいだ、領内の男を残らず駆り出す。`, 'battle', clan === s.player || hostile(s, s.player, clan));
  return null;
}
export const refillMult = (s: GameState, clan: string) => (soudoinOn(s, clan) ? DOIN.SOU_REFILL : 1);
function soudoinMonth(s: GameState) {
  for (const k of Object.keys(s.clans)) { const v = C(s, k).soudoin; if (v && s.turn === v.until && k === s.player) addLog(s, `総動員が明けた。駆り出した農兵は、補充の上限を超えた分から村へ帰っていく（${DOIN.SOU_REST}か月は再び出せない）。`, 'econ', true); }
}

// ───────── 城兵を割く ─────────
export const homeOf = (s: GameState, a: Army): Castle | null => { const c = castleAt(s, a.hex); if (c && c.owner === a.clan) return c; for (const j of NEIGHBORS[a.hex]) { const x = castleAt(s, j); if (x && x.owner === a.clan) return x; } return null; };
export function wariRoom(s: GameState, a: Army, at?: Castle): number {
  const c = at ?? homeOf(s, a); if (!c || a.ikki || A(a).yohei) return 0;
  return Math.max(0, Math.min(Math.round(c.garrison - garrisonMax(c) * DOIN.WARI_KEEP), maxTroops(s, a) - a.troops));
}
export function wariBlock(s: GameState, a: Army, at?: Castle): string | null {
  const c = at ?? homeOf(s, a); if (!c) return '自分の城か、その隣にいるときだけ';
  if (a.ikki || A(a).yohei) return 'この隊には加えられない';
  if (besieged(s, c)) return `${c.name}は囲まれている`;
  const w = (c as KX).wariAt; if (w !== undefined && s.turn - w < DOIN.WARI_REST) return `${c.name}の城兵はもう割いた（${DOIN.WARI_REST - (s.turn - w)}か月後にまた）`;
  if (wariRoom(s, a, c) < DOIN.WARI_MIN) return maxTroops(s, a) - a.troops < DOIN.WARI_MIN ? '隊の兵はもう上限に近い' : `${c.name}の城兵に余りがない（半分は残す）`;
  return null;
}
export function wari(s: GameState, a: Army, at?: Castle): number {
  if (wariBlock(s, a, at)) return 0;
  const c = (at ?? homeOf(s, a))! as KX, n = wariRoom(s, a, c);
  c.garrison -= n; a.troops += n; c.wariAt = s.turn; c.chian = Math.max(0, c.chian - DOIN.WARI_CHIAN);
  return n;
}

// ───────── 傭兵 ─────────
export const yoheiOf = (a: Army) => A(a).yohei;
export const yoheiArmies = (s: GameState, clan: string) => clanArmies(s, clan).filter((a) => A(a).yohei);
export const bandOk = (s: GameState, clan: string, b: Band) => b === 'negoro' ? teraAlive(s, 'negoro') && favorOf(s, 'negoro', clan) >= R.TERA_R.NEGORO && !isHoteki(s, clan) : b !== 'saika' || (clan !== 'saika' && !!s.clans.saika?.alive && s.clans.saika.target !== clan && s.clans[clan].target !== 'saika' && amityOf(s, clan, 'saika') >= DOIN.SAIKA_AMITY);
export const yoheiCost = (b: Band) => BAND[b].troops * BAND[b].hire;
export function yoheiBlock(s: GameState, clan: string, c: Castle, b: Band): string | null {
  if (c.owner !== clan) return '自分の城でだけ';
  if (!bandOk(s, clan, b)) return b === 'negoro' ? `根来衆は、根来寺が健在で、寺の好み${R.TERA_R.NEGORO}から（寄進で上がる。「外交」の寺社）` : `雑賀の衆は、雑賀の家が健在で、互いに狙い合っておらず、親しさ${DOIN.SAIKA_AMITY}から雇える`;
  if (yoheiArmies(s, clan).length >= DOIN.YOHEI_MAX) return `傭兵は${DOIN.YOHEI_MAX}組まで`;
  if (besieged(s, c)) return `${c.name}は囲まれている`;
  if (s.clans[clan].gold < yoheiCost(b)) return `金が足りない（${yoheiCost(b).toLocaleString()}貫）`;
  if (spotFor(s, c) === null) return `${c.name}の周りに軍勢を置く場所がない`;
  return null;
}
export function hireYohei(s: GameState, clan: string, c: Castle, b: Band): Army | null {
  if (yoheiBlock(s, clan, c, b)) return null;
  const B = BAND[b], r = () => rand(s);
  let id = `yh_${s.turn}`; for (let k = 1; s.generals[id]; k++) id = `yh_${s.turn}_${k}`;
  const st = (base: number) => base + Math.floor(r() * 10);
  const g: General = { id, name: SEI[Math.floor(r() * SEI.length)] + MEI[Math.floor(r() * MEI.length)], clan, bra: st(60), int: st(40), lea: st(58), cha: st(35), status: 'free', loc: c.i, army: null, captor: null, formerClan: null, rank: 3, merit: 0, born: s.year - 30 - Math.floor(r() * 15) };
  (g as General & { yohei?: Band }).yohei = b;
  s.generals[id] = g;
  const a = formArmy(s, clan, c, id, B.troops, spotFor(s, c)!);
  if (!a) { delete s.generals[id]; return null; }
  s.clans[clan].food += B.troops * R.RECRUIT_COST; // 傭兵は兵糧を持って来る（集める代はかからない）
  s.clans[clan].gold -= yoheiCost(b);
  a.ashi = 1; a.guns = B.guns; a.drill = B.drill; A(a).yohei = { band: b, until: s.turn + DOIN.YOHEI_MONTHS };
  g.army = a.id;
  addLog(s, `${clanName(s, clan)}家が${B.name}${B.troops.toLocaleString()}人を雇い入れた（頭は${g.name}、${c.name}）。`, 'battle', clan === s.player || hostile(s, s.player, clan));
  return a;
}
// 毎月: 給金（足軽の給金に上乗せの分）。払えなければ去る。約束が切れても去る
function yoheiMonth(s: GameState) {
  for (const a of Object.values(s.armies)) {
    const y = A(a).yohei; if (!y) continue;
    const B = BAND[y.band], C0 = s.clans[a.clan], extra = Math.round(a.troops * (B.wage - R.ASHI_WAGE));
    const unpaid = !C0?.alive || C0.gold < extra;
    if (!unpaid) C0.gold -= extra;
    if (unpaid || s.turn >= y.until) {
      const g = s.generals[a.main];
      if (a.clan === s.player) addLog(s, `${B.name}は${unpaid ? '給金が払えず' : '約束の月が過ぎて'}去っていった（${a.troops.toLocaleString()}人）。`, 'battle', true);
      a.guns = 0; // 鉄砲は傭兵のもの（蔵には入らない）
      removeArmy(s, a);
      if (g && (g as General & { yohei?: Band }).yohei && g.status !== 'dead' && g.status !== 'captive') { for (const c of s.castles) if (c.governor === g.id) c.governor = null; delete s.generals[g.id]; }
    }
  }
}

// 隊を失った傭兵の頭（合戦で隊が散った・解かれた）は去る
function yoheiStray(s: GameState) {
  const inArmy = new Set<string>(); for (const a of Object.values(s.armies)) { inArmy.add(a.main); for (const id of a.staff ?? []) inArmy.add(id); if (a.deputy) inArmy.add(a.deputy); }
  for (const g of Object.values(s.generals)) {
    if (!(g as General & { yohei?: Band }).yohei || g.status === 'dead' || g.status === 'captive' || inArmy.has(g.id)) continue;
    if (Object.values(s.clans).some((c) => c.leader === g.id)) continue;
    for (const c of s.castles) if (c.governor === g.id) c.governor = null;
    delete s.generals[g.id];
  }
}
// ───────── 毎月（economy.ts の月の終わりの始めに） ─────────
export function doinMonth(s: GameState) {
  teoiMonth(s);
  soudoinMonth(s);
  yoheiMonth(s);
  yoheiStray(s);
}

// ───────── 大名のAI（ai.ts runClanAI から） ─────────
export function aiDoin(s: GameState, clan: string) {
  const K = s.clans[clan]; if (!K.alive) return;
  const fighting = K.stance === '攻勢' && !!K.target;
  const cs = clanCastles(s, clan); if (!cs.length) return;
  const avgChian = cs.reduce((t, c) => t + c.chian, 0) / cs.length;
  // 総動員: 攻勢で狙う家があり、治安に余裕があり、相手と国力が拮抗している大一番なら、時々（第45段。弱い相手には要らず、はるかに強い相手には焼け石に水）
  const ratio = fighting && s.clans[K.target!]?.alive ? clanPower(s, clan) / Math.max(1, clanPower(s, K.target!)) : 0;
  const daiichi = ratio >= DOIN.AI_SOU_RATIO[0] && ratio <= DOIN.AI_SOU_RATIO[1];
  if (fighting && daiichi && avgChian >= 55 && !soudoinBlock(s, clan) && rand(s) < DOIN.AI_SOU) soudoin(s, clan);
  // 傭兵: 攻勢で金が余っていれば、狙う家に近い城で（一組まで）
  if (fighting && yoheiArmies(s, clan).length < DOIN.YOHEI_AI_MAX && rand(s) < DOIN.AI_YOHEI) {
    const foe = clanCastles(s, K.target!);
    const c = foe.length ? [...cs].sort((x, y) => Math.min(...foe.map((f) => hexDist(f.hex, x.hex))) - Math.min(...foe.map((f) => hexDist(f.hex, y.hex))))[0] : cs[0];
    const b: Band = bandOk(s, clan, 'saika') ? 'saika' : 'ronin';
    if (K.gold >= DOIN.YOHEI_AI_GOLD + yoheiCost(b)) hireYohei(s, clan, c, b);
  }
  // 城兵を割く: 攻勢の時、城（か隣）にいて上限に足りない隊に、敵の近くない城から
  if (fighting && DOIN.AI_WARI) for (const a of clanArmies(s, clan)) {
    if (a.ikki || a.heroLed || A(a).yohei) continue;
    const c = homeOf(s, a); if (!c) continue;
    const foeNear = Object.values(s.armies).some((x) => hostile(s, clan, x.clan) && hexDist(x.hex, c.hex) <= R.hx(3));
    if (!foeNear && a.troops < maxTroops(s, a) * 0.9) wari(s, a);
  }
}

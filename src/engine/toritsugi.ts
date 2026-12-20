// 取次（SPEC_v3 13.3・PLAN_v3 2-3）: 方面軍団長（段6）は方面の敵の家に、家中第一の臣（段7）は主家の敵の家すべてに、
// 降伏を勧め、和睦を取り次ぐ。決めるのは主君（和睦は主君の許しが要る）。同盟・婚姻・手切れは主君のもので、ここでは出さない。
// 降伏が成れば、その家は主家に降り、城は戦わずに方面に入る（当主はそのまま城主として方面の与力に）
import { zRoll } from './zessen';
import { addIki } from './ikikata';
import { chance, YAKU_KIND, YK } from './yakume';
import { absorb, DIP, evaluate, sign, type DipKind } from './diplomacy';
import { frontArmies } from './fronts';
import { homenOf } from './career';
import { hexDist } from './map';
import { payKura, kuraGold } from './ryo';
import { yoshimiOf } from './rihan';
import { tierOf } from './ladder';
import { syncYoriki } from './joshu';
import * as R from './rules';
import { addLog, allied, clanArmies, clanCastles, clanName, rand } from './state';
import type { GameState } from './types';

export const TORI = {
  RANGE: R.hx(6), // 方面の城からこのヘックス以内に城のある家（第一の臣は主家のどの城からでも）
  COST: { kosan: 1000, waboku: 500 }, // 方面の蔵（第一の臣は家の蔵）から払う
  BASE_W: 0.6, // 主家の勧告の見込みの六割（大名が自ら勧めるより重くない）
  YO: 400, // 相手の当主の誼÷400
  LORD0: 0.3, LORD_FAVOR: 200, GOAL: 0.2, // 和睦の許し: 0.3＋覚え÷200、方面の目標の家なら−0.2（攻めよと命じた家）、ほかの家なら+0.2
  OK_FAVOR: 5, OK_MERIT: 20, NG_FAVOR: 1, // 成れば主君との親しさ+5・功+20。断られれば主君との親しさ−1
};
// 方面の兵の勢い（第19段）: 方面の軍勢（主人公の率いる軍勢も）が相手の城を囲めば見込み+15%、方面の兵が相手の兵（城兵と軍勢）の2倍以上なら+10%。
// 3倍以上なら、主家の国力が相手の3倍に届かなくても1.5倍あれば勧められる
export const KOSAN = { SIEGE: 0.15, ODDS: 0.1, ODDS_X: 2, RELAX_X: 3, RELAX_RATIO: 1.5 };
export function kosanForce(s: GameState, to: string): { mine: number; theirs: number; siege: boolean } {
  const clan = s.generals[X(s).id]?.clan; if (!clan) return { mine: 0, theirs: 0, siege: false };
  const f = homenOf(s), fa = f ? frontArmies(s, f) : [];
  const arms = [...fa, ...clanArmies(s, clan).filter((a) => a.heroLed && !fa.includes(a))];
  const cs = clanCastles(s, to);
  return { mine: arms.reduce((n, a) => n + a.troops, 0), theirs: clanArmies(s, to).reduce((n, a) => n + a.troops, 0) + cs.reduce((n, c) => n + c.garrison, 0),
    siege: arms.some((a) => cs.some((c) => hexDist(a.hex, c.hex) <= 1)) };
}
export type ToriKind = 'kosan' | 'waboku';
export const TORI_NAME: Record<ToriKind, string> = { kosan: '降伏の勧め', waboku: '和睦の取り次ぎ' };
type TX = { toriLog?: { turn: number; clan: string; kind: string; ok: boolean }[]; toriAt?: number; career?: { steps: string[] }; favor: number; id: string };
const X = (s: GameState) => s.hero as unknown as TX;
const clamp = (p: number) => Math.max(0.02, Math.min(0.85, p));

// 取次ができるか（できなければ理由）
export function toriBlock(s: GameState): string | null {
  const H = X(s); if (!H) return '主人公がいない';
  const me = s.generals[H.id], st = H.career?.steps ?? [];
  if (tierOf(s) >= 8 || me.clan !== s.player) return '主家に仕える方面軍団長・第一の臣の役目';
  if (!st.includes('homen') && !st.includes('hitto')) return '方面軍団長になってから';
  if (H.toriAt === s.turn) return '取次は月に一度';
  return null;
}
// 自分の見込みの足し: 役目の式（yakume.ts。向いた能力は知略と魅力の平均で50を並とし、弁舌の技能・主君との親しさ）と、相手の当主の誼
function wit(s: GameState, to: string): number {
  const me = s.generals[X(s).id], L = s.clans[to]?.leader ? s.generals[s.clans[to].leader!] : null, lord = me.clan ? s.clans[me.clan].leader : null;
  const own = chance(s, 'toritsugi', me, lord, { jiki: true, cap: 2 }) - YAKU_KIND.toritsugi.base - YK.JIKI - 50 / YK.FIT_W;
  return own + (L ? yoshimiOf(L, me.clan!) / TORI.YO : 0);
}
// 主家の金を見ずに（費えは方面の蔵から）主家の交渉の見込みを出す
function baseOffer(s: GameState, kind: DipKind, from: string, to: string) {
  const C = s.clans[from], g0 = C.gold; C.gold = Math.max(g0, 1e9);
  try { return evaluate(s, kind, from, to); } finally { C.gold = g0; }
}
const goalClan = (s: GameState): string | null => { const t = homenOf(s)?.target; return !t ? null : t.startsWith('clan:') ? t.slice(5) : t.startsWith('castle:') ? s.castles[+t.slice(7)]?.owner ?? null : null; };

export interface ToriTarget { clan: string; name: string; castles: number; kosan: { ok: boolean; p: number; reason: string; why: string[] }; waboku: { ok: boolean; p: number; lord: number; reason: string } }
export function toriTargets(s: GameState): ToriTarget[] {
  const H = X(s); if (!H) return [];
  const me = s.generals[H.id], clan = me.clan; if (!clan) return [];
  const homen = homenOf(s), hitto = (H.career?.steps ?? []).includes('hitto');
  const base = hitto || !homen ? clanCastles(s, clan) : homen.castles.map((i) => s.castles[i]).filter((c) => c.owner === clan);
  const near = new Set<string>();
  for (const c of s.castles) if (c.owner && c.owner !== clan && !allied(s, clan, c.owner) && base.some((b) => hexDist(b.hex, c.hex) <= TORI.RANGE)) near.add(c.owner);
  const goal = goalClan(s), cost = (k: ToriKind) => TORI.COST[k];
  return [...near].filter((c) => s.clans[c]?.alive).map((to) => {
    const fo = kosanForce(s, to), over = fo.theirs > 0 ? fo.mine / fo.theirs : fo.mine > 0 ? 99 : 0, why: string[] = [];
    let ks = baseOffer(s, 'surrender', clan, to);
    if (!ks.ok && ks.reason.startsWith('国力') && over >= KOSAN.RELAX_X) { // 方面の兵が相手を大きく上回れば、主家の国力の足りない分を補う
      const r0 = DIP.SURRENDER_RATIO; DIP.SURRENDER_RATIO = KOSAN.RELAX_RATIO;
      try { const k2 = baseOffer(s, 'surrender', clan, to); if (k2.ok) { ks = { ...k2, p: k2.p - (r0 - KOSAN.RELAX_RATIO) * 0.06 }; why.push(`方面の兵が相手の${KOSAN.RELAX_X}倍を超え、国力の不足を補う`); } } finally { DIP.SURRENDER_RATIO = r0; }
    }
    let plus = 0;
    if (ks.ok && fo.siege) { plus += KOSAN.SIEGE; why.push(`城を囲んでいる+${KOSAN.SIEGE * 100}%`); }
    if (ks.ok && over >= KOSAN.ODDS_X) { plus += KOSAN.ODDS; why.push(`方面の兵が相手の${KOSAN.ODDS_X}倍以上+${KOSAN.ODDS * 100}%`); }
    const wb = baseOffer(s, 'alliance', clan, to);
    const lord = Math.max(0.05, Math.min(0.95, TORI.LORD0 + H.favor / TORI.LORD_FAVOR + (to === goal ? -TORI.GOAL : TORI.GOAL)));
    const money = (k: ToriKind) => kuraGold(s) < cost(k) ? `${homen ? '方面の蔵' : '蔵'}に${cost(k)}貫が要る` : '';
    const kr = ks.ok ? money('kosan') : ks.reason, wr = wb.ok ? money('waboku') : wb.reason;
    return { clan: to, name: clanName(s, to), castles: clanCastles(s, to).length,
      kosan: { ok: !kr, p: ks.ok ? clamp(ks.p * TORI.BASE_W + wit(s, to) + plus) : 0, reason: kr, why },
      waboku: { ok: !wr, p: wb.ok ? clamp(wb.p * TORI.BASE_W + wit(s, to) / 2) : 0, lord, reason: wr } };
  }).sort((a, b) => a.castles - b.castles);
}

// 取次を行う
export function doTori(s: GameState, to: string, kind: ToriKind): { ok: boolean; text: string; tried?: boolean } {
  const why = toriBlock(s); if (why) return { ok: false, text: why };
  const t = toriTargets(s).find((x) => x.clan === to); if (!t) return { ok: false, text: '取次の相手ではない' };
  const H = X(s), me = s.generals[H.id], clan = me.clan!, nm = t.name;
  if (kind === 'kosan' ? !t.kosan.ok : !t.waboku.ok) return { ok: false, text: kind === 'kosan' ? t.kosan.reason : t.waboku.reason };
  H.toriAt = s.turn; s.dipTried[`${clan}|${to}`] = s.turn;
  const log = (ok: boolean) => { H.toriLog = [...(H.toriLog ?? []).filter((x) => x.turn >= s.turn - 12), { turn: s.turn, clan: to, kind, ok }]; }; // 役目の一覧に「自ら直に」の取次として出す
  if (kind === 'waboku' && rand(s) >= t.waboku.lord) { // 主君の許しが出ない（費えはかからない）
    H.favor = Math.max(0, H.favor - TORI.NG_FAVOR); log(false);
    return { ok: false, tried: true, text: `${nm}家との和睦を主君に願い出たが、許されなかった（主君との親しさ−${TORI.NG_FAVOR}）。` };
  }
  payKura(s, TORI.COST[kind]);
  const p = kind === 'kosan' ? t.kosan.p : t.waboku.p;
  if (!zRoll(s, p)) { /* 取次の舌戦で決まっていればその勝ち負け（zessen.ts） */ H.favor = Math.max(0, H.favor - TORI.NG_FAVOR); log(false); return { ok: false, tried: true, text: `${nm}家に${TORI_NAME[kind]}を行ったが、聞き入れられなかった（費え${TORI.COST[kind]}貫・主君との親しさ−${TORI.NG_FAVOR}）。` }; }
  H.favor = Math.min(100, H.favor + TORI.OK_FAVOR); me.merit += TORI.OK_MERIT; log(true); addIki(s, 'cho'); // 取次は調略家の数え
  if (kind === 'waboku') { sign(s, clan, to, 'alliance'); addLog(s, `${me.name}の取り次ぎで、主家は${nm}家と和睦した。`, 'info', true); return { ok: true, text: `${nm}家との和睦がまとまった（主家と同盟。主君との親しさ+${TORI.OK_FAVOR}・功+${TORI.OK_MERIT}）。` }; }
  const got = intoHomen(s, to);
  addLog(s, `${me.name}の勧めで、${nm}家が主家に降った。`, 'info', true);
  return { ok: true, text: `${nm}家が降った（${got}城が戦わずに${homenOf(s) ? '方面' : '主家'}に入った。主君との親しさ+${TORI.OK_FAVOR}・功+${TORI.OK_MERIT}）。` };
}
// 降った家を吸収し、本領安堵の領を方面に合わせる（当主と家臣は方面の与力に）。入った城の数を返す
function intoHomen(s: GameState, loser: string): number {
  const before = new Set((s.fronts ?? []).map((f) => f.id)), n = clanCastles(s, loser).length;
  absorb(s, s.player, loser);
  const hf = homenOf(s); if (!hf) return n;
  const H = X(s);
  for (const f of [...(s.fronts ?? [])]) {
    if (before.has(f.id)) continue;
    for (const i of f.castles) if (!hf.castles.includes(i)) hf.castles.push(i);
    hf.gold = (hf.gold ?? 0) + (f.gold ?? 0); hf.food = (hf.food ?? 0) + (f.food ?? 0);
    for (const a of Object.values(s.armies)) if (a.front === f.id) a.front = hf.id;
    for (const g of Object.values(s.generals)) if (g.id === f.leader || g.kyushu === f.leader) { g.yoriki = H.id; (g as { kunishu?: boolean }).kunishu = true; }
    s.fronts = s.fronts!.filter((x) => x !== f);
  }
  syncYoriki(s);
  return n;
}

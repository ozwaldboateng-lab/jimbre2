// 舌戦（SPEC_v3 7.2・PLAN_v3 第8段）: 小さな盤の「言葉」の型。主張・挑発・反論の三すくみの手を数手打ち合い、気勢の残りで決着する。
// - 主張は挑発に勝つ（挑発に動じず理で押す）、挑発は反論に勝つ（反論の口を封じる）、反論は主張に勝つ（主張の綻びを突く）。あいこは双方が少し削れる。
// - 勝った手は、相手の気勢を削る（主張・反論は知略、挑発は魅力と武勇の高い方で比べる。弁舌の段で上乗せ）。
// - 相手には構え（好む手）があり、場面の一言で分かる（知略の勝る者は主張、武勇の勝る者は挑発、魅力の勝る者は反論を好む）。
// - 味方（派閥・親しい者・腹心）は助けの手になる: 一人一度、その手番を口添えに使える（相手の気勢を必ず削り、こちらは削られない）。
// - はじめの気勢は、いままでの見込み（p）で傾く。決着は手数を打ち終えるか、どちらかの気勢が尽きた時。並べば上座（相手）の勝ち。
// 使う所（目通り・詰問の申し開き・評定の献策・取次・跡目の評定）は、勝ち負けを「見込みの振り」に渡す（zRoll）。自動の時（大名の画面のAI・試験）は、これまでどおり見込みで振る。
import type { Beat, Choice } from '../data/story_toshiie';
import { temperOf } from './lines';
import { lv } from './skill';
import { rand } from './state';
import type { GameState, General } from './types';

export type Te = 'shucho' | 'chohatsu' | 'hanron';
export const TE_LIST: Te[] = ['shucho', 'chohatsu', 'hanron'];
export const TE_NAME: Record<Te, string> = { shucho: '主張', chohatsu: '挑発', hanron: '反論' };
export const BEATS: Record<Te, Te> = { shucho: 'chohatsu', chohatsu: 'hanron', hanron: 'shucho' }; // 左は右に勝つ
export const TE_NOTE: Record<Te, string> = { shucho: '理で押す（挑発に勝ち、反論に負ける）', chohatsu: '揺さぶる（反論に勝ち、主張に負ける）', hanron: '綻びを突く（主張に勝ち、挑発に負ける）' };
export const ZS = { START: 60, SPREAD: 60, ROUNDS: 4, DMG: 20, DMG_LO: 8, DMG_HI: 36, STAT_DIV: 5, BEN: 2, TIE: 6, ALLY: 18, ALLY_MAX: 3, LEAN: 0.6 };
export type ZKind = 'shikan' | 'kitsu' | 'ken' | 'tori' | 'atome' | 'gekoku';
export const ZKIND_NAME: Record<ZKind, string> = { shikan: '目通り', kitsu: '詰問の申し開き', ken: '評定の献策', tori: '取次', atome: '跡目の評定', gekoku: '押込（下剋上）' };
export interface Zessen { kind: ZKind; p: number; foe: string; me: number; fo: number; round: number; max: number; allies: string[]; used: string[]; lean: Te; arg?: string; head: string; log: string[] }

type ZX = { id: string; zs?: Zessen | null; zForce?: boolean; zLast?: { kind: ZKind; win: boolean; arg?: string; turn: number } };
const X = (s: GameState) => s.hero as unknown as ZX;
export const current = (s: GameState) => X(s)?.zs ?? null;

// ───────── 見込みの振り: 舌戦で決まった勝ち負けがあればそれを、なければ見込みで ─────────
// 結果の文に添える言葉: 舌戦で決まった時は「舌戦で決した」、そうでなければ見込み（zRoll の前に呼ぶ）
export const zMikomi = (s: GameState, p: number) => (X(s)?.zForce !== undefined ? '舌戦で決した' : `見込み${Math.round(p * 100)}%`);
export function zRoll(s: GameState, p: number): boolean {
  const H = X(s); if (H && H.zForce !== undefined) { const f = H.zForce; H.zForce = undefined; return f; }
  return rand(s) < p;
}

// ───────── 手の強さ ─────────
const statFor = (g: General, t: Te) => (t === 'chohatsu' ? Math.max(g.cha, g.bra) : g.int);
export const leanOf = (g: General): Te => { const t = temperOf(g); return t === 'wise' ? 'shucho' : t === 'bold' ? 'chohatsu' : t === 'gentle' ? 'hanron' : TE_LIST[(g.lea + g.int) % 3]; };
export const LEAN_TELL: Record<Te, string> = { shucho: '理を積み上げてくる構えだ（主張が多い）', chohatsu: '語気が荒く、こちらを揺さぶってくる構えだ（挑発が多い）', hanron: '黙って聞き、言葉尻を捉える構えだ（反論が多い）' };
export function dmgOf(s: GameState, a: General, d: General, t: Te, isHero: boolean): number {
  const v = ZS.DMG + (statFor(a, t) - statFor(d, t)) / ZS.STAT_DIV + (isHero ? lv(s, 'bensetsu') * ZS.BEN : 0);
  return Math.round(Math.max(ZS.DMG_LO, Math.min(ZS.DMG_HI, v)));
}
function foeTe(s: GameState, z: Zessen): Te { const r = rand(s); if (r < ZS.LEAN) return z.lean; const o = TE_LIST.filter((t) => t !== z.lean); return o[r < ZS.LEAN + (1 - ZS.LEAN) / 2 ? 0 : 1]; }

// ───────── 始める ─────────
export function begin(s: GameState, o: { kind: ZKind; p: number; foe: string; allies?: string[]; arg?: string; head?: string }): Zessen | null {
  const H = X(s), f = s.generals[o.foe]; if (!H || !f) return null;
  const tilt = (Math.max(0.05, Math.min(0.95, o.p)) - 0.5) * ZS.SPREAD;
  const z: Zessen = { kind: o.kind, p: o.p, foe: f.id, me: Math.round(ZS.START + tilt), fo: Math.round(ZS.START - tilt), round: 0, max: ZS.ROUNDS, allies: (o.allies ?? []).filter((id) => s.generals[id] && id !== f.id && id !== H.id).slice(0, ZS.ALLY_MAX), used: [], lean: leanOf(f), arg: o.arg, head: o.head ?? ZKIND_NAME[o.kind], log: [] };
  H.zs = z; H.zForce = undefined;
  return z;
}
const bar = (n: number) => `${Math.max(0, n)}`;
export function statusText(z: Zessen) { return `気勢 自分${bar(z.me)}・相手${bar(z.fo)}（残り${z.max - z.round}手）`; }
export function choicesOf(s: GameState, z: Zessen): Choice[] {
  const me = s.generals[X(s).id], f = s.generals[z.foe];
  const te = TE_LIST.map((t) => ({ id: t, label: TE_NAME[t], note: `${TE_NOTE[t]}・勝てば−${dmgOf(s, me, f, t, true)}` }));
  const al = z.allies.filter((id) => !z.used.includes(id)).map((id) => ({ id: `ally:${id}`, label: `${s.generals[id].name}に口添えさせる`, note: `相手の気勢−${ZS.ALLY}（一度だけ）` }));
  return [...te, ...al];
}
// 一手目の場面（使う所の場面のあとにつなぐ）
export function roundBeats(s: GameState, z: Zessen): Beat[] {
  const f = s.generals[z.foe];
  return [
    ...(z.round === 0 ? [{ head: z.head, text: `舌戦 ― ${f.name}を相手に、${z.max}手で言い負かす。${z.allies.length ? `味方: ${z.allies.map((id) => s.generals[id].name).join('・')}。` : ''}${LEAN_TELL[z.lean]}。` }] : []),
    { head: z.head, who: f.id, text: `${pickLine(FOE_OPEN[z.lean], `${z.foe}|${z.round}|${s.turn}`)}　〔${statusText(z)}〕`, ask: 'z_te', choices: choicesOf(s, z) },
  ];
}

// ───────── 一手 ─────────
export interface Step { mine: Te | 'ally'; foe: Te | null; text: string; ally?: string }
export function step(s: GameState, id: string): Step | null {
  const H = X(s), z = H?.zs; if (!z || z.round >= z.max || z.me <= 0 || z.fo <= 0) return null;
  const me = s.generals[H.id], f = s.generals[z.foe]; z.round++;
  if (id.startsWith('ally:')) {
    const a = id.slice(5); if (!z.allies.includes(a) || z.used.includes(a)) { z.round--; return null; }
    z.used.push(a); z.fo -= ZS.ALLY; const t = `${s.generals[a].name}が口を添えた。相手の気勢−${ZS.ALLY}。`; z.log.push(t);
    return { mine: 'ally', foe: null, text: t, ally: a };
  }
  const mt = id as Te; if (!TE_LIST.includes(mt)) { z.round--; return null; }
  const ft = foeTe(s, z);
  let t: string;
  if (mt === ft) { z.me -= ZS.TIE; z.fo -= ZS.TIE; t = `互いに${TE_NAME[mt]}をぶつけ合い、どちらも引かない（双方−${ZS.TIE}）。`; }
  else if (BEATS[mt] === ft) { const d = dmgOf(s, me, f, mt, true); z.fo -= d; t = `こちらの${TE_NAME[mt]}が、相手の${TE_NAME[ft]}を退けた（相手−${d}）。`; }
  else { const d = dmgOf(s, f, me, ft, false); z.me -= d; t = `相手の${TE_NAME[ft]}に、こちらの${TE_NAME[mt]}が崩された（自分−${d}）。`; }
  z.log.push(t);
  return { mine: mt, foe: ft, text: t };
}
export const isOver = (z: Zessen) => z.round >= z.max || z.me <= 0 || z.fo <= 0;
export const isWin = (z: Zessen) => z.fo <= 0 ? z.me > 0 || z.me > z.fo : z.me <= 0 ? false : z.me > z.fo;

// ───────── 使う所の決着（各所が登録する）─────────
type Resolver = (s: GameState, win: boolean, z: Zessen) => Beat[];
const RES: Partial<Record<ZKind, Resolver>> = {};
export function onResolve(k: ZKind, f: Resolver) { RES[k] = f; }
// 決着: 勝ち負けを見込みの振りに渡して、使う所の決まりを動かす
export function finish(s: GameState): Beat[] {
  const H = X(s), z = H.zs; if (!z) return [];
  const win = isWin(z); H.zs = null; H.zForce = win; H.zLast = { kind: z.kind, win, arg: z.arg, turn: s.turn };
  const f = s.generals[z.foe];
  const head: Beat[] = [{ head: z.head, text: win ? `${f?.name ?? '相手'}は言葉に詰まった。舌戦に勝った（気勢 ${bar(z.me)} 対 ${bar(z.fo)}）。` : `言い負かされた。舌戦に敗れた（気勢 ${bar(z.me)} 対 ${bar(z.fo)}）。` }];
  const r = RES[z.kind]?.(s, win, z) ?? [];
  H.zForce = undefined; // 使う所が振らなかった時も、持ち越さない
  return [...head, ...r];
}
// 場面のあとに画面がすること（跡目の評定で家督を継いだ等）
export const takeLast = (s: GameState) => { const H = X(s); const l = H?.zLast; if (H) H.zLast = undefined; return l && l.turn === s.turn ? l : null; };

// 選んだ手 → 次の手番か決着の場面
export function choose(s: GameState, key: string, id: string): Beat[] {
  if (key !== 'z_te') return [];
  const z = current(s); if (!z) return [];
  const st = step(s, id); if (!st) return roundBeats(s, z);
  const me = X(s).id, k = `${z.foe}|${z.round}|${s.turn}|${id}`;
  const bs: Beat[] = st.mine === 'ally'
    ? [{ head: z.head, who: st.ally, text: pickLine(ALLY_LINE, k) }, { head: z.head, text: st.text }]
    : [{ head: z.head, who: me, text: pickLine(ME_LINE[st.mine], k) }, { head: z.head, who: z.foe, text: pickLine(FOE_LINE[st.foe!], k) }, { head: z.head, text: st.text }];
  return [...bs, ...(isOver(z) ? finish(s) : roundBeats(s, z))];
}
// 画面を通さず最後まで打つ（試験・見せない時）: 手を選ぶ関数を渡す
export function autoPlay(s: GameState, pick: (z: Zessen) => string): boolean { const z = current(s); if (!z) return false; while (!isOver(z)) step(s, pick(z)); return isWin(z); }

// ───────── 一言 ─────────
const hash = (t: string) => { let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return Math.abs(h); };
const pickLine = (a: string[], k: string) => a[hash(k) % a.length];
const FOE_OPEN: Record<Te, string[]> = {
  shucho: ['筋の通らぬ話は聞かぬ。申してみよ。', 'まず理を聞こう。言うてみよ。', '道理を述べよ。それしだいだ。'],
  chohatsu: ['ふん、口だけは達者と聞いたが。', 'その程度のことで、わしを動かせると思うてか。', '震えておるのではないか。'],
  hanron: ['……。', '続けよ。聞いておる。', 'ほう。それで？'],
};
const ME_LINE: Record<Te, string[]> = {
  shucho: ['申し上げまする。理はこちらにござる。', '筋道を立てて申せば、こうなりまする。', 'まずは事の次第を、順に申し上げる。'],
  chohatsu: ['そのお言葉、ご自身の胸にお尋ねなされ。', 'これしきで退くと思われては、心外にござる。', 'お怒りは、図星ゆえにござろう。'],
  hanron: ['お待ちを。いまのお言葉には綻びがござる。', 'それは逆にござる。', '恐れながら、その儀は違いまする。'],
};
const FOE_LINE: Record<Te, string[]> = {
  shucho: ['よいか、物事には順序というものがある。', '理で言えば、こうであろう。', '道理を外れたことは許されぬ。'],
  chohatsu: ['小賢しい。', '口の減らぬ奴よ。', 'それが本心か。笑わせる。'],
  hanron: ['いや、それは違う。', 'その言い分、裏返せばこうなる。', '異なことを申す。'],
};
const ALLY_LINE = ['恐れながら、それがしも同じ考えにござる。', '横から失礼いたす。この者の申すこと、もっともにござる。', '一言添えさせていただきたい。'];

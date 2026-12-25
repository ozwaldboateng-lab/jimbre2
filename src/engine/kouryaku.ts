// 第十六弾: 攻略の主命を果たせるものに（武将で遊ぶ・物語の外）
// ・狙う城: 家の軍勢が迫っている城 → 家の狙う家の城 → 近くの敵の城 の順に、率いられる兵（加勢込み）と近くの味方で届く城だけ
// ・主君の加勢（与力）: 攻略の命で出陣すると、家の動員の余りから身分の兵の上限の6割まで兵が付く（兵糧は家の蔵から）
// ・家の軍勢との合同: 主人公の軍勢が命の城の近くまで来たら、家の近くの軍勢もその城を攻めの的にする（ai.ts chooseGoal）
// ・期日: 6か月＋道のりの月数。兵糧攻めで囲んでいる最中に期日が来たら、一度だけ3か月延びる
// このファイルは state・rules・map だけを読む（ai.ts からも読むので、hero.ts を読まない）
import * as R from './rules';
import { HEXES, NEIGHBORS, hexDist } from './map';
import { allied, castleDef, clanTroops, hostile, mobilizeCap } from './state';
import type { Castle, GameState } from './types';

export const KOURYAKU = { KASEI: 0.6, REACH: 1.2, FOCUS: 1.3, RANGE: R.hx(8), NEAR: R.hx(2), FOE: 0.6, FAR: R.hx(3), AID_NEAR: R.hx(3), AID_RANGE: R.hx(8), BASE: 6, TRAVEL_MAX: 3, EXT: 3 };
// 城の手強さ（城兵×守りの倍率）
export const resistOf = (c: Castle) => Math.round(c.garrison * castleDef(c));
// 主君の加勢（与力）: 家の動員の余り・兵糧で頭打ち。百人単位
export function kaseiOf(s: GameState, clan: string, cap: number): number {
  const spare = mobilizeCap(s, clan) - clanTroops(s, clan), food = Math.max(0, s.clans[clan].food) / R.RECRUIT_COST;
  return Math.max(0, Math.floor(Math.min(cap * KOURYAKU.KASEI, spare, food) / 100) * 100);
}
// 城の近くにいる家の軍勢（主人公の率いる軍勢は除く）
export const nearOwn = (s: GameState, clan: string, c: Castle) => Object.values(s.armies).filter((a) => a.clan === clan && !a.ikki && !a.routed && !a.heroLed && hexDist(a.hex, c.hex) <= KOURYAKU.NEAR).reduce((t, a) => t + a.troops, 0);
// 城の近くにいる敵方の軍勢（後詰に来る）
export const nearFoe = (s: GameState, clan: string, c: Castle) => Object.values(s.armies).filter((a) => !a.ikki && !a.routed && hostile(s, clan, a.clan) && hexDist(a.hex, c.hex) <= KOURYAKU.NEAR).reduce((t, a) => t + a.troops, 0);
// 攻略の城を選ぶ（出す城から8里まで）: power は率いられる兵（城兵の割り当て＋手勢＋加勢）
// 余裕 = (率いる兵＋近くの味方) ÷ (城兵×守り＋近くの敵の軍勢×0.6)。余裕が1.2に満たない城は選ばない（届く城がなければ攻略の主命は出さない）
// 点 = 余裕（3まで）× 家の狙う家の城なら1.3 × 家の軍勢が迫っていれば1.3 ÷ (1 + 道のり/3里)
export function marginOf(s: GameState, clan: string, c: Castle, power: number) { return (power + nearOwn(s, clan, c)) / Math.max(1, resistOf(c) + nearFoe(s, clan, c) * KOURYAKU.FOE); }
// 隣の城（第33段）: 自家の領（城の受け持つマス）と境を接する他家の城と、出す城からの道のり（マス数）。
// 自家の領の中は自由に通れる。他家の領に入ったら、その城の領の中だけを進める（その先の三つ目の家の領へは抜けない）。
// 城は一マスなので、回り込めば奥まで行けてしまう。領で数えるのは、間に他家の領を挟む城を「隣」にしないため。険山は通れない（NEIGHBORS）
export function frontSteps(s: GameState, clan: string, from: Castle[], max = KOURYAKU.RANGE * 2): Map<number, number> {
  const dom = (h: number) => HEXES[h].d, own = (h: number) => { const d = dom(h); return d !== undefined && s.castles[d]?.owner === clan; };
  const d = new Map<number, number>(), out = new Map<number, number>(), q: number[] = [];
  for (const c of from) { d.set(c.hex, 0); q.push(c.hex); }
  for (let k = 0; k < q.length; k++) {
    const i = q[k], di = d.get(i)!;
    const ci = HEXES[i].c, c = ci !== undefined ? s.castles[ci] : null;
    if (c && di > 0 && c.owner !== clan) { if (!(c.owner && allied(s, clan, c.owner)) && !out.has(c.i)) out.set(c.i, di); continue; } /* 他家の城に着いた */
    if (di >= max) continue;
    for (const j of NEIGHBORS[i]) {
      if (d.has(j)) continue;
      if (!own(i) && !own(j) && dom(j) !== dom(i)) continue; /* 他家の領から、さらに別の家の領へは抜けない */
      d.set(j, di + 1); q.push(j);
    }
  }
  return out;
}
export function pickKouryaku(s: GameState, clan: string, foes: Castle[], power: number, from: Castle[]): Castle | null {
  const front = frontSteps(s, clan, from); /* 間に他家の城を挟まず、道のりで行ける城だけ（第33段） */
  const dist = (c: Castle) => front.get(c.i) ?? Infinity;
  const tg = s.clans[clan].target;
  let best: Castle | null = null, bs = 0;
  for (const c of foes) {
    if (dist(c) > KOURYAKU.RANGE) continue;
    const m = marginOf(s, clan, c, power); if (m < KOURYAKU.REACH) continue;
    const sc = Math.min(3, m) * (c.owner === tg ? KOURYAKU.FOCUS : 1) * (nearOwn(s, clan, c) > 0 ? KOURYAKU.FOCUS : 1) / (1 + dist(c) / KOURYAKU.FAR);
    if (sc > bs) { bs = sc; best = c; }
  }
  return best;
}
// 期日: 6か月＋道のり（一月に進める距離で割った月数、3か月まで）
export function kouryakuUntil(s: GameState, c: Castle, from: Castle[], base: number = KOURYAKU.BASE): number {
  const d = from.length ? Math.min(...from.map((m) => hexDist(m.hex, c.hex))) : 0;
  const owner = from[0]?.owner, path = owner ? frontSteps(s, owner, from).get(c.i) : undefined; /* 道のりが分かればそれで */
  return s.turn + base + Math.min(KOURYAKU.TRAVEL_MAX, Math.ceil((path ?? d) / R.MOVE_POINTS));
}
// 家の軍勢との合同: 主人公が攻略の命で率いる軍勢が命の城の近くにいれば、その城（家のAIが的にする）
export function aidCastle(s: GameState, clan: string): Castle | null {
  const H = s.hero as (GameState['hero'] & { leads?: number }) | undefined;
  if (!H || H.leads === undefined || !s.armies[H.leads]) return null;
  const me = s.generals[H.id]; if (me?.clan !== clan) return null;
  const q = H.quest; if (!q || q.kind !== 'kouryaku' || q.done >= q.need) return null;
  const c = s.castles[q.castle]; if (!c.owner || !hostile(s, clan, c.owner)) return null;
  return hexDist(s.armies[H.leads].hex, c.hex) <= KOURYAKU.AID_NEAR ? c : null;
}

// 一向一揆: 本願寺が他国の城で門徒を蜂起させる。攻め込まれたのと同じ扱いだが、百姓なので弱い。
// 討てば討つほど、その城の石高（開発度）と治安が下がる。忠誠・治安でも金でも防げない。
import { shogunClan } from './bakufu';
import { graphDistances, NEIGHBORS } from './map';
import { orderAttack } from './orders';
import * as R from './rules';
import { addLog, castleAt, clanName, hostile, occupancy } from './state';
import type { Army, Castle, GameState } from './types';
import { hoshuLeft, ikkoOf, isButteki, setOnButteki } from './monto';
import { garrisonMax } from './state';

export function ikkiBlock(s: GameState, clan: string, c: Castle): string | null {
  if (clan !== R.IKKI_CLAN) return '一揆は本願寺だけ';
  if (!c.owner || c.owner === clan) return '他家の城だけ';
  if (!hostile(s, clan, c.owner)) return '同盟・婚姻を結んだ家には起こせない';
  if (c.owner === shogunClan(s)) return '将軍家の城には起こせない';
  if (ikkoOf(c) < R.MONTO.MIN) return 'この城の辺りには門徒がほとんどいない';
  if (s.clans[clan].gold < ikkiCost(s, c)) return `金${ikkiCost(s, c).toLocaleString()}貫が要る`;
  if (c.ikkiAt !== undefined && s.turn - c.ikkiAt < R.IKKI_COOLDOWN) return `この城では${c.ikkiAt + R.IKKI_COOLDOWN - s.turn}か月後から`;
  if (spotFor(s, c) === null) return '城の周りに一揆が集まる場所がない';
  return null;
}
const spotFor = (s: GameState, c: Castle) => {
  const occ = occupancy(s);
  return NEIGHBORS[c.hex].find((j) => !occ.has(j) && !castleAt(s, j)) ?? null;
};
// 一揆勢 = 石高×120人（500〜4,000）× 門徒の濃さ（一向%÷25、0.3〜2.5倍）。10,000人まで（第35段）
export const montoMult = (c: Castle) => Math.max(R.MONTO.F_MIN, Math.min(R.MONTO.F_MAX, ikkoOf(c) / R.MONTO.PER));
export const ikkiSize = (c: Castle) => Math.min(R.MONTO.MAX, Math.round((Math.min(R.IKKI_MAX, Math.max(500, c.baseKoku * R.IKKI_PER_KOKU)) * montoMult(c)) / 100) * 100);
// 金: 2,000貫。仏敵の家の城なら半値
export const ikkiCost = (s: GameState, c: Castle) => Math.round(R.IKKI_COST * (isButteki(s, c.owner) ? R.MONTO.B_COST : 1));

// 蜂起: 城の隣に一揆勢が現れ、手番の終わりに城へ攻めかかる
export function raiseIkki(s: GameState, clan: string, c: Castle): Army | null {
  if (ikkiBlock(s, clan, c)) return null;
  const hex = spotFor(s, c)!;
  s.clans[clan].gold -= ikkiCost(s, c);
  c.ikkiAt = s.turn;
  const gid = `ikki_${s.turn}_${c.i}`, up = Math.min(R.MONTO.STAT_MAX, Math.round(ikkoOf(c) / R.MONTO.STAT_DIV)); /* 門徒の濃い国の一揆ほど手強い */
  const S0 = R.IKKI_STATS, st = { bra: S0.bra + up, int: S0.int + Math.round(up / 2), lea: S0.lea + up, cha: S0.cha + up };
  s.generals[gid] = { id: gid, name: '一向一揆', clan, ...st, status: 'army', loc: c.i, army: null, captor: null, formerClan: null, rank: 3, merit: 0, ikki: true };
  let troops = ikkiSize(c), joined = 0;
  if (c.owner && ikkoOf(c) >= R.MONTO.NAIO_MIN) { /* 城兵の中の門徒が呼応する: 一揆に加わり、門を内から開ける */
    joined = Math.round((c.garrison * ikkoOf(c)) / R.MONTO.NAIO_DIV / 10) * 10; c.garrison -= joined; troops += joined;
    c.naio = s.turn + 1; c.naioBy = clan;
  }
  const a: Army = { id: s.nextArmyId++, clan, main: gid, deputy: null, troops, morale: 1.1, hex, mp: 0, acted: false, departTroops: troops, routed: false, monto: true, ikki: { castle: c.i, until: s.turn + R.IKKI_MONTHS }, drill: R.DRILL_IKKI, ashi: 0 };
  s.armies[a.id] = a;
  s.generals[gid].army = a.id;
  addLog(s, `${c.name}の領内で門徒が蜂起した（一向一揆 ${troops.toLocaleString()}人）。${joined ? `城兵のうち門徒${joined.toLocaleString()}人が呼応し、内から門を開けにかかっている。` : ''}`, 'battle', c.owner === s.player || clan === s.player);
  if (c.owner === s.player) (s.events ??= []).push({ kind: 'ikki', castle: c.id, troops, clan });
  orderAttack(s, a, c.hex, false);
  return a;
}

// 一揆勢の手番: 蜂起した城（なければ隣の敵）へ攻めかかる。家の指図は受けない
export function ikkiOrders(s: GameState, clan: string) {
  for (const a of Object.values(s.armies)) {
    if (a.clan !== clan || !a.ikki || a.routed || (s.orders ?? []).some((o) => o.army === a.id)) continue;
    const home = s.castles[a.ikki.castle];
    if (NEIGHBORS[a.hex].includes(home.hex) && hostile(s, clan, home.owner)) { orderAttack(s, a, home.hex, false); continue; }
    const occ = occupancy(s);
    const foe = NEIGHBORS[a.hex].map((j) => occ.get(j)).find((o) => o && hostile(s, clan, o.clan));
    if (foe) orderAttack(s, a, foe.hex, false);
  }
}

// 一揆勢を討った分だけ、その城が荒れる（自分の領民を討つことになる）
export function ikkiCasualty(s: GameState, a: Army, lost: number) {
  if (!a.ikki || lost <= 0) return;
  const c = s.castles[a.ikki.castle];
  if (!c.owner || c.owner === a.clan) return;
  const k = lost / 1000;
  c.dev = Math.max(0.7, c.dev - R.IKKI_DEV_LOSS * k);
  c.chian = Math.max(0, c.chian - R.IKKI_CHIAN_LOSS * k);
  addLog(s, `${c.name}: 一揆勢を討ち、領内が荒れた（開発−${Math.round(R.IKKI_DEV_LOSS * k * 100)}%・治安−${Math.round(R.IKKI_CHIAN_LOSS * k)}）。`, 'econ', c.owner === s.player);
}

// 一揆の頭は仮の武将: 軍団が消えれば一緒に消す
export function dropIkkiLeader(s: GameState, a: Army) {
  const g = s.generals[a.main];
  if (g && !g.ikki) { if (g.status === 'army') g.status = 'free'; g.army = null; return; } // 名のある大将は残る
  if (!g?.ikki) return;
  delete s.generals[g.id];
  // 判明した敵将の一覧などに名が残らないように
  s.revealed = s.revealed.filter((id) => id !== g.id);
}

// 月末: 期限の来た一揆は散る（一揆勢は毎月、自ら動くので手番には加わらない）
export function monthIkki(s: GameState, remove: (a: Army) => void) {
  for (const a of Object.values(s.armies)) {
    if (!a.ikki) continue;
    if (s.turn >= a.ikki.until) {
      const c = s.castles[a.ikki.castle];
      if (c.owner === a.clan && a.hex === c.hex && ikkoOf(c) >= R.MONTO.MOCHI) { /* 門徒の濃い国では散らずに居座る（百姓の持ちたる国） */
        c.garrison = Math.min(garrisonMax(c), c.garrison + a.troops);
        addLog(s, `${c.name}の一揆勢は散らずに城に居座った。${c.name}は門徒の持ちたる城となった（城兵${c.garrison.toLocaleString()}）。`, 'castle', a.clan === s.player || c.prevOwner === s.player);
      } else addLog(s, `${c.name}の一揆は散った。`, 'info', c.owner === s.player || a.clan === s.player);
      remove(a); continue;
    }
    a.acted = true; a.mp = 0;
  }
}

// AI（本願寺）: 主攻勢力か近くの敵の、石高の大きい城に起こす
export function aiIkki(s: GameState, clan: string) {
  if (clan !== R.IKKI_CLAN || s.clans[clan].gold < R.IKKI_COST * 2) return;
  const C = s.clans[clan];
  if (!hoshuLeft(s)) { const foe = Object.keys(s.clans).filter((k) => s.clans[k].alive && isButteki(s, k) && hoshuCands(s, clan, k).length).sort((a, b) => (s.butteki![b] ?? 0) - (s.butteki![a] ?? 0))[0]; if (foe && hoshuGeki(s, clan, foe)) return; }
  // 近い城ほど狙う（本願寺の城からの距離）
  const d = graphDistances(s.castles.filter((c) => c.owner === clan).map((c) => c.hex));
  const cands = s.castles.filter((c) => !ikkiBlock(s, clan, c)).map((c) => ({ c, v: (ikkiSize(c) / R.IKKI_PER_KOKU * (isButteki(s, c.owner) ? 2 : 1) * (c.owner === C.target ? 2 : 1) * (c.kind === 'yakata' || c.kind === 'toride' ? 1.5 : 1) * (c.owner && s.clans[c.owner].mission === 'allow' ? R.IKKI_KIRI : 1)) / (1 + d[c.hex] / (6 * R.HK)) }));
  if (!cands.length) return;
  const best = cands.sort((x, y) => y.v - x.v)[0];
  raiseIkki(s, clan, best.c);
  void clanName;
}

// 法主の檄（第35段）: 仏敵の家の、一向の濃い城（15%以上）の上位3か所で、門徒がいっせいに蜂起する。12か月に一度
export function hoshuCands(s: GameState, clan: string, foe: string): Castle[] {
  return s.castles.filter((c) => c.owner === foe && ikkoOf(c) >= R.MONTO.HOSHU_MIN && !ikkiBlockNoGold(s, clan, c)).sort((a, b) => ikkiSize(b) - ikkiSize(a)).slice(0, R.MONTO.HOSHU_N);
}
const ikkiBlockNoGold = (s: GameState, clan: string, c: Castle) => { const g = s.clans[clan].gold; s.clans[clan].gold = 1e9; const w = ikkiBlock(s, clan, c); s.clans[clan].gold = g; return w; };
export const hoshuCost = (s: GameState, clan: string, foe: string) => hoshuCands(s, clan, foe).reduce((t, c) => t + ikkiCost(s, c), 0);
export function hoshuBlock(s: GameState, clan: string, foe: string): string | null {
  if (clan !== R.IKKI_CLAN) return '檄を飛ばせるのは本願寺だけ';
  if (!isButteki(s, foe)) return '仏敵の家にだけ';
  if (hoshuLeft(s)) return `次の檄は${hoshuLeft(s)}か月後から`;
  const cs = hoshuCands(s, clan, foe);
  if (!cs.length) return '門徒の濃い城がない';
  if (s.clans[clan].gold < ikkiCost(s, cs[0])) return `金${ikkiCost(s, cs[0]).toLocaleString()}貫が要る`;
  return null;
}
export function hoshuGeki(s: GameState, clan: string, foe: string): Army[] {
  if (hoshuBlock(s, clan, foe)) return [];
  s.hoshuAt = s.turn;
  const L = s.clans[clan].leader ? s.generals[s.clans[clan].leader!]?.name : '法主';
  addLog(s, `${L}が諸国の門徒に檄を飛ばした:「仏敵${clanName(s, foe)}を討て。進まば往生極楽、退かば無間地獄」`, 'battle', true);
  const out: Army[] = [];
  for (const c of hoshuCands(s, clan, foe)) { const a = raiseIkki(s, clan, c); if (a) out.push(a); }
  if (foe === s.player) (s.events ??= []).push({ kind: 'ikki', castle: out[0] ? s.castles[out[0].ikki!.castle].id : '', troops: out.reduce((t, a) => t + a.troops, 0), clan });
  return out;
}

// 門徒の後詰（第35段）: 本願寺の城が攻められたら、檄が出せる限り、攻めた家の門徒の濃い城で門徒が自ら起つ（金は要らない）
setOnButteki((s, att) => {
  const clan = R.IKKI_CLAN; if (!s.clans[clan]?.alive || hoshuLeft(s)) return;
  const g = s.clans[clan].gold; s.clans[clan].gold = 1e9;
  const out = hoshuGeki(s, clan, att);
  s.clans[clan].gold = g;
  if (out.length) addLog(s, `（門徒が自ら金を出し、${out.length}か所で起った）`, 'battle', att === s.player);
});

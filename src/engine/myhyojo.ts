// 武将で遊ぶ（物語の外）: 自領の役目。城持ちになったら、割り振りの窓（taba の窓）で家臣に役目を申し付ける（評定を開く手間はない。どこからでも）。
// 役目は月の終わりに果たされ、首尾が月の報告に出る。費えは領の窓と同じ財布（領の蔵、蔵がなければ手元）。遣わし中・陣中・小役に当たる家臣には申し付けられない
import { payPurse, purseGold, withKura } from './ryo';
import { investBlock, investCost, invest } from './invest';
import { hexDist } from './map';
import * as R from './rules';
import { clamp100, rand } from './kashin_util';
import { garrisonMax, learnCastle } from './state';
import type { GameState, General } from './types';
import { chance } from './yakume';

export type Yaku = 'kaihatsu' | 'shogyo' | 'fushin' | 'chohei' | 'choryaku' | 'tanren';
export const YAKU: Yaku[] = ['kaihatsu', 'shogyo', 'fushin', 'chohei', 'choryaku', 'tanren'];
export const YAKU_NAME: Record<Yaku, string> = { kaihatsu: '開発', shogyo: '商業', fushin: '普請', chohei: '徴兵', choryaku: '調略', tanren: '鍛錬' };
export const YAKU_DESC: Record<Yaku, string> = {
  kaihatsu: '城の開発に投じる（大名の城の政と同じ費え。統率で成否）',
  shogyo: '城の商業に投じる（大名の城の政と同じ費え。知略で成否）',
  fushin: '石垣と堀を手直しし、治安と城兵を上げる（100貫。統率で効く）',
  chohei: '城兵を集める（150貫。魅力で集まる数）',
  choryaku: '近くの敵の城を探り、内応を仕掛ける（200貫。知略で成否）',
  tanren: '家臣が自らを鍛える（武勇か統率が上がることがある・功績）',
};
export const YAKU_COST: Partial<Record<Yaku, number>> = { fushin: 100, chohei: 150, choryaku: 200 };
export type Order = { role: Yaku; castle: number };
type MyX = { orders?: Record<string, Order>; myHyojo?: number };
const X = (s: GameState) => s.hero! as typeof s.hero & MyX;
const domainOf = (s: GameState): number[] => { const H = s.hero!; return [...(H.fuchu !== undefined ? [H.fuchu] : []), ...(H.ryo ?? [])]; };

export function canHold(s: GameState): string | null {
  const H = X(s), me = s.generals[H.id];
  if (!me.clan) return '主家に仕える身だけ';
  if (!domainOf(s).length) return '城を持ってから';
  return null;
}
// 役目を果たす城: いま自分の城の城下にいればそこ、でなければ府中
const orderCastle = (s: GameState) => { const H = X(s); return domainOf(s).includes(H.town) && !H.field ? H.town : domainOf(s)[0]; };
// 役目を申し付けられる家臣: 遣わし中・陣中・病の者を除く
export function orderable(s: GameState): General[] {
  const H = s.hero!;
  const sho = new Set(((H as unknown as { taba?: { items: { who?: string; ok?: boolean }[] } }).taba?.items ?? []).filter((x) => x.ok === undefined && x.who).map((x) => x.who!)); // 小役に当たっている者は除く（命の束）
  return (H.retainers ?? []).map((id) => s.generals[id]).filter((g) => g && g.status === 'kashin' && !sho.has(g.id) && H.quest?.proxy !== g.id && !g.sick);
}
export const ordersOf = (s: GameState) => X(s).orders ?? {};
// 役目を順に替える（なし→開発→商業→…→なし）
export function cycle(s: GameState, gid: string): string {
  const H = X(s), cur = H.orders?.[gid]?.role, i = cur ? YAKU.indexOf(cur) : -1, nx = YAKU[i + 1];
  const why = canHold(s); if (why) return why;
  const g = s.generals[gid];
  if (nx && !orderable(s).includes(g)) return `${g.name}にはいま役目を申し付けられない（小役・遣わし・陣中・病）`;
  if (!nx) { delete H.orders?.[gid]; return `${g.name}の役目を解いた。`; }
  const ci = orderCastle(s); (H.orders ??= {})[gid] = { role: nx, castle: ci };
  return `${g.name}に${YAKU_NAME[nx]}を申し付けた（${s.castles[ci].name}）。`;
}
const target = (s: GameState, from: number, clan: string) => {
  const c0 = s.castles[from];
  return s.castles.filter((c) => c.owner && c.owner !== clan && hexDist(c.hex, c0.hex) <= R.hx(6) && !s.treaties.some((t) => (t.a === clan && t.b === c.owner) || (t.b === clan && t.a === c.owner))).sort((a, b) => hexDist(a.hex, c0.hex) - hexDist(b.hex, c0.hex))[0] ?? null;
};
// 役目の財布: 武将の画面は家の蔵（領の蔵）、大名の画面は家（領主なら領）の金
export interface Purse { gold: () => number; pay: (n: number) => void; inv: (cost: number, fn: () => boolean) => boolean; te?: (ci: number) => string | null } // te: 城の手数を使う（尽きていれば理由）
export const YK_MERIT = 2; // 役目を果たした者の功績（首尾とご褒美・SPEC_v3 6.3）
// 一つの役目を果たす（自領の役目と大名の評定の役目で同じ決まり）。from は命じた者。首尾の一行を返す
export function doYaku(s: GameState, g: General, o: Order, from: string | null, clan: string, P: Purse): string {
  const c = s.castles[o.castle], who = g.name;
  if (o.role === 'kaihatsu' || o.role === 'shogyo') {
    const role = o.role === 'kaihatsu' ? 'agri' : 'com';
    const blk = investBlock(s, clan, c, role);
    if (blk) return `${who}: ${c.name}の${YAKU_NAME[o.role]}はできなかった（${blk}）。`;
    const tb = P.te?.(c.i); if (tb) return `${who}: ${c.name}の${YAKU_NAME[o.role]}はできなかった（${tb}）。`;
    if (rand(s) > chance(s, o.role, g, from)) { /* 役目の式（開発は統率・商業は知略。親しさが効く） */ const half = Math.round(investCost(c, role) / 2); P.pay(Math.min(half, P.gold())); return `${who}: ${c.name}の${YAKU_NAME[o.role]}はしくじり、${half}貫が無駄になった。`; }
    const ok = P.inv(investCost(c, role), () => invest(s, clan, c, role));
    if (ok) g.merit += YK_MERIT;
    return ok ? `${who}: ${c.name}の${YAKU_NAME[o.role]}に投じた（${investCost(c, role)}貫）。` : `${who}: 金が足りず、${c.name}の${YAKU_NAME[o.role]}はできなかった。`;
  }
  if (o.role === 'fushin' || o.role === 'chohei' || o.role === 'choryaku') {
    const cost = YAKU_COST[o.role]!;
    if (P.gold() < cost) return `${who}: 金が足りず、${YAKU_NAME[o.role]}はできなかった。`;
    if (o.role === 'fushin') { P.pay(cost); g.merit += YK_MERIT; const d = Math.round(2 + g.lea / 40); c.chian = clamp100(c.chian + d); c.garrison = Math.min(garrisonMax(c), c.garrison + Math.round(garrisonMax(c) * 0.03)); return `${who}: ${c.name}の普請を差配した（治安+${d}）。`; }
    if (o.role === 'chohei') { P.pay(cost); g.merit += YK_MERIT; const n = Math.min(Math.max(0, garrisonMax(c) - c.garrison), 100 + g.cha * 5); c.garrison += n; return `${who}: ${c.name}で兵を${n}集めた。`; }
    const t = target(s, o.castle, clan);
    if (!t) return `${who}: 調略を仕掛ける敵の城が近くにない。`;
    P.pay(cost); learnCastle(s, t.i, clan);
    if (rand(s) < chance(s, 'choryaku', g, from)) { g.merit += YK_MERIT; t.naio = s.turn + 1; t.naioBy = clan; return `${who}: ${t.name}に内応の約束を取りつけた（来月まで、攻めれば門が開く）。`; }
    return `${who}: ${t.name}を探ったが、内応の約束は取れなかった（城の様子は分かった）。`;
  }
  g.merit += 5;
  if (rand(s) < chance(s, 'tanren', g, from)) { const k = rand(s) < 0.5 ? 'bra' : 'lea'; if (g[k] < 95) g[k]++; return `${who}: 鍛錬に励み、${k === 'bra' ? '武勇' : '統率'}が上がった。`; }
  return `${who}: 鍛錬に励んだ。`;
}
// 月の終わり: 役目を果たす。首尾を返し、役目は解く
export function myHyojoMonth(s: GameState): string[] {
  const H = X(s), me = s.generals[H.id], out: string[] = [];
  const os = Object.entries(H.orders ?? {});
  H.orders = {};
  if (!os.length || !me.clan) return out;
  const P: Purse = { gold: () => purseGold(s), pay: (n) => payPurse(s, n), inv: (cost, fn) => withKura(s, cost, fn) };
  for (const [gid, o] of os) {
    const g = s.generals[gid], c = s.castles[o.castle];
    if (!g || g.status !== 'kashin' || c.owner !== me.clan) continue;
    out.push(doYaku(s, g, o, H.id, me.clan, P));
  }
  return out.length ? ['自領の役目の首尾:', ...out] : out;
}

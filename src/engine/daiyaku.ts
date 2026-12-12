// 大名の評定の役目（SPEC_v3 6.4・PLAN_v3 第12段）: 大名の画面の人事で、家臣に役目（開発・商業・普請・徴兵・調略・鍛錬）を申し付ける。
// 大名は「主家の評定」を開く側に回る。決まりは武将の画面の自領の役目（myhyojo.ts の doYaku）と一つ: 見込みは役目の式（yakume.ts）、
// 命じた者は当主（領主の画面なら主人公）。月の終わりに果たされ、首尾は記録に出て、果たした者に功績。役目は月ごとに解け、「前の月と同じ」で申し付け直せる
import { YAKU, YAKU_COST, YAKU_NAME, doYaku, type Order, type Purse, type Yaku } from './myhyojo';
import { canRule, canUse, isRyoshu, withFiefGold } from './ryoshu';
import { chance, YAKU_KIND } from './yakume';
import { addLog } from './state';
import { hasKura, teLeft, useTe } from './ryo';
import type { GameState, General } from './types';

type DX = { dyaku?: Record<string, Order>; dyakuLast?: Record<string, Order>; dyakuLog?: { turn: number; lines: string[] } };
const X = (s: GameState) => s as GameState & DX;
// 命じる者: 領主の画面なら主人公、ほかは当主
export const fromOf = (s: GameState): string | null => (isRyoshu(s) ? s.hero!.id : s.clans[s.player]?.leader ?? null);
// 役目を申し付けられる家臣: 当家の者で、城に控えている（部隊・陣中・遣わし・病でない）。当主と主人公は除く。領主の画面なら自分の家臣・与力で、領の城にいる者
export function dyakuable(s: GameState): General[] {
  const L = s.clans[s.player]?.leader, hid = s.hero?.id;
  return Object.values(s.generals).filter((g) => g.clan === s.player && g.status === 'free' && g.id !== L && g.id !== hid && !g.sick && canUse(s, g) && s.castles[g.loc] && canRule(s, s.castles[g.loc]) && (isRyoshu(s) || !g.liege))
    .sort((a, b) => b.lea + b.int + b.cha - (a.lea + a.int + a.cha));
}
export const dyakuOf = (s: GameState) => X(s).dyaku ?? {};
export const dyakuLast = (s: GameState) => X(s).dyakuLast ?? {};
export const dyakuLog = (s: GameState) => X(s).dyakuLog;
// 役目を順に替える（なし→開発→商業→…→なし）。城は、その者がいる城
export function cycle(s: GameState, gid: string): string {
  const S = X(s), cur = S.dyaku?.[gid]?.role, i = cur ? YAKU.indexOf(cur) : -1, nx = YAKU[i + 1];
  const g = s.generals[gid]; if (!g) return '';
  if (nx && !dyakuable(s).includes(g)) return `${g.name}にはいま役目を申し付けられない（部隊・陣中・遣わし・病）`;
  if (!nx) { delete S.dyaku?.[gid]; return `${g.name}の役目を解いた。`; }
  (S.dyaku ??= {})[gid] = { role: nx, castle: g.loc };
  return `${g.name}に${YAKU_NAME[nx]}を申し付けた（${s.castles[g.loc].name}）。`;
}
export function set(s: GameState, gid: string, role: Yaku | null): string {
  const S = X(s), g = s.generals[gid]; if (!g) return '';
  if (!role) { delete S.dyaku?.[gid]; return `${g.name}の役目を解いた。`; }
  if (!dyakuable(s).includes(g)) return `${g.name}にはいま役目を申し付けられない（部隊・陣中・遣わし・病）`;
  (S.dyaku ??= {})[gid] = { role, castle: g.loc };
  return `${g.name}に${YAKU_NAME[role]}を申し付けた（${s.castles[g.loc].name}）。`;
}
// 前の月と同じ役目を、いま申し付けられる者にだけ申し付け直す
export function repeat(s: GameState): number {
  const S = X(s), ok = new Set(dyakuable(s).map((g) => g.id)); let n = 0;
  for (const [gid, o] of Object.entries(S.dyakuLast ?? {})) if (ok.has(gid)) { (S.dyaku ??= {})[gid] = { role: o.role, castle: s.generals[gid].loc }; n++; }
  return n;
}
// 見込み（単発の役目。普請・徴兵・鍛錬の成長は式どおり、開発・商業・調略は成否）
export const odds = (s: GameState, g: General, role: Yaku) => chance(s, role, g, fromOf(s));
// 費えの見積もり（開発・商業は城ごとの費え）
export const costOf = (role: Yaku) => YAKU_COST[role] ?? 0;
export const kindName = (role: Yaku) => YAKU_KIND[role].name;

// 月の終わり（大名の手番の処理の中で）: 申し付けた役目を果たす。費えは家の金（領主の画面なら領の蔵）
export function dyakuMonth(s: GameState): string[] {
  const S = X(s), os = Object.entries(S.dyaku ?? {});
  S.dyaku = {};
  if (!os.length) return [];
  S.dyakuLast = Object.fromEntries(os);
  const clan = s.player, from = fromOf(s), out: string[] = [];
  withFiefGold(s, () => {
    const C = s.clans[clan];
    const te = isRyoshu(s) && hasKura(s) ? (ci: number) => { if (teLeft(s, s.castles[ci]) <= 0) return 'この城の今月の手数は尽きた'; useTe(s, ci); return null; } : undefined; // 領主の画面: 開発・商業は城の手数を使う（直の指図と同じ）
    const P: Purse = { gold: () => C.gold, pay: (n) => { C.gold -= n; }, inv: (_cost, fn) => fn(), te };
    for (const [gid, o] of os) {
      const g = s.generals[gid], c = s.castles[o.castle];
      if (!g || g.clan !== clan || g.status !== 'free' || g.loc !== o.castle || !c || c.owner !== clan) { if (g) out.push(`${g.name}: 城を離れたため、${YAKU_NAME[o.role]}は取りやめた。`); continue; }
      out.push(doYaku(s, g, o, from, clan, P));
    }
  });
  S.dyakuLog = { turn: s.turn, lines: out };
  for (const t of out) addLog(s, `役目の首尾 ― ${t}`, 'info', true);
  return out;
}

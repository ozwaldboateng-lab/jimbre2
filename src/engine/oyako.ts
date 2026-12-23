// 親子（第31段）: 父と子のつながりと、跡継ぎの筋目（嫡男 → その系統 → 次男以下 → 兄弟 → …）
import { FATHER } from '../data/fathers';
import type { GameState, General } from './types';

export const fatherOf = (g: General): string | undefined => g.father ?? FATHER[g.id];
const bornOf = (g: General) => g.born ?? 9999;
// その者の子（亡くなった子も含む。生まれ順）
export const sonsOf = (s: GameState, id: string) => Object.values(s.generals).filter((g) => fatherOf(g) === id).sort((a, b) => bornOf(a) - bornOf(b));
// 筋目の順の跡継ぎ: 嫡男、嫡男が亡ければその子、次に次男とその子…（長子相続）。ok で家にいて継げる者だけを拾う
export function lineOf(s: GameState, id: string, ok: (g: General) => boolean, depth = 0): General[] {
  if (depth > 3) return [];
  const out: General[] = [];
  for (const c of sonsOf(s, id)) { if (c.status !== 'dead' && ok(c)) out.push(c); out.push(...lineOf(s, c.id, ok, depth + 1)); }
  return out;
}
// 兄弟（同じ父の子。生まれ順、本人を除く）
export const brothersOf = (s: GameState, g: General) => { const f = fatherOf(g); return f ? sonsOf(s, f).filter((x) => x.id !== g.id) : []; };
// 当主から見た続き柄（画面の言葉）
export function kinLabel(s: GameState, lord: General | null, g: General): string | null {
  if (!lord) return null;
  if (fatherOf(g) === lord.id) { const sons = sonsOf(s, lord.id); return sons[0]?.id === g.id ? '嫡男' : `${'二三四五六七八九'[sons.indexOf(g) - 1] ?? ''}男`; }
  const f = fatherOf(g);
  if (f && fatherOf(s.generals[f] ?? ({} as General)) === lord.id) return '孫';
  if (f && f === fatherOf(lord)) return bornOf(g) < bornOf(lord) ? '兄' : '弟';
  if (fatherOf(lord) === g.id) return '父';
  return null;
}

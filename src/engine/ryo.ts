// 領の蔵（DESIGN_direct.md 3.3）: 城主（段4）から、手元の金とは別に領の蔵（金・兵糧）を持つ。内政の費えはここから。
// 武将の画面では主人公の H.kura、大名の画面（領主として治める）の間はその領（Front）の蔵。画面を移る時に中身を受け渡す
import { tierOf } from './ladder';
import type { Front, GameState } from './types';

type KX = { kura?: { gold: number; food: number }; mode?: string; id: string; gold: number; ie?: { kachu: number } };
const X = (s: GameState) => s.hero as unknown as KX;
export const RYOKURA = { TAKE_KACHU: 2, MOVE: 500 }; // 蔵から手元へ取れば家中−2（一度ごと）。出し入れは500貫ずつ
const manualFront = (s: GameState): Front | undefined => { const H = X(s); return H?.mode === 'ryoshu' ? (s.fronts ?? []).find((f) => f.manual && f.leader === H.id && !f.vacant) : undefined; };
export const hasKura = (s: GameState) => !!X(s) && s.hero!.story !== 'toshiie' && tierOf(s) >= 4 && tierOf(s) <= 7;
export function kuraGold(s: GameState): number { const f = manualFront(s); return f ? f.gold ?? 0 : X(s)?.kura?.gold ?? 0; }
export function addKura(s: GameState, n: number) { const f = manualFront(s); if (f) f.gold = (f.gold ?? 0) + n; else { const H = X(s); (H.kura ??= { gold: 0, food: 0 }).gold += n; } }
// 蔵で払う（足りなければ false）
export function payKura(s: GameState, n: number): boolean { if (kuraGold(s) < n) return false; addKura(s, -n); return true; }
// 画面を移る時の受け渡し: 武将→領主（領の蔵へ）・領主→武将（主人公の蔵へ）
export function kuraToFront(s: GameState, f: Front) { const H = X(s); if (H?.kura?.gold) { f.gold = (f.gold ?? 0) + H.kura.gold; H.kura.gold = 0; } }
export function kuraFromFront(s: GameState, f: Front) { const H = X(s); if (!H) return; (H.kura ??= { gold: 0, food: 0 }).gold += f.gold ?? 0; f.gold = 0; }
// 手元と蔵の出し入れ（500貫ずつ）。蔵から取れば家中の不満が少し上がる
export function moveKura(s: GameState, toKura: boolean): { ok: boolean; text: string } {
  const H = X(s), n = RYOKURA.MOVE;
  if (!hasKura(s)) return { ok: false, text: '城を預かってから' };
  if (toKura) { if (H.gold < n) return { ok: false, text: `手元に${n}貫がない` }; H.gold -= n; addKura(s, n); return { ok: true, text: `手元から領の蔵へ${n}貫を入れた（蔵${kuraGold(s)}貫）。` }; }
  if (kuraGold(s) < n) return { ok: false, text: `蔵に${n}貫がない` };
  addKura(s, -n); H.gold += n; if (H.ie) H.ie.kachu = Math.max(0, H.ie.kachu - RYOKURA.TAKE_KACHU);
  return { ok: true, text: `領の蔵から${n}貫を手元へ取った（家中の不満がわずかに出た・家中−${RYOKURA.TAKE_KACHU}）。` };
}

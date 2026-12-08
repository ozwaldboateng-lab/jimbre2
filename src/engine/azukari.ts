// 方面の預かり金（SPEC_v3 13.3・PLAN_v3 2-1）
// - 方面軍団長の領の蔵は「方面の蔵」。方面の城の年貢・商いの八割（fronts.ts の fiefAccounts）に加え、毎月、主家から送り（主家の直轄の城の商いの一割・1500貫まで）が入る
// - 方面の蔵から家の蔵（自分の知行）へは移せない。家の蔵から方面へ足すのはよい（私財で方面を支える）
// - 正月の評で、この一年の使いぶりを見る: 入った額の七割より多くを残して貯め込めば、主君は「預けた金を使わぬ」と見て、覚え−3・疑い+3。私財を足していれば覚え+2
import { castleCom } from './money';
import { addUtagai } from './ryoshin';
import { azuFront, ieKura } from './ryo';
import { addLog } from './state';
import type { Front, GameState } from './types';

export const AZU = { OKURI_RATE: 0.1, OKURI_MAX: 1500, HOARD: 0.7, HOARD_FAVOR: 3, HOARD_UTA: 3, ADD_FAVOR: 2, ADD: 500 };
type HX = { kura?: { gold: number; food: number }; favor: number; id: string };
const X = (s: GameState) => s.hero as unknown as HX;
export function azOf(f: Front) { return (f.azu ??= { start: f.gold ?? 0, inY: 0, okuri: 0, addY: 0 }); }
// 主家からの月々の送り（その月の額）
export function okuriOf(s: GameState): number {
  const f = azuFront(s); if (!f) return 0;
  const clan = s.generals[X(s).id].clan; if (!clan) return 0;
  const C = s.clans[clan];
  const direct = s.castles.filter((c) => c.owner === clan && !(s.fronts ?? []).some((x) => x.castles.includes(c.i)));
  return Math.max(0, Math.min(AZU.OKURI_MAX, Math.round(direct.reduce((t, c) => t + castleCom(c), 0) * AZU.OKURI_RATE), Math.floor(Math.max(0, C.gold))));
}
// 毎月（大名たちの月の処理のあと）: 送りを方面の蔵へ
export function azukariMonth(s: GameState): void {
  const f = azuFront(s); if (!f) return;
  const az = azOf(f), n = okuriOf(s); if (!n) return;
  const clan = s.generals[X(s).id].clan!;
  s.clans[clan].gold -= n; f.gold = (f.gold ?? 0) + n; az.okuri += n; az.inY += n;
}
// 家の蔵から方面の蔵へ足す（500貫ずつ）
export function addToHomen(s: GameState): { ok: boolean; text: string } {
  const f = azuFront(s), H = X(s), n = AZU.ADD;
  if (!f) return { ok: false, text: '方面を預かっていない' };
  if (ieKura(s) < n) return { ok: false, text: `家の蔵に${n}貫がない` };
  const az = azOf(f); H.kura!.gold -= n; f.gold = (f.gold ?? 0) + n; az.addY += n;
  return { ok: true, text: `家の蔵から方面の蔵へ${n}貫を足した（方面の蔵${(f.gold ?? 0).toLocaleString('ja-JP')}貫）。私財で方面を支えたことは、正月の評で主君の目に留まる。` };
}
// 正月の評: この一年の使いぶり。評の文に添える一言と、数え直し
export function azuReview(s: GameState): string {
  const f = azuFront(s); if (!f) return '';
  const az = azOf(f), H = X(s), got = az.start + az.inY + az.addY, left = f.gold ?? 0, used = Math.max(0, got - left);
  let t = `預かり金はこの一年に${az.inY.toLocaleString('ja-JP')}貫入り（主家の送り${az.okuri.toLocaleString('ja-JP')}貫）、${used.toLocaleString('ja-JP')}貫を使った。`;
  if (got > 1000 && left > got * AZU.HOARD) { H.favor = Math.max(0, H.favor - AZU.HOARD_FAVOR); addUtagai(s, AZU.HOARD_UTA); t += `預けた金を使わずに貯め込んだと見られた（覚え−${AZU.HOARD_FAVOR}・疑い+${AZU.HOARD_UTA}）。`; addLog(s, '方面の預かり金を貯め込み、主君に見咎められた。', 'info', true); }
  else if (az.addY > 0) { H.favor = Math.min(100, H.favor + AZU.ADD_FAVOR); t += `私財${az.addY.toLocaleString('ja-JP')}貫を足して方面を支えたことを、主君は買った（覚え+${AZU.ADD_FAVOR}）。`; }
  f.azu = { start: left, inY: 0, okuri: 0, addY: 0 };
  return t;
}

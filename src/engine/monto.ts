// 門徒の力（第35段）: 仏敵と法主の檄。一揆の大きさは ikki.ts（城の一向の濃さで決まる）
import { castleShu } from './shushi';
import * as R from './rules';
import { addLog, clanName } from './state';
import type { Castle, GameState } from './types';
// 門徒の後詰の呼び口（ikki.ts が入れる。循環を避けるため）
let onButteki: ((s: GameState, att: string) => void) | null = null;
export const setOnButteki = (f: (s: GameState, att: string) => void) => { onButteki = f; };
export const ikkoOf = (c: Castle) => castleShu(c).ikko;
// 仏敵: 本願寺の城を攻めてから24か月のあいだ
export const isButteki = (s: GameState, clan: string | null) => !!clan && clan !== R.IKKI_CLAN && s.butteki?.[clan] !== undefined && s.turn - s.butteki[clan] <= R.MONTO.BUTTEKI_MONTHS;
export function markButteki(s: GameState, att: string, c: Castle | null) {
  if (!c || c.owner !== R.IKKI_CLAN || att === R.IKKI_CLAN || !s.clans[R.IKKI_CLAN]?.alive) return;
  const was = isButteki(s, att);
  (s.butteki ??= {})[att] = s.turn;
  if (!was) addLog(s, `${clanName(s, att)}家が本願寺の${c.name}を攻めた。法主は${clanName(s, att)}家を仏敵と呼んだ（${R.MONTO.BUTTEKI_MONTHS}か月）。門徒の多い城が揺れる。`, 'battle', att === s.player || s.player === R.IKKI_CLAN);
  if (onButteki && s.player !== R.IKKI_CLAN) onButteki(s, att); /* 門徒の後詰: 本願寺がAIなら、檄が出せればすぐに（金は門徒が出す） */
}
export const buttekiLeft = (s: GameState, clan: string) => isButteki(s, clan) ? s.butteki![clan] + R.MONTO.BUTTEKI_MONTHS - s.turn : 0;
// 仏敵の家の城の治安（毎月）: 門徒が年貢を拒み、寄り合う
export function buttekiChian(s: GameState, c: Castle): number {
  if (!isButteki(s, c.owner)) return 0;
  const k = ikkoOf(c);
  return k >= R.MONTO.B_CHIAN_MIN ? -Math.round((k / R.MONTO.B_CHIAN_DIV) * 10) / 10 : 0;
}
export const hoshuLeft = (s: GameState) => s.hoshuAt === undefined ? 0 : Math.max(0, s.hoshuAt + R.MONTO.HOSHU_COOLDOWN - s.turn);

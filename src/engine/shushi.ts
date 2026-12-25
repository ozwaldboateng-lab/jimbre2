// 宗旨の勢力図（第34段）: 城の宗旨の濃さ。国の濃さ（data/shushi.ts）に、城ごとの切支丹（Castle.kiri）を重ねる
import { SHUSHI, SHU_ORDER, type Shu } from '../data/shushi';
import { HEXES, PROVINCES } from './map';
import type { Castle } from './types';
export type ShuKey = Shu | 'shoshu' | 'kiri';
// 国の濃さ（%）。表にない国は諸宗だけ
export function provShu(p: number): Record<ShuKey, number> {
  const v = SHUSHI[PROVINCES[p]?.id] ?? [0, 0, 0, 0, 0];
  const out = { kiri: 0, shoshu: 0 } as Record<ShuKey, number>;
  SHU_ORDER.forEach((k, i) => { out[k] = v[i]; });
  out.shoshu = Math.max(0, 100 - v.reduce((a, b) => a + b, 0));
  return out;
}
// 城の濃さ（%）: 切支丹の分だけ、ほかの宗旨をならして減らす
export function castleShu(c: Castle): Record<ShuKey, number> {
  const base = provShu(HEXES[c.hex].p), k = Math.max(0, Math.min(100, c.kiri ?? 0)), f = (100 - k) / 100;
  const out = {} as Record<ShuKey, number>;
  for (const key of Object.keys(base) as ShuKey[]) out[key] = base[key] * f;
  out.kiri = k;
  return out;
}
// 濃い順（諸宗は最後に回す）
export function shuRank(r: Record<ShuKey, number>): [ShuKey, number][] {
  return (Object.entries(r) as [ShuKey, number][]).filter(([, v]) => v > 0).sort((a, b) => (a[0] === 'shoshu' ? 1 : 0) - (b[0] === 'shoshu' ? 1 : 0) || b[1] - a[1]);
}
export const topShu = (c: Castle): [ShuKey, number] => shuRank(castleShu(c))[0] ?? ['shoshu', 100];

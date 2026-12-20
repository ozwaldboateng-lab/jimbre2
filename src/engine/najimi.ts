// 親しみやすさ（第23段）: 親しさの上がり幅に、主人公の魅力と、相手の型に合った才の係数をかける。
// 相手の型: 武力が知力より10以上高ければ武力型、知力が10以上高ければ知力型、ほかはバランス型。
// 係数 = 1 + (魅力−60)/100 + (才−60)/100（才は 武力型→主人公の武力・知力型→知力・バランス型→武力と知力の平均）。0.6〜1.6倍。
// 下がる幅にはかけない。人でない相手（商人など）は1倍
import type { GameState, General } from './types';

export const NAJIMI = { GAP: 10, BASE: 60, PER: 100, MIN: 0.6, MAX: 1.6 };
export type Kata = 'bu' | 'chi' | 'ryo';
export const KATA_NAME: Record<Kata, string> = { bu: '武力型', chi: '知力型', ryo: 'バランス型' };
export const kataOf = (g: General): Kata => (g.bra - g.int >= NAJIMI.GAP ? 'bu' : g.int - g.bra >= NAJIMI.GAP ? 'chi' : 'ryo');
// 相手 g と親しくなる係数（主人公の魅力と、相手の型に合った才）
export function relMult(s: GameState, gid: string | null | undefined): number {
  const me = s.hero ? s.generals[s.hero.id] : undefined, g = gid ? s.generals[gid] : undefined;
  if (!me || !g) return 1;
  const k = kataOf(g), sai = k === 'bu' ? me.bra : k === 'chi' ? me.int : (me.bra + me.int) / 2;
  const m = 1 + (me.cha - NAJIMI.BASE) / NAJIMI.PER + (sai - NAJIMI.BASE) / NAJIMI.PER;
  return Math.max(NAJIMI.MIN, Math.min(NAJIMI.MAX, m));
}
// 親しさの増分に係数をかける（増えるときだけ。少なくとも1は上がる）
export function relUp(s: GameState, gid: string | null | undefined, v: number): number {
  if (!(v > 0)) return v;
  return Math.max(1, Math.round(v * relMult(s, gid)));
}
// 画面の説明: 「武力型 ― 主人公の魅力と武力で 1.3倍」
export function najimiText(s: GameState, g: General): string {
  const k = kataOf(g);
  return `${KATA_NAME[k]} ― 親しくなりやすさ ${relMult(s, g.id).toFixed(1)}倍（主人公の魅力と${k === 'bu' ? '武力' : k === 'chi' ? '知力' : '武力・知力'}）`;
}

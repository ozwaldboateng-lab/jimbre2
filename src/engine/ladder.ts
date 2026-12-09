// 身分のはしご（DESIGN_ladder.md）: 身分（rank）と役割（城主・国持ち・方面軍団長・家中第一）を一本の段にまとめる。物語の外の武将で遊ぶだけ
// 段: 0 浪人・1 足軽組頭・2 足軽大将・3 侍大将・4 侍大将（城主）・5 宿老（国持ち）・6 宿老（方面軍団長）・7 家中第一の臣・8 大名
// 段は身分と役割から決まる（持ち物ではない）。城をすべて失えば、宿老でも段3（宿老格）に下がり、預け直しで戻る
import { CAREER, hasStep } from './career';
import type { GameState } from './types';
import { opens } from './shikumi';

export const TIER_NAME = ['浪人', '足軽組頭', '足軽大将', '侍大将', '侍大将（城主）', '宿老（国持ち）', '宿老（方面軍団長）', '家中第一の臣', '大名'];
export const TIER_HEI = [300, 300, 1000, 2500, 3500, 7000, 8000, 8000, 8000]; // 率いる兵の上限（今の身分＋役割の足し算を段に置き直した値）

export function tierOf(s: GameState): number {
  const H = s.hero; if (!H) return 0;
  const me = s.generals[H.id];
  if (!me?.clan) return 0;
  if (s.clans[me.clan]?.leader === me.id) return 8;
  if (me.rank >= 3) return 1;
  if (me.rank === 2) return 2;
  const shiro = hasStep(s, 'shiro');
  if (me.rank === 1) return shiro ? 4 : 3;
  if (!shiro) return 3; // 宿老格（城を失った宿老・古い保存の城なしの宿老）
  if (hasStep(s, 'hitto')) return 7;
  if (hasStep(s, 'homen')) return 6;
  return 5;
}
export function tierName(s: GameState): string {
  const t = tierOf(s), me = s.hero ? s.generals[s.hero.id] : null;
  return t === 3 && me?.rank === 0 ? '宿老格' : TIER_NAME[t];
}
// 宿老への取り立ての縛り（物語の外）: 城主で、城を一年持ち、治安60・主君との親しさ70（今の国持ちの条件。宿老に上がると一国を任される）
export function shukuroBlock(s: GameState): string | null {
  if (!opens(s, 'ladder')) return null;
  const H = s.hero!;
  if (!hasStep(s, 'shiro') || H.fuchu === undefined) return '宿老に上がるには、まず城を預かる';
  const held = H.career?.since !== undefined ? s.turn - H.career.since : 0, c = s.castles[H.fuchu];
  if (held < CAREER.KUNI_MONTHS) return `宿老に上がるには、城を一年持つ（${held}／${CAREER.KUNI_MONTHS}か月）`;
  if (c.chian < CAREER.KUNI_CHIAN) return `宿老に上がるには、${c.name}の治安${CAREER.KUNI_CHIAN}（いま${Math.round(c.chian)}）`;
  if (H.favor < CAREER.KUNI_FAVOR) return `宿老に上がるには、主君との親しさ${CAREER.KUNI_FAVOR}（いま${H.favor}）`;
  return null;
}

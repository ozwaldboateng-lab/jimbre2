// 訃報: 身近な人（寄親・寄子・家臣）が討たれる・病で亡くなる・敵に捕らわれると、月の終わりに知らせの場面（kumikake.ts の mourn）にする
// 前の月の終わりに名簿を控えておき（H.mw）、今月の終わりに見比べる。知らせたら控えから外れるので、二度は出ない
import { pushKumi } from './kumiev';
import type { GameState } from './types';

type MW = { y?: string; yk?: string[]; ks?: string[] };
type MX = { mw?: MW; yorioya?: string; yoriko?: string[]; retainers?: string[]; id: string };
export type MournRole = 'yori' | 'yoriko' | 'kashin';

// 死の訳を文に: 討死→討ち死にした・病没（○歳）→病で世を去った（○歳）・そのほか→世を去った（訳）
export const deathText = (why?: string) => !why ? '世を去った' : why.startsWith('討死') ? '討ち死にした' : why.startsWith('病没') ? `病で世を去った${why.slice(2)}` : `世を去った（${why}）`;
const WHO: Record<MournRole, string> = { yori: '寄親', yoriko: '寄子', kashin: '家臣' };
// 戻り値は月の報告に載せる一行（掛け合いを省いていても、知らせは残る）
export function mournMonth(s: GameState): string[] {
  const H = s.hero as unknown as MX | null; if (!H) return [];
  const out: string[] = [];
  const w = H.mw ?? {};
  const check = (id: string, role: MournRole) => {
    const g = s.generals[id]; if (!g) return;
    if (g.status === 'dead') { pushKumi(s, { k: 'mourn', id, kind: role, how: g.deathWhy ?? '' }); out.push(`【訃報】${WHO[role]}の${g.name}が、${deathText(g.deathWhy)}。`); }
    else if (g.status === 'captive') { pushKumi(s, { k: 'mourn', id, kind: role, how: 'captive' }); out.push(`【急報】${WHO[role]}の${g.name}が、敵に捕らえられた。`); }
  };
  if (w.y) check(w.y, 'yori');
  for (const id of w.yk ?? []) check(id, 'yoriko');
  for (const id of w.ks ?? []) check(id, 'kashin');
  // 控えを今の顔ぶれに（生きていて、捕らわれていない者だけ）
  const live = (id?: string) => !!id && !!s.generals[id] && s.generals[id].status !== 'dead' && s.generals[id].status !== 'captive';
  H.mw = { y: live(H.yorioya) ? H.yorioya : undefined, yk: (H.yoriko ?? []).filter(live), ks: (H.retainers ?? []).filter(live) };
  return out;
}

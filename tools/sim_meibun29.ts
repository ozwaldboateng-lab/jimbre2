// 第29段: 名分は降る口実にもなる。同じ相手に、名分（反撃）があるときとないときの降伏勧告の見込みを比べる
// 使い方: npx esbuild tools/sim_meibun29.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_meibun29.mjs && node <作業用>/sim_meibun29.mjs
import { newGame } from '../src/engine/setup';
import { evaluate, neighbors, clanPower } from '../src/engine/diplomacy';
import { bk, meibun } from '../src/engine/bakufu';
import * as R from '../src/engine/rules';
const s: any = newGame('oda', 'normal', 1, '1560');
const me = 'oda'; s.clans[me].gold = 1e6;
const errs: string[] = [];
let checked = 0;
for (const n of neighbors(s, me)) {
  if (meibun(s, me, n).ok) continue;
  const ratio = clanPower(s, me) / Math.max(1, clanPower(s, n));
  const a = evaluate(s, 'surrender', me, n);
  bk(s).aggr[`${n}|${me}`] = s.turn; /* 相手が攻めてきた → 反撃の名分 */
  const b = evaluate(s, 'surrender', me, n);
  delete bk(s).aggr[`${n}|${me}`];
  console.log(`${s.clans[n].name} 国力比${ratio.toFixed(1)} 名分なし ${a.ok ? Math.round(a.p * 100) + '%' : a.reason} ／ 反撃の名分 ${b.ok ? Math.round(b.p * 100) + '%' : b.reason}`);
  if (ratio >= R.KOSAN_MEIBUN.RATIO && ratio < 3 && (a.ok || !b.ok)) errs.push(`${n}: 2〜3倍は名分があるときだけ勧められるはず`);
  if (a.ok && b.ok && a.p < 0.8 && b.p > 0.02 && b.p <= a.p) /* 上限・下限に張り付いた家は除く */ errs.push(`${n}: 名分があれば見込みが上がるはず`);
  checked++;
}
if (!checked) errs.push('調べる相手がない');
console.log(errs.length ? 'NG ' + errs.join(' / ') : 'OK');

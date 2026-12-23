// 第31段: 親子と跡継ぎの筋目。当主を亡くして、誰が継ぐかを確かめる
// 使い方: npx esbuild tools/sim_oyako31.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_oyako31.mjs && node <作業用>/sim_oyako31.mjs
import { newGame } from '../src/engine/setup';
import { killGeneral } from '../src/engine/ops';
import { heirCands } from '../src/engine/katoku';
import { kinLabel } from '../src/engine/oyako';
const errs: string[] = [];
function check(sc: string, clan: string, kill: string[], want: string, note = '') {
  const s: any = newGame(clan, 'normal', 1, sc);
  if (kill.length === 1) { const L = s.generals[s.clans[clan].leader]; const c = heirCands(s, clan).slice(0, 3).map((g: any) => `${g.name}（${kinLabel(s, L, g) ?? (g.kin ? '一門' : '宿老')}）`); console.log(`  ${sc} ${s.clans[clan].name}家の跡継ぎ候補: ${c.join('・')}`); }
  for (const id of kill) killGeneral(s, s.generals[id], '病死');
  const L = s.generals[s.clans[clan].leader];
  const ok = L?.id === want;
  console.log(`${ok ? 'OK' : 'NG'} ${sc} ${kill.map((k) => s.generals[k].name).join('・')}が亡くなる → ${L?.name}${L?.genpuku !== undefined || (L?.born && s.year - L.born < 15) ? '（幼君）' : ''} ${note}`);
  if (!ok) errs.push(`${sc} ${clan}: ${L?.id} ≠ ${want}`);
}
check('1560', 'oda', ['oda_nobunaga'], 'oda_nobutada', '嫡男が幼くても継ぐ（前は叔父・兄弟が継いだ）');
check('1560', 'takeda', ['takeda_shingen'], 'takeda_yoshinobu', '嫡男');
check('1560', 'takeda', ['takeda_yoshinobu', 'takeda_shingen'], 'suwa_katsuyori', '嫡男が先に亡ければ次男以下（勝頼）');
check('1560', 'hojo', ['hojo_ujiyasu'], 'hojo_ujimasa', '');
check('1560', 'mori', ['mori_motonari'], 'mori_takamoto', '');
check('1560', 'mori', ['mori_takamoto', 'mori_motonari'], 'mori_terumoto', '嫡男の子（孫）が次男より先');
check('1560', 'shimazu', ['shimazu_takahisa'], 'shimazu_yoshihisa', '');
check('1572', 'shimazu', ['shimazu_yoshihisa'], 'shimazu_yoshihiro', '子がなければ弟');
check('1572', 'takeda', ['takeda_shingen'], 'suwa_katsuyori', '');
check('1560', 'date', ['date_harumune'], 'date_terumune', '長男（岩城親隆）は岩城家にいるので、家にいる二男');
check('1572', 'date', ['date_terumune'], 'date_masamune', '幼い嫡男');
console.log(errs.length ? 'NG ' + errs.join(' / ') : 'OK');

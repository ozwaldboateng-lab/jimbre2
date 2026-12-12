// 下剋上の確かめ（第13段）: 柴田勝家を方面軍団長にして、機運の条件・重臣たちの訴え・退ける・押込の成否（当主になる／疑われる）・敵方の重臣の出奔
// 使い方: npx esbuild tools/sim_gekoku.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_gekoku.mjs && node <作業用>/sim_gekoku.mjs
import { newGame } from '../src/engine/setup';
import * as H from '../src/engine/hero';
import * as CR from '../src/engine/career';
import * as GK from '../src/engine/gekoku';
import * as HT from '../src/engine/hitto';
import { tierOf } from '../src/engine/ladder';
const errs: string[] = [];
function setup(seed: number, hitto = false) {
  const s: any = newGame('oda', 'normal', seed, '1560');
  H.startHero(s, 'shibata_katsuie');
  const steps = (s.hero.career ??= { steps: [] }).steps; steps.push('ie');
  CR.grantShiro(s, CR.pickCastle(s)!); CR.grantKuni(s, CR.pickCastle(s, s.castles[s.hero.fuchu])!); CR.makeHomen(s); steps.push('homen'); if (hitto) steps.push('hitto');
  for (const [i, x] of s.castles.filter((x: any) => x.owner === 'imagawa').slice(0, 2).entries()) { x.owner = 'oda'; x.governor = ['niwa_nagahide', 'ikeda_tsuneoki'][i]; } // 重臣の城を足す
  return s;
}
const ripe = (s: any, mik = 1) => { const js = HT.jushinOf(s); js.forEach((g: any, i: number) => { s.hero.rel[g.id] = i < Math.ceil(js.length * mik) ? 70 : -40; }); s.hero.fame = 80; s.generals[s.hero.id].merit = 800; };
// 1) 機運が足りなければ訴えは出ない
{
  const s = setup(1);
  const st = GK.gekokuState(s);
  console.log('段', tierOf(s), '重臣', st?.all.map((g: any) => g.name).join('・'), '機運', GK.gekokuLine(s));
  if (!st) errs.push('方面軍団長で機運が出ない');
  else if (st.ripe) errs.push('はじめから機運が熟している');
  if (GK.gekokuMonth(s).length || GK.gekokuOf(s)) errs.push('機運が足りないのに訴えが出た');
  // 味方が半ばでは足りない
  ripe(s, 0.5); if (GK.gekokuState(s)!.ratio >= GK.GEKO.RATIO && HT.jushinOf(s).length > 2) errs.push('味方の割合の作り方がおかしい');
  if (GK.gekokuState(s)!.ripe) errs.push('味方が半ばで機運が熟した');
}
// 2) 熟せば訴えが出る。退ければ親しさが下がり、しばらく出ない
{
  const s = setup(2); ripe(s);
  const ls = GK.gekokuMonth(s); console.log('訴え', ls.join(''));
  if (!GK.gekokuOf(s)) errs.push('機運が熟しても訴えが出ない');
  const g0 = HT.jushinOf(s)[0], r0 = s.hero.rel[g0.id];
  console.log(GK.refuse(s));
  if (s.hero.rel[g0.id] !== r0 - GK.GEKO.REFUSE_REL) errs.push('退けても親しさが下がらない');
  for (let k = 0; k < GK.GEKO.COOL - 1; k++) { s.turn++; ripe(s); GK.gekokuMonth(s); }
  if (GK.gekokuOf(s)) errs.push('退けたあとすぐに訴えが出た');
  s.turn += 2; ripe(s); GK.gekokuMonth(s); if (!GK.gekokuOf(s)) errs.push('間を置いても訴えが出ない');
}
// 3) 押込: 何度か試して、成る時と、しくじる時の両方
let won = 0, lost = 0; const ps: number[] = [];
for (let seed = 3; seed < 43; seed++) {
  const s = setup(seed, seed % 2 === 0); ripe(s, 0.7);
  const tek = GK.gekokuState(s)!.teki.map((g: any) => g.id);
  GK.gekokuMonth(s); const p = GK.oshikomeP(s), L = s.clans.oda.leader, fav = s.hero.favor; ps.push(p);
  const r = GK.oshikome(s);
  if (r.lord) {
    won++;
    if (s.clans.oda.leader !== s.hero.id || tierOf(s) !== 8) errs.push('押込が成っても当主にならない');
    if (!s.generals[L].kin || !s.generals[L].inkyo) errs.push('旧主が隠居・一門にならない');
    if (tek.some((id: string) => s.generals[id].clan === 'oda' && (s.generals[id].on ?? 60) > 60)) errs.push('敵方の重臣の恩が下がらない');
    if (won === 1) console.log(`成った（見込み${Math.round(p * 100)}%）`, r.text);
  } else {
    lost++;
    if (s.clans.oda.leader !== L) errs.push('しくじったのに当主が替わった');
    if (s.hero.favor !== Math.max(0, fav - GK.GEKO.LOSE_FAVOR) || (s.hero.utagai ?? 0) < GK.GEKO.LOSE_UTA) errs.push('しくじっても親しさ・疑いが動かない');
    if (lost === 1) console.log(`しくじった（見込み${Math.round(p * 100)}%）`, r.text);
  }
  if (GK.gekokuOf(s)) errs.push('押込のあとも訴えが残る');
}
console.log("押込 40回", "成る", won, "しくじる", lost, "見込みの平均", Math.round(ps.reduce((a, b) => a + b, 0) / ps.length * 100) + "%");
if (!won || !lost) errs.push('押込の成否が片寄りすぎ');
// 4) 物語（利家）では開かない・城主（段4）では出ない
{
  const s: any = newGame('oda', 'normal', 5, '1560'); H.startHero(s, 'shibata_katsuie');
  (s.hero.career ??= { steps: [] }).steps.push('ie'); CR.grantShiro(s, CR.pickCastle(s)!); ripe(s);
  if (GK.gekokuState(s)) errs.push('城主の段で機運が出る');
}
console.log(errs.length ? 'NG ' + errs.join(' / ') : 'OK');
process.exit(errs.length ? 1 : 0);

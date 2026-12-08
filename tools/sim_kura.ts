// 家の蔵へ一本化（PLAN_v3 第5段）の確かめ: 古い領の蔵が家の蔵に移る・領の窓の費えも俸禄も家の蔵・領主の画面の領の蔵は家の蔵そのもの（保存して読んでも増えない）・武将の画面へ戻っても失わない
// 使い方: npx esbuild tools/sim_kura.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_kura.mjs && node <作業用>/sim_kura.mjs
import { newGame } from '../src/engine/setup';
import * as H from '../src/engine/hero';
import * as CR from '../src/engine/career';
import * as RYK from '../src/engine/ryo';
import * as RY from '../src/engine/ryoshu';
const errs: string[] = [];
const s: any = newGame('oda', 'normal', 2, '1560');
H.startHero(s, 'shibata_katsuie');
(s.hero.career ??= { steps: [] }).steps.push('ie');
CR.grantShiro(s, CR.pickCastle(s)!);
// 古いセーブ: 手元200・領の蔵1000 → 家の蔵1200
s.hero.gold = 200; s.hero.kura = { gold: 1000, food: 30 };
RYK.migrateKura(s);
console.log('家の蔵', s.hero.gold, '古い蔵', s.hero.kura);
if (s.hero.gold !== 1200 || s.hero.kura.gold !== 0 || s.hero.kura.food !== 30) errs.push('古い領の蔵が家の蔵に移らない');
// 領の窓の費え・俸禄は家の蔵
RYK.payKura(s, 100); if (s.hero.gold !== 1100 || RYK.kuraGold(s) !== 1100 || RYK.purseName(s) !== '家の蔵') errs.push('領の窓の費えが家の蔵から出ない');
if (typeof (RYK as any).moveKura === 'function') errs.push('手元と蔵の出し入れが残っている');
const g0 = s.hero.gold; H.heroMonth(s); console.log('月の終わり', g0, '→', s.hero.gold);
if (s.hero.gold <= g0 - 400) errs.push('俸禄・知行が家の蔵に入らない');
// 領主の画面: 領の蔵は家の蔵そのもの
const f = RY.toRyoshu(s);
if (!f) errs.push('領主の画面に移れない');
else {
  const a = s.hero.gold;
  console.log('領主の画面', '家の蔵', s.hero.gold, '領の蔵', f.gold, '結び', RYK.purseBound(f));
  if (f.gold !== s.hero.gold) errs.push('領の蔵と家の蔵が別になっている');
  f.gold -= 300; if (s.hero.gold !== a - 300) errs.push('領の蔵の払いが家の蔵から出ない');
  RY.withFiefGold(s, () => { s.clans[s.player].gold -= 50; }); if (s.hero.gold !== a - 350) errs.push('大名の画面の払いが家の蔵から出ない');
  // 保存して読む: 増えない
  const t: any = JSON.parse(JSON.stringify(s)); RYK.migrateKura(t);
  const tf = RY.ryoshuOf(t)!;
  console.log('読み直し', '家の蔵', t.hero.gold, '領の蔵', tf.gold, '結び', RYK.purseBound(tf));
  if (t.hero.gold !== s.hero.gold || tf.gold !== t.hero.gold || !RYK.purseBound(tf)) errs.push('保存して読むと家の蔵が狂う');
  // 武将の画面へ戻る: 家の蔵はそのまま、領の蔵は空に
  const b = s.hero.gold; RY.toHero(s);
  console.log('武将の画面へ', '家の蔵', s.hero.gold, '領の蔵', f.gold);
  if (s.hero.gold !== b || RYK.purseBound(f)) errs.push('武将の画面へ戻ると家の蔵が狂う');
}
console.log(errs.length ? 'NG\n' + errs.join('\n') : 'OK');
if (errs.length) process.exit(1);

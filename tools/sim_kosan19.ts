// 第19段の確かめ: 方面軍団長の降伏の勧め。方面の軍勢が城を囲めば・兵が多ければ見込みが上がり、方面の兵が大きく上回れば国力の不足を補う。
// 担当の外の家にも勧められる。担当の家が降れば方面の目標を果たした扱いになる
// 使い方: npx esbuild tools/sim_kosan19.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_kosan19.mjs && node <作業用>/sim_kosan19.mjs
import { newGame } from '../src/engine/setup';
import * as H from '../src/engine/hero';
import * as CR from '../src/engine/career';
import * as HS from '../src/engine/homenshin';
import * as TRI from '../src/engine/toritsugi';
import { NEIGHBORS } from '../src/engine/map';
import { clanCastles } from '../src/engine/state';
import { formArmy } from '../src/engine/ops';
import { clanPower } from '../src/engine/diplomacy';
const errs: string[] = [];
let tried = 0, won = 0, goalOk = 0, outside = 0;
for (const seed of [3, 5, 7, 9, 11, 13, 15, 17]) {
  const s: any = newGame('oda', 'normal', seed, '1560');
  H.startHero(s, 'shibata_katsuie');
  const steps = (s.hero.career ??= { steps: [] }).steps; steps.push('ie');
  CR.grantShiro(s, CR.pickCastle(s)!); CR.grantKuni(s, CR.pickCastle(s, s.castles[s.hero.fuchu])!);
  const f = CR.makeHomen(s)!; steps.push('homen'); H.heroMonth(s);
  const clan = s.generals[s.hero.id].clan, g = HS.goalOf(s);
  f.gold = 1e6; s.hero.kura = { gold: 1e6, food: 1e5 };
  const ts0 = TRI.toriTargets(s);
  if (seed === 3) console.log('取次の相手', ts0.map((t) => `${t.name}${t.kosan.ok ? Math.round(t.kosan.p * 100) + '%' : '×'}`).join('・'));
  // 担当外の家でも勧められる
  const out0 = ts0.find((t) => t.kosan.ok && g && t.clan !== g.clan);
  if (out0) outside++;
  // 小さな家を一つ選び、方面の軍勢を城の隣に置く
  const t = ts0.filter((x) => clanCastles(s, x.clan).length <= 2).sort((a, b) => Number(b.kosan.ok) - Number(a.kosan.ok))[0];
  if (!t) { console.log(seed, '小さな相手なし'); continue; }
  const c = clanCastles(s, t.clan)[0], home = s.castles[f.castles[0]];
  const gen = Object.values(s.generals).find((x: any) => x.clan === clan && x.status === 'free' && x.loc === home.i) as any ?? Object.values(s.generals).find((x: any) => x.clan === clan && x.status === 'free' && x.id !== s.hero.id) as any;
  if (gen) gen.loc = home.i;
  home.garrison = Math.max(home.garrison, 5000);
  const a = gen ? formArmy(s, clan, home, gen.id, 3000) : null;
  if (!a) { console.log(seed, '軍勢なし'); continue; }
  const p0 = t.kosan.p, ok0 = t.kosan.ok, r0 = t.kosan.reason;
  a.front = f.id; a.hex = NEIGHBORS[c.hex][0]; a.troops = 30000;
  const t1 = TRI.toriTargets(s).find((x) => x.clan === t.clan)!;
  console.log(`${seed} ${t.name}家 前 ${ok0 ? Math.round(p0 * 100) + '%' : '×' + r0} → 囲んで ${t1.kosan.ok ? Math.round(t1.kosan.p * 100) + '%' : '×' + t1.kosan.reason}（${t1.kosan.why.join('・')}）`);
  if (!t1.kosan.ok) { errs.push(`${seed}: 囲んで兵が多いのに勧められない（${t1.kosan.reason}）`); continue; }
  if (ok0 && t1.kosan.p < p0 + 0.2) errs.push(`${seed}: 囲んでも見込みが上がらない`);
  if (!t1.kosan.why.some((w) => w.includes('囲'))) errs.push(`${seed}: 囲んだ理由が出ない`);
  // 担当を囲んだ家にして、降れば目標を果たす
  s.hero.homenGoal = { castles: clanCastles(s, t.clan).map((x: any) => x.i), until: s.turn + 36, clan: t.clan };
  const fav0 = s.hero.favor;
  const r = TRI.doTori(s, t.clan, 'kosan'); tried++;
  console.log('  ', r.text.slice(0, 90));
  if (r.ok) {
    won++;
    if (clanCastles(s, t.clan).length) errs.push(`${seed}: 降ったのに城が残る`);
    if (!f.castles.includes(c.i)) errs.push(`${seed}: 降った城が方面に入らない`);
    const ls = HS.homenGoalMonth(s);
    if (ls.some((l) => l.includes('果たした'))) goalOk++; else errs.push(`${seed}: 担当の家が降ったのに目標を果たした扱いにならない（${ls.join('/')}）`);
    if (s.hero.favor <= fav0) errs.push(`${seed}: 主君との親しさが上がらない`);
  }
  if (!TRI.toriBlock(s)?.includes('月に一度')) errs.push(`${seed}: 月に一度の縛りがない`);
}
// 国力の不足を補う: 主家の国力が3倍に届かない家（1560年の斎藤家・2.6倍ほど）でも、方面の兵が相手の3倍を超え城を囲めば勧められる
{
  const s: any = newGame('oda', 'normal', 3, '1560');
  H.startHero(s, 'shibata_katsuie');
  const steps = (s.hero.career ??= { steps: [] }).steps; steps.push('ie');
  CR.grantShiro(s, CR.pickCastle(s)!); CR.grantKuni(s, CR.pickCastle(s, s.castles[s.hero.fuchu])!);
  const f = CR.makeHomen(s)!; steps.push('homen'); H.heroMonth(s);
  const clan = s.generals[s.hero.id].clan; s.hero.kura = { gold: 1e6, food: 1e5 }; f.gold = 1e6;
  const t0 = TRI.toriTargets(s).find((x) => !x.kosan.ok && x.kosan.reason.startsWith('国力'));
  if (!t0) errs.push('国力の足りない相手がいない（確かめられない）');
  else {
    const c = clanCastles(s, t0.clan)[0], home = s.castles[f.castles[0]];
    const gen = Object.values(s.generals).find((x: any) => x.clan === clan && x.status === 'free' && x.id !== s.hero.id) as any; gen.loc = home.i; home.garrison = Math.max(home.garrison, 5000);
    const a = formArmy(s, clan, home, gen.id, 3000)!; a.front = f.id; a.hex = NEIGHBORS[c.hex][0];
    const th = TRI.kosanForce(s, t0.clan).theirs; a.troops = Math.ceil(th * 3.2);
    { /* 方面の兵は多いが、主家の国力は相手の2倍ほどに（士気の低い寄せ集めで、主家の城兵も薄い） */ a.morale = 0.05; const own = clanCastles(s, clan), pTo = clanPower(s, t0.clan), rest = clanPower(s, clan) - own.reduce((n, x: any) => n + x.garrison * 0.5, 0); for (const x of own as any[]) x.garrison = Math.max(0, Math.round((pTo * 2.2 - rest) * 2 / own.length)); }
    const t1 = TRI.toriTargets(s).find((x) => x.clan === t0.clan)!;
    console.log(`国力の不足 ${t0.name}家 ${t0.kosan.reason} → 方面の兵${a.troops}（相手${th}） ${t1.kosan.ok ? Math.round(t1.kosan.p * 100) + '%' : '×' + t1.kosan.reason}（${t1.kosan.why.join('・')}）`);
    if (!t1.kosan.ok && t1.kosan.reason.startsWith('国力')) errs.push('方面の兵が大きく上回っても国力の不足を補えない');
    a.troops = Math.floor(th * 1.5); const t2 = TRI.toriTargets(s).find((x) => x.clan === t0.clan)!;
    if (t2.kosan.ok && t2.kosan.why.some((w) => w.includes('補う'))) errs.push('兵が少ないのに国力の不足を補ってしまう');
  }
}
console.log(`勧めた ${tried} 降った ${won} 目標を果たした ${goalOk} 担当外にも勧められた ${outside}`);
if (!won) errs.push('一度も降らない');
if (!outside) errs.push('担当外の家に勧められない');
console.log(errs.length ? 'NG' : 'OK', errs);

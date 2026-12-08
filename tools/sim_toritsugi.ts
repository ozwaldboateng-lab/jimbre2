// 取次の確かめ（PLAN_v3 2-3）: 柴田勝家を方面軍団長にして、方面の近くの弱った家に降伏を勧め、城が方面に入るか。和睦は主君の許しを経るか
// 使い方: npx esbuild tools/sim_toritsugi.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_toritsugi.mjs && node <作業用>/sim_toritsugi.mjs
import { newGame } from '../src/engine/setup';
import * as H from '../src/engine/hero';
import * as CR from '../src/engine/career';
import * as RY from '../src/engine/ryo';
import * as TR from '../src/engine/toritsugi';
import { clanCastles } from '../src/engine/state';
const s: any = newGame('oda', 'normal', 1, '1560');
H.startHero(s, 'shibata_katsuie');
const errs: string[] = [];
const steps = (s.hero.career ??= { steps: [] }).steps; steps.push('ie');
CR.grantShiro(s, CR.pickCastle(s)!); CR.grantKuni(s, CR.pickCastle(s, s.castles[s.hero.fuchu])!);
console.log('国持ちの時', TR.toriBlock(s)); if (!TR.toriBlock(s)) errs.push('方面より前に取次ができてしまう');
const f = CR.makeHomen(s)!; steps.push('homen'); f.gold = 5000;
console.log('方面', f.castles.map((i: number) => s.castles[i].name).join('・'), '取次', TR.toriBlock(s));
const ts = TR.toriTargets(s);
for (const t of ts) console.log(' 相手', t.name, t.castles + '城', '降伏', t.kosan.ok, t.kosan.p.toFixed(2), t.kosan.reason, '和睦', t.waboku.ok, t.waboku.p.toFixed(2), '許し', t.waboku.lord.toFixed(2), t.waboku.reason);
if (!ts.length) errs.push('取次の相手がいない');
// 一番小さい家を弱らせて、降伏を勧める
const t0 = ts[0]; const tc = t0?.clan;
if (tc) {
  for (const c of clanCastles(s, tc)) c.garrison = 50;
  for (const a of Object.values(s.armies) as any[]) if (a.clan === tc) a.troops = 10;
  const t1 = TR.toriTargets(s).find((x) => x.clan === tc)!; console.log('弱らせた後', t1.name, '降伏', t1.kosan.ok, t1.kosan.p.toFixed(2), t1.kosan.reason);
  const n0 = f.castles.length, want = clanCastles(s, tc).map((c: any) => c.i);
  let ok = false;
  for (let i = 0; i < 40 && !ok; i++) { s.hero.toriAt = undefined; s.dipTried = {}; const g0 = f.gold; const r = TR.doTori(s, tc, 'kosan'); if (i < 3 || r.ok) console.log(' 勧め', r.text); if (!r.ok && f.gold !== g0 - TR.TORI.COST.kosan && !r.text.includes('要る')) errs.push('費えが方面の蔵から出ない'); ok = r.ok; f.gold = Math.max(f.gold, 3000); }
  if (!ok) errs.push('弱った家が40回勧めても降らない');
  else {
    console.log('方面の城', n0, '→', f.castles.length, f.castles.map((i: number) => s.castles[i].name).join('・'));
    if (!want.every((i: number) => f.castles.includes(i))) errs.push('降った家の城が方面に入らない');
    if (want.some((i: number) => s.castles[i].owner !== s.player)) errs.push('降った家の城が主家のものにならない');
    if ((s.fronts ?? []).some((x: any) => x !== f && x.castles.some((i: number) => want.includes(i)))) errs.push('降った家の領が別の軍団に残る');
    const ys = Object.values(s.generals).filter((g: any) => g.kunishu) as any[]; console.log('国衆', ys.map((g) => `${g.name}(与力:${g.yoriki === s.hero.id})`).join('・'));
    if (!ys.length || ys.some((g) => g.yoriki !== s.hero.id)) errs.push('降った当主・家臣が方面の与力にならない');
  }
  s.hero.toriAt = undefined; if (TR.doTori(s, tc, 'kosan').ok) errs.push('滅んだ家にまた勧められる');
}
// 月に一度
s.hero.toriAt = s.turn; if (!TR.toriBlock(s)) errs.push('取次が月に二度できる');
// 和睦: 主君の許しを経る
const w = TR.toriTargets(s).find((x) => x.waboku.ok);
if (w) {
  let seen = { lordNo: 0, ok: 0, no: 0 };
  for (let i = 0; i < 30; i++) { s.hero.toriAt = undefined; s.dipTried = {}; s.treaties = s.treaties.filter((t: any) => !(t.a === w.clan || t.b === w.clan)); f.gold = 3000; const r = TR.doTori(s, w.clan, 'waboku'); if (r.text.includes('許されなかった')) seen.lordNo++; else if (r.ok) seen.ok++; else seen.no++; }
  console.log('和睦', w.name, JSON.stringify(seen));
  if (!seen.lordNo) errs.push('主君の許しが出ないことがない');
  if (!seen.ok) errs.push('和睦が一度もまとまらない');
} else console.log('和睦できる相手がいない');
console.log(errs.length ? 'NG\n' + errs.join('\n') : 'OK');

// 席次と献策の確かめ（PLAN_v3 2-7）: 国持ちの柴田勝家が武将の画面で献策し、通れば席次の点が上がる・正月に席次が改まる・方面軍団長は席次が上の半分から
// 使い方: npx esbuild tools/sim_seki.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_seki.mjs && node <作業用>/sim_seki.mjs
import { newGame } from '../src/engine/setup';
import * as H from '../src/engine/hero';
import * as CR from '../src/engine/career';
import * as RHY from '../src/engine/ryohyojo';
import * as SH from '../src/engine/ryoshin';
const s: any = newGame('oda', 'normal', 1, '1560');
H.startHero(s, 'shibata_katsuie');
const errs: string[] = [];
const steps = (s.hero.career ??= { steps: [] }).steps; steps.push('ie');
CR.grantShiro(s, CR.pickCastle(s)!);
console.log('城主で献策', RHY.heroKensakuBlock(s)); if (!RHY.heroKensakuBlock(s)) errs.push('城主で献策できてしまう');
CR.grantKuni(s, CR.pickCastle(s, s.castles[s.hero.fuchu])!);
console.log('国持ちで献策', RHY.heroKensakuBlock(s));
const hs = SH.sekiHolders(s); console.log('城持ち', hs.map((x: any) => `${x.g.name}:${x.v.toFixed(1)}`).join('・'));
const v0 = hs.find((x: any) => x.g.id === s.hero.id)!.v;
let ok = 0, ng = 0;
for (let i = 0; i < 20; i++) {
  s.turn += 1; s.clans.oda.kensaku = undefined;
  const tp = RHY.heroKensakuTopic(s, SH.kenObjector); if (!tp) continue;
  const c = tp.k.topic === 'target' ? (tp.k.choices[0] ?? 'none') : tp.k.choices[0];
  const r = RHY.heroKensaku(s, c as string); if (i < 3) console.log(' ', r.text); r.ok ? ok++ : ng++;
  if (RHY.heroKensaku(s, c as string).ok) errs.push('献策が月に二度できる');
}
console.log('通った', ok, '退けられた', ng, 'kenOk', s.hero.kenOk, 'kenNg', s.hero.kenNg);
const v1 = SH.sekiHolders(s).find((x: any) => x.g.id === s.hero.id)!.v;
console.log('席次の点', v0.toFixed(1), '→', v1.toFixed(1)); if (ok > ng && v1 <= v0) errs.push('献策が通っても席次の点が上がらない');
// 正月に改まる
s.month = 5; s.hero.sekiY = { seki: 9, of: 9 }; SH.sekiMonth(s, false); if (SH.sekiOf(s).seki !== 9) errs.push('正月でないのに席次が改まる');
s.month = 1; const m = SH.sekiMonth(s, false); console.log('正月', JSON.stringify(SH.sekiOf(s)), m.join('')); if (SH.sekiOf(s).seki === 9 && SH.sekiOf(s).of !== 9) errs.push('正月に席次が改まらない');
// 方面: 席次が下の半分なら任じられない
s.hero.sekiY = { seki: 9, of: 10 }; if (SH.sekiUpper(s)) errs.push('下の半分でも上の半分とされる');
s.hero.favor = 95; s.hero.retainers = [Object.values(s.generals).find((g: any) => g.status === 'ronin')!.id];
CR.careerMonth(s); console.log('下の半分で', steps.includes('homen') ? '方面になった' : '方面にならない');
if (steps.includes('homen')) errs.push('席次が下の半分でも方面軍団長になる');
s.hero.sekiY = { seki: 1, of: 10 }; CR.careerMonth(s); console.log('上の半分で', steps.includes('homen') ? '方面になった' : '方面にならない');
console.log(errs.length ? 'NG\n' + errs.join('\n') : 'OK');

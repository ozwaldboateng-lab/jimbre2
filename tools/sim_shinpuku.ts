// 与力の心服の確かめ（PLAN_v3 2-2）: 方面軍団長の与力の心服を変えて、渋る・病と称して陣触に応じない、が出るか
// 使い方: npx esbuild tools/sim_shinpuku.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_shinpuku.mjs && node <作業用>/sim_shinpuku.mjs
import { newGame } from '../src/engine/setup';
import * as H from '../src/engine/hero';
import * as CR from '../src/engine/career';
import * as RS from '../src/engine/ryoshu';
import * as HS from '../src/engine/homenshin';
import * as SP from '../src/engine/shinpuku';
import * as JB from '../src/engine/jinbure';
const s: any = newGame('oda', 'normal', 3, '1560');
H.startHero(s, 'shibata_katsuie');
const steps = (s.hero.career ??= { steps: [] }).steps; steps.push('ie');
CR.grantShiro(s, CR.pickCastle(s)!); CR.grantKuni(s, CR.pickCastle(s, s.castles[s.hero.fuchu])!);
CR.makeHomen(s)!; steps.push('homen'); RS.toRyoshu(s);
const ys = HS.yorikiOf(s); const errs: string[] = [];
console.log('与力', ys.map((g: any) => `${g.name}:心服${SP.shinOf(s, g)}`).join(' '));
if (!ys.length) errs.push('与力がいない');
// 心服を低く・中ほどに
ys.forEach((g: any, i: number) => { s.hero.rel[g.id] = i % 2 ? 40 : 0; g.on = i % 2 ? 50 : 10; });
let byo = 0, shibu = 0;
for (let k = 0; k < 40; k++) { s.turn++; const out = SP.shinMonth(s, ys); byo += s.hero.shinFx.byo.length; shibu += s.hero.shinFx.shibu.length; if (k === 0) console.log(out.join(' ')); }
console.log('40か月で 病', byo, '渋る', shibu, '| 心服', ys.map((g: any) => SP.shinOf(s, g)).join(','));
if (!byo || !shibu) errs.push('渋る・病が出ない');
// 病と称した与力の名簿は陣触できない
const low = ys.find((g: any) => SP.shinOf(s, g) < SP.SHIN.LOW);
if (low) {
  s.hero.shinFx = { turn: s.turn, shibu: [], byo: [low.id] };
  const camp = Object.values(s.camps ?? {}).find((a: any) => a.main === low.id) as any;
  const why = camp ? JB.musterBlock(s, camp, false) : SP.shinMusterBlock(s, low.id);
  console.log('陣触', low.name, why); if (!why?.includes('病と称して')) errs.push('病と称した与力に陣触ができてしまう');
}
// 心服の高い与力は渋らない
ys.forEach((g: any) => { s.hero.rel[g.id] = 100; g.on = 100; });
let hi = 0; for (let k = 0; k < 30; k++) { s.turn++; SP.shinMonth(s, ys); hi += s.hero.shinFx.byo.length + s.hero.shinFx.shibu.length; }
console.log('心服の高い与力が渋った数', hi); if (hi) errs.push('心服の高い与力が渋る');
console.log(errs.length ? 'NG\n' + errs.join('\n') : 'OK');

// 方面の預かり金の確かめ（PLAN_v3 2-1）: 柴田勝家を方面軍団長にして、送りが方面の蔵に入るか・家の蔵へ移せないか・足せるか・正月の評の使いぶり
// 使い方: npx esbuild tools/sim_azukari.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_azukari.mjs && node <作業用>/sim_azukari.mjs
import { newGame } from '../src/engine/setup';
import { endTurn } from '../src/engine/game';
import { runClanAI } from '../src/engine/ai';
import * as H from '../src/engine/hero';
import * as CR from '../src/engine/career';
import * as RY from '../src/engine/ryo';
import * as RS from '../src/engine/ryoshu';
import * as AZ from '../src/engine/azukari';
import * as HS from '../src/engine/homenshin';
const s: any = newGame('oda', 'normal', 1, '1560');
H.startHero(s, 'shibata_katsuie');
const steps = (s.hero.career ??= { steps: [] }).steps; steps.push('ie');
CR.grantShiro(s, CR.pickCastle(s)!); CR.grantKuni(s, CR.pickCastle(s, s.castles[s.hero.fuchu])!);
s.hero.kura = { gold: 3000, food: 0 };
const f = CR.makeHomen(s)!; steps.push('homen');
const errs: string[] = [];
const show = (l: string) => console.log(l, '方面の蔵', f.gold, '家の蔵', RY.ieKura(s), '手元', s.hero.gold, '送り', AZ.okuriOf(s), 'azu', JSON.stringify(f.azu ?? null));
show('任じた時');
if (RY.azuFront(s) !== f) errs.push('方面の蔵にならない');
if (RY.kuraGold(s) !== f.gold) errs.push('領の窓の蔵が方面の蔵でない');
const out = RY.moveKura(s, false); console.log('蔵から手元へ', out.text); if (out.ok) errs.push('方面の蔵から手元へ取れてしまう');
const g0 = f.gold!; const add = AZ.addToHomen(s); console.log('足す', add.text); if (!add.ok || f.gold !== g0 + AZ.AZU.ADD || RY.ieKura(s) !== 2500) errs.push('家の蔵から足せない');
// 画面を移っても混ざらない
RS.toRyoshu(s); show('大名の画面へ'); if (RY.ieKura(s) !== 2500) errs.push('大名の画面へ移る時に家の蔵が方面に混ざる');
for (let m = 0; m < 3; m++) { const b = f.gold!; await runClanAI(s, s.player); await endTurn(s); s.over = null; s.scenes = []; s.events = []; show(`${s.year}/${s.month}`); if (!(f.azu && f.azu.okuri > 0)) errs.push('送りが入らない'); void b; }
s.hero.out = true; show('城下へ出る'); if (RY.kuraGold(s) !== f.gold) errs.push('城下でも方面の蔵を使わない');
// 正月の評: 貯め込み
s.hero.out = undefined; const H0: any = s.hero; H0.hrev = { turn: s.turn - 12, took: 1, goalTook: 1, lost: 0, koku0: 0, snap: {}, best: 0, scold: 0 };
f.azu = { start: 0, inY: 5000, okuri: 1000, addY: 0 }; f.gold = 4800; s.month = 1; const fav0 = H0.favor;
const rv = HS.homenReview(s); console.log('評', rv.join(' ')); if (!rv.join('').includes('貯め込んだ') || H0.favor >= fav0 + 10) errs.push('貯め込みが評に出ない');
// 領を解けば、方面の蔵は主家へ返る
const cg = s.clans.oda.gold, left = f.gold; RS.toHero(s); console.log('領を解く', '主家の金', cg, '→', s.clans.oda.gold, '家の蔵', RY.ieKura(s)); if (s.clans.oda.gold !== cg + left || RY.ieKura(s) !== 2500) errs.push('領を解いた時、方面の蔵が主家へ返らない');
console.log(errs.length ? 'NG\n' + errs.join('\n') : 'OK');

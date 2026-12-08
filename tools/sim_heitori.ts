// 兵の取り合いと疑いの確かめ（PLAN_v3 2-4）: 応じれば主君との親しさ+、断ればほかの方面軍団長が評で得をする。疑いの種が一つの関数から出るか
// 使い方: npx esbuild tools/sim_heitori.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_heitori.mjs && node <作業用>/sim_heitori.mjs
import { newGame } from '../src/engine/setup';
import * as H from '../src/engine/hero';
import * as CR from '../src/engine/career';
import * as RS from '../src/engine/ryoshu';
import * as HS from '../src/engine/homenshin';
import * as RSH from '../src/engine/ryoshin';
const s: any = newGame('oda', 'normal', 1, '1560');
H.startHero(s, 'shibata_katsuie');
const errs: string[] = [];
const steps = (s.hero.career ??= { steps: [] }).steps; steps.push('ie');
CR.grantShiro(s, CR.pickCastle(s)!); CR.grantKuni(s, CR.pickCastle(s, s.castles[s.hero.fuchu])!);
const f = CR.makeHomen(s)!; steps.push('homen');
RS.toRyoshu(s); console.log('大名の画面', s.hero.mode, HS.isHomen(s));
// ほかの方面軍団長を一人立てる
const clan = s.generals[s.hero.id].clan, other = Object.values(s.generals).find((g: any) => g.clan === clan && g.id !== s.hero.id && g.id !== s.clans[clan].leader && !g.kin && g.status !== 'dead') as any;
const free = s.castles.find((c: any) => c.owner === 'imagawa'); free.owner = clan; // 張り合う方面の城（作りもの）
s.fronts.push({ id: 99, leader: other.id, castles: [free.i], policy: 'defend', target: null, seat: free.i, gold: 0, food: 0 });
const L = s.clans[clan].leader;
// 応じる
s.hero.shinEv = { kind: 'hei', turn: s.turn, need: 500 }; const r0 = s.hero.rel[L] ?? 0, fv0 = s.hero.favor;
console.log('応じる', HS.heiObey(s)); if ((s.hero.rel[L] ?? 0) <= r0 || s.hero.favor <= fv0) errs.push('応じても主君との親しさ・覚えが上がらない');
// 断る
const sc0 = HS.reviewScore(s); void sc0; s.hero.shinEv = { kind: 'hei', turn: s.turn, need: 500 }; const m0 = other.merit, u0 = RSH.utagaiOf(s);
const rt = HS.heiRefuse(s); console.log('断る', rt);
if (!rt.includes(other.name) || other.merit <= m0) errs.push('断った時、ほかの方面軍団長が得をしない');
if (s.hero.hrev.snap[99] !== 1 - HS.HOMEN.HEI_RIVAL) errs.push('評でほかの方面の働きに足されない');
if (RSH.utagaiOf(s) <= u0) errs.push('断っても疑いが積もらない');
// 疑いの種
let u = HS.homenUtagaiOf(s); console.log('疑いの種（初め）', JSON.stringify(u));
f.gold = 50000; u = HS.homenUtagaiOf(s); console.log('貯め込み', JSON.stringify(u)); if (!u.why.some((w) => w.includes('貯まりすぎ'))) errs.push('預かり金の貯めすぎが疑いの種にならない');
for (const g of HS.yorikiOf(s)) s.hero.rel[g.id] = 100; u = HS.homenUtagaiOf(s); console.log('心服', HS.yorikiOf(s).length, JSON.stringify(u)); if (HS.yorikiOf(s).length >= HS.UTA.SHIN_N && !u.why.some((w) => w.includes('心服'))) errs.push('与力の心服の偏りが疑いの種にならない');
const big = s.castles.filter((c: any) => c.owner === clan && !(s.fronts ?? []).some((x: any) => x.castles.includes(c.i)) && c.i !== s.generals[L].loc); for (const c of big) f.castles.push(c.i);
u = HS.homenUtagaiOf(s); console.log('大きい方面', JSON.stringify(u)); if (!u.why.some((w) => w.includes('直轄'))) errs.push('方面が直轄より大きいのが疑いの種にならない');
const u1 = RSH.utagaiOf(s); HS.homenMonth(s); console.log('一月で疑い', u1, '→', RSH.utagaiOf(s)); if (RSH.utagaiOf(s) <= u1 - 5) errs.push('月の疑いの積もりが効かない');
console.log(errs.length ? 'NG\n' + errs.join('\n') : 'OK');

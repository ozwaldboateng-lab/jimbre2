// 役目の確かめ（PLAN_v3 第3段）: 小役・主命・自領の役目・領の指図・取次が、一つの役目の列（yakumeOf）に並び、
// 見込みは一つの式（向いた能力・技能・親しさ・自ら直に）で動く
// 使い方: npx esbuild tools/sim_yakume.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_yakume.mjs && node <作業用>/sim_yakume.mjs
import { newGame } from '../src/engine/setup';
import * as H from '../src/engine/hero';
import * as CR from '../src/engine/career';
import * as TB from '../src/engine/taba';
import * as MY from '../src/engine/myhyojo';
import * as RY from '../src/engine/ryo';
import * as YK from '../src/engine/yakume';
const errs: string[] = [];
const s: any = newGame('oda', 'normal', 2, '1560');
H.startHero(s, 'shibata_katsuie');
const steps = (s.hero.career ??= { steps: [] }).steps; steps.push('ie');
CR.grantShiro(s, CR.pickCastle(s)!);
const me = s.generals[s.hero.id], L = s.clans.oda.leader;
// 式: 能力・親しさ・自ら直にで上がる
const g0 = { ...me, int: 40, cha: 40 }, g1 = { ...me, int: 90, cha: 90 };
const pLow = YK.chance(s, 'choryaku', g0 as any, L), pHigh = YK.chance(s, 'choryaku', g1 as any, L), pJiki = YK.chance(s, 'choryaku', g1 as any, L, { jiki: true });
s.hero.rel[L] = 0; const r0 = YK.chance(s, 'teisatsu', me, L); s.hero.rel[L] = 100; const r1 = YK.chance(s, 'teisatsu', me, L);
console.log('調略の見込み 能力40/90/自ら', pLow.toFixed(2), pHigh.toFixed(2), pJiki.toFixed(2), '偵察 親しさ0/100', r0.toFixed(2), r1.toFixed(2));
if (!(pLow < pHigh && pHigh < pJiki)) errs.push('能力・自ら直にで見込みが上がらない');
if (!(r0 < r1)) errs.push('命じた者との親しさが効かない');
if (YK.chance(s, 'negaeri', g0 as any, null) < YK.YK.MIN || YK.chance(s, 'tsukaiban', g1 as any, L, { jiki: true, extra: 5 }) > YK.YK.MAX) errs.push('見込みが5%〜95%に収まらない');
// 主命（大役）
const q = H.makeQuest(s); if (q) { s.hero.quest = { ...q, from: L }; }
// 小役
s.hero.town = s.generals[L].loc; s.hero.field = false; s.hero.jun = 0;
const th = TB.tabaHyojo(s); console.log('小役', th.slice(0, 120));
// 自領の役目
const kr = MY.orderable(s)[0]?.id; /* 小役に当たっていない家臣 */ if (kr) console.log(MY.cycle(s, kr));
// 領の指図（自ら直に）
const ci = RY.domainCastles(s)[0]?.i; if (ci !== undefined) console.log(RY.doSashi(s, ci, 'mimawari').text.slice(0, 60));
const ys = YK.yakumeOf(s);
for (const y of ys) console.log(' ', YK.SRC_NAME[y.src], YK.yakumeText(s, y));
if (q && !ys.some((y) => y.rank === 'dai' && y.where === 'quest' && y.from === L)) errs.push('主命が大役として並ばない');
if (TB.tabaOf(s)?.items.length && !ys.some((y) => y.where === 'taba' && y.from === L)) errs.push('小役が主君からの役目として並ばない');
if (kr && !ys.some((y) => y.src === 'jibun' && y.to === kr)) errs.push('自領の役目が並ばない');
if (ci !== undefined && !ys.some((y) => y.src === 'jiki' && y.kind === 'chian')) errs.push('領の指図が自ら直にの役目として並ばない');
// 小役の首尾は役目の式で（多く回して、見込みどおりの割合になるか）
let ok = 0, n = 0; const g = Object.values(s.generals).find((x: any) => x.clan === 'oda' && x.id !== me.id && x.id !== L) as any;
const p = YK.chance(s, 'teisatsu', g, s.hero.id);
const rel0 = s.hero.rel[g.id] ?? 0; for (let k = 0; k < 400; k++) { s.hero.rel[g.id] = rel0; s.hero.taba = { turn: s.turn, items: [{ id: 1, kind: 'teisatsu', castle: 0, need: 1, done: 0, until: s.turn + 5, long: false, who: g.id }], rep: [], seq: 2, at: s.turn }; TB.tabaMonth(s); n++; if (s.hero.taba.rep[0]?.ok) ok++; }
console.log('小役の偵察 見込み', p.toFixed(2), '実際', (ok / n).toFixed(2));
if (Math.abs(ok / n - p) > 0.08) errs.push('小役の首尾が役目の式の見込みと合わない');
console.log(errs.length ? 'NG\n' + errs.join('\n') : 'OK');

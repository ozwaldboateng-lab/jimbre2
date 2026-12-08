// 第8段の確かめ（舌戦）: 三すくみ・気勢の傾き・味方の口添え・決着が見込みの振りに渡る・目通りと詰問の場面から舌戦へ
// 使い方: npx esbuild tools/sim_zessen.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_zessen.mjs && node <作業用>/sim_zessen.mjs
import { newGame } from '../src/engine/setup';
import * as H from '../src/engine/hero';
import * as ZS from '../src/engine/zessen';
import * as RK from '../src/engine/roninkake';
import * as KK from '../src/engine/kumikake';
import '../src/engine/zessenUse';
import { lordHere } from '../src/engine/career';
import * as KEI from '../src/engine/keiryaku';
import * as BN from '../src/engine/ban';
const errs: string[] = [];
const s: any = newGame('oda', 'normal', 2, '1560');
H.startHero(s, 'shibata_katsuie');
const me = s.generals[s.hero.id], L = s.generals[s.clans[me.clan].leader];
// 三すくみ
if (ZS.BEATS.shucho !== 'chohatsu' || ZS.BEATS.chohatsu !== 'hanron' || ZS.BEATS.hanron !== 'shucho') errs.push('三すくみが違う');
// 気勢の傾き: 見込みが高いほど自分の気勢が高い
const z1 = ZS.begin(s, { kind: 'ken', p: 0.8, foe: L.id })!; const z2 = ZS.begin(s, { kind: 'ken', p: 0.2, foe: L.id })!;
console.log('見込み0.8', z1.me, z1.fo, '見込み0.2', z2.me, z2.fo);
if (!(z1.me > z1.fo && z2.me < z2.fo)) errs.push('見込みで気勢が傾かない');
// 構えを読めば勝ちやすい: 相手の好む手に勝つ手を打ち続けた時と、負ける手を打ち続けた時
const play = (good: boolean, n: number) => { let w = 0; for (let i = 0; i < n; i++) { const z = ZS.begin(s, { kind: 'ken', p: 0.5, foe: L.id })!; const beat = (Object.keys(ZS.BEATS) as ZS.Te[]).find((t) => ZS.BEATS[t] === z.lean)!; const lose = ZS.BEATS[z.lean]; if (ZS.autoPlay(s, () => (good ? beat : lose))) w++; s.hero.zs = null; } return w / n; };
const pg = play(true, 200), pb = play(false, 200); console.log('構えを読む勝率', pg, '逆を打つ勝率', pb);
if (!(pg > 0.65 && pb < 0.3)) errs.push('構えを読んでも勝ちやすくならない');
// 味方の口添え: 相手の気勢を必ず削り、一度だけ
const ally: any = Object.values(s.generals).find((g: any) => g.clan === me.clan && g.id !== me.id && g.id !== L.id);
const z3 = ZS.begin(s, { kind: 'ken', p: 0.5, foe: L.id, allies: [ally.id] })!; const f0 = z3.fo, m0 = z3.me;
ZS.step(s, `ally:${ally.id}`); if (z3.fo !== f0 - ZS.ZS.ALLY || z3.me !== m0) errs.push('口添えが効かない');
if (ZS.step(s, `ally:${ally.id}`)) errs.push('口添えが二度使える');
if (ZS.choicesOf(s, z3).some((c) => c.id.startsWith('ally:'))) errs.push('使った口添えが札に残る');
s.hero.zs = null;
// zRoll: 舌戦の勝ち負けがあればそれ、なければ見込み
s.hero.zForce = true; if (!ZS.zRoll(s, 0)) errs.push('勝ちが渡らない'); if (s.hero.zForce !== undefined) errs.push('勝ち負けが残る');
s.hero.zForce = false; if (ZS.zRoll(s, 1)) errs.push('負けが渡らない');
// 詰問の申し開き: 場面の選択から舌戦へ、決着で疑いが動く
s.hero.mode = 'ryoshu'; s.hero.utagai = 60;
let bs = KK.choose(s, 'k_r_kitsu', 'seishi'); const ask = bs.find((b: any) => b.ask === 'z_te');
console.log('詰問 →', bs.map((b: any) => b.text.slice(0, 30)).join(' / '));
if (!ask) errs.push('詰問から舌戦にならない');
else {
  let n = 0; while (ZS.current(s) && n++ < 10) { const z = ZS.current(s)!; const beat = (Object.keys(ZS.BEATS) as ZS.Te[]).find((t) => ZS.BEATS[t] === z.lean)!; bs = KK.choose(s, 'z_te', beat); }
  console.log('決着', bs.map((b: any) => b.text.slice(0, 40)).join(' / '));
  const t = (await import('../src/engine/ryokake')).takeLast(); console.log('結果', t, '疑い', s.hero.utagai);
  if (!t || !/申し開き/.test(t)) errs.push('詰問の舌戦の決着が申し開きに渡らない');
}
// 目通り: 浪人になって当主のいる城下で
const r: any = newGame('oda', 'normal', 2, '1560');
H.startHero(r, 'niwa_nagahide');
const rm = r.generals[r.hero.id]; rm.clan = null; rm.status = 'hero'; r.hero.retainers = [];
const lc: any = Object.values(r.clans).find((C: any) => C.alive && C.leader && r.generals[C.leader].loc !== undefined);
r.hero.town = r.generals[lc.leader].loc; r.hero.hex = r.castles[r.hero.town].hex;
if (!lordHere(r)) errs.push('当主のいる城下に出られない');
else {
  const mb = RK.meetBeats(r); const q = mb.find((b: any) => b.ask === 'r_mon');
  let b2 = RK.choose(r, 'r_mon', q!.choices![0].id);
  if (!b2.some((b: any) => b.ask === 'z_te')) errs.push('目通りから舌戦にならない');
  let n = 0; while (ZS.current(r) && n++ < 10) b2 = RK.choose(r, 'z_te', 'shucho');
  const t = RK.takeLast(); console.log('目通りの結果', t);
  if (!t) errs.push('目通りの舌戦の決着が仕官に渡らない');
}
// 計略は一つの決まり（keiryaku.ts）: 盤の虚報・合戦の虚報・調略・物見の見破りが、これまでの式と同じ値
const old = (p0: number, lo: number, hi: number, a: number, d: number, x = 0) => Math.max(lo, Math.min(hi, p0 + (a - d) / 100 + x));
for (const [a, d] of [[90, 30], [60, 60], [40, 95], [75, 50]]) {
  if (KEI.keiChance('kyoho', 'ban', a, d) !== old(0.4, 0.1, 0.8, a, d)) errs.push('盤の虚報の見込みが変わった');
  if (KEI.keiChance('kyoho', 'kassen', a, d, 0.1) !== old(0.25, 0.1, 0.6, a, d, 0.1)) errs.push('合戦の虚報の見込みが変わった');
  if (KEI.keiChance('choryaku', 'kassen', a, d, 0.05) !== old(0.15, 0.05, 0.6, a, d, 0.05)) errs.push('調略の見込みが変わった');
  if (KEI.keiChance('minuku', 'kassen', a, d) !== old(0.3, 0.1, 0.7, a, d)) errs.push('見破りの見込みが変わった');
}
if (KEI.kyohoUses(59) !== 0 || KEI.kyohoUses(60) !== 1 || KEI.kyohoUses(90) !== 3 || KEI.choUses(80) !== 2) errs.push('計略の回数が変わった');
const pa: any = { int: 80 }, pd: any = { int: 40 }; if (BN.kyohoChance(pa, pd) !== KEI.keiChance('kyoho', 'ban', 80, 40)) errs.push('盤が計略の決まりを呼んでいない');
console.log(errs.length ? 'NG\n' + errs.join('\n') : 'OK');
if (errs.length) process.exit(1);

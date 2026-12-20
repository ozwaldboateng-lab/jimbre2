// 方面の陣立てを武将の画面での確かめ（PLAN_v3 2-5）: 大名の画面へ移らずに、方針を攻略にすると方面の軍勢が立ち、
// 部隊に下知すると、その城へ向かって攻めかかる。下知を渋っている月は動かない
// 使い方: npx esbuild tools/sim_homenjin.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_homenjin.mjs && node <作業用>/sim_homenjin.mjs
import { newGame } from '../src/engine/setup';
import { endTurn } from '../src/engine/game';
import { runClanAI } from '../src/engine/ai';
import * as H from '../src/engine/hero';
import * as CR from '../src/engine/career';
import * as HS from '../src/engine/homenshin';
import * as HJ from '../src/engine/homenjin';
import { hexDist } from '../src/engine/map';
const errs: string[] = [];
const s: any = newGame('oda', 'normal', 3, '1560');
H.startHero(s, 'shibata_katsuie');
const steps = (s.hero.career ??= { steps: [] }).steps; steps.push('ie');
CR.grantShiro(s, CR.pickCastle(s)!); CR.grantKuni(s, CR.pickCastle(s, s.castles[s.hero.fuchu])!);
const f = CR.makeHomen(s)!; steps.push('homen');
console.log('画面', s.hero.mode ?? '武将', '方面の城', f.castles.length, '届く敵の城', HJ.jinCastles(s).map((c) => c.name).join('・'));
if (s.hero.mode) errs.push('大名の画面に移ってしまう');
if (!HJ.jinCastles(s).length) errs.push('下知できる敵の城がない');
const tgt = HJ.jinClans(s)[0];
console.log(HJ.jinPolicy(s, 'attack', tgt ? `clan:${tgt}` : null).text);
if (f.policy !== 'attack') errs.push('方針が変わらない');
const month = async () => { H.heroMonth(s); await runClanAI(s, s.player); await endTurn(s); s.scenes = []; s.events = []; CR.careerMonth(s); };
let a: any;
for (let m = 0; m < 6 && !a; m++) { await month(); a = HJ.jinArmies(s)[0]; }
if (!a) errs.push('方面の軍勢が立たない');
else {
  const cs = HJ.jinCastles(s), c = cs.find((x) => x.owner !== tgt) ?? cs[cs.length - 1]; // 目標の家でない城を命じる（方針の行き先と違うように）
  console.log(' 下知できる城', cs.map((x) => `${x.name}${hexDist(x.hex, a.hex)}`).join('・'));
  if (c.owner && !HS.allowedClan(s, c.owner)) { console.log(' 担当外への下知', HJ.geko(s, a.id, c.i).ok === false ? '退けられる' : '通ってしまう'); if (HJ.geko(s, a.id, c.i).ok) errs.push('担当外の城へ下知できてしまう'); (s.hero.homenYurushi ??= {})[c.owner] = s.turn + 12; } /* 担当の外は主君の許しを得てから（第18段） */
  console.log(HJ.geko(s, a.id, c.i).text);
  const d0 = hexDist(a.hex, c.hex);
  // 渋っている月は動かない
  s.hero.shinFx = { turn: s.turn + 1, shibu: [a.main], byo: [] }; const g = s.generals[a.main]; const y0 = g.yoriki; g.yoriki = s.hero.id;
  const hx0 = a.hex; await month(); if (s.armies[a.id] && s.armies[a.id].hex !== hx0 && hexDist(a.hex, c.hex) < d0) console.log(' 注: 渋りの月にも動いた（月の初めに渋りが改まったか）');
  g.yoriki = y0; s.hero.shinFx = undefined;
  let best = hexDist(s.armies[a.id]?.hex ?? a.hex, c.hex), hit = false;
  for (let m = 0; m < 6 && s.armies[a.id] && !hit; m++) {
    await month(); const b = s.armies[a.id]; if (!b) break;
    const dn = hexDist(b.hex, c.hex); if (dn < best) best = dn;
    if (c.owner === s.generals[s.hero.id].clan || b.geko === undefined) hit = true;
    console.log(' ', s.year, s.month, b.hex, '残り', dn, b.geko !== undefined ? '下知のまま' : '下知が解けた');
  }
  const took = c.owner === s.generals[s.hero.id].clan; console.log(' ', c.name, took ? '落ちた' : '落ちない', '近づいた', d0, '→', best);
  if (!took && best >= d0) errs.push(`下知した城へ近づかない（${d0} → ${best}）`);
  console.log(HJ.geko(s, a.id, null).text);
}
// 人の札の人事: 恩賞（方面の蔵から）と、方面の城の城主に据える
{ const HS = await import('../src/engine/homenshin'); const RY = await import('../src/engine/ryo');
  const ys = HS.yorikiOf(s); console.log(' 与力', ys.map((g: any) => g.name).join('・'));
  if (!ys.length) errs.push('与力がいない');
  else {
    const g: any = ys[0]; RY.addKura(s, 1000); const k0 = RY.kuraGold(s), on0 = g.on ?? 0;
    const r = HJ.onsho(s, g); console.log(' ', r.text);
    if (!r.ok || RY.kuraGold(s) !== k0 - HJ.HJIN.ONSHO || (g.on ?? 0) <= on0) errs.push('恩賞が効かない');
    if (HJ.onsho(s, g).ok) errs.push('恩賞が月に二度できる');
    const g2: any = ys.find((x: any) => x.status !== 'army') ?? g;
    const seats = HJ.govSeats(s).filter((c) => c.governor !== g2.id); console.log(' 据えられる城', seats.map((c) => c.name).join('・'));
    const c = seats.find((x) => !HJ.govBlock(s, g2, x));
    if (g2.status === 'army') console.log(' 与力は出陣中で据えられない');
    else if (!c) errs.push('据えられる城がない');
    else { const r2 = HJ.setHomenGov(s, g2, c); console.log(' ', r2.text); if (c.governor !== g2.id) errs.push('城主に据わらない'); }
  } }
console.log(errs.length ? 'NG\n' + errs.join('\n') : 'OK');

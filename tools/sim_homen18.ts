// 第18段の確かめ: 方面軍団長には主君が担当の家と地方を言い渡し、方面の方針もそれに合わせる。担当の外は願い出て許されるまで攻められない
// 使い方: npx esbuild tools/sim_homen18.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_homen18.mjs && node <作業用>/sim_homen18.mjs
import { newGame } from '../src/engine/setup';
import * as H from '../src/engine/hero';
import * as CR from '../src/engine/career';
import * as HJ from '../src/engine/homenjin';
import * as HS from '../src/engine/homenshin';
import * as HA from '../src/engine/heroArmy';
import { hostile } from '../src/engine/state';
import { hexDist } from '../src/engine/map';
import * as R from '../src/engine/rules';
const errs: string[] = [];
let tgtHit = 0, tgtCases = 0;
for (const [seed, who] of [[3, 'shibata_katsuie'], [5, 'shibata_katsuie'], [7, 'niwa_nagahide'], [9, 'sakuma_nobumori']] as const) {
  const s: any = newGame('oda', 'normal', seed, '1560');
  if (!s.generals[who]) { console.log('武将なし', who); continue; }
  H.startHero(s, who);
  const steps = (s.hero.career ??= { steps: [] }).steps; steps.push('ie');
  CR.grantShiro(s, CR.pickCastle(s)!); CR.grantKuni(s, CR.pickCastle(s, s.castles[s.hero.fuchu])!);
  const f = CR.makeHomen(s)!; steps.push('homen');
  const clan = s.generals[s.hero.id].clan;
  // 主家の狙う家が方面の近くにあれば、それが担当になる
  const fc = f.castles.map((i: number) => s.castles[i]);
  const near = [...new Set(s.castles.filter((c: any) => c.owner && c.owner !== clan && hostile(s, clan, c.owner) && fc.some((k: any) => hexDist(k.hex, c.hex) <= R.hx(HS.HOMEN.GOAL_RANGE))).map((c: any) => c.owner))] as string[];
  if (near.length >= 2) { s.clans[clan].target = near[near.length - 1]; tgtCases++; }
  const ls = H.heroMonth(s);
  const g = HS.goalOf(s);
  console.log(`${who}(${seed}) 近くの敵の家 ${near.join('・')} 主家の狙い ${s.clans[clan].target} → ${ls.find((l: string) => l.includes('担当'))?.slice(0, 140) ?? '言い渡しなし'}`);
  if (!g) { errs.push(`${who}: 担当が言い渡されない`); continue; }
  if (near.length >= 2) { if (g.clan === s.clans[clan].target) tgtHit++; else errs.push(`${who}: 主家の狙う家が担当にならない`); }
  if (!g.kuni) errs.push(`${who}: 担当の地方がない`);
  if (g.castles.some((i: number) => s.castles[i].owner !== g.clan)) errs.push(`${who}: 目標の城が担当の家の城でない`);
  if (f.policy !== 'attack' || f.target !== `clan:${g.clan}`) errs.push(`${who}: 方面の方針が言い渡しに合わない（${f.policy} ${f.target}）`);
  // 担当の外
  const other = HJ.jinClans(s).find((c) => c !== g.clan);
  if (other) {
    const r = HJ.jinPolicy(s, 'attack', `clan:${other}`); console.log('  担当外を目標に', r.ok, r.text);
    if (r.ok) errs.push(`${who}: 担当外の家を目標にできてしまう`);
    const oc = HJ.jinCastles(s).find((c) => c.owner === other);
    if (oc && HA.leadTargets(s).some((t) => t.castle === oc.i && t.why === 'homen')) errs.push(`${who}: 担当外の城を自ら率いる目当てにできてしまう`);
    // 願い出（許されるまで、月を替えて）
    s.hero.favor = 80; let ok = false;
    for (let k = 0; k < 10 && !ok; k++) { const a = HS.askYurushi(s, other); if (!a.ok) { errs.push(`${who}: 願い出ができない（${a.text}）`); break; } ok = HS.allowedClan(s, other); if (k === 0) console.log('  願い出', a.text); s.hero.homenAskAt = undefined; }
    if (!ok) errs.push(`${who}: 願い出が一度も許されない`);
    else { const r2 = HJ.jinPolicy(s, 'attack', `clan:${other}`); console.log('  許されたあと', r2.ok, r2.text); if (!r2.ok) errs.push(`${who}: 許されたのに目標にできない`); }
    // 期日が過ぎれば、また担当の外
    s.turn += HS.YURUSHI.MONTHS + 1; if (HS.allowedClan(s, other)) errs.push(`${who}: 許しの期日が切れない`); s.turn -= HS.YURUSHI.MONTHS + 1;
    // 担当の家はいつでも
    if (!HJ.jinPolicy(s, 'attack', `clan:${g.clan}`).ok) errs.push(`${who}: 担当の家を目標にできない`);
  } else console.log('  （方面から届く担当外の家がない）');
}
console.log(`主家の狙う家が担当になった ${tgtHit}/${tgtCases}`);
if (errs.length) { console.log('NG', errs); process.exit(1); } else console.log('OK');

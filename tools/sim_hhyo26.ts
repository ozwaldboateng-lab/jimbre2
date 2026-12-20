// 第26段: 方面の評定。方針ごとに与力が見合った役目を申し出る。認める・命じる・月の終わりに果たす・開かない月は前の月のまま
// 使い方: npx esbuild tools/sim_hhyo26.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_hhyo26.mjs && node <作業用>/sim_hhyo26.mjs
import { newGame } from '../src/engine/setup';
import { endTurn } from '../src/engine/game';
import { runClanAI } from '../src/engine/ai';
import * as H from '../src/engine/hero';
import * as CR from '../src/engine/career';
import * as HY from '../src/engine/hhyojo';
import * as SP from '../src/engine/shinpuku';
const errs: string[] = [];
const cnt: Record<string, Record<string, number>> = { attack: {}, defend: {}, build: {} };
let low = 0, lowHard = 0, high = 0, highHard = 0, silent = 0, members = 0;
for (const seed of [3, 5, 7, 9, 11, 13]) {
  const s: any = newGame('oda', 'normal', seed, '1560');
  H.startHero(s, 'shibata_katsuie');
  const steps = (s.hero.career ??= { steps: [] }).steps; steps.push('ie');
  CR.grantShiro(s, CR.pickCastle(s)!); CR.grantKuni(s, CR.pickCastle(s, s.castles[s.hero.fuchu])!);
  const f = CR.makeHomen(s)!; steps.push('homen');
  H.heroMonth(s); // 担当の言い渡し
  if (seed % 4 === 1) for (const g of HY.members(s)) { s.hero.rel[g.id] = 0; g.on = 5; } else if (seed % 4 === 3) for (const g of HY.members(s)) s.hero.rel[g.id] = 100; // 不服・心服の高い与力
  for (const c of f.castles.map((i: number) => s.castles[i])) c.garrison = Math.round(c.garrison * 0.5); // 兵の欠けた城
  for (const p of ['attack', 'defend', 'build'] as const) {
    HY.setPolicy(s, p, null);
    const hy = HY.hhyoOpen(s)!;
    const ms = HY.members(s); members += ms.length;
    for (const g of ms) { const n = SP.shinOf(s, g), pr = hy.props.find((x) => x.who === g.id); if (!pr) { if (n < SP.SHIN.LOW) silent++; continue; }
      cnt[p][pr.kind] = (cnt[p][pr.kind] ?? 0) + 1;
      if (!HY.HHYO.KINDS[p].includes(pr.kind)) errs.push(`方針${p}に合わない申し出 ${pr.kind}`);
      if (n < SP.SHIN.LOW) { low++; if (HY.HHYO.HARD.includes(pr.kind)) lowHard++; } else if (n >= SP.SHIN.HIGH) { high++; if (HY.HHYO.HARD.includes(pr.kind)) highHard++; } }
    if (seed === 3) console.log(`方針 ${p}: ${hy.props.map((x) => `${s.generals[x.who].name}「${HY.propLine(s, x)}」`).join(' / ')}`);
  }
  // 軍備増強で、みな認めて月を進める → 首尾
  HY.setPolicy(s, 'build', null); const hy = HY.hhyoOpen(s)!;
  const m0 = HY.members(s)[0];
  if (m0) { const r = HY.command(s, m0.id, 'fushin'); if (seed === 3) console.log('命じる', r.text); }
  const t = HY.approveAll(s); if (seed === 3) console.log(t, '役目', Object.keys(HY.ordersOf(s)).length);
  const n0 = Object.keys(HY.ordersOf(s)).length;
  const gold0 = s.fronts.find((x: any) => x === f).gold;
  await runClanAI(s, s.player); await endTurn(s); s.over = null;
  const rep = H.heroMonth(s); const hl = rep.filter((l: string) => l.startsWith('方面の評定') || false);
  const idx = rep.findIndex((l: string) => l.startsWith('方面の評定'));
  if (seed === 3) console.log(rep.slice(idx, idx + n0 + 1).join('\n'), '\n方面の蔵', gold0, '→', f.gold);
  if (n0 && idx < 0) errs.push(`seed${seed}: 首尾が出ない`);
  void hl; void hy;
  // 開かない月: 前の月のまま
  await runClanAI(s, s.player); await endTurn(s); s.over = null;
  const rep2 = H.heroMonth(s); const i2 = rep2.findIndex((l: string) => l.startsWith('方面の評定'));
  if (seed === 3) console.log('開かない月:', rep2[i2] ?? 'なし');
  if (n0 && i2 < 0) errs.push(`seed${seed}: 開かない月に前の役目が続かない`);
}
console.log('申し出の内訳', JSON.stringify(cnt));
console.log(`与力のべ${members}人。不服で申し出た${low}人のうち難しい役目${lowHard}、黙った${silent}。心服の高い${high}人のうち難しい役目${highHard}`);
if (lowHard) errs.push('不服の者が難しい役目を申し出た');
console.log(errs.length ? 'NG ' + errs.join(' / ') : 'OK');

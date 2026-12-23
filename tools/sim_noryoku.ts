// 第28段: 武将の能力の効き。大名をすべてAIにして年を進め、家ごとの城の数・滅んだ家を出す（直す前と後を比べる）
// 遊び手の家が滅ぶと月の処理が止まるので、生きている家に付け替える
// 使い方: npx esbuild tools/sim_noryoku.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_noryoku.mjs && SEEDS=1,2,3,4 YEARS=10 node <作業用>/sim_noryoku.mjs
import { newGame } from '../src/engine/setup';
import { runAIOnlyTurn } from '../src/engine/game';
import { clanCastles } from '../src/engine/state';
const W = ['hojo', 'takeda', 'uesugi', 'oda', 'imagawa', 'mori', 'shimazu', 'otomo', 'date', 'asakura', 'saito', 'miyoshi'];
const seeds = (process.env.SEEDS ?? '1,2,3,4').split(',').map(Number), YEARS = +(process.env.YEARS ?? 10);
const kosan = [0, 0]; /* 降った家・うち名分に服した家 */
const sum: Record<string, number[]> = {}; const dead: number[] = []; const top: string[] = [];
for (const seed of seeds) {
  const s: any = newGame(process.env.PLAYER ?? 'oda', 'normal', seed, '1560');
  const n0 = Object.values(s.clans).filter((c: any) => c.alive).length;
  for (let m = 0; m < YEARS * 12; m++) {
    if (!s.clans[s.player]?.alive) s.player = Object.keys(s.clans).filter((c) => s.clans[c].alive && !W.includes(c)).sort((a, b) => clanCastles(s, b).length - clanCastles(s, a).length)[0] ?? Object.keys(s.clans).find((c) => s.clans[c].alive);
    const t0 = s.turn; await runAIOnlyTurn(s); s.over = null;
    for (const e of s.log) if (e.turn === t0 && /家に降った。$/.test(e.text)) kosan[0]++; else if (e.turn === t0 && /名分に服し/.test(e.text)) kosan[1]++;
  }
  for (const id of W) (sum[id] ??= []).push(s.clans[id]?.alive ? clanCastles(s, id).length : 0);
  const alive = Object.values(s.clans).filter((c: any) => c.alive).length; dead.push(n0 - alive);
  const big = Object.keys(s.clans).filter((c) => s.clans[c].alive).sort((a, b) => clanCastles(s, b).length - clanCastles(s, a).length).slice(0, 3);
  top.push(big.map((c) => `${s.clans[c].name}${clanCastles(s, c).length}`).join('・'));
  console.log(`seed${seed} ${s.year}年: ${W.map((id) => `${s.clans[id]?.name ?? id}${s.clans[id]?.alive ? clanCastles(s, id).length : '滅'}`).join(' ')} ｜ 大きい家 ${top[top.length - 1]}`);
}
console.log(`平均の城: ${W.map((id) => `${id} ${(sum[id].reduce((a, b) => a + b, 0) / seeds.length).toFixed(1)}（滅${sum[id].filter((x) => !x).length}）`).join(' / ')}`);
console.log(`滅んだ家の平均 ${(dead.reduce((a, b) => a + b, 0) / seeds.length).toFixed(1)}`);
console.log(`降った家の平均 ${(kosan[0] / seeds.length).toFixed(1)}（うち名分に服した ${(kosan[1] / seeds.length).toFixed(1)}）`);

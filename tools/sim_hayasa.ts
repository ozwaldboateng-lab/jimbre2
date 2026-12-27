// 統一の早さを調べる: 大名をすべてAIにして、年ごとに生きている家・滅び方（降伏・落城）・滅んだ家の初めの大きさを出す
// 使い方: npx esbuild tools/sim_hayasa.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_hayasa.mjs && SEEDS=1,2,3 YEARS=10 node <作業用>/sim_hayasa.mjs
import { newGame } from '../src/engine/setup';
import { runAIOnlyTurn } from '../src/engine/game';
import { clanCastles } from '../src/engine/state';
const seeds = (process.env.SEEDS ?? '1,2,3').split(',').map(Number), YEARS = +(process.env.YEARS ?? 10);
const indep: number[][] = [], top: number[][] = []; let seedIx = -1;
const alive: number[][] = [], bySize: Record<string, [number, number]> = {}, how = { kosan: 0, fall: 0 };
let n0 = 0;
for (const seed of seeds) {
  seedIx++;
  const s: any = newGame(process.env.PLAYER ?? 'soma', 'normal', seed, '1560');
  const size0: Record<string, number> = {}; for (const c of Object.keys(s.clans)) if (s.clans[c].alive) size0[c] = clanCastles(s, c).length;
  n0 = Object.keys(size0).length;
  const row: number[] = [];
  for (let m = 0; m < YEARS * 12; m++) {
    if (!s.clans[s.player]?.alive) s.player = Object.keys(s.clans).filter((c) => s.clans[c].alive).sort((a, b) => clanCastles(s, a).length - clanCastles(s, b).length)[0];
    const t0 = s.turn; await runAIOnlyTurn(s); s.over = null;
    for (const e of s.log) if (e.turn === t0 && /家に降った。$/.test(e.text)) how.kosan++;
    if (m % 12 === 11) row.push(Object.values(s.clans).filter((c: any) => c.alive).length);
    if (m % 12 === 11) { (indep[seedIx] ??= []).push(Object.values(s.clans).filter((c: any) => c.alive && !(c.lord && s.clans[c.lord]?.alive)).length); (top[seedIx] ??= []).push(Math.max(...Object.keys(s.clans).map((c) => clanCastles(s, c).length))); }
  }
  alive.push(row);
  for (const c of Object.keys(size0)) { const k = size0[c] >= 5 ? '5城以上' : size0[c] >= 3 ? '3〜4城' : size0[c] === 2 ? '2城' : '1城'; (bySize[k] ??= [0, 0])[0]++; if (!s.clans[c].alive) bySize[k][1]++; }
}
const dead = alive.reduce((t, r) => t + (n0 - r[r.length - 1]), 0);
how.fall = dead - how.kosan;
console.log(`初めの家 ${n0}`);
console.log('年ごとに生きている家（平均）:', alive[0].map((_, i) => (alive.reduce((t, r) => t + r[i], 0) / alive.length).toFixed(1)).join(' → '));
console.log(`滅び方（${seeds.length}通りの合計）: 降伏 ${how.kosan}・落城など ${how.fall}`);
console.log('初めの大きさ別（家数・滅んだ数）:', Object.entries(bySize).map(([k, [n, d]]) => `${k} ${n / seeds.length}家中${(d / seeds.length).toFixed(1)}滅`).join(' / '));
const avg = (L: number[][]) => L[0].map((_, i) => (L.reduce((t, r) => t + r[i], 0) / L.length).toFixed(1)).join(' → ');
console.log('年ごとの独立した家（従属していない）:', avg(indep));
console.log('年ごとのいちばん大きな家の城の数:', avg(top));

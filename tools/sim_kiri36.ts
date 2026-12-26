// 第36段: 切支丹を宗旨の一つに。大名をすべてAIにして10年（1560年）。布教を許した家の数、信者の多い城（地方ごと）、揉めごとの治安、一揆の狙い
// 使い方: npx esbuild tools/sim_kiri36.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_kiri36.mjs && node <作業用>/sim_kiri36.mjs
import { newGame } from '../src/engine/setup';
import { runAIOnlyTurn } from '../src/engine/game';
import { HEXES, PROVINCES } from '../src/engine/map';
import { regionOf } from '../src/data/regions';
const N = +(process.env.SEEDS ?? 3), Y = +(process.env.YEARS ?? 10);
const reg: Record<string, [number, number]> = {}; let allow = 0, kiriIkki = 0, ikki = 0;
for (let seed = 1; seed <= N; seed++) {
  const s: any = newGame('soma', 'normal', seed, '1560');
  for (let m = 0; m < Y * 12; m++) {
    if (!s.clans[s.player]?.alive) s.player = Object.keys(s.clans).find((c) => s.clans[c].alive && c !== 'honganji');
    const t0 = s.turn; await runAIOnlyTurn(s); s.over = null;
    for (const e of s.log) if (e.turn === t0) { const mm = /^(.+)の領内で門徒が蜂起した/.exec(e.text); if (mm) { ikki++; const c = s.castles.find((x: any) => x.name === mm[1]); if ((c?.kiri ?? 0) >= 5) kiriIkki++; } }
  }
  allow += Object.values(s.clans).filter((C: any) => C.alive && C.mission === 'allow').length;
  for (const c of s.castles) { const r = regionOf(PROVINCES[HEXES[c.hex].p].name); const x = (reg[r] ??= [0, 0]); x[0]++; if ((c.kiri ?? 0) >= 5) x[1]++; }
}
console.log(`${N}通り×${Y}年: 布教を許す家 平均${(allow / N).toFixed(1)}／信者5%以上の城（地方ごと）: ${Object.entries(reg).map(([r, [n, k]]) => `${r}${Math.round((k / n) * 100)}%`).join(' ')}／一揆${ikki}のうち信者5%以上の城${kiriIkki}`);

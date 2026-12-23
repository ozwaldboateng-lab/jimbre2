// 第30段: 城攻めの固さ。大名をすべてAIにして2年進め、城攻めの勝ち負け・損害・包囲の月数と、生きている家を出す
// 使い方: npx esbuild tools/sim_shiro30.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_shiro30.mjs && SEEDS=1,2 MONTHS=24 node <作業用>/sim_shiro30.mjs
import { newGame } from '../src/engine/setup';
import { runAIOnlyTurn } from '../src/engine/game';
const seeds = (process.env.SEEDS ?? '1,2').split(',').map(Number), MONTHS = +(process.env.MONTHS ?? 24);
const out: Record<string, number> = { 攻め手の勝ち: 0, 守り手の勝ち: 0, 決着つかず: 0, 寄せ手の損害: 0, 城方の損害: 0, 落城: 0, うち門の傷が残る城: 0 };
let alive = 0;
for (const seed of seeds) {
  const s: any = newGame(process.env.PLAYER ?? 'soma', 'normal', seed, '1560');
  for (let m = 0; m < MONTHS; m++) {
    if (!s.clans[s.player]?.alive) s.player = Object.keys(s.clans).find((c) => s.clans[c].alive);
    const sv0 = new Set(s.castles.filter((c: any) => (c.gate ?? 1) < 1).map((c: any) => c.i)); /* 門が傷んでいた城（先月から攻められていた） */ const own = s.castles.map((c: any) => c.owner);
    const t0 = s.turn; await runAIOnlyTurn(s); s.over = null;
    for (const e of s.log) if (e.turn === t0) {
      const r = /城兵：(攻撃側の勝利|守備側の勝利|決着つかず)/.exec(e.text); if (!r) continue;
      out[r[1] === '攻撃側の勝利' ? '攻め手の勝ち' : r[1] === '守備側の勝利' ? '守り手の勝ち' : '決着つかず']++;
      const L = /損害 ([\d,]+) \/ ([\d,]+)/.exec(e.text); if (L) { out.寄せ手の損害 += +L[1].replace(/,/g, ''); out.城方の損害 += +L[2].replace(/,/g, ''); }
    }
    s.castles.forEach((c: any, i: number) => { if (own[i] && c.owner && c.owner !== own[i]) { out.落城++; if (sv0.has(i)) out['うち門の傷が残る城']++; } });
  }
  alive += Object.values(s.clans).filter((c: any) => c.alive).length;
}
for (const k of Object.keys(out)) out[k] = Math.round(out[k] / seeds.length);
console.log(JSON.stringify(out), `生きている家 ${(alive / seeds.length).toFixed(1)}（初め67）`);

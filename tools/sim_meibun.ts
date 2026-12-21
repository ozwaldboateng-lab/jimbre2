// 名分のある攻め・ない攻め（私戦）の数と、名分の内訳（大名をすべてAI・1560年から3年・2通り）
// 使い方: npx esbuild tools/sim_meibun.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_meibun.mjs && node <作業用>/sim_meibun.mjs
import { newGame } from '../src/engine/setup';
import { runAIOnlyTurn } from '../src/engine/game';
import { MEIBUN_COUNT } from '../src/engine/bakufu';
const W = ['hojo', 'takeda', 'uesugi', 'oda', 'imagawa', 'mori'];
MEIBUN_COUNT.on = true;
for (const seed of [1, 2]) {
  const s: any = newGame('soma', 'normal', seed, '1560');
  for (let m = 0; m < 36; m++) { if (!s.clans[s.player]?.alive) s.player = Object.keys(s.clans).find((c) => s.clans[c].alive && !W.includes(c)); await runAIOnlyTurn(s); s.over = null; }
}
console.log('名分あり', MEIBUN_COUNT.ok, 'なし（私戦）', MEIBUN_COUNT.no, JSON.stringify(MEIBUN_COUNT.why));

// 第25段: 主人公の一代記。柴田勝家で始め、月を進め、主君を亡くし、主家を滅ぼして、年代記に何が残るかを出す
// 使い方: npx esbuild tools/sim_ichidai.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_ichidai.mjs && node <作業用>/sim_ichidai.mjs
import { newGame } from '../src/engine/setup';
import { endTurn } from '../src/engine/game';
import { runClanAI } from '../src/engine/ai';
import { killGeneral, eliminateClan } from '../src/engine/ops';
import * as H from '../src/engine/hero';
import * as IC from '../src/engine/ichidai';
const s: any = newGame('oda', 'normal', 3, '1560');
H.startHero(s, 'shibata_katsuie');
const month = async () => { await runClanAI(s, s.player); await endTurn(s); s.over = null; H.heroEnd(s); };
for (let m = 0; m < 24; m++) await month();
killGeneral(s, s.generals[s.clans.oda.leader], 'テスト'); // 主君を亡くす
for (let m = 0; m < 2; m++) await month();
eliminateClan(s, 'oda', 'imagawa'); // 主家が滅ぶ
await month();
for (const x of IC.ichidaiOf(s)) console.log(x.turn, x.text);
console.log('over:', s.hero.over ?? '(続く)', '| clan', s.generals[s.hero.id].clan);

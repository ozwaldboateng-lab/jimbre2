// 仕官した家は弱くなるか（第21段）: 同じ種で、武将で遊ぶ（主人公が家臣・何もしない）の主家と、大名のAIだけで動く同じ家の城の数を比べる
// 使い方: npx esbuild tools/sim_shikan.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_shikan.mjs && node <作業用>/sim_shikan.mjs [家,家,…] [月数] [ryo（主人公に城と国を持たせる）]
import { newGame } from '../src/engine/setup';
import { endTurn } from '../src/engine/game';
import { runClanAI } from '../src/engine/ai';
import * as H from '../src/engine/hero';
import * as HA from '../src/engine/heroArmy';
import * as CR from '../src/engine/career';
import { clanCastles } from '../src/engine/state';
const watch = (process.argv[2] ?? 'takeda,mori,hojo,uesugi').split(',');
const M = +(process.argv[3] ?? 48);
async function runHero(cl: string, seed: number) {
  const s: any = newGame(cl as any, 'normal', seed, '1560');
  const g = Object.values(s.generals).filter((x: any) => x.clan === cl && x.status !== 'dead' && s.clans[cl].leader !== x.id && x.status !== 'young').sort((a: any, b: any) => (b.lea + b.bra) - (a.lea + a.bra))[3] as any;
  H.startHero(s, g.id);
  if (process.argv[4] === 'ryo') { const st = (s.hero.career ??= { steps: [] }).steps; st.push('ie'); CR.grantShiro(s, CR.pickCastle(s)!); CR.grantKuni(s, CR.pickCastle(s, s.castles[s.hero.fuchu])!); }
  for (let m = 1; m <= M; m++) { if (!s.clans[cl].alive) break; s.over = null; try { H.heroMonth(s); } catch {} const sn = HA.snapLead(s); await runClanAI(s, s.player); HA.restoreLead(s, sn); await endTurn(s); }
  return clanCastles(s, cl).length;
}
async function runAI(seed: number) {
  const s: any = newGame('shimazu' as any, 'normal', seed, '1560');
  for (let m = 1; m <= M; m++) { s.over = null; if (!s.clans[s.player].alive) s.player = Object.values(s.clans).find((c: any) => c.alive && !watch.includes(c.id))!.id as string; await runClanAI(s, s.player); await endTurn(s); }
  return s;
}
const hp: Record<string, number[]> = {}, ai: Record<string, number[]> = {};
for (const seed of [1, 2, 3, 4]) {
  const b = await runAI(seed); for (const c of watch) (ai[c] ??= []).push(clanCastles(b, c).length);
  for (const c of watch) (hp[c] ??= []).push(await runHero(c, seed));
  console.log('種', seed, watch.map((c) => `${c} 仕官${hp[c].at(-1)}/AI${ai[c].at(-1)}`).join(' '));
}
const avg = (a: number[]) => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
console.log('平均', watch.map((c) => `${c} 仕官${avg(hp[c])}/AI${avg(ai[c])}`).join(' '));

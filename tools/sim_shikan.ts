// 仕官した家は弱くなるか（第21段・第22段）。使い方: npx esbuild tools/sim_shikan.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_shikan.mjs && node <作業用>/sim_shikan.mjs [家,家,…] [月数] [通り数] [hei|ryo|homen]
// 通りごとの揺れが大きい（同じ家でも0城〜25城）ので、8通り以上で比べる。 各通りで (A) 大名のAIだけ（当家は島津）(B) 主人公がXに仕える (C) 主人公が島津に仕える（対照: Xは他家）。Xの城の数を比べる
import { newGame } from '../src/engine/setup';
import { endTurn } from '../src/engine/game';
import { runClanAI } from '../src/engine/ai';
import * as H from '../src/engine/hero';
import * as HA from '../src/engine/heroArmy';
import * as CR from '../src/engine/career';
import { clanCastles } from '../src/engine/state';
const watch = (process.argv[2] ?? 'takeda,mori,uesugi,hojo,asakura').split(',');
const M = +(process.argv[3] ?? 48), N = +(process.argv[4] ?? 8), MODE = process.argv[5] ?? 'hei';
const pickHero = (s: any, cl: string) => (Object.values(s.generals).filter((x: any) => x.clan === cl && x.status !== 'dead' && s.clans[cl].leader !== x.id && x.status !== 'young').sort((a: any, b: any) => (b.lea + b.bra) - (a.lea + a.bra))[3] as any).id;
async function runHero(cl: string, seed: number) {
  const s: any = newGame(cl as any, 'normal', seed, '1560');
  H.startHero(s, pickHero(s, cl));
  if (cl !== 'shimazu' && (MODE === 'ryo' || MODE === 'homen')) { const st = (s.hero.career ??= { steps: [] }).steps; st.push('ie'); CR.grantShiro(s, CR.pickCastle(s)!); CR.grantKuni(s, CR.pickCastle(s, s.castles[s.hero.fuchu])!); if (MODE === 'homen') { CR.makeHomen(s); st.push('homen'); } }
  for (let m = 1; m <= M; m++) { if (!s.clans[s.player].alive) break; s.over = null; try { H.heroMonth(s); } catch {} const sn = HA.snapLead(s); await runClanAI(s, s.player); HA.restoreLead(s, sn); await endTurn(s); }
  return s;
}
async function runAI(seed: number) {
  const s: any = newGame('shimazu' as any, 'normal', seed, '1560');
  for (let m = 1; m <= M; m++) { s.over = null; if (!s.clans[s.player].alive) s.player = Object.values(s.clans).find((c: any) => c.alive && !watch.includes(c.id))!.id as string; await runClanAI(s, s.player); await endTurn(s); }
  return s;
}
const A: Record<string, number[]> = {}, B: Record<string, number[]> = {}, C: Record<string, number[]> = {};
for (let seed = 1; seed <= N; seed++) {
  const a = await runAI(seed); for (const c of watch) (A[c] ??= []).push(clanCastles(a, c).length);
  const cc = await runHero('shimazu', seed); for (const c of watch) (C[c] ??= []).push(clanCastles(cc, c).length);
  for (const c of watch) { const b = await runHero(c, seed); (B[c] ??= []).push(b.clans[c].alive ? clanCastles(b, c).length : 0); }
  console.log('種', seed, watch.map((c) => `${c} AI${A[c].at(-1)}/対照${C[c].at(-1)}/仕官${B[c].at(-1)}`).join(' '));
}
const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
let ta = 0, tb = 0, tc = 0;
for (const c of watch) { ta += avg(A[c]); tb += avg(B[c]); tc += avg(C[c]); console.log(c, `AI ${avg(A[c]).toFixed(1)} 対照 ${avg(C[c]).toFixed(1)} 仕官 ${avg(B[c]).toFixed(1)}`); }
console.log(`合計 AI ${ta.toFixed(1)} 対照 ${tc.toFixed(1)} 仕官 ${tb.toFixed(1)}`);

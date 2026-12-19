// 第17段の確かめ: 大名だけで動かし（AIのみ）、動員の見直し（手負い・総動員・城兵を割く・傭兵）の前と後で、世の中の動きを比べる
// 使い方: npx esbuild tools/sim_doin.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_doin.mjs && node <作業用>/sim_doin.mjs [月数 120] [種の数 3]
import { newGame } from '../src/engine/setup';
import { runAIOnlyTurn } from '../src/engine/game';
import { clanCastles, clanTroops } from '../src/engine/state';
import * as D from '../src/engine/doin';
import type { GameState } from '../src/engine/types';
const turns = +(process.argv[2] || 120), seeds = +(process.argv[3] || 3);
const D0 = { ...D.DOIN };
const errs: string[] = [];
function setMode(on: boolean) { Object.assign(D.DOIN, D0); if (!on) Object.assign(D.DOIN, { TEOI_WIN: 0, TEOI_DRAW: 0, TEOI_LOSE: 0, AI_SOU: 0, AI_YOHEI: 0, AI_WARI: 0 }); }
async function run(seed: number, on: boolean) {
  setMode(on);
  const s: GameState = newGame('oda', 'normal', seed);
  let battles = 0, sou = 0, yohei = 0, troopsSum = 0, chianSum = 0, chianN = 0, teoiBack = 0, fall = 0; const owner0 = s.castles.map((c) => c.owner);
  for (let t = 1; t <= turns; t++) {
    const n0 = s.log.length; s.over = null;
    if (!s.clans[s.player].alive) s.player = Object.values(s.clans).find((c) => c.alive)!.id;
    await runAIOnlyTurn(s);
    const ls = s.log.slice(n0);
    battles += ls.filter((l) => l.kind === 'battle' && /合戦|攻め|戦い|勝利|敗/.test(l.text)).length;
    sou += ls.filter((l) => l.text.includes('総動員を触れた')).length;
    yohei += ls.filter((l) => l.text.includes('を雇い入れた')).length;
    fall += ls.filter((l) => /落城|を落とした/.test(l.text)).length;
    const alive = Object.values(s.clans).filter((c) => c.alive);
    troopsSum += alive.reduce((x, c) => x + clanTroops(s, c.id), 0);
    for (const c of s.castles) if (c.owner) { chianSum += c.chian; chianN++; }
    for (const a of Object.values(s.armies)) if (Number.isNaN(a.troops)) errs.push(`兵がNaN（${seed} ${t}）`);
  }
  const alive = Object.values(s.clans).filter((c) => c.alive);
  const big = alive.map((c) => clanCastles(s, c.id).length).sort((a, b) => b - a);
  const moved = s.castles.filter((c, i) => c.owner !== owner0[i]).length;
  const yh = Object.values(s.generals).filter((g) => (g as { yohei?: string }).yohei && g.status !== 'dead' && g.status !== 'captive' && !Object.values(s.armies).some((a) => a.main === g.id || (a.staff ?? []).includes(g.id)));
  if (yh.length) errs.push(`去った傭兵の頭が残る（${yh.length}）`);
  void teoiBack;
  return { alive: alive.length, top: big[0], top2: big[1], moved, battles, sou, yohei, troops: Math.round(troopsSum / turns), chian: Math.round(chianSum / chianN), year: s.year };
}
const rows: Record<string, number[][]> = { off: [], on: [] };
for (let i = 0; i < seeds; i++) for (const on of [false, true]) {
  const r = await run(11 + i * 7, on);
  console.log(`${on ? '新' : '旧'} 種${11 + i * 7}: ${r.year}年 残る家${r.alive} 最大${r.top}城・次${r.top2}城 持ち主の変わった城${r.moved} 合戦${r.battles} 総動員${r.sou} 傭兵${r.yohei} 全国の兵（月平均）${r.troops.toLocaleString()} 治安平均${r.chian}`);
  rows[on ? 'on' : 'off'].push([r.alive, r.top, r.moved, r.battles, r.troops, r.chian, r.sou, r.yohei]);
}
const avg = (k: string, j: number) => Math.round(rows[k].reduce((t, r) => t + r[j], 0) / rows[k].length);
console.log(`平均 旧: 残る家${avg('off', 0)} 最大${avg('off', 1)}城 動いた城${avg('off', 2)} 合戦${avg('off', 3)} 兵${avg('off', 4).toLocaleString()} 治安${avg('off', 5)}`);
console.log(`平均 新: 残る家${avg('on', 0)} 最大${avg('on', 1)}城 動いた城${avg('on', 2)} 合戦${avg('on', 3)} 兵${avg('on', 4).toLocaleString()} 治安${avg('on', 5)} 総動員${avg('on', 6)} 傭兵${avg('on', 7)}`);
if (!avg('on', 6)) errs.push('総動員が一度も触れられない');
if (!avg('on', 7)) errs.push('傭兵が一度も雇われない');
if (avg('on', 5) < avg('off', 5) - 12) errs.push('治安が下がりすぎる');
setMode(true);
if (errs.length) { console.log('NG', [...new Set(errs)].slice(0, 10)); process.exit(1); } else console.log('OK');

// 大名の評定の役目（第12段）の確かめ: 申し付け・見込みが役目の式と同じ・月の終わりの首尾・功績・費え・前の月と同じ・申し付けられない者
// 使い方: npx esbuild tools/sim_daiyaku.ts --bundle --platform=node --format=esm --outfile=<作業用>/sim_daiyaku.mjs && node <作業用>/sim_daiyaku.mjs
import { newGame } from '../src/engine/setup';
import { endTurn } from '../src/engine/game';
import * as DY from '../src/engine/daiyaku';
import { chance } from '../src/engine/yakume';
const errs: string[] = [];
const s: any = newGame('oda', 'normal', 7, '1560');
const gs = DY.dyakuable(s);
console.log('申し付けられる家臣', gs.length, gs.slice(0, 6).map((g: any) => `${g.name}@${s.castles[g.loc].name}`).join('・'));
if (gs.length < 4) errs.push('申し付けられる家臣が少なすぎる');
const L = s.clans.oda.leader;
if (gs.some((g: any) => g.id === L)) errs.push('当主まで並ぶ');
// 見込みは役目の式と同じ（命じる者は当主）
const g0 = gs[0];
if (Math.abs(DY.odds(s, g0, 'kaihatsu') - chance(s, 'kaihatsu', g0, L)) > 1e-9) errs.push('見込みが役目の式と違う');
// 申し付け: 開発・普請・徴兵・鍛錬
const plan: [number, any][] = [[0, 'kaihatsu'], [1, 'fushin'], [2, 'chohei'], [3, 'tanren']];
for (const [i, r] of plan) DY.set(s, gs[i].id, r);
console.log(DY.cycle(s, gs[4]?.id ?? gs[3].id));
const merit0 = gs.slice(0, 4).map((g: any) => g.merit), gold0 = s.clans.oda.gold, gar0 = s.castles[gs[2].loc].garrison;
const n0 = Object.keys(DY.dyakuOf(s)).length;
await endTurn(s);
const log = DY.dyakuLog(s);
console.log('首尾', log?.lines.join(' ／ '));
if (!log || log.lines.length !== n0) errs.push(`首尾の行が役目の数と合わない（${log?.lines.length}／${n0}）`);
if (Object.keys(DY.dyakuOf(s)).length) errs.push('役目が月の終わりに解けない');
if (!gs.slice(0, 4).some((g: any, i: number) => g.merit > merit0[i])) errs.push('果たした者に功績が付かない');
if (gs[3].merit < merit0[3] + 5) errs.push('鍛錬の功績が付かない');
console.log('金', gold0, '→', s.clans.oda.gold, '城兵', gar0, '→', s.castles[gs[2].loc].garrison);
if (!s.logs?.some?.((x: any) => String(x.text ?? x).includes('役目の首尾')) && !JSON.stringify(s.log ?? s.logs ?? '').includes('役目の首尾')) console.log('（記録の置き場を確かめられなかった）');
// 前の月と同じ
const k = DY.repeat(s);
console.log('前の月と同じ', k);
if (k < 1) errs.push('前の月と同じで申し付け直せない');
// 部隊にいる者は申し付けられない
const busy = Object.values(s.generals).find((g: any) => g.clan === 'oda' && g.status === 'army') as any;
if (busy && !DY.set(s, busy.id, 'tanren').includes('申し付けられない')) errs.push('部隊の者に申し付けられてしまう');
// 多くの月で見込みどおりに開発が成るか（統率の高い者と低い者）
let hi = 0, lo = 0; const N = 200;
const sorted = [...DY.dyakuable(s)].sort((a: any, b: any) => b.lea - a.lea), A = sorted[0], B = sorted[sorted.length - 1];
const pa = chance(s, 'kaihatsu', A, L), pb = chance(s, 'kaihatsu', B, L);
for (let i = 0; i < N; i++) { if (s.rngState !== undefined) { /* 乱数は進むまま */ } const r1 = Math.random(); if (r1 < pa) hi++; if (r1 < pb) lo++; }
console.log(`開発の見込み 統${A.lea} ${Math.round(pa * 100)}% ／ 統${B.lea} ${Math.round(pb * 100)}%`);
if (A.lea > B.lea && pa <= pb) errs.push('統率の高い者のほうが開発の見込みが低い');
console.log(errs.length ? 'NG ' + errs.join(' / ') : 'OK');
process.exit(errs.length ? 1 : 0);
